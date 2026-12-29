import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

/** Território e Diáspora (entrega 3.3b) contra a API simulada (e2e/mock-territory.mjs). */
async function expectNoA11yViolations(page: Page) {
  // Depois de uma navegação do lado do cliente, o Next põe o título a seguir ao conteúdo.
  await expect(page).toHaveTitle(/\S/);
  const { violations } = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze();
  expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(' | ')}`)).toEqual([]);
}

test.describe('Território', () => {
  test('mapa das ilhas, lista com os núcleos e ligação à diáspora', async ({ page }) => {
    await page.goto('/territorio');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Território');
    await expect(page.getByText('nunca nomes, contactos pessoais')).toBeVisible();

    // O mapa diz o que significa cada cor (nunca só a cor).
    const map = page.getByRole('region', { name: 'Mapa das ilhas' });
    await expect(map.getByText('Concelho com núcleo')).toBeVisible();
    await expect(map.getByText('Natural Earth (domínio público)')).toBeVisible();

    // A lista é a navegação acessível, com os mesmos dados do mapa.
    const islands = page.getByRole('region', { name: 'Ilhas e concelhos' });
    await expect(islands.getByRole('link', { name: 'Santiago', exact: true })).toBeVisible();
    await expect(
      islands
        .getByRole('listitem')
        .filter({ hasText: /^Santiago/ })
        .first(),
    ).toContainText('2 núcleos');
    await expect(islands.getByRole('link', { name: 'Praia', exact: true })).toBeVisible();
    await expect(page.getByText('3 comunidades em 2 países')).toBeVisible();
    await expectNoA11yViolations(page);

    // Um clique (ou toque) numa ilha do mapa abre a ilha.
    await map.locator('svg a[href$="/territorio/santiago"]').first().click();
    await expect(page).toHaveURL(/\/territorio\/santiago$/, { timeout: 20_000 });
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Santiago');
  });

  test('ilha e concelho: núcleos por concelho, concelho sem núcleo, concelho de outra ilha', async ({
    page,
  }) => {
    await page.goto('/territorio/santiago');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Santiago');
    const municipalities = page.getByRole('region', { name: 'Concelhos' });
    await expect(municipalities.getByRole('heading', { level: 3 })).toHaveCount(9);
    await expect(
      municipalities.getByRole('list', { name: 'Núcleos em Santa Catarina' }),
    ).toContainText('[DEMO] Núcleo E2E de Assomada');
    await expectNoA11yViolations(page);

    await municipalities.getByRole('link', { name: 'Praia', exact: true }).click();
    await expect(page).toHaveURL(/\/territorio\/santiago\/praia$/, { timeout: 20_000 });
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Praia');
    await expect(page.getByText('Este concelho')).toBeVisible();
    await expect(page.getByRole('list', { name: 'Núcleos em Praia' })).toContainText(
      '[DEMO] Núcleo E2E da Praia',
    );

    await page.goto('/territorio/sal/sal');
    await expect(page.getByText('Ainda não há núcleos publicados aqui.')).toBeVisible();
    await expectNoA11yViolations(page);

    const other = await page.goto('/territorio/sal/praia');
    expect(other?.status()).toBe(404);
  });

  test('núcleo: funções sem nomes, email do núcleo e o que acontece no concelho', async ({
    page,
  }) => {
    await page.goto('/territorio/nucleos/e2e-nucleo-da-praia');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('[DEMO] Núcleo E2E da Praia');
    await expect(page.getByText('Núcleo local · Praia, ilha de Santiago')).toBeVisible();
    await expect(page.getByText('Núcleo de demonstração: os dados são fictícios.')).toBeVisible();

    const team = page.getByRole('region', { name: 'Equipa' });
    await expect(team.getByRole('listitem')).toHaveText([
      'Coordenação',
      'Comunicação',
      'Voluntariado',
    ]);
    await expect(team).toContainText('Mostramos as funções, não as pessoas.');
    await expect(
      page
        .getByRole('region', { name: 'Contacto' })
        .getByRole('link', { name: 'praia.e2e@example.org' }),
    ).toHaveAttribute('href', 'mailto:praia.e2e@example.org');

    const events = page.getByRole('region', { name: 'Próximos eventos em Praia' });
    await expect(
      events.getByRole('link', { name: '[DEMO] Encontro E2E na Praia' }),
    ).toHaveAttribute('href', '/organizacoes/libertario/agenda/e2e-encontro-na-praia');
    await expect(events).toContainText('15 de janeiro de 2027');
    await expect(
      page.getByRole('region', { name: 'Propostas para Praia' }).getByRole('link'),
    ).toHaveText('[DEMO] Proposta E2E sobre a água');
    await expect(page.getByRole('region', { name: 'Voluntariado em Praia' })).toContainText(
      'Não há oportunidades abertas.',
    );
    await expectNoA11yViolations(page);

    await page.goto('/territorio/nucleos/e2e-nucleo-de-assomada');
    await expect(page.getByText('Este núcleo ainda não tem email próprio.')).toBeVisible();
    await expect(page.getByText('Não há eventos marcados.')).toBeVisible();

    const missing = await page.goto('/territorio/nucleos/nao-existe');
    expect(missing?.status()).toBe(404);
  });
});

test.describe('Diáspora', () => {
  test('comunidades por país e uma comunidade sem email', async ({ page }) => {
    await page.goto('/diaspora');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Diáspora');
    const countries = page.getByRole('navigation', { name: 'Países' });
    await expect(countries.getByRole('link')).toHaveText(['Estados Unidos', 'Portugal']);
    await expect(page.getByRole('region', { name: 'Portugal' }).getByRole('listitem')).toHaveCount(
      2,
    );
    await expectNoA11yViolations(page);

    await page
      .getByRole('region', { name: 'Portugal' })
      .getByRole('link', { name: '[DEMO] Comunidade E2E em Lisboa' })
      .click();
    await expect(page).toHaveURL(/\/diaspora\/e2e-comunidade-em-lisboa$/, { timeout: 20_000 });
    await expect(page.getByText('Comunidade da diáspora · Portugal')).toBeVisible();
    await expect(page.getByText('Esta comunidade ainda não tem email próprio.')).toBeVisible();
    await expectNoA11yViolations(page);
  });
});
