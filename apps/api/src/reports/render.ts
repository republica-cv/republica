import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tokens } from '@republica/design-system';
import PDFDocument from 'pdfkit';

/**
 * Relatórios em PDF (ADR-018). O conteúdo chega já escrito e formatado no idioma de quem
 * lê (`Report`); aqui só se desenha. PDF 1.7 etiquetado (PDF/UA): títulos, parágrafos,
 * tabelas com cabeçalho e gráficos com texto alternativo; cabeçalho e rodapé das páginas
 * como artefactos. Letra Inter (OFL) embutida.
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
  /** Um valor em destaque, com a legenda por cima. */
  | { type: 'figure'; label: string; value: string; detail?: string }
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
  /** Linha por cima do título e no topo de cada página ("REPÚBLICA · Transparência"). */
  kicker: string;
  blocks: Block[];
  /** Rodapé de cada página ("Página 1 de 2"). */
  page: (page: number, pages: number) => string;
}

const c = tokens.color.light;
const MARGIN = 56;
const FOOTER_GAP = 28;
const BODY = 10.5;
const SMALL = 8.5;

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
let fonts: { regular: Buffer; semibold: Buffer; bold: Buffer } | null = null;
/** WOFF (não WOFF2): o fontkit não subdivide bem os glifos compostos do WOFF2. */
function loadFonts() {
  const read = (weight: number) =>
    readFileSync(fontFile.resolve(`@fontsource/inter/files/inter-latin-${weight}-normal.woff`));
  fonts ??= { regular: read(400), semibold: read(600), bold: read(700) };
  return fonts;
}

