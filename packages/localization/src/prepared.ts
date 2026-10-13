import kea from '../messages/kea.json' with { type: 'json' };
import ptPT from '../messages/pt-PT.json' with { type: 'json' };

/**
 * Idiomas por tradução NOSSA em preparação. Só entram no seletor (UI_LOCALES) quando a
 * cobertura chegar a 100 % e a tradução tiver sido revista por uma pessoa.
 *
 * Kriolu (kea): variante e ortografia (ALUPEC) a confirmar com a equipa de tradução.
 */
export const PREPARED_LOCALES = {
  kea: { name: 'Kriolu', messages: kea as Tree },
} as const;
export type PreparedLocale = keyof typeof PREPARED_LOCALES;

type Tree = { [key: string]: string | Tree };

function leafKeys(tree: Tree, prefix = ''): string[] {
  return Object.entries(tree).flatMap(([k, v]) =>
    typeof v === 'string' ? [`${prefix}${k}`] : leafKeys(v, `${prefix}${k}.`),
  );
}

/** Progresso da tradução face ao português (base). */
export function translationCoverage(locale: PreparedLocale) {
  const base = leafKeys(ptPT);
  const done = new Set(leafKeys(PREPARED_LOCALES[locale].messages));
  const translated = base.filter((k) => done.has(k));
  return {
    total: base.length,
    translated: translated.length,
    percent: Math.round((translated.length / base.length) * 1000) / 10,
    missing: base.filter((k) => !done.has(k)),
  };
}
