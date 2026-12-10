import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { NewUnitPage } from '@/components/territory-admin';
import { getMe } from '@/lib/auth/server';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('admin.territory');
  return { title: t('new.chapter') };
}

export default async function NewChapterPage() {
  return <NewUnitPage kind="chapter" me={await getMe()} />;
}
