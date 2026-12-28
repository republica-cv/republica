import {
  Button,
  buttonVariants,
  Card,
  cn,
  EmptyState,
  ErrorState,
  FormMessage,
} from '@republica/ui';
import {
  TERRITORY_UNIT_STATUSES,
  type AdminChapter,
  type AdminCommunity,
  type Me,
  type TerritoryUnitStatus,
} from '@republica/validation';
import { ArrowLeft, ExternalLink, Plus } from 'lucide-react';
import { getTranslations } from 'next-intl/server';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { canSee, isNational } from '@/lib/access';
import { config } from '@/lib/config';
import {
  createChapterAction,
  createCommunityAction,
  territoryCommandAction,
  updateChapterAction,
  updateCommunityAction,
  type UnitKind,
} from '@/lib/territory/actions';
import { countryName, diasporaCountries, loadScopedTerritory } from '@/lib/territory/load';
import { TerritoryForm } from '@republica/management/components/territory-form';
import { TerritoryStatusBadge } from '@republica/management/components/territory-status';

export const PATHS: Record<UnitKind, string> = {
  chapter: '/territorio',
  community: '/territorio/comunidades',
};
const NEW: Record<UnitKind, string> = { chapter: 'novo', community: 'nova' };

export const first = (v: string | string[] | undefined) =>
  (Array.isArray(v) ? v[0] : v) || undefined;
export const isStatus = (v: string | undefined): v is TerritoryUnitStatus =>
  (TERRITORY_UNIT_STATUSES as readonly string[]).includes(v ?? '');

/** Quem vê cada parte: núcleos com `territory:manage`; comunidades só a equipa nacional. */
export function access(me: Me | null, kind: UnitKind) {
  if (!me || !canSee(me.permissions, 'territory')) return false;
  return kind === 'chapter' || isNational(me, 'territory:manage');
}

