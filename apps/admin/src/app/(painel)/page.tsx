import { ArrowRight } from 'lucide-react';
import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import Link from 'next/link';
import { canSee, SECTION_PATHS, type Section } from '@/lib/access';
import { getMe } from '@/lib/auth/server';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('admin.dashboard');
  return { title: t('title') };
}

/**
 * Início do painel da plataforma: as secções a que a conta tem acesso. O conteúdo das
 * organizações (propostas, notícias e documentos) é gerido no painel de cada uma (3B.8c-3b).
 */
export default async function DashboardPage() {
  const t = await getTranslations('admin');
  const me = await getMe();
  const permissions = me?.permissions ?? [];
  const sections = (Object.keys(SECTION_PATHS) as Section[]).filter((s) => canSee(permissions, s));
  return (
    <div className="flex max-w-6xl flex-col gap-6">
      <header className="flex flex-col gap-1">
        <h1 className="font-editorial text-h2 text-fg">
          {t('dashboard.greeting', { name: me?.profile.displayName ?? t('user.noName') })}
        </h1>
        <p className="max-w-prose text-body text-fg-muted">{t('dashboard.intro')}</p>
      </header>
      <section aria-labelledby="seccoes" className="flex flex-col gap-3">
        <h2 id="seccoes" className="font-heading text-h5 text-fg">
          {t('dashboard.sections')}
        </h2>
        <ul className="grid gap-3 tablet:grid-cols-2 desktop:grid-cols-3">
          {sections.map((s) => (
            <li key={s}>
              <Link
                href={SECTION_PATHS[s]}
                className="flex min-h-11 items-center justify-between gap-3 rounded-lg border border-line bg-card px-4 py-3 text-body-sm font-semibold text-fg hover:border-fg-muted"
              >
                {t(`nav.${s}`)}
                <ArrowRight aria-hidden className="size-4 text-fg-muted" />
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
