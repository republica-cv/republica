'use server';

import { ApiClientError } from '@republica/api-client';
import { sectionPath } from '@republica/deep-links';
import { filiationRequestSchema, onboardingStepSchema, slugSchema } from '@republica/validation';
import { hasLocale } from 'next-intl';
import { redirect } from '@/i18n/navigation';
import { routing } from '@/i18n/routing';
import { authedApi } from '../auth/server';

/**
 * Seguir ou pedir a filiação numa organização (3B.6b; antes, só a adesão ao movimento, 2.2b).
 * A API decide tudo (sessão, regras, a filiação partidária única); aqui só se valida o
 * formulário com o mesmo esquema e se traduzem os erros em chaves de texto
 * (`membership.errors.*`).
 */

export interface FiliationFormValues {
  where: 'cv' | 'diaspora';
  municipality: string;
  diasporaCountry: string;
  acceptPrinciples: boolean;
  consentData: boolean;
  partyDeclaration: boolean;
}

type FiliationField = 'territory' | 'acceptPrinciples' | 'consentData' | 'partyDeclaration';

export interface FiliationFormState {
  /** Chave em `membership.errors.*`. */
  error?: string;
  fields?: Partial<Record<FiliationField, string>>;
  /** O que se enviou (o formulário não perde o que se escolheu se falhar). */
  values?: FiliationFormValues;
  /** Muda a cada envio (volta a montar o formulário com os valores enviados). */
  attempt?: number;
}

export interface FollowFormState {
  error?: string;
  attempt?: number;
}

const text = (form: FormData, key: string) => {
  const value = form.get(key);
  return typeof value === 'string' ? value.trim() : '';
};
function localeOf(form: FormData) {
  const value = text(form, 'locale');
  return hasLocale(routing.locales, value) ? value : routing.defaultLocale;
}
/** A organização do formulário (um slug válido; a API confirma que existe e está verificada). */
function slugOf(form: FormData) {
  const slug = slugSchema.safeParse(text(form, 'slug'));
  return slug.success ? slug.data : null;
}
const pageOf = (slug: string) => sectionPath('membership', slug);

/** Os conflitos que a API explica (`details[].issue`); o resto é genérico. */
function conflictKey(e: ApiClientError) {
  if (e.details.some((d) => d.issue === 'party_member_elsewhere')) return 'partyElsewhere';
  return 'conflict';
}

export async function followAction(
  prev: FollowFormState,
  form: FormData,
): Promise<FollowFormState> {
  const locale = localeOf(form);
  const slug = slugOf(form);
  const attempt = (prev.attempt ?? 0) + 1;
  if (!slug) return { error: 'unavailable', attempt };
  if (form.get('consentData') !== 'on') return { error: 'consentRequired', attempt };
  try {
    await (await authedApi(locale)).me.organizationLink.follow(slug);
  } catch (e) {
    if (e instanceof ApiClientError && e.code === 'CONFLICT') {
      return { error: 'alreadyMember', attempt };
    }
    return { error: 'unavailable', attempt };
  }
  return redirect({ href: `${pageOf(slug)}?seguir=1`, locale });
}

/** Deixar de seguir (a página pede confirmação antes). */
export async function unfollowAction(form: FormData) {
  const locale = localeOf(form);
  const slug = slugOf(form);
  if (slug) await (await authedApi(locale)).me.organizationLink.unfollow(slug);
  redirect({ href: slug ? pageOf(slug) : '/organizacoes', locale });
}

export async function requestFiliationAction(
  prev: FiliationFormState,
  form: FormData,
): Promise<FiliationFormState> {
  const locale = localeOf(form);
  const slug = slugOf(form);
  const party = text(form, 'kind') === 'party';
  const where = text(form, 'where') === 'diaspora' ? 'diaspora' : 'cv';
  const values: FiliationFormValues = {
    where,
    municipality: text(form, 'municipality'),
    diasporaCountry: text(form, 'diasporaCountry'),
    acceptPrinciples: form.get('acceptPrinciples') === 'on',
    consentData: form.get('consentData') === 'on',
    partyDeclaration: form.get('partyDeclaration') === 'on',
  };
  const attempt = (prev.attempt ?? 0) + 1;
  if (!slug) return { error: 'unavailable', values, attempt };
  const input = {
    ...(where === 'cv' && values.municipality && { municipality: values.municipality }),
    ...(where === 'diaspora' &&
      values.diasporaCountry && { diasporaCountry: values.diasporaCountry }),
    acceptPrinciples: values.acceptPrinciples,
    consentData: values.consentData,
    ...(party && values.partyDeclaration && { partyDeclaration: true }),
  };
  const parsed = filiationRequestSchema.safeParse(input);
  // O território verifica-se à parte: o refine do Zod só corre quando o resto é válido.
  const territoryMissing = where === 'cv' ? !values.municipality : !values.diasporaCountry;
  const declarationMissing = party && !values.partyDeclaration;
  if (!parsed.success || territoryMissing || declarationMissing) {
    const fields: FiliationFormState['fields'] = {
      ...(territoryMissing && { territory: 'territory' }),
      ...(declarationMissing && { partyDeclaration: 'partyDeclarationRequired' }),
    };
    for (const issue of parsed.error?.issues ?? []) {
      const field = String(issue.path[0]);
      if (field === 'acceptPrinciples') fields.acceptPrinciples = 'principlesRequired';
      else if (field === 'consentData') fields.consentData = 'consentRequired';
      else if (field !== 'partyDeclaration') fields.territory = 'territory';
    }
    return { fields, values, attempt };
  }
  try {
    await (await authedApi(locale)).me.organizationLink.requestFiliation(slug, parsed.data);
  } catch (e) {
    if (e instanceof ApiClientError && e.code === 'CONFLICT') {
      return { error: conflictKey(e), values, attempt };
    }
    if (e instanceof ApiClientError && e.code === 'VALIDATION_ERROR') {
      const declaration = e.details.some((d) => d.path === 'body.partyDeclaration');
      return {
        fields: declaration
          ? { partyDeclaration: 'partyDeclarationRequired' }
          : { territory: 'territory' },
        values,
        attempt,
      };
    }
    return { error: 'unavailable', values, attempt };
  }
  return redirect({ href: `${pageOf(slug)}?enviado=1`, locale });
}

/** Retirar o pedido ou deixar a filiação (a página pede confirmação antes). */
export async function cancelFiliationAction(form: FormData) {
  const locale = localeOf(form);
  const slug = slugOf(form);
  if (slug) await (await authedApi(locale)).me.organizationLink.cancelFiliation(slug);
  redirect({ href: slug ? pageOf(slug) : '/organizacoes', locale });
}

/**
 * Marca um passo do acolhimento do Movimento Libertário (fica no servidor: continua noutro
 * dispositivo). As outras organizações ainda não têm acolhimento.
 */
export async function completeOnboardingStepAction(form: FormData) {
  const locale = localeOf(form);
  const step = onboardingStepSchema.safeParse(text(form, 'step'));
  if (step.success) await (await authedApi(locale)).me.membership.completeStep(step.data);
  // Outro URL (não só a âncora): obriga a página a vir de novo do servidor.
  redirect({
    href: `${sectionPath('membership')}?passo=${step.success ? step.data : ''}#acolhimento`,
    locale,
  });
}
