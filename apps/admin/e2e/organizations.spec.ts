import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

/**
 * Organizações no painel da plataforma (3B.4b) contra a API simulada
 * (apps/web/e2e/mock-console.mjs): rever um pedido, abrir o comprovativo e decidir. Cada
 * sessão tem a sua cópia das organizações.
 */

async function signIn(page: Page, email: string, path: string) {
  await page.goto(path);
  await page.getByLabel('Email').fill(email);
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

const REQUEST = '/organizacoes/demo-pedido-e2e';

test.describe('organizações no painel da plataforma', () => {
  test('rever um pedido, abrir o comprovativo, verificar e depois suspender com motivo', async ({
    page,
  }) => {
    await signIn(page, 'admin@e2e.test', '/organizacoes');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Organizações');
    await expectNoA11yViolations(page);
    await page.getByRole('link', { name: /\[DEMO\] Pedido E2E/ }).click();

    await expect(page).toHaveURL(new RegExp(`${REQUEST}$`));
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('[DEMO] Pedido E2E');
    await expect(page.getByText(/Acórdão do Tribunal Constitucional/)).toBeVisible();
    await expectNoA11yViolations(page);

    // O comprovativo abre por uma ligação temporária (a API regista cada abertura).
    const proof = await page.request.get(`${REQUEST}/comprovativo`, { maxRedirects: 0 });
    expect(proof.status()).toBe(303);
    expect(proof.headers().location).toContain('/__storage/proofs/demo-pedido-e2e.pdf');

    await page.getByRole('button', { name: 'Verificar e ativar a base' }).click();
    await expect(page.getByText('Organização verificada. A direção foi avisada.')).toBeVisible();
    await expect(page.getByText(/Partido · Verificada/)).toBeVisible();

    await page.getByText('Suspender', { exact: true }).click();
    await page
      .getByLabel('Motivo da suspensão (a organização vê-o)')
      .fill('[DEMO] Comprovativo por confirmar');
    await page.getByRole('button', { name: 'Confirmar a suspensão' }).click();
    await expect(page.getByText('Organização suspensa. A direção foi avisada.')).toBeVisible();
    await expect(page.getByText('[DEMO] Comprovativo por confirmar')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Reativar' })).toBeVisible();
    await expectNoA11yViolations(page);
  });

  test('recusar um pedido com motivo; a organização n.º 1 não muda de estado', async ({ page }) => {
    await signIn(page, 'admin@e2e.test', REQUEST);
    await page.getByText('Recusar o pedido', { exact: true }).click();
    await page
      .getByLabel('Motivo da recusa (a organização vê-o)')
      .fill('[DEMO] O comprovativo não corresponde');
    await page.getByRole('button', { name: 'Confirmar a recusa' }).click();
    await expect(page.getByText('Pedido recusado. A direção foi avisada.')).toBeVisible();
    await expect(page.getByText(/Partido · Recusada/)).toBeVisible();

    await page.goto('/organizacoes?estado=rejected');
    await expect(page.getByRole('link', { name: /\[DEMO\] Pedido E2E/ })).toBeVisible();

    await page.goto('/organizacoes/libertario');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Movimento Libertário');
    await expect(page.getByText(/Esta é a organização n\.º 1/)).toBeVisible();
    await expect(page.getByRole('button', { name: 'Suspender' })).toHaveCount(0);
  });

  test('quem não é da equipa da plataforma não vê a secção', async ({ page }) => {
    await signIn(page, 'editor@e2e.test', '/');
    const nav = page.getByRole('navigation', { name: 'Navegação do painel' });
    await expect(nav.getByRole('link', { name: 'Sondagens' })).toBeVisible();
    await expect(nav.getByRole('link', { name: 'Organizações' })).toHaveCount(0);
  });
});
