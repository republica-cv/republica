import type { NativeAuthGateway } from '@republica/auth/native';
import type { Opportunity } from '@republica/validation';
import { describe, expect, it, jest } from '@jest/globals';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import type { ReactElement } from 'react';
import { NotificationsCard } from '@/components/notifications';
import { OpportunityDetail } from '@/components/volunteering';
import { SessionProvider } from '@/lib/session';
import { renderWithIntl } from '@/test-utils';

const mockPush = jest.fn();
jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockPush, replace: jest.fn(), back: jest.fn() }),
}));

const ok = <T,>(data: T) => ({ ok: true as const, data });

/** Sessão já aberta (candidatar-se exige sessão). */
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

const ID = '00000000-0000-4000-8000-0000000000a9';

const opportunity: Opportunity = {
  id: ID,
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
  me: { status: null },
};

function mockApi() {
  const posts: string[] = [];
  const respond = (body: unknown, status = 200) => ({
    ok: status < 400,
    status,
    headers: { get: () => null },
    json: async () => body,
  });
  globalThis.fetch = jest.fn(async (input: unknown, init?: { method?: string; body?: string }) => {
    const url = new URL(String(input));
    if (url.pathname === '/api/v1/me/volunteer/applications' && init?.method === 'POST') {
      posts.push(init.body ?? '');
      return respond(
        {
          opportunity: {
            id: ID,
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
    if (url.pathname === '/api/v1/me/notifications') {
      return respond({
        data: [
          {
            id: '00000000-0000-4000-8000-0000000000e5',
            category: 'volunteering',
            type: 'volunteer.match',
            data: { opportunitySlug: 'fotografia-praia', opportunityTitle: 'Fotografia na Praia' },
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
  return posts;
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

describe('voluntariado no telemóvel', () => {
  it('candidatura só com consentimento; depois mostra o estado', async () => {
    const posts = mockApi();
    await renderWithSession(<OpportunityDetail opportunity={opportunity} />);
    await fireEvent.press(screen.getByRole('button', { name: 'Enviar candidatura' }));
    expect(screen.getByText('Para se candidatar, aceite partilhar o contacto.')).toBeTruthy();
    expect(posts).toEqual([]);

    await fireEvent.press(
      screen.getByRole('checkbox', {
        name: 'Aceito partilhar o meu nome, email e concelho com quem gere esta oportunidade.',
      }),
    );
    await fireEvent.press(screen.getByRole('button', { name: 'Enviar candidatura' }));
    await waitFor(() => expect(posts).toHaveLength(1));
    expect(JSON.parse(posts[0] ?? '{}')).toEqual({ opportunityId: ID, consent: true });
    expect(await screen.findByText('Estado da sua candidatura: Pendente')).toBeTruthy();
  });

  it('o aviso de uma oportunidade compatível abre a oportunidade na app', async () => {
    mockApi();
    await renderWithSession(<NotificationsCard />);
    await fireEvent.press(
      await screen.findByRole('button', {
        name: 'Por ler: Há uma oportunidade de voluntariado que combina consigo: «Fotografia na Praia».',
      }),
    );
    await waitFor(() =>
      expect(mockPush).toHaveBeenCalledWith('/agora/voluntariado/fotografia-praia'),
    );
  });
});
