import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

/** Supabase Auth simulado (e2e/mock-auth.mjs). Cada teste tem o seu contexto (cookies). */
const E2E_PASSWORD = 'e2e-password-123';

async function signIn(page: Page, email: string, password = E2E_PASSWORD) {
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password', { exact: true }).fill(password);
  await page.getByRole('main').getByRole('button', { name: 'Entrar' }).click();
}

const formAlert = (page: Page) => page.getByRole('main').getByRole('alert');

async function expectNoA11yViolations(page: Page) {
  // Depois de uma navegação do lado do cliente, o Next põe o título a seguir ao conteúdo.
  await expect(page).toHaveTitle(/\S/);
  const { violations } = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze();
  expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(' | ')}`)).toEqual([]);
}

test.describe('login', () => {
  test('página privada sem sessão leva ao login e volta ao destino', async ({ page }) => {
    await page.goto('/perfil/seguranca');
    await expect(page).toHaveURL(/\/entrar\?next=%2Fperfil%2Fseguranca$/);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Entrar');
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex/);
    await expectNoA11yViolations(page);

    await signIn(page, 'membro@e2e.test');
    await expect(page).toHaveURL(/\/perfil\/seguranca$/);
  });

  test('credenciais erradas: mensagem genérica (sem dizer se a conta existe)', async ({ page }) => {
    await page.goto('/entrar');
    await signIn(page, 'nao.existe@e2e.test', 'qualquer-coisa-123');
    await expect(formAlert(page)).toHaveText('Email ou password incorretos.');
    await signIn(page, 'membro@e2e.test', 'password-errada-1');
    await expect(formAlert(page)).toHaveText('Email ou password incorretos.');
  });

  test('email inválido: erro no campo, ligado por aria-describedby', async ({ page }) => {
    await page.goto('/entrar');
    await signIn(page, 'isto-nao-e-email');
    const email = page.getByLabel('Email');
    await expect(email).toHaveAttribute('aria-invalid', 'true');
    await expect(email).toHaveAccessibleDescription('Indique um email válido.');
  });

  test('membro: perfil, cookies httpOnly, topbar e saída', async ({ page, context }) => {
    await page.goto('/entrar');
    await signIn(page, 'membro@e2e.test');
    await expect(page).toHaveURL(/\/perfil$/);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('[DEMO] Membro E2E');
    await expect(page.getByText('Membro', { exact: true })).toBeVisible();
    await expect(page.getByText('Esta sessão')).toBeVisible();

    const cookies = await context.cookies();
    const session = cookies.filter((c) => c.name.startsWith('sb-'));
    expect(session.length).toBeGreaterThan(0);
    expect(session.every((c) => c.httpOnly && c.sameSite === 'Lax')).toBe(true);
    expect(await page.evaluate(() => document.cookie.includes('sb-'))).toBe(false);
    await expectNoA11yViolations(page);

    // Páginas públicas continuam estáticas; a topbar mostra "Perfil" (desktop).
    await page.goto('/');
    if ((page.viewportSize()?.width ?? 0) >= 640) {
      await expect(page.getByRole('banner').getByRole('link', { name: 'Perfil' })).toBeVisible();
    }

    await page.goto('/perfil');
    await page.getByRole('button', { name: 'Terminar sessão' }).click();
    await expect(page).toHaveURL(/\/$/);
    await page.goto('/perfil');
    await expect(page).toHaveURL(/\/entrar$/);
  });

  test('com sessão, /entrar segue para o perfil', async ({ page }) => {
    await page.goto('/entrar');
    await signIn(page, 'membro@e2e.test');
    await expect(page).toHaveURL(/\/perfil$/);
    await page.goto('/entrar');
    await expect(page).toHaveURL(/\/perfil$/);
  });

  test('destino externo no ?next é ignorado (sem redirecionamento aberto)', async ({ page }) => {
    await page.goto('/entrar?next=%2F%2Fexemplo.com');
    await signIn(page, 'membro@e2e.test');
    await expect(page).toHaveURL(/localhost:\d+\/perfil$/);
  });
});

test.describe('verificação em dois passos', () => {
  test('editor com MFA: pede o código, recusa o errado e entra com o certo', async ({ page }) => {
    await page.goto('/entrar');
    await signIn(page, 'editor@e2e.test');
    await expect(page).toHaveURL(/\/entrar\/verificar$/);
    await expectNoA11yViolations(page);

    const code = page.getByLabel('Código de 6 dígitos');
    await code.fill('12345');
    await page.getByRole('button', { name: 'Verificar' }).click();
    await expect(code).toHaveAccessibleDescription('O código tem 6 dígitos.');

    await code.fill('000000');
    await page.getByRole('button', { name: 'Verificar' }).click();
    await expect(formAlert(page)).toContainText('Código incorreto');

    await code.fill('123 456');
    await page.getByRole('button', { name: 'Verificar' }).click();
    await expect(page).toHaveURL(/\/perfil$/);
    await expect(page.getByText('Verificação em dois passos ativa.')).toBeVisible();
  });

  test('sem o segundo passo, as páginas privadas voltam a pedi-lo', async ({ page }) => {
    await page.goto('/entrar');
    await signIn(page, 'editor@e2e.test');
    await expect(page).toHaveURL(/\/entrar\/verificar$/);
    await page.goto('/perfil/seguranca');
    await expect(page).toHaveURL(/\/entrar\/verificar\?next=%2Fperfil%2Fseguranca$/);
  });

  test('administrador sem MFA: obrigado a ativar (QR, código errado, código certo)', async ({
    page,
  }) => {
    await page.goto('/entrar');
    await signIn(page, 'admin.novo@e2e.test');
    await expect(page).toHaveURL(/\/perfil\/seguranca$/);
    await expect(page.getByText('O seu papel exige verificação em dois passos.')).toBeVisible();

    await page.getByRole('button', { name: 'Ativar verificação em dois passos' }).click();
    await expect(
      page.getByRole('img', { name: 'Código QR para a aplicação autenticadora' }),
    ).toBeVisible();
    await expect(page.getByText('E2EDEMOSECRET234')).toBeVisible();
    await expectNoA11yViolations(page);

    const code = page.getByLabel('Código de 6 dígitos');
    await code.fill('999999');
    await page.getByRole('button', { name: 'Confirmar e ativar' }).click();
    await expect(formAlert(page)).toContainText('Código incorreto');

    await code.fill('123456');
    await page.getByRole('button', { name: 'Confirmar e ativar' }).click();
    await expect(page).toHaveURL(/\/perfil\/seguranca\?ativada=1$/);
    await expect(page.getByRole('status')).toHaveText('Verificação em dois passos ativada.');
  });
});

test.describe('recuperar password', () => {
  test('pedido com resposta igual exista ou não a conta; ligação; nova password', async ({
    page,
    request,
  }) => {
    await page.goto('/entrar');
    await page.getByRole('link', { name: 'Esqueceu-se da password?' }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Recuperar password');
    await page.getByLabel('Email').fill('qualquer@e2e.test');
    await page.getByRole('button', { name: 'Enviar ligação' }).click();
    await expect(page.getByRole('status')).toContainText('Se existir uma conta com este email');

    // Com conta: o email sai da nossa API, com a ligação de uso único.
    await page.goto('/recuperar-password');
    await page.getByLabel('Email').fill('membro@e2e.test');
    await page.getByRole('button', { name: 'Enviar ligação' }).click();
    await expect(page.getByRole('status')).toContainText('Se existir uma conta com este email');
    const message = await (
      await request.get('http://localhost:4100/__e2e/outbox?to=membro@e2e.test')
    ).json();
    expect(message.kind).toBe('recover');

    // Abrir a ligação não gasta o token: só o botão (antivírus de email).
    await page.goto(`/recuperar-password/continuar?token=${message.token}`);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Definir uma password nova');
    await page.getByRole('button', { name: 'Continuar' }).click();
    await expect(page).toHaveURL(/\/conta\/nova-password$/);
    await page.getByLabel('Nova password', { exact: true }).fill('curta');
    await page.getByLabel('Repetir a nova password').fill('outra');
    await page.getByRole('button', { name: 'Guardar password' }).click();
    await expect(page.getByLabel('Nova password', { exact: true })).toHaveAccessibleDescription(
      /Pelo menos 10 caracteres.*A password precisa de pelo menos 10 caracteres\./,
    );
    await expect(page.getByLabel('Repetir a nova password')).toHaveAccessibleDescription(
      'As passwords não coincidem.',
    );

    const strong = 'uma frase longa e segura';
    await page.getByLabel('Nova password', { exact: true }).fill(strong);
    await page.getByLabel('Repetir a nova password').fill(strong);
    await page.getByRole('button', { name: 'Guardar password' }).click();
    await expect(page).toHaveURL(/\/entrar\?alterada=1$/);
    await expect(page.getByRole('status')).toHaveText(
      'Password alterada. Entre com a nova password.',
    );
  });

  test('ligação inválida ou expirada', async ({ page }) => {
    await page.goto('/auth/callback?code=errado');
    await expect(page).toHaveURL(/\/entrar\?link=invalido$/);
    await expect(formAlert(page)).toContainText('A ligação expirou');
  });
});

test.describe('sessões', () => {
  test('terminar outra sessão revoga-a de imediato', async ({ browser }) => {
    // Duas "máquinas" com a mesma conta.
    const a = await (await browser.newContext({ locale: 'pt-PT' })).newPage();
    const b = await (await browser.newContext({ locale: 'pt-PT' })).newPage();
    for (const page of [a, b]) {
      await page.goto('/entrar');
      await signIn(page, 'editor@e2e.test');
      await page.getByLabel('Código de 6 dígitos').fill('123456');
      await page.getByRole('button', { name: 'Verificar' }).click();
      await expect(page).toHaveURL(/\/perfil$/);
    }
    await a.reload();
    await a.getByRole('button', { name: 'Terminar todas as outras' }).click();
    await expect(a.getByText('Não há outras sessões.')).toBeVisible();

    // A outra máquina perde o acesso logo no pedido seguinte.
    await b.reload();
    await expect(b).toHaveURL(/\/entrar$/);
  });
});
