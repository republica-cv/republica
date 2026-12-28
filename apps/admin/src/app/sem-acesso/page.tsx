import { Button } from '@republica/ui';
import { ShieldX } from 'lucide-react';
import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { AuthCard } from '@republica/management/components/auth-card';
import { signOutAction } from '@/lib/auth/actions';
import { signInPath } from '@/lib/auth/paths';
import { getMe, hasPanelAccess } from '@/lib/auth/server';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('admin.noAccess');
  return { title: t('title') };
}

/** Conta válida mas sem permissões do painel (ex.: membro). */
export default async function NoAccessPage() {
  const me = await getMe();
  if (!me) redirect(signInPath('/'));
  if (hasPanelAccess(me)) redirect('/');
  const t = await getTranslations('admin');
  return (
    <AuthCard title={t('noAccess.title')}>
      <p className="flex items-start gap-3 text-body text-fg">
        <ShieldX aria-hidden className="mt-0.5 size-5 shrink-0 text-negative" />
        {t('noAccess.body')}
      </p>
      <form action={signOutAction}>
        <Button type="submit" variant="secondary">
          {t('user.signOut')}
        </Button>
      </form>
    </AuthCard>
  );
}
