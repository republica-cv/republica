import { idSchema, LOCALES, MACHINE_LOCALES, slugSchema } from '@republica/validation';

/**
 * Ligações partilháveis (entrega 2.11, docs/mobile.md): a mesma ligação
 * (`https://republica.cv/…` ou `republica://…`) abre o mesmo conteúdo na web, no telemóvel
 * e no computador. A web é a referência (as ligações partilhadas são as dela); cada app
 * traduz para o seu ecrã. Tudo o que vem de fora é validado (slug ou id) antes de abrir.
 */

// ───────────────────────── Organizações (ADR-019, 3B.5c) ─────────────────────────

/** As organizações na web. */
export const ORGANIZATIONS_PATH = '/organizacoes';

/** A organização n.º 1 (o Movimento Libertário): a dona do conteúdo de antes da Fase 3B. */
export const FIRST_ORGANIZATION_SLUG = 'libertario';

/** As secções de uma organização na web, dentro de `/organizacoes/<slug>`. */
export const ORGANIZATION_SECTION_SEGMENTS = {
  proposals: 'propostas',
  media: 'media',
  news: 'media/noticias',
  articles: 'media/artigos',
  documents: 'documentos',
  agenda: 'agenda',
  transparency: 'transparencia',
  polls: 'sondagens',
  consultations: 'consultas',
  membership: 'membro',
} as const;
export type OrganizationSectionPath = keyof typeof ORGANIZATION_SECTION_SEGMENTS;

export const organizationPath = (org: string) => `${ORGANIZATIONS_PATH}/${encodeURIComponent(org)}`;

/**
 * O caminho de uma secção. Sem organização, a n.º 1: o conteúdo ainda não diz de que
 * organização é (os módulos passam a ser por organização nas entregas 3B.6 a 3B.9).
 */
export const sectionPath = (section: OrganizationSectionPath, org = FIRST_ORGANIZATION_SLUG) =>
  `${organizationPath(org)}/${ORGANIZATION_SECTION_SEGMENTS[section]}`;

/** Os endereços de antes da 3B.5c (sem idioma) e para onde passaram. */
const LEGACY: readonly { from: string; to: string; nested: boolean }[] = [
  { from: '/propostas', to: sectionPath('proposals'), nested: true },
  { from: '/media', to: sectionPath('media'), nested: true },
  { from: '/documentos', to: sectionPath('documents'), nested: true },
  { from: '/agenda', to: sectionPath('agenda'), nested: true },
  { from: '/transparencia', to: sectionPath('transparency'), nested: true },
  { from: '/participar/membro', to: sectionPath('membership'), nested: false },
  { from: '/movimento', to: organizationPath(FIRST_ORGANIZATION_SLUG), nested: false },
  { from: '/visao', to: organizationPath(FIRST_ORGANIZATION_SLUG), nested: false },
];

/**
 * Um endereço antigo (sem o prefixo de idioma) → o novo, dentro da organização n.º 1; null
 * se não for antigo. As ligações partilhadas antes da mudança continuam a abrir.
 */
export function legacyPath(path: string): string | null {
  for (const { from, to, nested } of LEGACY) {
    if (path === from) return to;
    if (nested && path.startsWith(`${from}/`)) return `${to}${path.slice(from.length)}`;
  }
  return null;
}

/**
 * O conteúdo de uma organização (3B.8c): a página dele é na página da organização dona
 * (`organization`, o slug). Sem ela, a n.º 1; a página da web leva à organização certa.
 */
type OwnedBy = { organization?: string };

export type LinkTarget =
  | ({ kind: 'proposal'; slug: string } & OwnedBy)
  | { kind: 'debate'; slug: string }
  | { kind: 'group'; slug: string }
  | { kind: 'event'; slug: string }
  | { kind: 'opportunity'; slug: string }
  | ({ kind: 'news'; slug: string } & OwnedBy)
  | ({ kind: 'article'; slug: string } & OwnedBy)
  | ({ kind: 'document'; slug: string } & OwnedBy)
  | { kind: 'indicator'; slug: string }
  | { kind: 'chapter'; slug: string }
  | { kind: 'community'; slug: string }
  | { kind: 'consultation'; id: string }
  | { kind: 'poll'; id: string };

