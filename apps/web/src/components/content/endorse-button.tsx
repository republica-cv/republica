'use client';

import { buttonVariants, cn } from '@republica/ui';
import { ThumbsUp } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useEffect, useState, useTransition } from 'react';
import { Link, usePathname } from '@/i18n/navigation';
import { signInPath } from '@/lib/auth/paths';
import {
  endorsementStateAction,
  setEndorsementAction,
  type EndorsementButtonState,
} from '@/lib/endorsements/actions';

/**
 * Apoiar uma proposta (nível 1 de voto): botão de alternar com a contagem pública ao lado.
 * Sem sessão, é uma ligação para entrar e voltar. Só a contagem é pública.
 */
export function EndorseButton({
  proposalId,
  initialCount,
}: {
  proposalId: string;
  /** Contagem da página (em cache); a atual chega com o estado. */
  initialCount: number;
}) {
  const t = useTranslations('endorsements');
  const pathname = usePathname();
  const [state, setState] = useState<EndorsementButtonState | null>(null);
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    let active = true;
    void endorsementStateAction(proposalId).then((s) => {
      if (active) setState(s);
    });
    return () => {
      active = false;
    };
  }, [proposalId]);

  const count = state?.supportCount ?? initialCount;
  const className = cn(buttonVariants({ variant: 'secondary', size: 'sm' }), 'gap-2');
  const counter = (
    <span className="text-body-sm text-fg-muted" aria-live="polite">
      {t('count', { count })}
    </span>
  );

  if (state && !state.signedIn) {
    return (
      <div className="flex flex-wrap items-center gap-3">
        <Link href={signInPath(pathname)} className={className}>
          <ThumbsUp aria-hidden className="size-4" />
          {t('endorse')}
          <span className="sr-only"> — {t('signInToEndorse')}</span>
        </Link>
        {counter}
      </div>
    );
  }

  const endorsed = state?.endorsed ?? false;
  return (
    <div className="flex flex-col gap-1">
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          aria-pressed={endorsed}
          className={cn(
            buttonVariants({ variant: endorsed ? 'primary' : 'secondary', size: 'sm' }),
            'gap-2',
          )}
          disabled={state === null || pending}
          onClick={() =>
            startTransition(async () => {
              // Marca logo; se a API recusar, volta ao estado confirmado.
              setState({
                signedIn: true,
                endorsed: !endorsed,
                supportCount: count + (endorsed ? -1 : 1),
              });
              setState(await setEndorsementAction(proposalId, !endorsed));
            })
          }
        >
          <ThumbsUp aria-hidden className="size-4" />
          {endorsed ? t('endorsed') : t('endorse')}
        </button>
        {counter}
      </div>
      {state?.error && (
        <p role="alert" className="text-caption font-semibold text-negative">
          {t('error')}
        </p>
      )}
    </div>
  );
}
