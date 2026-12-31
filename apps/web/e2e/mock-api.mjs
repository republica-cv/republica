/**
 * API simulada para os testes E2E da web: respostas fixas no formato do contrato
 * (@republica/validation). O cliente da API valida-as; dados fora do contrato fazem
 * o teste falhar. Uso: node e2e/mock-api.mjs [porta]
 */
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import {
  handleAuth,
  handleMe,
  handlePasswordReset,
  handleRegister,
  lastEmail,
  permissionsOf,
  sessionOf,
} from './mock-auth.mjs';
import { createdItems, handleCmsItem, receiveUpload, setStorageBase } from './mock-cms.mjs';
import { handleFlags } from './mock-flags.mjs';
import { handleComments } from './mock-comments.mjs';
import { handleEndorsements } from './mock-endorsements.mjs';
import { handleMembership } from './mock-membership.mjs';
import { handleNotifications } from './mock-notifications.mjs';
import { handlePolls } from './mock-polls.mjs';
import { handleConsultations } from './mock-consultations.mjs';
import { handleAgora } from './mock-agora.mjs';
import { handleEvents } from './mock-events.mjs';
import { handleVolunteering } from './mock-volunteering.mjs';
import { handleIndicators } from './mock-indicators.mjs';
import { handleFinance } from './mock-finance.mjs';
import { handleTerritory } from './mock-territory.mjs';
import {
  handleAdminOrganizations,
  handleConsole,
  handleOrganizationRequests,
  handlePublicOrganizations,
} from './mock-console.mjs';

const PORT = Number(process.argv[2] ?? process.env.MOCK_API_PORT ?? 4100);
setStorageBase(`http://localhost:${PORT}`);
const NOTE = 'Texto de demonstração para testes E2E.';
const uuid = (n) => `00000000-0000-4000-9000-${String(n).padStart(12, '0')}`;
const day = (n) => new Date(Date.UTC(2026, 9, 10 - n)).toISOString();
const author = { displayName: '[DEMO] Equipa editorial' };
/** A organização n.º 1, dona do conteúdo de antes da Fase 3B (3B.8c). */
const LIBERTARIO = { slug: 'libertario', name: 'Movimento Libertário' };

const PT_MESSAGES = JSON.parse(
  readFileSync(
    new URL('../../../packages/localization/messages/pt-PT.json', import.meta.url),
    'utf8',
  ),
);
const MACHINE = ['fr', 'es', 'de', 'it', 'nl', 'ru', 'ar', 'zh'];
const I18N_PATH = new RegExp('^/api/v1/i18n/([a-z]+)/messages' + '$');
const DETAIL_PATH = new RegExp('^/api/v1/(proposals|posts|documents)/([a-z0-9-]+)' + '$');

/** "Tradução" visível nos testes: prefixa cada mensagem com o idioma (mantém o ICU válido). */
const prefixTree = (tree, lang) =>
  Object.fromEntries(
    Object.entries(tree).map(([k, v]) => [
      k,
      typeof v === 'string' ? `[${lang}] ${v}` : prefixTree(v, lang),
    ]),
  );

const territory = {
  regions: [
    {
      slug: 'santiago',
      name: 'Santiago',
      municipalities: [
        { slug: 'praia', name: 'Praia' },
        { slug: 'tarrafal', name: 'Tarrafal' },
      ],
    },
    { slug: 'sal', name: 'Sal', municipalities: [{ slug: 'sal', name: 'Sal' }] },
  ],
};

// 14 propostas: mais do que uma página (12), para testar a paginação.
const PROPOSAL_ROWS = [
  ['public', 'tecnologia', null],
  ['in_consultation', 'juventude', { id: uuid(901), slug: 'praia', name: 'Praia' }],
  ['approved', 'turismo', { id: uuid(902), slug: 'sal', name: 'Sal' }],
  ['implementation', 'energia', null],
];
const proposals = Array.from({ length: 14 }, (_, i) => {
  const [status, sector, municipality] = PROPOSAL_ROWS[i % PROPOSAL_ROWS.length];
  return {
    id: uuid(i + 1),
    slug: `e2e-proposta-${i + 1}`,
    locale: 'pt-PT',
    title: `[DEMO] Proposta E2E ${i + 1}`,
    summary: NOTE,
    sector,
    priority: 'medium',
    status,
    municipality,
    estimatedCost: String((i + 1) * 1_000_000) + '.00',
    currency: 'CVE',
    timelineMonths: 12 + i,
    publishedAt: day(i),
    isDemo: true,
    supportCount: (i * 7) % 40,
    organization: LIBERTARIO,
  };
});
const proposalDetail = (p) => ({
  ...p,
  problem: `Problema: ${NOTE}`,
  diagnosis: `Diagnóstico: ${NOTE}`,
  objective: `Objetivo: ${NOTE}`,
  solution: `Solução: ${NOTE}`,
  beneficiaries: `Beneficiários: ${NOTE}`,
  fundingSource: null,
  indicators: [{ name: '[DEMO] Indicador de exemplo', target: 1000, unit: 'pessoas' }],
  sources: [
    { title: '[DEMO] Fonte de exemplo', url: 'https://example.org/fonte' },
    { title: '[DEMO] Ligação perigosa', url: 'javascript:alert(1)' },
  ],
  version: 2,
  updatedAt: day(0),
  author,
});

