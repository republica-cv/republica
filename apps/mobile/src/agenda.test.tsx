import type { NativeAuthGateway } from '@republica/auth/native';
import type { KeyValueStore } from '@republica/offline';
import type { AgendaEvent } from '@republica/validation';
import { describe, expect, it, jest } from '@jest/globals';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import type { ReactElement } from 'react';
import { Text } from 'react-native';
import { EventDetail } from '@/components/agenda';
import { NotificationsCard } from '@/components/notifications';
import { useMyEvents } from '@/lib/events';
import { SessionProvider } from '@/lib/session';
import { renderWithIntl } from '@/test-utils';

const mockPush = jest.fn();
jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockPush, replace: jest.fn(), back: jest.fn() }),
}));

const ok = <T,>(data: T) => ({ ok: true as const, data });

/** Sessão já aberta (inscrever-se exige sessão). */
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

const ID = '00000000-0000-4000-8000-0000000000f1';

function event(registered = false): AgendaEvent {
  return {
    id: ID,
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
    registered: registered ? 1 : 0,
    spotsLeft: registered ? 29 : 30,
    organization: null,
    audience: 'everyone',
    visibility: 'public',
    registrationClosesAt: null,
    registration: 'open',
    status: 'published',
    cancelReason: null,
    cancelledAt: null,
    isDemo: false,
    me: { registered, eligible: true, reason: null },
  };
}

function memoryStore(): KeyValueStore {
  const data = new Map<string, string>();
  return {
    getItem: async (k) => data.get(k) ?? null,
    setItem: async (k, v) => void data.set(k, v),
    removeItem: async (k) => void data.delete(k),
  };
}

/** API simulada: sem rede quando `offline`; regista os pedidos. */
function mockApi() {
  const state = { offline: false, registered: false, calls: [] as string[] };
  const respond = (body: unknown, status = 200) => ({
    ok: status < 400,
    status,
    headers: { get: () => null },
    json: async () => body,
  });
  globalThis.fetch = jest.fn(async (input: unknown, init?: { method?: string }) => {
    if (state.offline) throw new TypeError('Network request failed');
    const url = new URL(String(input));
    const method = init?.method ?? 'GET';
    state.calls.push(`${method} ${url.pathname}`);
    if (url.pathname === `/api/v1/me/events/${ID}/registration`) {
      state.registered = method === 'PUT';
      return respond({
        registered: state.registered,
        registeredCount: state.registered ? 1 : 0,
        spotsLeft: state.registered ? 29 : 30,
      });
    }
    if (url.pathname === '/api/v1/me/events') {
      return respond({ data: state.registered ? [event(true)] : [], nextCursor: null });
    }
    if (url.pathname === '/api/v1/me/notifications') {
      return respond({
        data: [
          {
            id: '00000000-0000-4000-8000-0000000000e7',
            category: 'events',
            type: 'event.updated',
            data: { eventSlug: 'encontro-praia', eventTitle: 'Encontro na Praia' },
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
  return state;
}

/** Mostra os meus eventos (com a cópia local) como texto, para o teste ler. */
function MyEventsProbe({ store }: { store: KeyValueStore }) {
  const mine = useMyEvents(store);
  if (!mine.data) return <Text>{mine.isError ? 'erro' : 'a carregar'}</Text>;
  return (
    <Text>
      {mine.data.data.map((e) => e.title).join(', ')}
      {mine.data.offlineSince ? ' (offline)' : ' (online)'}
    </Text>
  );
}

async function renderWithSession(ui: ReactElement, client = new QueryClient()) {
  await renderWithIntl(
    <QueryClientProvider client={client}>
      <SessionProvider
        gateway={gateway}
        fetchMe={async () => ({ mfa: { required: false, aal: 'aal1' } })}
      >
        {ui}
      </SessionProvider>
    </QueryClientProvider>,
  );
}

describe('agenda no telemóvel', () => {
  it('inscrever-me: pedido certo, "Está inscrito" e adicionar ao calendário', async () => {
    const api = mockApi();
    await renderWithSession(<EventDetail event={event()} />);
    await fireEvent.press(screen.getByRole('button', { name: 'Inscrever-me' }));
    await waitFor(() => expect(api.calls).toContain(`PUT /api/v1/me/events/${ID}/registration`));
    expect(await screen.findByText('Inscrição feita. Até lá!')).toBeTruthy();
    expect(screen.getByText('Está inscrito neste evento.')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Adicionar ao calendário' })).toBeTruthy();
  });

  it('os meus eventos ficam no dispositivo e veem-se sem rede', async () => {
    const api = mockApi();
    api.registered = true;
    const store = memoryStore();
    const online = new QueryClient();
    await renderWithSession(<MyEventsProbe store={store} />, online);
    expect(await screen.findByText('Encontro na Praia (online)')).toBeTruthy();

    // Sem rede (outra abertura da app): a lista vem da cópia local, com o aviso.
    api.offline = true;
    await renderWithSession(
      <MyEventsProbe store={store} />,
      new QueryClient({ defaultOptions: { queries: { retry: false } } }),
    );
    expect(await screen.findByText('Encontro na Praia (offline)')).toBeTruthy();
  });

  it('o aviso de mudança de um evento abre o evento na app', async () => {
    mockApi();
    await renderWithSession(<NotificationsCard />);
    await fireEvent.press(
      await screen.findByRole('button', {
        name: 'Por ler: A hora ou o local do evento «Encontro na Praia», em que se inscreveu, mudou. Confirme os detalhes.',
      }),
    );
    await waitFor(() => expect(mockPush).toHaveBeenCalledWith('/agora/eventos/encontro-praia'));
  });
});
