import { ApiClientError } from '@republica/api-client';
import { formatEventStart } from '@republica/localization/format';
import { EmptyState, IslandsMap, LoadingState, type MapLinkProps } from '@republica/ui';
import {
  slugSchema,
  type Chapter,
  type ChapterDetail,
  type Community,
  type TerritorySummary,
} from '@republica/validation';
import { useQuery } from '@tanstack/react-query';
import { Link, useParams } from '@tanstack/react-router';
import { Mail, Users } from 'lucide-react';
import type { ReactNode } from 'react';
import { useLocale, useTranslations } from 'use-intl';
import { LoadError } from '@/components/content';
import { CopyLinkButton } from '@/components/copy-link';
import { useApi } from '@/lib/api';
import { useFlag, useFlags } from '@/lib/flags';

/**
 * Território e Diáspora no computador (entrega 3.3d): os mesmos caminhos da web (o mapa
 * das ilhas a partir do Natural Earth, ilha, concelho, núcleo e diáspora), sem pessoas.
 */
const KEY = ['territory'] as const;

function Gate({ children }: { children: ReactNode }) {
  const t = useTranslations();
  const flags = useFlags();
  const enabled = useFlag('territory');
  if (flags.isPending) return <LoadingState label={t('states.loading')} className="m-8" />;
  if (!enabled) return <EmptyState message={t('territory.error')} className="m-8" />;
  return <>{children}</>;
}

function Section({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section aria-labelledby={id} className="flex flex-col gap-3">
      <h2 id={id} className="font-heading text-h5 text-fg">
        {title}
      </h2>
      {children}
    </section>
  );
}

const linkClass = 'font-semibold text-link hover:underline';

/** O mapa navega pelo histórico em hash da app (#/territorio/…). */
const renderLink = ({ href, className, tabIndex, children }: MapLinkProps) => (
  <a href={`#${href}`} className={className} tabIndex={tabIndex}>
    {children}
  </a>
);

function useSummary() {
  const api = useApi();
  const locale = useLocale();
  return useQuery({
    queryKey: [...KEY, 'summary', locale],
    queryFn: () => api.territorySummary(),
  });
}

function useChapters(q: { region?: string; municipality?: string }) {
  const api = useApi();
  const locale = useLocale();
  return useQuery({
    queryKey: [...KEY, 'chapters', q, locale],
    queryFn: async () => (await api.chapters.list(q)).data,
  });
}

const names = (s: TerritorySummary) =>
  Object.fromEntries(
    s.regions.flatMap((r) => [
      [r.slug, r.name],
      ...r.municipalities.map((m) => [m.slug, m.name] as const),
    ]),
  );
const active = (s: TerritorySummary) =>
  new Set(
    s.regions.flatMap((r) => r.municipalities.filter((m) => m.chapters > 0).map((m) => m.slug)),
  );

export function countryName(code: string, locale: string): string {
  try {
    return new Intl.DisplayNames([locale], { type: 'region' }).of(code) ?? code;
  } catch {
    return code;
  }
}

function TerritoryMap({
  summary,
  island,
  current,
}: {
  summary: TerritorySummary;
  island?: string;
  current?: string;
}) {
  const t = useTranslations('territory');
  return (
    <div className="flex flex-col gap-2 rounded-xl bg-card p-4 shadow-sm">
      <IslandsMap
        island={island}
        current={current}
        names={names(summary)}
        active={active(summary)}
        hrefOf={(m, i) => (island ? `/territorio/${i}/${m}` : `/territorio/${i}`)}
        renderLink={renderLink}
        legend={{
          active: t('legend.active'),
          inactive: t('legend.inactive'),
          current: t('legend.current'),
        }}
      />
      <p className="text-caption text-fg-muted">{t('mapSource')}</p>
    </div>
  );
}

function UnitCard({
  name,
  place,
  functions,
  link,
  level = 3,
}: {
  name: string;
  place: string;
  functions: readonly string[];
  link: ReactNode;
  level?: 3 | 4 | undefined;
}) {
  const Heading = level === 4 ? 'h4' : 'h3';
  return (
    <div className="flex h-full flex-col gap-2 rounded-xl bg-card p-5 shadow-sm">
      <Heading className="font-heading text-h6 text-fg">{link ?? name}</Heading>
      <p className="text-body-sm text-fg-muted">{place}</p>
      {functions.length > 0 && (
        <p className="inline-flex items-start gap-2 text-caption text-fg-muted">
          <Users aria-hidden className="mt-0.5 size-4 shrink-0" />
          {functions.join(' · ')}
        </p>
      )}
    </div>
  );
}

