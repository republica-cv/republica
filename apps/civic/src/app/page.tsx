import { buttonVariants, EmptyState, ErrorState } from '@republica/ui';
import { getLocale, getTranslations } from 'next-intl/server';
import { Landmark } from 'lucide-react';
import Link from 'next/link';
import { ConsultationSummary } from '@/components/consultation';
import { Page } from '@/components/shell';
import { authedApi, getFlags, getMe, load } from '@/lib/auth/server';

/**
 * Início do espaço cívico: as consultas abertas (com sessão, cada uma diz se já respondeu
 * ou se é para outro território) e o espaço das assembleias, ainda vazio.
 */
export default async function HomePage() {
  const t = await getTranslations();
  const locale = await getLocale();
  const [me, flags] = await Promise.all([getMe(), getFlags()]);
  const consultationsOn = flags.consultations === true;
  const open = consultationsOn
    ? await load(async () => (await authedApi()).consultations.list({ phase: 'open', limit: 5 }))
    : null;

  return (
    <Page>
      <header className="flex flex-col gap-2">
        <h1 className="font-editorial text-h2 text-fg">{t('civic.home.title')}</h1>
        {me?.profile.displayName && (
          <p className="text-body text-fg">
            {t('civic.home.greeting', { name: me.profile.displayName })}
          </p>
        )}
        <p className="max-w-3xl text-body text-fg-muted">{t('civic.home.intro')}</p>
      </header>

      {open && (
        <section aria-labelledby="abertas" className="flex flex-col gap-4">
          <h2 id="abertas" className="font-heading text-h4 text-fg">
            {t('civic.home.open')}
          </h2>
          {!open.ok ? (
            <ErrorState message={t('consultations.error')} />
          ) : open.data.data.length === 0 ? (
            <EmptyState message={t('consultations.empty.open')} />
          ) : (
            <ul className="flex flex-col gap-4">
              {open.data.data.map((c) => (
                <li key={c.id}>
                  <ConsultationSummary c={c} locale={locale} />
                </li>
              ))}
            </ul>
          )}
          <div>
            <Link
              href="/consultas"
              className={buttonVariants({ variant: 'secondary', size: 'sm' })}
            >
              {t('civic.home.seeAll')}
            </Link>
          </div>
        </section>
      )}

      <section aria-labelledby="assembleias" className="flex flex-col gap-4">
        <h2 id="assembleias" className="font-heading text-h4 text-fg">
          {t('civic.home.assemblies')}
        </h2>
        <EmptyState icon={Landmark} message={t('civic.assemblies.empty')} />
      </section>
    </Page>
  );
}
