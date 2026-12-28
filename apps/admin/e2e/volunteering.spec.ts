import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page, type TestInfo } from '@playwright/test';

/** Voluntariado no painel (entrega 2.10b) contra a API simulada (apps/web/e2e/mock-volunteering.mjs). */

async function signInAsAdmin(page: Page, path: string) {
  await page.goto(path);
  await page.getByLabel('Email').fill('admin@e2e.test');
  await page.getByLabel('Password', { exact: true }).fill('e2e-password-123');
  await page.getByRole('button', { name: 'Entrar' }).click();
  await page.getByLabel('Código de 6 dígitos').fill('123456');
  await page.getByRole('button', { name: 'Verificar' }).click();
}

/** Título único por execução (projetos e tentativas partilham a API simulada). */
const unique = (info: TestInfo) =>
  `[DEMO] Oportunidade ${info.project.name} ${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

const formAlert = (page: Page) => page.locator('main [role=alert]').first();
const statusMessage = (page: Page) => page.locator('main [role=status]').first();

async function expectNoA11yViolations(page: Page) {
  // Depois de uma navegação do lado do cliente, o Next põe o título a seguir ao conteúdo.
  await expect(page).toHaveTitle(/\S/);
  const { violations } = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze();
  expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(' | ')}`)).toEqual([]);
}

test.describe('voluntariado', () => {
  test('criar (erros junto aos campos) → abrir → avisar os compatíveis → fechar', async ({
    page,
  }, info) => {
    await signInAsAdmin(page, '/voluntariado');
    await expect(page).toHaveURL(/\/voluntariado$/);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Voluntariado');
    const nav = page.getByRole('navigation', { name: 'Navegação do painel' });
    await expect(nav.getByRole('link', { name: 'Voluntariado' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    await expectNoA11yViolations(page);

    await page.getByRole('link', { name: 'Nova oportunidade' }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Nova oportunidade');
    await page.getByRole('button', { name: 'Criar rascunho' }).click();
    await expect(formAlert(page)).toHaveText('Corrija os campos assinalados.');
    await expect(page.getByText('Escolha pelo menos uma área.')).toBeVisible();

    const title = unique(info);
    await page.getByLabel('Título').fill(title);
    await page.getByLabel('Descrição').fill('[DEMO] Descrição da oportunidade de teste.');
    await page.getByLabel('Comunicação').check();
    await page.getByLabel('Competências pedidas (opcional)').fill('fotografia, vídeo');
    await page.getByLabel('Concelho (opcional)').selectOption('praia');
    await page.getByRole('button', { name: 'Criar rascunho' }).click();
    await expect(page).toHaveURL(/\/voluntariado\/[0-9a-f-]+\?feito=created$/);
    await expect(statusMessage(page)).toHaveText('Rascunho criado. Pode continuar a editar.');
    await expect(page.getByText('Rascunho', { exact: true })).toBeVisible();
    await expectNoA11yViolations(page);

    await page.getByRole('button', { name: 'Abrir a candidaturas' }).click();
    await expect(statusMessage(page)).toHaveText('Oportunidade aberta a candidaturas.');
    await expect(page.getByText('Aberta', { exact: true })).toBeVisible();

    await page.getByRole('button', { name: 'Avisar voluntários compatíveis' }).click();
    await expect(statusMessage(page)).toHaveText(/avisad|Nenhum voluntário compatível/);
    await expect(page.getByText(/Voluntários compatíveis avisados a/)).toBeVisible();

    await page.getByRole('link', { name: 'Ver as candidaturas' }).click();
    await expect(page.getByText('Ainda ninguém se candidatou.')).toBeVisible();

    await page.getByRole('button', { name: 'Fechar as candidaturas' }).click();
    await expect(statusMessage(page)).toHaveText('Candidaturas fechadas.');
    await page.goto('/voluntariado?estado=closed');
    await expect(page.getByRole('link', { name: title })).toBeVisible();
  });
});
