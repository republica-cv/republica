import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

/** Itens guardados (entrega 1.11b) contra a API simulada (e2e/mock-api.mjs). */
const E2E_PASSWORD = 'e2e-password-123';
const PROPOSAL = '/propostas/e2e-proposta-1';
const TITLE = '[DEMO] Proposta E2E 1';

async function signIn(page: Page, email: string) {
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password', { exact: true }).fill(E2E_PASSWORD);
  await page.getByRole('main').getByRole('button', { name: 'Entrar' }).click();
}

async function expectNoA11yViolations(page: Page) {
  // Depois de uma navegação do lado do cliente, o Next põe o título a seguir ao conteúdo.
  await expect(page).toHaveTitle(/\S/);
  const { violations } = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze();
  expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(' | ')}`)).toEqual([]);
}

test.describe('guardados', () => {
  test('sem sessão, "Guardar" leva ao login e volta à proposta', async ({ page }) => {
    await page.goto(PROPOSAL);
    const save = page.getByRole('main').getByRole('link', { name: /^Guardar/ });
    await expect(save).toBeVisible();
    await expectNoA11yViolations(page);
    await save.click();
    await expect(page).toHaveURL(
      /\/entrar\?next=%2Forganizacoes%2Flibertario%2Fpropostas%2Fe2e-proposta-1$/,
    );
    await signIn(page, 'membro@e2e.test');
    await expect(page).toHaveURL(new RegExp(`${PROPOSAL}$`));
  });

  test('guardar → aparece no perfil → retirar → desaparece', async ({ page }) => {
    await page.goto(`/entrar?next=${encodeURIComponent(PROPOSAL)}`);
    await signIn(page, 'membro@e2e.test');
    await expect(page).toHaveURL(new RegExp(`${PROPOSAL}$`));

    const main = page.getByRole('main');
    await main.getByRole('button', { name: 'Guardar' }).click();
    await expect(main.getByRole('button', { name: 'Guardado' })).toBeVisible();

    await page.goto('/perfil');
    const savedSection = page.getByRole('region', { name: 'Guardados' });
    await expect(savedSection.getByRole('link', { name: TITLE })).toBeVisible();
    await expectNoA11yViolations(page);

    // O estado vem do servidor: depois de recarregar, continua guardado.
    await savedSection.getByRole('link', { name: TITLE }).click();
    await expect(main.getByRole('button', { name: 'Guardado' })).toBeVisible();
    await main.getByRole('button', { name: 'Guardado' }).click();
    await expect(main.getByRole('button', { name: 'Guardar' })).toBeVisible();

    await page.goto('/perfil');
    await expect(page.getByRole('region', { name: 'Guardados' })).toContainText(
      'Ainda não guardou nada',
    );
  });
});
