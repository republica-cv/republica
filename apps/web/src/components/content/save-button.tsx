'use client';

import type { SavedTargetType } from '@republica/validation';
import { buttonVariants, cn } from '@republica/ui';
import { Bookmark, BookmarkCheck } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useEffect, useState, useTransition } from 'react';
import { Link, usePathname } from '@/i18n/navigation';
import { signInPath } from '@/lib/auth/paths';
import { savedStateAction, setSavedAction, type SavedState } from '@/lib/saved/actions';

/**
 * Guardar ou retirar um conteúdo (aparece em todos os dispositivos da conta). Sem sessão,
 * é uma ligação para entrar e voltar a esta página.
 */
export function SaveButton({
  targetType,
  targetId,
}: {
  targetType: SavedTargetType;
  targetId: string;
}) {
  const t = useTranslations('saved');
  const pathname = usePathname();
  const [state, setState] = useState<SavedState | null>(null);
  const [pending, startTransition] = useTransition();
  const ref = { targetType, targetId };

  useEffect(() => {
    let active = true;
    void savedStateAction({ targetType, targetId }).then((s) => {
      if (active) setState(s);
    });
    return () => {
      active = false;
    };
  }, [targetType, targetId]);

  const className = cn(buttonVariants({ variant: 'secondary', size: 'sm' }), 'gap-2');
  if (state && !state.signedIn) {
    return (
      <Link href={signInPath(pathname)} className={className}>
        <Bookmark aria-hidden className="size-4" />
        {t('save')}
        <span className="sr-only"> — {t('signInToSave')}</span>
      </Link>
    );
  }

  const saved = state?.saved ?? false;
  const Icon = saved ? BookmarkCheck : Bookmark;
  return (
    <button
      type="button"
      className={className}
      disabled={state === null || pending}
      onClick={() =>
        startTransition(async () => {
          // Marca logo; se a API recusar, volta ao estado confirmado.
          setState({ signedIn: true, saved: !saved });
          setState(await setSavedAction(ref, !saved));
        })
      }
    >
      <Icon aria-hidden className="size-4" />
      {saved ? t('saved') : t('save')}
    </button>
  );
}
