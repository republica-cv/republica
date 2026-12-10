import type { NativeAuthGateway } from '@republica/auth/native';
import type { KeyValueStore } from '@republica/offline';
import type { Chapter, ChapterDetail, Community, TerritorySummary } from '@republica/validation';
import { describe, expect, it, jest } from '@jest/globals';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, screen } from '@testing-library/react-native';
import type { ReactElement } from 'react';
import { Linking, Text } from 'react-native';
import { ChapterView, CommunitiesByCountry, IslandList } from '@/components/territory';
import { SessionProvider } from '@/lib/session';
import { useChapter, useTerritory } from '@/lib/territory';
import { renderWithIntl } from '@/test-utils';

const mockPush = jest.fn();
jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockPush, replace: jest.fn(), back: jest.fn() }),
}));
jest.mock('@/lib/config', () => ({
  config: { apiUrl: 'http://api.test', webUrl: 'https://republica.cv' },
}));

const summary: TerritorySummary = {
  regions: [
    {
      slug: 'santiago',
      name: 'Santiago',
      chapters: 1,
      municipalities: [
        { slug: 'praia', name: 'Praia', chapters: 1 },
        { slug: 'tarrafal', name: 'Tarrafal', chapters: 0 },
      ],
    },
    {
      slug: 'sal',
      name: 'Sal',
      chapters: 0,
      municipalities: [{ slug: 'sal', name: 'Sal', chapters: 0 }],
    },
  ],
  diaspora: { communities: 2, countries: ['PT', 'US'] },
};

const chapter: Chapter = {
  id: '00000000-0000-4000-8000-0000000000c1',
  slug: 'nucleo-da-praia',
  name: '[DEMO] Núcleo da Praia',
  description: '[DEMO] Núcleo de teste.',
  email: 'praia.demo@example.org',
  functions: ['Coordenação', 'Comunicação'],
  municipality: { slug: 'praia', name: 'Praia' },
  region: { slug: 'santiago', name: 'Santiago' },
  publishedAt: '2026-11-20T10:00:00.000Z',
  isDemo: true,
};

const detail: ChapterDetail = {
  ...chapter,
  events: [
    {
      slug: 'encontro-na-praia',
      title: '[DEMO] Encontro na Praia',
      startsAt: '2027-01-15T19:00:00.000Z',
      timeZone: 'Atlantic/Cape_Verde',
    },
  ],
  proposals: [{ slug: 'agua', title: '[DEMO] Proposta sobre a água' }],
  opportunities: [],
};

const community = (over: Partial<Community>): Community => ({
  id: '00000000-0000-4000-8000-0000000000d1',
  slug: 'comunidade-em-portugal',
  country: 'PT',
  name: '[DEMO] Comunidade em Portugal',
  description: null,
  email: null,
  functions: ['Coordenação'],
  publishedAt: '2026-11-20T10:00:00.000Z',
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
  const routes: Record<string, unknown> = {
    '/api/v1/territory/summary': summary,
    '/api/v1/territory/chapters': { data: [chapter] },
    '/api/v1/territory/chapters/nucleo-da-praia': detail,
    '/api/v1/diaspora/communities': { data: [community({})] },
  };
  globalThis.fetch = jest.fn(async (input: unknown) => {
    if (state.offline) throw new TypeError('Network request failed');
    const body = routes[new URL(String(input)).pathname];
    return {
      ok: body !== undefined,
      status: body === undefined ? 404 : 200,
      headers: { get: () => null },
      json: async () =>
        body ?? { error: { code: 'NOT_FOUND', message: 'x', details: [], requestId: 't' } },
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
  const all = useTerritory(store);
  const one = useChapter('nucleo-da-praia', store);
  if (!all.data || !one.data) return <Text>{all.isError || one.isError ? 'erro' : '…'}</Text>;
  return (
    <Text>
      {all.data.data.chapters.length} {one.data.data.events.length}{' '}
      {all.data.offlineSince ? '(offline)' : '(online)'}
    </Text>
  );
}

const offlineClient = () => new QueryClient({ defaultOptions: { queries: { retry: false } } });

/** Território e Diáspora no telemóvel (entrega 3.3d). */
describe('Território no telemóvel', () => {
  it('o território fica no dispositivo; sem rede, o núcleo vê-se sem o que só existe com ligação', async () => {
    const api = mockApi();
    const store = memoryStore();
    await render(<Probe store={store} />);
    expect(await screen.findByText('1 1 (online)')).toBeTruthy();
    api.offline = true;
    await render(<Probe store={store} />, offlineClient());
    expect(await screen.findByText('1 0 (offline)')).toBeTruthy();
  });

  it('ilhas com o número de núcleos; tocar abre a ilha', async () => {
    mockApi();
    mockPush.mockClear();
    await render(<IslandList summary={summary} />);
    const santiago = screen.getByRole('link', { name: 'Santiago, 1 núcleo' });
    expect(screen.getByRole('link', { name: 'Sal, sem núcleos' })).toBeTruthy();
    await fireEvent.press(santiago);
    expect(mockPush).toHaveBeenCalledWith('/territorio/santiago');
  });

  it('núcleo: funções sem nomes, email do núcleo e eventos do concelho', async () => {
    mockApi();
    mockPush.mockClear();
    const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
    await render(<ChapterView chapter={detail} offlineSince={null} />);
    expect(screen.getByText('Coordenação')).toBeTruthy();
    expect(screen.getByText('Mostramos as funções, não as pessoas.')).toBeTruthy();
    await fireEvent.press(screen.getByRole('link', { name: 'praia.demo@example.org' }));
    expect(open).toHaveBeenCalledWith('mailto:praia.demo@example.org');
    await fireEvent.press(screen.getByRole('link', { name: /\[DEMO\] Encontro na Praia/ }));
    expect(mockPush).toHaveBeenCalledWith('/agora/eventos/encontro-na-praia');
    expect(screen.getByText('Não há oportunidades abertas.')).toBeTruthy();
  });

  it('diáspora por país (nome do país na língua de quem lê)', async () => {
    mockApi();
    await render(
      <CommunitiesByCountry
        communities={[
          community({}),
          community({
            id: '00000000-0000-4000-8000-0000000000d2',
            slug: 'comunidade-nos-eua',
            country: 'US',
            name: '[DEMO] Comunidade nos Estados Unidos',
          }),
        ]}
      />,
    );
    expect(await screen.findByRole('header', { name: 'Portugal' })).toBeTruthy();
    expect(screen.getByRole('header', { name: 'Estados Unidos' })).toBeTruthy();
  });
});
