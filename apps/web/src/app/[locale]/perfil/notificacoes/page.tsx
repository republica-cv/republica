import { Button, Card, ErrorState, FormMessage } from '@republica/ui';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { privateMetadata } from '@/components/auth/auth-card';
import { PageHeader, PageShell } from '@/components/content/page-header';
import { load } from '@/lib/api';
import { authedApi, requireMe } from '@/lib/auth/server';
import { updatePreferencesAction } from '@/lib/notifications/actions';
import { searchParam } from '@/lib/seo';

export async function generateMetadata({ params }: PageProps<'/[locale]/perfil/notificacoes'>) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'notifications.preferences' });
  return privateMetadata(t('title'));
}

/**
 * Preferências de notificação (entrega 2.5): por tema, dentro da app e por email. A
 * segurança da conta não se desliga (a API garante-o; aqui só se mostra).
 */
export default async function NotificationPreferencesPage({
  params,
  searchParams,
}: PageProps<'/[locale]/perfil/notificacoes'>) {
  const { locale } = await params;
  setRequestLocale(locale);
  await requireMe(locale, '/perfil/notificacoes');
  const t = await getTranslations('notifications');
  const tp = await getTranslations('account');
  const query = await searchParams;
  const prefs = await load(
    async () => (await (await authedApi(locale)).me.notifications.preferences()).data,
  );

  return (
    <PageShell>
      <PageHeader
        title={t('preferences.title')}
        intro={t('preferences.intro')}
        crumbs={[{ label: tp('title'), href: '/perfil' }, { label: t('preferences.title') }]}
      />
      {searchParam(query, 'guardado') && (
        <FormMessage tone="success">{t('preferences.saved')}</FormMessage>
      )}
      {searchParam(query, 'erro') && (
        <FormMessage tone="error">{t('preferences.error')}</FormMessage>
      )}
      {!prefs.ok ? (
        <ErrorState message={t('error')} />
      ) : (
        <form action={updatePreferencesAction} className="flex max-w-3xl flex-col gap-4">
          <input type="hidden" name="locale" value={locale} />
          {prefs.data.map((p) => (
            <Card key={p.category} className="p-5">
              <fieldset className="flex flex-col gap-3">
                <legend className="font-heading text-h6 text-fg">
                  {t(`categories.${p.category}.title`)}
                </legend>
                <p className="text-body-sm text-fg-muted">{t(`categories.${p.category}.hint`)}</p>
                <div className="flex flex-wrap gap-x-6">
                  {(['inApp', 'email'] as const).map((channel) => (
                    <label
                      key={channel}
                      className="flex min-h-11 items-center gap-2 text-body-sm text-fg"
                    >
                      <input
                        type="checkbox"
                        name={`${p.category}:${channel}`}
                        defaultChecked={p[channel]}
                        disabled={p.locked}
                        className="size-5 accent-primary"
                      />
                      {t(`preferences.${channel}`)}
                    </label>
                  ))}
                </div>
                {p.locked && (
                  <p className="text-caption text-fg-muted">{t('preferences.locked')}</p>
                )}
              </fieldset>
            </Card>
          ))}
          <div>
            <Button type="submit">{t('preferences.save')}</Button>
          </div>
        </form>
      )}
    </PageShell>
  );
}
