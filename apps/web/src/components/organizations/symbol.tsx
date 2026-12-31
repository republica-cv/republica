import { organizationSymbolUrl } from '@republica/api-client';
import { cn } from '@republica/ui';
import type { Organization } from '@republica/validation';
import { config } from '@/lib/config';

/** As iniciais (sem símbolo): a sigla, ou as primeiras letras das duas primeiras palavras. */
const initials = (org: Pick<Organization, 'name' | 'acronym'>) =>
  (
    org.acronym ??
    org.name
      .split(/\s+/)
      .filter((w) => /^\p{L}/u.test(w))
      .slice(0, 2)
      .map((w) => w[0])
      .join('')
  )
    .slice(0, 3)
    .toUpperCase();

/**
 * O símbolo de uma organização (3B.5d), ao lado do nome dela (por isso sem texto alternativo:
 * o nome já está escrito). Sem símbolo, as iniciais com a cor da organização.
 */
export function OrganizationSymbol({
  org,
  size = 'sm',
  className,
}: {
  org: Pick<Organization, 'slug' | 'name' | 'acronym' | 'symbolVersion'>;
  size?: 'sm' | 'lg';
  className?: string;
}) {
  const px = size === 'lg' ? 64 : 40;
  const box = cn(
    'shrink-0 rounded-md border border-line bg-canvas',
    size === 'lg' ? 'size-16' : 'size-10',
    className,
  );
  if (!org.symbolVersion) {
    return (
      <span
        aria-hidden
        className={cn(
          box,
          'org-text flex items-center justify-center font-heading font-semibold',
          size === 'lg' ? 'text-h5' : 'text-caption',
        )}
      >
        {initials(org)}
      </span>
    );
  }
  return (
    <img
      src={organizationSymbolUrl(config.publicApiUrl, org.slug, org.symbolVersion)}
      alt=""
      width={px}
      height={px}
      loading="lazy"
      className={cn(box, 'object-contain')}
    />
  );
}
