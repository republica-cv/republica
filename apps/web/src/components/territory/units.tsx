import { Card } from '@republica/ui';
import type { Chapter, Community, TerritorySummary } from '@republica/validation';
import { FlaskConical, Mail, Users } from 'lucide-react';
import { getTranslations } from 'next-intl/server';
import type { ReactNode } from 'react';
import { Link } from '@/i18n/navigation';
import { chapterPath, communityPath } from '@/lib/territory/paths';

export function Section({
  id,
  title,
  children,
}: {
  id: string;
  title: string;
  children: ReactNode;
}) {
  return (
    <section aria-labelledby={id} className="flex flex-col gap-4">
      <h2 id={id} className="font-heading text-h4 text-fg">
        {title}
      </h2>
      {children}
    </section>
  );
}

/** Nomes das ilhas e dos concelhos por slug, para o mapa. */
export function placeNames(summary: TerritorySummary): Record<string, string> {
  return Object.fromEntries(
    summary.regions.flatMap((r) => [
      [r.slug, r.name],
      ...r.municipalities.map((m) => [m.slug, m.name] as const),
    ]),
  );
}

/** Concelhos com pelo menos um núcleo publicado. */
export function activeMunicipalities(summary: TerritorySummary): Set<string> {
  return new Set(
    summary.regions.flatMap((r) =>
      r.municipalities.filter((m) => m.chapters > 0).map((m) => m.slug),
    ),
  );
}

/** Nome do país na língua de quem lê ("Portugal", "Estados Unidos"). */
export function countryName(code: string, locale: string): string {
  try {
    return new Intl.DisplayNames([locale], { type: 'region' }).of(code) ?? code;
  } catch {
    return code;
  }
}

export function DemoNote({ children }: { children: ReactNode }) {
  return (
    <p className="inline-flex items-center gap-2 self-start rounded-md bg-caution/10 px-3 py-2 text-body-sm text-caution">
      <FlaskConical aria-hidden className="size-4 shrink-0" />
      {children}
    </p>
  );
}

/** Um núcleo ou uma comunidade numa lista: nome, onde e funções (nunca pessoas). */
export function UnitCard({
  href,
  name,
  place,
  functions,
  level = 3,
}: {
  href: string;
  name: string;
  place: string;
  functions: readonly string[];
  /** Nível do título (4 quando a lista fica debaixo de um título de nível 3). */
  level?: 3 | 4 | undefined;
}) {
  const Heading = level === 4 ? 'h4' : 'h3';
  return (
    <Card className="flex h-full flex-col gap-2 p-5">
      <Heading className="font-heading text-h6 text-fg">
        <Link href={href} className="text-link hover:underline">
          {name}
        </Link>
      </Heading>
      <p className="text-body-sm text-fg-muted">{place}</p>
      {functions.length > 0 && (
        <p className="inline-flex items-start gap-2 text-caption text-fg-muted">
          <Users aria-hidden className="mt-0.5 size-4 shrink-0" />
          {functions.join(' · ')}
        </p>
      )}
    </Card>
  );
}

export async function ChapterList({
  chapters,
  label,
  level,
}: {
  chapters: Chapter[];
  label: string;
  level?: 3 | 4 | undefined;
}) {
  const t = await getTranslations('territory');
  return (
    <ul aria-label={label} className="grid gap-4 tablet:grid-cols-2">
      {chapters.map((c) => (
        <li key={c.id}>
          <UnitCard
            level={level}
            href={chapterPath(c.slug)}
            name={c.name}
            place={t('where', { municipality: c.municipality.name, island: c.region.name })}
            functions={c.functions}
          />
        </li>
      ))}
    </ul>
  );
}

export function CommunityList({
  communities,
  label,
  locale,
}: {
  communities: Community[];
  label: string;
  locale: string;
}) {
  return (
    <ul aria-label={label} className="grid gap-4 tablet:grid-cols-2">
      {communities.map((c) => (
        <li key={c.id}>
          <UnitCard
            href={communityPath(c.slug)}
            name={c.name}
            place={countryName(c.country, locale)}
            functions={c.functions}
          />
        </li>
      ))}
    </ul>
  );
}

/** Funções da equipa e o email genérico do núcleo ou da comunidade. */
export async function TeamAndContact({
  functions,
  email,
  noContact,
}: {
  functions: readonly string[];
  email: string | null;
  noContact: string;
}) {
  const t = await getTranslations('territory');
  return (
    <div className="grid gap-6 tablet:grid-cols-2">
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
            className="inline-flex min-h-11 items-center gap-2 self-start text-body font-semibold break-all text-link hover:underline"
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
