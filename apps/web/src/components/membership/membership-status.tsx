import { formatDate } from '@republica/localization/format';
import { Button, Card, FormMessage } from '@republica/ui';
import { ONBOARDING_STEPS, type Membership } from '@republica/validation';
import { Check } from 'lucide-react';
import { getLocale, getTranslations } from 'next-intl/server';
import { Link } from '@/i18n/navigation';
import { cancelMembershipAction, completeOnboardingStepAction } from '@/lib/membership/actions';
import { sectionPath } from '@republica/deep-links';

const ONBOARDING_LINKS = { profile: '/perfil', explore: sectionPath('proposals') } as const;

/** Estado do pedido (pendente, aprovado, recusado, cancelado) com a ação que cabe. */
export async function MembershipStatus({ membership }: { membership: Membership }) {
  const t = await getTranslations('membership');
  const locale = await getLocale();
  const requested = formatDate(membership.requestedAt, locale) ?? '';
  const decided = formatDate(membership.decidedAt, locale) ?? '';
  const active = membership.status === 'pending' || membership.status === 'approved';

  return (
    <Card className="p-5">
      <section aria-labelledby="sec-estado" className="flex flex-col gap-3">
        <h2 id="sec-estado" className="font-heading text-h5 text-fg">
          {t('statuses.' + membership.status)}
        </h2>
        {membership.status === 'pending' && (
          <p className="text-body text-fg">{t('status.pending', { date: requested })}</p>
        )}
        {membership.status === 'approved' && (
          <p className="text-body text-fg">{t('status.approved', { date: decided })}</p>
        )}
        {membership.status === 'rejected' && (
          <>
            <p className="text-body text-fg">{t('status.rejected', { date: requested })}</p>
            {membership.decisionNote && (
              <p className="text-body-sm text-fg-muted">
                {t('status.rejectedNote', { note: membership.decisionNote })}
              </p>
            )}
            <p className="text-body-sm text-fg-muted">{t('status.again')}</p>
          </>
        )}
        {membership.status === 'cancelled' && (
          <p className="text-body text-fg">{t('status.cancelled')}</p>
        )}
        {active && (
          // Confirmação antes de cancelar: sem ações destrutivas num só clique.
          <details className="rounded-md border border-line p-3">
            <summary className="min-h-11 cursor-pointer content-center text-body-sm font-semibold text-fg">
              {membership.status === 'pending' ? t('cancel.pending') : t('cancel.member')}
            </summary>
            <form action={cancelMembershipAction} className="mt-2 flex flex-col gap-3">
              <input type="hidden" name="locale" value={locale} />
              <p className="text-body-sm text-fg">
                {membership.status === 'pending'
                  ? t('cancel.confirmPending')
                  : t('cancel.confirmMember')}
              </p>
              <div>
                <Button type="submit" variant="secondary" size="sm">
                  {t('cancel.confirm')}
                </Button>
              </div>
            </form>
          </details>
        )}
      </section>
    </Card>
  );
}

/** Acolhimento de um membro novo: passos guardados no servidor (continua noutro dispositivo). */
export async function Onboarding({ done }: { done: readonly string[] }) {
  const t = await getTranslations('membership.onboarding');
  const locale = await getLocale();
  const complete = ONBOARDING_STEPS.every((step) => done.includes(step));

  return (
    <Card className="p-5">
      <section id="acolhimento" aria-labelledby="sec-acolhimento" className="flex flex-col gap-4">
        <header className="flex flex-col gap-1">
          <h2 id="sec-acolhimento" className="font-heading text-h5 text-fg">
            {t('title')}
          </h2>
          <p className="text-body-sm text-fg-muted">{t('intro')}</p>
          <p className="text-caption text-fg-muted">
            {t('progress', { done: done.length, total: ONBOARDING_STEPS.length })}
          </p>
        </header>
        {complete && <FormMessage tone="success">{t('complete')}</FormMessage>}
        <ol className="flex flex-col gap-3">
          {ONBOARDING_STEPS.map((step, index) => {
            const isDone = done.includes(step);
            const link = step in ONBOARDING_LINKS ? ONBOARDING_LINKS[step as 'profile'] : null;
            return (
              <li key={step} className="flex flex-col gap-2 rounded-md border border-line p-4">
                <h3 className="flex items-center gap-2 text-body font-semibold text-fg">
                  <span className="text-fg-muted">{index + 1}.</span> {t(`${step}.title`)}
                  {isDone && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-positive/10 px-2 py-0.5 text-caption text-positive">
                      <Check aria-hidden className="size-3.5" />
                      {t('done')}
                    </span>
                  )}
                </h3>
                <p className="text-body-sm text-fg">{t(`${step}.body`)}</p>
                <div className="flex flex-wrap items-center gap-3">
                  {link && (
                    <Link
                      href={link}
                      className="inline-flex min-h-11 items-center text-body-sm font-semibold text-link underline underline-offset-2"
                    >
                      {t(`${step as 'profile' | 'explore'}.action`)}
                    </Link>
                  )}
                  {!isDone && (
                    <form action={completeOnboardingStepAction}>
                      <input type="hidden" name="locale" value={locale} />
                      <input type="hidden" name="step" value={step} />
                      <Button type="submit" size="sm" variant="secondary">
                        {t('markDone')}
                      </Button>
                    </form>
                  )}
                </div>
              </li>
            );
          })}
        </ol>
      </section>
    </Card>
  );
}
