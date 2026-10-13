import {
  applyMessageTranslations,
  getMessages,
  translatableTexts,
  type MachineLocale,
} from '@republica/localization';
import {
  apiErrorSchema,
  machineLocaleSchema,
  machineTranslationSchema,
  type MachineTranslationInfo,
} from '@republica/validation';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';
import type { TranslationService } from '../../translation/service.ts';

const MEMO_TTL_MS = 10 * 60_000;

interface MessagesResponse {
  machineTranslation: MachineTranslationInfo;
  messages: Record<string, unknown>;
}

/**
 * Textos da interface traduzidos automaticamente a partir do português.
 * Só traduz as nossas próprias mensagens (nunca texto enviado pelo cliente).
 */
export const i18nRoutes: FastifyPluginAsyncZod<{ translation: TranslationService }> = async (
  app,
  { translation },
) => {
  const memo = new Map<MachineLocale, { at: number; body: MessagesResponse }>();

  app.get(
    '/i18n/:lang/messages',
    {
      config: { access: 'public' },
      schema: {
        tags: ['idiomas'],
        summary: 'Mensagens da interface em tradução automática',
        params: z.object({ lang: machineLocaleSchema }),
        response: {
          200: z.object({
            machineTranslation: machineTranslationSchema,
            messages: z.record(z.string(), z.unknown()),
          }),
          400: apiErrorSchema,
          429: apiErrorSchema,
        },
      },
    },
    async ({ params: { lang } }, reply) => {
      const hit = memo.get(lang);
      if (hit && Date.now() - hit.at < MEMO_TTL_MS) return hit.body;

      const base = getMessages('pt-PT');
      const texts = translatableTexts(base);
      const { texts: translated, status } = await translation.translate(texts, lang);
      const map = new Map(texts.map((t, i) => [t, translated[i] ?? t]));
      const body: MessagesResponse = {
        machineTranslation: { locale: lang, provider: 'google', status },
        messages: applyMessageTranslations(base, map),
      };
      // Só memoriza resultados completos; parciais voltam a tentar no pedido seguinte.
      if (status === 'translated') memo.set(lang, { at: Date.now(), body });
      reply.header('cache-control', 'public, max-age=600');
      return body;
    },
  );
};
