'use client';

import { Button } from '@republica/ui';
import { Menu, X } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useRef, type ReactNode } from 'react';
import { NavList } from './nav-list';

/**
 * Menu completo em ecrãs < 1024 px. Usa <dialog> nativo: foco preso no menu,
 * Esc fecha e o foco volta ao botão (comportamento acessível do próprio navegador).
 */
export function MobileMenu({ header }: { header: ReactNode }) {
  const t = useTranslations('a11y');
  const dialog = useRef<HTMLDialogElement>(null);
  const close = () => dialog.current?.close();

  return (
    <>
      <Button
        variant="ghost"
        size="icon"
        aria-label={t('openMenu')}
        aria-haspopup="dialog"
        onClick={() => dialog.current?.showModal()}
      >
        <Menu aria-hidden />
      </Button>
      <dialog
        ref={dialog}
        aria-label={t('mainNavigation')}
        className="m-0 h-dvh max-h-none w-80 max-w-[85vw] bg-sidebar p-0 text-sidebar-fg"
      >
        <div className="flex h-full flex-col gap-6 overflow-y-auto px-4 py-5">
          <div className="flex items-center justify-between">
            {header}
            <Button
              variant="ghost"
              size="icon"
              aria-label={t('closeMenu')}
              onClick={close}
              className="text-sidebar-fg"
            >
              <X aria-hidden />
            </Button>
          </div>
          <nav aria-label={t('mainNavigation')}>
            <NavList onNavigate={close} />
          </nav>
        </div>
      </dialog>
    </>
  );
}
