import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { API } from './accounts';

/** Transparência (entrega 3.2b) contra a API simulada (e2e/mock-finance.mjs). */
async function expectNoA11yViolations(page: Page) {
  // Depois de uma navegação do lado do cliente, o Next põe o título a seguir ao conteúdo.
  await expect(page).toHaveTitle(/\S/);
  const { violations } = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze();
  expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(' | ')}`)).toEqual([]);
}

test.describe('Transparência', () => {
  test('resumo do ano: totais, categorias, doações sem nomes, fornecedores, mês a mês', async ({
    page,
  }) => {
    await page.goto('/transparencia');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Transparência');
    await expect(
      page.getByRole('navigation', { name: 'Anos com contas publicadas' }),
    ).toContainText('2026');

    const totals = page.getByRole('region', { name: 'Totais de 2026' });
    // A despesa anulada (999) não conta: 30 000 + 8200.
    await expect(totals).toContainText(/Despesas\s*38\s200,00\sCVE/);
    await expect(totals).toContainText(/Doações\s*35\s000,00\sCVE/);

    const expenses = page.getByRole('list', { name: 'Despesas por categoria' });
    await expect(expenses.getByRole('listitem')).toHaveCount(2);
    await expect(expenses).toContainText('Renda');

    const donations = page.getByRole('region', { name: 'Doações por tipo de doador' });
    await expect(donations).toContainText('Particular');
    await expect(donations).toContainText('1 doação');
    // Nunca nomes de doadores nem de pessoas.
    await expect(page.getByText('Pessoa singular').first()).toBeVisible();

    await expect(page.getByRole('list', { name: 'Organizações que mais receberam' })).toContainText(
      '[DEMO] Imobiliária E2E, Lda.',
    );
    await expect(
      page.getByRole('table', { name: 'Receitas, despesas e doações de 2026, por mês' }),
    ).toContainText('janeiro');
    await expect(
      page.getByText('Ainda não há relatórios nem auditorias publicados.'),
    ).toBeVisible();
    await expect(
      page.getByRole('link', { name: 'Descarregar as entradas de 2026 (CSV)' }),
    ).toHaveAttribute(
      'href',
      // As contas da organização da página (3B.9a).
      `${API}/api/v1/finance/entries.csv?year=2026&organization=libertario`,
    );
    // O relatório em PDF (ADR-018) abre noutro separador, no idioma da página.
    const pdf = page.getByRole('link', { name: 'Relatório de 2026 (PDF)' });
    await expect(pdf).toHaveAttribute(
      'href',
      `${API}/api/v1/finance/report.pdf?year=2026&locale=pt-PT&organization=libertario`,
    );
    await expect(pdf).toHaveAttribute('target', '_blank');
    await expectNoA11yViolations(page);
  });

  test('entradas por tipo; anulada com o motivo; documento de suporte', async ({ page }) => {
    await page.goto('/transparencia/entradas?ano=2026');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Entradas');
    const list = page.getByRole('list', { name: 'Entradas' });
    await expect(list.getByRole('listitem')).toHaveCount(6);
    await expect(list).toContainText('Anulada: [DEMO] Lançada em duplicado.');
    await expect(
      list.getByRole('link', { name: 'Documento de suporte: [DEMO] Documento E2E 4' }),
    ).toHaveAttribute('href', '/organizacoes/libertario/documentos/e2e-documento-4');
    await expectNoA11yViolations(page);

    await page
      .getByRole('navigation', { name: 'Tipo de entrada' })
      .getByRole('link', { name: 'Doações' })
      .click();
    await expect(page).toHaveURL(/tipo=donation/);
    const donations = page.getByRole('list', { name: 'Doações' });
    await expect(donations.getByRole('listitem')).toHaveCount(2);
    await expect(donations).toContainText('Quem: Particular');
    await expect(donations).toContainText('Quem: Empresa ou instituição');
  });
});
