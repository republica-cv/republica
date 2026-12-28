import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page, type TestInfo } from '@playwright/test';

/** Território no painel (entrega 3.3c) contra a API simulada (apps/web/e2e/mock-territory.mjs). */

async function signIn(page: Page, path: string, email: string) {
  await page.goto(path);
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password', { exact: true }).fill('e2e-password-123');
  await page.getByRole('button', { name: 'Entrar' }).click();
  await page.getByLabel('Código de 6 dígitos').fill('123456');
  await page.getByRole('button', { name: 'Verificar' }).click();
}

/** Nome único por execução (projetos e tentativas partilham a API simulada). */
const unique = (info: TestInfo, what: string) =>
  `[DEMO] ${what} ${info.project.name} ${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

const formAlert = (page: Page) => page.locator('main [role=alert]').first();
const statusMessage = (page: Page) => page.locator('main [role=status]').first();

async function expectNoA11yViolations(page: Page) {
  // Depois de uma navegação do lado do cliente, o Next põe o título a seguir ao conteúdo.
  await expect(page).toHaveTitle(/\S/);
  const { violations } = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze();
  expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(' | ')}`)).toEqual([]);
}

test.describe('território', () => {
  test('equipa nacional: criar um núcleo (erros junto aos campos) → publicar → arquivar', async ({
    page,
  }, info) => {
    await signIn(page, '/territorio', 'admin@e2e.test');
    await expect(page).toHaveURL(/\/territorio$/, { timeout: 20_000 });
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Território');
    const nav = page.getByRole('navigation', { name: 'Navegação do painel' });
    await expect(nav.getByRole('link', { name: 'Território' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    // A equipa nacional vê o território inteiro e as comunidades.
    await expect(page.getByRole('list', { name: 'Núcleos locais' })).toContainText(
      '[DEMO] Núcleo E2E de São Vicente',
    );
    await expect(page.getByRole('link', { name: 'Comunidades da diáspora' })).toBeVisible();
    await expectNoA11yViolations(page);

    await page.getByRole('link', { name: 'Novo núcleo' }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Novo núcleo');
    await page.getByLabel('Funções da equipa (opcional)').fill('Coordenação, coordenação');
    await page.getByRole('button', { name: 'Criar rascunho' }).click();
    await expect(formAlert(page)).toHaveText('Corrija os campos assinalados.');
    await expect(
      page.getByText('Até 10 funções, cada uma com até 60 caracteres, sem repetir.'),
    ).toBeVisible();

    const name = unique(info, 'Núcleo');
    await page.getByLabel('Nome').fill(name);
    await page.getByLabel('Concelho').selectOption('praia');
    await page.getByLabel('Funções da equipa (opcional)').fill('Coordenação, Comunicação');
    await page.getByLabel('Email do núcleo (opcional)').fill('nucleo.e2e@example.org');
    await page.getByRole('button', { name: 'Criar rascunho' }).click();
    await expect(page).toHaveURL(/\/territorio\/[0-9a-f-]+\?feito=created$/, { timeout: 20_000 });
    await expect(statusMessage(page)).toHaveText('Rascunho criado. Pode continuar a editar.');
    await expect(page.getByText('Rascunho', { exact: true })).toBeVisible();
    await expect(page.getByText('Praia · Santiago')).toBeVisible();
    await expectNoA11yViolations(page);

    await page.getByRole('button', { name: 'Publicar' }).click();
    await expect(page).toHaveURL(/\?feito=published$/, { timeout: 20_000 });
    await expect(statusMessage(page)).toHaveText('Publicado.');
    await expect(page.getByRole('link', { name: 'Ver no site' })).toHaveAttribute(
      'href',
      /\/territorio\/nucleos\/demo-nucleo-/,
    );

    await page.getByRole('button', { name: 'Arquivar' }).click();
    await expect(page).toHaveURL(/\?feito=archived$/, { timeout: 20_000 });
    await expect(page.getByText('Arquivado', { exact: true })).toBeVisible();
    // Já foi publicado: não se apaga, volta-se a publicar.
    await expect(page.getByRole('button', { name: 'Apagar rascunho' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Publicar' })).toBeVisible();
  });

  test('um rascunho nunca publicado apaga-se', async ({ page }, info) => {
    await signIn(page, '/territorio/novo', 'admin@e2e.test');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Novo núcleo', {
      timeout: 20_000,
    });
    await page.getByLabel('Nome').fill(unique(info, 'Rascunho'));
    await page.getByLabel('Concelho').selectOption('sal');
    await page.getByRole('button', { name: 'Criar rascunho' }).click();
    await expect(page).toHaveURL(/\?feito=created$/, { timeout: 20_000 });
    await page.getByRole('button', { name: 'Apagar rascunho' }).click();
    await expect(page).toHaveURL(/\/territorio\?feito=deleted$/, { timeout: 20_000 });
    await expect(statusMessage(page)).toHaveText('Rascunho apagado.');
  });

  test('comunidades da diáspora: país e publicar', async ({ page }, info) => {
    await signIn(page, '/territorio/comunidades', 'admin@e2e.test');
    await expect(page).toHaveURL(/\/territorio\/comunidades$/, { timeout: 20_000 });
    await expect(page.getByRole('link', { name: 'Comunidades da diáspora' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    await expect(page.getByRole('list', { name: 'Comunidades da diáspora' })).toContainText(
      '[DEMO] Comunidade E2E em Portugal',
    );
    await page.getByRole('link', { name: 'Nova comunidade' }).click();
    const name = unique(info, 'Comunidade');
    await page.getByLabel('Nome').fill(name);
    await page.getByLabel('País').selectOption('PT');
    await page.getByLabel('Email da comunidade (opcional)').fill('nao-e-um-email');
    await page.getByRole('button', { name: 'Criar rascunho' }).click();
    await expect(page.getByText('Email inválido.')).toBeVisible();
    await page.getByLabel('Email da comunidade (opcional)').fill('comunidade.e2e@example.org');
    await page.getByRole('button', { name: 'Criar rascunho' }).click();
    await expect(page).toHaveURL(/\/territorio\/comunidades\/[0-9a-f-]+\?feito=created$/, {
      timeout: 20_000,
    });
    await expect(page.locator('main span', { hasText: /^Portugal$/ })).toBeVisible();
    // As comunidades não se apagam: arquivam-se.
    await expect(page.getByRole('button', { name: 'Apagar rascunho' })).toHaveCount(0);
    await page.getByRole('button', { name: 'Publicar' }).click();
    await expect(statusMessage(page)).toHaveText('Publicado.', { timeout: 20_000 });
    await expectNoA11yViolations(page);
  });

  test('coordenação regional: só os núcleos da sua ilha; comunidades não', async ({
    page,
  }, info) => {
    await signIn(page, '/territorio', 'coordenacao@e2e.test');
    await expect(page).toHaveURL(/\/territorio$/, { timeout: 20_000 });
    const list = page.getByRole('list', { name: 'Núcleos locais' });
    await expect(list).toContainText('[DEMO] Núcleo E2E da Praia');
    await expect(list).not.toContainText('São Vicente');
    // Sem separadores: as comunidades são da equipa nacional.
    await expect(page.getByRole('link', { name: 'Comunidades da diáspora' })).toHaveCount(0);
    await expectNoA11yViolations(page);

    await page.getByRole('link', { name: 'Novo núcleo' }).click();
    const municipality = page.getByLabel('Concelho');
    // Só os concelhos de Santiago (a API volta a verificar: fora dele, out_of_scope).
    await expect(municipality.locator('option[value="sal"]')).toHaveCount(0);
    await page.getByLabel('Nome').fill(unique(info, 'Núcleo do Tarrafal'));
    await municipality.selectOption('tarrafal');
    await page.getByRole('button', { name: 'Criar rascunho' }).click();
    await expect(page).toHaveURL(/\/territorio\/[0-9a-f-]+\?feito=created$/, { timeout: 20_000 });
    await expect(page.getByText('Tarrafal · Santiago')).toBeVisible();

    // Um núcleo de outra ilha não existe para esta conta.
    const other = await page.goto('/territorio/00000000-0000-4000-9000-000000009803');
    expect(other?.status()).toBe(404);
    await page.goto('/territorio/comunidades');
    await expect(
      page.getByText('Só a equipa nacional gere as comunidades da diáspora.'),
    ).toBeVisible();
  });
});
