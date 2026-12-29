/** Entrega das notificações (2.5): preferências, email e falhas, com uma BD falsa. */
import type { Database } from '@republica/database';
import type { FastifyBaseLogger } from 'fastify';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { EmailMessage, EmailSender } from './email/sender.ts';
import { createNotifier } from './notifications/notifier.ts';

let saved: { inApp: boolean; email: boolean } | null;
let created: { type: string }[];
let sent: EmailMessage[];
let smtpDown: boolean;
const log = { warn: vi.fn() } as unknown as FastifyBaseLogger & { warn: ReturnType<typeof vi.fn> };

const db = {
  notificationPreference: { findUnique: async () => saved },
  notification: { create: async ({ data }: { data: { type: string } }) => created.push(data) },
  $queryRaw: async () => [{ email: 'ana@exemplo.cv' }],
  userPreferences: { findUnique: async () => ({ locale: 'pt-PT' }) },
} as unknown as Database;
const email: EmailSender = {
  async send(message) {
    if (smtpDown) throw new Error('SMTP em baixo');
    sent.push(message);
  },
};
const notifier = createNotifier({ db, email, publicWebUrl: 'https://republica.test', log });

beforeEach(() => {
  saved = null;
  created = [];
  sent = [];
  smtpDown = false;
  log.warn.mockClear();
});

describe('notificações', () => {
  it('recusa de adesão: dentro da app e por email, com o motivo e a ligação', async () => {
    await notifier.notify([
      { userId: 'u', type: 'membership.rejected', data: { note: '[DEMO] Falta informação' } },
    ]);
    expect(created.map((c) => c.type)).toEqual(['membership.rejected']);
    expect(sent[0]?.subject).toBe('O seu pedido de adesão não foi aprovado');
    expect(sent[0]?.text).toContain('Motivo: [DEMO] Falta informação');
    expect(sent[0]?.text).toContain('https://republica.test/organizacoes/libertario/membro');
  });

  it('respostas: por defeito só dentro da app; com email ligado, sem o nome de quem respondeu', async () => {
    const reply = {
      userId: 'u',
      type: 'comment.reply' as const,
      data: { proposalSlug: 'agua', proposalTitle: 'Água', actorName: 'Spam <b>clique</b>' },
    };
    await notifier.notify([reply]);
    expect([created.length, sent.length]).toEqual([1, 0]);

    saved = { inApp: false, email: true };
    await notifier.notify([reply]);
    expect(created.length).toBe(1);
    expect(sent[0]?.text).toContain('«Água»');
    expect(sent[0]?.text).toContain(
      'https://republica.test/organizacoes/libertario/propostas/agua',
    );
    expect(`${sent[0]?.text}${sent[0]?.html}`).not.toMatch(/Spam|clique/);
  });

  it('segurança não se desliga, mesmo com uma preferência guardada', async () => {
    saved = { inApp: false, email: false };
    await notifier.notify([{ userId: 'u', type: 'account.suspended', data: {} }]);
    expect(created.map((c) => c.type)).toEqual(['account.suspended']);
    expect(sent[0]?.subject).toBe('A sua conta foi suspensa');
  });

  it('SMTP em baixo: a ação segue (fica no log)', async () => {
    smtpDown = true;
    await expect(
      notifier.notify([{ userId: 'u', type: 'membership.approved', data: {} }]),
    ).resolves.toBeUndefined();
    expect(created.length).toBe(1);
    expect(log.warn).toHaveBeenCalledOnce();
  });
});
