import type { APIRequestContext, Page } from '@playwright/test';

/** API e Supabase Auth simulados (e2e/mock-api.mjs). */
export const API = 'http://localhost:4100';
export const E2E_PASSWORD = 'e2e-password-123';

/**
 * Conta nova e confirmada, só deste teste (os testes em paralelo não se cruzam). Entra
 * com a password comum dos E2E.
 */
export async function createAccount(request: APIRequestContext, name: string) {
  const email = `conta-${Date.now()}-${Math.random().toString(36).slice(2, 7)}@e2e.test`;
  await request.post(`${API}/api/v1/auth/register`, {
    data: { email, displayName: name, locale: 'pt-PT', acceptTerms: true },
  });
  const { token } = await (await request.get(`${API}/__e2e/outbox?to=${email}`)).json();
  await request.post(`${API}/auth/v1/verify`, { data: { type: 'signup', token_hash: token } });
  return email;
}

/** Preenche o formulário de login (a página já está em /entrar). */
export async function signIn(page: Page, email: string, password = E2E_PASSWORD) {
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password', { exact: true }).fill(password);
  await page.getByRole('main').getByRole('button', { name: 'Entrar' }).click();
}

/** Conta nova com o token da sessão (para agir pela API simulada sem passar pelo ecrã). */
export async function apiAccount(request: APIRequestContext, name: string) {
  const email = `api-${Date.now()}-${Math.random().toString(36).slice(2, 7)}@e2e.test`;
  await request.post(`${API}/api/v1/auth/register`, {
    data: { email, displayName: name, locale: 'pt-PT', acceptTerms: true },
  });
  const { token } = await (await request.get(`${API}/__e2e/outbox?to=${email}`)).json();
  const session = await (
    await request.post(`${API}/auth/v1/verify`, { data: { type: 'signup', token_hash: token } })
  ).json();
  return { email, headers: { authorization: `Bearer ${session.access_token}` } };
}
