import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { signIn } from './accounts';

/**
 * Organizações na web (ADR-019, 3B.5a) contra a API simulada
 * (apps/web/e2e/mock-console.mjs): os partidos e as associações verificados, por ordem
 * alfabética e sem destaques, e a página de cada uma com a sua cor (tons acessíveis).
 */

async function expectNoA11yViolations(page: Page) {
  await expect(page).toHaveTitle(/\S/);
  const { violations } = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze();
  expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(' | ')}`)).toEqual([]);
}

test.describe('organizações', () => {
  test('partidos e associações por ordem alfabética, sem destaques', async ({ page }) => {
    await page.goto('/organizacoes');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Organizações');

    const parties = page.getByRole('list', { name: 'Partidos' });
    await expect(parties.getByRole('link')).toHaveText(['[DEMO] Partido E2E']);
    const associations = page.getByRole('list', { name: 'Associações' });
    const names = await associations.getByRole('heading', { level: 3 }).allTextContents();
    expect(names).toContain('Movimento Libertário');
    expect(names.indexOf('[DEMO] Associação Alfa E2E')).toBeLessThan(
      names.indexOf('[DEMO] Associação Zeta E2E'),
    );
    await expectNoA11yViolations(page);
  });

  test('a página de uma organização: a cor dela, o que faz e os contactos', async ({ page }) => {
    await page.goto('/organizacoes');
    await page.getByRole('link', { name: '[DEMO] Associação Zeta E2E' }).click();
    await expect(page).toHaveURL(/\/organizacoes\/demo-associacao-zeta-e2e$/);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('[DEMO] Associação Zeta E2E');
    await expect(page.getByText('Associação · AZ')).toBeVisible();
    await expect(page.getByText('Verificada pela equipa da plataforma')).toBeVisible();
    await expect(page.getByRole('link', { name: 'geral@zeta.e2e.test' })).toHaveAttribute(
      'href',
      'mailto:geral@zeta.e2e.test',
    );
    await expect(page.getByText('Organização de demonstração (DEMO).')).toBeVisible();
    // Todas aceitam quem as segue ou pede a filiação (3B.6); conteúdo próprio, ainda não.
    const participate = page.getByRole('region', { name: 'Participar' });
    await expect(participate.getByRole('link', { name: 'Seguir' })).toHaveAttribute(
      'href',
      '/organizacoes/demo-associacao-zeta-e2e/membro#seguir',
    );
    await expect(participate.getByRole('link', { name: 'Pedir a filiação' })).toHaveAttribute(
      'href',
      '/organizacoes/demo-associacao-zeta-e2e/membro#filiacao',
    );
    // Sondagens e consultas: todas as organizações as têm (3B.7), no caminho delas.
    const zeta = page.getByRole('region', { name: 'Nesta base' });
    await expect(zeta.getByRole('link', { name: 'Sondagens' })).toHaveAttribute(
      'href',
      '/organizacoes/demo-associacao-zeta-e2e/sondagens',
    );
    await expect(zeta.getByRole('link', { name: 'Consultas' })).toHaveAttribute(
      'href',
      '/organizacoes/demo-associacao-zeta-e2e/consultas',
    );
    // O conteúdo também (3B.8c), e a transparência (3B.9b).
    await expect(zeta.getByRole('link', { name: 'Propostas' })).toHaveAttribute(
      'href',
      '/organizacoes/demo-associacao-zeta-e2e/propostas',
    );
    await expect(zeta.getByRole('link', { name: 'Transparência' })).toHaveAttribute(
      'href',
      '/organizacoes/demo-associacao-zeta-e2e/transparencia',
    );
    await expectNoA11yViolations(page);
  });

  test('o conteúdo de cada organização fica na página dela; as ligações de antes levam lá', async ({
    page,
  }) => {
    await page.goto('/organizacoes/demo-partido-e2e/media/noticias');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Notícias');
    await expect(page.getByText('Notícias e artigos de [DEMO] Partido E2E.')).toBeVisible();
    await expect(page.getByRole('link', { name: '[DEMO] Notícia do partido E2E' })).toHaveAttribute(
      'href',
      '/organizacoes/demo-partido-e2e/media/noticias/e2e-noticia-partido',
    );
    // As do Movimento Libertário não aparecem aqui.
    await expect(page.getByRole('link', { name: '[DEMO] Notícia E2E 1' })).toHaveCount(0);
    await expectNoA11yViolations(page);

    // Pela página de outra organização (ex.: uma ligação de antes da 3B.8c): vai para a dona.
    await page.goto('/organizacoes/libertario/media/noticias/e2e-noticia-partido');
    await expect(page).toHaveURL(
      /\/organizacoes\/demo-partido-e2e\/media\/noticias\/e2e-noticia-partido$/,
    );
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(
      '[DEMO] Notícia do partido E2E',
    );
    await expect(
      page
        .getByRole('navigation', { name: 'Caminho' })
        .getByRole('link', { name: '[DEMO] Partido E2E' }),
    ).toHaveAttribute('href', '/organizacoes/demo-partido-e2e');
  });

  test('o Movimento Libertário é uma base como as outras; sem contactos, di-lo', async ({
    page,
  }) => {
    await page.goto('/organizacoes/libertario');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Movimento Libertário');
    // As secções que já tem (as de antes da Fase 3B).
    const base = page.getByRole('region', { name: 'Nesta base' });
    await expect(base.getByRole('link', { name: 'Propostas' })).toHaveAttribute(
      'href',
      '/organizacoes/libertario/propostas',
    );
    // Participar tem secção própria, como em todas.
    await expect(base.getByRole('link', { name: 'Tornar-me membro' })).toHaveCount(0);
    await expect(
      page.getByRole('region', { name: 'Participar' }).getByRole('link', { name: 'Seguir' }),
    ).toBeVisible();
    await expect(
      page.getByText('Esta organização ainda não tem contactos públicos.'),
    ).toBeVisible();
    // Uma cor amarela pura também fica legível (tons ajustados).
    await page.goto('/organizacoes/demo-associacao-alfa-e2e');
    await expectNoA11yViolations(page);
  });

  test('notícias internas: só os filiados as veem, com a etiqueta (3B.8d)', async ({ page }) => {
    const list = '/organizacoes/demo-partido-e2e/media/noticias';
    const title = '[DEMO] Notícia interna do partido E2E';
    await page.goto(list);
    await expect(page.getByRole('link', { name: '[DEMO] Notícia do partido E2E' })).toBeVisible();
    await expect(page.getByRole('link', { name: title })).toHaveCount(0);
    expect((await page.goto(`${list}/e2e-noticia-interna-partido`))?.status()).toBe(404);

    // O filiado do partido vê-a, com a etiqueta (na lista e na página dela).
    await page.goto(`/entrar?next=${encodeURIComponent(list)}`);
    await signIn(page, 'membro@e2e.test');
    await expect(page).toHaveURL(new RegExp(`${list}$`));
    const item = page.getByRole('article').filter({ hasText: title });
    await expect(item.getByText('Interno: só filiados')).toBeVisible();
    await item.getByRole('link', { name: title }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(title);
    await expect(page.getByText('Interno: só filiados')).toBeVisible();
    await expectNoA11yViolations(page);
  });

  test('o símbolo na página da organização; sem símbolo, as iniciais (3B.5d)', async ({ page }) => {
    await page.goto('/organizacoes/demo-partido-e2e');
    const symbol = page.locator('header img[src*="/organizations/demo-partido-e2e/symbol?v=e2e1"]');
    await expect(symbol).toBeVisible();
    await expect.poll(() => symbol.evaluate((el) => (el as HTMLImageElement).naturalWidth)).toBe(1);
    await expectNoA11yViolations(page);
    // Na lista: o partido com o símbolo; a Zeta (sem símbolo) com a sigla.
    await page.goto('/organizacoes');
    const zeta = page.getByRole('listitem').filter({ hasText: '[DEMO] Associação Zeta E2E' });
    await expect(zeta.getByText('AZ', { exact: true })).toBeVisible();
    await expect(
      page
        .getByRole('listitem')
        .filter({ hasText: '[DEMO] Partido E2E' })
        .locator('img[src*="/organizations/demo-partido-e2e/symbol"]'),
    ).toBeVisible();
  });

  test('organização que não existe ou não está verificada: 404', async ({ page }) => {
    const res = await page.goto('/organizacoes/nao-existe');
    expect(res?.status()).toBe(404);
  });

  test('em inglês', async ({ page }) => {
    await page.goto('/en/organizacoes');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Organisations');
    await expect(page.getByRole('heading', { name: 'Parties' })).toBeVisible();
  });
});
