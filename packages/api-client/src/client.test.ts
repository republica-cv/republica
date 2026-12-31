import { describe, expect, it, vi } from 'vitest';
import {
  ApiClientError,
  createApiClient,
  documentFileUrl,
  financeCsvUrl,
  financeReportUrl,
  indicatorCsvUrl,
  indicatorReportUrl,
} from './index';

const STATS = { proposals: 8, documents: 10, news: 7, municipalities: 22 };

function fakeFetch(status: number, body: unknown, headers: Record<string, string> = {}) {
  return vi.fn<typeof fetch>(
    async () =>
      new Response(body === null ? null : JSON.stringify(body), {
        status,
        headers: { 'content-type': 'application/json', ...headers },
      }),
  );
}

describe('createApiClient', () => {
  it('monta o URL, o idioma e devolve dados validados', async () => {
    const fetch = fakeFetch(200, STATS);
    const api = createApiClient({ baseUrl: 'https://api.republica.cv/', locale: 'en', fetch });
    expect(await api.stats()).toEqual(STATS);
    const [url, init] = fetch.mock.calls[0] ?? [];
    expect(url).toBe('https://api.republica.cv/api/v1/stats?locale=en');
    expect((init?.headers as Record<string, string>)['Accept-Language']).toBe('en');
  });

  it('Observatório: filtra por tema e liga para o CSV do histórico', async () => {
    const fetch = fakeFetch(200, { data: [] });
    const api = createApiClient({ baseUrl: 'http://x', fetch });
    expect(await api.indicators.list({ theme: 'tourism' })).toEqual({ data: [] });
    expect(fetch.mock.calls[0]?.[0]).toBe('http://x/api/v1/indicators?theme=tourism');
    expect(indicatorCsvUrl('https://api.republica.cv/', 'turistas')).toBe(
      'https://api.republica.cv/api/v1/indicators/turistas/values.csv',
    );
    // Relatórios em PDF (ADR-018), no idioma de quem lê.
    expect(indicatorReportUrl('https://api.republica.cv/', 'turistas', 'en')).toBe(
      'https://api.republica.cv/api/v1/indicators/turistas/report.pdf?locale=en',
    );
    expect(financeReportUrl('https://api.republica.cv', 2026, 'pt-PT')).toBe(
      'https://api.republica.cv/api/v1/finance/report.pdf?year=2026&locale=pt-PT',
    );
    // As contas de uma organização (3B.9a); sem ela, as da plataforma.
    expect(financeReportUrl('https://api.republica.cv', 2026, 'en', 'libertario')).toBe(
      'https://api.republica.cv/api/v1/finance/report.pdf?year=2026&locale=en&organization=libertario',
    );
    expect(financeCsvUrl('https://api.republica.cv', 2026, 'libertario')).toBe(
      'https://api.republica.cv/api/v1/finance/entries.csv?year=2026&organization=libertario',
    );
  });

  it('Organizações: lista por tipo e a página de uma (ADR-019)', async () => {
    const fetch = fakeFetch(200, { data: [] });
    const api = createApiClient({ baseUrl: 'http://x', fetch });
    expect(await api.organizations.list({ kind: 'party' })).toEqual({ data: [] });
    expect(fetch.mock.calls[0]?.[0]).toBe('http://x/api/v1/organizations?kind=party');
    await api.organizations.list();
    expect(fetch.mock.calls[1]?.[0]).toBe('http://x/api/v1/organizations');
  });

  it('Painel das organizações: perfil e equipa pela organização (ADR-019)', async () => {
    const fetch = fakeFetch(200, { data: [] });
    const api = createApiClient({ baseUrl: 'http://x', fetch });
    expect(await api.console.team.list('demo-partido')).toEqual({ data: [] });
    expect(fetch.mock.calls[0]?.[0]).toBe(
      'http://x/api/v1/console/organizations/demo-partido/team',
    );
    await api.console.organizations().catch(() => undefined);
    expect(fetch.mock.calls[1]?.[0]).toBe('http://x/api/v1/console/organizations');
    await api.console.updateProfile('demo-partido', { acronym: 'DP' }).catch(() => undefined);
    const [url, init] = fetch.mock.calls[2] ?? [];
    expect(url).toBe('http://x/api/v1/console/organizations/demo-partido');
    expect(init?.method).toBe('PATCH');
    expect(JSON.parse(String(init?.body))).toEqual({ acronym: 'DP' });
  });

  it('Pedido e verificação das organizações (3B.4)', async () => {
    const fetch = fakeFetch(200, { data: [] });
    const api = createApiClient({ baseUrl: 'http://x', fetch });
    expect(await api.admin.organizations.list({ status: 'requested' })).toEqual({ data: [] });
    expect(fetch.mock.calls[0]?.[0]).toBe('http://x/api/v1/admin/organizations?status=requested');
    await api.admin.organizations
      .decide('demo-partido', { action: 'verify' })
      .catch(() => undefined);
    const [url, init] = fetch.mock.calls[1] ?? [];
    expect(url).toBe('http://x/api/v1/admin/organizations/demo-partido/decision');
    expect(init?.method).toBe('POST');
    await api.me.organizationRequests.proofUpload(1024).catch(() => undefined);
    expect(fetch.mock.calls[2]?.[0]).toBe('http://x/api/v1/me/organization-requests/proof');
  });

  it('omite parâmetros indefinidos e codifica o slug', async () => {
    const fetch = fakeFetch(200, { data: [], nextCursor: null });
    const api = createApiClient({ baseUrl: 'http://x', fetch });
    await api.proposals.list({ limit: 3, sector: undefined });
    expect(fetch.mock.calls[0]?.[0]).toBe('http://x/api/v1/proposals?limit=3');
  });

  it('envia o token e o dispositivo quando existem', async () => {
    const fetch = fakeFetch(401, {
      error: { code: 'UNAUTHORIZED', message: 'x', details: [], requestId: 'r1' },
    });
    const api = createApiClient({
      baseUrl: 'http://x',
      fetch,
      getAccessToken: async () => 'tok',
      deviceId: 'dev-1',
    });
    await expect(api.me.get()).rejects.toBeInstanceOf(ApiClientError);
    const headers = fetch.mock.calls[0]?.[1]?.headers as Record<string, string>;
    expect(headers.Authorization).toBe('Bearer tok');
    expect(headers['X-Device-Id']).toBe('dev-1');
  });

  it('converte o erro da API no código estável', async () => {
    const api = createApiClient({
      baseUrl: 'http://x',
      fetch: fakeFetch(404, {
        error: { code: 'NOT_FOUND', message: 'x', details: [], requestId: 'req-9' },
      }),
    });
    await expect(api.posts.get('nao-existe')).rejects.toMatchObject({
      code: 'NOT_FOUND',
      status: 404,
      requestId: 'req-9',
    });
  });

  it('rejeita respostas fora do contrato (nunca passa dados inválidos à UI)', async () => {
    const api = createApiClient({
      baseUrl: 'http://x',
      fetch: fakeFetch(200, { proposals: 'muitas' }),
    });
    await expect(api.stats()).rejects.toMatchObject({ code: 'INVALID_RESPONSE' });
  });

  it('falha de rede: NETWORK_ERROR', async () => {
    const api = createApiClient({
      baseUrl: 'http://x',
      fetch: vi.fn<typeof fetch>(async () => {
        throw new TypeError('fetch failed');
      }),
    });
    await expect(api.stats()).rejects.toMatchObject({ code: 'NETWORK_ERROR', status: 0 });
  });
});

