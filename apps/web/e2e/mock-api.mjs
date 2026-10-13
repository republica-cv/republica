/**
 * API simulada para os testes E2E da web: respostas fixas no formato do contrato
 * (@republica/validation). O cliente da API valida-as; dados fora do contrato fazem
 * o teste falhar. Uso: node e2e/mock-api.mjs [porta]
 */
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';

const PORT = Number(process.argv[2] ?? process.env.MOCK_API_PORT ?? 4100);
const NOTE = 'Texto de demonstração para testes E2E.';
const uuid = (n) => `00000000-0000-4000-9000-${String(n).padStart(12, '0')}`;
const day = (n) => new Date(Date.UTC(2026, 9, 10 - n)).toISOString();

const PT_MESSAGES = JSON.parse(
  readFileSync(
    new URL('../../../packages/localization/messages/pt-PT.json', import.meta.url),
    'utf8',
  ),
);
const MACHINE = ['fr', 'es', 'de', 'it', 'nl', 'ru', 'ar', 'zh'];
const I18N_PATH = new RegExp('^/api/v1/i18n/([a-z]+)/messages' + '$');

/** "Tradução" visível nos testes: prefixa cada mensagem com o idioma (mantém o ICU válido). */
const prefixTree = (tree, lang) =>
  Object.fromEntries(
    Object.entries(tree).map(([k, v]) => [
      k,
      typeof v === 'string' ? `[${lang}] ${v}` : prefixTree(v, lang),
    ]),
  );

const proposals = [
  ['public', 'tecnologia', null],
  ['in_consultation', 'juventude', { id: uuid(901), slug: 'praia', name: 'Praia' }],
  ['approved', 'turismo', { id: uuid(902), slug: 'sal', name: 'Sal' }],
  ['implementation', 'energia', null],
].map(([status, sector, municipality], i) => ({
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
}));

const posts = [1, 2, 3, 4].map((i) => ({
  id: uuid(100 + i),
  slug: `e2e-noticia-${i}`,
  locale: 'pt-PT',
  type: 'news',
  title: `[DEMO] Notícia E2E ${i}`,
  excerpt: NOTE,
  category: ['economia', 'educacao', 'ambiente', 'diaspora'][i - 1],
  coverImageAlt: null,
  publishedAt: day(i),
  isDemo: true,
}));

const routes = {
  '/health': { status: 'ok', uptimeSeconds: 1 },
  '/api/v1/stats': {
    proposals: proposals.length,
    documents: 10,
    news: posts.length,
    municipalities: 22,
  },
  '/api/v1/proposals': { data: proposals, nextCursor: null },
  '/api/v1/posts': { data: posts, nextCursor: null },
};

createServer((req, res) => {
  const { pathname, searchParams } = new URL(req.url ?? '/', 'http://localhost');
  let body = routes[pathname];

  const i18n = I18N_PATH.exec(pathname);
  if (i18n && MACHINE.includes(i18n[1])) {
    const lang = i18n[1];
    body = {
      machineTranslation: { locale: lang, provider: 'google', status: 'translated' },
      messages: prefixTree(PT_MESSAGES, lang),
    };
  }

  if (body && 'data' in body) {
    const limit = Number(searchParams.get('limit') ?? 20);
    const lang = searchParams.get('translate');
    let data = body.data.slice(0, limit);
    if (lang && MACHINE.includes(lang)) {
      data = data.map((item) => ({
        ...item,
        title: `[${lang}] ${item.title}`,
        machineTranslation: { locale: lang, provider: 'google', status: 'translated' },
      }));
    }
    body = { ...body, data };
  }

  res.setHeader('content-type', 'application/json');
  res.setHeader('x-request-id', 'e2e');
  if (!body) {
    res.statusCode = 404;
    body = { error: { code: 'NOT_FOUND', message: 'x', details: [], requestId: 'e2e' } };
  }
  res.end(JSON.stringify(body));
}).listen(PORT, () => console.log(`API simulada em http://localhost:${PORT}`));
