import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { createAccount, signIn } from '../../web/e2e/accounts';

/**
 * Espaço cívico (entrega 2.12) contra a API simulada da web (mock-consultations.mjs).
 * Cada teste com sessão usa uma conta nova (as respostas não se cruzam em paralelo).
 */
async function expectNoA11yViolations(page: Page) {
  // Depois de uma navegação do lado do cliente, o Next põe o título a seguir ao conteúdo.
  await expect(page).toHaveTitle(/\S/);
  const { violations } = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze();
  expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(' | ')}`)).toEqual([]);
}

const OPEN = '/consultas/00000000-0000-4000-9000-000000000960';

test.describe('espaço cívico', () => {
  test('sem sessão: consultas abertas, assembleias por organizar, convite para entrar', async ({
    page,
  }) => {
    // Nenhum script bloqueado pela CSP (os formulários funcionam sem JavaScript: sem isto,
    // um nonce em falta passava despercebido).
    const blocked: string[] = [];
    page.on('console', (msg) => {
      if (/Content Security Policy|Refused to/i.test(msg.text())) blocked.push(msg.text());
    });
    const response = await page.goto('/');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Participação cívica');
    const open = page.getByRole('region', { name: 'Consultas abertas' });
    await expect(
      open.getByRole('link', { name: '[DEMO] Consulta E2E da plataforma', exact: true }),
    ).toBeVisible();
    await expect(
      page.getByRole('region', { name: 'Assembleias' }).getByText('Ainda não há assembleias.', {
        exact: false,
      }),
    ).toBeVisible();
    await expectNoA11yViolations(page);

    // CSP estrita: scripts só com o nonce deste pedido; nada de terceiros.
    const csp = response?.headers()['content-security-policy'] ?? '';
    expect(csp).toMatch(/script-src 'self' 'nonce-[A-Za-z0-9+/=]+' 'strict-dynamic'/);
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).not.toMatch(/script-src[^;]*'unsafe-inline'/);
    expect(response?.headers()['x-robots-tag']).toBe('noindex, nofollow');

    await open
      .getByRole('link', { name: '[DEMO] Consulta E2E da plataforma', exact: true })
      .click();
    await expect(page).toHaveURL(new RegExp(`${OPEN}$`));
    await expect(page.getByRole('link', { name: 'Entrar para responder' })).toBeVisible();
    // A navegação do cliente (JavaScript a correr) marca a página atual.
    await expect(
      page
        .getByRole('navigation', { name: 'Navegação principal' })
        .getByRole('link', { name: 'Consultas' }),
    ).toHaveAttribute('aria-current', 'page');
    expect(blocked).toEqual([]);
  });

  test('entrar e responder; a resposta fica registada e não se repete', async ({
    page,
    request,
  }) => {
    const email = await createAccount(request, '[DEMO] Participante cívico');
    await page.goto('/');
    await page.getByRole('link', { name: 'Entrar' }).click();
    await expect(page).toHaveURL(/\/entrar$/);
    await signIn(page, email);
    await expect(page.getByText('Olá, [DEMO] Participante cívico.')).toBeVisible({
      timeout: 20_000,
    });

    await page.goto(OPEN);
    await page
      .getByRole('group', { name: /Concorda com a proposta/ })
      .getByRole('radio', { name: 'Concordo', exact: true })
      .check();
    await page
      .getByRole('group', { name: /Que prioridade lhe daria/ })
      .getByRole('radio', { name: '3' })
      .check();
    await page
      .getByRole('group', { name: /O que melhorar/ })
      .getByRole('checkbox', { name: 'Prazo' })
      .check();
    await page.getByRole('button', { name: 'Enviar respostas' }).click();
    await expect(page.getByRole('status').filter({ hasText: 'Obrigado' })).toHaveText(
      'Obrigado. As suas respostas foram registadas.',
    );
    await expect(page.getByText(/Já respondeu a esta consulta\./)).toBeVisible();
    await expect(page.getByRole('button', { name: 'Enviar respostas' })).toHaveCount(0);
    await expectNoA11yViolations(page);

    await page.getByRole('button', { name: 'Sair' }).click();
    await expect(page.getByRole('link', { name: 'Entrar' })).toBeVisible();
  });

  test('fechada: resultados por pergunta; assembleias com a navegação marcada', async ({
    page,
  }) => {
    await page.goto('/consultas?fase=fechadas');
    await page
      .getByRole('link', { name: /^Ver resultados\s*: \[DEMO\] Consulta E2E fechada$/ })
      .click();
    await expect(page.getByRole('heading', { name: 'Resultados' })).toBeVisible();
    await expect(page.getByText('Média: 3 (de 1 a 5)')).toBeVisible();
    await expectNoA11yViolations(page);

    await page
      .getByRole('navigation', { name: 'Navegação principal' })
      .getByRole('link', {
        name: 'Assembleias',
      })
      .click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Assembleias');
    await expect(
      page
        .getByRole('navigation', { name: 'Navegação principal' })
        .getByRole('link', { name: 'Assembleias' }),
    ).toHaveAttribute('aria-current', 'page');
    await expectNoA11yViolations(page);
  });

  test('navegador em inglês: espaço cívico em inglês', async ({ browser }) => {
    const context = await browser.newContext({ locale: 'en-GB' });
    const page = await context.newPage();
    await page.goto('/');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Civic participation');
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
    await context.close();
  });
});
