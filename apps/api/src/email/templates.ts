import { tokens } from '@republica/design-system';
import { DEFAULT_LOCALE, getMessages, isUiLocale } from '@republica/localization';
import type { NotificationData, NotificationType } from '@republica/validation';
import type { EmailMessage } from './sender.ts';

/**
 * Emails do registo. Textos em @republica/localization (nenhum texto fixo aqui).
 * Nenhum dado escrito no formulário (ex.: o nome) entra no email: o registo não pode
 * servir para enviar mensagens de terceiros para a caixa de outra pessoa.
 */

type Paragraph = string | { href: string; label: string };

/** Cores da marca (tema claro: os clientes de email não seguem o tema do sistema). */
const c = tokens.color.light;

const escape = (text: string) =>
  text.replace(
    /[&<>"']/g,
    (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch] ?? ch,
  );

function render(
  locale: string,
  to: string,
  subject: string,
  paragraphs: Paragraph[],
): EmailMessage {
  const lang = isUiLocale(locale) ? locale : DEFAULT_LOCALE;
  const m = getMessages(lang).emails;
  const all: Paragraph[] = [...paragraphs, m.signature, m.footer];

  const text = all.map((p) => (typeof p === 'string' ? p : `${p.label}:\n${p.href}`)).join('\n\n');

  const body = all
    .map((p) =>
      typeof p === 'string'
        ? `<p style="margin:0 0 16px">${escape(p)}</p>`
        : `<p style="margin:0 0 16px"><a href="${escape(p.href)}" style="display:inline-block;padding:12px 20px;background:${c.accent};color:${c['text-on-accent']};text-decoration:none;border-radius:6px;font-weight:600">${escape(p.label)}</a></p>` +
          `<p style="margin:0 0 16px;font-size:13px;color:${c['text-secondary']};word-break:break-all">${escape(p.href)}</p>`,
    )
    .join('');
  const html = `<!doctype html><html lang="${lang}"><head><meta charset="utf-8"><title>${escape(subject)}</title></head><body style="margin:0;padding:24px;font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:1.5;color:${c['text-primary']};background:${c.surface}"><div style="max-width:560px;margin:0 auto">${body}</div></body></html>`;

  return { to, subject, text, html };
}

/** Confirmar o email e seguir para "escolher a password". */
export function confirmSignupEmail(locale: string, to: string, link: string): EmailMessage {
  const m = getMessages(isUiLocale(locale) ? locale : DEFAULT_LOCALE).emails.confirmSignup;
  return render(locale, to, m.subject, [
    m.greeting,
    m.body,
    { href: link, label: m.action },
    m.expiry,
    m.ignore,
  ]);
}

/** Recuperar a password: a ligação abre a sessão (uso único) e leva a escolher outra. */
export function passwordResetEmail(locale: string, to: string, link: string): EmailMessage {
  const m = getMessages(isUiLocale(locale) ? locale : DEFAULT_LOCALE).emails.passwordReset;
  return render(locale, to, m.subject, [
    m.greeting,
    m.body,
    { href: link, label: m.action },
    m.expiry,
    m.ignore,
  ]);
}

/** Alguém tentou criar conta com um email já registado (a resposta da API é a mesma). */
export function accountExistsEmail(
  locale: string,
  to: string,
  links: { signIn: string; recover: string },
): EmailMessage {
  const m = getMessages(isUiLocale(locale) ? locale : DEFAULT_LOCALE).emails.accountExists;
  return render(locale, to, m.subject, [
    m.greeting,
    m.body,
    { href: links.signIn, label: m.signIn },
    m.forgot,
    { href: links.recover, label: m.forgotAction },
    m.ignore,
  ]);
}

/** Só marcas simples `{nome}` (sem plurais): os valores são escapados no HTML. */
const fill = (text: string, params: Record<string, string>) =>
  text.replace(/\{(\w+)\}/g, (_, key: string) => params[key] ?? '');

/**
 * Email de uma notificação (2.5). Só texto nosso e dados editoriais (título da proposta,
 * motivo, nota de quem decidiu): nunca o que outra pessoa escreveu (nem o nome de quem
 * respondeu), para o email não servir para enviar mensagens de terceiros.
 */
/** Notificações com o motivo escrito por quem decidiu (a pessoa vê-o também na app). */
const WITH_NOTE = new Set<NotificationType>([
  'membership.rejected',
  'organization.rejected',
  'organization.suspended',
  'organization.archived',
]);

export function notificationEmail(
  locale: string,
  to: string,
  type: NotificationType,
  data: NotificationData,
  link: string | null,
): EmailMessage {
  const messages = getMessages(isUiLocale(locale) ? locale : DEFAULT_LOCALE);
  const m = messages.emails.notifications;
  const [group, name] = type.split('.') as [keyof typeof m.types, string];
  const text = (m.types[group] as Record<string, { subject: string; body: string }>)[name];
  if (!text) throw new Error(`Sem texto para a notificação ${type}`);
  const reasons = messages.comments.categories as Record<string, string>;
  // O título de um debate e o nome de um grupo são escritos por pessoas: no email só
  // entram quando são da própria pessoa (debate ou grupo seu ocultado ou restaurado).
  const own = type.startsWith('debate.') || type.startsWith('group.');
  const params = {
    proposal: data.proposalTitle ?? (data.debateSlug ? m.aDebate : ''),
    debate: own && type !== 'debate.comment' ? (data.debateTitle ?? '') : '',
    group: own ? (data.groupName ?? '') : '',
    // Os títulos dos eventos são escritos pela equipa (2.9).
    event: data.eventTitle ?? '',
    // As oportunidades de voluntariado também são escritas pela equipa (2.10).
    opportunity: data.opportunityTitle ?? '',
    // O nome é da própria organização de quem recebe (a direção, 3B.4).
    organization: data.organizationName ?? '',
    reason: data.reason ? (reasons[data.reason] ?? data.reason) : '',
    note: data.note ?? '',
  };
  return render(locale, to, fill(text.subject, params), [
    m.greeting,
    fill(text.body, params),
    ...(WITH_NOTE.has(type) && data.note ? [fill(m.noteLine, params)] : []),
    ...(link ? [{ href: link, label: m.open }] : []),
    m.manage,
  ]);
}
