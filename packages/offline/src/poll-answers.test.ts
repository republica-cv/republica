import { ApiClientError } from '@republica/api-client';
import { describe, expect, it, vi } from 'vitest';
import {
  createConsultationAnswers,
  createPollAnswers,
  type ConsultationAnswerApi,
  type PollAnswerApi,
} from './poll-answers';
import type { KeyValueStore } from './saved-sync';

const POLL_A = '00000000-0000-4000-8000-0000000000a1';
const POLL_B = '00000000-0000-4000-8000-0000000000b1';
const OPTION = '00000000-0000-4000-8000-0000000000c1';

function memoryStore(): KeyValueStore & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return {
    data,
    getItem: async (k) => data.get(k) ?? null,
    setItem: async (k, v) => void data.set(k, v),
    removeItem: async (k) => void data.delete(k),
  };
}

const conflict = (issue: string) =>
  new ApiClientError('CONFLICT', 409, 'e2e', [{ path: 'poll', issue }]);

/** Servidor simulado: aceita uma resposta por sondagem; pode estar sem rede ou fechada. */
function fakeServer() {
  let offline = false;
  const closed = new Set<string>();
  const answered = new Map<string, string[]>();
  const api: PollAnswerApi = {
    answer: vi.fn(async (pollId: string, optionIds: string[]) => {
      if (offline) throw new ApiClientError('NETWORK_ERROR', 0);
      if (closed.has(pollId)) throw conflict('closed');
      if (answered.has(pollId)) throw conflict('already_answered');
      answered.set(pollId, optionIds);
      return null;
    }),
  };
  return { api, answered, closed, setOffline: (v: boolean) => (offline = v) };
}

describe('createPollAnswers', () => {
  it('com rede: envia logo e fica só o resultado (sem as opções no dispositivo)', async () => {
    const store = memoryStore();
    const server = fakeServer();
    const answers = createPollAnswers({ store, api: server.api });
    await answers.answer(POLL_A, [OPTION]);
    expect(server.answered.get(POLL_A)).toEqual([OPTION]);
    expect(answers.isPending(POLL_A)).toBe(false);
    expect(answers.outcome(POLL_A)).toBe('sent');
    expect(answers.status()).toEqual({ state: 'idle', pending: 0 });
    expect([...store.data.values()].join()).not.toContain(OPTION);
  });

  it('sem rede: fica na fila (também depois de reabrir a app) e segue quando a rede volta', async () => {
    const store = memoryStore();
    const server = fakeServer();
    let t = 1_000;
    const options = { store, api: server.api, now: () => t, random: () => 1 };
    server.setOffline(true);
    const answers = createPollAnswers(options);
    await answers.answer(POLL_A, [OPTION]);
    expect(answers.isPending(POLL_A)).toBe(true);
    expect(answers.status()).toEqual({ state: 'offline', pending: 1 });
    // Uma segunda resposta à mesma sondagem não entra enquanto a primeira espera.
    await answers.answer(POLL_A, ['outra']);

    // A app fecha e volta a abrir: a resposta continua à espera.
    const reopened = createPollAnswers(options);
    await reopened.ready;
    expect(reopened.isPending(POLL_A)).toBe(true);

    server.setOffline(false);
    await reopened.sync();
    // Ainda dentro da espera (2 s depois da primeira falha): não tenta.
    expect(server.answered.size).toBe(0);
    t += 2_000;
    await reopened.sync();
    expect(server.answered.get(POLL_A)).toEqual([OPTION]);
    expect(reopened.outcome(POLL_A)).toBe('sent');
    expect(reopened.status()).toEqual({ state: 'idle', pending: 0 });
  });

  it('fechou antes de a resposta chegar: não conta e a pessoa é avisada', async () => {
    const server = fakeServer();
    server.closed.add(POLL_A);
    const answers = createPollAnswers({ store: memoryStore(), api: server.api });
    await answers.answer(POLL_A, [OPTION]);
    expect(server.answered.size).toBe(0);
    expect(answers.outcome(POLL_A)).toBe('closed');
    expect(answers.isPending(POLL_A)).toBe(false);
  });

  it('por ordem: uma recusa não trava as seguintes; já respondida noutro dispositivo', async () => {
    const store = memoryStore();
    const server = fakeServer();
    let t = 0;
    server.setOffline(true);
    const answers = createPollAnswers({ store, api: server.api, now: () => t, random: () => 1 });
    await answers.answer(POLL_A, [OPTION]);
    await answers.answer(POLL_B, [OPTION]);
    expect(answers.status().pending).toBe(2);

    // Entretanto: A fechou; B já tinha sido respondida noutro dispositivo.
    server.closed.add(POLL_A);
    server.answered.set(POLL_B, ['noutro']);
    server.setOffline(false);
    t += 60_000;
    await answers.sync();
    expect(answers.outcome(POLL_A)).toBe('closed');
    expect(answers.outcome(POLL_B)).toBe('already_answered');
    expect(answers.status()).toEqual({ state: 'idle', pending: 0 });
  });

  it('erro do servidor (5xx) repete mais tarde; só membros é recusa definitiva', async () => {
    const api: PollAnswerApi = {
      answer: vi
        .fn()
        .mockRejectedValueOnce(new ApiClientError('INTERNAL_ERROR', 500))
        .mockRejectedValueOnce(
          new ApiClientError('FORBIDDEN', 403, 'x', [{ path: 'poll', issue: 'members_only' }]),
        ),
    };
    let t = 0;
    const answers = createPollAnswers({ store: memoryStore(), api, now: () => t, random: () => 1 });
    await answers.answer(POLL_A, [OPTION]);
    expect(answers.status()).toEqual({ state: 'error', pending: 1 });
    t += 2_000;
    await answers.sync();
    expect(answers.outcome(POLL_A)).toBe('members_only');
    expect(answers.status().pending).toBe(0);
  });

  it('sair da sessão apaga a fila e os resultados', async () => {
    const store = memoryStore();
    const server = fakeServer();
    server.setOffline(true);
    const answers = createPollAnswers({ store, api: server.api });
    await answers.answer(POLL_A, [OPTION]);
    await answers.clear();
    expect(answers.isPending(POLL_A)).toBe(false);
    expect(answers.status()).toEqual({ state: 'idle', pending: 0 });
    expect(store.data.size).toBe(0);
  });
});

