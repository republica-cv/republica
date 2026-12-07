import { shareUrl, type LinkTarget } from '@republica/deep-links';
import { Button } from '@republica/ui';
import { Link2 } from 'lucide-react';
import { useId, useState } from 'react';
import { useTranslations } from 'use-intl';
import { config } from '@/lib/config';

/**
 * Copiar a ligação (entrega 2.11b): a do site, que abre o mesmo conteúdo na web, no
 * telemóvel e no computador. Se a área de transferência falhar, mostra-a para copiar.
 */
export function CopyLinkButton({ target }: { target: LinkTarget }) {
  const t = useTranslations('share');
  const id = useId();
  const url = shareUrl(config.webUrl, target);
  const [state, setState] = useState<'idle' | 'copied' | 'manual'>('idle');

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setState('copied');
    } catch {
      setState('manual');
    }
  }

  return (
    <div className="flex flex-col gap-1">
      <Button
        variant="secondary"
        size="sm"
        className="gap-2 self-start"
        onClick={() => void copy()}
      >
        <Link2 aria-hidden className="size-4" />
        {t('copy')}
      </Button>
      {/* Anunciado sem ser a região de estado da página (essa é a do formulário). */}
      <p aria-live="polite" aria-atomic="true" className="text-caption text-positive">
        {state === 'copied' ? t('copied') : ''}
      </p>
      {state === 'manual' && (
        <div className="flex flex-col gap-1">
          <label htmlFor={id} className="text-caption text-fg">
            {t('manual')}
          </label>
          <input
            id={id}
            readOnly
            value={url}
            onFocus={(e) => e.currentTarget.select()}
            className="min-h-11 rounded-md border border-line bg-canvas px-3 text-body-sm text-fg"
          />
        </div>
      )}
    </div>
  );
}
