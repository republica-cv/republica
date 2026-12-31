/**
 * CMS simulado em memória para os E2E do painel: criar, ver, editar (com versão),
 * mudar o estado e nova versão de documento. Segue as regras da API real que os
 * testes do painel exercitam (estados permitidos, campos obrigatórios para publicar,
 * conflito de versão). As permissões finas e o território são testados na API.
 */
import { randomUUID } from 'node:crypto';

const now = () => new Date().toISOString();
const author = { displayName: '[DEMO] Editor E2E' };
const MUNICIPALITIES = {
  praia: { id: '00000000-0000-4000-9000-000000000901', slug: 'praia', name: 'Praia' },
  tarrafal: { id: '00000000-0000-4000-9000-000000000903', slug: 'tarrafal', name: 'Tarrafal' },
  sal: { id: '00000000-0000-4000-9000-000000000902', slug: 'sal', name: 'Sal' },
};

const PROPOSAL_TRANSITIONS = {
  draft: ['in_review', 'archived'],
  in_review: ['draft', 'public', 'archived'],
  public: ['in_consultation', 'approved', 'archived'],
  in_consultation: ['public', 'approved', 'archived'],
  approved: ['implementation', 'archived'],
  implementation: ['completed', 'archived'],
  completed: ['archived'],
  archived: ['draft'],
};
const CONTENT_TRANSITIONS = {
  draft: ['in_review', 'archived'],
  in_review: ['draft', 'published', 'archived'],
  published: ['archived'],
  archived: ['draft'],
};
const PUBLIC = ['public', 'in_consultation', 'approved', 'implementation', 'completed'];

/**
 * Storage simulado do envio direto (o navegador faz PUT para a API simulada, como faria
 * para o Supabase Storage). A base é definida pela API simulada (porta em uso).
 */
let storageBase = 'http://localhost:4100';
export const setStorageBase = (url) => {
  storageBase = url;
};
const uploads = new Map();
/** PUT do navegador: guarda os bytes de um envio autorizado (caminho = documento/versão/uploadId). */
export function receiveUpload(path, bytes) {
  uploads.set(path, bytes);
}
/** Para os outros mocks (comprovativos das organizações, 3B.4b). */
export const storageUrl = (path) => `${storageBase}/__storage/${path}`;
export const uploadedBytes = (path) => uploads.get(path);
const DOCUMENT_MAX_BYTES = 20 * 1024 * 1024;

/**
 * Itens criados durante os testes (os mais recentes primeiro nas listas), por dono: uma
 * organização no painel dela (`<sessão>:<organização>`, uma cópia por sessão; 3B.8c).
 */
const stores = new Map();
function storeOf(owner) {
  let store = stores.get(owner);
  if (!store) {
    store = { proposals: new Map(), posts: new Map(), documents: new Map() };
    stores.set(owner, store);
  }
  return store;
}
export const createdItems = (kind, owner) => [...storeOf(owner)[kind].values()].reverse();

const fail = (status, code, details = []) => ({
  status,
  body: { error: { code, message: 'x', details, requestId: 'e2e' } },
});

const slugify = (text) =>
  text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 100) || 'conteudo';

