import type { NativeAuthGateway } from '@republica/auth/native';
import { describe, expect, it, jest } from '@jest/globals';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { NotificationsCard } from '@/components/notifications';
import { SessionProvider } from '@/lib/session';
import { renderWithIntl } from '@/test-utils';

const mockPush = jest.fn();
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush }) }));

const ok = <T,>(data: T) => ({ ok: true as const, data });

/** Sessão já aberta (o cartão só aparece com sessão). */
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

const REPLY = '00000000-0000-4000-8000-0000000000e1';
const HIDDEN = '00000000-0000-4000-8000-0000000000e2';

function mockApi(empty = false) {
  const calls: string[] = [];
  const list = empty
    ? []
    : [
        {
          id: REPLY,
          category: 'replies',
          type: 'comment.reply',
          data: { proposalSlug: 'agua-potavel', proposalTitle: 'Água potável', actorName: 'Ana' },
          readAt: null,
          createdAt: '2026-11-20T10:00:00.000Z',
        },
        {
          id: HIDDEN,
          category: 'moderation',
          type: 'comment.hidden',
          data: { proposalSlug: 'agua-potavel', proposalTitle: 'Água potável', reason: 'spam' },
          readAt: '2026-11-19T12:00:00.000Z',
          createdAt: '2026-11-19T10:00:00.000Z',
        },
      ];
  const respond = (body: unknown, status = 200) => ({
    ok: status < 400,
    status,
    headers: { get: () => null },
    json: async () => body,
  });
  globalThis.fetch = jest.fn(async (input: unknown, init?: { method?: string; body?: string }) => {
    const url = new URL(String(input));
    calls.push(`${init?.method ?? 'GET'} ${url.pathname} ${init?.body ?? ''}`.trim());
    if (url.pathname === '/api/v1/me/notifications') {
      return respond({ data: list, nextCursor: null });
    }
    if (url.pathname === '/api/v1/me/notifications/unread-count') {
      return respond({ count: list.filter((n) => !n.readAt).length });
    }
    if (url.pathname === '/api/v1/me/notifications/read') {
      const body = JSON.parse(init?.body ?? '{}') as { ids?: string[]; all?: boolean };
      for (const n of list) {
        if (body.all || body.ids?.includes(n.id)) n.readAt = '2026-11-21T10:00:00.000Z';
      }
      return respond(null, 204);
    }
    return respond(
      { error: { code: 'NOT_FOUND', message: 'x', details: [], requestId: 't' } },
      404,
    );
  }) as unknown as typeof fetch;
  return calls;
}

async function renderCard() {
  await renderWithIntl(
    <QueryClientProvider client={new QueryClient()}>
      <SessionProvider
        gateway={gateway}
        fetchMe={async () => ({ mfa: { required: false, aal: 'aal1' } })}
      >
        <NotificationsCard />
      </SessionProvider>
    </QueryClientProvider>,
  );
}

describe('notificações no perfil', () => {
  it('sem notificações: diz que não há', async () => {
    mockApi(true);
    await renderCard();
    expect(await screen.findByText('Ainda não tem notificações.')).toBeTruthy();
    expect(screen.getByText('Tudo lido.')).toBeTruthy();
  });

  it('mostra o texto traduzido e as por ler; tocar marca como lida e abre a proposta', async () => {
    const calls = mockApi();
    await renderCard();
    expect(await screen.findByText('1 por ler')).toBeTruthy();
    expect(
      screen.getByText(
        'O seu comentário em «Água potável» foi ocultado pela moderação. Motivo: Spam ou publicidade.',
      ),
    ).toBeTruthy();

    await fireEvent.press(
      screen.getByRole('button', {
        name: 'Por ler: Ana respondeu ao seu comentário em «Água potável».',
      }),
    );
    await waitFor(() =>
      expect(calls).toContain(`POST /api/v1/me/notifications/read {"ids":["${REPLY}"]}`),
    );
    expect(mockPush).toHaveBeenCalledWith('/propostas/agua-potavel');
    expect(await screen.findByText('Tudo lido.')).toBeTruthy();
  });

  it('marcar todas como lidas', async () => {
    const calls = mockApi();
    await renderCard();
    await fireEvent.press(await screen.findByRole('button', { name: 'Marcar todas como lidas' }));
    await waitFor(() => expect(calls).toContain('POST /api/v1/me/notifications/read {"all":true}'));
    expect(await screen.findByText('Tudo lido.')).toBeTruthy();
  });
});
