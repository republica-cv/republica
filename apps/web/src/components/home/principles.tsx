import { Cpu, Landmark, Leaf, Scale, Sparkles } from 'lucide-react';
import { getTranslations } from 'next-intl/server';

const PRINCIPLES = [
  { key: 'freedom', icon: Sparkles, tone: 'text-cat-1 bg-cat-1/10' },
  { key: 'ruleOfLaw', icon: Scale, tone: 'text-cat-2 bg-cat-2/10' },
  { key: 'democracy', icon: Landmark, tone: 'text-cat-5 bg-cat-5/10' },
  { key: 'innovation', icon: Cpu, tone: 'text-cat-4 bg-cat-4/10' },
  { key: 'sustainability', icon: Leaf, tone: 'text-cat-3 bg-cat-3/10' },
] as const;

/** Princípios (especificação §1), em fila com ícone circular, como na maqueta. */
export async function Principles() {
  const t = await getTranslations('home.principles');
  return (
    <section aria-labelledby="principios-titulo">
      <h2 id="principios-titulo" className="sr-only">
        {t('title')}
      </h2>
      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 desktop:grid-cols-5">
        {PRINCIPLES.map(({ key, icon: Icon, tone }) => (
          <li
            key={key}
            className="flex flex-col items-center gap-2 rounded-lg bg-card p-4 text-center shadow-sm"
          >
            <span className={`flex size-12 items-center justify-center rounded-full ${tone}`}>
              <Icon aria-hidden className="size-6" />
            </span>
            <span className="text-body-sm font-medium text-fg">{t(key)}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
