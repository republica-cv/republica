import type { NativeAuthGateway } from '@republica/auth/native';
import type { KeyValueStore } from '@republica/offline';
import type { FinanceEntry, FinanceSummary } from '@republica/validation';
import { describe, expect, it, jest } from '@jest/globals';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { screen } from '@testing-library/react-native';
import type { ReactElement } from 'react';
import { Text } from 'react-native';
import { TransparencySummary } from '@/components/transparency';
import { useFinanceSummary } from '@/lib/finance';
import { SessionProvider } from '@/lib/session';
import { renderWithIntl } from '@/test-utils';

const months = Array.from({ length: 12 }, (_, i) => ({
  month: String(i + 1).padStart(2, '0'),
  revenue: '0.00',
  expense: '0.00',
  donation: '0.00',
}));

const summary: FinanceSummary = {
  year: 2026,
  currency: 'CVE',
  years: [2026],
  totals: { revenue: '45000.00', expense: '38200.00', donation: '35000.00', contract: '0.00' },
  months,
  byCategory: [
    { kind: 'expense', category: 'rent', total: '30000.00' },
    { kind: 'expense', category: 'travel', total: '8200.00' },
  ],
  donations: {
    person: { count: 1, total: '10000.00' },
    organization: { count: 1, total: '25000.00' },
    anonymous: { count: 0, total: '0.00' },
  },
  suppliers: [{ name: '[DEMO] Imobiliária', total: '30000.00', count: 1 }],
};

const entry = (over: Partial<FinanceEntry>): FinanceEntry => ({
  id: '00000000-0000-4000-8000-0000000000f1',
  kind: 'expense',
  category: 'travel',
  date: '2026-03-08',
  amount: '8200.00',
  currency: 'CVE',
  counterparty: { kind: 'person', name: null },
  paymentMethod: 'bank',
  description: '[DEMO] Deslocação',
  document: null,
  status: 'published',
  voidReason: null,
  voidedAt: null,
  publishedAt: '2026-03-09T10:00:00.000Z',
  isDemo: true,
  ...over,
});

function memoryStore(): KeyValueStore {
  const data = new Map<string, string>();
  return {
    getItem: async (k) => data.get(k) ?? null,
    setItem: async (k, v) => void data.set(k, v),
    removeItem: async (k) => void data.delete(k),
  };
}

function mockApi() {
  const state = { offline: false };
  globalThis.fetch = jest.fn(async (input: unknown) => {
    if (state.offline) throw new TypeError('Network request failed');
    const url = new URL(String(input));
    const ok = url.pathname === '/api/v1/finance/summary';
    return {
      ok,
      status: ok ? 200 : 404,
      headers: { get: () => null },
      json: async () =>
        ok ? summary : { error: { code: 'NOT_FOUND', message: 'x', details: [], requestId: 't' } },
    };
  }) as unknown as typeof fetch;
  return state;
}

const ok = <T,>(data: T) => ({ ok: true as const, data });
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

function Probe({ store }: { store: KeyValueStore }) {
  const s = useFinanceSummary(store);
  if (!s.data) return <Text>{s.isError ? 'erro' : '…'}</Text>;
  return (
    <Text>
      {s.data.data.year} {s.data.offlineSince ? '(offline)' : '(online)'}
    </Text>
  );
}

describe('Transparência no telemóvel', () => {
  it('o resumo do ano fica no dispositivo e vê-se sem rede', async () => {
    const api = mockApi();
    const store = memoryStore();
    await render(<Probe store={store} />);
    expect(await screen.findByText('2026 (online)')).toBeTruthy();
    api.offline = true;
    await render(
      <Probe store={store} />,
      new QueryClient({ defaultOptions: { queries: { retry: false } } }),
    );
    expect(await screen.findByText('2026 (offline)')).toBeTruthy();
  });

  it('totais, categorias legíveis e nunca nomes de doadores ou pessoas', async () => {
    mockApi();
    await render(
      <TransparencySummary
        summary={summary}
        offlineSince={null}
        latest={[
          entry({}),
          entry({
            id: '00000000-0000-4000-8000-0000000000f2',
            kind: 'donation',
            category: null,
            counterparty: { kind: 'organization', name: null },
            description: '[DEMO] Doação',
            status: 'voided',
            voidReason: 'Duplicada',
          }),
        ]}
      />,
    );
    expect(screen.getByText(/38\s200,00\sCVE/)).toBeTruthy();
    expect(screen.getByLabelText(/^Renda: 30\s000,00\sCVE$/)).toBeTruthy();
    expect(screen.getByText('Quem: Pessoa singular')).toBeTruthy();
    expect(screen.getByText('Quem: Empresa ou instituição')).toBeTruthy();
    expect(screen.getByText('Anulada: Duplicada')).toBeTruthy();
  });
});
