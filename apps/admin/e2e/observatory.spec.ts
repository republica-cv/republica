import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page, type TestInfo } from '@playwright/test';

/** Observatório no painel (entrega 3.1c) contra a API simulada (apps/web/e2e/mock-indicators.mjs). */

async function signInAsEditor(page: Page, path: string) {
  await page.goto(path);
  await page.getByLabel('Email').fill('editor@e2e.test');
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
  `[DEMO] Indicador ${info.project.name} ${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

test.describe('Observatório no painel', () => {
  test('criar com fonte, colar valores, publicar e arquivar', async ({ page }, info) => {
    await signInAsEditor(page, '/dados');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Observatório', {
      timeout: 20_000,
    });
    const nav = page.getByRole('navigation', { name: 'Navegação do painel' });
    await expect(nav.getByRole('link', { name: 'Observatório' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    await expect(page.getByRole('link', { name: '[DEMO] Taxa de desemprego E2E' })).toBeVisible();
    await expectNoA11yViolations(page);

    // Sem fonte https não há indicador.
    const title = unique(info);
    await page.getByRole('link', { name: 'Novo indicador' }).click();
    await page.getByLabel('Tema').selectOption({ label: 'Energia' });
    await page.getByLabel('Título').fill(title);
    await page.getByLabel('Unidade', { exact: true }).fill('%');
    await page.getByLabel('Nome da fonte').fill('[DEMO] Fonte do painel');
    await page.getByLabel('Página da fonte (https)').fill('http://example.org');
    await page
      .getByLabel('Metodologia', { exact: true })
      .fill('[DEMO] Valores inventados para o teste do painel.');
    await page.getByRole('button', { name: 'Criar o indicador' }).click();
    await expect(page.getByText('Ligação inválida: comece por https://')).toBeVisible();
    await page.getByLabel('Página da fonte (https)').fill('https://example.org/painel');
    await page.getByRole('button', { name: 'Criar o indicador' }).click();
    await expect(
      page.getByText('Indicador criado em rascunho. Acrescente os valores.'),
    ).toBeVisible({
      timeout: 20_000,
    });

    // Publicar sem valores é recusado.
    await page.getByRole('button', { name: 'Publicar' }).click();
    await expect(page.getByText('Acrescente pelo menos um valor antes de publicar.')).toBeVisible();

    // Linhas com problemas ficam assinaladas e nada se guarda.
    const values = page.getByLabel(/Valores: um período por linha/);
    await values.fill('2022;10,5\n2023-03;11\n2024;12,1;provisório');
    await page.getByRole('button', { name: 'Guardar os valores' }).click();
    await expect(page.getByText('Linha 2: o período não tem a forma da frequência.')).toBeVisible();
    await expectNoA11yViolations(page);
    await page
      .getByLabel(/Valores: um período por linha/)
      .fill('2022;10,5\n2023\t11\n2024;12,1;provisório');
    await page.getByRole('button', { name: 'Guardar os valores' }).click();
    await expect(page.getByText('Valores guardados.')).toBeVisible();
    await expect(page.getByRole('slider', { name: /de 2022 a 2024/ })).toBeVisible();

    await page.getByRole('button', { name: 'Publicar' }).click();
    await expect(page.getByText('Indicador publicado.')).toBeVisible();
    await expect(page.getByRole('link', { name: 'Ver no site' })).toHaveAttribute(
      'href',
      /\/dados\/demo-indicador-/,
    );
    await page.getByRole('button', { name: 'Arquivar' }).click();
    await expect(page.getByText('Indicador arquivado.')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Voltar a publicar' })).toBeVisible();
  });

  test('a frequência fica bloqueada quando já há valores', async ({ page }) => {
    await signInAsEditor(page, '/dados?estado=published');
    await page.getByRole('link', { name: '[DEMO] Taxa de desemprego E2E' }).click();
    await expect(page.getByLabel('Frequência')).toHaveValue('Anual');
    await expect(page.getByText('A frequência só muda enquanto não houver valores.')).toBeVisible();
    await expect(page.getByLabel(/Valores: um período por linha/)).toHaveValue(
      '2021;14,5\n2022;13\n2023;12,3;provisório',
    );
  });
});
