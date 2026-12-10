import { idSchema, LOCALES, MACHINE_LOCALES, slugSchema } from '@republica/validation';

/**
 * Ligações partilháveis (entrega 2.11, docs/mobile.md): a mesma ligação
 * (`https://republica.cv/…` ou `republica://…`) abre o mesmo conteúdo na web, no telemóvel
 * e no computador. A web é a referência (as ligações partilhadas são as dela); cada app
 * traduz para o seu ecrã. Tudo o que vem de fora é validado (slug ou id) antes de abrir.
 */

export type LinkTarget =
  | { kind: 'proposal'; slug: string }
  | { kind: 'debate'; slug: string }
  | { kind: 'group'; slug: string }
  | { kind: 'event'; slug: string }
  | { kind: 'opportunity'; slug: string }
  | { kind: 'news'; slug: string }
  | { kind: 'article'; slug: string }
  | { kind: 'document'; slug: string }
  | { kind: 'indicator'; slug: string }
  | { kind: 'chapter'; slug: string }
  | { kind: 'community'; slug: string }
  | { kind: 'consultation'; id: string }
  | { kind: 'poll'; id: string };

type Kind = LinkTarget['kind'];

/** Caminho na web de cada tipo (sem idioma: o site escolhe o de quem abre). */
const WEB: Record<Kind, string> = {
  proposal: '/propostas',
  debate: '/agora/debates',
  group: '/agora/grupos',
  event: '/agenda',
  opportunity: '/participar/voluntario',
  news: '/media/noticias',
  article: '/media/artigos',
  document: '/documentos',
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

/**
 * Caminhos da web que abrem nas apps (os que têm ecrã próprio), para os ficheiros de
 * verificação do domínio (iOS e Android) e os filtros de ligações do Android.
 */
export const APP_LINK_PREFIXES: readonly string[] = (Object.keys(MOBILE) as Kind[]).map(
  (kind) => WEB[kind],
);

const keyOf = (t: LinkTarget) => ('slug' in t ? t.slug : t.id);
const join = (base: string, key: string) => `${base}/${encodeURIComponent(key)}`;

export function webPath(target: LinkTarget): string {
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
