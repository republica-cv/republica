import { describe, expect, it, vi } from 'vitest';
import { buildTestApp } from '../test-helpers.ts';
import { createTranslationService } from './service.ts';
import { createMemoryTranslationStore } from './store.ts';
import { createGoogleTranslator, type Translator } from './translator.ts';

/** Tradutor falso: prefixa o idioma (permite ver o que foi traduzido). */
const fake = (): Translator & { calls: string[][] } => {
  const calls: string[][] = [];
  const fn = Object.assign(
    async (texts: string[], target: string) => {
      calls.push(texts);
      return texts.map((t) => `[${target}] ${t}`);
    },
    { calls },
  );
  return fn;
};

describe('serviço de tradução', () => {
  it('traduz e guarda em cache: o mesmo texto nunca vai duas vezes ao fornecedor', async () => {
    const translator = fake();
    const store = createMemoryTranslationStore();
    const service = createTranslationService({ store, translator, dailyCharLimit: 10_000 });

    const first = await service.translate(['Olá', 'Mundo', 'Olá'], 'fr');
    expect(first).toEqual({ texts: ['[fr] Olá', '[fr] Mundo', '[fr] Olá'], status: 'translated' });
    expect(translator.calls).toEqual([['Olá', 'Mundo']]);

    const second = await service.translate(['Mundo', 'Novo'], 'fr');
    expect(second.texts).toEqual(['[fr] Mundo', '[fr] Novo']);
    expect(translator.calls[1]).toEqual(['Novo']);
  });

  it('a cache é por idioma', async () => {
    const translator = fake();
    const service = createTranslationService({
      store: createMemoryTranslationStore(),
      translator,
      dailyCharLimit: 10_000,
    });
    await service.translate(['Olá'], 'fr');
    expect((await service.translate(['Olá'], 'es')).texts).toEqual(['[es] Olá']);
    expect(translator.calls).toHaveLength(2);
  });

  it('respeita o limite diário: acima dele fica em português (unavailable)', async () => {
    const translator = fake();
    const store = createMemoryTranslationStore();
    const service = createTranslationService({ store, translator, dailyCharLimit: 10 });
    expect(await service.translate(['abcdef'], 'de')).toMatchObject({ status: 'translated' });
    expect(await service.translate(['ghijkl'], 'de')).toEqual({
      texts: ['ghijkl'],
      status: 'unavailable',
    });
    expect(translator.calls).toHaveLength(1);
  });

  it('mistura cache e falta de orçamento: partial', async () => {
    const store = createMemoryTranslationStore();
    const service = createTranslationService({ store, translator: fake(), dailyCharLimit: 3 });
    await service.translate(['abc'], 'it');
    const r = await service.translate(['abc', 'novo'], 'it');
    expect(r).toEqual({ texts: ['[it] abc', 'novo'], status: 'partial' });
  });

  it('falha do fornecedor: não rebenta, fica em português e reporta o erro', async () => {
    const onError = vi.fn();
    const service = createTranslationService({
      store: createMemoryTranslationStore(),
      translator: async () => {
        throw new Error('503');
      },
      dailyCharLimit: 10_000,
      onError,
    });
    expect(await service.translate(['Olá'], 'nl')).toEqual({
      texts: ['Olá'],
      status: 'unavailable',
    });
    expect(onError).toHaveBeenCalledOnce();
  });

  it('sem chave configurada: desligado, tudo em português', async () => {
    const service = createTranslationService({
      store: createMemoryTranslationStore(),
      translator: null,
      dailyCharLimit: 10_000,
    });
    expect(service.enabled).toBe(false);
    expect(await service.translate(['Olá'], 'ru')).toEqual({
      texts: ['Olá'],
      status: 'unavailable',
    });
  });

  it('textos vazios passam intactos e não contam', async () => {
    const translator = fake();
    const service = createTranslationService({
      store: createMemoryTranslationStore(),
      translator,
      dailyCharLimit: 10_000,
    });
    expect((await service.translate(['', '  '], 'ar')).texts).toEqual(['', '  ']);
    expect(translator.calls).toEqual([]);
  });
});

describe('tradutor Google (formato do pedido)', () => {
  it('envia HTML com o nome protegido, código de idioma do Google e chave na URL', async () => {
    const doFetch = vi.fn<typeof fetch>(
      async () =>
        new Response(
          JSON.stringify({
            data: {
              translations: [
                { translatedText: '欢迎 <span translate="no">REPÚBLICA</span> &amp; 你' },
              ],
            },
          }),
        ),
    );
    const translate = createGoogleTranslator('CHAVE', doFetch);
    expect(await translate(['Bem-vindo à REPÚBLICA & tu'], 'zh')).toEqual(['欢迎 REPÚBLICA & 你']);
    const [url, init] = doFetch.mock.calls[0] ?? [];
    expect(String(url)).toContain('key=CHAVE');
    const body = JSON.parse(String(init?.body));
    expect(body).toMatchObject({ source: 'pt', target: 'zh-CN', format: 'html' });
    expect(body.q[0]).toBe('Bem-vindo à <span translate="no">REPÚBLICA</span> &amp; tu');
  });

  it('divide pedidos grandes (máx. 128 segmentos por pedido)', async () => {
    const doFetch = vi.fn<typeof fetch>(async (_url, init) => {
      const q = JSON.parse(String(init?.body)).q as string[];
      return new Response(
        JSON.stringify({ data: { translations: q.map((t) => ({ translatedText: t })) } }),
      );
    });
    const texts = Array.from({ length: 300 }, (_, i) => `t${i}`);
    expect(await createGoogleTranslator('k', doFetch)(texts, 'fr')).toEqual(texts);
    expect(doFetch).toHaveBeenCalledTimes(3);
  });

  it('erro HTTP do Google é propagado (o serviço trata-o)', async () => {
    const translate = createGoogleTranslator('k', async () => new Response('{}', { status: 403 }));
    await expect(translate(['x'], 'fr')).rejects.toThrow(/403/);
  });
});

describe('GET /api/v1/i18n/:lang/messages', () => {
  it('devolve a interface traduzida preservando variáveis e plurais', async () => {
    const translation = createTranslationService({
      store: createMemoryTranslationStore(),
      translator: fake(),
      dailyCharLimit: 1_000_000,
    });
    const app = await buildTestApp({ translation });
    const res = await app.inject('/api/v1/i18n/fr/messages');
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.machineTranslation).toEqual({
      locale: 'fr',
      provider: 'google',
      status: 'translated',
    });
    expect(body.messages.nav.home).toBe('[fr] Início');
    expect(body.messages.home.proposals.deadline).toBe(
      '[fr] Prazo: {months,plural,one{# [fr] mês} other{# [fr] meses}}',
    );
  });

  it('idioma que não é automático: 400 (pt-PT e en não passam por aqui)', async () => {
    const app = await buildTestApp();
    for (const lang of ['en', 'pt-PT', 'kea', 'xx']) {
      expect((await app.inject(`/api/v1/i18n/${lang}/messages`)).statusCode).toBe(400);
    }
  });
});