function create(kind, body, owner) {
  const id = randomUUID();
  const base = {
    id,
    slug: body.slug ?? `${slugify(body.title)}-${id.slice(0, 4)}`,
    locale: body.locale ?? 'pt-PT',
    title: body.title,
    publishedAt: null,
    isDemo: true,
    status: 'draft',
    // Quem vê (3B.8d): público só para todos.
    visibility: (body.audience ?? 'everyone') === 'everyone' ? 'public' : 'internal',
    audience: body.audience ?? 'everyone',
    version: 1,
    createdAt: now(),
    updatedAt: now(),
    author,
    // A organização dona (3B.8c): a do painel.
    organization: { slug: owner.split(':').pop(), name: owner.split(':').pop() },
  };
  let item;
  if (kind === 'proposals') {
    item = {
      ...base,
      summary: body.summary ?? '',
      problem: body.problem ?? '',
      diagnosis: body.diagnosis ?? '',
      objective: body.objective ?? '',
      solution: body.solution ?? '',
      beneficiaries: body.beneficiaries ?? '',
      sector: body.sector,
      priority: body.priority ?? 'medium',
      municipality: body.municipality ? (MUNICIPALITIES[body.municipality] ?? null) : null,
      estimatedCost: body.estimatedCost ?? null,
      currency: body.currency ?? 'CVE',
      fundingSource: body.fundingSource ?? null,
      timelineMonths: body.timelineMonths ?? null,
      supportCount: 0,
      indicators: body.indicators ?? [],
      sources: body.sources ?? [],
    };
  } else if (kind === 'posts') {
    item = {
      ...base,
      type: body.type ?? 'news',
      excerpt: body.excerpt ?? '',
      body: body.body ?? '',
      category: body.category,
      coverImageAlt: body.coverImageAlt ?? null,
    };
  } else {
    item = {
      ...base,
      description: body.description ?? '',
      category: body.category,
      tags: (body.tags ?? []).map((t) => t.toLowerCase()),
      currentVersion: 1,
      versions: [
        {
          version: 1,
          changeNote: body.changeNote ?? null,
          hasFile: false,
          mimeType: null,
          sizeBytes: null,
          createdAt: now(),
        },
      ],
    };
  }
  storeOf(owner)[kind].set(id, item);
  return { status: 201, body: item };
}

function update(kind, item, body) {
  if (body.version !== item.version)
    return fail(409, 'CONFLICT', [{ path: 'version', issue: 'stale' }]);
  const { slug, municipality, ...fields } = body;
  delete fields.version;
  delete fields.changeNote;
  if (slug !== undefined && slug !== item.slug) {
    if (item.publishedAt) return fail(409, 'CONFLICT', [{ path: 'slug', issue: 'locked' }]);
    item.slug = slug;
  }
  if (municipality !== undefined)
    item.municipality = municipality ? MUNICIPALITIES[municipality] : null;
  Object.assign(item, fields, { version: item.version + 1, updatedAt: now() });
  if (fields.audience) item.visibility = fields.audience === 'everyone' ? 'public' : 'internal';
  if (kind === 'documents' && fields.tags) item.tags = fields.tags.map((t) => t.toLowerCase());
  return { status: 200, body: item };
}

function missingForPublication(kind, item) {
  const required =
    kind === 'proposals'
      ? ['summary', 'problem', 'diagnosis', 'objective', 'solution', 'beneficiaries']
      : kind === 'posts'
        ? ['excerpt', 'body']
        : ['description'];
  const missing = required
    .filter((f) => !String(item[f] ?? '').trim())
    .map((path) => ({ path, issue: 'required_for_publication' }));
  if (
    kind === 'proposals' &&
    missing.length === 0 &&
    item.indicators.length > 0 &&
    item.sources.length === 0
  ) {
    missing.push({ path: 'sources', issue: 'required_for_publication' });
  }
  return missing;
}

function transition(kind, item, body) {
  const map = kind === 'proposals' ? PROPOSAL_TRANSITIONS : CONTENT_TRANSITIONS;
  if (!map[item.status].includes(body.to)) {
    return fail(400, 'BAD_REQUEST', [{ path: 'to', issue: `invalid_transition:${item.status}` }]);
  }
  if (body.version !== item.version)
    return fail(409, 'CONFLICT', [{ path: 'version', issue: 'stale' }]);
  const goesPublic = kind === 'proposals' ? PUBLIC.includes(body.to) : body.to === 'published';
  const isPublic =
    kind === 'proposals' ? PUBLIC.includes(item.status) : item.status === 'published';
  if (goesPublic && !isPublic) {
    const missing = missingForPublication(kind, item);
    if (missing.length > 0) return fail(400, 'VALIDATION_ERROR', missing);
  }
  item.status = body.to;
  if (goesPublic && !item.publishedAt) item.publishedAt = now();
  item.updatedAt = now();
  return { status: 200, body: item };
}

const ITEM_PATH = new RegExp(
  '^/api/v1/cms/(proposals|posts|documents)(?:/([0-9a-f-]{36}))?(/transition|/versions(?:/\\d+/(?:file|upload(?:/complete)?))?)?' +
    '$',
);
const FILE_PATH = new RegExp('/versions/(\\d+)/file' + '$');
const UPLOAD_PATH = new RegExp('/versions/(\\d+)/upload(/complete)?' + '$');

