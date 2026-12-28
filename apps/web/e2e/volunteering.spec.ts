import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { createAccount, signIn } from './accounts';

/**
 * Voluntariado (entrega 2.10b) contra a API simulada (e2e/mock-volunteering.mjs). Cada teste
 * com sessão usa uma conta nova (perfis e candidaturas não se cruzam entre testes).
 */
async function expectNoA11yViolations(page: Page) {
  // Depois de uma navegação do lado do cliente, o Next põe o título a seguir ao conteúdo.
  await expect(page).toHaveTitle(/\S/);
  const { violations } = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze();
  expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(' | ')}`)).toEqual([]);
}

async function signInTo(page: Page, email: string, path: string) {
  await page.goto(`/entrar?next=${encodeURIComponent(path)}`);
  await signIn(page, email);
  await expect(page).toHaveURL(new RegExp(`${path}$`), { timeout: 20_000 });
}

test.describe('voluntariado', () => {
  test('sem sessão: oportunidades abertas e convite para entrar', async ({ page }) => {
    await page.goto('/participar/voluntario');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Voluntariado');
    const open = page.getByRole('region', { name: 'Oportunidades abertas' });
    await expect(open.getByRole('link', { name: '[DEMO] Fotografia E2E na Praia' })).toBeVisible();
    await expect(
      page.getByRole('region', { name: 'O seu perfil de voluntário' }).getByRole('link', {
        name: 'Entre na sua conta',
      }),
    ).toBeVisible();
    await expectNoA11yViolations(page);

    await open.getByRole('link', { name: '[DEMO] Tradução E2E à distância' }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(
      '[DEMO] Tradução E2E à distância',
    );
    await expect(page.locator('dd', { hasText: 'À distância' })).toBeVisible();
    // O título chega com a página (antes de verificar a acessibilidade).
    await expect(page).toHaveTitle(/Tradução E2E à distância/);
    await expect(
      page.getByRole('region', { name: 'Candidatar-me' }).getByRole('link', {
        name: 'Entre na sua conta',
      }),
    ).toBeVisible();
    await expectNoA11yViolations(page);
  });

  test('registar o perfil, ver a sugestão com o porquê e candidatar-se com consentimento', async ({
    page,
    request,
  }) => {
    test.slow();
    const email = await createAccount(request, '[DEMO] Voluntária E2E');
    await signInTo(page, email, '/participar/voluntario');
    const profile = page.getByRole('region', { name: 'O seu perfil de voluntário' });

    // Sem nada escolhido: os erros aparecem junto aos campos.
    await profile.getByRole('button', { name: 'Guardar o perfil' }).click();
    await expect(page.getByRole('main').getByRole('alert').first()).toHaveText(
      'Corrija os campos assinalados.',
      { timeout: 15_000 },
    );
    await expect(profile.getByText('Escolha pelo menos uma área.')).toBeVisible();
    await expect(profile.getByText('Escolha o concelho ou o país.')).toBeVisible();

    await profile.getByLabel('Comunicação').check();
    await profile.getByLabel('Fins de semana').check();
    await profile.getByLabel('Concelho').selectOption('praia');
    await profile.getByRole('button', { name: 'Guardar o perfil' }).click();
    await expect(page.getByRole('main').getByRole('status')).toHaveText('Perfil guardado.', {
      timeout: 15_000,
    });

    const suggestions = page.getByRole('region', { name: 'Sugestões para si' });
    const match = suggestions.getByRole('article').filter({ hasText: 'Fotografia E2E na Praia' });
    await expect(match).toContainText(
      'Porque combina: Comunicação, Fins de semana, No seu concelho',
    );
    await expectNoA11yViolations(page);

    await match.getByRole('link', { name: '[DEMO] Fotografia E2E na Praia' }).click();
    const apply = page.getByRole('region', { name: 'Candidatar-me' });
    // Sem consentimento, não se envia.
    await apply.getByRole('button', { name: 'Enviar candidatura' }).click();
    await expect(page.getByRole('main').getByRole('alert').first()).toHaveText(
      'Para se candidatar, aceite partilhar o contacto.',
      { timeout: 15_000 },
    );
    await apply.getByLabel('Mensagem (opcional)').fill('[DEMO] Tenho máquina fotográfica.');
    await apply.getByLabel(/Aceito partilhar o meu nome, email e concelho/).check();
    await apply.getByRole('button', { name: 'Enviar candidatura' }).click();
    await expect(page.getByRole('main').getByRole('status')).toContainText('Candidatura enviada.', {
      timeout: 15_000,
    });
    await expect(apply).toContainText('Estado da sua candidatura: Pendente');
    await expectNoA11yViolations(page);

    await apply.getByRole('button', { name: 'Retirar a candidatura' }).click();
    await expect(page.getByRole('main').getByRole('status')).toHaveText(
      'A sua candidatura foi retirada.',
      { timeout: 15_000 },
    );
    await expect(apply.getByRole('button', { name: 'Enviar candidatura' })).toBeVisible();
  });
});
