import { EmptyState } from '@republica/ui';
import { Landmark } from 'lucide-react';
import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Page } from '@/components/shell';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('civic.assemblies');
  return { title: t('title') };
}

/**
 * Assembleias: por agora, só o espaço. O modelo (convocatória, quórum, ordem de trabalhos,
 * atas) chega quando o movimento definir as regras; nada é inventado aqui.
 */
export default async function AssembliesPage() {
  const t = await getTranslations('civic.assemblies');
  return (
    <Page>
      <h1 className="font-editorial text-h2 text-fg">{t('title')}</h1>
      <EmptyState icon={Landmark} message={t('empty')} />
    </Page>
  );
}
