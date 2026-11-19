import { EmptyState, ErrorState } from '@republica/ui';
import type { AdminFlag } from '@republica/validation';
import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { FlagCard } from '@/components/flag-card';
import { authedApi, getMe } from '@/lib/auth/server';
import { canManageFlags } from '@/lib/flags/access';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('admin.flags');
  return { title: t('title') };
}

/**
 * Feature flags (docs/feature-flags.md): ligar e desligar funcionalidades sem nova
 * versão. Só com feature_flag:manage (a API decide; aqui só se evita o pedido).
 */
export default async function FlagsPage() {
  const t = await getTranslations('admin.flags');
  const me = await getMe();
  const allowed = me !== null && canManageFlags(me);
  let flags: AdminFlag[] | null = null;
  if (allowed) {
    flags = await (
      await authedApi()
    ).admin.flags
      .list()
      .then((r) => r.data)
      .catch(() => null);
  }

  return (
    <div className="flex max-w-3xl flex-col gap-6">
      <header className="flex flex-col gap-1">
        <h1 className="font-editorial text-h2 text-fg">{t('title')}</h1>
        <p className="text-body text-fg-muted">{t('intro')}</p>
      </header>
      {!allowed ? (
        <ErrorState message={t('noPermission')} />
      ) : flags === null ? (
        <ErrorState message={t('error')} />
      ) : flags.length === 0 ? (
        <EmptyState message={t('empty')} />
      ) : (
        flags.map((flag) => <FlagCard key={flag.key} flag={flag} />)
      )}
    </div>
  );
}