function ChapterCards({
  chapters,
  label,
  level,
}: {
  chapters: Chapter[];
  label: string;
  level?: 3 | 4 | undefined;
}) {
  const t = useTranslations('territory');
  return (
    <ul aria-label={label} className="grid gap-4 lg:grid-cols-2">
      {chapters.map((c) => (
        <li key={c.id}>
          <UnitCard
            name={c.name}
            level={level}
            place={t('where', { municipality: c.municipality.name, island: c.region.name })}
            functions={c.functions}
            link={
              <Link to="/territorio/nucleos/$slug" params={{ slug: c.slug }} className={linkClass}>
                {c.name}
              </Link>
            }
          />
        </li>
      ))}
    </ul>
  );
}

/** Rota /territorio (3.3d): mapa, ilhas e concelhos com os núcleos, e a diáspora. */
export function TerritoryPage() {
  const t = useTranslations('territory');
  const summary = useSummary();
  return (
    <Gate>
      <div className="mx-auto flex max-w-6xl flex-col gap-6 p-8">
        <div className="flex flex-col gap-2">
          <h1 className="font-heading text-h3 text-fg">{t('title')}</h1>
          <p className="text-body-sm text-fg-muted">{t('intro')}</p>
          <p className="text-body-sm text-fg-muted">{t('privacy')}</p>
        </div>
        {summary.isPending ? (
          <LoadingState label={t('title')} />
        ) : summary.isError ? (
          <LoadError error={summary.error} onRetry={() => void summary.refetch()} />
        ) : (
          <>
            <div className="grid gap-8 xl:grid-cols-[3fr_2fr]">
              <Section id="mapa" title={t('map')}>
                <TerritoryMap summary={summary.data} />
              </Section>
              <Section id="ilhas" title={t('islands')}>
                <ul className="flex flex-col gap-3">
                  {summary.data.regions.map((r) => (
                    <li key={r.slug} className="flex flex-col gap-1">
                      <p className="flex flex-wrap items-baseline justify-between gap-x-3">
                        <Link
                          to="/territorio/$ilha"
                          params={{ ilha: r.slug }}
                          className={`inline-flex min-h-11 items-center text-body ${linkClass}`}
                        >
                          {r.name}
                        </Link>
                        <span className="text-body-sm text-fg-muted">
                          {t('chaptersCount', { count: r.chapters })}
                        </span>
                      </p>
                      {r.municipalities.length > 1 && (
                        <p className="text-body-sm text-fg-muted">
                          {r.municipalities.map((m) => m.name).join(' · ')}
                        </p>
                      )}
                    </li>
                  ))}
                </ul>
              </Section>
            </div>
            <Section id="diaspora" title={t('diaspora.title')}>
              <div className="flex flex-col items-start gap-3 rounded-xl bg-card p-5 shadow-sm">
                <p className="text-body text-fg">{t('diaspora.intro')}</p>
                <p className="text-body-sm text-fg-muted">
                  {t('diaspora.count', {
                    count: summary.data.diaspora.communities,
                    countries: summary.data.diaspora.countries.length,
                  })}
                </p>
                <Link to="/diaspora" className={`inline-flex min-h-11 items-center ${linkClass}`}>
                  {t('diaspora.see')}
                </Link>
              </div>
            </Section>
          </>
        )}
      </div>
    </Gate>
  );
}

