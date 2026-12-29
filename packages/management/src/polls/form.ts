import type { AdminPoll } from '@republica/validation';
import { text } from '../form';

/**
 * Formulário das sondagens (entrega 2.6b): FormData → dados da API. As opções escrevem-se
 * uma por linha; a data de fecho escreve-se na hora de Cabo Verde (UTC−1, sem hora de
 * verão), como o resto da plataforma a mostra.
 */

/** Cabo Verde: UTC−1 todo o ano. */
const CV_OFFSET = '-01:00';
const CV_OFFSET_MS = -60 * 60 * 1000;

/** "2026-12-01T18:00" (hora de Cabo Verde) → ISO em UTC; vazio → null; inválido → texto. */
export function closesAtFromInput(value: string): string | null {
  if (value === '') return null;
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) return value;
  const date = new Date(`${value}:00${CV_OFFSET}`);
  return Number.isNaN(date.getTime()) ? value : date.toISOString();
}

/** ISO → valor de um campo datetime-local na hora de Cabo Verde. */
export function closesAtToInput(iso: string | null): string {
  if (!iso) return '';
  return new Date(new Date(iso).getTime() + CV_OFFSET_MS).toISOString().slice(0, 16);
}

export const optionsFromText = (value: string) =>
  value
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

export function pollFromForm(form: FormData) {
  const maxChoices = text(form, 'maxChoices');
  return {
    question: text(form, 'question'),
    description: text(form, 'description'),
    options: optionsFromText(text(form, 'options')),
    maxChoices: maxChoices === '' ? 1 : Number(maxChoices),
    // As da plataforma não mostram estes campos: para qualquer conta e públicas.
    audience: text(form, 'audience') || 'everyone',
    visibility: text(form, 'visibility') || 'public',
    resultsVisibility: text(form, 'resultsVisibility'),
    closesAt: closesAtFromInput(text(form, 'closesAt')),
  };
}

/** Valores do formulário a partir da sondagem guardada. */
export function pollToFields(poll: AdminPoll | null): Record<string, string> {
  return {
    question: poll?.question ?? '',
    description: poll?.description ?? '',
    options: poll?.options.map((o) => o.label).join('\n') ?? '',
    maxChoices: String(poll?.maxChoices ?? 1),
    audience: poll?.audience ?? 'everyone',
    visibility: poll?.visibility ?? 'public',
    resultsVisibility: poll?.resultsVisibility ?? 'after_close',
    closesAt: closesAtToInput(poll?.closesAt ?? null),
  };
}

/** Erros dos campos próprios das sondagens (opções e escolhas). */
export function pollFieldErrors(
  data: ReturnType<typeof pollFromForm>,
  fields: Record<string, string>,
) {
  const out: Record<string, string> = {};
  // Erros de uma opção (ex.: "options.2" demasiado longa) aparecem junto à caixa das opções.
  for (const [key, value] of Object.entries(fields)) {
    out[key.startsWith('options.') ? 'options' : key] ??= value;
  }
  const count = data.options.length;
  if (count < 2 || count > 10) out.options = 'optionsCount';
  else if (new Set(data.options.map((o) => o.toLocaleLowerCase('pt'))).size !== count) {
    out.options = 'optionsRepeated';
  }
  if (Number.isInteger(data.maxChoices) && data.maxChoices > count && count >= 2) {
    out.maxChoices = 'tooManyChoices';
  }
  return out;
}
