import type { NativeAuthGateway } from '@republica/auth/native';
import type { Debate } from '@republica/validation';
import { describe, expect, it, jest } from '@jest/globals';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import type { ReactElement } from 'react';
import { DebateDetail, NewDebateForm } from '@/components/agora';
import { NotificationsCard } from '@/components/notifications';
import { SessionProvider } from '@/lib/session';
import { renderWithIntl } from '@/test-utils';

const mockPush = jest.fn();
const mockReplace = jest.fn();
jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockPush, replace: mockReplace, back: jest.fn() }),
}));

const ok = <T,>(data: T) => ({ ok: true as const, data });

/** Sessão já aberta (apoiar, seguir e abrir debates exigem sessão). */
const gateway = {
  signInWithPassword: jest.fn(async () => ok(undefined)),
  signOut: jest.fn(async () => undefined),
  getAccessToken: jest.fn(async () => 'token'),
  mfaStatus: jest.fn(async () =>
    ok({ current: 'aal1' as const, next: 'aal1' as const, factors: [] }),
  ),
  enrollTotp: jest.fn(async () => ({ ok: false, error: 'UNAVAILABLE' }) as const),
  verifyTotp: jest.fn(async () => ok(undefined)),
  requestPasswordReset: jest.fn(async () => ok(undefined)),
  exchangeCode: jest.fn(async () => ok(undefined)),
  confirmEmail: jest.fn(async () => ok(undefined)),
  updatePassword: jest.fn(async () => ok(undefined)),
  onSignedOut: () => () => undefined,
  setForeground: () => undefined,
} satisfies NativeAuthGateway;

const ID = '00000000-0000-4000-8000-0000000000d1';
const NOTIFICATION = '00000000-0000-4000-8000-0000000000e1';

function debate(overrides: Partial<Debate> = {}): Debate {
  return {
    id: ID,
    slug: 'bibliotecas',
    title: 'Bibliotecas no bairro',
    excerpt: 'Que atividades?',
    author: { displayName: 'Ana' },
    group: null,
    createdAt: '2026-11-20T10:00:00.000Z',
    lastActivityAt: '2026-11-20T10:00:00.000Z',
    commentCount: 0,
    supportCount: 0,
    isDemo: false,
    status: 'visible',
    body: 'Que atividades gostaria de ver?',
    hiddenReason: null,
    followerCount: 1,
    me: { endorsed: false, following: false, mine: false },
    ...overrides,
  };
}

/** API simulada: regista os pedidos e responde como a real. */
function mockApi() {
  const calls: string[] = [];
  const respond = (body: unknown, status = 200) => ({
    ok: status < 400,
    status,
    headers: { get: () => null },
    json: async () => body,
  });
  globalThis.fetch = jest.fn(async (input: unknown, init?: { method?: string; body?: string }) => {
    const url = new URL(String(input));
    const method = init?.method ?? 'GET';
    calls.push(`${method} ${url.pathname}`);
    if (url.pathname === `/api/v1/debates/bibliotecas/comments`) {
      return respond({ data: [], nextCursor: null });
    }
    if (url.pathname === `/api/v1/me/follows/debates/${ID}`) {
      return respond({ following: method === 'PUT', followerCount: method === 'PUT' ? 2 : 1 });
    }
    if (url.pathname === `/api/v1/me/endorsements/debates/${ID}`) {
      return respond({ endorsed: method === 'PUT', supportCount: method === 'PUT' ? 1 : 0 });
    }
    if (url.pathname === '/api/v1/me/debates' && method === 'POST') {
      const body = JSON.parse(init?.body ?? '{}') as { title: string; body: string };
      return respond(debate({ slug: 'novo-debate', title: body.title, body: body.body }), 201);
    }
    if (url.pathname === '/api/v1/me/notifications') {
      return respond({
        data: [
          {
            id: NOTIFICATION,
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
    if (url.pathname === '/api/v1/me/notifications/unread-count') return respond({ count: 1 });
    if (url.pathname === '/api/v1/me/notifications/read') return respond(null, 204);
    return respond(
      { error: { code: 'NOT_FOUND', message: 'x', details: [], requestId: 't' } },
      404,
    );
  }) as unknown as typeof fetch;
  return calls;
}

async function renderWithSession(ui: ReactElement) {
  await renderWithIntl(
    <QueryClientProvider client={new QueryClient()}>
      <SessionProvider
        gateway={gateway}
        fetchMe={async () => ({ mfa: { required: false, aal: 'aal1' } })}
      >
        {ui}
      </SessionProvider>
    </QueryClientProvider>,
  );
}

describe('ágora no telemóvel', () => {
  it('seguir e apoiar um debate: muda logo e as contagens acompanham', async () => {
    const calls = mockApi();
    await renderWithSession(<DebateDetail debate={debate()} />);
    expect(screen.getByText('Sem apoios · 1 pessoa segue')).toBeTruthy();

    await fireEvent.press(screen.getByRole('button', { name: 'Seguir' }));
    await waitFor(() => expect(calls).toContain(`PUT /api/v1/me/follows/debates/${ID}`));
    expect(await screen.findByText('Sem apoios · 2 pessoas seguem')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'A seguir' })).toBeTruthy();

    await fireEvent.press(screen.getByRole('button', { name: 'Apoiar' }));
    await waitFor(() => expect(calls).toContain(`PUT /api/v1/me/endorsements/debates/${ID}`));
    expect(await screen.findByText('1 apoio · 2 pessoas seguem')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Apoiado' })).toBeTruthy();
  });

  it('sem sessão: apoiar e seguir levam ao Perfil, sem pedidos', async () => {
    const calls = mockApi();
    await renderWithSession(<DebateDetail debate={debate({ me: null })} />);
    await fireEvent.press(screen.getByRole('button', { name: 'Seguir' }));
    expect(mockPush).toHaveBeenCalledWith('/perfil');
    expect(calls.filter((c) => c.includes('/follows/'))).toEqual([]);
  });

  it('o aviso de um comentário num debate que sigo abre o debate na app', async () => {
    mockApi();
    await renderWithSession(<NotificationsCard />);
    await fireEvent.press(
      await screen.findByRole('button', {
        name: 'Por ler: Rui comentou no debate «Bibliotecas», que segue.',
      }),
    );
    await waitFor(() => expect(mockPush).toHaveBeenCalledWith('/agora/debates/bibliotecas'));
  });

  it('abrir um debate: erros sem pedido; depois publica e abre o debate', async () => {
    const calls = mockApi();
    await renderWithSession(<NewDebateForm group={null} />);
    await fireEvent.press(screen.getByRole('button', { name: 'Publicar o debate' }));
    expect(screen.getByText('O título precisa de pelo menos 3 caracteres.')).toBeTruthy();
    expect(screen.getByText('Escreva o texto do debate.')).toBeTruthy();
    expect(calls.filter((c) => c.startsWith('POST'))).toEqual([]);

    await fireEvent.changeText(screen.getByLabelText('Título'), 'Novo debate');
    await fireEvent.changeText(screen.getByLabelText('Texto'), 'Vamos falar disto.');
    await fireEvent.press(screen.getByRole('button', { name: 'Publicar o debate' }));
    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith('/agora/debates/novo-debate'));
    expect(calls).toContain('POST /api/v1/me/debates');
  });
});
