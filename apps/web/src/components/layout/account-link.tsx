'use client';

import { Button } from '@republica/ui';
import { UserRound } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useSyncExternalStore } from 'react';
import { Link } from '@/i18n/navigation';

const HINT = 'republica_session=1';

const noop = () => () => undefined;

/**
 * Lê o sinal "há sessão" (cookie sem dados) no navegador; no servidor é sempre
 * "sem sessão". As páginas públicas continuam estáticas e quem tem sessão vê
 * "Perfil" em vez de "Entrar".
 */
export function useSignedInHint() {
  return useSyncExternalStore(
    noop,
    () => document.cookie.split('; ').includes(HINT),
    () => false,
  );
}

export function AccountLink() {
  const t = useTranslations();
  const signedIn = useSignedInHint();
  return (
    <Button asChild size="sm" variant="secondary" className="hidden sm:inline-flex">
      {signedIn ? (
        <Link href="/perfil">
          <UserRound aria-hidden />
          {t('nav.profile')}
        </Link>
      ) : (
        <Link href="/entrar">{t('topbar.signIn')}</Link>
      )}
    </Button>
  );
}
