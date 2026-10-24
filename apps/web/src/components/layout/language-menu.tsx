'use client';

import {
  LOCALE_NAMES,
  MACHINE_LOCALE_NAMES,
  type MachineLocale,
  type UiLocale,
} from '@republica/localization/locales';
import { cn } from '@republica/ui';
import { Check, ChevronDown, Globe } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { useEffect, useId, useRef, useState } from 'react';
import { Link, usePathname } from '@/i18n/navigation';
import { htmlLang, MACHINE_LOCALES, UI_LOCALES } from '@/i18n/locales';

/** Guarda a escolha explícita: o proxy respeita-a nas visitas seguintes. */
function rememberChoice(locale: string) {
  document.cookie = `NEXT_LOCALE=${locale}; path=/; max-age=31536000; samesite=lax`;
}

/**
 * Seletor de idioma com dois grupos (docs/localization.md):
 * "Traduzido por nós" (pt, en) e "Tradução automática (Google)".
 * Botão + lista de ligações (padrão "disclosure"): Esc e clique fora fecham.
 */
export function LanguageMenu() {
  const t = useTranslations('languages');
  const locale = useLocale();
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const panelId = useId();
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);

  const names: Record<string, string> = { ...LOCALE_NAMES, ...MACHINE_LOCALE_NAMES };
  const shortCode = locale === 'pt-PT' ? 'PT' : locale.toUpperCase();

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
        button.current?.focus();
      }
    };
    const onClick = (e: MouseEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('keydown', onKey);
    document.addEventListener('mousedown', onClick);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('mousedown', onClick);
    };
  }, [open]);

  const item = (l: UiLocale | MachineLocale) => {
    const active = l === locale;
    return (
      <li key={l}>
        <Link
          href={pathname}
          locale={l}
          lang={htmlLang(l)}
          hrefLang={htmlLang(l)}
          aria-current={active ? 'true' : undefined}
          onClick={() => {
            rememberChoice(l);
            setOpen(false);
          }}
          className={cn(
            'flex min-h-11 items-center justify-between gap-3 rounded-md px-3 text-body-sm',
            active ? 'bg-link/10 font-semibold text-link' : 'text-fg hover:bg-fg/5',
          )}
        >
          {names[l]}
          {active && <Check aria-hidden className="size-4" />}
        </Link>
      </li>
    );
  };

  return (
    <div ref={root} className="relative">
      <button
        ref={button}
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((v) => !v)}
        className="flex min-h-11 items-center gap-1.5 rounded-full px-3 text-body-sm font-semibold text-fg hover:bg-fg/5"
      >
        <Globe aria-hidden className="size-4" />
        {/* Nome acessível começa pelo texto visível (WCAG 2.5.3): "PT — Idioma: Português". */}
        <span>{shortCode}</span>
        <span className="sr-only">
          {' — '}
          {t('current', { language: names[locale] ?? locale })}
        </span>
        <ChevronDown
          aria-hidden
          className={cn('size-4 transition-transform', open && 'rotate-180')}
        />
      </button>
      <div
        id={panelId}
        hidden={!open}
        className="absolute right-0 z-40 mt-2 max-h-[70vh] w-64 overflow-y-auto rounded-lg border border-line bg-card p-2 shadow-lg"
      >
        <nav aria-label={t('label')}>
          <p className="px-3 pt-2 pb-1 text-caption tracking-wide text-fg-muted uppercase">
            {t('ours')}
          </p>
          <ul>{UI_LOCALES.map(item)}</ul>
          <p className="px-3 pt-3 pb-1 text-caption tracking-wide text-fg-muted uppercase">
            {t('machine')}
          </p>
          <ul>{MACHINE_LOCALES.map(item)}</ul>
        </nav>
      </div>
    </div>
  );
}
