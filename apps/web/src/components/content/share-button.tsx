'use client';

import { buttonVariants, cn } from '@republica/ui';
import { Share2 } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useId, useState } from 'react';

/**
 * Partilhar (entrega 2.11): a partilha do sistema quando existe (telemóvel); senão, copia
 * a ligação; se nem isso for possível, mostra-a para copiar à mão. A ligação abre o mesmo
 * conteúdo na web, no telemóvel e no computador.
 */
export function ShareButton({ url, title }: { url: string; title: string }) {
  const t = useTranslations('share');
  const id = useId();
  const [state, setState] = useState<'idle' | 'copied' | 'manual'>('idle');

  async function share() {
    if (typeof navigator.share === 'function') {
      try {
        await navigator.share({ title, url });
        return;
      } catch (e) {
        // Cancelado por quem partilha: não é um erro.
        if (e instanceof DOMException && e.name === 'AbortError') return;
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      setState('copied');
    } catch {
      setState('manual');
    }
  }

  return (
    <div className="flex flex-col gap-1">
      <button
        type="button"
        onClick={() => void share()}
        className={cn(buttonVariants({ variant: 'secondary', size: 'sm' }), 'gap-2 self-start')}
      >
        <Share2 aria-hidden className="size-4" />
        {t('label')}
      </button>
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
