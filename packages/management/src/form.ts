import { ApiClientError } from '@republica/api-client';
import type { z } from 'zod';

/**
 * Formulários do editor: FormData → dados da API, e erros (Zod ou API) → chaves de
 * `admin.editor.errors.*` por campo. Os nomes dos campos são os da API
 * (ex.: "title", "sources.0.url"), por isso o erro aparece junto ao campo certo.
 */

export interface EditorState {
  /** Chave de erro geral (topo do formulário). */
  error?: string | undefined;
  /** Erros por campo. */
  fields?: Record<string, string> | undefined;
  /** O que foi enviado, para não perder o que a pessoa escreveu quando há erros. */
  values?: Record<string, string> | undefined;
  /** Muda a cada envio com erro: remonta o formulário com os valores enviados. */
  attempt?: number | undefined;
  /** Documento criado à espera do PDF, que o navegador envia diretamente para o storage. */
  created?: string | undefined;
  /**
   * Avisos da lei que a API deu e que quem lança tem de aceitar para gravar (contas dos
   * partidos, 3B.9b).
   */
  law?: string[] | undefined;
}

/**
 * Server Action de um formulário de gestão. Cada painel passa a sua: o da plataforma liga
 * às rotas da plataforma, o das organizações às rotas da organização (ADR-019).
 */
export type EditorAction = (state: EditorState, form: FormData) => Promise<EditorState>;

export const INDICATOR_ROWS = 5;
export const SOURCE_ROWS = 5;

export const text = (form: FormData, key: string) => {
  const v = form.get(key);
  return typeof v === 'string' ? v.trim() : '';
};
const orNull = (v: string) => (v === '' ? null : v);
const orUndefined = (v: string) => (v === '' ? undefined : v);

/** Número com vírgula ou ponto decimal e espaços de milhares ("1 500,50" → 1500.5). */
function number(v: string): number | undefined {
  if (v === '') return undefined;
  const n = Number(v.replace(/\s/g, '').replace(',', '.'));
  return Number.isFinite(n) ? n : Number.NaN;
}

/** Valor monetário como string decimal ("1 500,5" → "1500.5"); inválido fica como está. */
function money(v: string): string | null {
  if (v === '') return null;
  const normalized = v.replace(/\s/g, '').replace(',', '.');
  // Válido → sempre com 2 casas (igual ao que a API devolve); inválido segue para a validação.
  return /^\d{1,14}(\.\d{1,2})?$/.test(normalized) ? Number(normalized).toFixed(2) : normalized;
}

export function formValues(form: FormData): Record<string, string> {
  const values: Record<string, string> = {};
  for (const [k, v] of form.entries())
    if (typeof v === 'string' && !k.startsWith('$')) values[k] = v;
  return values;
}

// ───────────────────────── Propostas ─────────────────────────

export function proposalFromForm(form: FormData) {
  const indicators = [];
  for (let i = 0; i < INDICATOR_ROWS; i++) {
    const name = text(form, `indicators.${i}.name`);
    const target = text(form, `indicators.${i}.target`);
    const unit = text(form, `indicators.${i}.unit`);
    if (!name && !target && !unit) continue;
    indicators.push({
      name,
      ...(target !== '' && { target: number(target) }),
      ...(unit !== '' && { unit }),
    });
  }
  const sources = [];
  for (let i = 0; i < SOURCE_ROWS; i++) {
    const title = text(form, `sources.${i}.title`);
    const url = text(form, `sources.${i}.url`);
    const publishedAt = text(form, `sources.${i}.publishedAt`);
    if (!title && !url && !publishedAt) continue;
    sources.push({
      title,
      ...(url !== '' && { url }),
      ...(publishedAt !== '' && { publishedAt }),
    });
  }
  const timeline = number(text(form, 'timelineMonths'));
  return {
    title: text(form, 'title'),
    summary: text(form, 'summary'),
    problem: text(form, 'problem'),
    diagnosis: text(form, 'diagnosis'),
    objective: text(form, 'objective'),
    solution: text(form, 'solution'),
    beneficiaries: text(form, 'beneficiaries'),
    sector: text(form, 'sector'),
    priority: text(form, 'priority') || 'medium',
    municipality: orNull(text(form, 'municipality')),
    estimatedCost: money(text(form, 'estimatedCost')),
    currency: 'CVE',
    fundingSource: orNull(text(form, 'fundingSource')),
    timelineMonths: timeline === undefined ? null : timeline,
    indicators,
    sources,
    slug: orUndefined(text(form, 'slug')),
  };
}

// ───────────────────────── Notícias e documentos ─────────────────────────

export function postFromForm(form: FormData) {
  return {
    type: text(form, 'type') || 'news',
    title: text(form, 'title'),
    excerpt: text(form, 'excerpt'),
    // O corpo mantém espaços iniciais (Markdown); só se tiram os do fim.
    body: (typeof form.get('body') === 'string' ? (form.get('body') as string) : '').trimEnd(),
    category: text(form, 'category'),
    coverImageAlt: orNull(text(form, 'coverImageAlt')),
    // Quem vê (3B.8d): por defeito, qualquer pessoa.
    audience: text(form, 'audience') || 'everyone',
    slug: orUndefined(text(form, 'slug')),
  };
}

