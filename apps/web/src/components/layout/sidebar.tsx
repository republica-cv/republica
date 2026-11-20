import { Button } from '@republica/ui';
import { getTranslations } from 'next-intl/server';
import { Link } from '@/i18n/navigation';
import { Logo } from './logo';
import { NavList } from './nav-list';

/** Sidebar navy persistente em ecrãs ≥ 1024 px (ADR-011). */
export async function Sidebar() {
  const t = await getTranslations();
  return (
    <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col gap-6 overflow-y-auto bg-sidebar px-4 py-6 desktop:flex">
      <Logo inverse className="px-2" />
      <nav aria-label={t('a11y.mainNavigation')} className="flex-1">
        <NavList />
      </nav>
      <div className="rounded-lg border border-white/10 bg-white/5 p-4">
        <p className="text-body-sm text-sidebar-fg">{t('memberCta.text')}</p>
        <Button asChild size="sm" variant="secondary" className="mt-3 w-full text-sidebar-fg">
          <Link href="/participar/membro">{t('memberCta.action')}</Link>
        </Button>
      </div>
    </aside>
  );
}
