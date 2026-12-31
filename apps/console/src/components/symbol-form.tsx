'use client';

import { Button, FormMessage, SubmitButton, TextField } from '@republica/ui';
import { useTranslations } from 'next-intl';
import { useActionState } from 'react';
import type { ConsoleAction, ConsoleFormState } from '@/lib/console/state';

/**
 * O símbolo da organização (3B.5d): a imagem atual, carregar outra (PNG, JPEG ou WebP, até
 * 512 KB) e retirá-la. Aparece na página pública e nas listas; sem símbolo, as iniciais.
 */
export function SymbolForm({
  slug,
  name,
  version,
  readOnly,
  upload,
  remove,
}: {
  slug: string;
  name: string;
  version: string | null;
  readOnly: boolean;
  upload: ConsoleAction;
  remove: ConsoleAction;
}) {
  const t = useTranslations('console');
  const [state, uploadAction] = useActionState(upload, {} as ConsoleFormState);
  const [removed, removeAction] = useActionState(remove, {} as ConsoleFormState);
  const error = state.fields?.symbol;
  const general =
    !error && state.error && t.has(`errors.${state.error}`) ? t(`errors.${state.error}`) : null;
  const removeError =
    removed.error && t.has(`errors.${removed.error}`) ? t(`errors.${removed.error}`) : null;

  return (
    <section
      aria-labelledby="sec-simbolo"
      className="flex flex-col gap-4 rounded-lg border border-line bg-card p-5"
    >
      <header className="flex flex-col gap-1">
        <h2 id="sec-simbolo" className="font-heading text-h5 text-fg">
          {t('profile.symbol.title')}
        </h2>
        <p className="text-caption text-fg-muted">{t('profile.symbol.intro')}</p>
      </header>
      {state.done && <FormMessage tone="success">{t('profile.symbol.done')}</FormMessage>}
      {removed.done && <FormMessage tone="success">{t('profile.symbol.removed')}</FormMessage>}
      {general && <FormMessage tone="error">{general}</FormMessage>}
      {removeError && <FormMessage tone="error">{removeError}</FormMessage>}

      <div className="flex flex-wrap items-center gap-4">
        {version ? (
          // A imagem vem do painel (com a sessão): também antes da verificação.
          <img
            src={`/${slug}/simbolo?v=${encodeURIComponent(version)}`}
            alt={t('profile.symbol.alt', { name })}
            width={64}
            height={64}
            className="size-16 rounded-md border border-line bg-canvas object-contain"
          />
        ) : (
          <p className="text-body-sm text-fg-muted">{t('profile.symbol.none')}</p>
        )}
        {version && !readOnly && (
          <form action={removeAction}>
            <input type="hidden" name="slug" value={slug} />
            <Button type="submit" size="sm" variant="secondary">
              {t('profile.symbol.remove')}
            </Button>
          </form>
        )}
      </div>

      {!readOnly && (
        <form
          key={state.attempt ?? 0}
          action={uploadAction}
          encType="multipart/form-data"
          noValidate
          className="flex flex-col gap-3"
        >
          <input type="hidden" name="slug" value={slug} />
          <TextField
            name="symbol"
            type="file"
            accept="image/png,image/jpeg,image/webp"
            label={version ? t('profile.symbol.replaceLabel') : t('profile.symbol.label')}
            hint={t('profile.symbol.hint')}
            className="py-2 file:mr-3 file:rounded-md file:border-0 file:bg-canvas-subtle file:px-3 file:py-1 file:text-body-sm file:text-fg"
            error={error && t.has(`errors.${error}`) ? t(`errors.${error}`) : undefined}
          />
          <div>
            <SubmitButton
              variant="secondary"
              label={t('profile.symbol.submit')}
              pending={t('profile.symbol.pending')}
            />
          </div>
        </form>
      )}
    </section>
  );
}
