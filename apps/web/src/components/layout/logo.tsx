import { cn } from '@republica/ui';
import { getTranslations } from 'next-intl/server';
import { Link } from '@/i18n/navigation';

/** Símbolo oficial + nome. `inverse` para fundos navy (sidebar, rodapé). */
export async function Logo({
  inverse = false,
  compact = false,
  className,
}: {
  inverse?: boolean;
  compact?: boolean;
  className?: string;
}) {
  const t = await getTranslations();
  return (
    <Link
      href="/"
      aria-label={t('a11y.home')}
      className={cn('flex items-center gap-3 rounded-md', className)}
    >
      <img
        src="/images/republica-symbol.svg"
        alt=""
        width={compact ? 36 : 48}
        height={compact ? 36 : 48}
      />
      <span className="flex flex-col leading-none">
        <span
          className={cn(
            'font-editorial font-semibold tracking-[0.18em]',
            compact ? 'text-h5' : 'text-h4',
            inverse ? 'text-sidebar-fg' : 'text-fg',
          )}
        >
          {t('meta.siteName')}
        </span>
        {!compact && (
          <span
            className={cn(
              'mt-1 text-[0.5rem] font-semibold tracking-[0.14em] whitespace-nowrap uppercase',
              inverse ? 'text-sidebar-fg-muted' : 'text-fg-muted',
            )}
          >
            {t('meta.tagline')}
          </span>
        )}
      </span>
    </Link>
  );
}
