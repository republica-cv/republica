'use client';

import { cn } from '@republica/ui';
import { Bell } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import { Link, usePathname } from '@/i18n/navigation';
import { unreadCountAction } from '@/lib/notifications/actions';
import { useSignedInHint } from './account-link';

/**
 * Sino das notificações (entrega 2.5): só com sessão. A contagem pede-se ao abrir, a
 * cada mudança de página (o topo não se volta a desenhar) e quando a janela volta a ter
 * foco. As páginas públicas continuam estáticas.
 */
export function NotificationsBell() {
  const t = useTranslations('topbar');
  const signedIn = useSignedInHint();
  const pathname = usePathname();
  const [count, setCount] = useState(0);

  useEffect(() => {
    if (!signedIn) return;
    let active = true;
    const refresh = () =>
      void unreadCountAction().then((n) => {
        if (active && n !== null) setCount(n);
      });
    refresh();
    window.addEventListener('focus', refresh);
    return () => {
      active = false;
      window.removeEventListener('focus', refresh);
    };
  }, [signedIn, pathname]);

  if (!signedIn) return null;
  return (
    <Link
      href="/notificacoes"
      aria-label={t('notificationsUnread', { count })}
      className="relative inline-flex size-11 items-center justify-center rounded-full text-fg hover:bg-fg/5"
    >
      <Bell aria-hidden className="size-5" />
      {count > 0 && (
        <span
          aria-hidden
          className={cn(
            'absolute top-1 right-1 flex min-w-5 items-center justify-center rounded-full bg-negative px-1 text-caption font-semibold text-canvas',
          )}
        >
          {count > 99 ? '99+' : count}
        </span>
      )}
    </Link>
  );
}
