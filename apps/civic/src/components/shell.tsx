import { Button, buttonVariants, cn } from '@republica/ui';
import type { Me } from '@republica/validation';
import { ExternalLink, LogIn, LogOut } from 'lucide-react';
import { getTranslations } from 'next-intl/server';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { signOutAction } from '@/lib/auth/actions';
import { config } from '@/lib/config';
import { CivicNav } from './nav';

/** Cabeçalho do espaço cívico: marca, navegação e sessão (entrar ou sair). */
export async function Header({ me }: { me: Me | null }) {
  const t = await getTranslations('civic');
  return (
    <header className="bg-sidebar text-sidebar-fg">
      <div className="mx-auto flex w-full max-w-5xl flex-wrap items-center gap-x-6 gap-y-3 px-4 py-3">
        <Link href="/" className="flex min-h-11 items-center gap-3">
          <img src="/images/republica-symbol-inverse.svg" alt="" width={32} height={32} />
          <span className="font-editorial text-h5 font-semibold tracking-[0.18em]">REPÚBLICA</span>
          <span className="text-body-sm text-sidebar-fg-muted">{t('brand')}</span>
        </Link>
        <CivicNav />
        <div className="ml-auto flex items-center gap-2">
          {me ? (
            <form action={signOutAction}>
              <Button
                type="submit"
                size="sm"
                variant="ghost"
                className="text-sidebar-fg hover:bg-white/5"
              >
                <LogOut aria-hidden />
                {t('nav.signOut')}
              </Button>
            </form>
          ) : (
            <Link
              href="/entrar"
              className={cn(buttonVariants({ size: 'sm', variant: 'primary' }), 'gap-2')}
            >
              <LogIn aria-hidden className="size-4" />
              {t('nav.signIn')}
            </Link>
          )}
        </div>
      </div>
    </header>
  );
}

export async function Footer() {
  const t = await getTranslations('civic');
  return (
    <footer className="mt-auto border-t border-line">
      <div className="mx-auto flex w-full max-w-5xl flex-wrap items-center justify-between gap-3 px-4 py-6 text-body-sm text-fg-muted">
        <p>{t('footer')}</p>
        <a
          href={config.webUrl}
          className="inline-flex min-h-11 items-center gap-2 text-link underline underline-offset-2"
        >
          <ExternalLink aria-hidden className="size-4" />
          {t('nav.site')}
        </a>
      </div>
    </footer>
  );
}

/** Conteúdo de uma página (alvo do "saltar para o conteúdo"). */
export function Page({ children }: { children: ReactNode }) {
  return (
    <main
      id="conteudo"
      tabIndex={-1}
      className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-6 px-4 py-8 focus:outline-none"
    >
      {children}
    </main>
  );
}