export function renderPdf(report: Report): Promise<Buffer> {
  const f = loadFonts();
  const doc = new PDFDocument({
    size: 'A4',
    margins: { top: MARGIN, bottom: MARGIN + FOOTER_GAP, left: MARGIN, right: MARGIN },
    bufferPages: true,
    pdfVersion: '1.7',
    tagged: true,
    // Os tipos (@types/pdfkit) ainda só conhecem PDF/A; o pdfkit 0.21 aceita PDF/UA.
    subset: 'PDF/UA' as PDFKit.Mixins.PDFSubsets,
    lang: report.locale,
    displayTitle: true,
    info: { Title: report.title, Author: 'REPÚBLICA', Creator: 'REPÚBLICA' },
  });
  doc.registerFont('regular', f.regular);
  doc.registerFont('semibold', f.semibold);
  doc.registerFont('bold', f.bold);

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

  /** Nova página se não couber `height` a partir daqui. */
  const room = (height: number) => {
    if (doc.y + height > bottom()) doc.addPage();
  };
  const artifact = (draw: () => void) => {
    doc.markContent('Artifact', { type: 'Layout' });
    draw();
    doc.endMarkedContent();
  };
  const tag = (
    type: string,
    draw: () => void,
    options: PDFKit.Mixins.StructureElementOptions = {},
  ) => root.add(doc.struct(type, options, draw));

  // Título.
  doc.y = MARGIN;
  tag('P', () =>
    doc.font('semibold').fontSize(SMALL).fillColor(c['text-secondary']).text(report.kicker, left),
  );
  doc.moveDown(0.4);
  tag('H1', () =>
    doc.font('bold').fontSize(20).fillColor(c['text-primary']).text(report.title, left, doc.y, {
      width,
    }),
  );
  doc.moveDown(0.6);

  for (const block of report.blocks) {
    switch (block.type) {
      case 'heading': {
        // O título nunca fica sozinho no fim da página.
        room(60);
        doc.moveDown(0.8);
        tag('H2', () =>
          doc
            .font('semibold')
            .fontSize(13)
            .fillColor(c['text-primary'])
            .text(block.text, left, doc.y, {
              width,
            }),
        );
        doc.moveDown(0.4);
        break;
      }
      case 'paragraph': {
        doc.font('regular').fontSize(block.muted ? SMALL + 0.5 : BODY);
        room(doc.heightOfString(block.text, { width }) > 40 ? 40 : 16);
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
        doc.font('semibold').fontSize(BODY);
        const h = doc.heightOfString(block.text, { width: width - 24 }) + 16;
        room(h + 8);
        const top = doc.y;
        artifact(() =>
          doc.rect(left, top, width, h).lineWidth(1.5).strokeColor(c.warning).stroke(),
        );
        tag('P', () =>
          doc.fillColor(c.warning).text(block.text, left + 12, top + 8, { width: width - 24 }),
        );
        doc.x = left;
        doc.y = top + h + 10;
        break;
      }
      case 'figure': {
        room(70);
        tag('P', () => {
          doc
            .font('regular')
            .fontSize(SMALL + 0.5)
            .fillColor(c['text-secondary']);
          doc.text(block.label, left, doc.y, { width });
          doc.font('bold').fontSize(24).fillColor(c['text-primary']);
          doc.text(block.value, left, doc.y + 2, { width });
          if (block.detail) {
            doc.font('regular').fontSize(BODY).fillColor(c['text-secondary']);
            doc.text(block.detail, left, doc.y + 2, { width });
          }
        });
        doc.moveDown(0.6);
        break;
      }
      case 'table':
        table(block);
        break;
      case 'lineChart':
        lineChart(block);
        break;
    }
  }

  function table(block: Extract<Block, { type: 'table' }>) {
    const pad = 5;
    const widths = block.columns.map((col) => col.width * width);
    const max = block.bars ? Math.max(...block.bars, 0) : 0;
    const t = doc.struct('Table');
    root.add(t);

    const row = (cells: string[], header: boolean, index: number) => {
      const font = () =>
        doc.font(header ? 'semibold' : 'regular').fontSize(header ? SMALL + 0.5 : BODY);
      font();
      const heights = cells.map((cell, i) =>
        doc.heightOfString(cell, { width: (widths[i] ?? 0) - pad * 2 }),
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
      font();
      const top = doc.y;
      const tr = doc.struct('TR');
      t.add(tr);
      let x = left;
      cells.forEach((cell, i) => {
        const w = widths[i] ?? 0;
        const align = block.columns[i]?.align ?? 'left';
        tr.add(
          doc.struct(header ? 'TH' : 'TD', {}, () =>
            doc
              .fillColor(header ? c['text-secondary'] : c['text-primary'])
              .text(cell, x + pad, top + pad, { width: w - pad * 2, align }),
          ),
        );
        x += w;
      });
      tr.end();
      artifact(() => {
        const value = block.bars?.[index];
        if (!header && value !== undefined && max > 0) {
          const last = widths.at(-1) ?? 0;
          const barWidth = Math.max(((last - pad * 2) * value) / max, value > 0 ? 1 : 0);
          doc
            .rect(left + width - pad - barWidth, top + h - pad - 3, barWidth, 3)
            .fillColor(c['chart-series'])
            .fill();
        }
        doc
          .moveTo(left, top + h)
          .lineTo(left + width, top + h)
          .lineWidth(header ? 1 : 0.5)
          .strokeColor(c.border)
          .stroke();
      });
      doc.x = left;
      doc.y = top + h;
    };

    // Uma tabela pequena não se parte entre páginas.
    const estimate = 24 + block.rows.length * (BODY * 1.25 + pad * 2 + (block.bars ? 8 : 0));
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
    const top = doc.y + 14;
    const values = block.points.map((p) => p.value);
    const { ticks, digits } = niceTicks(Math.min(...values), Math.max(...values), block.decimals);
    const min = ticks[0] ?? 0;
    const max = ticks.at(-1) ?? 1;
    const axis = 64;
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
        doc.font('regular').fontSize(SMALL).fillColor(c['text-secondary']);
        for (const v of ticks) {
          const y = yAt(v);
          doc
            .moveTo(plotLeft, y)
            .lineTo(plotLeft + plotWidth, y)
            .lineWidth(0.5)
            .strokeColor(c.border)
            .stroke();
          doc.text(block.format(v, digits), left, y - 4, {
            width: axis - 8,
            align: 'right',
            lineBreak: false,
          });
        }
        // Rótulos do eixo dos períodos: o primeiro, o último e alguns pelo meio.
        const step = Math.max(1, Math.ceil(block.points.length / 6));
        block.points.forEach((p, i) => {
          if (i % step !== 0 && i !== block.points.length - 1) return;
          if (i !== block.points.length - 1 && block.points.length - 1 - i < step / 2) return;
          doc.text(p.label, xAt(i) - 40, plotBottom + 5, {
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
          doc.circle(xAt(i), yAt(p.value), 2.5).fillColor(c['chart-series']).fill();
        }
      },
      { alt: block.alt },
    );
    doc.x = left;
    doc.y = top + height + 10;
  }

  // Cabeçalho (a partir da 2.ª página) e rodapé de todas as páginas.
  const { start, count } = doc.bufferedPageRange();
  for (let i = start; i < start + count; i++) {
    doc.switchToPage(i);
    const pageBottom = doc.page.margins.bottom;
    doc.page.margins.bottom = 0;
    doc.markContent('Artifact', { type: 'Pagination' });
    doc.font('regular').fontSize(SMALL).fillColor(c['text-secondary']);
    if (i > start) {
      doc.text(report.kicker, left, MARGIN - 28, { width, lineBreak: false });
    }
    const footerY = doc.page.height - MARGIN;
    doc
      .moveTo(left, footerY - 8)
      .lineTo(left + width, footerY - 8)
      .lineWidth(0.5)
      .strokeColor(c.border)
      .stroke();
    doc.text(report.title, left, footerY, { width: width * 0.7, lineBreak: false });
    doc.text(report.page(i - start + 1, count), left + width * 0.7, footerY, {
      width: width * 0.3,
      align: 'right',
      lineBreak: false,
    });
    doc.endMarkedContent();
    doc.page.margins.bottom = pageBottom;
  }

  root.end();
  doc.end();
  return done;
}