type Kind = LinkTarget['kind'];

/** Caminho na web de cada tipo (sem idioma: o site escolhe o de quem abre). */
const WEB: Record<Kind, string> = {
  proposal: sectionPath('proposals'),
  debate: '/agora/debates',
  group: '/agora/grupos',
  // A página de cada evento é na Ágora (3B.8a), seja da plataforma ou de uma organização.
  event: '/agora/eventos',
  opportunity: '/participar/voluntario',
  news: sectionPath('news'),
  article: sectionPath('articles'),
  document: sectionPath('documents'),
  indicator: '/dados',
  chapter: '/territorio/nucleos',
  community: '/diaspora',
  consultation: '/agora/consultas',
  poll: '/agora/sondagens',
};

/** Telemóvel (Expo Router): só o que tem ecrã próprio; o resto abre no site. */
const MOBILE: Partial<Record<Kind, string>> = {
  proposal: '/propostas',
  debate: '/agora/debates',
  group: '/agora/grupos',
  event: '/agora/eventos',
  opportunity: '/agora/voluntariado',
  consultation: '/agora/consultas',
  indicator: '/dados',
  chapter: '/territorio/nucleos',
  community: '/diaspora',
};

/** Computador (TanStack Router): idem. */
const DESKTOP: Partial<Record<Kind, string>> = {
  proposal: '/propostas',
  debate: '/debates',
  group: '/grupos',
  event: '/agenda',
  opportunity: '/voluntariado',
  consultation: '/consultas',
  indicator: '/dados',
  chapter: '/territorio/nucleos',
  community: '/diaspora',
};

/** Identificador das apps (iOS e Android); o mesmo de apps/mobile/app.json. */
export const APP_ID = 'cv.republica.app';

/** Onde ficavam antes (ligações já partilhadas, que continuam a abrir). */
const PREVIOUS: Partial<Record<Kind, readonly string[]>> = {
  // Até à 3B.8a, os eventos eram da agenda do Movimento Libertário.
  event: [sectionPath('agenda')],
};

/**
 * Caminhos da web que abrem nas apps (os que têm ecrã próprio), para os ficheiros de
 * verificação do domínio (iOS e Android) e os filtros de ligações do Android.
 */
export const APP_LINK_PREFIXES: readonly string[] = (Object.keys(MOBILE) as Kind[]).flatMap(
  (kind) =>
    [WEB[kind], ...(PREVIOUS[kind] ?? [])].flatMap((base) => [
      base,
      // Também os endereços antigos que passaram para este (ligações já partilhadas).
      ...LEGACY.filter((l) => l.nested && l.to === base).map((l) => l.from),
    ]),
);

/** O que se abre dentro da página de uma organização: `/organizacoes/<slug>/<secção>/<chave>`. */
const ORGANIZATION_ITEMS: Record<string, Kind> = {
  [ORGANIZATION_SECTION_SEGMENTS.proposals]: 'proposal',
  [ORGANIZATION_SECTION_SEGMENTS.agenda]: 'event',
  [ORGANIZATION_SECTION_SEGMENTS.news]: 'news',
  [ORGANIZATION_SECTION_SEGMENTS.articles]: 'article',
  [ORGANIZATION_SECTION_SEGMENTS.documents]: 'document',
};

const keyOf = (t: LinkTarget) => ('slug' in t ? t.slug : t.id);
const join = (base: string, key: string) => `${base}/${encodeURIComponent(key)}`;

/** As secções das organizações onde fica o conteúdo de cada uma. */
const OWNED: Partial<Record<Kind, OrganizationSectionPath>> = {
  proposal: 'proposals',
  news: 'news',
  article: 'articles',
  document: 'documents',
};