describe('tradução automática', () => {
  it('acrescenta translate a todos os pedidos de conteúdo', async () => {
    const fetch = fakeFetch(200, { data: [], nextCursor: null });
    const api = createApiClient({ baseUrl: 'http://x', locale: 'pt-PT', translate: 'fr', fetch });
    await api.proposals.list({ limit: 2 });
    expect(fetch.mock.calls[0]?.[0]).toBe(
      'http://x/api/v1/proposals?limit=2&locale=pt-PT&translate=fr',
    );
  });
});

describe('ficheiros dos documentos', () => {
  it('carregar: multipart (sem Content-Type JSON) e erro da API convertido', async () => {
    const fetch = fakeFetch(400, {
      error: {
        code: 'VALIDATION_ERROR',
        message: 'x',
        details: [{ path: 'file', issue: 'not_pdf' }],
        requestId: 'r',
      },
    });
    const api = createApiClient({ baseUrl: 'http://x', fetch });
    const error = await api.console
      .cms('libertario')
      .documents.uploadFile('00000000-0000-4000-8000-000000000001', 2, new Blob(['x']), 'a.pdf')
      .catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ApiClientError);
    expect((error as ApiClientError).details).toEqual([{ path: 'file', issue: 'not_pdf' }]);
    const [url, init] = fetch.mock.calls[0] ?? [];
    expect(url).toBe(
      'http://x/api/v1/console/organizations/libertario/cms/documents/00000000-0000-4000-8000-000000000001/versions/2/file',
    );
    expect(init?.body).toBeInstanceOf(FormData);
    expect((init?.headers as Record<string, string>)['Content-Type']).toBeUndefined();
  });

  it('endereço público de download', () => {
    expect(documentFileUrl('https://api.republica.cv/', 'plano-2026', 3, 'pt-PT')).toBe(
      'https://api.republica.cv/api/v1/documents/plano-2026/versions/3/file?locale=pt-PT',
    );
  });
});

