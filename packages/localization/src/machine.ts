import { parse, TYPE, type MessageFormatElement } from '@formatjs/icu-messageformat-parser';
import { printAST } from '@formatjs/icu-messageformat-parser/printer.js';
import { MACHINE_LOCALES, type MachineLocale } from '@republica/validation';

/**
 * Idiomas por TRADUÇÃO AUTOMÁTICA (Google Cloud Translation), a partir do português.
 * Nunca indexados e sempre com aviso (docs/localization.md). A versão oficial é a portuguesa.
 * A lista vive em @republica/validation (contratos partilhados com a API).
 */
export { MACHINE_LOCALES, type MachineLocale };

export function isMachineLocale(value: string): value is MachineLocale {
  return (MACHINE_LOCALES as readonly string[]).includes(value);
}

/** Código do idioma na API do Google. */
export const GOOGLE_LANGUAGE_CODE: Record<MachineLocale, string> = {
  fr: 'fr',
  es: 'es',
  de: 'de',
  it: 'it',
  nl: 'nl',
  ru: 'ru',
  ar: 'ar',
  zh: 'zh-CN',
};

/** Tag BCP 47 para `<html lang>` (leitores de ecrã, hifenização). */
export const MACHINE_HTML_LANG: Record<MachineLocale, string> = {
  fr: 'fr',
  es: 'es',
  de: 'de',
  it: 'it',
  nl: 'nl',
  ru: 'ru',
  ar: 'ar',
  zh: 'zh-Hans',
};

export const MACHINE_LOCALE_NAMES: Record<MachineLocale, string> = {
  fr: 'Français',
  es: 'Español',
  de: 'Deutsch',
  it: 'Italiano',
  nl: 'Nederlands',
  ru: 'Русский',
  ar: 'العربية',
  zh: '中文（简体）',
};

/** Termos que nunca se traduzem. */
export const PROTECTED_TERMS = ['REPÚBLICA'] as const;

// ───────────────────────── Envio ao tradutor ─────────────────────────

const escapeHtml = (s: string) =>
  s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');

/**
 * Prepara um texto para o Google em formato HTML: termos protegidos ficam em
 * `<span translate="no">`, que o tradutor respeita.
 */
export function toTranslatableHtml(text: string): string {
  let html = escapeHtml(text);
  for (const term of PROTECTED_TERMS) {
    html = html.replaceAll(escapeHtml(term), `<span translate="no">${escapeHtml(term)}</span>`);
  }
  return html;
}

/** Reverte `toTranslatableHtml` na resposta do tradutor (remove spans e entidades HTML). */
export function fromTranslatedHtml(html: string): string {
  return html
    .replace(/<span translate="no">(.*?)<\/span>/g, '$1')
    .replace(/<[^>]+>/g, '')
    .replace(/&#(\d+);/g, (_, n: string) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n: string) => String.fromCodePoint(parseInt(n, 16)))
    .replaceAll('&quot;', '"')
    .replaceAll('&#39;', "'")
    .replaceAll('&lt;', '<')
    .replaceAll('&gt;', '>')
    .replaceAll('&amp;', '&');
}

// ───────────────────────── Mensagens ICU ─────────────────────────

type MessageTree = { [key: string]: string | MessageTree };

/** Recolhe os textos literais (sem variáveis nem sintaxe de plural) de uma mensagem ICU. */
function collectLiterals(elements: MessageFormatElement[], out: string[]) {
  for (const el of elements) {
    if (el.type === TYPE.literal) out.push(el.value);
    else if (el.type === TYPE.plural || el.type === TYPE.select) {
      for (const option of Object.values(el.options)) collectLiterals(option.value, out);
    } else if (el.type === TYPE.tag) collectLiterals(el.children, out);
  }
}

function replaceLiterals(elements: MessageFormatElement[], map: Map<string, string>) {
  for (const el of elements) {
    if (el.type === TYPE.literal) el.value = map.get(el.value) ?? el.value;
    else if (el.type === TYPE.plural || el.type === TYPE.select) {
      for (const option of Object.values(el.options)) replaceLiterals(option.value, map);
    } else if (el.type === TYPE.tag) replaceLiterals(el.children, map);
  }
}

/** Separa espaços nas pontas (o tradutor costuma removê-los) do núcleo a traduzir. */
function splitWhitespace(s: string) {
  const m = /^(\s*)([\s\S]*?)(\s*)$/.exec(s);
  return { lead: m?.[1] ?? '', core: m?.[2] ?? s, trail: m?.[3] ?? '' };
}

/** Textos únicos a traduzir numa árvore de mensagens (para pedir de uma vez, com cache). */
export function translatableTexts(messages: MessageTree): string[] {
  const texts = new Set<string>();
  const walk = (tree: MessageTree) => {
    for (const value of Object.values(tree)) {
      if (typeof value !== 'string') {
        walk(value);
        continue;
      }
      const literals: string[] = [];
      collectLiterals(parse(value), literals);
      for (const lit of literals) {
        const { core } = splitWhitespace(lit);
        if (/\p{L}/u.test(core)) texts.add(core);
      }
    }
  };
  walk(messages);
  return [...texts];
}

/**
 * Reconstrói a árvore de mensagens com os literais traduzidos, preservando variáveis,
 * plurais e espaços. `translations` mapeia texto original → texto traduzido.
 */
export function applyMessageTranslations<T extends MessageTree>(
  messages: T,
  translations: ReadonlyMap<string, string>,
): T {
  const walk = (tree: MessageTree): MessageTree =>
    Object.fromEntries(
      Object.entries(tree).map(([key, value]) => {
        if (typeof value !== 'string') return [key, walk(value)];
        const ast = parse(value);
        const literals: string[] = [];
        collectLiterals(ast, literals);
        const map = new Map<string, string>();
        for (const lit of literals) {
          const { lead, core, trail } = splitWhitespace(lit);
          const translated = translations.get(core);
          if (translated !== undefined) map.set(lit, `${lead}${translated}${trail}`);
        }
        replaceLiterals(ast, map);
        return [key, printAST(ast)];
      }),
    );
  return walk(messages) as T;
}
