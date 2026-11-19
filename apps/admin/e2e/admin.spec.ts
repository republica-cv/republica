import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

/**
 * Contas do Supabase Auth simulado (apps/web/e2e/mock-auth.mjs), password comum,
 * código TOTP válido "123456".
 */
const PASSWORD = 'e2e-password-123';

async function signIn(page: Page, email: string) {
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password', { exact: true }).fill(PASSWORD);
  await page.getByRole('button', { name: 'Entrar' }).click();
}

async function signInAsEditor(page: Page, path = '/') {
  await page.goto(path);
  await signIn(page, 'editor@e2e.test');
  await page.getByLabel('Código de 6 dígitos').fill('123456');
  await page.getByRole('button', { name: 'Verificar' }).click();
}

async function expectNoA11yViolations(page: Page) {
  const { violations } = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze();
  expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(' | ')}`)).toEqual([]);
}

test.describe('porta do painel', () => {
  test('sem sessão: login, com regresso à página pedida; página privada e noindex', async ({
    page,
  }) => {
    const res = await page.goto('/propostas');
    await expect(page).toHaveURL(/\/entrar\?next=%2Fpropostas$/);
    expect(res?.headers()['x-robots-tag']).toBe('noindex, nofollow');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Entrar');
    await expectNoA11yViolations(page);

    await signIn(page, 'editor@e2e.test');
    await expect(page).toHaveURL(/\/entrar\/verificar\?next=%2Fpropostas$/);
    await page.getByLabel('Código de 6 dígitos').fill('123456');
    await page.getByRole('button', { name: 'Verificar' }).click();
    await expect(page).toHaveURL(/\/propostas$/);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Propostas');
  });

  test('editor sem o código: não entra no painel', async ({ page }) => {
    await page.goto('/entrar');
    await signIn(page, 'editor@e2e.test');
    await expect(page).toHaveURL(/\/entrar\/verificar$/);
    await page.goto('/documentos');
    await expect(page).toHaveURL(/\/entrar\/verificar\?next=%2Fdocumentos$/);
  });

  test('administrador sem MFA: obrigado a ativar antes de entrar', async ({ page }) => {
    await page.goto('/');
    await signIn(page, 'admin.novo@e2e.test');
    await expect(page).toHaveURL(/\/seguranca$/);
    await page.goto('/noticias');
    await expect(page).toHaveURL(/\/seguranca$/);

    await page.getByRole('button', { name: 'Ativar verificação em dois passos' }).click();
    await page.getByLabel('Código de 6 dígitos').fill('123456');
    await page.getByRole('button', { name: 'Confirmar e ativar' }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Olá, [DEMO] Admin E2E');
  });

  test('membro (sem permissões editoriais): "sem acesso"', async ({ page }) => {
    await page.goto('/');
    await signIn(page, 'membro@e2e.test');
    await expect(page).toHaveURL(/\/sem-acesso$/);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Sem acesso ao painel');
    await page.goto('/propostas');
    await expect(page).toHaveURL(/\/sem-acesso$/);
    await page.getByRole('button', { name: 'Terminar sessão' }).click();
    await expect(page).toHaveURL(/\/entrar$/);
  });
});

test.describe('painel', () => {
  test('início com as três secções, sem violações de acessibilidade', async ({ page }) => {
    await signInAsEditor(page);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Olá, [DEMO] Editor E2E');
    for (const section of ['Propostas', 'Notícias e artigos', 'Documentos']) {
      await expect(page.getByRole('list', { name: section })).toBeVisible();
    }
    await expect(page.getByText('Sessão de [DEMO] Editor E2E')).toBeVisible();
    await expectNoA11yViolations(page);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    expect(overflow).toBeLessThanOrEqual(0);
  });

  test('lista de propostas com filtro por estado (GET, no URL)', async ({ page }) => {
    await signInAsEditor(page, '/propostas');
    const list = page.getByRole('list', { name: 'Propostas' });
    await expect(list.getByRole('listitem').first()).toBeVisible();
    await expect(list.locator('[data-status]').filter({ hasNotText: 'Rascunho' })).not.toHaveCount(
      0,
    );

    await page.getByLabel('Estado').selectOption('draft');
    await page.getByRole('button', { name: 'Filtrar' }).click();
    await expect(page).toHaveURL(/estado=draft/);
    await expect(list.getByRole('listitem').first()).toBeVisible();
    // Com o filtro, todos os itens estão em rascunho.
    await expect(list.locator('[data-status]').filter({ hasNotText: 'Rascunho' })).toHaveCount(0);
    await expectNoA11yViolations(page);

    await page.getByRole('link', { name: 'Limpar' }).click();
    await expect(page).toHaveURL(/\/propostas$/);
  });

  test('menu marca a página atual e terminar sessão volta ao login', async ({ page }) => {
    await signInAsEditor(page, '/documentos');
    const nav = page.getByRole('navigation', { name: 'Navegação do painel' });
    await expect(nav.getByRole('link', { name: 'Documentos' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    await nav.getByRole('link', { name: 'Notícias e artigos' }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Notícias e artigos');

    await page.getByRole('button', { name: 'Terminar sessão' }).click();
    await expect(page).toHaveURL(/\/entrar$/);
    await page.goto('/');
    await expect(page).toHaveURL(/\/entrar$/);
  });
});

test.describe('funcionalidades (feature flags)', () => {
  test('editor: sem o item no menu e sem permissão na página', async ({ page }) => {
    await signInAsEditor(page, '/funcionalidades');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Funcionalidades');
    await expect(page.getByRole('main').getByRole('alert')).toHaveText(
      'A sua conta não tem permissão para gerir funcionalidades.',
    );
    const nav = page.getByRole('navigation', { name: 'Navegação do painel' });
    await expect(nav.getByRole('link', { name: 'Funcionalidades' })).toHaveCount(0);
  });

  test('administrador com MFA: liga só em staging; percentagem inválida não se grava', async ({
    page,
  }) => {
    await page.goto('/funcionalidades');
    await signIn(page, 'admin@e2e.test');
    await page.getByLabel('Código de 6 dígitos').fill('123456');
    await page.getByRole('button', { name: 'Verificar' }).click();
    await expect(page).toHaveURL(/\/funcionalidades$/);
    const nav = page.getByRole('navigation', { name: 'Navegação do painel' });
    await expect(nav.getByRole('link', { name: 'Funcionalidades' })).toHaveAttribute(
      'aria-current',
      'page',
    );

    const agora = page.getByRole('region', { name: 'Ágora (Fase 2)' });
    await expect(agora.getByText('Desligada', { exact: true })).toBeVisible();
    await expect(agora).toContainText('Para quem: todas as pessoas, em todas as plataformas.');
    await expectNoA11yViolations(page);

    await agora.getByLabel('Ligar esta funcionalidade').check();
    await agora.getByText('Regras', { exact: true }).click();
    await agora.getByLabel('Staging').check();
    await expectNoA11yViolations(page);

    // Percentagem fora do intervalo: erro, nada gravado e o que se marcou fica.
    await agora.getByLabel('Percentagem de pessoas com sessão').fill('150');
    await agora.getByRole('button', { name: 'Guardar' }).click();
    await expect(agora.getByRole('alert')).toContainText('Regras inválidas');
    await expect(agora.getByText('Desligada', { exact: true })).toBeVisible();
    await expect(agora.getByLabel('Staging')).toBeChecked();

    await agora.getByLabel('Percentagem de pessoas com sessão').fill('');
    await agora.getByRole('button', { name: 'Guardar' }).click();
    await expect(agora.getByRole('status')).toHaveText('Alteração guardada.');
    await expect(agora.getByText('Ligada', { exact: true })).toBeVisible();
    await expect(agora).toContainText('Para quem: Staging');
  });
});
