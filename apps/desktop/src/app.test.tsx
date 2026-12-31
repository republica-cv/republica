import type * as TauriCore from '@tauri-apps/api/core';
import type { AuthResult, MfaStatus } from '@republica/auth/gateway';
import type { NativeAuthGateway } from '@republica/auth/native';
import type { ProposalSummary } from '@republica/validation';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createMemoryHistory, RouterProvider } from '@tanstack/react-router';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { detectLocale, I18nProvider } from './i18n';
import { SessionProvider } from './lib/session';
import { createAppRouter } from './router';

/** Tauri simulado: desligado por defeito (como no navegador); os testes de ligações ligam-no. */
const tauri = vi.hoisted(() => ({
  on: false,
  current: null as string[] | null,
  onOpen: null as ((urls: string[]) => void) | null,
  opened: [] as string[],
}));
vi.mock('@tauri-apps/api/core', async (original) => ({
  ...(await original<typeof TauriCore>()),
  isTauri: () => tauri.on,
}));
vi.mock('@tauri-apps/plugin-deep-link', () => ({
  getCurrent: async () => tauri.current,
  onOpenUrl: async (handler: (urls: string[]) => void) => {
    tauri.onOpen = handler;
    return () => {
      tauri.onOpen = null;
    };
  },
}));
vi.mock('@tauri-apps/plugin-opener', () => ({
  openUrl: async (url: string) => {
    tauri.opened.push(url);
  },
}));

const proposal: ProposalSummary = {
  id: '00000000-0000-4000-8000-000000000001',
  slug: 'agua-para-todos',
  locale: 'pt-PT',
  title: '[DEMO] Água para todos',
  summary: 'Resumo da proposta.',
  sector: 'water',
  priority: 'high',
  status: 'public',
  municipality: null,
  estimatedCost: '1500000.00',
  currency: 'CVE',
  timelineMonths: 6,
  publishedAt: '2026-10-01T10:00:00Z',
  isDemo: true,
  supportCount: 3,
  organization: { slug: 'libertario', name: 'Movimento Libertário' },
};

/** API simulada: lista de propostas e números da plataforma. */
function mockApi() {
  return vi.fn(async (input: RequestInfo | URL) => {
    const url = new URL(String(input));
    const json = (body: unknown) =>
      new Response(JSON.stringify(body), { headers: { 'content-type': 'application/json' } });
    if (url.pathname === '/api/v1/proposals') return json({ data: [proposal], nextCursor: null });
    if (url.pathname === '/api/v1/flags') return json({ flags: { comments: true } });
    if (url.pathname === `/api/v1/proposals/${proposal.slug}/comments`) {
      return json({
        data: [
          {
            id: '00000000-0000-4000-8000-0000000000c1',
            parentId: null,
            status: 'visible',
            body: '[DEMO] Um comentário',
            author: { displayName: '[DEMO] Ana' },
            createdAt: '2026-11-20T10:00:00.000Z',
            mine: false,
            replies: [],
          },
        ],
        nextCursor: null,
      });
    }
    if (url.pathname === `/api/v1/proposals/${proposal.slug}`) {
      return json({
        ...proposal,
        problem: 'Problema.',
        diagnosis: '',
        objective: '',
        solution: 'Solução.',
        beneficiaries: '',
        fundingSource: null,
        indicators: [],
        sources: [],
        version: 1,
        updatedAt: '2026-10-01T10:00:00Z',
        author: { displayName: null },
      });
    }
    if (url.pathname === '/api/v1/stats') {
      return json({ proposals: 1, documents: 2, news: 3, municipalities: 22 });
    }
    return new Response('{}', { status: 404 });
  });
}

const ok = <T,>(data: T): AuthResult<T> => ({ ok: true, data });

/** Fornecedor simulado: um utilizador com MFA, password "certa" e código "123456". */
function fakeGateway() {
  let token: string | null = null;
  let level: 'aal1' | 'aal2' = 'aal1';
  const mfa = (): MfaStatus => ({
    current: level,
    next: 'aal2',
    factors: [{ id: 'f0', createdAt: '2026-01-01' }],
  });
  const gateway: NativeAuthGateway = {
    signInWithPassword: vi.fn(async (_email: string, password: string) => {
      if (password !== 'certa') return { ok: false, error: 'INVALID_CREDENTIALS' } as const;
      token = 'token';
      return ok(undefined);
    }),
    signOut: vi.fn(async () => {
      token = null;
      level = 'aal1';
    }),
    getAccessToken: vi.fn(async () => token),
    mfaStatus: vi.fn(async () => ok(mfa())),
    enrollTotp: vi.fn(async () => ({ ok: false, error: 'UNAVAILABLE' }) as const),
    verifyTotp: vi.fn(async (_factorId: string, code: string) => {
      if (code !== '123456') return { ok: false, error: 'INVALID_CODE' } as const;
      level = 'aal2';
      return ok(undefined);
    }),
    requestPasswordReset: vi.fn(async () => ok(undefined)),
    exchangeCode: vi.fn(async () => ok(undefined)),
    confirmEmail: vi.fn(async () => ok(undefined)),
    updatePassword: vi.fn(async () => ok(undefined)),
    onSignedOut: () => () => undefined,
    setForeground: () => undefined,
  };
  return gateway;
}

async function renderApp(path = '/', gateway = fakeGateway()) {
  const router = createAppRouter(createMemoryHistory({ initialEntries: [path] }));
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <I18nProvider locale="pt-PT">
        <SessionProvider gateway={gateway} fetchMe={async () => ({ mfa: { required: false } })}>
          <RouterProvider router={router} />
        </SessionProvider>
      </I18nProvider>
    </QueryClientProvider>,
  );
  await act(() => router.load());
  return router;
}

beforeEach(() => {
  vi.stubGlobal('fetch', mockApi());
});
afterEach(() => vi.unstubAllGlobals());

describe('idioma', () => {
  it('como na web: inglês abre em inglês; qualquer outra língua, em português', () => {
    expect(detectLocale(['en-US'])).toBe('en');
    expect(detectLocale(['fr-FR'])).toBe('pt-PT');
    expect(detectLocale([])).toBe('pt-PT');
  });
});

