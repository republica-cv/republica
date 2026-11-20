import type { EndorsementState } from '@republica/validation';
import { buttonVariants, cn } from '@republica/ui';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { ThumbsUp } from 'lucide-react';
import { useTranslations } from 'use-intl';
import { useApi } from '@/lib/api';
import { useSession } from '@/lib/session';

/**
 * Apoiar uma proposta (nível 1 de voto, entrega 2.3): muda logo ao carregar; se a API
 * recusar (ou não houver rede), volta atrás com aviso. Só a contagem é pública.
 * Sem sessão, leva a "Entrar".
 */
export function EndorseButton({
  proposalId,
  initialCount,
}: {
  proposalId: string;
  initialCount: number;
}) {
  const t = useTranslations('endorsements');
  const { status } = useSession();
  const signedIn = status === 'signedIn';
  const api = useApi();
  const client = useQueryClient();
  // Na chave "me": sair da sessão apaga-a com o resto dos dados da conta.
  const key = ['me', 'endorsement', proposalId];
  const state = useQuery({
    queryKey: key,
    queryFn: () => api.me.endorsements.get(proposalId),
    enabled: signedIn,
  });
  const count = state.data?.supportCount ?? initialCount;
  const endorsed = signedIn && (state.data?.endorsed ?? false);

  const toggle = useMutation({
    mutationFn: (endorse: boolean) =>
      endorse ? api.me.endorsements.endorse(proposalId) : api.me.endorsements.withdraw(proposalId),
    onMutate: async (endorse: boolean) => {
      await client.cancelQueries({ queryKey: key });
      const previous = client.getQueryData<EndorsementState>(key);
      client.setQueryData<EndorsementState>(key, {
        endorsed: endorse,
        supportCount: count + (endorse ? 1 : -1),
      });
      return { previous };
    },
    onError: (_error, _endorse, context) => client.setQueryData(key, context?.previous),
    onSuccess: (next) => client.setQueryData(key, next),
  });

  const counter = (
    <span className="text-body-sm text-fg-muted" aria-live="polite">
      {t('count', { count })}
    </span>
  );
  const base = 'gap-2';

  if (!signedIn) {
    return (
      <div className="flex flex-wrap items-center gap-3">
        <Link
          to="/entrar"
          className={cn(buttonVariants({ variant: 'secondary', size: 'sm' }), base)}
        >
          <ThumbsUp aria-hidden className="size-4" />
          {t('endorse')}
          <span className="sr-only"> — {t('signInToEndorse')}</span>
        </Link>
        {counter}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-1">
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          aria-pressed={endorsed}
          disabled={state.isPending || toggle.isPending}
          className={cn(
            buttonVariants({ variant: endorsed ? 'primary' : 'secondary', size: 'sm' }),
            base,
          )}
          onClick={() => toggle.mutate(!endorsed)}
        >
          <ThumbsUp aria-hidden className="size-4" />
          {endorsed ? t('endorsed') : t('endorse')}
        </button>
        {counter}
      </div>
      {toggle.isError && (
        <p role="alert" className="text-caption font-semibold text-negative">
          {t('error')}
        </p>
      )}
    </div>
  );
}