/**
 * Escritas e leitura de um item. Devolve undefined para as listas (tratadas na API simulada).
 * `owner`: de quem são os itens (ver `storeOf`).
 */
export function handleCmsItem(method, pathname, body, raw, owner) {
  const m = ITEM_PATH.exec(pathname);
  if (!m) return undefined;
  const [, kind, id, action] = m;
  if (!id) return method === 'POST' ? create(kind, body, owner) : undefined;
  const item = storeOf(owner)[kind].get(id);
  if (!item) return fail(404, 'NOT_FOUND');
  if (method === 'GET' && !action) return { status: 200, body: item };
  if (method === 'PATCH' && !action) return update(kind, item, body);
  if (method === 'POST' && action === '/transition') return transition(kind, item, body);
  const upload = UPLOAD_PATH.exec(pathname);
  if (upload && kind === 'documents' && method === 'POST') {
    const v = item.versions.find((x) => x.version === Number(upload[1]));
    if (!v) return fail(404, 'NOT_FOUND');
    if (v.hasFile && item.publishedAt) {
      return fail(409, 'CONFLICT', [{ path: 'file', issue: 'locked' }]);
    }
    if (!upload[2]) {
      // Autorização: como a API real, recusa logo o que excede o limite.
      if (body.sizeBytes > DOCUMENT_MAX_BYTES) {
        return fail(400, 'VALIDATION_ERROR', [{ path: 'file', issue: 'too_large' }]);
      }
      const uploadId = randomUUID();
      return {
        status: 200,
        body: {
          uploadId,
          url: `${storageBase}/__storage/${item.id}/${v.version}/${uploadId}`,
          contentType: 'application/pdf',
          expiresInSeconds: 300,
        },
      };
    }
    // Confirmação: verifica o que o navegador enviou (pelo conteúdo).
    const bytes = uploads.get(`${item.id}/${v.version}/${body.uploadId}`);
    if (!bytes) return fail(400, 'VALIDATION_ERROR', [{ path: 'file', issue: 'upload_missing' }]);
    if (!bytes.subarray(0, 5).equals(Buffer.from('%PDF-'))) {
      return fail(400, 'VALIDATION_ERROR', [{ path: 'file', issue: 'not_pdf' }]);
    }
    Object.assign(v, { hasFile: true, mimeType: 'application/pdf', sizeBytes: bytes.length });
    item.updatedAt = now();
    return { status: 200, body: item };
  }
  const file = FILE_PATH.exec(pathname);
  if (file && kind === 'documents') {
    const v = item.versions.find((x) => x.version === Number(file[1]));
    if (!v) return fail(404, 'NOT_FOUND');
    if (method === 'GET') {
      if (!v.hasFile) return fail(404, 'NOT_FOUND');
      return {
        status: 200,
        body: {
          url: `https://ficheiros.test/${item.slug}-v${v.version}.pdf`,
          expiresInSeconds: 300,
        },
      };
    }
    // Como a API real: o tipo verifica-se pelo conteúdo (um PDF começa por "%PDF-").
    if (!raw.includes(Buffer.from('%PDF-'))) {
      return fail(400, 'VALIDATION_ERROR', [{ path: 'file', issue: 'not_pdf' }]);
    }
    Object.assign(v, { hasFile: true, mimeType: 'application/pdf', sizeBytes: raw.length });
    item.updatedAt = now();
    return { status: 200, body: item };
  }
  if (method === 'POST' && action === '/versions' && kind === 'documents') {
    if (body.version !== item.version)
      return fail(409, 'CONFLICT', [{ path: 'version', issue: 'stale' }]);
    item.currentVersion += 1;
    item.version += 1;
    item.versions.unshift({
      version: item.currentVersion,
      changeNote: body.changeNote,
      hasFile: false,
      mimeType: null,
      sizeBytes: null,
      createdAt: now(),
    });
    return { status: 201, body: item };
  }
  return fail(404, 'NOT_FOUND');
}