describe('janela da app', () => {
  it('sidebar com a página atual marcada e números reais da API', async () => {
    await renderApp('/');
    const nav = screen.getByRole('navigation', { name: 'Navegação principal' });
    expect(within(nav).getByRole('link', { name: 'Início' }).getAttribute('aria-current')).toBe(
      'page',
    );
    expect(await screen.findByText('[DEMO] Água para todos')).toBeTruthy();
    expect(await screen.findByText('concelhos de Cabo Verde')).toBeTruthy();
    expect(screen.getByText(/Ambiente de demonstração/)).toBeTruthy();
  });

  it('Ctrl+K abre a paleta; escolher uma proposta abre o detalhe', async () => {
    const router = await renderApp('/');
    fireEvent.keyDown(window, { key: 'k', ctrlKey: true });
    const dialog = await screen.findByRole('dialog');
    await userEvent.type(within(dialog).getByRole('combobox'), 'água');
    await userEvent.click(await within(dialog).findByRole('option', { name: /Água para todos/ }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/propostas/agua-para-todos'));
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('propostas em duas colunas: sem escolha, pede para escolher', async () => {
    await renderApp('/propostas');
    expect(
      await screen.findByText('Escolha uma proposta da lista para ver o detalhe.'),
    ).toBeTruthy();
    expect(await screen.findByRole('link', { name: /Água para todos/ })).toBeTruthy();
  });

  it('endereço inválido de proposta: nunca chega a pedir à API', async () => {
    const fetch = mockApi();
    vi.stubGlobal('fetch', fetch);
    await renderApp('/propostas/NAO_VALIDO!');
    expect(
      await screen.findByText('Esta proposta não existe ou deixou de estar pública.'),
    ).toBeTruthy();
    expect(fetch.mock.calls.some(([url]) => String(url).includes('NAO_VALIDO'))).toBe(false);
  });
});

describe('apoios', () => {
  it('sem sessão: a contagem pública e "Apoiar" leva a entrar', async () => {
    const router = await renderApp(`/propostas/${proposal.slug}`);
    expect(await screen.findByRole('heading', { level: 1, name: proposal.title })).toBeTruthy();
    expect(screen.getAllByText('3 apoios').length).toBeGreaterThan(0);
    await userEvent.click(screen.getByRole('link', { name: /Apoiar/ }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/entrar'));
  });
});

describe('comentários', () => {
  it('sem sessão: lê os comentários e o convite leva a entrar', async () => {
    const router = await renderApp(`/propostas/${proposal.slug}`);
    expect(await screen.findByText('[DEMO] Um comentário')).toBeTruthy();
    expect(screen.queryByRole('textbox', { name: 'Escrever um comentário' })).toBeNull();
    await userEvent.click(screen.getByRole('link', { name: 'Entre na sua conta' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/entrar'));
  });
});

describe('login', () => {
  it('sem sessão, a sidebar oferece "Entrar"; o perfil leva ao login', async () => {
    const router = await renderApp('/perfil');
    await waitFor(() => expect(router.state.location.pathname).toBe('/entrar'));
    const nav = await screen.findByRole('link', { name: 'Entrar' });
    expect(nav.getAttribute('aria-current')).toBe('page');
  });

  it('valida o email antes de qualquer pedido; credenciais erradas com mensagem nossa', async () => {
    const gateway = fakeGateway();
    await renderApp('/entrar', gateway);
    await userEvent.type(await screen.findByLabelText('Email'), 'nao-e-email');
    await userEvent.type(screen.getByLabelText('Password'), 'x');
    await userEvent.click(screen.getByRole('button', { name: 'Entrar' }));
    expect(await screen.findByText('Indique um email válido.')).toBeTruthy();
    expect(gateway.signInWithPassword).not.toHaveBeenCalled();

    await userEvent.clear(screen.getByLabelText('Email'));
    await userEvent.type(screen.getByLabelText('Email'), 'demo@republica.cv');
    await userEvent.click(screen.getByRole('button', { name: 'Entrar' }));
    expect(await screen.findByText('Email ou password incorretos.')).toBeTruthy();
  });

  it('password certa → código; código errado recusado; código certo abre o Perfil', async () => {
    const gateway = fakeGateway();
    const router = await renderApp('/entrar', gateway);
    await userEvent.type(await screen.findByLabelText('Email'), ' Demo@Republica.cv ');
    await userEvent.type(screen.getByLabelText('Password'), 'certa');
    await userEvent.click(screen.getByRole('button', { name: 'Entrar' }));
    expect(gateway.signInWithPassword).toHaveBeenCalledWith('demo@republica.cv', 'certa');

    const code = await screen.findByLabelText('Código de 6 dígitos');
    await userEvent.type(code, '654321');
    await userEvent.click(screen.getByRole('button', { name: 'Verificar' }));
    expect(await screen.findByText(/Código incorreto/)).toBeTruthy();

    await userEvent.clear(code);
    await userEvent.type(code, '123 456');
    await userEvent.click(screen.getByRole('button', { name: 'Verificar' }));
    expect(gateway.verifyTotp).toHaveBeenLastCalledWith('f0', '123456');
    await waitFor(() => expect(router.state.location.pathname).toBe('/perfil'));
    expect(await screen.findByRole('link', { name: 'Perfil' })).toBeTruthy();
  });
});

/** Sessão já aberta (sem MFA pendente). */
function signedInGateway() {
  const gateway = fakeGateway();
  gateway.getAccessToken = vi.fn(async () => 'token');
  gateway.mfaStatus = vi.fn(async () =>
    ok<MfaStatus>({ current: 'aal1', next: 'aal1', factors: [] }),
  );
  return gateway;
}

/** Notificações simuladas por cima da API base; devolve os pedidos para marcar como lidas. */
function mockNotifications() {
  const base = mockApi();
  const reads: string[] = [];
  const list = [
    {
      id: '00000000-0000-4000-8000-0000000000e1',
      category: 'replies',
      type: 'comment.reply',
      data: { proposalSlug: proposal.slug, proposalTitle: 'Água para todos', actorName: 'Ana' },
      readAt: null as string | null,
      createdAt: '2026-11-20T10:00:00.000Z',
    },
    {
      id: '00000000-0000-4000-8000-0000000000e2',
      category: 'membership',
      type: 'membership.approved',
      data: {},
      readAt: '2026-11-19T12:00:00.000Z' as string | null,
      createdAt: '2026-11-19T10:00:00.000Z',
    },
  ];
  const fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input));
    const json = (body: unknown) =>
      new Response(JSON.stringify(body), { headers: { 'content-type': 'application/json' } });
    if (url.pathname === '/api/v1/me/notifications') return json({ data: list, nextCursor: null });
    if (url.pathname === '/api/v1/me/notifications/unread-count') {
      return json({ count: list.filter((n) => !n.readAt).length });
    }
    if (url.pathname === '/api/v1/me/notifications/read') {
      const body = String(init?.body);
      reads.push(body);
      const { ids, all } = JSON.parse(body) as { ids?: string[]; all?: boolean };
      for (const n of list) if (all || ids?.includes(n.id)) n.readAt = '2026-11-21T10:00:00.000Z';
      return new Response(null, { status: 204 });
    }
    return base(input);
  });
  vi.stubGlobal('fetch', fetch);
  return { reads, list };
}

describe('notificações', () => {
  it('sem sessão: não há sino e a página leva a entrar', async () => {
    const router = await renderApp('/notificacoes');
    await waitFor(() => expect(router.state.location.pathname).toBe('/entrar'));
    expect(screen.queryByRole('link', { name: /Notificações/ })).toBeNull();
  });

  it('sidebar com as por ler; abrir marca como lida e leva à proposta', async () => {
    const { reads, list } = mockNotifications();
    const router = await renderApp('/notificacoes', signedInGateway());
    const bell = await screen.findByRole('link', { name: 'Notificações: 1 por ler' });
    expect(bell.getAttribute('aria-current')).toBe('page');
    expect(
      await screen.findByText('Ana respondeu ao seu comentário em «Água para todos».'),
    ).toBeTruthy();
    expect(screen.getByText('O seu pedido de adesão foi aprovado. Já é membro.')).toBeTruthy();

    const [first] = screen.getAllByRole('button', { name: 'Abrir' });
    if (!first) throw new Error('falta o botão');
    await userEvent.click(first);
    await waitFor(() => expect(router.state.location.pathname).toBe('/propostas/agua-para-todos'));
    expect(reads).toEqual([`{"ids":["${list[0]?.id}"]}`]);
    expect(await screen.findByRole('link', { name: 'Notificações' })).toBeTruthy();
  });

  it('marcar todas como lidas', async () => {
    const { reads } = mockNotifications();
    await renderApp('/notificacoes', signedInGateway());
    await userEvent.click(await screen.findByRole('button', { name: 'Marcar todas como lidas' }));
    await waitFor(() => expect(reads).toEqual(['{"all":true}']));
    expect(await screen.findByRole('link', { name: 'Notificações' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Marcar todas como lidas' })).toBeNull();
  });
});

const POLL_ID = '00000000-0000-4000-8000-0000000000d1';
const CLOSING_ID = '00000000-0000-4000-8000-0000000000d2';

/** Sondagens simuladas (flag `polls` ligada); devolve as respostas enviadas. */
function mockPolls() {
  const base = mockApi();
  const state = { offline: false, answered: new Set<string>(), posts: [] as string[] };
  const poll = (id: string, question: string) => ({
    id,
    question,
    description: null,
    organization: null,
    audience: 'everyone',
    visibility: 'public',
    resultsVisibility: 'after_close',
    maxChoices: 1,
    options: [
      { id: `${id.slice(0, -1)}a`, label: 'Manhã' },
      { id: `${id.slice(0, -1)}b`, label: 'Noite' },
    ],
    phase: 'open',
    publishedAt: '2026-11-20T10:00:00.000Z',
    closesAt: '2026-12-20T19:00:00.000Z',
    participants: state.answered.has(id) ? 1 : 0,
    results: null,
    me: { participated: state.answered.has(id), eligible: true },
  });
  const fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input));
    const json = (body: unknown, status = 200) =>
      new Response(JSON.stringify(body), {
        status,
        headers: { 'content-type': 'application/json' },
      });
    if (url.pathname === '/api/v1/flags') return json({ flags: { comments: true, polls: true } });
    if (url.pathname === '/api/v1/polls') {
      const open = url.searchParams.get('phase') !== 'closed';
      return json({
        data: open ? [poll(POLL_ID, 'Em que horário prefere?'), poll(CLOSING_ID, 'A fechar')] : [],
        nextCursor: null,
      });
    }
    const answer = /^\/api\/v1\/me\/polls\/([0-9a-f-]+)\/answer$/.exec(url.pathname);
    if (answer && init?.method === 'POST') {
      if (state.offline) throw new TypeError('Failed to fetch');
      const id = answer[1] ?? '';
      state.posts.push(`${id} ${String(init.body)}`);
      if (id === CLOSING_ID) {
        return json(
          {
            error: {
              code: 'CONFLICT',
              message: 'x',
              details: [{ path: 'poll', issue: 'closed' }],
              requestId: 't',
            },
          },
          409,
        );
      }
      state.answered.add(id);
      return json(poll(id, 'Em que horário prefere?'));
    }
    return base(input);
  });
  vi.stubGlobal('fetch', fetch);
  return state;
}

describe('sondagens', () => {
  it('sem sessão: na sidebar com a flag; ver as abertas e "Entrar para responder"', async () => {
    mockPolls();
    const router = await renderApp('/sondagens');
    const nav = screen.getByRole('navigation', { name: 'Navegação principal' });
    expect(
      (await within(nav).findByRole('link', { name: 'Sondagens' })).getAttribute('aria-current'),
    ).toBe('page');
    expect(await screen.findByRole('heading', { name: 'Em que horário prefere?' })).toBeTruthy();
    expect(screen.getAllByText('Resultado indicativo, não vinculativo.').length).toBe(2);
    const [signIn] = screen.getAllByRole('link', { name: 'Entrar para responder' });
    if (!signIn) throw new Error('falta a ligação');
    await userEvent.click(signIn);
    await waitFor(() => expect(router.state.location.pathname).toBe('/entrar'));
  });

  it('com sessão: responder; sem rede diz que não foi enviada; fechada entretanto avisa', async () => {
    const state = mockPolls();
    await renderApp('/sondagens', signedInGateway());
    const card = within(
      (await screen.findByRole('heading', { name: 'Em que horário prefere?' })).closest(
        'article',
      ) as HTMLElement,
    );

    state.offline = true;
    await userEvent.click(card.getByRole('radio', { name: 'Noite' }));
    await userEvent.click(card.getByRole('button', { name: 'Responder' }));
    expect(
      await card.findByText(
        'Sem ligação: a resposta não foi enviada. Tente de novo quando a rede voltar.',
      ),
    ).toBeTruthy();

    state.offline = false;
    await userEvent.click(card.getByRole('button', { name: 'Responder' }));
    expect(await card.findByText('Obrigado. A sua resposta foi registada.')).toBeTruthy();
    expect(state.posts).toEqual([`${POLL_ID} {"optionIds":["${POLL_ID.slice(0, -1)}b"]}`]);
    expect(await card.findByText(/Já respondeu a esta sondagem\./)).toBeTruthy();

    const closing = within(
      screen.getByRole('heading', { name: 'A fechar' }).closest('article') as HTMLElement,
    );
    await userEvent.click(closing.getByRole('radio', { name: 'Manhã' }));
    await userEvent.click(closing.getByRole('button', { name: 'Responder' }));
    expect(
      await closing.findByText(
        'A sondagem fechou antes de a sua resposta chegar. A resposta não foi contada.',
      ),
    ).toBeTruthy();
  });
});

const CONSULTATION_ID = '00000000-0000-4000-8000-0000000000e9';
const Q1 = '00000000-0000-4000-8000-0000000000f1';
const Q2 = '00000000-0000-4000-8000-0000000000f2';

/** Consultas simuladas (flag `consultations` ligada); devolve as respostas enviadas. */
function mockConsultations() {
  const base = mockApi();
  const state = { offline: false, closed: false, posts: [] as string[] };
  const consultation = (participated: boolean) => ({
    id: CONSULTATION_ID,
    title: 'Consulta sobre a água',
    description: null,
    proposal: { slug: proposal.slug, title: proposal.title },
    organization: null,
    audience: 'everyone',
    visibility: 'public',
    scope: 'national',
    territory: null,
    resultsVisibility: 'after_close',
    questions: [
      {
        id: Q1,
        kind: 'single_choice',
        prompt: 'Concorda?',
        required: true,
        maxChoices: 1,
        scaleMinLabel: null,
        scaleMaxLabel: null,
        options: [
          { id: '00000000-0000-4000-8000-0000000000a1', label: 'Sim' },
          { id: '00000000-0000-4000-8000-0000000000a2', label: 'Não' },
        ],
      },
      {
        id: Q2,
        kind: 'text',
        prompt: 'Comentário',
        required: false,
        maxChoices: 1,
        scaleMinLabel: null,
        scaleMaxLabel: null,
        options: [],
      },
    ],
    phase: 'open',
    publishedAt: '2026-11-20T10:00:00.000Z',
    closesAt: '2026-12-20T19:00:00.000Z',
    participants: participated ? 1 : 0,
    results: null,
    me: { participated, eligible: true, reason: null },
  });
  const fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input));
    const json = (body: unknown, status = 200) =>
      new Response(JSON.stringify(body), {
        status,
        headers: { 'content-type': 'application/json' },
      });
    if (url.pathname === '/api/v1/flags') {
      return json({ flags: { comments: true, consultations: true } });
    }
    if (url.pathname === '/api/v1/consultations') {
      const open = url.searchParams.get('phase') !== 'closed';
      return json({ data: open ? [consultation(state.posts.length > 0)] : [], nextCursor: null });
    }
    if (url.pathname === `/api/v1/consultations/${CONSULTATION_ID}`) {
      return json(consultation(state.posts.length > 0));
    }
    if (url.pathname === `/api/v1/me/consultations/${CONSULTATION_ID}/answer`) {
      if (state.offline) throw new TypeError('Failed to fetch');
      if (state.closed) {
        return json(
          {
            error: {
              code: 'CONFLICT',
              message: 'x',
              details: [{ path: 'consultation', issue: 'closed' }],
              requestId: 't',
            },
          },
          409,
        );
      }
      state.posts.push(String(init?.body));
      return json(consultation(true));
    }
    return base(input);
  });
  vi.stubGlobal('fetch', fetch);
  return state;
}

