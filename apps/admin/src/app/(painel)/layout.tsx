import { Button } from '@republica/ui';
import { ExternalLink, LogOut } from 'lucide-react';
import { headers } from 'next/headers';
import { getTranslations } from 'next-intl/server';
import type { ReactNode } from 'react';
import { AdminNav } from '@/components/nav';
import { signOutAction } from '@/lib/auth/actions';
import { PATH_HEADER, safeNext } from '@/lib/auth/paths';
import { requireEditor } from '@/lib/auth/server';
import { config } from '@/lib/config';
import { canManageFlags } from '@/lib/flags/access';

/** Todas as páginas do painel passam pela porta (sessão, MFA, permissões editoriais). */
export default async function PanelLayout({ children }: { children: ReactNode }) {
  const me = await requireEditor(safeNext((await headers()).get(PATH_HEADER)));
  const t = await getTranslations('admin');
  const name = me.profile.displayName ?? t('user.noName');

  return (
    <div className="flex min-h-dvh flex-col desktop:flex-row">
      <aside className="flex flex-col gap-4 bg-sidebar p-4 text-sidebar-fg desktop:sticky desktop:top-0 desktop:h-dvh desktop:w-64 desktop:shrink-0 desktop:p-5">
        <div className="flex items-center gap-3">
          <img src="/images/republica-symbol-inverse.svg" alt="" width={36} height={36} />
          <p className="font-editorial text-h5 font-semibold tracking-[0.18em]">
            {t('meta.title')}
          </p>
        </div>
        <AdminNav showFlags={canManageFlags(me)} />
        <div className="mt-auto hidden flex-col gap-2 desktop:flex">
          <a
            href={config.webUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-11 items-center gap-2 rounded-md px-3 text-body-sm text-sidebar-fg-muted hover:bg-white/5"
          >
            <ExternalLink aria-hidden className="size-4" />
            {t('nav.viewSite')}
          </a>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex flex-wrap items-center justify-end gap-3 border-b border-line bg-canvas px-4 py-3 desktop:px-8">
          <p className="text-body-sm text-fg-muted">{t('user.signedInAs', { name })}</p>
          <form action={signOutAction}>
            <Button type="submit" size="sm" variant="ghost">
              <LogOut aria-hidden />
              {t('user.signOut')}
            </Button>
          </form>
        </header>
        <main
          id="conteudo"
          tabIndex={-1}
          className="flex-1 px-4 py-6 focus:outline-none desktop:px-8"
        >
          {children}
        </main>
      </div>
    </div>
  );
}