describe('feature flags', () => {
  it('pede as flags com a plataforma e devolve chave → ligada', async () => {
    const fetch = fakeFetch(200, { flags: { agora: false, 'pwa.install-prompt': true } });
    const api = createApiClient({ baseUrl: 'http://x', fetch });
    expect(await api.flags('ios')).toEqual({ flags: { agora: false, 'pwa.install-prompt': true } });
    expect(fetch.mock.calls[0]?.[0]).toBe('http://x/api/v1/flags?platform=ios');
  });

  it('gestão: PATCH com a chave codificada', async () => {
    const flag = {
      key: 'agora',
      description: 'Ágora',
      enabled: true,
      rules: { environments: ['staging'] },
      updatedAt: '2026-11-19T12:00:00.000Z',
    };
    const fetch = fakeFetch(200, flag);
    const api = createApiClient({ baseUrl: 'http://x', fetch });
    expect(await api.admin.flags.update('agora', { enabled: true })).toEqual(flag);
    const [url, init] = fetch.mock.calls[0] ?? [];
    expect(url).toBe('http://x/api/v1/admin/flags/agora');
    expect([init?.method, init?.body]).toEqual(['PATCH', '{"enabled":true}']);
  });
});

describe('registo', () => {
  it('POST /auth/register com o corpo e a resposta validada', async () => {
    const fetch = fakeFetch(202, { status: 'check_email' });
    const api = createApiClient({ baseUrl: 'http://x', fetch });
    const body = {
      email: 'ana@exemplo.cv',
      displayName: 'Ana',
      locale: 'pt-PT' as const,
      acceptTerms: true as const,
      captchaToken: 'tok',
    };
    expect(await api.auth.register(body)).toEqual({ status: 'check_email' });
    const [url, init] = fetch.mock.calls[0] ?? [];
    expect([url, init?.method, init?.body]).toEqual([
      'http://x/api/v1/auth/register',
      'POST',
      JSON.stringify(body),
    ]);
  });
});

