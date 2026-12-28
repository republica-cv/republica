import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { createAccount, signIn } from './accounts';

/**
 * Comentários (entrega 2.4) contra a API simulada (e2e/mock-comments.mjs). Cada projeto
 * usa a sua proposta e as suas contas (os testes em paralelo não se cruzam).
 */
async function expectNoA11yViolations(page: Page) {
  // Depois de uma navegação do lado do cliente, o Next põe o título a seguir ao conteúdo.
  await expect(page).toHaveTitle(/\S/);
  const { violations } = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze();
  expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(' | ')}`)).toEqual([]);
}

async function openAs(page: Page, email: string, slug: string) {
  await page.goto(`/entrar?next=%2Fpropostas%2F${slug}`);
  await signIn(page, email);
  await expect(page).toHaveURL(new RegExp(`/propostas/${slug}$`));
}

test.describe('comentários', () => {
  test('sem sessão: comentários visíveis e convite para entrar', async ({ page }) => {
    await page.goto('/propostas/e2e-proposta-6');
    const section = page.getByRole('region', { name: 'Comentários' });
    await expect(section.getByText(/Entre na sua conta/)).toBeVisible();
    await expect(section.getByRole('textbox')).toHaveCount(0);
  });

  test('comentar, responder, denunciar e apagar o próprio', async ({
    page,
    browser,
    request,
  }, info) => {
    // Fluxo longo com duas sessões (autora e leitor): mais tempo que o normal.
    test.slow();
    const slug = info.project.name === 'mobile' ? 'e2e-proposta-5' : 'e2e-proposta-4';
    const run = `${info.project.name} ${Date.now()}`;
    const text = `[DEMO] Comentário ${run}`;
    const replyText = `[DEMO] Resposta ${run}`;
    const author = await createAccount(request, '[DEMO] Autora');
    const reader = await createAccount(request, '[DEMO] Leitor');

    // Autora: erro sem texto; depois comenta.
    await openAs(page, author, slug);
    const section = page.getByRole('region', { name: 'Comentários' });
    await section.getByRole('button', { name: 'Publicar' }).click();
    await expect(section.getByLabel('Escrever um comentário')).toHaveAccessibleDescription(
      'Escreva o comentário antes de publicar.',
    );
    await section.getByLabel('Escrever um comentário').fill(text);
    await section.getByRole('button', { name: 'Publicar' }).click();
    const mine = section.getByRole('article').filter({ hasText: text });
    await expect(mine).toContainText('[DEMO] Autora');
    await expect(mine.getByText('Denunciar')).toHaveCount(0);
    await expectNoA11yViolations(page);

    // Leitor (outra sessão): responde e denuncia.
    const context = await browser.newContext();
    const other = await context.newPage();
    await openAs(other, reader, slug);
    const theirs = other
      .getByRole('region', { name: 'Comentários' })
      .getByRole('article')
      .filter({ hasText: text })
      .first();
    await theirs.getByRole('button', { name: 'Responder' }).click();
    await theirs.getByLabel('Responder a [DEMO] Autora').fill(replyText);
    await theirs.getByRole('button', { name: 'Publicar' }).click();
    await expect(theirs).toContainText(replyText);

    await theirs.getByText('Denunciar').first().click();
    await theirs.getByLabel('Spam ou publicidade').check();
    await theirs.getByRole('button', { name: 'Enviar denúncia' }).click();
    await expect(theirs.getByRole('status')).toHaveText(
      'Obrigado. A denúncia foi recebida e vai ser revista por uma pessoa.',
    );
    await expectNoA11yViolations(other);
    await context.close();

    // A autora apaga o seu: fica o aviso e a resposta continua.
    await page.reload();
    const again = page
      .getByRole('region', { name: 'Comentários' })
      .getByRole('article')
      .filter({ hasText: replyText })
      .first();
    await again.getByText('Apagar').first().click();
    await again.getByRole('button', { name: 'Sim, apagar' }).click();
    await expect(again).toContainText('Comentário apagado por quem o escreveu.');
    await expect(again).toContainText(replyText);
    await expect(page.getByText(text)).toHaveCount(0);
  });
});
