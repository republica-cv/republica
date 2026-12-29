import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page, type TestInfo } from '@playwright/test';

/** Consultas no painel (entrega 2.7b) contra a API simulada (apps/web/e2e/mock-consultations.mjs). */

async function signInAsEditor(page: Page, path: string) {
  await page.goto(path);
  await page.getByLabel('Email').fill('editor@e2e.test');
  await page.getByLabel('Password', { exact: true }).fill('e2e-password-123');
  await page.getByRole('button', { name: 'Entrar' }).click();
  await page.getByLabel('Código de 6 dígitos').fill('123456');
  await page.getByRole('button', { name: 'Verificar' }).click();
}

const unique = (info: TestInfo) =>
  `[DEMO] Consulta ${info.project.name} ${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

/** Valor de um campo datetime-local na hora de Cabo Verde (UTC−1), daqui a `ms`. */
const cvLocal = (ms: number) =>
  new Date(Date.now() + ms - 60 * 60 * 1000).toISOString().slice(0, 16);

const formAlert = (page: Page) => page.locator('main [role=alert]').first();
const statusMessage = (page: Page) => page.locator('main [role=status]').first();
const question = (page: Page, n: number) => page.getByRole('group', { name: `Pergunta ${n}` });

async function expectNoA11yViolations(page: Page) {
  // Depois de uma navegação do lado do cliente, o Next põe o título a seguir ao conteúdo.
  await expect(page).toHaveTitle(/\S/);
  const { violations } = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze();
  expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(' | ')}`)).toEqual([]);
}

test.describe('consultas', () => {
  test('criar com o questionário (erros junto à pergunta) → publicar → fechar', async ({
    page,
  }, info) => {
    await signInAsEditor(page, '/consultas');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Consultas');
    await page.getByRole('link', { name: 'Nova consulta' }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Nova consulta');

    const title = unique(info);
    await page.getByLabel('Título', { exact: true }).fill(title);
    // Pergunta de escolha com uma só opção: o erro aparece junto às opções dessa pergunta.
    const q1 = question(page, 1);
    await q1.getByLabel('Texto da pergunta').fill('[DEMO] Concorda?');
    await q1.getByLabel('Opções (uma por linha)').fill('Sim');
    await page.getByRole('button', { name: 'Criar rascunho' }).click();
    await expect(formAlert(page)).toHaveText('Corrija os campos assinalados.');
    await expect(q1.getByLabel('Opções (uma por linha)')).toHaveAccessibleDescription(
      /Indique de 2 a 10 opções diferentes/,
    );
    await expect(page.getByLabel('Título', { exact: true })).toHaveValue(title);
    await expectNoA11yViolations(page);

    await q1.getByLabel('Opções (uma por linha)').fill('Sim\nNão');
    const q2 = question(page, 2);
    await q2.getByLabel('Tipo').selectOption('scale');
    await q2.getByLabel('Texto da pergunta').fill('[DEMO] Prioridade?');
    await page.getByLabel('Fecha em').fill(cvLocal(2 * 24 * 60 * 60 * 1000));
    await page.getByRole('button', { name: 'Criar rascunho' }).click();
    await expect(page).toHaveURL(/\/consultas\/[0-9a-f-]+\?feito=created$/);
    await expect(statusMessage(page)).toHaveText('Rascunho criado. Pode continuar a editar.');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(title);

    await page.getByRole('button', { name: 'Publicar' }).click();
    await expect(statusMessage(page)).toHaveText('Consulta publicada.');
    // Publicada: o questionário fica só de leitura.
    await expect(page.getByRole('button', { name: 'Guardar rascunho' })).toHaveCount(0);
    await expect(page.getByText('[DEMO] Prioridade?')).toBeVisible();

    await page.getByRole('button', { name: 'Fechar agora' }).click();
    await expect(statusMessage(page)).toHaveText('Consulta fechada.');
    await page.getByRole('link', { name: 'Relatório' }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(`Relatório: ${title}`);
    await expectNoA11yViolations(page);
  });

  test('relatório da consulta fechada: comentários anónimos e CSV', async ({ page }) => {
    await signInAsEditor(page, '/consultas/00000000-0000-4000-9000-000000000980/relatorio');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(
      'Relatório: [DEMO] Consulta E2E fechada',
    );
    await expect(page.getByText('[DEMO] Um comentário anónimo')).toBeVisible();
    await expect(page.getByRole('row', { name: /Concordo em parte/ })).toContainText('50%');
    await expectNoA11yViolations(page);

    const csv = await page.request.get(
      '/consultas/00000000-0000-4000-9000-000000000980/relatorio.csv',
    );
    expect(csv.status()).toBe(200);
    expect(csv.headers()['content-type']).toContain('text/csv');
    const text = await csv.text();
    expect(text).toContain('Pergunta;Tipo;Resposta;Contagem;Percentagem');
    expect(text).toContain('[DEMO] Um comentário anónimo');
  });

  test('consulta aberta: sem relatório antes de fechar; as das organizações não estão aqui', async ({
    page,
  }) => {
    await signInAsEditor(page, '/consultas/00000000-0000-4000-9000-000000000960/relatorio');
    await expect(page.getByRole('main').getByRole('alert')).toHaveText(
      'O relatório só existe depois de a consulta fechar.',
    );
    // A consulta sobre uma proposta do Movimento Libertário é dele, não da plataforma (3B.7).
    await page.goto('/consultas');
    await expect(page.getByText('[DEMO] Consulta E2E aberta', { exact: true })).toHaveCount(0);
  });
});
