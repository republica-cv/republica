import { LEGAL_TEXT_VERSION } from '@republica/validation';
import { TriangleAlert } from 'lucide-react';
import { getTranslations } from 'next-intl/server';

/** Secções de cada texto, pela ordem em que aparecem (textos em legal.<doc>.<secção>). */
export const LEGAL_SECTIONS = {
  terms: ['account', 'conduct', 'demo', 'changes'],
  privacy: ['controller', 'data', 'purposes', 'processors', 'rights'],
} as const;

/**
 * Termos e privacidade **provisórios** (ADR-016): o que se aceita no registo, com a versão
 * guardada em `consents`. Só factos sobre o que a plataforma faz hoje; o resto fica "a
 * definir" até haver texto aprovado por jurista.
 */
export async function LegalPage({ doc }: { doc: keyof typeof LEGAL_SECTIONS }) {
  const t = await getTranslations('legal');
  return (
    <article className="mx-auto flex max-w-3xl flex-col gap-6 px-4 py-12">
      <header className="flex flex-col gap-3">
        <h1 className="font-editorial text-h1 text-fg">{t(`${doc}.title`)}</h1>
        <p className="text-caption text-fg-muted">
          {t('version', { version: LEGAL_TEXT_VERSION })}
        </p>
        <p
          role="note"
          className="flex items-start gap-2 rounded-md bg-caution/10 p-3 text-body-sm text-fg"
        >
          <TriangleAlert aria-hidden className="mt-0.5 size-4 shrink-0 text-caution" />
          {t('provisional')}
        </p>
        <p className="text-body text-fg-muted">{t(`${doc}.intro`)}</p>
      </header>
      {LEGAL_SECTIONS[doc].map((section) => (
        <section key={section} aria-labelledby={`sec-${section}`} className="flex flex-col gap-2">
          <h2 id={`sec-${section}`} className="font-heading text-h4 text-fg">
            {t(`${doc}.${section}.title`)}
          </h2>
          <p className="text-body text-fg">{t(`${doc}.${section}.body`)}</p>
        </section>
      ))}
    </article>
  );
}