const posts = [1, 2, 3, 4, 5].map((i) => ({
  id: uuid(100 + i),
  slug: i === 5 ? 'e2e-artigo-1' : `e2e-noticia-${i}`,
  locale: 'pt-PT',
  type: i === 5 ? 'article' : 'news',
  title: i === 5 ? '[DEMO] Artigo E2E 1' : `[DEMO] Notícia E2E ${i}`,
  excerpt: NOTE,
  category: ['economia', 'educacao', 'ambiente', 'diaspora', 'tecnologia'][i - 1],
  coverImageAlt: null,
  publishedAt: day(i),
  isDemo: true,
  organization: LIBERTARIO,
}));
/** Uma notícia de outra organização (3B.8c): na página dela, não na do Movimento Libertário. */
const partyPost = {
  ...posts[0],
  id: uuid(150),
  slug: 'e2e-noticia-partido',
  title: '[DEMO] Notícia do partido E2E',
  organization: { slug: 'demo-partido-e2e', name: '[DEMO] Partido E2E' },
};
const postDetail = (p) => ({
  ...p,
  body: [
    NOTE,
    '## Subtítulo de exemplo',
    'Texto com **destaque** e uma [ligação externa](https://example.org).',
    '<script>window.__xss = true</script><b id="html-cru">HTML cru</b>',
  ].join('\n\n'),
  updatedAt: day(0),
  author,
});

const CATEGORIES = ['manifesto', 'statutes', 'program', 'report'];
const documents = CATEGORIES.map((category, i) => ({
  id: uuid(200 + i),
  slug: `e2e-documento-${i + 1}`,
  locale: 'pt-PT',
  title: `[DEMO] Documento E2E ${i + 1}`,
  description: NOTE,
  category,
  tags: ['demo', category],
  currentVersion: 2,
  publishedAt: day(i),
  isDemo: true,
  organization: LIBERTARIO,
}));
const documentDetail = (d) => ({
  ...d,
  updatedAt: day(0),
  author,
  // O documento 1 tem o PDF da versão 2 (download no site).
  versions: [1, 2].map((version) => ({
    version,
    changeNote: `[DEMO] Alterações da versão ${version}`,
    hasFile: d.slug === 'e2e-documento-1' && version === 2,
    mimeType: d.slug === 'e2e-documento-1' && version === 2 ? 'application/pdf' : null,
    sizeBytes: d.slug === 'e2e-documento-1' && version === 2 ? 1_258_291 : null,
    createdAt: day(10 - version),
  })),
});

const lists = {
  '/api/v1/proposals': {
    items: proposals,
    filters: {
      status: 'status',
      sector: 'sector',
      municipality: 'municipality.slug',
      organization: 'organization.slug',
    },
  },
  '/api/v1/posts': {
    items: [...posts, partyPost],
    filters: { type: 'type', category: 'category', organization: 'organization.slug' },
  },
  '/api/v1/documents': {
    items: documents,
    filters: { category: 'category', organization: 'organization.slug' },
  },
};
const details = {
  proposals: [proposals, proposalDetail],
  posts: [[...posts, partyPost], postDetail],
  documents: [documents, documentDetail],
};

const routes = {
  '/health': { status: 'ok', uptimeSeconds: 1 },
  '/api/v1/territory': territory,
  '/api/v1/stats': {
    proposals: proposals.length,
    documents: documents.length,
    news: posts.filter((p) => p.type === 'news').length,
    municipalities: 22,
  },
};

const get = (item, path) => path.split('.').reduce((v, k) => v?.[k], item);

/** Tradução simulada: prefixa o título (e só o título) e marca o item. */
function translate(item, lang) {
  if (!lang || !MACHINE.includes(lang)) return item;
  return {
    ...item,
    title: `[${lang}] ${item.title}`,
    machineTranslation: { locale: lang, provider: 'google', status: 'translated' },
  };
}

/**
 * CMS (/api/v1/cms/*): listas aqui; o resto em e2e/mock-cms.mjs. Exige sessão com permissões editoriais
 * (MFA verificado), como a API real: 401 sem sessão, 403 sem permissão.
 */
