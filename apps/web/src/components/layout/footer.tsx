import { getTranslations } from 'next-intl/server';
import { Link } from '@/i18n/navigation';
import { Logo } from './logo';

const LEGAL_LINKS = [
  { href: '/privacidade', key: 'privacy' },
  { href: '/termos', key: 'terms' },
  { href: '/cookies', key: 'cookies' },
  { href: '/acessibilidade', key: 'accessibility' },
  { href: '/transparencia', key: 'transparency' },
] as const;

export async function Footer() {
  const t = await getTranslations();
  return (
    <footer className="mt-12 bg-sidebar text-sidebar-fg">
      <div className="mx-auto flex max-w-7xl flex-col gap-8 px-4 py-10 desktop:flex-row desktop:items-center desktop:justify-between desktop:px-8">
        <Logo inverse />
        <p className="font-editorial text-h4">{t('footer.tagline')}</p>
        <nav aria-label={t('footer.legal')}>
          <ul className="flex flex-wrap gap-x-5 gap-y-2 text-body-sm">
            {LEGAL_LINKS.map(({ href, key }) => (
              <li key={key}>
                <Link
                  href={href}
                  className="text-sidebar-fg-muted underline-offset-4 hover:text-sidebar-fg hover:underline"
                >
                  {t(`footer.${key}`)}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      </div>
      <div className="border-t border-white/10">
        <p className="mx-auto max-w-7xl px-4 py-4 text-caption text-sidebar-fg-muted desktop:px-8">
          {t('footer.copyright', { year: new Date().getFullYear() })} · {t('footer.principles')}
        </p>
      </div>
    </footer>
  );
}
