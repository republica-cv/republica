'use client';

import { LOCALE_NAMES, UI_LOCALES } from '@republica/localization';
import { cn } from '@republica/ui';
import { useLocale, useTranslations } from 'next-intl';
import { Link, usePathname } from '@/i18n/navigation';

/** Troca de idioma mantendo a página atual. */
export function LanguageSwitcher() {
  const t = useTranslations('a11y');
  const locale = useLocale();
  const pathname = usePathname();
  return (
    <nav aria-label={t('languageSwitcher')}>
      <ul className="flex gap-1">
        {UI_LOCALES.map((l) => (
          <li key={l}>
            <Link
              href={pathname}
              locale={l}
              lang={l}
              hrefLang={l}
              aria-current={l === locale ? 'true' : undefined}
              className={cn(
                'flex min-h-11 min-w-11 items-center justify-center rounded-md px-2 text-caption uppercase',
                l === locale ? 'font-semibold text-fg' : 'text-fg-muted hover:text-fg',
              )}
            >
              <abbr title={LOCALE_NAMES[l]} className="no-underline">
                {l.slice(0, 2)}
              </abbr>
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
