import type { NativeAuthGateway } from '@republica/auth/native';
import { describe, expect, it, jest } from '@jest/globals';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { MembershipCard } from '@/components/membership';
import { SessionProvider } from '@/lib/session';
import { renderWithIntl } from '@/test-utils';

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

const membership = (onboarding: string[], status = 'approved') => ({
  status,
  territory: {
    municipality: { id: '00000000-0000-4000-9000-000000000901', slug: 'praia', name: 'Praia' },
    diasporaCountry: null,
  },
  requestedAt: '2026-11-10T10:00:00.000Z',
  decidedAt: '2026-11-12T10:00:00.000Z',
  decisionNote: null,
  onboarding,
});

function mockApi(initial: ReturnType<typeof membership> | null) {
  const calls: string[] = [];
  let current = initial;
  const respond = (body: unknown, status = 200) => ({
    ok: status < 400,
    status,
    headers: { get: () => null },
    json: async () => body,
  });
  globalThis.fetch = jest.fn(async (input: unknown, init?: { method?: string; body?: string }) => {
    const url = new URL(String(input));
    calls.push(`${init?.method ?? 'GET'} ${url.pathname} ${init?.body ?? ''}`.trim());
    if (url.pathname === '/api/v1/me/membership') return respond({ membership: current });
    if (url.pathname === '/api/v1/me/membership/onboarding' && current) {
      const { step } = JSON.parse(init?.body ?? '{}') as { step: string };
      current = membership([...current.onboarding, step]);
      return respond(current);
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
        <MembershipCard />
      </SessionProvider>
    </QueryClientProvider>,
  );
}

describe('adesão no perfil', () => {
  it('sem pedido: convite para pedir na web', async () => {
    mockApi(null);
    await renderCard();
    expect(await screen.findByText('Ainda não é membro.')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Ser membro' })).toBeTruthy();
  });

  it('acolhimento começado na web continua aqui (guardado na API)', async () => {
    const calls = mockApi(membership(['welcome']));
    await renderCard();
    expect(await screen.findByText('1 de 4 passos feitos')).toBeTruthy();
    expect(screen.getAllByLabelText('Feito')).toHaveLength(1);

    const [first] = screen.getAllByRole('button', { name: 'Marcar como feito' });
    if (!first) throw new Error('falta o botão');
    await fireEvent.press(first);
    expect(await screen.findByText('2 de 4 passos feitos')).toBeTruthy();
    await waitFor(() =>
      expect(calls).toContain('PATCH /api/v1/me/membership/onboarding {"step":"profile"}'),
    );
  });
});