describe('consultas', () => {
  it('na sidebar com a flag; a lista abre a consulta', async () => {
    mockConsultations();
    const router = await renderApp('/consultas');
    const nav = screen.getByRole('navigation', { name: 'Navegação principal' });
    expect(
      (await within(nav).findByRole('link', { name: 'Consultas' })).getAttribute('aria-current'),
    ).toBe('page');
    await userEvent.click(await screen.findByRole('link', { name: 'Consulta sobre a água' }));
    await waitFor(() =>
      expect(router.state.location.pathname).toBe(`/consultas/${CONSULTATION_ID}`),
    );
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Consulta sobre a água' }),
    ).toBeTruthy();
    expect(screen.getByText('Resultado indicativo, não vinculativo.')).toBeTruthy();
  });

  it('com sessão: obrigatória em falta; sem rede avisa; com rede envia', async () => {
    const state = mockConsultations();
    await renderApp(`/consultas/${CONSULTATION_ID}`, signedInGateway());
    await userEvent.click(await screen.findByRole('button', { name: 'Enviar respostas' }));
    expect(screen.getByText('Responda às perguntas assinaladas antes de enviar.')).toBeTruthy();
    expect(state.posts).toEqual([]);

    await userEvent.click(screen.getByRole('radio', { name: 'Sim' }));
    await userEvent.type(screen.getByLabelText(/Comentário/), 'Boa ideia');
    state.offline = true;
    await userEvent.click(screen.getByRole('button', { name: 'Enviar respostas' }));
    expect(
      await screen.findByText(
        'Sem ligação: as respostas não foram enviadas. Tente de novo quando a rede voltar.',
      ),
    ).toBeTruthy();

    state.offline = false;
    await userEvent.click(screen.getByRole('button', { name: 'Enviar respostas' }));
    expect(await screen.findByText('Obrigado. As suas respostas foram registadas.')).toBeTruthy();
    expect(JSON.parse(state.posts[0] ?? '{}')).toEqual({
      answers: [
        { questionId: Q1, optionIds: ['00000000-0000-4000-8000-0000000000a1'] },
        { questionId: Q2, text: 'Boa ideia' },
      ],
    });
    expect(await screen.findByText(/Já respondeu a esta consulta\./)).toBeTruthy();
  });
});