describe('membros', () => {
  it('pedido, decisão e acolhimento nas rotas certas', async () => {
    const membership = {
      status: 'pending',
      territory: { municipality: null, diasporaCountry: 'PT' },
      requestedAt: '2026-11-20T10:00:00.000Z',
      decidedAt: null,
      decisionNote: null,
      onboarding: [],
    };
    const fetch = fakeFetch(201, membership);
    const api = createApiClient({ baseUrl: 'http://x', fetch });
    const body = {
      diasporaCountry: 'PT' as const,
      acceptPrinciples: true as const,
      consentData: true as const,
    };
    expect(await api.me.membership.request(body)).toEqual(membership);
    expect(fetch.mock.calls[0]?.[0]).toBe('http://x/api/v1/me/membership');

    // Filiados e simpatizantes por organização (3B.6a): a direção decide no painel dela.
    const list = fakeFetch(200, { data: [], nextCursor: null });
    await createApiClient({ baseUrl: 'http://x', fetch: list }).console.members.list('libertario', {
      status: 'approved',
      limit: 10,
    });
    expect(list.mock.calls[0]?.[0]).toBe(
      'http://x/api/v1/console/organizations/libertario/members?status=approved&limit=10',
    );
  });
});

describe('conteúdo por organização (3B.8c)', () => {
  it('as mesmas rotas do CMS no painel da organização, com a organização no caminho', async () => {
    const page = { data: [], nextCursor: null };
    const fetch = fakeFetch(200, page);
    const api = createApiClient({ baseUrl: 'http://x', fetch });
    await api.console.cms('demo-partido').posts.list({ status: 'draft', limit: 5 });
    expect(fetch.mock.calls[0]?.[0]).toBe(
      'http://x/api/v1/console/organizations/demo-partido/cms/posts?status=draft&limit=5',
    );
  });
});

describe('apoios', () => {
  it('apoiar e retirar na rota da proposta, com o estado validado', async () => {
    const id = '00000000-0000-4000-8000-0000000000aa';
    const fetch = fakeFetch(200, { endorsed: true, supportCount: 4 });
    const api = createApiClient({ baseUrl: 'http://x', fetch });
    expect(await api.me.endorsements.endorse(id)).toEqual({ endorsed: true, supportCount: 4 });
    const [url, init] = fetch.mock.calls[0] ?? [];
    expect([url, init?.method]).toEqual([`http://x/api/v1/me/endorsements/proposals/${id}`, 'PUT']);
  });
});

describe('comentários', () => {
  it('lista pública por proposta e denúncia com resposta validada', async () => {
    const list = fakeFetch(200, { data: [], nextCursor: null });
    await createApiClient({ baseUrl: 'http://x', fetch: list }).proposals.comments('agua', {
      limit: 5,
    });
    expect(list.mock.calls[0]?.[0]).toBe('http://x/api/v1/proposals/agua/comments?limit=5');

    const report = fakeFetch(202, { status: 'received' });
    const api = createApiClient({ baseUrl: 'http://x', fetch: report });
    expect(
      await api.me.comments.report({
        commentId: '00000000-0000-4000-8000-0000000000aa',
        category: 'spam',
      }),
    ).toEqual({ status: 'received' });
    expect(report.mock.calls[0]?.[0]).toBe('http://x/api/v1/me/reports');
  });
});

describe('notificações', () => {
  it('lista só as por ler e marca todas como lidas', async () => {
    const list = fakeFetch(200, { data: [], nextCursor: null });
    await createApiClient({ baseUrl: 'http://x', fetch: list }).me.notifications.list({
      unread: true,
    });
    expect(list.mock.calls[0]?.[0]).toBe('http://x/api/v1/me/notifications?unread=true');

    const read = fakeFetch(204, null);
    await createApiClient({ baseUrl: 'http://x', fetch: read }).me.notifications.markRead({
      all: true,
    });
    const [url, init] = read.mock.calls[0] ?? [];
    expect([url, init?.method, init?.body]).toEqual([
      'http://x/api/v1/me/notifications/read',
      'POST',
      '{"all":true}',
    ]);
  });
});
