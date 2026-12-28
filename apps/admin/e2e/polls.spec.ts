import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page, type TestInfo } from '@playwright/test';

/** Sondagens no painel (entrega 2.6b) contra a API simulada (apps/web/e2e/mock-polls.mjs). */

async function signInAsEditor(page: Page, path: string) {
  await page.goto(path);
  await page.getByLabel('Email').fill('editor@e2e.test');
  await page.getByLabel('Password', { exact: true }).fill('e2e-password-123');
  await page.getByRole('button', { name: 'Entrar' }).click();
  await page.getByLabel('Código de 6 dígitos').fill('123456');
  await page.getByRole('button', { name: 'Verificar' }).click();
}

/** Pergunta única por execução (projetos, tentativas e reexecuções partilham a API simulada). */
const unique = (info: TestInfo) =>
  `[DEMO] Sondagem ${info.project.name} ${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

/** Valor de um campo datetime-local na hora de Cabo Verde (UTC−1), daqui a `ms`. */
const cvLocal = (ms: number) =>
  new Date(Date.now() + ms - 60 * 60 * 1000).toISOString().slice(0, 16);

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

test.describe('sondagens', () => {
  test('criar (validação junto aos campos) → publicar (prazo curto recusado) → fechar', async ({
    page,
  }, info) => {
    await signInAsEditor(page, '/sondagens');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Sondagens');
    const nav = page.getByRole('navigation', { name: 'Navegação do painel' });
    await expect(nav.getByRole('link', { name: 'Sondagens' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    await expectNoA11yViolations(page);

    await page.getByRole('link', { name: 'Nova sondagem' }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Nova sondagem');
    await page.getByRole('button', { name: 'Criar rascunho' }).click();
    await expect(formAlert(page)).toHaveText('Corrija os campos assinalados.');
    await expect(page.getByLabel('Pergunta', { exact: true })).toHaveAccessibleDescription(
      'Preencha este campo.',
    );
    await expect(page.getByLabel('Opções', { exact: true })).toHaveAccessibleDescription(
      /Indique de 2 a 10 opções, uma por linha\./,
    );

    const question = unique(info);
    await page.getByLabel('Pergunta', { exact: true }).fill(question);
    await page.getByLabel('Opções', { exact: true }).fill('Sim\nNão\n sim ');
    await page.getByRole('button', { name: 'Criar rascunho' }).click();
    await expect(page.getByLabel('Opções', { exact: true })).toHaveAccessibleDescription(
      /Há opções repetidas\./,
    );
    // O que se escreveu não se perde.
    await expect(page.getByLabel('Pergunta', { exact: true })).toHaveValue(question);

    await page.getByLabel('Opções', { exact: true }).fill('Sim\nNão\nTalvez');
    await page.getByLabel('Fecha em').fill(cvLocal(30 * 60 * 1000));
    await page.getByRole('button', { name: 'Criar rascunho' }).click();
    await expect(page).toHaveURL(/\/sondagens\/[0-9a-f-]+\?feito=created$/);
    await expect(statusMessage(page)).toHaveText('Rascunho criado. Pode continuar a editar.');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(question);
    await expectNoA11yViolations(page);

    // Prazo curto demais: a API recusa e o motivo aparece.
    await page.getByRole('button', { name: 'Publicar' }).click();
    await expect(formAlert(page)).toHaveText(
      'A data de fecho tem de ser pelo menos 1 hora depois de agora.',
    );
    await page.getByLabel('Fecha em').fill(cvLocal(2 * 24 * 60 * 60 * 1000));
    await page.getByRole('button', { name: 'Guardar rascunho' }).click();
    await expect(statusMessage(page)).toHaveText('Rascunho guardado.');

    await page.getByRole('button', { name: 'Publicar' }).click();
    await expect(statusMessage(page)).toHaveText('Sondagem publicada.');
    await expect(page.getByText('Aberta', { exact: true })).toBeVisible();
    // Publicada: sem formulário de edição; resultados só depois de fechar.
    await expect(page.getByRole('button', { name: 'Guardar rascunho' })).toHaveCount(0);
    await expect(page.getByText('Os resultados aparecem quando a sondagem fechar.')).toBeVisible();

    await page.getByRole('button', { name: 'Fechar agora' }).click();
    await expect(statusMessage(page)).toHaveText('Sondagem fechada.');
    await expect(page.getByText('Fechada', { exact: true })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Resultados' })).toBeVisible();
    await expectNoA11yViolations(page);

    await page.getByRole('link', { name: 'Voltar à lista' }).click();
    await page.getByRole('link', { name: 'Fechadas' }).click();
    await expect(page.getByRole('list', { name: 'Fechadas' })).toContainText(question);
  });

  test('apagar um rascunho', async ({ page }, info) => {
    await signInAsEditor(page, '/sondagens/nova');
    const question = unique(info);
    await page.getByLabel('Pergunta', { exact: true }).fill(question);
    await page.getByLabel('Opções', { exact: true }).fill('Sim\nNão');
    await page.getByRole('button', { name: 'Criar rascunho' }).click();
    await expect(statusMessage(page)).toHaveText('Rascunho criado. Pode continuar a editar.');
    await page.getByRole('button', { name: 'Apagar rascunho' }).click();
    await expect(page).toHaveURL(/\/sondagens\?feito=deleted$/);
    await expect(statusMessage(page)).toHaveText('Rascunho apagado.');
    await expect(page.getByRole('main')).not.toContainText(question);
  });
});
