import type { NativeAuthGateway } from '@republica/auth/native';
import { describe, expect, it, jest } from '@jest/globals';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { CommentsSection } from '@/components/comments';
import { SessionProvider } from '@/lib/session';
import { renderWithIntl } from '@/test-utils';

jest.mock('expo-router', () => ({ useRouter: () => ({ push: jest.fn() }) }));

const ok = <T,>(data: T) => ({ ok: true as const, data });
const PROPOSAL = '00000000-0000-4000-8000-0000000000aa';
const COMMENT = '00000000-0000-4000-8000-0000000000c1';

/** Sessão já aberta. */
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

const comment = (id: string, body: string, mine = false, parentId: string | null = null) => ({
  id,
  parentId,
  status: 'visible',
  body,
  author: { displayName: mine ? '[DEMO] Eu' : '[DEMO] Ana' },
  createdAt: '2026-11-20T10:00:00.000Z',
  mine,
});

/** API simulada: flag ligada, um comentário com uma resposta; regista os pedidos. */
function mockApi() {
  const calls: string[] = [];
  const threads = [
    {
      ...comment(COMMENT, '[DEMO] Comentário da Ana'),
      replies: [
        comment('00000000-0000-4000-8000-0000000000c2', '[DEMO] Uma resposta', false, COMMENT),
      ],
    },
  ];
  const respond = (body: unknown, status = 200) => ({
    ok: true,
    status,
    headers: { get: () => null },
    json: async () => body,
  });
  globalThis.fetch = jest.fn(async (input: unknown, init?: { method?: string; body?: string }) => {
    const url = new URL(String(input));
    const method = init?.method ?? 'GET';
    calls.push(`${method} ${url.pathname} ${init?.body ?? ''}`.trim());
    if (url.pathname === '/api/v1/flags') return respond({ flags: { comments: true } });
    if (url.pathname === '/api/v1/proposals/agua/comments') {
      return respond({ data: threads, nextCursor: null });
    }
    if (url.pathname === '/api/v1/me/comments') {
      const created = {
        ...comment('00000000-0000-4000-8000-0000000000c3', '[DEMO] O meu', true),
        replies: [],
      };
      threads.push(created);
      return respond(created, 201);
    }
    if (url.pathname === '/api/v1/me/reports') return respond({ status: 'received' }, 202);
    return respond(
      { error: { code: 'NOT_FOUND', message: 'x', details: [], requestId: 't' } },
      404,
    );
  }) as unknown as typeof fetch;
  return calls;
}

async function renderSection() {
  await renderWithIntl(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <SessionProvider
        gateway={gateway}
        fetchMe={async () => ({ mfa: { required: false, aal: 'aal1' } })}
      >
        <CommentsSection slug="agua" proposalId={PROPOSAL} />
      </SessionProvider>
    </QueryClientProvider>,
  );
}

describe('comentários no telemóvel', () => {
  it('lê os comentários com respostas e denuncia com motivo', async () => {
    const calls = mockApi();
    await renderSection();
    expect(await screen.findByText('[DEMO] Comentário da Ana')).toBeTruthy();
    expect(screen.getByText('[DEMO] Uma resposta')).toBeTruthy();

    await fireEvent.press(screen.getAllByRole('button', { name: 'Denunciar' })[0] as never);
    await fireEvent.press(screen.getByRole('radio', { name: 'Spam ou publicidade' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Enviar denúncia' }));
    expect(await screen.findByText(/A denúncia foi recebida/)).toBeTruthy();
    await waitFor(() =>
      expect(calls).toContain(
        `POST /api/v1/me/reports {"commentId":"${COMMENT}","category":"spam"}`,
      ),
    );
  });

  it('comentar: sem texto dá erro; com texto publica e aparece na lista', async () => {
    const calls = mockApi();
    await renderSection();
    await screen.findByText('[DEMO] Comentário da Ana');
    await fireEvent.press(screen.getByRole('button', { name: 'Publicar' }));
    expect(await screen.findByText('Escreva o comentário antes de publicar.')).toBeTruthy();

    await fireEvent.changeText(screen.getByLabelText('Escrever um comentário'), '[DEMO] O meu');
    await fireEvent.press(screen.getByRole('button', { name: 'Publicar' }));
    expect(await screen.findByText('[DEMO] O meu')).toBeTruthy();
    expect(calls.some((c) => c.startsWith('POST /api/v1/me/comments'))).toBe(true);
  });
});