const DEBATE_ID = '00000000-0000-4000-8000-0000000000f1';

/** Ágora simulada (flag `agora` ligada); devolve os pedidos de seguir e apoiar. */
function mockAgora() {
  const base = mockApi();
  const state = { follows: [] as string[], followers: 1, following: false };
  const debate = () => ({
    id: DEBATE_ID,
    slug: 'bibliotecas',
    title: 'Bibliotecas no bairro',
    excerpt: 'Que atividades?',
    author: { displayName: 'Ana' },
    group: null,
    createdAt: '2026-11-20T10:00:00.000Z',
    lastActivityAt: '2026-11-21T10:00:00.000Z',
    commentCount: 0,
    supportCount: 0,
    isDemo: false,
    status: 'visible',
    body: 'Que atividades gostaria de ver?',
    hiddenReason: null,
    followerCount: state.followers,
    me: { endorsed: false, following: state.following, mine: false },
  });
  const fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input));
    const json = (body: unknown, status = 200) =>
      new Response(JSON.stringify(body), {
        status,
        headers: { 'content-type': 'application/json' },
      });
    if (url.pathname === '/api/v1/flags') return json({ flags: { comments: true, agora: true } });
    if (url.pathname === '/api/v1/debates') return json({ data: [debate()], nextCursor: null });
    if (url.pathname === '/api/v1/debates/bibliotecas') return json(debate());
    if (url.pathname === '/api/v1/debates/bibliotecas/comments') {
      return json({ data: [], nextCursor: null });
    }
    if (url.pathname === `/api/v1/me/follows/debates/${DEBATE_ID}`) {
      state.follows.push(init?.method ?? 'GET');
      state.following = init?.method === 'PUT';
      state.followers += state.following ? 1 : -1;
      return json({ following: state.following, followerCount: state.followers });
    }
    if (url.pathname === '/api/v1/me/notifications') {
      return json({
        data: [
          {
            id: '00000000-0000-4000-8000-0000000000e9',
            category: 'following',
            type: 'debate.comment',
            data: { debateSlug: 'bibliotecas', debateTitle: 'Bibliotecas', actorName: 'Rui' },
            readAt: null,
            createdAt: '2026-11-21T10:00:00.000Z',
          },
        ],
        nextCursor: null,
      });
    }
    if (url.pathname === '/api/v1/me/notifications/unread-count') return json({ count: 1 });
    if (url.pathname === '/api/v1/me/notifications/read')
      return new Response(null, { status: 204 });
    return base(input);
  });
  vi.stubGlobal('fetch', fetch);
  return state;
}

