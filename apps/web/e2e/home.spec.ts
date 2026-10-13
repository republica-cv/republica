import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

const isMobile = (name: string) => name === 'mobile';

test.describe('homepage', () => {
  test('mostra o hero, os dados da API e o aviso de ambiente DEMO', async ({ page }) => {
    await page.goto('/');
    await expect(page).toHaveTitle(/REPÚBLICA/);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(
      'Uma nova República para uma nova era.',
    );
    await expect(page.getByText(/Ambiente de demonstração/)).toBeVisible();
    // Proposta em destaque + lista + contagens reais (vindas da API simulada).
    await expect(page.getByRole('heading', { name: '[DEMO] Proposta E2E 1' })).toBeVisible();
    await expect(page.getByRole('link', { name: '[DEMO] Proposta E2E 2' })).toBeVisible();
    await expect(page.getByText('Em consulta')).toBeVisible();
    await expect(page.getByText('propostas públicas')).toBeVisible();
    await expect(page.getByRole('link', { name: '[DEMO] Notícia E2E 1' })).toBeVisible();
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
    await menu.getByRole('link', { name: 'Transparência' }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Transparência');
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
    await page.goto('/movimento');
    await page.getByRole('button', { name: /^Idioma:/ }).click();
    await page.getByRole('link', { name: 'English' }).click();
    await expect(page).toHaveURL(/\/en\/movimento$/);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('The Movement');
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
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(
      'A new Republic for a new era.',
    );
    await page.getByRole('button', { name: /^Language:/ }).click();
    await page.getByRole('link', { name: 'Português' }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(
      'Uma nova República para uma nova era.',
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