/** Rota /territorio/$ilha (3.3d): o mapa da ilha e os núcleos por concelho. */
export function IslandPage() {
  const t = useTranslations('territory');
  const { ilha } = useParams({ from: '/territorio/$ilha' });
  const summary = useSummary();
  const chapters = useChapters({ region: ilha });
  const region = summary.data?.regions.find((r) => r.slug === ilha);
  return (
    <Gate>
      {summary.isPending ? (
        <LoadingState label={t('title')} className="m-8" />
      ) : summary.isError ? (
        <div className="m-8">
          <LoadError error={summary.error} onRetry={() => void summary.refetch()} />
        </div>
      ) : !region ? (
        <EmptyState message={t('noChapters')} className="m-8" />
      ) : (
        <div className="mx-auto flex max-w-6xl flex-col gap-6 p-8">
          <div className="flex flex-col gap-2">
            <Link to="/territorio" className={`self-start text-body-sm ${linkClass}`}>
              {t('title')}
            </Link>
            <h1 className="font-heading text-h3 text-fg">{region.name}</h1>
            <p className="text-body-sm text-fg-muted">
              {t('islandIntro', { island: region.name })}
            </p>
          </div>
          <div className="grid gap-8 xl:grid-cols-[2fr_3fr]">
            <div className="self-start">
              <TerritoryMap summary={summary.data} island={region.slug} />
            </div>
            <Section id="concelhos" title={t('municipalities')}>
              {chapters.isPending ? (
                <LoadingState label={t('municipalities')} />
              ) : chapters.isError ? (
                <LoadError error={chapters.error} onRetry={() => void chapters.refetch()} />
              ) : (
                <ul className="flex flex-col gap-6">
                  {region.municipalities.map((m) => {
                    const here = chapters.data.filter((c) => c.municipality.slug === m.slug);
                    return (
                      <li key={m.slug} className="flex flex-col gap-3">
                        <h3 className="flex flex-wrap items-baseline justify-between gap-x-3">
                          <Link
                            to="/territorio/$ilha/$concelho"
                            params={{ ilha: region.slug, concelho: m.slug }}
                            className={`inline-flex min-h-11 items-center font-heading text-h6 ${linkClass}`}
                          >
                            {m.name}
                          </Link>
                          <span className="text-body-sm font-normal text-fg-muted">
                            {t('chaptersCount', { count: here.length })}
                          </span>
                        </h3>
                        {here.length > 0 && (
                          <ChapterCards
                            chapters={here}
                            label={t('chaptersIn', { place: m.name })}
                            level={4}
                          />
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
            </Section>
          </div>
        </div>
      )}
    </Gate>
  );
}

/** Rota /territorio/$ilha/$concelho (3.3d): o concelho em destaque e os seus núcleos. */
export function MunicipalityPage() {
  const t = useTranslations('territory');
  const { ilha, concelho } = useParams({ from: '/territorio/$ilha/$concelho' });
  const summary = useSummary();
  const chapters = useChapters({ region: ilha, municipality: concelho });
  const region = summary.data?.regions.find((r) => r.slug === ilha);
  const municipality = region?.municipalities.find((m) => m.slug === concelho);
  return (
    <Gate>
      {summary.isPending ? (
        <LoadingState label={t('title')} className="m-8" />
      ) : summary.isError ? (
        <div className="m-8">
          <LoadError error={summary.error} onRetry={() => void summary.refetch()} />
        </div>
      ) : !region || !municipality ? (
        <EmptyState message={t('noChapters')} className="m-8" />
      ) : (
        <div className="mx-auto flex max-w-6xl flex-col gap-6 p-8">
          <div className="flex flex-col gap-2">
            <Link
              to="/territorio/$ilha"
              params={{ ilha: region.slug }}
              className={`self-start text-body-sm ${linkClass}`}
            >
              {region.name}
            </Link>
            <h1 className="font-heading text-h3 text-fg">{municipality.name}</h1>
            <p className="text-body-sm text-fg-muted">
              {t('municipalityIntro', { municipality: municipality.name, island: region.name })}
            </p>
          </div>
          <div className="grid gap-8 xl:grid-cols-[2fr_3fr]">
            <div className="self-start">
              <TerritoryMap
                summary={summary.data}
                island={region.slug}
                current={municipality.slug}
              />
            </div>
            <Section id="nucleos" title={t('chaptersIn', { place: municipality.name })}>
              {chapters.isPending ? (
                <LoadingState label={t('title')} />
              ) : chapters.isError ? (
                <LoadError error={chapters.error} onRetry={() => void chapters.refetch()} />
              ) : chapters.data.length === 0 ? (
                <EmptyState message={t('noChapters')} />
              ) : (
                <ChapterCards
                  chapters={chapters.data}
                  label={t('chaptersIn', { place: municipality.name })}
                />
              )}
            </Section>
          </div>
        </div>
      )}
    </Gate>
  );
}

/** Funções da equipa (sem nomes) e o email genérico. */
function TeamAndContact({
  functions,
  email,
  noContact,
}: {
  functions: readonly string[];
  email: string | null;
  noContact: string;
}) {
  const t = useTranslations('territory');
  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <Section id="equipa" title={t('functions')}>
        {functions.length === 0 ? (
          <p className="text-body-sm text-fg-muted">{t('noFunctions')}</p>
        ) : (
          <>
            <ul className="flex flex-wrap gap-2">
              {functions.map((f) => (
                <li
                  key={f}
                  className="inline-flex min-h-9 items-center rounded-full border border-line px-3 text-body-sm text-fg"
                >
                  {f}
                </li>
              ))}
            </ul>
            <p className="text-caption text-fg-muted">{t('functionsNote')}</p>
          </>
        )}
      </Section>
      <Section id="contacto" title={t('contact')}>
        {email ? (
          <a
            href={`mailto:${email}`}
            className={`inline-flex min-h-11 items-center gap-2 self-start break-all ${linkClass}`}
          >
            <Mail aria-hidden className="size-5 shrink-0" />
            {email}
          </a>
        ) : (
          <p className="text-body-sm text-fg-muted">{noContact}</p>
        )}
      </Section>
    </div>
  );
}

function DemoNote({ children }: { children: string }) {
  return (
    <p className="self-start rounded-md bg-caution/10 px-3 py-2 text-body-sm text-caution">
      {children}
    </p>
  );
}

function ChapterView({ c }: { c: ChapterDetail }) {
  const t = useTranslations('territory');
  const locale = useLocale();
  const municipality = c.municipality.name;
  const empty = (text: string) => <p className="text-body-sm text-fg-muted">{text}</p>;
  return (
    <div className="mx-auto flex max-w-5xl flex-col gap-6 p-8">
      <div className="flex flex-col gap-2">
        <Link
          to="/territorio/$ilha/$concelho"
          params={{ ilha: c.region.slug, concelho: c.municipality.slug }}
          className={`self-start text-body-sm ${linkClass}`}
        >
          {municipality}
        </Link>
        <p className="text-caption font-semibold text-fg-muted">
          {t('chapter')} · {t('where', { municipality, island: c.region.name })}
        </p>
        <h1 className="font-editorial text-h2 text-fg">{c.name}</h1>
        {c.description && <p className="text-body text-fg">{c.description}</p>}
        {c.isDemo && <DemoNote>{t('demo')}</DemoNote>}
        <CopyLinkButton target={{ kind: 'chapter', slug: c.slug }} />
      </div>
      <TeamAndContact functions={c.functions} email={c.email} noContact={t('noContact')} />
      <div className="grid gap-8 lg:grid-cols-3">
        <Section id="eventos" title={t('events', { municipality })}>
          {c.events.length === 0 ? (
            empty(t('noEvents'))
          ) : (
            <ul className="flex flex-col gap-2">
              {c.events.map((e) => (
                <li key={e.slug} className="flex flex-col">
                  <Link to="/agenda/$slug" params={{ slug: e.slug }} className={linkClass}>
                    {e.title}
                  </Link>
                  <span className="text-body-sm text-fg-muted">
                    {formatEventStart(e.startsAt, locale, e.timeZone)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Section>
        <Section id="propostas" title={t('proposals', { municipality })}>
          {c.proposals.length === 0 ? (
            empty(t('noProposals'))
          ) : (
            <ul className="flex flex-col gap-2">
              {c.proposals.map((p) => (
                <li key={p.slug}>
                  <Link to="/propostas/$slug" params={{ slug: p.slug }} className={linkClass}>
                    {p.title}
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Section>
        <Section id="voluntariado" title={t('opportunities', { municipality })}>
          {c.opportunities.length === 0 ? (
            empty(t('noOpportunities'))
          ) : (
            <ul className="flex flex-col gap-2">
              {c.opportunities.map((o) => (
                <li key={o.slug}>
                  <Link to="/voluntariado/$slug" params={{ slug: o.slug }} className={linkClass}>
                    {o.title}
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Section>
      </div>
    </div>
  );
}

/** Rota /territorio/nucleos/$slug (3.3d): um núcleo, sem pessoas. */
export function ChapterPage() {
  const t = useTranslations();
  const { slug } = useParams({ from: '/territorio/nucleos/$slug' });
  const valid = slugSchema.safeParse(slug);
  const api = useApi();
  const locale = useLocale();
  const query = useQuery({
    queryKey: [...KEY, 'chapter', slug, locale],
    queryFn: () => api.chapters.get(valid.data ?? ''),
    enabled: valid.success,
  });
  const notFound =
    !valid.success || (query.error instanceof ApiClientError && query.error.status === 404);
  return (
    <Gate>
      {notFound ? (
        <EmptyState message={t('territory.noChapters')} className="m-8" />
      ) : query.isPending ? (
        <LoadingState label={t('states.loading')} className="m-8" />
      ) : query.isError ? (
        <div className="m-8">
          <LoadError error={query.error} onRetry={() => void query.refetch()} />
        </div>
      ) : (
        <ChapterView c={query.data} />
      )}
    </Gate>
  );
}

/** Rota /diaspora (3.3d): as comunidades por país. */
export function DiasporaPage() {
  const t = useTranslations('territory');
  const api = useApi();
  const locale = useLocale();
  const query = useQuery({
    queryKey: [...KEY, 'communities', locale],
    queryFn: async () => (await api.communities.list()).data,
  });
  const groups = new Map<string, Community[]>();
  for (const c of query.data ?? []) groups.set(c.country, [...(groups.get(c.country) ?? []), c]);
  const countries = [...groups.keys()]
    .map((code) => ({ code, name: countryName(code, locale) }))
    .sort((a, b) => a.name.localeCompare(b.name, locale));
  return (
    <Gate>
      <div className="mx-auto flex max-w-5xl flex-col gap-6 p-8">
        <div className="flex flex-col gap-2">
          <Link to="/territorio" className={`self-start text-body-sm ${linkClass}`}>
            {t('title')}
          </Link>
          <h1 className="font-heading text-h3 text-fg">{t('diaspora.title')}</h1>
          <p className="text-body-sm text-fg-muted">{t('diaspora.intro')}</p>
          <p className="text-body-sm text-fg-muted">{t('diaspora.privacy')}</p>
        </div>
        {query.isPending ? (
          <LoadingState label={t('diaspora.title')} />
        ) : query.isError ? (
          <LoadError error={query.error} onRetry={() => void query.refetch()} />
        ) : countries.length === 0 ? (
          <EmptyState message={t('diaspora.empty')} />
        ) : (
          countries.map((country) => (
            <Section
              key={country.code}
              id={`pais-${country.code.toLowerCase()}`}
              title={country.name}
            >
              <ul aria-label={country.name} className="grid gap-4 lg:grid-cols-2">
                {(groups.get(country.code) ?? []).map((c) => (
                  <li key={c.id}>
                    <UnitCard
                      name={c.name}
                      place={country.name}
                      functions={c.functions}
                      link={
                        <Link to="/diaspora/$slug" params={{ slug: c.slug }} className={linkClass}>
                          {c.name}
                        </Link>
                      }
                    />
                  </li>
                ))}
              </ul>
            </Section>
          ))
        )}
      </div>
    </Gate>
  );
}

/** Rota /diaspora/$slug (3.3d): uma comunidade, sem pessoas. */
export function CommunityPage() {
  const t = useTranslations();
  const { slug } = useParams({ from: '/diaspora/$slug' });
  const valid = slugSchema.safeParse(slug);
  const api = useApi();
  const locale = useLocale();
  const query = useQuery({
    queryKey: [...KEY, 'community', slug, locale],
    queryFn: () => api.communities.get(valid.data ?? ''),
    enabled: valid.success,
  });
  const notFound =
    !valid.success || (query.error instanceof ApiClientError && query.error.status === 404);
  const c = query.data;
  return (
    <Gate>
      {notFound ? (
        <EmptyState message={t('territory.diaspora.empty')} className="m-8" />
      ) : query.isPending ? (
        <LoadingState label={t('states.loading')} className="m-8" />
      ) : query.isError || !c ? (
        <div className="m-8">
          <LoadError error={query.error} onRetry={() => void query.refetch()} />
        </div>
      ) : (
        <div className="mx-auto flex max-w-5xl flex-col gap-6 p-8">
          <div className="flex flex-col gap-2">
            <Link to="/diaspora" className={`self-start text-body-sm ${linkClass}`}>
              {t('territory.diaspora.title')}
            </Link>
            <p className="text-caption font-semibold text-fg-muted">
              {t('territory.diaspora.community')} · {countryName(c.country, locale)}
            </p>
            <h1 className="font-editorial text-h2 text-fg">{c.name}</h1>
            {c.description && <p className="text-body text-fg">{c.description}</p>}
            {c.isDemo && <DemoNote>{t('territory.diaspora.demo')}</DemoNote>}
            <CopyLinkButton target={{ kind: 'community', slug: c.slug }} />
          </div>
          <TeamAndContact
            functions={c.functions}
            email={c.email}
            noContact={t('territory.diaspora.noContact')}
          />
        </div>
      )}
    </Gate>
  );
}
