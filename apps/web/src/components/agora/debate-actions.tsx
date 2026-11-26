'use client';

import { buttonVariants, cn } from '@republica/ui';
import { Bell, BellRing, ThumbsUp } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState, useTransition } from 'react';
import { Link, usePathname } from '@/i18n/navigation';
import { endorseDebateAction, followDebateAction } from '@/lib/agora/actions';
import { signInPath } from '@/lib/auth/paths';

interface State {
  endorsed: boolean;
  supportCount: number;
  following: boolean;
  followerCount: number;
}

/**
 * Apoiar e seguir um debate (2.8b). A página não está em cache: o estado inicial vem do
 * servidor. Marca logo e, se a API recusar, volta ao que estava. Sem sessão, são ligações
 * para entrar e voltar. Só as contagens são públicas.
 */
export function DebateActions({
  debateId,
  signedIn,
  initial,
}: {
  debateId: string;
  signedIn: boolean;
  initial: State;
}) {
  const t = useTranslations('agora.debate');
  const tCount = useTranslations('agora.debates');
  const pathname = usePathname();
  const [state, setState] = useState(initial);
  const [error, setError] = useState(false);
  const [pending, startTransition] = useTransition();
  const button = (active: boolean) =>
    cn(buttonVariants({ variant: active ? 'primary' : 'secondary', size: 'sm' }), 'gap-2');
  const counts = (
    <p className="text-body-sm text-fg-muted" aria-live="polite">
      {tCount('supports', { count: state.supportCount })}
      {' · '}
      {tCount('followers', { count: state.followerCount })}
    </p>
  );

  if (!signedIn) {
    return (
      <div className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center gap-3">
          <Link href={signInPath(pathname)} className={button(false)}>
            <ThumbsUp aria-hidden className="size-4" />
            {t('endorse')}
            <span className="sr-only"> — {t('signInToAct')}</span>
          </Link>
          <Link href={signInPath(pathname)} className={button(false)}>
            <Bell aria-hidden className="size-4" />
            {t('follow')}
            <span className="sr-only"> — {t('signInToAct')}</span>
          </Link>
        </div>
        {counts}
      </div>
    );
  }

  function endorse() {
    const before = state;
    startTransition(async () => {
      setError(false);
      setState({
        ...before,
        endorsed: !before.endorsed,
        supportCount: before.supportCount + (before.endorsed ? -1 : 1),
      });
      const result = await endorseDebateAction(debateId, !before.endorsed);
      if (result.ok) setState((s) => ({ ...s, ...result.data }));
      else {
        setState(before);
        setError(true);
      }
    });
  }

  function follow() {
    const before = state;
    startTransition(async () => {
      setError(false);
      setState({
        ...before,
        following: !before.following,
        followerCount: before.followerCount + (before.following ? -1 : 1),
      });
      const result = await followDebateAction(debateId, !before.following);
      if (result.ok) setState((s) => ({ ...s, ...result.data }));
      else {
        setState(before);
        setError(true);
      }
    });
  }

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          aria-pressed={state.endorsed}
          className={button(state.endorsed)}
          disabled={pending}
          onClick={endorse}
        >
          <ThumbsUp aria-hidden className="size-4" />
          {state.endorsed ? t('endorsed') : t('endorse')}
        </button>
        <button
          type="button"
          aria-pressed={state.following}
          className={button(state.following)}
          disabled={pending}
          onClick={follow}
        >
          {state.following ? (
            <BellRing aria-hidden className="size-4" />
          ) : (
            <Bell aria-hidden className="size-4" />
          )}
          {state.following ? t('following') : t('follow')}
        </button>
      </div>
      {counts}
      <p className="text-caption text-fg-muted">{t('followNote')}</p>
      {error && (
        <p role="alert" className="text-caption font-semibold text-negative">
          {t('error')}
        </p>
      )}
    </div>
  );
}
