import type { NativeAuthGateway } from '@republica/auth/native';
import { describe, expect, it, jest } from '@jest/globals';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { EndorseButton } from '@/components/endorse';
import { SessionProvider } from '@/lib/session';
import { renderWithIntl } from '@/test-utils';

jest.mock('expo-router', () => ({ useRouter: () => ({ push: jest.fn() }) }));

const ok = <T,>(data: T) => ({ ok: true as const, data });
const PROPOSAL = '00000000-0000-4000-8000-0000000000aa';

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

/** API simulada: estado inicial (não apoiada, 3 apoios); PUT pode falhar sem rede. */
function mockApi({ offline = false } = {}) {
  const calls: string[] = [];
  const respond = (body: unknown) => ({
    ok: true,
    status: 200,
    headers: { get: () => null },
    json: async () => body,
  });
  globalThis.fetch = jest.fn(async (input: unknown, init?: { method?: string }) => {
    const method = init?.method ?? 'GET';
    calls.push(`${method} ${new URL(String(input)).pathname}`);
    if (method === 'PUT') {
      if (offline) throw new TypeError('Network request failed');
      return respond({ endorsed: true, supportCount: 4 });
    }
    return respond({ endorsed: false, supportCount: 3 });
  }) as unknown as typeof fetch;
  return calls;
}

async function renderButton() {
  await renderWithIntl(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <SessionProvider
        gateway={gateway}
        fetchMe={async () => ({ mfa: { required: false, aal: 'aal1' } })}
      >
        <EndorseButton proposalId={PROPOSAL} initialCount={2} />
      </SessionProvider>
    </QueryClientProvider>,
  );
}

describe('apoiar', () => {
  it('estado da API, apoiar e a contagem sobe', async () => {
    const calls = mockApi();
    await renderButton();
    expect(await screen.findByText('3 apoios')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Apoiar' }));
    expect(await screen.findByRole('button', { name: 'Apoiada', selected: true })).toBeTruthy();
    expect(await screen.findByText('4 apoios')).toBeTruthy();
    await waitFor(() =>
      expect(calls).toContain(`PUT /api/v1/me/endorsements/proposals/${PROPOSAL}`),
    );
  });

  it('sem rede: volta atrás e avisa', async () => {
    mockApi({ offline: true });
    await renderButton();
    expect(await screen.findByText('3 apoios')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Apoiar' }));
    expect(
      await screen.findByText('Não foi possível registar o apoio. Tente de novo.'),
    ).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Apoiar' })).toBeTruthy();
    expect(screen.getByText('3 apoios')).toBeTruthy();
  });
});
