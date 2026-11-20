import AxeBuilder from '@axe-core/playwright';
import { expect, test, type APIRequestContext, type Page } from '@playwright/test';

/**
 * Ser membro (entrega 2.2b) contra a API simulada (e2e/mock-membership.mjs). Cada teste
 * cria a sua conta pelo registo simulado (os testes em paralelo não se cruzam).
 */
const API = 'http://localhost:4100';
const E2E_PASSWORD = 'e2e-password-123';

async function expectNoA11yViolations(page: Page) {
  const { violations } = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze();
  expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(' | ')}`)).toEqual([]);
}

/** Conta nova e confirmada (entra com a password comum dos E2E). */
async function createAccount(request: APIRequestContext, name: string) {
  const email = `membro-${Date.now()}-${Math.random().toString(36).slice(2, 7)}@e2e.test`;
  await request.post(`${API}/api/v1/auth/register`, {
    data: { email, displayName: name, locale: 'pt-PT', acceptTerms: true },
  });
  const { token } = await (await request.get(`${API}/__e2e/outbox?to=${email}`)).json();
  await request.post(`${API}/auth/v1/verify`, { data: { type: 'signup', token_hash: token } });
  return email;
}

async function signIn(page: Page, email: string) {
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password', { exact: true }).fill(E2E_PASSWORD);
  await page.getByRole('main').getByRole('button', { name: 'Entrar' }).click();
}

test.describe('ser membro', () => {
  test('pedido, cancelamento, diáspora, aprovação e acolhimento', async ({ page, request }) => {
    const email = await createAccount(request, '[DEMO] Futuro Membro');

    // Sem sessão: explicação e caminho para entrar (volta à página).
    await page.goto('/participar/membro');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Ser membro');
    await expect(page.getByText('[DEMO] Texto a definir pela direção.').first()).toBeVisible();
    await expectNoA11yViolations(page);
    await page.getByRole('main').getByRole('link', { name: 'Entrar' }).click();
    await signIn(page, email);
    await expect(page).toHaveURL(/\/participar\/membro$/);

    // Sem escolhas: erros em cada campo.
    const submit = page.getByRole('button', { name: 'Enviar pedido' });
    await submit.click();
    await expect(page.getByText('Escolha o concelho ou o país.')).toBeVisible();
    await expect(page.getByLabel(/Li e aceito os princípios/)).toHaveAccessibleDescription(
      'Aceite os princípios para continuar.',
    );
    await expect(page.getByLabel(/Autorizo a REPÚBLICA/)).toHaveAccessibleDescription(
      'Sem este consentimento não é possível ser membro.',
    );
    await expectNoA11yViolations(page);

    await page.getByLabel('Concelho').selectOption('praia');
    await page.getByLabel(/Li e aceito os princípios/).check();
    await page.getByLabel(/Autorizo a REPÚBLICA/).check();
    await submit.click();
    await expect(page.getByRole('main').getByRole('status')).toHaveText('Pedido enviado.');
    await expect(page.getByRole('heading', { name: 'Pendente' })).toBeVisible();

    // Cancelar pede confirmação; depois pode pedir de novo (agora da diáspora).
    await page.getByText('Cancelar o pedido').click();
    await page.getByRole('button', { name: 'Sim, confirmar' }).click();
    await expect(page.getByRole('heading', { name: 'Cancelado' })).toBeVisible();
    await page.getByLabel('Fora de Cabo Verde').check();
    await page.getByLabel('País').selectOption('PT');
    await page.getByLabel(/Li e aceito os princípios/).check();
    await page.getByLabel(/Autorizo a REPÚBLICA/).check();
    await page.getByRole('button', { name: 'Enviar pedido' }).click();
    await expect(page.getByRole('heading', { name: 'Pendente' })).toBeVisible();

    // O perfil mostra o estado.
    await page.goto('/perfil');
    await expect(page.getByRole('region', { name: 'Membro' })).toContainText('Pendente');

    // Aprovado: acolhimento guardado no servidor.
    await request.post(`${API}/__e2e/membership/approve`, { data: { email } });
    await page.goto('/participar/membro');
    await expect(page.getByRole('heading', { name: 'Aprovado' })).toBeVisible();
    const onboarding = page.getByRole('region', { name: 'Acolhimento' });
    await expect(onboarding).toContainText('0 de 4 passos feitos');
    await onboarding.getByRole('button', { name: 'Marcar como feito' }).first().click();
    await expect(onboarding).toContainText('1 de 4 passos feitos');
    await expect(onboarding.getByText('Feito', { exact: true })).toHaveCount(1);
    await expectNoA11yViolations(page);
  });
});