describe('ágora', () => {
  it('na sidebar com a flag; a lista abre o debate; seguir muda logo e conta', async () => {
    const state = mockAgora();
    const router = await renderApp('/debates', signedInGateway());
    const nav = screen.getByRole('navigation', { name: 'Navegação principal' });
    expect(
      (await within(nav).findByRole('link', { name: 'Debates' })).getAttribute('aria-current'),
    ).toBe('page');
    expect(within(nav).getByRole('link', { name: 'Grupos' })).toBeTruthy();
    await userEvent.click(await screen.findByRole('link', { name: 'Bibliotecas no bairro' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/debates/bibliotecas'));

    expect(await screen.findByText('Sem apoios · 1 pessoa segue')).toBeTruthy();
    await userEvent.click(screen.getByRole('button', { name: 'Seguir' }));
    await waitFor(() => expect(state.follows).toEqual(['PUT']));
    expect(await screen.findByText('Sem apoios · 2 pessoas seguem')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'A seguir' }).getAttribute('aria-pressed')).toBe(
      'true',
    );
  });

  it('o aviso de um comentário num debate que sigo abre o debate na app', async () => {
    mockAgora();
    const router = await renderApp('/notificacoes', signedInGateway());
    expect(
      await screen.findByText('Rui comentou no debate «Bibliotecas», que segue.'),
    ).toBeTruthy();
    await userEvent.click(screen.getByRole('button', { name: 'Abrir' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/debates/bibliotecas'));
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Bibliotecas no bairro' }),
    ).toBeTruthy();
  });

  it('sem sessão: abrir um debate pede para entrar, sem formulário', async () => {
    mockAgora();
    await renderApp('/debates/novo');
    expect(await screen.findByText('Entre na sua conta para participar.')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Entrar na conta' })).toBeTruthy();
    expect(screen.queryByLabelText(/Título/)).toBeNull();
  });
});

const EVENT_ID = '00000000-0000-4000-8000-0000000000f7';

/** Agenda simulada (flag `events` ligada); devolve os pedidos de inscrição. */
function mockAgenda() {
  const base = mockApi();
  const state = { registrations: [] as string[], registered: false };
  const event = () => ({
    id: EVENT_ID,
    slug: 'encontro-praia',
    title: 'Encontro na Praia',
    summary: null,
    description: null,
    format: 'in_person',
    startsAt: '2026-12-10T19:00:00.000Z',
    endsAt: '2026-12-10T21:00:00.000Z',
    timeZone: 'Atlantic/Cape_Verde',
    venue: 'Sala comunitária',
    address: null,
    municipality: { slug: 'praia', name: 'Praia' },
    streamUrl: null,
    capacity: 30,
    registered: state.registered ? 1 : 0,
    spotsLeft: state.registered ? 29 : 30,
    organization: null,
    audience: 'everyone',
    visibility: 'public',
    registrationClosesAt: null,
    registration: 'open',
    status: 'published',
    cancelReason: null,
    cancelledAt: null,
    isDemo: false,
    me: { registered: state.registered, eligible: true, reason: null },
  });
  const fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input));
    const json = (body: unknown, status = 200) =>
      new Response(JSON.stringify(body), {
        status,
        headers: { 'content-type': 'application/json' },
      });
    if (url.pathname === '/api/v1/flags') return json({ flags: { comments: true, events: true } });
    if (url.pathname === '/api/v1/events') return json({ data: [event()], nextCursor: null });
    if (url.pathname === '/api/v1/events/encontro-praia') return json(event());
    if (url.pathname === `/api/v1/me/events/${EVENT_ID}/registration`) {
      state.registrations.push(init?.method ?? 'GET');
      state.registered = init?.method === 'PUT';
      return json({
        registered: state.registered,
        registeredCount: state.registered ? 1 : 0,
        spotsLeft: state.registered ? 29 : 30,
      });
    }
    if (url.pathname === '/api/v1/me/notifications') {
      return json({
        data: [
          {
            id: '00000000-0000-4000-8000-0000000000e8',
            category: 'events',
            type: 'event.cancelled',
            data: {
              eventSlug: 'encontro-praia',
              eventTitle: 'Encontro na Praia',
              note: 'Mau tempo',
            },
            readAt: null,
            createdAt: '2026-11-21T10:00:00.000Z',
          },
        ],
        nextCursor: null,
      });
    }
    if (url.pathname === '/api/v1/me/notifications/unread-count') return json({ count: 1 });
    if (url.pathname === '/api/v1/me/notifications/read')
      return new Response(null, { status: 204 });
    return base(input);
  });
  vi.stubGlobal('fetch', fetch);
  return state;
}

