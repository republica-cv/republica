import { formatDateTime } from '@republica/localization/format';
import { buttonVariants, Card } from '@republica/ui';
import { ClipboardList } from 'lucide-react';
import { getTranslations } from 'next-intl/server';
import { Link } from '@/i18n/navigation';
import { load, serverApi } from '@/lib/api';
import { consultationsPath } from '@/lib/consultations/present';

/**
 * Consulta sobre a proposta (entrega 2.7b), na página da proposta: a aberta ou, se não
 * houver, a última fechada. Pública e em cache (sem dados pessoais); sem consulta, nada.
 */
export async function ConsultationOnProposal({
  proposalId,
  locale,
}: {
  proposalId: string;
  locale: string;
}) {
  const api = serverApi(locale);
  const open = await load(() => api.consultations.list({ proposalId, phase: 'open', limit: 1 }));
  const closed =
    open.ok && open.data.data.length === 0
      ? await load(() => api.consultations.list({ proposalId, phase: 'closed', limit: 1 }))
      : null;
  const c = (open.ok && open.data.data[0]) || (closed?.ok && closed.data.data[0]) || null;
  if (!c) return null;
  const t = await getTranslations('consultations');
  const date = formatDateTime(c.closesAt, locale) ?? '';

  return (
    <Card className="flex flex-col gap-3 border-l-4 border-l-brand p-5">
      <section aria-labelledby="sec-consulta" className="flex flex-col gap-3">
        <h2 id="sec-consulta" className="flex items-center gap-2 font-heading text-h5 text-fg">
          <ClipboardList aria-hidden className="size-5 text-link" />
          {t('onProposalCard.title')}
        </h2>
        <p className="text-body text-fg">
          {c.phase === 'open'
            ? t('onProposalCard.open', { date })
            : t('onProposalCard.closed', { date })}
        </p>
        <div>
          <Link
            href={consultationsPath({ id: c.id })}
            className={buttonVariants({
              variant: c.phase === 'open' ? 'primary' : 'secondary',
              size: 'sm',
            })}
          >
            {c.phase === 'open' ? t('open') : t('seeResults')}
            <span className="sr-only">: {c.title}</span>
          </Link>
        </div>
        <p className="text-caption text-fg-muted">{t('indicative')}</p>
      </section>
    </Card>
  );
}