/** Núcleos | Comunidades (a segunda só para a equipa nacional). */
async function Tabs({ kind, national }: { kind: UnitKind; national: boolean }) {
  const t = await getTranslations('admin.territory');
  if (!national) return null;
  return (
    <nav aria-label={t('tabs.label')}>
      <ul className="flex flex-wrap gap-2 border-b border-line">
        {(['chapter', 'community'] as const).map((k) => (
          <li key={k}>
            <Link
              href={PATHS[k]}
              aria-current={k === kind ? 'page' : undefined}
              className={cn(
                '-mb-px inline-flex min-h-11 items-center border-b-2 px-3 text-body-sm font-semibold',
                k === kind
                  ? 'border-brand text-fg'
                  : 'border-transparent text-fg-muted hover:text-fg',
              )}
            >
              {t(`tabs.${k}`)}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

function BackLink({ href, label }: { href: string; label: string }) {
  return (
    <Link
      href={href}
      className="inline-flex min-h-11 items-center gap-1 self-start text-body-sm font-semibold text-link hover:underline"
    >
      <ArrowLeft aria-hidden className="size-4" />
      {label}
    </Link>
  );
}

/** Mensagem do resultado (?feito=…) ou do erro (?erro=…) de uma ação. */
async function Outcome({ done, error }: { done?: string | undefined; error?: string | undefined }) {
  const t = await getTranslations('admin.territory');
  const te = await getTranslations('admin.editor.errors');
  return (
    <>
      {done && t.has(`done.${done}`) && (
        <FormMessage tone="success">{t(`done.${done}`)}</FormMessage>
      )}
      {error && (
        <FormMessage tone="error">
          {t.has(`errors.${error}`)
            ? t(`errors.${error}`)
            : te.has(error)
              ? te(error)
              : te('unavailable')}
        </FormMessage>
      )}
    </>
  );
}

type Unit = AdminChapter | AdminCommunity;
const placeOf = (u: Unit) =>
  'municipality' in u ? `${u.municipality.name} · ${u.region.name}` : countryName(u.country);

/** Lista de núcleos ou comunidades, com filtro por estado. */
export async function UnitListPage({
  kind,
  me,
  status,
  load,
  done,
  error,
}: {
  kind: UnitKind;
  me: Me | null;
  status: TerritoryUnitStatus | undefined;
  load: () => Promise<{ data: Unit[] } | null>;
  done?: string | undefined;
  error?: string | undefined;
}) {
  const t = await getTranslations('admin.territory');
  const te = await getTranslations('admin.editor.errors');
  const allowed = access(me, kind);
  const national = me !== null && isNational(me, 'territory:manage');
  const page = allowed ? await load() : null;
  const base = PATHS[kind];

  return (
    <div className="flex max-w-4xl flex-col gap-5">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h1 className="font-editorial text-h2 text-fg">{t('title')}</h1>
          <p className="text-body text-fg-muted">{t(`intro.${kind}`)}</p>
        </div>
        {allowed && (
          <Link href={`${base}/${NEW[kind]}`} className={buttonVariants({ size: 'sm' })}>
            <Plus aria-hidden />
            {t(`new.${kind}`)}
          </Link>
        )}
      </header>
      <Tabs kind={kind} national={national} />
      <Outcome done={done} error={error} />
      {!allowed ? (
        <ErrorState
          message={
            kind === 'community' && me && canSee(me.permissions, 'territory')
              ? t('errors.national')
              : te('forbidden')
          }
        />
      ) : (
        <>
          <nav aria-label={t('filter')}>
            <ul className="flex flex-wrap gap-2">
              {([undefined, ...TERRITORY_UNIT_STATUSES] as const).map((s) => (
                <li key={s ?? 'all'}>
                  <Link
                    href={s ? `${base}?estado=${s}` : base}
                    aria-current={s === status ? 'page' : undefined}
                    className={cn(
                      'inline-flex min-h-11 items-center rounded-full border px-4 text-body-sm font-semibold',
                      s === status
                        ? 'border-transparent bg-fg text-canvas'
                        : 'border-line text-fg hover:bg-canvas-subtle',
                    )}
                  >
                    {t(`filters.${s ?? 'all'}`)}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
          <Card className="px-5">
            {!page ? (
              <ErrorState message={t('error')} />
            ) : page.data.length === 0 ? (
              <EmptyState message={t(`empty.${kind}`)} />
            ) : (
              <ul aria-label={t(`tabs.${kind}`)} className="divide-y divide-line">
                {page.data.map((u) => (
                  <li key={u.id} className="flex flex-col gap-2 py-4">
                    <div className="flex flex-wrap items-center gap-2">
                      <TerritoryStatusBadge status={u.status} />
                      <span className="rounded-full bg-link/10 px-3 py-1 text-caption text-link">
                        {placeOf(u)}
                      </span>
                    </div>
                    <h2 className="font-heading text-h6 text-fg">
                      <Link href={`${base}/${u.id}`} className="hover:underline">
                        {u.name}
                      </Link>
                    </h2>
                    {u.functions.length > 0 && (
                      <p className="text-caption text-fg-muted">{u.functions.join(' · ')}</p>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </>
      )}
    </div>
  );
}

/** Novo núcleo ou comunidade. */
export async function NewUnitPage({ kind, me }: { kind: UnitKind; me: Me | null }) {
  const t = await getTranslations('admin.territory');
  const te = await getTranslations('admin.editor');
  return (
    <div className="flex max-w-3xl flex-col gap-5">
      <BackLink href={PATHS[kind]} label={te('back')} />
      <h1 className="font-editorial text-h2 text-fg">{t(`new.${kind}`)}</h1>
      {!access(me, kind) || !me ? (
        <ErrorState message={te('errors.forbidden')} />
      ) : kind === 'chapter' ? (
        <TerritoryForm
          kind="chapter"
          unit={null}
          territory={await loadScopedTerritory(me)}
          action={createChapterAction}
        />
      ) : (
        <TerritoryForm
          kind="community"
          unit={null}
          countries={diasporaCountries()}
          action={createCommunityAction}
        />
      )}
    </div>
  );
}

function Panel({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section
      aria-labelledby={id}
      className="flex flex-col gap-3 rounded-lg border border-line bg-card p-5"
    >
      <h2 id={id} className="font-heading text-h5 text-fg">
        {title}
      </h2>
      {children}
    </section>
  );
}

function Command({
  kind,
  id,
  command,
  label,
  variant,
}: {
  kind: UnitKind;
  id: string;
  command: 'publish' | 'archive' | 'delete';
  label: string;
  variant: 'primary' | 'secondary';
}) {
  return (
    <form action={territoryCommandAction}>
      <input type="hidden" name="kind" value={kind} />
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="command" value={command} />
      <Button type="submit" size="sm" variant={variant} className="w-full">
        {label}
      </Button>
    </form>
  );
}

/** Um núcleo ou comunidade: editar, publicar, arquivar e (núcleos) apagar o rascunho. */
export async function UnitPage({
  kind,
  me,
  unit,
  done,
  error,
}: {
  kind: UnitKind;
  me: Me;
  unit: Unit;
  done?: string | undefined;
  error?: string | undefined;
}) {
  const t = await getTranslations('admin.territory');
  const te = await getTranslations('admin.editor');
  const publicPath =
    kind === 'chapter' ? `/territorio/nucleos/${unit.slug}` : `/diaspora/${unit.slug}`;
  // Só se apaga um núcleo que nunca foi publicado; as comunidades arquivam-se.
  const deletable = kind === 'chapter' && unit.status === 'draft' && !unit.publishedAt;

  return (
    <div className="flex max-w-6xl flex-col gap-5">
      <BackLink href={PATHS[kind]} label={te('back')} />
      <div className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <TerritoryStatusBadge status={unit.status} />
          <span className="rounded-full bg-link/10 px-3 py-1 text-caption text-link">
            {placeOf(unit)}
          </span>
        </div>
        <h1 className="font-editorial text-h2 text-fg">{unit.name}</h1>
        {unit.status === 'published' && (
          <a
            href={`${config.webUrl}${publicPath}`}
            className="inline-flex min-h-11 items-center gap-1 self-start text-body-sm font-semibold text-link hover:underline"
          >
            {t('viewOnSite')}
            <ExternalLink aria-hidden className="size-4" />
          </a>
        )}
      </div>
      <Outcome done={done} error={error} />

      <div className="grid gap-6 desktop:grid-cols-[1fr_20rem] desktop:items-start">
        <div className="order-2 min-w-0 desktop:order-1">
          {kind === 'chapter' && 'municipality' in unit ? (
            <TerritoryForm
              kind="chapter"
              unit={unit}
              territory={await loadScopedTerritory(me)}
              action={updateChapterAction}
            />
          ) : (
            'country' in unit && (
              <TerritoryForm
                kind="community"
                unit={unit}
                countries={diasporaCountries()}
                action={updateCommunityAction}
              />
            )
          )}
        </div>
        <div className="order-1 flex flex-col gap-6 desktop:order-2">
          {unit.status !== 'published' ? (
            <Panel id="sec-publicar" title={t('publish')}>
              <p className="text-body-sm text-fg-muted">{t(`publishHint.${kind}`)}</p>
              <Command
                kind={kind}
                id={unit.id}
                command="publish"
                label={t('publish')}
                variant="primary"
              />
              {deletable && (
                <Command
                  kind={kind}
                  id={unit.id}
                  command="delete"
                  label={t('delete')}
                  variant="secondary"
                />
              )}
            </Panel>
          ) : (
            <Panel id="sec-arquivar" title={t('archive')}>
              <p className="text-body-sm text-fg-muted">{t('archiveHint')}</p>
              <Command
                kind={kind}
                id={unit.id}
                command="archive"
                label={t('archive')}
                variant="secondary"
              />
            </Panel>
          )}
        </div>
      </div>
    </div>
  );
}

/** Página sem acesso (ex.: a coordenação regional nas comunidades da diáspora). */
export async function NoAccess({ kind, me }: { kind: UnitKind; me: Me | null }) {
  const t = await getTranslations('admin.territory');
  const te = await getTranslations('admin.editor');
  return (
    <div className="flex max-w-3xl flex-col gap-5">
      <BackLink href={PATHS.chapter} label={te('back')} />
      <h1 className="font-editorial text-h2 text-fg">{t('title')}</h1>
      <ErrorState
        message={
          kind === 'community' && me && canSee(me.permissions, 'territory')
            ? t('errors.national')
            : te('errors.forbidden')
        }
      />
    </div>
  );
}
