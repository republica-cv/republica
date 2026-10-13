'use client';

import { cn } from '@republica/ui';
import { useTranslations } from 'next-intl';
import { Link, usePathname } from '@/i18n/navigation';
import { BOTTOM_NAV, isActive } from '@/lib/navigation';

/** Barra inferior em ecrãs < 1024 px: uso com uma mão (especificação §52). */
export function BottomNav() {
  const t = useTranslations();
  const pathname = usePathname();
  return (
    <nav
      aria-label={t('a11y.mobileNavigation')}
      className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-card/95 pb-[env(safe-area-inset-bottom)] backdrop-blur desktop:hidden"
    >
      <ul className="grid grid-cols-5">
        {BOTTOM_NAV.map(({ key, href, icon: Icon }) => {
          const active = isActive(pathname, href);
          return (
            <li key={key}>
              <Link
                href={href}
                aria-current={active ? 'page' : undefined}
                className={cn(
                  'flex min-h-14 flex-col items-center justify-center gap-1 text-caption',
                  active ? 'text-link' : 'text-fg-muted',
                )}
              >
                <Icon aria-hidden className="size-5" />
                {t(`nav.${key}`)}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
