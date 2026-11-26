import { Button } from '@republica/ui';
import { Construction } from 'lucide-react';
import { getTranslations } from 'next-intl/server';
import type { ReactNode } from 'react';
import { Link } from '@/i18n/navigation';

/** Secção ainda em construção: diz-o com honestidade e volta ao início (nunca um 404). */
export async function ComingSoon({ label, children }: { label: string; children?: ReactNode }) {
  const t = await getTranslations('sections.comingSoon');
  return (
    <div className="mx-auto flex max-w-2xl flex-col items-center gap-5 px-4 py-20 text-center">
      <span className="flex size-14 items-center justify-center rounded-full bg-caution/10 text-caution">
        <Construction aria-hidden className="size-7" />
      </span>
      <p className="rounded-full bg-caution/10 px-3 py-1 text-caption text-caution">{t('badge')}</p>
      <h1 className="font-editorial text-h1 text-fg">{t('title', { section: label })}</h1>
      <p className="text-body text-fg-muted">{t('body')}</p>
      {children}
      <Button asChild>
        <Link href="/">{t('back')}</Link>
      </Button>
    </div>
  );
}