describe('agenda', () => {
  it('na sidebar com a flag; a lista abre o evento; inscrever-me', async () => {
    const state = mockAgenda();
    const router = await renderApp('/agenda', signedInGateway());
    const nav = screen.getByRole('navigation', { name: 'Navegação principal' });
    expect(
      (await within(nav).findByRole('link', { name: 'Agenda' })).getAttribute('aria-current'),
    ).toBe('page');
    await userEvent.click(await screen.findByRole('link', { name: 'Encontro na Praia' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/agenda/encontro-praia'));

    await userEvent.click(await screen.findByRole('button', { name: 'Inscrever-me' }));
    await waitFor(() => expect(state.registrations).toEqual(['PUT']));
    expect(await screen.findByText('Inscrição feita. Até lá!')).toBeTruthy();
    expect(screen.getByText('Está inscrito neste evento.')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Adicionar ao calendário' })).toBeTruthy();
  });

  it('o aviso de cancelamento abre o evento na app', async () => {
    mockAgenda();
    const router = await renderApp('/notificacoes', signedInGateway());
    expect(
      await screen.findByText(
        'O evento «Encontro na Praia», em que se inscreveu, foi cancelado. Motivo: Mau tempo',
      ),
    ).toBeTruthy();
    await userEvent.click(screen.getByRole('button', { name: 'Abrir' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/agenda/encontro-praia'));
  });
});

const OPPORTUNITY_ID = '00000000-0000-4000-8000-0000000000a8';

/** Voluntariado simulado (flag `volunteering` ligada); devolve as candidaturas enviadas. */
function mockVolunteering() {
  const base = mockApi();
  const state = { posts: [] as string[], applied: false };
  const opportunity = () => ({
    id: OPPORTUNITY_ID,
    slug: 'fotografia-praia',
    title: 'Fotografia na Praia',
    description: 'Fotografar encontros comunitários.',
    areas: ['communication'],
    skills: ['fotografia'],
    availability: ['weekend'],
    remote: false,
    municipality: { slug: 'praia', name: 'Praia' },
    spots: 3,
    startsOn: null,
    endsOn: null,
    status: 'open',
    publishedAt: '2026-11-20T10:00:00.000Z',
    isDemo: false,
    me: { status: state.applied ? 'pending' : null },
  });
  const fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input));
    const json = (body: unknown, status = 200) =>
      new Response(JSON.stringify(body), {
        status,
        headers: { 'content-type': 'application/json' },
      });
    if (url.pathname === '/api/v1/flags') {
      return json({ flags: { comments: true, volunteering: true } });
    }
    if (url.pathname === '/api/v1/volunteering/opportunities') {
      return json({ data: [opportunity()], nextCursor: null });
    }
    if (url.pathname === '/api/v1/volunteering/opportunities/fotografia-praia') {
      return json(opportunity());
    }
    if (url.pathname === '/api/v1/me/volunteer') {
      return json({
        profile: {
          areas: ['communication'],
          skills: [],
          availability: ['weekend'],
          remote: false,
          municipality: { slug: 'praia', name: 'Praia' },
          diasporaCountry: null,
          note: null,
          suggestions: true,
          updatedAt: '2026-11-20T10:00:00.000Z',
        },
      });
    }
    if (url.pathname === '/api/v1/me/volunteer/matches') {
      return json({
        data: [
          {
            opportunity: opportunity(),
            score: 7,
            reasons: {
              areas: ['communication'],
              skills: [],
              availability: ['weekend'],
              place: 'same_municipality',
            },
          },
        ],
      });
    }
    if (url.pathname === '/api/v1/me/volunteer/applications' && init?.method === 'POST') {
      state.posts.push(String(init.body));
      state.applied = true;
      return json(
        {
          opportunity: {
            id: OPPORTUNITY_ID,
            slug: 'fotografia-praia',
            title: 'Fotografia na Praia',
            status: 'open',
          },
          status: 'pending',
          message: null,
          createdAt: '2026-11-21T10:00:00.000Z',
          decidedAt: null,
        },
        201,
      );
    }
    return base(input);
  });
  vi.stubGlobal('fetch', fetch);
  return state;
}

describe('voluntariado', () => {
  it('na sidebar com a flag; sugestão com o porquê; candidatura só com consentimento', async () => {
    const state = mockVolunteering();
    const router = await renderApp('/voluntariado', signedInGateway());
    const nav = screen.getByRole('navigation', { name: 'Navegação principal' });
    expect(
      (await within(nav).findByRole('link', { name: 'Voluntariado' })).getAttribute('aria-current'),
    ).toBe('page');
    const suggestions = screen.getByRole('region', { name: 'Sugestões para si' });
    expect(
      await within(suggestions).findByText(
        'Porque combina: Comunicação, Fins de semana, No seu concelho',
      ),
    ).toBeTruthy();

    await userEvent.click(within(suggestions).getByRole('link', { name: 'Fotografia na Praia' }));
    await waitFor(() =>
      expect(router.state.location.pathname).toBe('/voluntariado/fotografia-praia'),
    );
    await userEvent.click(await screen.findByRole('button', { name: 'Enviar candidatura' }));
    expect(screen.getByText('Para se candidatar, aceite partilhar o contacto.')).toBeTruthy();
    expect(state.posts).toEqual([]);

    await userEvent.click(screen.getByLabelText(/Aceito partilhar o meu nome, email e concelho/));
    await userEvent.click(screen.getByRole('button', { name: 'Enviar candidatura' }));
    await waitFor(() => expect(state.posts).toHaveLength(1));
    expect(JSON.parse(state.posts[0] ?? '{}')).toEqual({
      opportunityId: OPPORTUNITY_ID,
      consent: true,
    });
    expect(await screen.findByText('Estado da sua candidatura: Pendente')).toBeTruthy();
  });
});

describe('ligações (2.11b)', () => {
  afterEach(() => {
    Object.assign(tauri, { on: false, current: null, onOpen: null, opened: [] });
  });

  it('a ligação que abriu a app e as que chegam depois abrem a página certa', async () => {
    mockAgenda();
    Object.assign(tauri, { on: true, current: ['https://republica.cv/agenda/encontro-praia'] });
    const router = await renderApp('/');
    await waitFor(() => expect(router.state.location.pathname).toBe('/agenda/encontro-praia'));

    await waitFor(() => expect(tauri.onOpen).not.toBeNull());
    act(() => tauri.onOpen?.(['republica://propostas/agua-para-todos']));
    await waitFor(() => expect(router.state.location.pathname).toBe('/propostas/agua-para-todos'));

    // Nossa, mas sem página na app: abre no site. Ligações de fora: ignoradas.
    act(() => tauri.onOpen?.(['https://republica.cv/media/noticias/uma-noticia']));
    await waitFor(() =>
      expect(tauri.opened).toEqual([
        'http://localhost:3000/organizacoes/libertario/media/noticias/uma-noticia',
      ]),
    );
    act(() => tauri.onOpen?.(['https://exemplo.com/propostas/x', 'republica://perfil']));
    expect(router.state.location.pathname).toBe('/propostas/agua-para-todos');
  });

  it('colar uma ligação na paleta abre o conteúdo na app', async () => {
    mockAgenda();
    const router = await renderApp('/');
    fireEvent.keyDown(window, { key: 'k', ctrlKey: true });
    const dialog = await screen.findByRole('dialog');
    fireEvent.change(within(dialog).getByRole('combobox'), {
      target: { value: 'https://republica.cv/en/agenda/encontro-praia?x=1' },
    });
    await userEvent.click(
      await within(dialog).findByRole('option', { name: 'Abrir esta ligação' }),
    );
    await waitFor(() => expect(router.state.location.pathname).toBe('/agenda/encontro-praia'));
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('copiar a ligação do site; sem área de transferência, mostra-a', async () => {
    mockAgenda();
    const writeText = vi.fn(async (_text: string) => undefined);
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    await renderApp('/agenda/encontro-praia');
    await userEvent.click(await screen.findByRole('button', { name: 'Copiar a ligação' }));
    expect(writeText).toHaveBeenCalledWith('http://localhost:3000/agora/eventos/encontro-praia');
    expect(await screen.findByText('Ligação copiada.')).toBeTruthy();

    writeText.mockRejectedValueOnce(new Error('bloqueado'));
    await userEvent.click(screen.getByRole('button', { name: 'Copiar a ligação' }));
    expect(((await screen.findByLabelText('Copie a ligação:')) as HTMLInputElement).value).toBe(
      'http://localhost:3000/agora/eventos/encontro-praia',
    );
  });
});

const INDICATOR = {
  id: '00000000-0000-4000-8000-0000000000c1',
  slug: 'taxa-de-desemprego',
  theme: 'unemployment',
  title: '[DEMO] Taxa de desemprego',
  description: null,
  unit: '%',
  decimals: 1,
  frequency: 'year',
  source: { name: '[DEMO] Fonte', url: 'https://example.org/fonte' },
  methodology: '[DEMO] Valores inventados para os testes.',
  latest: { period: '2023', value: 12.3, note: 'provisório' },
  previous: { period: '2022', value: 13, note: null },
  valuesCount: 2,
  updatedAt: '2026-12-01T10:00:00.000Z',
  publishedAt: '2026-12-01T10:00:00.000Z',
  isDemo: true,
};

/** Observatório simulado (flag `observatory` ligada). */
function mockObservatory() {
  const base = mockApi();
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL) => {
      const url = new URL(String(input));
      const json = (body: unknown) =>
        new Response(JSON.stringify(body), { headers: { 'content-type': 'application/json' } });
      if (url.pathname === '/api/v1/flags') return json({ flags: { observatory: true } });
      if (url.pathname === '/api/v1/indicators') return json({ data: [INDICATOR] });
      if (url.pathname === `/api/v1/indicators/${INDICATOR.slug}`) {
        return json({
          ...INDICATOR,
          values: [
            { period: '2022', value: 13, note: null },
            { period: '2023', value: 12.3, note: 'provisório' },
          ],
        });
      }
      return base(input);
    }),
  );
}

describe('Observatório (3.1d)', () => {
  it('na sidebar com a flag; o indicador com a variação, o gráfico e a tabela', async () => {
    mockObservatory();
    const router = await renderApp('/dados');
    const nav = screen.getByRole('navigation', { name: 'Navegação principal' });
    expect(
      (await within(nav).findByRole('link', { name: 'Observatório' })).getAttribute('aria-current'),
    ).toBe('page');
    expect(await screen.findByText('Menos 0,7 p.p. face a 2022')).toBeTruthy();
    await userEvent.click(screen.getByRole('link', { name: '[DEMO] Taxa de desemprego' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/dados/taxa-de-desemprego'));

    const chart = await screen.findByRole('slider', { name: /de 2022 a 2023/ });
    expect(chart.getAttribute('aria-valuetext')).toBe('2023: 12,3% (provisório)');
    const table = screen.getByRole('table', { name: 'Valores de [DEMO] Taxa de desemprego' });
    expect(within(table).getAllByRole('row')).toHaveLength(3);
    expect(screen.getByRole('button', { name: 'Copiar a ligação' })).toBeTruthy();
  });
});

const FINANCE_SUMMARY = {
  year: 2026,
  currency: 'CVE',
  years: [2026],
  totals: { revenue: '45000.00', expense: '38200.00', donation: '35000.00', contract: '0.00' },
  months: Array.from({ length: 12 }, (_, i) => ({
    month: String(i + 1).padStart(2, '0'),
    revenue: '0.00',
    expense: '0.00',
    donation: '0.00',
  })),
  byCategory: [{ kind: 'expense', category: 'rent', total: '30000.00' }],
  donations: {
    person: { count: 1, total: '10000.00' },
    organization: { count: 1, total: '25000.00' },
    anonymous: { count: 0, total: '0.00' },
  },
  suppliers: [{ name: '[DEMO] Imobiliária', total: '30000.00', count: 1 }],
};

describe('Transparência (3.2d)', () => {
  it('na sidebar com a flag; totais, categorias e doações sem nomes', async () => {
    const base = mockApi();
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL) => {
        const url = new URL(String(input));
        const json = (body: unknown) =>
          new Response(JSON.stringify(body), { headers: { 'content-type': 'application/json' } });
        if (url.pathname === '/api/v1/flags') return json({ flags: { transparency: true } });
        // As contas do Movimento Libertário (3B.9a): sem a organização, seriam as da plataforma.
        const libertario = url.searchParams.get('organization') === 'libertario';
        if (url.pathname === '/api/v1/finance/summary' && libertario) return json(FINANCE_SUMMARY);
        if (url.pathname === '/api/v1/finance/entries' && libertario) {
          return json({
            data: [
              {
                id: '00000000-0000-4000-8000-0000000000d9',
                kind: 'donation',
                category: null,
                date: '2026-03-02',
                amount: '25000.00',
                currency: 'CVE',
                counterparty: { kind: 'organization', name: null },
                paymentMethod: 'bank',
                description: '[DEMO] Doação',
                document: null,
                status: 'published',
                voidReason: null,
                voidedAt: null,
                publishedAt: '2026-03-03T10:00:00.000Z',
                isDemo: true,
              },
            ],
            nextCursor: null,
          });
        }
        return base(input);
      }),
    );
    await renderApp('/transparencia');
    const nav = screen.getByRole('navigation', { name: 'Navegação principal' });
    expect(
      (await within(nav).findByRole('link', { name: 'Transparência' })).getAttribute(
        'aria-current',
      ),
    ).toBe('page');
    expect(await screen.findByText(/38\s200,00\sCVE/)).toBeTruthy();
    expect(screen.getByRole('list', { name: 'Despesas por categoria' })).toBeTruthy();
    expect(await screen.findByText('Quem: Empresa ou instituição')).toBeTruthy();
  });
});

const TERRITORY_SUMMARY = {
  regions: [
    {
      slug: 'santiago',
      name: 'Santiago',
      chapters: 1,
      municipalities: [
        { slug: 'praia', name: 'Praia', chapters: 1 },
        { slug: 'tarrafal', name: 'Tarrafal', chapters: 0 },
      ],
    },
    {
      slug: 'sal',
      name: 'Sal',
      chapters: 0,
      municipalities: [{ slug: 'sal', name: 'Sal', chapters: 0 }],
    },
  ],
  diaspora: { communities: 1, countries: ['PT'] },
};
const CHAPTER = {
  id: '00000000-0000-4000-8000-0000000000e1',
  slug: 'nucleo-da-praia',
  name: '[DEMO] Núcleo da Praia',
  description: null,
  email: 'praia.demo@example.org',
  functions: ['Coordenação', 'Comunicação'],
  municipality: { slug: 'praia', name: 'Praia' },
  region: { slug: 'santiago', name: 'Santiago' },
  publishedAt: '2026-11-20T10:00:00.000Z',
  isDemo: true,
};

describe('Território (3.3d)', () => {
  it('na sidebar com a flag; ilhas com os núcleos; um núcleo sem pessoas', async () => {
    const base = mockApi();
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL) => {
        const url = new URL(String(input));
        const json = (body: unknown) =>
          new Response(JSON.stringify(body), { headers: { 'content-type': 'application/json' } });
        if (url.pathname === '/api/v1/flags') return json({ flags: { territory: true } });
        if (url.pathname === '/api/v1/territory/summary') return json(TERRITORY_SUMMARY);
        if (url.pathname === '/api/v1/territory/chapters') return json({ data: [CHAPTER] });
        if (url.pathname === '/api/v1/territory/chapters/nucleo-da-praia') {
          return json({ ...CHAPTER, events: [], proposals: [], opportunities: [] });
        }
        return base(input);
      }),
    );
    const router = await renderApp('/territorio');
    const nav = screen.getByRole('navigation', { name: 'Navegação principal' });
    expect(
      (await within(nav).findByRole('link', { name: 'Território' })).getAttribute('aria-current'),
    ).toBe('page');
    expect(await screen.findByText('Concelho com núcleo')).toBeTruthy();
    fireEvent.click(await screen.findByRole('link', { name: 'Santiago' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/territorio/santiago'));
    expect(await screen.findByRole('list', { name: 'Núcleos em Praia' })).toBeTruthy();
    fireEvent.click(screen.getByRole('link', { name: '[DEMO] Núcleo da Praia' }));
    await waitFor(() =>
      expect(router.state.location.pathname).toBe('/territorio/nucleos/nucleo-da-praia'),
    );
    expect(await screen.findByText('Mostramos as funções, não as pessoas.')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'praia.demo@example.org' }).getAttribute('href')).toBe(
      'mailto:praia.demo@example.org',
    );
    expect(screen.getByText('Não há eventos marcados.')).toBeTruthy();
  });
});
