import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

const isMobile = (name: string) => name === 'mobile';

test.describe('homepage', () => {
  test('é a página da plataforma: organizações e o que é de todos, sem lema de ninguém', async ({
    page,
  }) => {
    await page.goto('/');
    await expect(page).toHaveTitle(/REPÚBLICA/);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(
      'Participar é mais fácil aqui',
    );
    await expect(page.getByText(/Ambiente de demonstração/)).toBeVisible();
    // As organizações por ordem alfabética (vindas da API simulada), nenhuma em destaque.
    const organizations = page.getByRole('list', { name: 'Organizações' });
    await expect(organizations.getByRole('link', { name: 'Movimento Libertário' })).toBeVisible();
    await expect(organizations.getByRole('link', { name: '[DEMO] Partido E2E' })).toBeVisible();
    // O que é de todos.
    await expect(page.getByRole('link', { name: 'Consultas e sondagens' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Observatório' })).toBeVisible();
    // O lema e os princípios do movimento já não estão aqui.
    await expect(page.getByText('Os nossos princípios')).toHaveCount(0);
    await page.getByRole('link', { name: 'Sobre a plataforma' }).first().click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Sobre a plataforma');
    await expect(page.getByText(/não é um partido nem toma posições políticas/)).toBeVisible();
  });

  test('não tem violações de acessibilidade (WCAG 2.2 AA)', async ({ page }) => {
    await page.goto('/');
    const { violations } = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
      .analyze();
    expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(' | ')}`)).toEqual(
      [],
    );
  });

  test('não tem deslocamento horizontal', async ({ page }) => {
    await page.goto('/');
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    expect(overflow).toBeLessThanOrEqual(0);
  });

  test('ligação "saltar para o conteúdo" é a primeira paragem do teclado', async ({
    page,
  }, info) => {
    test.skip(isMobile(info.project.name), 'teclado: só desktop');
    await page.goto('/');
    await page.keyboard.press('Tab');
    const skip = page.getByRole('link', { name: 'Saltar para o conteúdo' });
    await expect(skip).toBeFocused();
    await expect(skip).toBeVisible();
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(/#conteudo$/);
  });

  test('tem dados estruturados (Schema.org) e metadados de idioma', async ({ page }) => {
    await page.goto('/');
    const ld = JSON.parse(
      (await page.locator('script[type="application/ld+json"]').textContent()) ?? '{}',
    );
    expect(ld).toMatchObject({ '@type': 'Organization', name: 'REPÚBLICA' });
    await expect(page.locator('html')).toHaveAttribute('lang', 'pt-PT');
    await expect(page.locator('link[rel="alternate"][hreflang="en"]')).toHaveCount(1);
  });
});

test.describe('navegação', () => {
  test('desktop: sidebar com a página atual marcada', async ({ page }, info) => {
    test.skip(isMobile(info.project.name), 'sidebar: só desktop');
    await page.goto('/');
    const nav = page.getByRole('navigation', { name: 'Navegação principal' });
    await expect(nav.getByRole('link', { name: 'Início' })).toHaveAttribute('aria-current', 'page');
    await nav.getByRole('link', { name: 'Ágora' }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Ágora');
    await expect(nav.getByRole('link', { name: 'Ágora' })).toHaveAttribute('aria-current', 'page');
  });

  test('telemóvel: barra inferior e menu completo acessível', async ({ page }, info) => {
    test.skip(!isMobile(info.project.name), 'menu móvel: só telemóvel');
    await page.goto('/');
    await expect(page.getByRole('navigation', { name: 'Navegação rápida' })).toBeVisible();

    await page.getByRole('button', { name: 'Abrir menu' }).click();
    const menu = page.getByRole('dialog', { name: 'Navegação principal' });
    await expect(menu).toBeVisible();
    await menu.getByRole('link', { name: 'Organizações' }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Organizações');
    await expect(menu).toBeHidden();
  });

  test('o menu do telemóvel fecha com Esc', async ({ page }, info) => {
    test.skip(!isMobile(info.project.name), 'menu móvel: só telemóvel');
    await page.goto('/');
    await page.getByRole('button', { name: 'Abrir menu' }).click();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toBeHidden();
  });

  test('troca de idioma mantém a página', async ({ page }) => {
    await page.goto('/sobre');
    await page.getByRole('button', { name: /Idioma:/ }).click();
    await page.getByRole('link', { name: 'English' }).click();
    await expect(page).toHaveURL(/\/en\/sobre$/);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('About the platform');
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  });

  test('caminho inexistente: 404 localizado', async ({ page }) => {
    const res = await page.goto('/isto/nao/existe');
    expect(res?.status()).toBe(404);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Página não encontrada');
  });
});

test.describe('SEO', () => {
  test('sitemap com todas as secções e hreflang', async ({ request }) => {
    const xml = await (await request.get('/sitemap.xml')).text();
    expect(xml).toContain('/propostas');
    expect(xml).toContain('hreflang="en"');
  });

  test('fora de produção, robots.txt bloqueia a indexação', async ({ request }) => {
    expect(await (await request.get('/robots.txt')).text()).toContain('Disallow: /');
  });
});

test.describe('deteção de idioma', () => {
  test.use({ locale: 'en-US' });

  test('um navegador em inglês é encaminhado para /en (pode sempre mudar)', async ({ page }) => {
    await page.goto('/');
    await expect(page).toHaveURL(/\/en$/);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Taking part is easier here');
    await page.getByRole('button', { name: /Language:/ }).click();
    await page.getByRole('link', { name: 'Português' }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(
      'Participar é mais fácil aqui',
    );
  });
});

test.describe('tema escuro', () => {
  test.use({ colorScheme: 'dark' });

  test('sem violações de acessibilidade no tema escuro', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(15, 34, 64)');
    const { violations } = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
      .analyze();
    expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(' | ')}`)).toEqual(
      [],
    );
  });
});

test.describe('endereços antigos (3B.5c)', () => {
  test('passam para dentro do Movimento Libertário, no mesmo idioma', async ({ page }) => {
    const res = await page.request.get('/propostas/e2e-proposta-1', { maxRedirects: 0 });
    expect(res.status()).toBe(308);
    expect(res.headers().location).toMatch(
      /\/organizacoes\/libertario\/propostas\/e2e-proposta-1$/,
    );
    const en = await page.request.get('/en/participar/membro', { maxRedirects: 0 });
    expect(en.headers().location).toMatch(/\/en\/organizacoes\/libertario\/membro$/);
    await page.goto('/movimento');
    await expect(page).toHaveURL(/\/organizacoes\/libertario$/);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Movimento Libertário');
  });

  test('todas as organizações têm as secções; uma que não existe, não', async ({ page }) => {
    // A transparência em todas (3B.9b), sempre pública: sem contas, diz que ainda não há.
    const res = await page.goto('/organizacoes/demo-partido-e2e/transparencia');
    expect(res?.status()).toBe(200);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Transparência');
    expect((await page.goto('/organizacoes/demo-partido-e2e/propostas'))?.status()).toBe(200);
    expect((await page.goto('/organizacoes/nao-existe/transparencia'))?.status()).toBe(404);
  });
});
