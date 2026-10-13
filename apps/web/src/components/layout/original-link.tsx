'use client';

import { Link, usePathname } from '@/i18n/navigation';

/** Ligação para a mesma página no original português (guarda a escolha). */
export function OriginalLink({ label }: { label: string }) {
  const pathname = usePathname();
  return (
    <Link
      href={pathname}
      locale="pt-PT"
      lang="pt-PT"
      hrefLang="pt-PT"
      onClick={() => {
        document.cookie = 'NEXT_LOCALE=pt-PT; path=/; max-age=31536000; samesite=lax';
      }}
      className="font-semibold text-link underline underline-offset-2"
    >
      {label}
    </Link>
  );
}
