import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { API } from './accounts';

/** Observatório (entrega 3.1b) contra a API simulada (e2e/mock-indicators.mjs). */
async function expectNoA11yViolations(page: Page) {
  // Depois de uma navegação do lado do cliente, o Next põe o título a seguir ao conteúdo.
  await expect(page).toHaveTitle(/\S/);
  const { violations } = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze();
  expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(' | ')}`)).toEqual([]);
}

test.describe('Observatório', () => {
  test('indicadores por tema, com o valor mais recente, a variação e a fonte', async ({ page }) => {
    await page.goto('/dados');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Observatório');
    const card = page.getByRole('article', { name: '[DEMO] Taxa de desemprego E2E' });
    await expect(card).toContainText('12,3%');
    await expect(card).toContainText('Valor mais recente, 2023');
    await expect(card).toContainText('Menos 0,7 p.p. face a 2022');
    await expect(card).toContainText('Fonte: [DEMO] Fonte E2E');
    // Rascunhos nunca aparecem.
    await expect(page.getByText('[DEMO] Rascunho E2E')).toHaveCount(0);
    await expectNoA11yViolations(page);

    await page
      .getByRole('navigation', { name: 'Temas' })
      .getByRole('link', { name: 'Turismo' })
      .click();
    await expect(page).toHaveURL(/\/dados\?tema=tourism$/);
    await expect(page.getByRole('heading', { level: 2 })).toHaveText(['Turismo']);
    await expect(page.getByRole('article', { name: '[DEMO] Hóspedes E2E' })).toContainText(
      /58\s000 hóspedes/,
    );
    await expect(page.getByText('[DEMO] Taxa de desemprego E2E')).toHaveCount(0);
  });

  test('um indicador: gráfico com teclado, tabela, fonte, metodologia e CSV', async ({
    page,
    request,
  }) => {
    await page.goto('/dados/e2e-taxa-de-desemprego');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(
      '[DEMO] Taxa de desemprego E2E',
    );
    await expect(
      page.getByText('Indicador de demonstração: os números e a fonte são fictícios.'),
    ).toBeVisible();

    const chart = page.getByRole('slider', { name: /de 2021 a 2023/ });
    await chart.focus();
    await expect(chart).toHaveAttribute('aria-valuetext', '2023: 12,3% (provisório)');
    await page.keyboard.press('Home');
    await expect(chart).toHaveAttribute('aria-valuetext', '2021: 14,5%');

    await page.getByText('Ver todos os valores em tabela (3)').click();
    const table = page.getByRole('table', { name: 'Valores de [DEMO] Taxa de desemprego E2E' });
    await expect(table.getByRole('row')).toHaveCount(4);
    await expect(table.getByRole('row', { name: /2023/ })).toContainText('provisório');

    await expect(
      page.getByRole('link', { name: '[DEMO] Fonte E2E (abre o site da fonte)' }),
    ).toHaveAttribute('href', 'https://example.org/e2e');
    await expect(page.getByRole('region', { name: 'Metodologia' })).toContainText(
      'Valores inventados para os testes automáticos.',
    );
    await expectNoA11yViolations(page);

    const csv = page.getByRole('link', { name: 'Descarregar os valores (CSV)' });
    const href = await csv.getAttribute('href');
    expect(href).toBe(`${API}/api/v1/indicators/e2e-taxa-de-desemprego/values.csv`);
    await expect(page.getByRole('link', { name: 'Relatório do indicador (PDF)' })).toHaveAttribute(
      'href',
      `${API}/api/v1/indicators/e2e-taxa-de-desemprego/report.pdf?locale=pt-PT`,
    );
    const body = await (await request.get(href ?? '')).text();
    expect(body.split('\r\n')[0]).toBe('indicator,period,value,unit,source,source_url,note');
  });

  test('mensal: meses por extenso; rascunho dá página não encontrada', async ({ page }) => {
    await page.goto('/dados/e2e-hospedes');
    await expect(page.getByText('Valor mais recente, fevereiro de 2024')).toBeVisible();
    await expect(page.getByText(/Menos 3\s?000 hóspedes face a janeiro de 2024/)).toBeVisible();
    const response = await page.goto('/dados/e2e-rascunho');
    expect(response?.status()).toBe(404);
  });
});
