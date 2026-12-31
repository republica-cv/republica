import { buttonVariants, FormMessage, StatusBadge, type BadgeStatus } from '@republica/ui';
import {
  CONTENT_TRANSITIONS,
  PROPOSAL_TRANSITIONS,
  type ContentStatus,
  type ProposalStatus,
} from '@republica/validation';
import { ArrowLeft, ExternalLink } from 'lucide-react';
import { getTranslations } from 'next-intl/server';
import Link from 'next/link';
import type { ReactNode } from 'react';
import type { ContentSection } from '../cms/actions';
import { HiddenFields } from './hidden-fields';

export type EditorSection = ContentSection;

/** Permissões que a interface usa para mostrar botões (a API volta sempre a verificar). */
const PERMS: Record<
  EditorSection,
  { create: string; edit: string; publish: string; archive: string }
> = {
  proposals: {
    create: 'proposal:create',
    edit: 'proposal:edit',
    publish: 'proposal:publish',
    archive: 'proposal:archive',
  },
  posts: {
    create: 'post:create',
    edit: 'post:edit',
    publish: 'post:publish',
    archive: 'post:publish',
  },
  documents: {
    create: 'document:create',
    edit: 'document:edit',
    publish: 'document:publish',
    archive: 'document:publish',
  },
};

function kind(from: string, to: string) {
  if (from === 'archived' || to === 'archived') return 'archive' as const;
  if ((from === 'draft' || from === 'in_review') && (to === 'draft' || to === 'in_review')) {
    return 'review' as const;
  }
  return 'publish' as const;
}

type SearchParams = Record<string, string | string[] | undefined>;
const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

/**
 * Mensagens vindas do URL depois de uma ação (funciona sem JavaScript):
 * criado, guardado, estado alterado, versão criada, ou erro com os campos em falta.
 */
export async function readNotice(params: SearchParams) {
  const t = await getTranslations('admin.editor');
  const erro = first(params.erro);
  const campos = first(params.campos);
  const fields: Record<string, string> = {};
  if (erro && campos) {
    for (const f of campos.split(',').slice(0, 30)) {
      if (/^[a-zA-Z][a-zA-Z0-9.]{0,60}$/.test(f)) {
        fields[f] = erro === 'publishMissing' ? 'required_for_publication' : 'invalid';
      }
    }
  }
  const success = first(params.criado)
    ? t('created')
    : first(params.guardado)
      ? t('saved')
      : first(params.estado)
        ? t('status.changed')
        : first(params.versao)
          ? t('newVersion.done')
          : first(params.ficheiro)
            ? t('files.done')
            : undefined;
  const error = erro && t.has(`errors.${erro}`) ? t(`errors.${erro}`) : undefined;
  return { success, error, fields };
}

/**
 * Estrutura da página de edição: cabeçalho, mensagens, formulário e painel de estado. `back`:
 * a lista da secção no painel.
 */
export async function EditorPage({
  back,
  title,
  notice,
  publicHref,
  aside,
  children,
}: {
  back: string;
  title: string;
  notice?: { success?: string | undefined; error?: string | undefined };
  publicHref?: string | null | undefined;
  aside?: ReactNode;
  children: ReactNode;
}) {
  const t = await getTranslations('admin.editor');
  return (
    <div className="flex max-w-6xl flex-col gap-5">
      <Link
        href={back}
        className="inline-flex min-h-11 items-center gap-1 self-start text-body-sm font-semibold text-link hover:underline"
      >
        <ArrowLeft aria-hidden className="size-4" />
        {t('back')}
      </Link>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-editorial text-h2 text-fg">{title}</h1>
        {publicHref && (
          <a
            href={publicHref}
            target="_blank"
            rel="noopener noreferrer"
            className={buttonVariants({ variant: 'secondary', size: 'sm' })}
          >
            <ExternalLink aria-hidden />
            {t('viewOnSite')}
          </a>
        )}
      </div>
      {notice?.success && <FormMessage tone="success">{notice.success}</FormMessage>}
      {notice?.error && <FormMessage tone="error">{notice.error}</FormMessage>}
      <div className="grid gap-6 desktop:grid-cols-[1fr_20rem] desktop:items-start">
        <div className="order-2 min-w-0 desktop:order-1">{children}</div>
        {aside && <div className="order-1 flex flex-col gap-6 desktop:order-2">{aside}</div>}
      </div>
    </div>
  );
}

/**
 * Estado atual e botões para os estados seguintes permitidos. `permissions`: as da conta no
 * painel (na plataforma ou na organização); `action`: a mudança de estado desse painel.
 */
export async function StatusPanel({
  section,
  id,
  status,
  version,
  permissions,
  action,
  hidden,
  children,
}: {
  section: EditorSection;
  id: string;
  status: ProposalStatus | ContentStatus;
  version: number;
  permissions: readonly string[];
  action: (form: FormData) => Promise<void>;
  hidden?: Record<string, string> | undefined;
  children?: ReactNode;
}) {
  const t = await getTranslations();
  const perms = PERMS[section];
  const can = (p: string) => permissions.includes(p);
  const next = (
    section === 'proposals'
      ? PROPOSAL_TRANSITIONS[status as ProposalStatus]
      : CONTENT_TRANSITIONS[status as ContentStatus]
  ).filter((to) => {
    const k = kind(status, to);
    // Rever: o autor ou um editor (a API confirma que quem não edita é o autor).
    if (k === 'review') return can(perms.edit) || can(perms.create);
    return can(k === 'publish' ? perms.publish : perms.archive);
  });
  const statusLabel =
    section === 'proposals'
      ? t(`proposals.status.${status}`)
      : t(`admin.status.${status as ContentStatus}`);
  const toLabel = (to: string) =>
    section === 'proposals'
      ? t(`admin.editor.status.proposals.${to as ProposalStatus}`)
      : t(`admin.editor.status.content.${to as ContentStatus}`);

  return (
    <section
      aria-labelledby="sec-estado"
      className="flex flex-col gap-4 rounded-lg border border-line bg-card p-5"
    >
      <h2 id="sec-estado" className="font-heading text-h5 text-fg">
        {t('admin.editor.sections.status')}
      </h2>
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-body-sm text-fg-muted">{t('admin.editor.status.current')}:</span>
        <StatusBadge status={status as BadgeStatus} label={statusLabel} />
        <span className="text-caption text-fg-muted">
          {t('admin.editor.status.version', { version })}
        </span>
      </div>
      {next.length === 0 ? (
        <p className="text-body-sm text-fg-muted">{t('admin.editor.status.none')}</p>
      ) : (
        <div className="flex flex-col gap-2">
          <p className="text-body-sm font-semibold text-fg">{t('admin.editor.status.moveTo')}</p>
          {next.map((to) => (
            <form key={to} action={action}>
              <HiddenFields fields={hidden} />
              <input type="hidden" name="section" value={section} />
              <input type="hidden" name="id" value={id} />
              <input type="hidden" name="version" value={version} />
              <input type="hidden" name="to" value={to} />
              <button
                type="submit"
                className={buttonVariants({
                  variant:
                    kind(status, to) === 'publish' && to !== 'draft' ? 'primary' : 'secondary',
                  size: 'sm',
                  className: 'w-full',
                })}
              >
                {toLabel(to)}
              </button>
            </form>
          ))}
        </div>
      )}
      {children}
    </section>
  );
}
