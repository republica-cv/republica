import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { API, createAccount, signIn } from './accounts';

/**
 * Ser membro (entrega 2.2b) contra a API simulada (e2e/mock-membership.mjs). Cada teste
 * cria a sua conta pelo registo simulado (os testes em paralelo não se cruzam).
 */
async function expectNoA11yViolations(page: Page) {
  // Depois de uma navegação do lado do cliente, o Next põe o título a seguir ao conteúdo.
  await expect(page).toHaveTitle(/\S/);
  const { violations } = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze();
  expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(' | ')}`)).toEqual([]);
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
    await expect(page).toHaveURL(/\/organizacoes\/libertario\/membro$/);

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
    await expect(page.getByRole('region', { name: 'Adesão' })).toContainText('Pendente');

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
