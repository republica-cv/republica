import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

/**
 * Criar conta de ponta a ponta (ADR-016) contra a API e o Supabase Auth simulados
 * (e2e/mock-auth.mjs): formulário → email (caixa de saída simulada) → confirmar com o
 * botão → escolher a password → entrar.
 */
const API = 'http://localhost:4100';

async function expectNoA11yViolations(page: Page) {
  // Depois de uma navegação do lado do cliente, o Next põe o título a seguir ao conteúdo.
  await expect(page).toHaveTitle(/\S/);
  const { violations } = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze();
  expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(' | ')}`)).toEqual([]);
}

const unique = (prefix: string) =>
  `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}@e2e.test`;

test.describe('criar conta', () => {
  test('do login ao perfil: registo, confirmação por botão, password e entrada', async ({
    page,
    request,
  }) => {
    const email = unique('nova');
    await page.goto('/entrar');
    await page.getByRole('link', { name: 'Criar conta' }).click();
    await expect(page).toHaveURL(/\/criar-conta$/);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Criar conta');
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex/);
    await expectNoA11yViolations(page);

    // Sem dados: erros por campo (incluindo os termos), ligados aos campos.
    await page.getByRole('button', { name: 'Criar conta' }).click();
    await expect(page.getByLabel('Nome de apresentação')).toHaveAccessibleDescription(
      /Indique um nome com 2 a 120 caracteres\./,
    );
    await expect(page.getByLabel('Email')).toHaveAccessibleDescription('Indique um email válido.');
    await expect(page.getByRole('checkbox')).toHaveAccessibleDescription(
      /aceite os termos e a política de privacidade/,
    );

    await page.getByLabel('Nome de apresentação').fill('[DEMO] Nova Pessoa');
    await page.getByLabel('Email').fill(email);
    await page.getByRole('checkbox').check();
    await page.getByRole('button', { name: 'Criar conta' }).click();
    await expect(page.getByRole('status')).toContainText(`Enviámos uma ligação para ${email}`);

    // A ligação do email: abrir a página não confirma nada; só o botão.
    const message = await (await request.get(`${API}/__e2e/outbox?to=${email}`)).json();
    expect(message.kind).toBe('confirm');
    await page.goto(`/confirmar-email?token=${message.token}`);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Confirmar o email');
    await expectNoA11yViolations(page);
    await page.getByRole('button', { name: 'Confirmar o email' }).click();

    await expect(page).toHaveURL(/\/conta\/nova-password\?nova=1$/);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Escolha a sua password');
    await page.getByLabel('Nova password', { exact: true }).fill('uma-frase-bem-longa');
    await page.getByLabel('Repetir a nova password').fill('uma-frase-bem-longa');
    await page.getByRole('button', { name: 'Guardar password' }).click();

    await expect(page).toHaveURL(/\/entrar\?criada=1$/);
    await expect(page.getByRole('main').getByRole('status')).toHaveText(
      'Conta criada. Entre com o seu email e a password que escolheu.',
    );
    await page.getByLabel('Email').fill(email);
    await page.getByLabel('Password', { exact: true }).fill('uma-frase-bem-longa');
    await page.getByRole('main').getByRole('button', { name: 'Entrar' }).click();
    await expect(page).toHaveURL(/\/perfil$/);
    await expect(page.getByRole('main')).toContainText('[DEMO] Nova Pessoa');
  });

  test('email já registado: a mesma resposta; o email diz que a conta existe', async ({
    page,
    request,
  }) => {
    await page.goto('/criar-conta');
    await page.getByLabel('Nome de apresentação').fill('[DEMO] Outra Pessoa');
    await page.getByLabel('Email').fill('membro@e2e.test');
    await page.getByRole('checkbox').check();
    await page.getByRole('button', { name: 'Criar conta' }).click();
    await expect(page.getByRole('status')).toContainText(
      'Enviámos uma ligação para membro@e2e.test',
    );
    const message = await (await request.get(`${API}/__e2e/outbox?to=membro@e2e.test`)).json();
    expect(message.kind).toBe('exists');
  });

  test('ligação inválida, gasta ou sem token: aviso e caminho para pedir outra', async ({
    page,
  }) => {
    await page.goto('/confirmar-email?token=nao-existe');
    await page.getByRole('button', { name: 'Confirmar o email' }).click();
    await expect(page.getByRole('main').getByRole('alert')).toHaveText(
      'A ligação expirou ou já foi usada. Crie a conta outra vez com o mesmo email para receber uma nova.',
    );
    await page.goto('/confirmar-email');
    await expect(page.getByRole('main').getByRole('alert')).toContainText('A ligação expirou');
    await expect(page.getByRole('button', { name: 'Confirmar o email' })).toHaveCount(0);
    await page.getByRole('link', { name: 'Criar conta' }).click();
    await expect(page).toHaveURL(/\/criar-conta$/);
  });

  test('termos e privacidade: textos provisórios, marcados DEMO', async ({ page }) => {
    const pages: [string, string][] = [
      ['/termos', 'Termos de utilização'],
      ['/privacidade', 'Política de privacidade'],
    ];
    for (const [path, title] of pages) {
      await page.goto(path);
      await expect(page.getByRole('heading', { level: 1 })).toHaveText(title);
      await expect(page.getByRole('note')).toContainText('Texto provisório (DEMO)');
      await expectNoA11yViolations(page);
    }
  });
});