describe('formato antigo das sondagens (2.6c)', () => {
  it('a resposta guardada antes da fila genérica continua por enviar e segue com a rede', async () => {
    const store = memoryStore();
    await store.setItem(
      'republica.polls.v1',
      JSON.stringify({
        version: 1,
        queue: [{ pollId: POLL_A, optionIds: [OPTION], attempts: 1, nextAttemptAt: 0 }],
        outcomes: {},
      }),
    );
    const server = fakeServer();
    const answers = createPollAnswers({ store, api: server.api });
    await answers.ready;
    expect(answers.isPending(POLL_A)).toBe(true);
    await answers.sync();
    expect(server.answered.get(POLL_A)).toEqual([OPTION]);
  });
});

describe('createConsultationAnswers (2.7c)', () => {
  const CONSULTATION = '00000000-0000-4000-8000-0000000000d1';
  const QUESTION = '00000000-0000-4000-8000-0000000000e1';
  const payload = [{ questionId: QUESTION, text: 'Comentário' }];

  it('sem rede fica na fila (chave própria); com rede envia; fora do território é recusa', async () => {
    const store = memoryStore();
    let offline = true;
    let scope = false;
    const sent: unknown[] = [];
    const api: ConsultationAnswerApi = {
      answer: vi.fn(async (_id: string, answers) => {
        if (offline) throw new ApiClientError('NETWORK_ERROR', 0);
        if (scope) {
          throw new ApiClientError('FORBIDDEN', 403, 'x', [
            { path: 'consultation', issue: 'out_of_scope' },
          ]);
        }
        sent.push(answers);
        return null;
      }),
    };
    let t = 0;
    const answers = createConsultationAnswers({ store, api, now: () => t, random: () => 1 });
    await answers.answer(CONSULTATION, payload);
    expect(answers.status()).toEqual({ state: 'offline', pending: 1 });
    expect([...store.data.keys()]).toEqual(['republica.consultations.v1']);

    offline = false;
    t += 2_000;
    await answers.sync();
    expect(sent).toEqual([payload]);
    expect(answers.outcome(CONSULTATION)).toBe('sent');
    // Depois de enviada, as respostas não ficam no dispositivo.
    expect([...store.data.values()].join()).not.toContain('Comentário');

    scope = true;
    await answers.answer('00000000-0000-4000-8000-0000000000d2', payload);
    expect(answers.outcome('00000000-0000-4000-8000-0000000000d2')).toBe('out_of_scope');
  });
});
