import { DEFAULT_LOCALE, type MachineLocale } from '@republica/localization';
import { Languages } from 'lucide-react';
import { getTranslations } from 'next-intl/server';
import { getMachineMessages } from '@/i18n/machine';
import { OriginalLink } from './original-link';

/**
 * Aviso obrigatório em todas as páginas em tradução automática (docs/localization.md).
 * O texto vem traduzido; a ligação para o original fica sempre em português.
 */
export async function MachineTranslationBanner({ locale }: { locale: MachineLocale }) {
  const t = await getTranslations('languages');
  const tOriginal = await getTranslations({ locale: DEFAULT_LOCALE, namespace: 'languages' });
  const { info } = await getMachineMessages(locale);
  const unavailable = info.status !== 'translated';

  return (
    <div role="note" className="border-b border-line bg-link/10 px-4 py-2 text-caption text-fg">
      <p className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-3 gap-y-1">
        <Languages aria-hidden className="size-4 shrink-0 text-link" />
        <span>{unavailable ? t('machineUnavailable') : t('machineBanner')}</span>
        <OriginalLink label={tOriginal('viewOriginal')} />
      </p>
    </div>
  );
}