export function documentFromForm(form: FormData) {
  return {
    title: text(form, 'title'),
    description: text(form, 'description'),
    category: text(form, 'category'),
    tags: text(form, 'tags')
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean),
    audience: text(form, 'audience') || 'everyone',
    slug: orUndefined(text(form, 'slug')),
  };
}

// ───────────────────────── Diferenças (PATCH só com o que mudou) ─────────────────────────

const same = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

/** Campos do formulário que diferem do valor atual. */
export function changedFields<T extends Record<string, unknown>>(
  next: T,
  current: Record<string, unknown>,
): Partial<T> {
  const out: Partial<T> = {};
  for (const [k, v] of Object.entries(next)) {
    if (v === undefined) continue;
    if (!same(v, current[k])) (out as Record<string, unknown>)[k] = v;
  }
  return out;
}

// ───────────────────────── Erros ─────────────────────────

/** Erros de validação local (os mesmos esquemas Zod que a API usa). */
export function zodFieldErrors(error: z.ZodError, values: Record<string, unknown>) {
  const fields: Record<string, string> = {};
  for (const issue of error.issues) {
    const path = issue.path.join('.');
    if (fields[path]) continue;
    const value = issue.path.reduce<unknown>(
      (acc, key) =>
        acc && typeof acc === 'object' ? (acc as Record<string, unknown>)[String(key)] : undefined,
      values,
    );
    if (value === '' && issue.code !== 'too_big') {
      fields[path] = 'required';
      continue;
    }
    switch (issue.code) {
      case 'too_small':
        fields[path] = value === '' || value === undefined ? 'required' : 'tooShort';
        break;
      case 'too_big':
        fields[path] = 'tooLong';
        break;
      case 'invalid_format':
        fields[path] =
          issue.format === 'url'
            ? 'invalidUrl'
            : path === 'estimatedCost'
              ? 'invalidNumber'
              : 'invalid';
        break;
      case 'invalid_type':
        fields[path] = typeof value === 'number' ? 'invalidNumber' : 'invalid';
        break;
      default:
        fields[path] = 'invalid';
    }
  }
  return fields;
}

/** Motivos de recusa de um ficheiro (API) → chaves de `admin.editor.errors`. */
const FILE_ISSUES: Record<string, string> = {
  required: 'fileRequired',
  too_large: 'fileTooLarge',
  not_pdf: 'notPdf',
  locked: 'fileLocked',
  upload_missing: 'uploadFailed',
};

/** Tamanho máximo de um PDF (o mesmo limite da API por defeito). */
export const DOCUMENT_MAX_MB = 20;

/**
 * Verificação local de um PDF (tamanho e assinatura "%PDF-"), antes de qualquer envio.
 * Só poupa idas à rede: a API volta a verificar o ficheiro guardado.
 */
export async function pdfProblem(file: Blob): Promise<'fileTooLarge' | 'notPdf' | null> {
  if (file.size > DOCUMENT_MAX_MB * 1024 * 1024) return 'fileTooLarge';
  return (await file.slice(0, 5).text()) === '%PDF-' ? null : 'notPdf';
}

/** Estado de erro de um ficheiro: no campo e no topo do formulário. */
export const fileError = (key: string): EditorState => ({ error: key, fields: { file: key } });

/** Erro da API → erro geral e/ou erros por campo. */
export function apiErrorState(error: unknown): EditorState {
  if (!(error instanceof ApiClientError)) return { error: 'unavailable' };
  const fields: Record<string, string> = {};
  for (const d of error.details) {
    const path = d.path.replace(/^body\./, '');
    if (!path) continue;
    // Organização suspensa ou arquivada (painel das organizações): só leitura.
    if (path === 'organization') return { error: 'readOnly' };
    if (path === 'version') return { error: 'conflict' };
    if (path === 'file') {
      // Ficheiros: mensagem própria por motivo (tipo, tamanho, versão já publicada).
      const key = FILE_ISSUES[d.issue] ?? 'invalid';
      return { error: key, fields: { file: key } };
    }
    if (d.issue === 'required_for_publication') fields[path] = 'required_for_publication';
    else if (d.issue === 'taken' || d.issue === 'locked') fields[path] = d.issue;
    else if (d.issue.startsWith('invalid_transition')) return { error: 'invalidTransition' };
    else fields[path] = 'invalid';
  }
  if (Object.keys(fields).length > 0) {
    const publish = Object.values(fields).includes('required_for_publication');
    return { error: publish ? 'publishMissing' : 'form', fields };
  }
  switch (error.code) {
    case 'CONFLICT':
      return { error: 'conflict' };
    case 'FORBIDDEN':
      return { error: 'forbidden' };
    case 'MFA_REQUIRED':
    case 'UNAUTHORIZED':
      return { error: 'mfa' };
    case 'NOT_FOUND':
      return { error: 'notFound' };
    case 'SERVICE_UNAVAILABLE':
      return { error: 'storageUnavailable' };
    case 'VALIDATION_ERROR':
      return error.details.some((d) => d.issue === 'no_changes')
        ? { error: 'noChanges' }
        : { error: 'form' };
    default:
      return { error: 'unavailable' };
  }
}
