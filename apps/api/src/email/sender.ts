import type { FastifyBaseLogger } from 'fastify';
import nodemailer from 'nodemailer';

/**
 * Envio de email (registo, e depois notificações). Interface própria: o fornecedor é
 * configurável por SMTP (ADR-002), sem depender do email do Supabase.
 */
export interface EmailMessage {
  to: string;
  subject: string;
  text: string;
  html: string;
}

export interface EmailSender {
  send(message: EmailMessage): Promise<void>;
}

export function createSmtpSender(options: {
  host: string;
  port: number;
  user: string | null;
  password: string | null;
  from: string;
}): EmailSender {
  const transport = nodemailer.createTransport({
    host: options.host,
    port: options.port,
    // 465 = TLS direto; 587 = STARTTLS, obrigatório (nunca em claro).
    secure: options.port === 465,
    requireTLS: options.port !== 465,
    ...(options.user &&
      options.password && { auth: { user: options.user, pass: options.password } }),
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    socketTimeout: 20_000,
  });
  return {
    async send(message) {
      await transport.sendMail({ from: options.from, ...message });
    },
  };
}

/**
 * Só em desenvolvimento, sem SMTP: o email (com a ligação) vai para o log da API.
 * Nunca usado em staging nem produção (lá, sem SMTP, o registo fica indisponível).
 */
export function createLogSender(log: FastifyBaseLogger): EmailSender {
  return {
    async send({ to, subject, text }) {
      log.info({ to, subject }, `Email (desenvolvimento, não enviado):\n${text}`);
    },
  };
}
