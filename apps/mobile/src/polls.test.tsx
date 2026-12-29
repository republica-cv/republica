import type { NativeAuthGateway } from '@republica/auth/native';
import type { KeyValueStore } from '@republica/offline';
import { describe, expect, it, jest } from '@jest/globals';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, screen, waitFor, within } from '@testing-library/react-native';
import { PollsScreen } from '@/components/polls';
import { PollAnswersProvider } from '@/lib/polls';
import { SessionProvider } from '@/lib/session';
import { renderWithIntl } from '@/test-utils';

jest.mock('expo-router', () => ({ useRouter: () => ({ push: jest.fn() }) }));

const ok = <T,>(data: T) => ({ ok: true as const, data });

/** Sessão já aberta (responder exige sessão). */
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

const OPEN = '00000000-0000-4000-8000-0000000000f1';
const CLOSING = '00000000-0000-4000-8000-0000000000f2';
const option = (poll: string, n: number) => `${poll.slice(0, -2)}${n}${poll.slice(-1)}`;

function poll(id: string, question: string, participated = false) {
  return {
    id,
    question,
    description: null,
    organization: null,
    audience: 'everyone',
    visibility: 'public',
    resultsVisibility: 'after_close',
    maxChoices: 1,
    options: [
      { id: option(id, 1), label: 'Manhã' },
      { id: option(id, 2), label: 'Noite' },
    ],
    phase: 'open',
    publishedAt: '2026-11-20T10:00:00.000Z',
    closesAt: '2026-12-20T19:00:00.000Z',
    participants: participated ? 1 : 0,
    results: null,
    me: { participated, eligible: true },
  };
}

function memoryStore(): KeyValueStore & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return {
    data,
    getItem: async (k) => data.get(k) ?? null,
    setItem: async (k, v) => void data.set(k, v),
    removeItem: async (k) => void data.delete(k),
  };
}

/** API simulada: pode estar sem rede; a segunda sondagem fecha antes de a resposta chegar. */
function mockApi() {
  const state = { offline: false, answered: new Set<string>(), posts: [] as string[] };
  const respond = (body: unknown, status = 200) => ({
    ok: status < 400,
    status,
    headers: { get: () => null },
    json: async () => body,
  });
  globalThis.fetch = jest.fn(async (input: unknown, init?: { method?: string; body?: string }) => {
    const url = new URL(String(input));
    if (url.pathname === '/api/v1/polls') {
      return respond({
        data: [
          poll(OPEN, 'Em que horário prefere?', state.answered.has(OPEN)),
          poll(CLOSING, 'Sondagem a fechar'),
        ],
        nextCursor: null,
      });
    }
    const answer = /^\/api\/v1\/me\/polls\/([0-9a-f-]+)\/answer$/.exec(url.pathname);
    if (answer && init?.method === 'POST') {
      if (state.offline) throw new TypeError('Network request failed');
      const id = answer[1] ?? '';
      state.posts.push(`${id} ${init.body ?? ''}`);
      if (id === CLOSING) {
        return respond(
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
      return respond(poll(id, 'Em que horário prefere?', true));
    }
    return respond(
      { error: { code: 'NOT_FOUND', message: 'x', details: [], requestId: 't' } },
      404,
    );
  }) as unknown as typeof fetch;
  return state;
}

async function renderScreen(store: KeyValueStore) {
  await renderWithIntl(
    <QueryClientProvider client={new QueryClient()}>
      <SessionProvider
        gateway={gateway}
        fetchMe={async () => ({ mfa: { required: false, aal: 'aal1' } })}
      >
        <PollAnswersProvider store={store}>
          <PollsScreen />
        </PollAnswersProvider>
      </SessionProvider>
    </QueryClientProvider>,
  );
}

/** A sondagem aberta (a outra tem as mesmas opções). */
const card = () => within(screen.getByLabelText('Em que horário prefere?'));
/** O n-ésimo elemento (a sondagem aberta é a primeira, a que fecha é a segunda). */
function nth<T>(items: T[], index: number): T {
  const item = items[index];
  if (item === undefined) throw new Error(`Sem o elemento ${index}`);
  return item;
}

describe('sondagens no telemóvel', () => {
  it('responder com rede: envia, agradece e não deixa responder outra vez', async () => {
    const api = mockApi();
    const store = memoryStore();
    await renderScreen(store);
    await screen.findByLabelText('Em que horário prefere?');
    await fireEvent.press(card().getByRole('radio', { name: 'Noite' }));
    expect(card().getByRole('radio', { name: 'Noite' }).props.accessibilityState).toMatchObject({
      checked: true,
    });
    await fireEvent.press(nth(screen.getAllByRole('button', { name: 'Responder' }), 0));
    await waitFor(() =>
      expect(api.posts).toEqual([`${OPEN} {"optionIds":["${option(OPEN, 2)}"]}`]),
    );
    expect(await screen.findByText('Obrigado. A sua resposta foi registada.')).toBeTruthy();
    await waitFor(() =>
      expect(screen.getAllByRole('button', { name: 'Responder' })).toHaveLength(1),
    );
    // Depois de enviada, as opções escolhidas não ficam no dispositivo.
    expect([...store.data.values()].join()).not.toContain(option(OPEN, 2));
  });

  it('sem rede: a resposta fica guardada (com aviso) e é enviada quando a rede volta', async () => {
    const api = mockApi();
    const store = memoryStore();
    await renderScreen(store);
    api.offline = true;
    await screen.findByLabelText('Em que horário prefere?');
    await fireEvent.press(card().getByRole('radio', { name: 'Manhã' }));
    await fireEvent.press(nth(screen.getAllByRole('button', { name: 'Responder' }), 0));
    expect(
      await screen.findByText(
        'Sem ligação: a resposta ficou guardada neste dispositivo e é enviada quando a rede voltar.',
      ),
    ).toBeTruthy();
    expect(screen.getByText('1 resposta por enviar')).toBeTruthy();
    expect(api.posts).toEqual([]);

    // A rede volta: tocar no estado da fila tenta já (a app também o faz sozinha).
    api.offline = false;
    const status = screen.getByRole('button', { name: /1 resposta por enviar/ });
    await waitFor(async () => {
      await fireEvent.press(status);
      expect(api.posts).toHaveLength(1);
    });
    expect(await screen.findByText('Obrigado. A sua resposta foi registada.')).toBeTruthy();
    expect(screen.queryByText('1 resposta por enviar')).toBeNull();
  });

  it('fechou antes de a resposta chegar: não conta e a pessoa é avisada', async () => {
    mockApi();
    await renderScreen(memoryStore());
    const radios = await screen.findAllByRole('radio', { name: 'Manhã' });
    await fireEvent.press(nth(radios, 1));
    await fireEvent.press(nth(screen.getAllByRole('button', { name: 'Responder' }), 1));
    expect(
      await screen.findByText(
        'A sondagem fechou antes de a sua resposta chegar. A resposta não foi contada.',
      ),
    ).toBeTruthy();
  });
});