const CMS_STATUS = ['draft', 'in_review', 'published', 'archived'];
const CMS_PATH = new RegExp('^/api/v1/cms/(proposals|posts|documents)' + '$');
const cmsLists = {
  proposals: () =>
    proposals.map((p, i) => ({
      ...p,
      status: i === 0 ? 'draft' : p.status,
      version: 1,
      updatedAt: day(i),
    })),
  posts: () =>
    posts.map((p, i) => ({ ...p, status: CMS_STATUS[i % 4], version: 1, updatedAt: day(i) })),
  documents: () =>
    documents.map((d, i) => ({ ...d, status: CMS_STATUS[i % 4], version: 1, updatedAt: day(i) })),
};
const CMS_PERMISSION = {
  proposals: 'proposal:create',
  posts: 'post:create',
  documents: 'document:create',
};

function handleCms(method, pathname, searchParams, headers, body, raw) {
  const kind = new RegExp('^/api/v1/cms/(proposals|posts|documents)').exec(pathname)?.[1];
  if (!kind) return undefined;
  const error = (status, code) => ({
    status,
    body: { error: { code, message: 'x', details: [], requestId: 'e2e' } },
  });
  const current = sessionOf(headers);
  if (!current) return error(401, 'UNAUTHORIZED');
  if (!permissionsOf(current.user, current.session).includes(CMS_PERMISSION[kind])) {
    return error(403, current.session.aal === 'aal2' ? 'FORBIDDEN' : 'MFA_REQUIRED');
  }
  // Criar, ver, editar, mudar estado: CMS em memória (e2e/mock-cms.mjs).
  if (!(method === 'GET' && CMS_PATH.test(pathname)))
    return handleCmsItem(method, pathname, body, raw);
  const status = searchParams.get('status');
  const items = [...createdItems(kind), ...cmsLists[kind]()].filter(
    (i) => !status || i.status === status,
  );
  const limit = Number(searchParams.get('limit') ?? 20);
  return { status: 200, body: { data: items.slice(0, limit), nextCursor: null } };
}

function handle(pathname, searchParams) {
  if (routes[pathname]) return routes[pathname];
  const lang = searchParams.get('translate');

  const i18n = I18N_PATH.exec(pathname);
  if (i18n && MACHINE.includes(i18n[1])) {
    return {
      machineTranslation: { locale: i18n[1], provider: 'google', status: 'translated' },
      messages: prefixTree(PT_MESSAGES, i18n[1]),
    };
  }

  const list = lists[pathname];
  if (list) {
    // Conteúdo só existe em português: outros idiomas de conteúdo dão lista vazia.
    const locale = searchParams.get('locale') ?? 'pt-PT';
    let items = locale === 'pt-PT' ? list.items : [];
    for (const [param, field] of Object.entries(list.filters)) {
      const value = searchParams.get(param);
      if (value) items = items.filter((item) => get(item, field) === value);
    }
    const limit = Number(searchParams.get('limit') ?? 20);
    const start = Number(searchParams.get('cursor') ?? 0);
    const page = items.slice(start, start + limit);
    const next = start + limit < items.length ? String(start + limit) : null;
    return { data: page.map((item) => translate(item, lang)), nextCursor: next };
  }

  const detail = DETAIL_PATH.exec(pathname);
  if (detail) {
    const [items, toDetail] = details[detail[1]];
    const item = items.find((i) => i.slug === detail[2]);
    if (item && (searchParams.get('locale') ?? 'pt-PT') === 'pt-PT') {
      return translate(toDetail(item), lang);
    }
  }
  return undefined;
}

/**
 * Itens guardados (como a API real: só conteúdo conhecido e público; guardar e retirar
 * idempotentes), por utilizador. Só propostas, que é o que os E2E guardam.
 */
const savedByUser = new Map();
const SAVED_PATH = new RegExp(
  '^/api/v1/me/saved(?:/(proposal|post|document)/([0-9a-f-]{36}))?' + '$',
);
function handleSaved(method, pathname, headers) {
  const m = SAVED_PATH.exec(pathname);
  if (!m) return undefined;
  const current = sessionOf(headers);
  if (!current)
    return {
      status: 401,
      body: { error: { code: 'UNAUTHORIZED', message: 'x', details: [], requestId: 'e2e' } },
    };
  const mine = savedByUser.get(current.user.email) ?? new Map();
  savedByUser.set(current.user.email, mine);
  const [, targetType, targetId] = m;
  if (method === 'GET' && !targetType)
    return { status: 200, body: { data: [...mine.values()].reverse() } };
  if (!targetType) return undefined;
  if (method === 'PUT') {
    const p = proposals.find((x) => x.id === targetId);
    if (targetType !== 'proposal' || !p) {
      return {
        status: 404,
        body: { error: { code: 'NOT_FOUND', message: 'x', details: [], requestId: 'e2e' } },
      };
    }
    const item = {
      targetType,
      targetId,
      title: p.title,
      slug: p.slug,
      savedAt: new Date().toISOString(),
    };
    mine.set(targetId, item);
    return { status: 200, body: item };
  }
  if (method === 'DELETE') {
    mine.delete(targetId);
    return { status: 204, body: null };
  }
  return undefined;
}

