import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { createAccount, signIn } from './accounts';

/**
 * Apoios (entrega 2.3) contra a API simulada (e2e/mock-endorsements.mjs). Cada projeto
 * usa a sua proposta (as contagens não se cruzam entre testes em paralelo).
 */
async function expectNoA11yViolations(page: Page) {
  // Depois de uma navegação do lado do cliente, o Next põe o título a seguir ao conteúdo.
  await expect(page).toHaveTitle(/\S/);
  const { violations } = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze();
  expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(' | ')}`)).toEqual([]);
}

/** "Sem apoios" | "1 apoio" | "N apoios" ↔ número. */
const countOf = (text: string | null) =>
  text?.startsWith('Sem') ? 0 : Number.parseInt(text ?? '0', 10);
const label = (n: number) => (n === 0 ? 'Sem apoios' : n === 1 ? '1 apoio' : `${n} apoios`);

test.describe('apoios', () => {
  test('sem sessão: contagem pública e ligação para entrar', async ({ page }) => {
    await page.goto('/propostas/e2e-proposta-3');
    // Proposta 3 da API simulada: 14 apoios.
    await expect(page.getByText('14 apoios')).toBeVisible();
    await page.getByRole('link', { name: /Apoiar/ }).click();
    await expect(page).toHaveURL(
      /\/entrar\?next=%2Forganizacoes%2Flibertario%2Fpropostas%2Fe2e-proposta-3$/,
    );
  });

  test('com sessão: apoiar, a contagem sobe, fica depois de recarregar, e retirar', async ({
    page,
    request,
  }, info) => {
    // Uma proposta por projeto; a contagem inicial lê-se da página (pode já ter apoios).
    const slug = info.project.name === 'mobile' ? 'e2e-proposta-2' : 'e2e-proposta-1';
    const email = await createAccount(request, '[DEMO] Apoiante');
    await page.goto(`/entrar?next=%2Fpropostas%2F${slug}`);
    await signIn(page, email);
    await expect(page).toHaveURL(new RegExp(`/propostas/${slug}$`));

    const counter = page.getByText(/^(Sem apoios|\d+ apoios?)$/);
    const button = page.getByRole('button', { name: 'Apoiar' });
    await expect(button).toHaveAttribute('aria-pressed', 'false');
    // O botão só fica ativo com o estado atual (a página em cache pode ter outra contagem).
    await expect(button).toBeEnabled();
    const before = countOf(await counter.textContent());
    await button.click();
    await expect(page.getByRole('button', { name: 'Apoiada' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await expect(counter).toHaveText(label(before + 1));
    await expectNoA11yViolations(page);

    await page.reload();
    await expect(page.getByRole('button', { name: 'Apoiada' })).toBeVisible();
    await expect(counter).toHaveText(label(before + 1));
    await page.getByRole('button', { name: 'Apoiada' }).click();
    await expect(page.getByRole('button', { name: 'Apoiar' })).toHaveAttribute(
      'aria-pressed',
      'false',
    );
    await expect(counter).toHaveText(label(before));
  });

  test('a lista mostra a contagem de cada proposta', async ({ page }) => {
    await page.goto('/propostas');
    await expect(page.getByRole('article').filter({ hasText: 'Proposta E2E 3' })).toContainText(
      '14 apoios',
    );
  });
});