export function webPath(target: LinkTarget): string {
  const section = OWNED[target.kind];
  const organization = 'organization' in target ? target.organization : undefined;
  if (section && organization) return join(sectionPath(section, organization), keyOf(target));
  return join(WEB[target.kind], keyOf(target));
}

/** Ligação absoluta para partilhar (o endereço público do site). */
export function shareUrl(webUrl: string, target: LinkTarget): string {
  return `${webUrl.replace(/\/$/, '')}${webPath(target)}`;
}

/** Caminho no telemóvel; null: sem ecrã próprio (abre-se no site). */
export function mobilePath(target: LinkTarget): string | null {
  const base = MOBILE[target.kind];
  return base ? join(base, keyOf(target)) : null;
}

/** Caminho no computador; null: sem página própria (abre-se no site). */
export function desktopPath(target: LinkTarget): string | null {
  const base = DESKTOP[target.kind];
  return base ? join(base, keyOf(target)) : null;
}

/** Prefixos de idioma que o site usa (`/en/…`, `/de/…`). */
const LOCALE_PREFIX = new RegExp(
  `^/(?:${[...new Set([...LOCALES, ...MACHINE_LOCALES])].join('|')})(?=/|$)`,
);

/** Os domínios aceites numa ligação absoluta (por defeito, só o site oficial). */
export interface ParseOptions {
  hosts?: readonly string[];
}

/**
 * Ligação (absoluta, `republica://` ou só o caminho) → o conteúdo; null se não for uma
 * ligação nossa ou se o identificador não for válido. Ignora o idioma, a pesquisa e a
 * âncora.
 */
export function parseLink(link: string, options: ParseOptions = {}): LinkTarget | null {
  let path: string;
  // Sem o URL global: no React Native está incompleto (hostname, pathname).
  const absolute = /^(https?):\/\/([^/?#]+)([^?#]*)/i.exec(link);
  if (link.startsWith('republica://')) {
    // Esquema da app: o "host" é o primeiro segmento do caminho.
    path = `/${link.slice('republica://'.length)}`;
  } else if (absolute) {
    const [, protocol = '', host = '', pathname = ''] = absolute;
    const hosts = options.hosts ?? ['republica.cv', 'www.republica.cv'];
    if (!hosts.includes(host.toLowerCase())) return null;
    // Só https (em desenvolvimento, também o computador local ou da rede de casa).
    const local = /^(localhost|127\.0\.0\.1|192\.168\.|10\.)/.test(host);
    if (protocol.toLowerCase() !== 'https' && !local) return null;
    path = pathname || '/';
  } else if (link.startsWith('/')) {
    path = link;
  } else {
    return null;
  }
  path = path.split(/[?#]/)[0] ?? '';
  path = decodeURIComponentSafe(path).replace(/\/+$/, '').replace(LOCALE_PREFIX, '');
  path = legacyPath(path) ?? path;

  // Dentro da página de qualquer organização (também as ligações de antes da 3B.8a).
  const inOrganization = /^\/organizacoes\/[^/]+\/(.+)\/([^/]+)$/.exec(path);
  const nested = inOrganization ? ORGANIZATION_ITEMS[inOrganization[1] ?? ''] : undefined;
  if (inOrganization && nested) {
    const key = inOrganization[2] ?? '';
    return slugSchema.safeParse(key).success ? ({ kind: nested, slug: key } as LinkTarget) : null;
  }

  for (const kind of Object.keys(WEB) as Kind[]) {
    const prefix = `${WEB[kind]}/`;
    if (!path.startsWith(prefix)) continue;
    const key = path.slice(prefix.length);
    if (key.includes('/')) return null;
    if (kind === 'consultation' || kind === 'poll') {
      return idSchema.safeParse(key).success ? { kind, id: key } : null;
    }
    return slugSchema.safeParse(key).success ? { kind, slug: key } : null;
  }
  return null;
}

function decodeURIComponentSafe(value: string) {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}
