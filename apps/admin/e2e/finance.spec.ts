import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page, type TestInfo } from '@playwright/test';

/** Tesouraria no painel (entrega 3.2c) contra a API simulada (apps/web/e2e/mock-finance.mjs). */

async function signIn(page: Page, email: string, path: string) {
  await page.goto(path);
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password', { exact: true }).fill('e2e-password-123');
  await page.getByRole('button', { name: 'Entrar' }).click();
  await page.getByLabel('Código de 6 dígitos').fill('123456');
  await page.getByRole('button', { name: 'Verificar' }).click();
}

async function expectNoA11yViolations(page: Page) {
  // Depois de uma navegação do lado do cliente, o Next põe o título a seguir ao conteúdo.
  await expect(page).toHaveTitle(/\S/);
  const { violations } = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze();
  expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(' | ')}`)).toEqual([]);
}

const unique = (info: TestInfo) =>
  `[DEMO] Despesa ${info.project.name} ${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

test.describe('tesouraria no painel', () => {
  test('quem lança não confirma; outra pessoa publica e pode anular', async ({ page }, info) => {
    await signIn(page, 'tesouraria@e2e.test', '/financas');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Tesouraria', {
      timeout: 20_000,
    });
    const nav = page.getByRole('navigation', { name: 'Navegação do painel' });
    await expect(nav.getByRole('link', { name: 'Tesouraria' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    // A tesouraria só vê a tesouraria (sem secções editoriais).
    await expect(nav.getByRole('link', { name: 'Propostas' })).toHaveCount(0);
    await expectNoA11yViolations(page);

    // Pessoa singular com nome: recusado junto às regras.
    const description = unique(info);
    await page.getByRole('link', { name: 'Nova entrada' }).click();
    await page.getByLabel('Tipo').selectOption({ label: 'Despesa' });
    await page.getByLabel('Categoria').selectOption({ label: 'Deslocações' });
    await page.getByLabel('Data do movimento').fill('2026-04-10');
    await page.getByLabel('Valor (CVE)').fill('1 250,50');
    await page.getByLabel('Descrição').fill(description);
    await page
      .getByLabel('Quem', { exact: true })
      .selectOption({ label: 'Pessoa singular (sem nome)' });
    await page.getByLabel('Nome da organização').fill('Alguém');
    await page.getByRole('button', { name: 'Lançar a entrada' }).click();
    await expect(page.getByText(/nas pessoas singulares e nos anónimos não há nome/)).toBeVisible();
    await page.getByLabel('Nome da organização').fill('');
    await page.getByRole('button', { name: 'Lançar a entrada' }).click();
    await expect(
      page.getByText('Entrada lançada. Falta a confirmação de outra pessoa.'),
    ).toBeVisible({ timeout: 20_000 });
    await expect(
      page.getByText('Foi a sua conta que preparou esta entrada', { exact: false }),
    ).toBeVisible();
    await expect(page.getByRole('button', { name: 'Confirmar e publicar' })).toHaveCount(0);
    const url = page.url();

    // Outra pessoa (administração) confirma.
    await page.getByRole('button', { name: 'Terminar sessão' }).click();
    // Só depois de a sessão terminar (volta à entrada) se abre a entrada com outra conta.
    await expect(page).toHaveURL(/\/entrar$/);
    await signIn(page, 'admin@e2e.test', new URL(url).pathname);
    await page.getByRole('button', { name: 'Confirmar e publicar' }).click();
    await expect(page.getByText('Entrada confirmada e publicada.')).toBeVisible();
    await expect(page.getByText('Confirmada por [DEMO] Admin MFA E2E')).toBeVisible();

    // Anular exige o motivo e deixa a entrada visível, com ele.
    await page.getByLabel('Motivo da anulação').fill('[DEMO] Valor errado.');
    await page.getByRole('button', { name: 'Anular a entrada' }).click();
    await expect(page.getByText('Entrada anulada.')).toBeVisible();
    await expect(page.getByText('Anulada: [DEMO] Valor errado.').first()).toBeVisible();
    await expectNoA11yViolations(page);
  });
});
