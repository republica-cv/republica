import type { NativeAuthGateway } from '@republica/auth/native';
import type { KeyValueStore } from '@republica/offline';
import type { Indicator } from '@republica/validation';
import { describe, expect, it, jest } from '@jest/globals';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, screen } from '@testing-library/react-native';
import type { ReactElement } from 'react';
import { Linking, Text } from 'react-native';
import { IndicatorDetail } from '@/components/observatory';
import { useIndicator, useIndicators } from '@/lib/indicators';
import { SessionProvider } from '@/lib/session';
import { renderWithIntl } from '@/test-utils';

jest.mock('expo-router', () => ({
  useRouter: () => ({ push: jest.fn(), replace: jest.fn(), back: jest.fn() }),
}));

const indicator: Indicator = {
  id: '00000000-0000-4000-8000-0000000000b1',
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
  valuesCount: 3,
  updatedAt: '2026-12-01T10:00:00.000Z',
  publishedAt: '2026-12-01T10:00:00.000Z',
  isDemo: true,
  values: [
    { period: '2021', value: 14.5, note: null },
    { period: '2022', value: 13, note: null },
    { period: '2023', value: 12.3, note: 'provisório' },
  ],
};
/** Na lista: sem o histórico. */
const summary = Object.fromEntries(Object.entries(indicator).filter(([k]) => k !== 'values'));

function memoryStore(): KeyValueStore {
  const data = new Map<string, string>();
  return {
    getItem: async (k) => data.get(k) ?? null,
    setItem: async (k, v) => void data.set(k, v),
    removeItem: async (k) => void data.delete(k),
  };
}

/** API simulada: sem rede quando `offline`. */
function mockApi() {
  const state = { offline: false };
  const respond = (body: unknown, status = 200) => ({
    ok: status < 400,
    status,
    headers: { get: () => null },
    json: async () => body,
  });
  globalThis.fetch = jest.fn(async (input: unknown) => {
    if (state.offline) throw new TypeError('Network request failed');
    const url = new URL(String(input));
    if (url.pathname === '/api/v1/indicators') return respond({ data: [summary] });
    if (url.pathname === `/api/v1/indicators/${indicator.slug}`) return respond(indicator);
    return respond(
      { error: { code: 'NOT_FOUND', message: 'x', details: [], requestId: 't' } },
      404,
    );
  }) as unknown as typeof fetch;
  return state;
}

function Probe({ store }: { store: KeyValueStore }) {
  const list = useIndicators(store);
  const one = useIndicator(indicator.slug, store);
  if (!list.data || !one.data) return <Text>{list.isError || one.isError ? 'erro' : '…'}</Text>;
  return (
    <Text>
      {list.data.data.map((i) => i.title).join(', ')} / {one.data.data.values.length} valores
      {list.data.offlineSince && one.data.offlineSince ? ' (offline)' : ' (online)'}
    </Text>
  );
}

const ok = <T,>(data: T) => ({ ok: true as const, data });

/** Sem sessão: o Observatório é público. */
const gateway = {
  signInWithPassword: jest.fn(async () => ok(undefined)),
  signOut: jest.fn(async () => undefined),
  getAccessToken: jest.fn(async () => null),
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

async function render(ui: ReactElement, client = new QueryClient()) {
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

describe('Observatório no telemóvel', () => {
  it('a lista e o indicador aberto ficam no dispositivo e veem-se sem rede', async () => {
    const api = mockApi();
    const store = memoryStore();
    await render(<Probe store={store} />);
    expect(await screen.findByText('[DEMO] Taxa de desemprego / 3 valores (online)')).toBeTruthy();

    // Outra abertura da app, sem rede: vem tudo da cópia local.
    api.offline = true;
    await render(
      <Probe store={store} />,
      new QueryClient({ defaultOptions: { queries: { retry: false } } }),
    );
    expect(await screen.findByText('[DEMO] Taxa de desemprego / 3 valores (offline)')).toBeTruthy();
  });

  it('valor, variação neutra, valores legíveis pelo leitor de ecrã e a fonte', async () => {
    mockApi();
    const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
    await render(<IndicatorDetail indicator={indicator} offlineSince="2026-12-05T10:00:00.000Z" />);
    // No destaque e na lista de valores.
    expect(screen.getAllByText('12,3%')).toHaveLength(2);
    expect(screen.getByText('Menos 0,7 p.p. face a 2022')).toBeTruthy();
    expect(screen.getByLabelText('2023: 12,3% (provisório)')).toBeTruthy();
    expect(screen.getByLabelText('2021: 14,5%')).toBeTruthy();
    expect(screen.getByText(/Sem ligação: a mostrar os valores guardados/)).toBeTruthy();
    await fireEvent.press(
      screen.getByRole('link', { name: '[DEMO] Fonte (abre o site da fonte)' }),
    );
    expect(open).toHaveBeenCalledWith('https://example.org/fonte');
  });
});
