import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

/**
 * PWA (docs/pwa.md): instalável, offline básico, indicação clara de offline e
 * privacidade (páginas de conta nunca guardadas). O service worker só existe no
 * build de produção: estes testes correm no CI (`next start`).
 */
test.skip(!process.env.CI, 'service worker: só no build de produção (CI)');

/** Espera que o service worker controle a página (instalado e ativo). */
async function waitForServiceWorker(page: Page) {
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  if (!(await page.evaluate(() => Boolean(navigator.serviceWorker.controller)))) {
    await page.reload();
  }
  await expect
    .poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller)))
    .toBe(true);
}

test.describe('instalação', () => {
  test('manifest válido, com ícones (incluindo maskable) e atalhos', async ({ page, request }) => {
    await page.goto('/');
    await expect(page.locator('link[rel="manifest"]')).toHaveAttribute(
      'href',
      '/manifest.webmanifest',
    );
    await expect(page.locator('link[rel="apple-touch-icon"]')).toHaveAttribute(
      'href',
      /\/icons\/apple-touch-icon\.png/,
    );

    const manifest = await (await request.get('/manifest.webmanifest')).json();
    expect(manifest).toMatchObject({
      name: 'REPÚBLICA',
      display: 'standalone',
      start_url: '/',
      lang: 'pt-PT',
    });
    expect(manifest.icons.map((i: { purpose: string }) => i.purpose)).toContain('maskable');
    for (const icon of manifest.icons) {
      expect((await request.get(icon.src)).status()).toBe(200);
    }
    expect(manifest.shortcuts.map((s: { url: string }) => s.url)).toEqual([
      '/propostas',
      '/media',
      '/documentos',
    ]);
  });

  test('o service worker fica a controlar o site', async ({ page }) => {
    await page.goto('/');
    await waitForServiceWorker(page);
  });
});

test.describe('sem ligação', () => {
  test('página já visitada abre sem rede, com aviso de offline sempre visível', async ({
    page,
    context,
  }) => {
    await page.goto('/');
    await waitForServiceWorker(page);
    await page.goto('/propostas');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Propostas');

    await context.setOffline(true);
    await page.goto('/propostas');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Propostas');
    await expect(page.getByText('Está offline. A mostrar o que foi guardado.')).toBeVisible();

    // Página nunca visitada: página "sem ligação".
    await page.goto('/documentos');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Está sem ligação');
    await expectNoA11yViolations(page);

    // A ligação volta: aviso breve.
    await context.setOffline(false);
    await expect(page.getByText('Ligação restabelecida.')).toBeVisible();
  });

  test('em inglês, a página "sem ligação" está em inglês', async ({ page, context }) => {
    await page.goto('/en');
    await waitForServiceWorker(page);
    await context.setOffline(true);
    await page.goto('/en/documentos');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('You are offline');
  });

  test('privacidade: o login nunca fica guardado no dispositivo', async ({ page, context }) => {
    await page.goto('/');
    await waitForServiceWorker(page);
    await page.goto('/entrar');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Entrar');

    const cached = await page.evaluate(async () => {
      const names = await caches.keys();
      const urls: string[] = [];
      for (const name of names) {
        for (const req of await (await caches.open(name)).keys()) urls.push(req.url);
      }
      return urls.filter((u) => /\/(entrar|perfil|conta|auth)(\/|$|\?)/.test(new URL(u).pathname));
    });
    expect(cached).toEqual([]);

    await context.setOffline(true);
    await page.goto('/entrar');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Está sem ligação');
  });
});

async function expectNoA11yViolations(page: Page) {
  // Depois de uma navegação do lado do cliente, o Next põe o título a seguir ao conteúdo.
  await expect(page).toHaveTitle(/\S/);
  const { violations } = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze();
  expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(' | ')}`)).toEqual([]);
}
