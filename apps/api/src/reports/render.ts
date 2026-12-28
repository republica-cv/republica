import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tokens } from '@republica/design-system';
import PDFDocument from 'pdfkit';
import { SYMBOL } from './symbol.ts';

/**
 * Relatórios em PDF (ADR-018), com a identidade da REPÚBLICA (ADR-011): faixa azul-noite com
 * o símbolo e o nome, lema com os pontos a dourado, título em Cormorant Garamond, títulos de
 * secção em Sora e texto em Inter. O conteúdo chega já escrito e formatado (`Report`); aqui
 * só se desenha. PDF 1.7 etiquetado (PDF/UA): títulos, parágrafos, tabelas com cabeçalho e
 * gráficos com texto alternativo; faixa, cabeçalhos e rodapés como artefactos.
 */

export interface TableColumn {
  header: string;
  /** Parte da largura útil (as colunas somam 1). */
  width: number;
  align?: 'left' | 'right';
}

export type Block =
  | { type: 'heading'; text: string }
  | { type: 'paragraph'; text: string; muted?: boolean; link?: string }
  /** Aviso em destaque (dados de demonstração). */
  | { type: 'notice'; text: string }
  /** Valores em destaque, em cartões lado a lado. */
  | { type: 'summary'; items: { label: string; value: string; detail?: string }[] }
  /** `bars`: um valor por linha; desenha-se uma barra proporcional na última coluna. */
  | { type: 'table'; columns: TableColumn[]; rows: string[][]; bars?: number[] }
  | {
      type: 'lineChart';
      alt: string;
      points: { label: string; value: number }[];
      /** Casas decimais dos valores (as marcas do eixo nunca têm mais). */
      decimals: number;
      format: (value: number, fractionDigits: number) => string;
    };

export interface Report {
  locale: string;
  /** Título do documento (metadados, separador do leitor e H1). */
  title: string;
  subtitle?: string;
  /** Tipo de documento ("Relatório de Transparência"), na faixa e no rodapé. */
  documentType: string;
  /** Nome e lema da marca, no idioma do documento. */
  brand: { name: string; tagline: string };
  /** Endereço do site, na faixa ("republica.cv"). */
  site: string;
  /** Dados do documento (período, moeda, emissão…), numa linha por baixo do título. */
  meta: { label: string; value: string }[];
  blocks: Block[];
  /** Rodapé de cada página ("Página 1 de 2"). */
  page: (page: number, pages: number) => string;
}

const c = tokens.color.light;
const navy = c['sidebar-bg'];
const gold = c.accent;
const MARGIN = 56;
const BAND = 104;
const BODY = 9.5;
const SMALL = 7.5;

/**
 * Marcas "redondas" do eixo (passos de 1, 2 ou 5 × 10ⁿ) que cobrem os valores, sem passos
 * mais finos do que as casas decimais do indicador.
 */
export function niceTicks(min: number, max: number, decimals: number, target = 4) {
  if (min === max) {
    const pad = Math.abs(min) * 0.1 || 1;
    min -= pad;
    max += pad;
  }
  const raw = (max - min) / target;
  let exp = Math.max(Math.floor(Math.log10(raw)), -decimals);
  let step = 0;
  while (!step) {
    for (const m of [1, 2, 5]) {
      if (m * 10 ** exp >= raw - 1e-12) {
        step = m * 10 ** exp;
        break;
      }
    }
    if (!step) exp += 1;
  }
  const digits = Math.max(0, -exp);
  const lo = Math.floor(min / step + 1e-9) * step;
  const hi = Math.ceil(max / step - 1e-9) * step;
  const ticks: number[] = [];
  for (let v = lo; v <= hi + step / 2; v += step) ticks.push(Number(v.toFixed(digits)));
  return { ticks, digits };
}

