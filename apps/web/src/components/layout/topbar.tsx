import { Button } from '@republica/ui';
import { Search } from 'lucide-react';
import { getLocale, getTranslations } from 'next-intl/server';
import { getPathname, Link } from '@/i18n/navigation';
import { LanguageSwitcher } from './language-switcher';
import { Logo } from './logo';
import { MobileMenu } from './mobile-menu';

/** Barra superior: pesquisa, idioma e entrada. Em ecrãs pequenos, logótipo e menu. */
export async function Topbar() {
  const t = await getTranslations();
  const locale = await getLocale();
  const searchAction = getPathname({ href: '/pesquisa', locale });

  return (
    <header className="sticky top-0 z-20 border-b border-line bg-canvas/90 backdrop-blur">
      <div className="flex h-16 items-center gap-3 px-4 desktop:px-8">
        <div className="flex items-center gap-1 desktop:hidden">
          <MobileMenu header={<Logo inverse compact />} />
          <Logo compact />
        </div>

        <form
          action={searchAction}
          role="search"
          className="ml-auto hidden max-w-md flex-1 desktop:block"
        >
          <label htmlFor="pesquisa-global" className="sr-only">
            {t('nav.search')}
          </label>
          <div className="relative">
            <Search
              aria-hidden
              className="pointer-events-none absolute top-1/2 left-4 size-4 -translate-y-1/2 text-fg-muted"
            />
            <input
              id="pesquisa-global"
              name="q"
              type="search"
              placeholder={t('topbar.searchPlaceholder')}
              className="h-11 w-full rounded-full border border-line bg-card pr-4 pl-11 text-body-sm text-fg placeholder:text-fg-muted"
            />
          </div>
        </form>

        <div className="ml-auto flex items-center gap-2 desktop:ml-4">
          <LanguageSwitcher />
          <Button asChild size="sm" variant="secondary" className="hidden sm:inline-flex">
            <Link href="/entrar">{t('topbar.signIn')}</Link>
          </Button>
        </div>
      </div>
    </header>
  );
}
