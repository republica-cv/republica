import 'server-only';
import { getMessages, type MachineLocale, type Messages } from '@republica/localization';
import { machineTranslationSchema, type MachineTranslationInfo } from '@republica/validation';
import { z } from 'zod';
import { config } from '@/lib/config';

const responseSchema = z.object({
  machineTranslation: machineTranslationSchema,
  messages: z.record(z.string(), z.unknown()),
});

export interface MachineMessages {
  messages: Messages;
  info: MachineTranslationInfo;
}

/**
 * Textos da interface traduzidos pela API (cache de 10 min no Next).
 * Se a API falhar, devolve o português com estado `unavailable` (a página nunca parte).
 */
export async function getMachineMessages(locale: MachineLocale): Promise<MachineMessages> {
  try {
    const res = await fetch(`${config.apiUrl}/api/v1/i18n/${locale}/messages`, {
      next: { revalidate: 600 },
    });
    if (res.ok) {
      const parsed = responseSchema.safeParse(await res.json());
      if (parsed.success) {
        return { messages: parsed.data.messages as Messages, info: parsed.data.machineTranslation };
      }
    }
  } catch {
    // Sem rede ou API em baixo: cai no português.
  }
  return {
    messages: getMessages('pt-PT'),
    info: { locale, provider: 'google', status: 'unavailable' },
  };
}
