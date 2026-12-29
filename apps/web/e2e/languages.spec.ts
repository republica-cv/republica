import { expect, test, type Page } from '@playwright/test';

async function openMenu(page: Page) {
  await page.getByRole('button', { name: /Idioma:|Language:|\[fr\] Idioma:/ }).click();
}

test.describe('seletor de idiomas', () => {
  test('mostra os dois grupos, com o idioma atual marcado e sem o Kriolu', async ({ page }) => {
    await page.goto('/');
    await openMenu(page);
    const menu = page.getByRole('navigation', { name: 'Idioma' });
    await expect(menu.getByText('Traduzido por nós')).toBeVisible();
    await expect(menu.getByText('Tradução automática (Google)')).toBeVisible();
    await expect(menu.getByRole('link')).toHaveCount(10);
    await expect(menu.getByRole('link', { name: 'Português' })).toHaveAttribute(
      'aria-current',
      'true',
    );
    await expect(menu.getByRole('link', { name: '中文（简体）' })).toBeVisible();
    await expect(menu.getByRole('link', { name: /Kriolu/ })).toHaveCount(0);
  });

  test('Esc fecha o seletor e devolve o foco ao botão', async ({ page }, info) => {
    test.skip(info.project.name === 'mobile', 'teclado: só desktop');
    await page.goto('/');
    await openMenu(page);
    await page.keyboard.press('Escape');
    await expect(page.getByRole('navigation', { name: 'Idioma' })).toBeHidden();
    await expect(page.getByRole('button', { name: /Idioma:/ })).toBeFocused();
  });

  test('tradução automática: endereço próprio, aviso, conteúdo traduzido e sem indexação', async ({
    page,
  }) => {
    await page.goto('/propostas');
    await openMenu(page);
    await page.getByRole('link', { name: 'Français' }).click();

    await expect(page).toHaveURL(/\/fr\/organizacoes\/libertario\/propostas$/);
    await expect(page.locator('html')).toHaveAttribute('lang', 'fr');
    await expect(page.getByRole('note')).toContainText('Tradução automática do Google');
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex/);
    // Sem hreflang para idiomas automáticos.
    await expect(page.locator('link[rel="alternate"][hreflang="fr"]')).toHaveCount(0);

    await page.goto('/fr/propostas');
    await expect(
      page.getByRole('heading', { name: '[fr] [DEMO] Proposta E2E 1', exact: true }),
    ).toBeVisible();
  });

  test('"Ver original em português" volta ao português e a escolha é lembrada', async ({
    page,
  }) => {
    await page.goto('/fr');
    await page.getByRole('note').getByRole('link', { name: 'Ver original em português' }).click();
    await expect(page).toHaveURL(/localhost:\d+\/$/);
    await expect(page.locator('html')).toHaveAttribute('lang', 'pt-PT');
    await page.goto('/');
    await expect(page.locator('html')).toHaveAttribute('lang', 'pt-PT');
  });

  test('uma escolha automática é lembrada nas visitas seguintes', async ({ page }) => {
    await page.goto('/');
    await openMenu(page);
    await page.getByRole('link', { name: 'Deutsch' }).click();
    await expect(page).toHaveURL(/\/de$/);
    await page.goto('/agora');
    await expect(page).toHaveURL(/\/de\/agora$/);
  });
});

test.describe('deteção pelo navegador', () => {
  test.describe('navegador em francês', () => {
    test.use({ locale: 'fr-FR' });
    test('fica em português: a tradução automática só por escolha explícita', async ({ page }) => {
      await page.goto('/');
      await expect(page).toHaveURL(/localhost:\d+\/$/);
      await expect(page.locator('html')).toHaveAttribute('lang', 'pt-PT');
    });
  });

  test.describe('navegador em inglês', () => {
    test.use({ locale: 'en-GB' });
    test('vai para /en (tradução nossa)', async ({ page }) => {
      await page.goto('/agora');
      await expect(page).toHaveURL(/\/en\/agora$/);
    });
  });
});
