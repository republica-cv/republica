import type { NativeAuthGateway } from '@republica/auth/native';
import type { KeyValueStore } from '@republica/offline';
import type { Consultation } from '@republica/validation';
import { describe, expect, it, jest } from '@jest/globals';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { View } from 'react-native';
import { ConsultationDetail, ConsultationsScreen } from '@/components/consultations';
import { ConsultationAnswersProvider } from '@/lib/consultations';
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

const ID = '00000000-0000-4000-8000-0000000000c1';
const Q_CHOICE = '00000000-0000-4000-8000-0000000000a1';
const Q_SCALE = '00000000-0000-4000-8000-0000000000a2';
const Q_TEXT = '00000000-0000-4000-8000-0000000000a3';
const OPTION_YES = '00000000-0000-4000-8000-0000000000b1';

function consultation(participated = false): Consultation {
  return {
    id: ID,
    title: 'Consulta sobre a proposta',
    description: null,
    proposal: null,
    organization: null,
    audience: 'everyone',
    visibility: 'public',
    scope: 'national',
    territory: null,
    resultsVisibility: 'after_close',
    questions: [
      {
        id: Q_CHOICE,
        kind: 'single_choice',
        prompt: 'Concorda?',
        required: true,
        maxChoices: 1,
        scaleMinLabel: null,
        scaleMaxLabel: null,
        options: [
          { id: OPTION_YES, label: 'Sim' },
          { id: '00000000-0000-4000-8000-0000000000b2', label: 'Não' },
        ],
      },
      {
        id: Q_SCALE,
        kind: 'scale',
        prompt: 'Prioridade?',
        required: true,
        maxChoices: 1,
        scaleMinLabel: 'Baixa',
        scaleMaxLabel: 'Alta',
        options: [],
      },
      {
        id: Q_TEXT,
        kind: 'text',
        prompt: 'Comentário',
        required: false,
        maxChoices: 1,
        scaleMinLabel: null,
        scaleMaxLabel: null,
        options: [],
      },
    ],
    phase: 'open',
    publishedAt: '2026-11-20T10:00:00.000Z',
    closesAt: '2026-12-20T19:00:00.000Z',
    participants: participated ? 1 : 0,
    results: null,
    me: { participated, eligible: true, reason: null },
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

/** API simulada: sem rede, ou com a consulta fechada entretanto. */
function mockApi() {
  const state = { offline: false, closed: false, posts: [] as string[] };
  const respond = (body: unknown, status = 200) => ({
    ok: status < 400,
    status,
    headers: { get: () => null },
    json: async () => body,
  });
  globalThis.fetch = jest.fn(async (input: unknown, init?: { method?: string; body?: string }) => {
    const url = new URL(String(input));
    if (url.pathname === '/api/v1/consultations') {
      return respond({ data: [], nextCursor: null });
    }
    if (url.pathname === `/api/v1/me/consultations/${ID}/answer` && init?.method === 'POST') {
      if (state.offline) throw new TypeError('Network request failed');
      if (state.closed) {
        return respond(
          {
            error: {
              code: 'CONFLICT',
              message: 'x',
              details: [{ path: 'consultation', issue: 'closed' }],
              requestId: 't',
            },
          },
          409,
        );
      }
      state.posts.push(init.body ?? '');
      return respond(consultation(true));
    }
    return respond(
      { error: { code: 'NOT_FOUND', message: 'x', details: [], requestId: 't' } },
      404,
    );
  }) as unknown as typeof fetch;
  return state;
}

async function renderDetail() {
  await renderWithIntl(
    <QueryClientProvider client={new QueryClient()}>
      <SessionProvider
        gateway={gateway}
        fetchMe={async () => ({ mfa: { required: false, aal: 'aal1' } })}
      >
        <ConsultationAnswersProvider store={memoryStore()}>
          <View>
            <ConsultationsScreen />
            <ConsultationDetail c={consultation()} />
          </View>
        </ConsultationAnswersProvider>
      </SessionProvider>
    </QueryClientProvider>,
  );
}

async function fill() {
  await fireEvent.press(await screen.findByRole('radio', { name: 'Sim' }));
  await fireEvent.press(screen.getByRole('radio', { name: '4 de 5' }));
}

describe('consultas no telemóvel', () => {
  it('obrigatórias em falta: assinaladas, sem envio; depois envia as respostas', async () => {
    const api = mockApi();
    await renderDetail();
    await fireEvent.press(await screen.findByRole('button', { name: 'Enviar respostas' }));
    expect(screen.getByText('Responda às perguntas assinaladas antes de enviar.')).toBeTruthy();
    expect(screen.getAllByText('Responda a esta pergunta.')).toHaveLength(2);
    expect(api.posts).toEqual([]);

    await fill();
    await fireEvent.changeText(screen.getByLabelText('3. Comentário (opcional)'), '  Boa ideia  ');
    await fireEvent.press(screen.getByRole('button', { name: 'Enviar respostas' }));
    await waitFor(() => expect(api.posts).toHaveLength(1));
    expect(JSON.parse(api.posts[0] ?? '{}')).toEqual({
      answers: [
        { questionId: Q_CHOICE, optionIds: [OPTION_YES] },
        { questionId: Q_SCALE, value: 4 },
        { questionId: Q_TEXT, text: 'Boa ideia' },
      ],
    });
    expect(await screen.findByText('Obrigado. As suas respostas foram registadas.')).toBeTruthy();
  });

  it('sem rede: as respostas ficam guardadas (com aviso) e seguem quando a rede volta', async () => {
    const api = mockApi();
    await renderDetail();
    api.offline = true;
    await fill();
    await fireEvent.press(screen.getByRole('button', { name: 'Enviar respostas' }));
    expect(
      await screen.findByText(
        'Sem ligação: as respostas ficaram guardadas neste dispositivo e são enviadas quando a rede voltar.',
      ),
    ).toBeTruthy();
    expect(screen.getByText('1 consulta por enviar')).toBeTruthy();
    expect(api.posts).toEqual([]);

    api.offline = false;
    const status = screen.getByRole('button', { name: /1 consulta por enviar/ });
    await waitFor(async () => {
      await fireEvent.press(status);
      expect(api.posts).toHaveLength(1);
    });
    expect(await screen.findByText('Obrigado. As suas respostas foram registadas.')).toBeTruthy();
  });

  it('fechou antes de as respostas chegarem: não contam e a pessoa é avisada', async () => {
    const api = mockApi();
    await renderDetail();
    api.closed = true;
    await fill();
    await fireEvent.press(screen.getByRole('button', { name: 'Enviar respostas' }));
    expect(
      await screen.findByText(
        'A consulta fechou antes de as suas respostas chegarem. Não foram contadas.',
      ),
    ).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Enviar respostas' })).toBeNull();
  });
});
