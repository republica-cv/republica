import type { PlatformStats } from '@republica/validation';
import { FileText, FolderOpen, MapPin, Newspaper } from 'lucide-react';
import { getLocale, getTranslations } from 'next-intl/server';
import type { Loaded } from '@/lib/api';
import { formatNumber } from '@republica/localization/format';

/**
 * Contagens REAIS vindas da API (especificação §56: nunca números inventados).
 * Se a API falhar, a secção não aparece em vez de mostrar números falsos.
 */
export async function Stats({ result }: { result: Loaded<PlatformStats> }) {
  if (!result.ok) return null;
  const t = await getTranslations('home.stats');
  const locale = await getLocale();
  const { proposals, documents, news, municipalities } = result.data;
  const items = [
    { icon: FileText, value: proposals, label: t('proposals', { count: proposals }) },
    { icon: FolderOpen, value: documents, label: t('documents', { count: documents }) },
    { icon: Newspaper, value: news, label: t('news', { count: news }) },
    { icon: MapPin, value: municipalities, label: t('municipalities') },
  ];
  return (
    <section aria-labelledby="estatisticas-titulo" className="rounded-xl bg-card p-5 shadow-sm">
      <h2 id="estatisticas-titulo" className="font-heading text-h6 text-fg">
        {t('title')}
      </h2>
      {/* Lê-se "8 propostas públicas": número e rótulo na ordem natural. */}
      <ul className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-4">
        {items.map(({ icon: Icon, value, label }) => (
          <li key={label} className="flex items-center gap-3">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-link/10 text-link">
              <Icon aria-hidden className="size-5" />
            </span>
            <span className="flex flex-col">
              <span className="font-heading text-h5 text-fg">{formatNumber(value, locale)}</span>
              <span className="text-caption text-fg-muted">{label}</span>
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
