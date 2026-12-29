'use server';

import { ApiClientError } from '@republica/api-client';
import { membershipRequestSchema, onboardingStepSchema } from '@republica/validation';
import { hasLocale } from 'next-intl';
import { redirect } from '@/i18n/navigation';
import { routing } from '@/i18n/routing';
import { authedApi } from '../auth/server';
import { sectionPath } from '@republica/deep-links';

/**
 * Ser membro (entrega 2.2b). A API decide tudo (sessão, regras, âmbito); aqui só se
 * valida o formulário com o mesmo esquema e se traduzem os erros em chaves de texto.
 */

export interface MembershipFormValues {
  where: 'cv' | 'diaspora';
  municipality: string;
  diasporaCountry: string;
  acceptPrinciples: boolean;
  consentData: boolean;
}

export interface MembershipFormState {
  /** Chave em `membership.errors.*`. */
  error?: string;
  fields?: Partial<Record<'territory' | 'acceptPrinciples' | 'consentData', string>>;
  /** O que se enviou (o formulário não perde o que se escolheu se falhar). */
  values?: MembershipFormValues;
  /** Muda a cada envio (volta a montar o formulário com os valores enviados). */
  attempt?: number;
}

const PAGE = sectionPath('membership');

const text = (form: FormData, key: string) => {
  const value = form.get(key);
  return typeof value === 'string' ? value.trim() : '';
};
function localeOf(form: FormData) {
  const value = text(form, 'locale');
  return hasLocale(routing.locales, value) ? value : routing.defaultLocale;
}

export async function requestMembershipAction(
  prev: MembershipFormState,
  form: FormData,
): Promise<MembershipFormState> {
  const locale = localeOf(form);
  const where = text(form, 'where') === 'diaspora' ? 'diaspora' : 'cv';
  const values: MembershipFormValues = {
    where,
    municipality: text(form, 'municipality'),
    diasporaCountry: text(form, 'diasporaCountry'),
    acceptPrinciples: form.get('acceptPrinciples') === 'on',
    consentData: form.get('consentData') === 'on',
  };
  const attempt = (prev.attempt ?? 0) + 1;
  const input = {
    ...(where === 'cv' &&
      text(form, 'municipality') && { municipality: text(form, 'municipality') }),
    ...(where === 'diaspora' &&
      text(form, 'diasporaCountry') && { diasporaCountry: text(form, 'diasporaCountry') }),
    acceptPrinciples: form.get('acceptPrinciples') === 'on',
    consentData: form.get('consentData') === 'on',
  };
  const parsed = membershipRequestSchema.safeParse(input);
  // O território verifica-se à parte: o refine do Zod só corre quando o resto é válido.
  const territoryMissing = where === 'cv' ? !values.municipality : !values.diasporaCountry;
  if (!parsed.success || territoryMissing) {
    const fields: MembershipFormState['fields'] = territoryMissing
      ? { territory: 'territory' }
      : {};
    for (const issue of parsed.error?.issues ?? []) {
      const field = String(issue.path[0]);
      if (field === 'acceptPrinciples') fields.acceptPrinciples = 'principlesRequired';
      else if (field === 'consentData') fields.consentData = 'consentRequired';
      else fields.territory = 'territory';
    }
    return { fields, values, attempt };
  }
  try {
    await (await authedApi(locale)).me.membership.request(parsed.data);
  } catch (e) {
    if (e instanceof ApiClientError && e.code === 'CONFLICT') {
      return { error: 'conflict', values, attempt };
    }
    if (e instanceof ApiClientError && e.code === 'VALIDATION_ERROR') {
      return { fields: { territory: 'territory' }, values, attempt };
    }
    return { error: 'unavailable', values, attempt };
  }
  return redirect({ href: `${PAGE}?enviado=1`, locale });
}

/** Cancelar o pedido ou deixar de ser membro (a página pede confirmação antes). */
export async function cancelMembershipAction(form: FormData) {
  const locale = localeOf(form);
  await (await authedApi(locale)).me.membership.cancel();
  redirect({ href: PAGE, locale });
}

/** Marca um passo do acolhimento (fica no servidor: continua noutro dispositivo). */
export async function completeOnboardingStepAction(form: FormData) {
  const locale = localeOf(form);
  const step = onboardingStepSchema.safeParse(text(form, 'step'));
  if (step.success) await (await authedApi(locale)).me.membership.completeStep(step.data);
  // Outro URL (não só a âncora): obriga a página a vir de novo do servidor.
  redirect({ href: `${PAGE}?passo=${step.success ? step.data : ''}#acolhimento`, locale });
}
