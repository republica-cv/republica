import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { NewUnitPage } from '@/components/territory-admin';
import { getMe } from '@/lib/auth/server';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('admin.territory');
  return { title: t('new.community') };
}

export default async function NewCommunityPage() {
  return <NewUnitPage kind="community" me={await getMe()} />;
}