/** Corpo do pedido: JSON (quando o é) e os bytes em bruto (ficheiros multipart). */
async function readBody(req) {
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  const raw = Buffer.concat(chunks);
  try {
    return { json: JSON.parse(raw.toString() || '{}'), raw };
  } catch {
    return { json: {}, raw };
  }
}

createServer(async (req, res) => {
  const { pathname, searchParams } = new URL(req.url ?? '/', 'http://localhost');
  const method = req.method ?? 'GET';
  res.setHeader('content-type', 'application/json');
  res.setHeader('x-request-id', 'e2e');

  // Autenticação (Supabase Auth simulado), conta (/api/v1/me*) e CMS (/api/v1/cms/*).
  const { json: payload, raw } = await readBody(req);

  // Storage simulado do envio direto: o navegador do painel faz PUT de outra origem
  // (CORS aberto, como o Supabase Storage nas ligações assinadas).
  if (pathname.startsWith('/__storage/')) {
    res.setHeader('access-control-allow-origin', '*');
    res.setHeader('access-control-allow-methods', 'PUT, OPTIONS');
    res.setHeader('access-control-allow-headers', 'content-type');
    if (method === 'PUT') receiveUpload(pathname.slice('/__storage/'.length), raw);
    res.statusCode = method === 'PUT' || method === 'OPTIONS' ? 200 : 405;
    res.end();
    return;
  }
  // Registo: o navegador chama a API diretamente (CORS aberto aqui, como a API real faz
  // para as origens da web).
  if (pathname === '/api/v1/auth/register') {
    res.setHeader('access-control-allow-origin', '*');
    res.setHeader('access-control-allow-methods', 'POST, OPTIONS');
    res.setHeader('access-control-allow-headers', 'content-type, accept-language');
    if (method === 'OPTIONS') {
      res.statusCode = 204;
      res.end();
      return;
    }
  }
  if (method === 'GET' && pathname === '/__e2e/outbox') {
    res.end(JSON.stringify(lastEmail(searchParams.get('to') ?? '')));
    return;
  }
  const auth =
    handleRegister(method, pathname, payload) ??
    handlePasswordReset(method, pathname, payload) ??
    handleAuth(method, pathname, searchParams, req.headers, payload) ??
    handleNotifications(method, pathname, searchParams, req.headers, payload) ??
    // Antes dos comentários: os comentários e as denúncias de debates e grupos são da Ágora.
    handleAgora(method, pathname, searchParams, req.headers, payload) ??
    handleEvents(method, pathname, searchParams, req.headers, payload) ??
    handleVolunteering(method, pathname, searchParams, req.headers, payload) ??
    handleIndicators(method, pathname, searchParams, req.headers, payload) ??
    handleFinance(method, pathname, searchParams, req.headers, payload) ??
    handleTerritory(method, pathname, searchParams, req.headers, payload) ??
    handleConsole(method, pathname, searchParams, req.headers, payload) ??
    handlePublicOrganizations(method, pathname, searchParams) ??
    handleOrganizationRequests(method, pathname, req.headers, payload) ??
    handleAdminOrganizations(method, pathname, searchParams, req.headers, payload) ??
    handleComments(method, pathname, searchParams, req.headers, payload, proposals) ??
    handleEndorsements(method, pathname, req.headers, proposals) ??
    handleMembership(method, pathname, searchParams, req.headers, payload) ??
    handlePolls(method, pathname, searchParams, req.headers, payload) ??
    handleConsultations(method, pathname, searchParams, req.headers, payload) ??
    handleSaved(method, pathname, req.headers) ??
    handleFlags(method, pathname, req.headers, payload) ??
    handleMe(method, pathname, req.headers) ??
    handleCms(method, pathname, searchParams, req.headers, payload, raw);
  if (auth) {
    res.statusCode = auth.status;
    // Respostas que não são JSON (ex.: o calendário .ics da agenda, o CSV dos indicadores).
    if (auth.contentType) {
      res.setHeader('content-type', auth.contentType);
      res.end(auth.body);
      return;
    }
    res.end(auth.body === null ? undefined : JSON.stringify(auth.body));
    return;
  }

  let body = method === 'GET' ? handle(pathname, searchParams) : undefined;
  if (!body) {
    res.statusCode = 404;
    body = { error: { code: 'NOT_FOUND', message: 'x', details: [], requestId: 'e2e' } };
  }
  res.end(JSON.stringify(body));
}).listen(PORT, () => process.stdout.write(`API simulada em http://localhost:${PORT}\n`));