const fontFile = createRequire(import.meta.url);
/** WOFF (não WOFF2): o fontkit não subdivide bem os glifos compostos do WOFF2. */
const FONTS = {
  text: '@fontsource/inter/files/inter-latin-400-normal.woff',
  'text-semibold': '@fontsource/inter/files/inter-latin-600-normal.woff',
  heading: '@fontsource/sora/files/sora-latin-600-normal.woff',
  editorial: '@fontsource/cormorant-garamond/files/cormorant-garamond-latin-600-normal.woff',
  'editorial-bold': '@fontsource/cormorant-garamond/files/cormorant-garamond-latin-700-normal.woff',
} as const;
type Font = keyof typeof FONTS;
let fonts: Record<Font, Buffer> | null = null;
function loadFonts() {
  fonts ??= Object.fromEntries(
    Object.entries(FONTS).map(([name, file]) => [name, readFileSync(fontFile.resolve(file))]),
  ) as Record<Font, Buffer>;
  return fonts;
}

export function renderPdf(report: Report): Promise<Buffer> {
  const doc = new PDFDocument({
    size: 'A4',
    margins: { top: MARGIN + 8, bottom: MARGIN + 24, left: MARGIN, right: MARGIN },
    bufferPages: true,
    pdfVersion: '1.7',
    tagged: true,
    // Os tipos (@types/pdfkit) ainda só conhecem PDF/A; o pdfkit 0.21 aceita PDF/UA.
    subset: 'PDF/UA' as PDFKit.Mixins.PDFSubsets,
    lang: report.locale,
    displayTitle: true,
    info: {
      Title: report.title,
      Subject: report.documentType,
      Author: report.brand.name,
      Creator: report.brand.name,
    },
  });
  for (const [name, data] of Object.entries(loadFonts())) doc.registerFont(name, data);

  const chunks: Buffer[] = [];
  doc.on('data', (chunk: Buffer) => chunks.push(chunk));
  const done = new Promise<Buffer>((resolve, reject) => {
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);
  });

  const left = MARGIN;
  const width = doc.page.width - MARGIN * 2;
  const bottom = () => doc.page.height - doc.page.margins.bottom;
  const root = doc.struct('Document');
  doc.addStructure(root);

  const font = (name: Font, size: number, color: string = c['text-primary']) =>
    doc.font(name).fontSize(size).fillColor(color);
  /** Nova página se não couber `height` a partir daqui. */
  const room = (height: number) => {
    if (doc.y + height > bottom()) doc.addPage();
  };
  const artifact = (draw: () => void, type: 'Layout' | 'Pagination' = 'Layout') => {
    doc.markContent('Artifact', { type });
    draw();
    doc.endMarkedContent();
  };
  const tag = (
    type: string,
    draw: () => void,
    options: PDFKit.Mixins.StructureElementOptions = {},
  ) => root.add(doc.struct(type, options, draw));

  /** O símbolo oficial em vetor, com `size` de altura. */
  const symbol = (x: number, y: number, size: number) => {
    doc.save();
    doc.translate(x, y).scale(size / SYMBOL.height);
    doc.translate(...SYMBOL.translate).scale(...SYMBOL.scale);
    for (const layer of SYMBOL.layers) doc.path(layer.d).fill(layer.fill);
    doc.restore();
  };

  /** O lema em maiúsculas espaçadas, com os pontos a dourado. */
  const tagline = (x: number, y: number, size: number, color: string) => {
    const words = report.brand.tagline
      .split('•')
      .map((w) => w.trim().toLocaleUpperCase(report.locale));
    font('text-semibold', size);
    let cursor = x;
    words.forEach((word, i) => {
      if (i > 0) {
        doc.fillColor(gold).text('•', cursor, y, { lineBreak: false });
        cursor += doc.widthOfString('•') + 6;
      }
      doc.fillColor(color).text(word, cursor, y, { characterSpacing: 1.6, lineBreak: false });
      cursor += doc.widthOfString(word, { characterSpacing: 1.6 }) + 6;
    });
  };

  // ── Faixa da primeira página ──
  artifact(() => {
    doc.rect(0, 0, doc.page.width, BAND).fill(navy);
    doc.rect(0, BAND, doc.page.width, 3).fill(gold);
    symbol(left, 22, 60);
    font('editorial', 25, c['sidebar-text']).text(report.brand.name, left + 74, 30, {
      characterSpacing: 4,
      lineBreak: false,
    });
    tagline(left + 76, 64, 6, c['sidebar-text-muted']);
    const right = { width: 200, align: 'right' as const, lineBreak: false };
    font('text-semibold', SMALL, gold).text(
      report.documentType.toLocaleUpperCase(report.locale),
      left + width - 200,
      38,
      { ...right, characterSpacing: 1.4 },
    );
    font('text', SMALL, c['sidebar-text-muted']).text(report.site, left + width - 200, 54, right);
  });

  // ── Título, subtítulo e dados do documento ──
  doc.x = left;
  doc.y = BAND + 30;
  tag('H1', () =>
    font('editorial-bold', 30, navy).text(report.title, left, doc.y, { width, lineGap: -2 }),
  );
  if (report.subtitle) {
    doc.moveDown(0.2);
    tag('P', () =>
      font('text', 10.5, c['text-secondary']).text(report.subtitle ?? '', left, doc.y, { width }),
    );
  }
  if (report.meta.length > 0) {
    doc.moveDown(0.8);
    const top = doc.y;
    const col = width / report.meta.length;
    font('text', 9);
    const tallest = Math.max(
      ...report.meta.map((m) => doc.heightOfString(m.value, { width: col - 18 })),
    );
    const h = 28 + tallest;
    artifact(() => {
      doc.rect(left, top, width, h).fill(c['bg-secondary']);
      doc.rect(left, top, 3, h).fill(gold);
    });
    report.meta.forEach((m, i) => {
      const x = left + 14 + i * col;
      tag('P', () => {
        font('text-semibold', 6.5, c['text-secondary']).text(
          m.label.toLocaleUpperCase(report.locale),
          x,
          top + 8,
          { width: col - 18, characterSpacing: 0.8, lineBreak: false },
        );
        font('text', 9, c['text-primary']).text(m.value, x, top + 20, { width: col - 18 });
      });
    });
    doc.x = left;
    doc.y = top + h + 6;
  }
  doc.moveDown(0.6);

  for (const block of report.blocks) {
    switch (block.type) {
      case 'heading': {
        // O título nunca fica sozinho no fim da página.
        room(70);
        doc.moveDown(0.9);
        const top = doc.y;
        artifact(() => doc.rect(left, top + 1, 3, 13).fill(gold));
        tag('H2', () => font('heading', 12.5, navy).text(block.text, left + 11, top, { width }));
        doc.x = left;
        doc.moveDown(0.5);
        break;
      }
      case 'paragraph': {
        font('text', block.muted ? 8.5 : BODY);
        room(Math.min(doc.heightOfString(block.text, { width }), 40));
        tag('P', () =>
          doc
            .fillColor(block.muted ? c['text-secondary'] : c['text-primary'])
            .text(block.text, left, doc.y, {
              width,
              lineGap: 2,
              ...(block.link && { link: block.link, underline: true }),
            }),
        );
        doc.moveDown(0.5);
        break;
      }
      case 'notice': {
        font('text-semibold', BODY);
        const h = doc.heightOfString(block.text, { width: width - 32 }) + 18;
        room(h + 8);
        const top = doc.y;
        artifact(() => {
          doc.rect(left, top, width, h).fill(c['bg-secondary']);
          doc.rect(left, top, 3, h).fill(c.warning);
        });
        tag('P', () =>
          doc.fillColor(c.warning).text(block.text, left + 16, top + 9, { width: width - 32 }),
        );
        doc.x = left;
        doc.y = top + h + 10;
        break;
      }
      case 'summary':
        summary(block);
        break;
      case 'table':
        table(block);
        break;
      case 'lineChart':
        lineChart(block);
        break;
    }
  }

  function summary(block: Extract<Block, { type: 'summary' }>) {
    const gap = 10;
    const n = block.items.length;
    const w = (width - gap * (n - 1)) / n;
    const h = block.items.some((i) => i.detail) ? 70 : 56;
    room(h + 10);
    const top = doc.y;
    block.items.forEach((item, i) => {
      const x = left + i * (w + gap);
      artifact(() => {
        doc.rect(x, top, w, h).fill(c['bg-secondary']);
        doc.rect(x, top, w, 3).fill(gold);
      });
      tag('P', () => {
        font('text-semibold', 6.5, c['text-secondary']).text(
          item.label.toLocaleUpperCase(report.locale),
          x + 10,
          top + 12,
          { width: w - 20, characterSpacing: 0.8 },
        );
        let size = n > 2 ? 14 : 22;
        font('heading', size, navy);
        while (size > 8 && doc.widthOfString(item.value) > w - 20) {
          size -= 0.5;
          doc.fontSize(size);
        }
        doc.text(item.value, x + 10, top + 26, { width: w - 20, lineBreak: false });
        if (item.detail) {
          font('text', 8, c['text-secondary']).text(item.detail, x + 10, top + (n > 2 ? 46 : 52), {
            width: w - 20,
          });
        }
      });
    });
    doc.x = left;
    doc.y = top + h + 12;
  }

  function table(block: Extract<Block, { type: 'table' }>) {
    const pad = 6;
    const widths = block.columns.map((col) => col.width * width);
    const max = block.bars ? Math.max(...block.bars, 0) : 0;
    const t = doc.struct('Table');
    root.add(t);

    const row = (cells: string[], header: boolean, index: number) => {
      const setFont = () =>
        header ? font('text-semibold', 6.5, c['text-secondary']) : font('text', BODY);
      const spacing = header ? 0.8 : 0;
      const text = (cell: string) => (header ? cell.toLocaleUpperCase(report.locale) : cell);
      setFont();
      const heights = cells.map((cell, i) =>
        doc.heightOfString(text(cell), {
          width: (widths[i] ?? 0) - pad * 2,
          characterSpacing: spacing,
        }),
      );
      const barSpace = block.bars && !header ? 8 : 0;
      const h = Math.max(...heights) + pad * 2 + barSpace;
      if (doc.y + h > bottom()) {
        doc.addPage();
        if (!header)
          row(
            block.columns.map((col) => col.header),
            true,
            -1,
          );
      }
      // A repetição do cabeçalho numa página nova muda a letra.
      setFont();
      const top = doc.y;
      if (header) artifact(() => doc.rect(left, top, width, h).fill(c['bg-secondary']));
      const tr = doc.struct('TR');
      t.add(tr);
      let x = left;
      cells.forEach((cell, i) => {
        const w = widths[i] ?? 0;
        const align = block.columns[i]?.align ?? 'left';
        tr.add(
          doc.struct(header ? 'TH' : 'TD', {}, () => {
            setFont();
            doc.text(text(cell), x + pad, top + pad, {
              width: w - pad * 2,
              align,
              characterSpacing: spacing,
            });
          }),
        );
        x += w;
      });
      tr.end();
      artifact(() => {
        const value = block.bars?.[index];
        if (!header && value !== undefined && max > 0) {
          const track = (widths.at(-1) ?? 0) - pad * 2;
          const barWidth = Math.max((track * value) / max, value > 0 ? 1 : 0);
          const y = top + h - pad - 4;
          doc.rect(left + width - pad - track, y, track, 4).fill(c['bg-secondary']);
          doc.rect(left + width - pad - barWidth, y, barWidth, 4).fill(c['chart-series']);
        }
        doc
          .moveTo(left, top + h)
          .lineTo(left + width, top + h)
          .lineWidth(0.5)
          .strokeColor(c.border)
          .stroke();
      });
      doc.x = left;
      doc.y = top + h;
    };

    // Uma tabela pequena não se parte entre páginas.
    const estimate = 24 + block.rows.length * (BODY * 1.3 + pad * 2 + (block.bars ? 8 : 0));
    room(estimate < 260 ? estimate : 60);
    row(
      block.columns.map((col) => col.header),
      true,
      -1,
    );
    block.rows.forEach((cells, i) => row(cells, false, i));
    t.end();
    doc.moveDown(0.6);
  }

  function lineChart(block: Extract<Block, { type: 'lineChart' }>) {
    const height = 170;
    room(height + 30);
    const top = doc.y + 10;
    const values = block.points.map((p) => p.value);
    const { ticks, digits } = niceTicks(Math.min(...values), Math.max(...values), block.decimals);
    const min = ticks[0] ?? 0;
    const max = ticks.at(-1) ?? 1;
    const axis = 56;
    const plotLeft = left + axis;
    const plotWidth = width - axis - 8;
    const plotBottom = top + height - 18;
    const plotHeight = plotBottom - top;
    const xAt = (i: number) =>
      block.points.length === 1
        ? plotLeft + plotWidth / 2
        : plotLeft + (plotWidth * i) / (block.points.length - 1);
    const yAt = (v: number) => plotBottom - ((v - min) / (max - min)) * plotHeight;

    tag(
      'Figure',
      () => {
        font('text', SMALL, c['text-secondary']);
        for (const v of ticks) {
          const y = yAt(v);
          doc
            .moveTo(plotLeft, y)
            .lineTo(plotLeft + plotWidth, y)
            .lineWidth(0.5)
            .strokeColor(c.border)
            .stroke();
          doc.text(block.format(v, digits), left, y - 4, {
            width: axis - 10,
            align: 'right',
            lineBreak: false,
          });
        }
        // Rótulos do eixo dos períodos: o primeiro, o último e alguns pelo meio.
        const step = Math.max(1, Math.ceil(block.points.length / 6));
        block.points.forEach((p, i) => {
          if (i % step !== 0 && i !== block.points.length - 1) return;
          if (i !== block.points.length - 1 && block.points.length - 1 - i < step / 2) return;
          doc.text(p.label, xAt(i) - 40, plotBottom + 6, {
            width: 80,
            align: 'center',
            lineBreak: false,
          });
        });
        doc.lineWidth(2).strokeColor(c['chart-series']);
        block.points.forEach((p, i) => {
          if (i === 0) doc.moveTo(xAt(i), yAt(p.value));
          else doc.lineTo(xAt(i), yAt(p.value));
        });
        if (block.points.length > 1) doc.stroke();
        for (const [i, p] of block.points.entries()) {
          doc.circle(xAt(i), yAt(p.value), 2.5).fill(c['chart-series']);
        }
        // O valor mais recente em destaque, a dourado.
        const last = block.points.at(-1);
        if (last) doc.circle(xAt(block.points.length - 1), yAt(last.value), 4).fill(gold);
      },
      { alt: block.alt },
    );
    doc.x = left;
    doc.y = top + height + 10;
  }

  // ── Cabeçalho (a partir da 2.ª página) e rodapé de todas as páginas ──
  const { start, count } = doc.bufferedPageRange();
  for (let i = start; i < start + count; i++) {
    doc.switchToPage(i);
    const pageBottom = doc.page.margins.bottom;
    doc.page.margins.bottom = 0;
    artifact(() => {
      if (i > start) {
        symbol(left, 24, 20);
        font('editorial', 11, navy).text(report.brand.name, left + 26, 28, {
          characterSpacing: 2.5,
          lineBreak: false,
        });
        font('text-semibold', 6.5, c['text-secondary']).text(
          report.documentType.toLocaleUpperCase(report.locale),
          left + width - 220,
          32,
          { width: 220, align: 'right', characterSpacing: 1.2, lineBreak: false },
        );
        doc
          .moveTo(left, 50)
          .lineTo(left + width, 50)
          .lineWidth(0.5)
          .strokeColor(c.border)
          .stroke();
      }
      const footerY = doc.page.height - MARGIN + 6;
      doc.rect(left, footerY - 10, width, 1.5).fill(gold);
      font('editorial', 9.5, navy).text(report.brand.name, left, footerY, {
        characterSpacing: 2,
        lineBreak: false,
      });
      const nameWidth = doc.widthOfString(report.brand.name, { characterSpacing: 2 });
      font('text', SMALL, c['text-secondary']).text(
        ` · ${report.documentType} · ${report.title}`,
        left + nameWidth,
        footerY + 1.5,
        { width: width * 0.75 - nameWidth, lineBreak: false, ellipsis: true },
      );
      doc.text(report.page(i - start + 1, count), left + width * 0.75, footerY + 1.5, {
        width: width * 0.25,
        align: 'right',
        lineBreak: false,
      });
    }, 'Pagination');
    doc.page.margins.bottom = pageBottom;
  }

  root.end();
  doc.end();
  return done;
}
