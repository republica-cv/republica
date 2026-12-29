import { Card } from '@republica/ui';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { GroupForm } from '@/components/agora/forms';
import { PageHeader, PageShell } from '@/components/content/page-header';
import { ClientMessages } from '@/i18n/client-messages';
import { Link } from '@/i18n/navigation';
import { requireMe } from '@/lib/auth/server';
import { getFlags, isFlagOn } from '@/lib/flags';
import { sectionPath } from '@republica/deep-links';

export async function generateMetadata({
  params,
}: PageProps<'/[locale]/agora/grupos/novo'>): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'agora.form' });
  return { title: t('createGroupTitle'), robots: { index: false } };
}

/**
 * Criar um grupo (entrega 2.8b): qualquer membro, sobre qualquer tema. Sem permissão,
 * explica como ser membro (a API decide sempre). Só com a flag `agora`.
 */
export default async function NewGroupPage({ params }: PageProps<'/[locale]/agora/grupos/novo'>) {
  const { locale } = await params;
  setRequestLocale(locale);
  if (!isFlagOn(await getFlags(locale), 'agora')) notFound();
  const me = await requireMe(locale, '/agora/grupos/novo');
  const t = await getTranslations('agora');
  const tNav = await getTranslations('nav');

  return (
    <PageShell>
      <PageHeader
        title={t('form.createGroupTitle')}
        intro={t('form.createGroupIntro')}
        crumbs={[
          { label: tNav('agora'), href: '/agora' },
          { label: t('groups.title'), href: '/agora/grupos' },
          { label: t('form.createGroupTitle') },
        ]}
      >
        <p className="max-w-3xl text-body-sm text-fg-muted">
          {t.rich('rules', {
            rules: (chunks) => (
              <Link href="/termos" className="text-link underline underline-offset-2">
                {chunks}
              </Link>
            ),
          })}
        </p>
      </PageHeader>

      <Card className="max-w-3xl p-5">
        {me.permissions.includes('group:create') ? (
          <ClientMessages namespaces={['agora']}>
            <GroupForm />
          </ClientMessages>
        ) : (
          <p className="text-body text-fg">
            {t.rich('groups.membersOnly', {
              link: (chunks) => (
                <Link
                  href={sectionPath('membership')}
                  className="font-semibold text-link underline underline-offset-2"
                >
                  {chunks}
                </Link>
              ),
            })}
          </p>
        )}
      </Card>
    </PageShell>
  );
}
