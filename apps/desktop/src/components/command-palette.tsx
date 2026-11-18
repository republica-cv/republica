import { useQuery } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import { Command } from 'cmdk';
import { FileText } from 'lucide-react';
import { useEffect } from 'react';
import { useLocale, useTranslations } from 'use-intl';
import { useApi } from '@/lib/api';
import { NAV } from './sidebar';

/** Ctrl+K (Cmd+K no macOS) abre a paleta em qualquer ecrã (docs/desktop.md). */
export function usePaletteShortcut(setOpen: (update: (open: boolean) => boolean) => void) {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setOpen((open) => !open);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [setOpen]);
}

const itemClass =
  'flex min-h-11 cursor-pointer items-center gap-3 rounded-md px-3 text-body-sm text-fg data-[selected=true]:bg-link/10 data-[selected=true]:text-link';

/**
 * Paleta de comandos: ir para uma página ou abrir uma proposta pelo título. Diálogo
 * modal acessível (foco preso, Esc fecha, setas e Enter escolhem).
 */
export function CommandPalette({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const t = useTranslations();
  const api = useApi();
  const locale = useLocale();
  const navigate = useNavigate();
  const proposals = useQuery({
    queryKey: ['proposals', 'palette', locale],
    queryFn: async () => (await api.proposals.list({ limit: 100 })).data,
    enabled: open,
  });

  const go = (action: () => Promise<void>) => {
    onOpenChange(false);
    void action();
  };

  return (
    <Command.Dialog
      open={open}
      onOpenChange={onOpenChange}
      label={t('desktop.palette.title')}
      overlayClassName="fixed inset-0 bg-[rgb(11_27_51/0.6)]"
      contentClassName="fixed top-[15vh] left-1/2 w-[min(40rem,90vw)] -translate-x-1/2 overflow-hidden rounded-xl border border-line bg-card shadow-lg"
    >
      <Command.Input
        placeholder={t('desktop.palette.placeholder')}
        className="min-h-12 w-full border-b border-line bg-transparent px-4 text-body text-fg outline-none placeholder:text-fg-muted"
      />
      <Command.List className="max-h-[50vh] overflow-y-auto p-2">
        <Command.Empty className="p-4 text-body-sm text-fg-muted">
          {t('desktop.palette.empty')}
        </Command.Empty>
        <Command.Group heading={t('desktop.palette.pages')} className="text-caption text-fg-muted">
          {NAV.map(({ key, to, icon: Icon }) => (
            <Command.Item
              key={key}
              value={t(`nav.${key}`)}
              onSelect={() => go(() => navigate({ to }))}
              className={itemClass}
            >
              <Icon aria-hidden className="size-4" />
              {t(`nav.${key}`)}
            </Command.Item>
          ))}
        </Command.Group>
        {proposals.data && proposals.data.length > 0 && (
          <Command.Group
            heading={t('desktop.palette.proposals')}
            className="text-caption text-fg-muted"
          >
            {proposals.data.map((p) => (
              <Command.Item
                key={p.id}
                value={`${p.title} ${p.slug}`}
                onSelect={() =>
                  go(() => navigate({ to: '/propostas/$slug', params: { slug: p.slug } }))
                }
                className={itemClass}
              >
                <FileText aria-hidden className="size-4 shrink-0" />
                <span className="truncate">{p.title}</span>
              </Command.Item>
            ))}
          </Command.Group>
        )}
      </Command.List>
    </Command.Dialog>
  );
}
