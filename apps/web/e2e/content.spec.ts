import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

async function expectNoA11yViolations(page: Page) {
  // Depois de uma navegação do lado do cliente, o Next põe o título a seguir ao conteúdo.
  await expect(page).toHaveTitle(/\S/);
  const { violations } = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze();
  expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(' | ')}`)).toEqual([]);
}

test.describe('propostas', () => {
  test('lista com paginação por cursor', async ({ page }) => {
    await page.goto('/propostas');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Propostas');
    await expect(page.getByRole('heading', { level: 2, name: /Proposta E2E/ })).toHaveCount(12);

    await page.getByRole('link', { name: 'Página seguinte' }).click();
    await expect(page).toHaveURL(/cursor=12/);
    await expect(page.getByRole('heading', { level: 2, name: /Proposta E2E/ })).toHaveCount(2);
    await expect(page.getByRole('link', { name: 'Página seguinte' })).toHaveCount(0);
    await page.getByRole('link', { name: 'Voltar à primeira página' }).click();
    await expect(page).not.toHaveURL(/cursor=/);
  });

  test('filtros por GET: estado e concelho, partilháveis no URL', async ({ page }) => {
    await page.goto('/propostas');
    const form = page.getByRole('form', { name: 'Filtrar propostas' });
    await form.getByLabel('Estado').selectOption('approved');
    await form.getByLabel('Concelho').selectOption('sal');
    await form.getByRole('button', { name: 'Aplicar filtros' }).click();

    await expect(page).toHaveURL(/estado=approved/);
    await expect(page).toHaveURL(/concelho=sal/);
    const titles = page.getByRole('heading', { level: 2, name: /Proposta E2E/ });
    await expect(titles).not.toHaveCount(0);
    // Só propostas aprovadas (o selo de estado; "Em consulta" continua como opção do filtro).
    await expect(page.locator('[data-status]:not([data-status="approved"])')).toHaveCount(0);
    await expect(form.getByLabel('Estado')).toHaveValue('approved');

    await form.getByRole('link', { name: 'Limpar filtros' }).click();
    await expect(page).toHaveURL(/\/propostas$/);
  });

  test('filtro sem resultados e valores inválidos no URL', async ({ page }) => {
    await page.goto('/propostas?setor=saude');
    await expect(page.getByText('Nenhuma proposta corresponde a estes filtros.')).toBeVisible();
    // Valor desconhecido: é ignorado, nunca dá erro.
    await page.goto('/propostas?estado=inventado&concelho=NAO_VALIDO');
    await expect(page.getByRole('heading', { level: 2, name: /Proposta E2E/ })).toHaveCount(12);
  });

  test('detalhe: secções, ficha, fontes e caminho de navegação', async ({ page }) => {
    await page.goto('/propostas/e2e-proposta-2');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('[DEMO] Proposta E2E 2');
    await expect(page).toHaveTitle(/\[DEMO\] Proposta E2E 2/);
    for (const section of ['Problema', 'Diagnóstico', 'Objetivo', 'Solução', 'Beneficiários']) {
      await expect(page.getByRole('heading', { level: 2, name: section })).toBeVisible();
    }
    await expect(page.getByText('Praia', { exact: true })).toBeVisible();
    await expect(page.getByText('Não definido')).toBeVisible();
    await expect(page.getByText('Versão 2')).toBeVisible();

    const source = page.getByRole('link', { name: '[DEMO] Fonte de exemplo' });
    await expect(source).toHaveAttribute('rel', 'noopener noreferrer');
    // URL perigoso nunca vira ligação.
    await expect(page.getByRole('link', { name: '[DEMO] Ligação perigosa' })).toHaveCount(0);
    await expect(page.getByText('[DEMO] Ligação perigosa')).toBeVisible();

    const crumbs = page.getByRole('navigation', { name: 'Caminho' });
    await expect(crumbs.getByText('[DEMO] Proposta E2E 2')).toHaveAttribute('aria-current', 'page');
    await crumbs.getByRole('link', { name: 'Propostas' }).click();
    await expect(page).toHaveURL(/\/propostas$/);
  });

  test('proposta inexistente: 404', async ({ page }) => {
    const res = await page.goto('/propostas/nao-existe');
    expect(res?.status()).toBe(404);
  });

  test('lista e detalhe sem violações de acessibilidade', async ({ page }) => {
    await page.goto('/propostas');
    await expectNoA11yViolations(page);
    await page.goto('/propostas/e2e-proposta-1');
    await expectNoA11yViolations(page);
  });
});

test.describe('media', () => {
  test('hub com notícias e artigos', async ({ page }) => {
    await page.goto('/media');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Media');
    await expect(page.getByRole('link', { name: '[DEMO] Notícia E2E 1' })).toBeVisible();
    await expect(page.getByRole('link', { name: '[DEMO] Artigo E2E 1' })).toHaveAttribute(
      'href',
      '/organizacoes/libertario/media/artigos/e2e-artigo-1',
    );
    await expectNoA11yViolations(page);
  });

  test('notícia: Markdown renderizado, HTML cru nunca interpretado', async ({ page }) => {
    await page.goto('/media/noticias/e2e-noticia-1');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('[DEMO] Notícia E2E 1');
    await expect(
      page.getByRole('heading', { level: 2, name: 'Subtítulo de exemplo' }),
    ).toBeVisible();
    await expect(page.getByRole('link', { name: 'ligação externa' })).toHaveAttribute(
      'rel',
      'noopener noreferrer',
    );
    await expect(page.locator('#html-cru')).toHaveCount(0);
    expect(await page.evaluate(() => (window as { __xss?: boolean }).__xss)).toBeUndefined();

    const ld = JSON.parse(
      (await page.locator('script[type="application/ld+json"]').textContent()) ?? '{}',
    );
    expect(ld).toMatchObject({ '@type': 'NewsArticle', headline: '[DEMO] Notícia E2E 1' });
    await expectNoA11yViolations(page);
  });

  test('artigo aberto pelo caminho das notícias vai para o caminho certo', async ({ page }) => {
    await page.goto('/media/noticias/e2e-artigo-1');
    await expect(page).toHaveURL(/\/media\/artigos\/e2e-artigo-1$/);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('[DEMO] Artigo E2E 1');
  });
});

test.describe('documentos', () => {
  test('lista filtrada por categoria', async ({ page }) => {
    await page.goto('/documentos');
    await expect(page.getByRole('heading', { level: 2, name: /Documento E2E/ })).toHaveCount(4);
    const form = page.getByRole('form', { name: 'Filtrar documentos' });
    await form.getByLabel('Categoria').selectOption('statutes');
    await form.getByRole('button', { name: 'Aplicar' }).click();
    await expect(page).toHaveURL(/categoria=statutes/);
    await expect(page.getByRole('heading', { level: 2, name: /Documento E2E/ })).toHaveCount(1);
    await expectNoA11yViolations(page);
  });

  test('detalhe com histórico de versões', async ({ page }) => {
    await page.goto('/documentos/e2e-documento-1');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('[DEMO] Documento E2E 1');
    await expect(page.getByRole('heading', { name: 'Histórico de versões' })).toBeVisible();
    await expect(page.getByText('Versão em vigor')).toBeVisible();
    // PDF da versão em vigor: a ligação vai à API, que redireciona para uma ligação temporária.
    const download = page.getByRole('link', { name: /^Descarregar PDF/ });
    await expect(download).toHaveAttribute(
      'href',
      /\/api\/v1\/documents\/e2e-documento-1\/versions\/2\/file\?locale=pt-PT$/,
    );
    await expect(download).toContainText('1,2 MB');
    await expect(
      page.getByRole('link', { name: 'Descarregar o PDF da versão 2 (1,2 MB)' }),
    ).toBeVisible();
    // A versão 1 não tem ficheiro: sem ligação.
    await expect(page.getByRole('link', { name: /versão 1/ })).toHaveCount(0);
    await expectNoA11yViolations(page);
  });

  test('documento sem ficheiro: aviso, sem ligação de download', async ({ page }) => {
    await page.goto('/documentos/e2e-documento-2');
    await expect(page.getByText('Ficheiro ainda não disponível')).toBeVisible();
    await expect(page.getByRole('link', { name: /Descarregar/ })).toHaveCount(0);
  });
});

test.describe('conteúdo noutros idiomas', () => {
  test('tradução automática: conteúdo traduzido e página não indexável', async ({ page }) => {
    await page.goto('/fr/propostas/e2e-proposta-1');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('[fr] [DEMO] Proposta E2E 1');
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex/);
  });

  test('inglês sem conteúdo próprio: estado vazio, nunca erro', async ({ page }) => {
    await page.goto('/en/propostas');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Proposals');
    await expect(page.getByText('No proposals match these filters.')).toBeVisible();
  });

  test('sitemap inclui o conteúdo em português', async ({ request }) => {
    const xml = await (await request.get('/sitemap.xml')).text();
    expect(xml).toContain('/propostas/e2e-proposta-1');
    expect(xml).toContain('/media/artigos/e2e-artigo-1');
    expect(xml).toContain('/documentos/e2e-documento-1');
    expect(xml).not.toContain('/fr/');
  });
});
