import { Button } from '@republica/ui';
import { ExternalLink, LogOut } from 'lucide-react';
import { headers } from 'next/headers';
import Link from 'next/link';
import { getTranslations } from 'next-intl/server';
import type { ReactNode } from 'react';
import { signOutAction } from '@/lib/auth/actions';
import { PATH_HEADER, safeNext } from '@/lib/auth/paths';
import { requireSession } from '@/lib/auth/server';
import { config } from '@/lib/config';

/** Todas as páginas do painel passam pela porta (sessão e segundo fator). */
export default async function PanelLayout({ children }: { children: ReactNode }) {
  const me = await requireSession(safeNext((await headers()).get(PATH_HEADER)));
  const t = await getTranslations('console');
  const name = me.profile.displayName ?? t('user.noName');

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="flex flex-wrap items-center gap-3 bg-sidebar px-4 py-3 text-sidebar-fg desktop:px-8">
        <Link href="/" className="flex min-h-11 items-center gap-3 rounded-md">
          <img src="/images/republica-symbol-inverse.svg" alt="" width={32} height={32} />
          <span className="font-editorial text-h6 font-semibold tracking-[0.12em]">
            {t('meta.title')}
          </span>
        </Link>
        <div className="ml-auto flex flex-wrap items-center gap-2">
          <a
            href={config.webUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="hidden min-h-11 items-center gap-2 rounded-md px-3 text-body-sm text-sidebar-fg-muted hover:bg-white/5 desktop:inline-flex"
          >
            <ExternalLink aria-hidden className="size-4" />
            {t('nav.viewSite')}
          </a>
          <p className="text-body-sm text-sidebar-fg-muted">{t('user.signedInAs', { name })}</p>
          <form action={signOutAction}>
            <Button type="submit" size="sm" variant="ghost" className="text-sidebar-fg">
              <LogOut aria-hidden />
              {t('user.signOut')}
            </Button>
          </form>
        </div>
      </header>
      <main
        id="conteudo"
        tabIndex={-1}
        className="flex-1 px-4 py-6 focus:outline-none desktop:px-8"
      >
        {children}
      </main>
    </div>
  );
}
