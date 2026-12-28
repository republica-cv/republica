import AxeBuilder from '@axe-core/playwright';
import { expect, test, type APIRequestContext, type Page } from '@playwright/test';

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
  // Depois de uma navegação do lado do cliente, o Next põe o título a seguir ao conteúdo.
  await expect(page).toHaveTitle(/\S/);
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

    // Uma funcionalidade desligada (a Ágora já está ligada fora de produção).
    const binding = page.getByRole('region', { name: 'Votação vinculativa (Fase 2B)' });
    await expect(binding.getByText('Desligada', { exact: true })).toBeVisible();
    await expect(binding).toContainText('Para quem: todas as pessoas, em todas as plataformas.');
    await expectNoA11yViolations(page);

    await binding.getByLabel('Ligar esta funcionalidade').check();
    await binding.getByText('Regras', { exact: true }).click();
    await binding.getByLabel('Staging').check();
    await expectNoA11yViolations(page);

    // Percentagem fora do intervalo: erro, nada gravado e o que se marcou fica.
    await binding.getByLabel('Percentagem de pessoas com sessão').fill('150');
    await binding.getByRole('button', { name: 'Guardar' }).click();
    await expect(binding.getByRole('alert')).toContainText('Regras inválidas');
    await expect(binding.getByText('Desligada', { exact: true })).toBeVisible();
    await expect(binding.getByLabel('Staging')).toBeChecked();

    await binding.getByLabel('Percentagem de pessoas com sessão').fill('');
    await binding.getByRole('button', { name: 'Guardar' }).click();
    await expect(binding.getByRole('status')).toHaveText('Alteração guardada.');
    await expect(binding.getByText('Ligada', { exact: true })).toBeVisible();
    await expect(binding).toContainText('Para quem: Staging');
  });
});

test.describe('membros', () => {
  const API = 'http://localhost:4100';

  /** Pedido pendente de uma conta nova (registo e pedido pela API simulada). */
  async function pendingRequest(request: APIRequestContext, name: string) {
    const email = `pedido-${Date.now()}-${Math.random().toString(36).slice(2, 7)}@e2e.test`;
    await request.post(`${API}/api/v1/auth/register`, {
      data: { email, displayName: name, locale: 'pt-PT', acceptTerms: true },
    });
    const { token } = await (await request.get(`${API}/__e2e/outbox?to=${email}`)).json();
    const session = await (
      await request.post(`${API}/auth/v1/verify`, { data: { type: 'signup', token_hash: token } })
    ).json();
    const res = await request.post(`${API}/api/v1/me/membership`, {
      headers: { authorization: `Bearer ${session.access_token}` },
      data: { municipality: 'praia', acceptPrinciples: true, consentData: true },
    });
    expect(res.status()).toBe(201);
  }

  test('editor: sem o item no menu e sem permissão na página', async ({ page }) => {
    await signInAsEditor(page, '/membros');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Membros');
    await expect(page.getByRole('main').getByRole('alert')).toHaveText(
      'A sua conta não tem permissão para esta ação.',
    );
    const nav = page.getByRole('navigation', { name: 'Navegação do painel' });
    await expect(nav.getByRole('link', { name: 'Membros' })).toHaveCount(0);
  });

  test('administrador com MFA: aprova um pedido e recusa outro com motivo', async ({
    page,
    request,
  }) => {
    const suffix = `${test.info().project.name}-${Date.now()}`;
    const approveName = `[DEMO] Aprovar ${suffix}`;
    const rejectName = `[DEMO] Recusar ${suffix}`;
    await pendingRequest(request, approveName);
    await pendingRequest(request, rejectName);

    await page.goto('/membros');
    await signIn(page, 'admin@e2e.test');
    await page.getByLabel('Código de 6 dígitos').fill('123456');
    await page.getByRole('button', { name: 'Verificar' }).click();
    await expect(page).toHaveURL(/\/membros$/);
    await expect(
      page
        .getByRole('navigation', { name: 'Navegação do painel' })
        .getByRole('link', { name: 'Membros' }),
    ).toHaveAttribute('aria-current', 'page');
    await expectNoA11yViolations(page);

    const approve = page.getByRole('article', { name: approveName });
    await expect(approve).toContainText('Praia');
    await approve.getByRole('button', { name: 'Aprovar' }).click();
    await expect(page.getByRole('main').getByRole('status')).toHaveText(
      'Pedido aprovado. A pessoa passou a ter o papel de membro.',
    );
    await expect(page.getByRole('article', { name: approveName })).toHaveCount(0);

    const reject = page.getByRole('article', { name: rejectName });
    await reject.locator('summary').click();
    await reject.getByLabel(/Motivo da recusa/).fill('[DEMO] Motivo de teste');
    await reject.getByRole('button', { name: 'Confirmar a recusa' }).click();
    await expect(page.getByRole('main').getByRole('status')).toHaveText('Pedido recusado.');

    await page.getByRole('link', { name: 'Aprovado', exact: true }).click();
    await expect(page.getByRole('article', { name: approveName })).toBeVisible();
    await page.getByRole('link', { name: 'Recusado', exact: true }).click();
    await expect(page.getByRole('article', { name: rejectName })).toContainText(
      '[DEMO] Motivo de teste',
    );
  });
});

test.describe('moderação', () => {
  const API = 'http://localhost:4100';

  /** Conta nova (registo simulado); devolve o token da sessão. */
  async function account(request: APIRequestContext, name: string) {
    const email = `mod-${Date.now()}-${Math.random().toString(36).slice(2, 7)}@e2e.test`;
    await request.post(`${API}/api/v1/auth/register`, {
      data: { email, displayName: name, locale: 'pt-PT', acceptTerms: true },
    });
    const { token } = await (await request.get(`${API}/__e2e/outbox?to=${email}`)).json();
    const session = await (
      await request.post(`${API}/auth/v1/verify`, { data: { type: 'signup', token_hash: token } })
    ).json();
    return { authorization: `Bearer ${session.access_token}` };
  }

  /** Um comentário denunciado (como spam) numa proposta pública da API simulada. */
  async function reportedComment(request: APIRequestContext, body: string) {
    const author = await account(request, '[DEMO] Autor denunciado');
    const reporter = await account(request, '[DEMO] Quem denuncia');
    const comment = await (
      await request.post(`${API}/api/v1/me/comments`, {
        headers: author,
        data: { proposalId: '00000000-0000-4000-9000-000000000007', body },
      })
    ).json();
    await request.post(`${API}/api/v1/me/reports`, {
      headers: reporter,
      data: { commentId: comment.id, category: 'spam', note: '[DEMO] nota de teste' },
    });
  }

  test('editor: sem o item no menu e sem permissão na página', async ({ page }) => {
    await signInAsEditor(page, '/moderacao');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Moderação');
    await expect(page.getByRole('main').getByRole('alert')).toHaveText(
      'A sua conta não tem permissão para esta ação.',
    );
    const nav = page.getByRole('navigation', { name: 'Navegação do painel' });
    await expect(nav.getByRole('link', { name: 'Moderação' })).toHaveCount(0);
  });

  test('administrador com MFA: ocultar, restaurar e suspender a conta', async ({
    page,
    request,
  }, info) => {
    const body = `[DEMO] Comentário denunciado ${info.project.name} ${Date.now()}`;
    await reportedComment(request, body);

    await page.goto('/moderacao');
    await signIn(page, 'admin@e2e.test');
    await page.getByLabel('Código de 6 dígitos').fill('123456');
    await page.getByRole('button', { name: 'Verificar' }).click();
    await expect(page).toHaveURL(/\/moderacao$/);

    const item = page.getByRole('article').filter({ hasText: body });
    await expect(item).toContainText('1 denúncia aberta');
    await expect(item).toContainText('Spam ou publicidade · 1');
    // Quem denunciou nunca aparece.
    await expect(item).not.toContainText('Quem denuncia');
    await expectNoA11yViolations(page);

    await item.getByRole('button', { name: 'Ocultar' }).click();
    await expect(page.getByRole('main').getByRole('status')).toHaveText('Comentário ocultado.');
    await expect(page.getByRole('article').filter({ hasText: body })).toHaveCount(0);

    await page.getByRole('link', { name: 'Ocultados' }).click();
    const hidden = page.getByRole('article').filter({ hasText: body });
    await expect(hidden).toContainText('Ocultado por: Spam ou publicidade');
    await hidden.getByText('Suspender a conta').click();
    await hidden.getByLabel(/Motivo da suspensão/).fill('[DEMO] Spam repetido');
    await hidden.getByRole('button', { name: 'Confirmar a suspensão' }).click();
    await expect(page.getByRole('main').getByRole('status')).toHaveText(
      'Conta suspensa. O acesso foi bloqueado.',
    );
    await expect(page.getByRole('article').filter({ hasText: body })).toContainText(
      'Conta suspensa',
    );

    await page
      .getByRole('article')
      .filter({ hasText: body })
      .getByRole('button', { name: 'Restaurar' })
      .click();
    await expect(page.getByRole('main').getByRole('status')).toHaveText('Comentário restaurado.');
  });

  test('administrador com MFA: debates denunciados da Ágora (ocultar e restaurar)', async ({
    page,
    request,
  }, info) => {
    const title = `[DEMO] Debate denunciado ${info.project.name} ${Date.now()}`;
    const author = await account(request, '[DEMO] Autora do debate');
    const reporter = await account(request, '[DEMO] Quem denuncia');
    const debate = await (
      await request.post(`${API}/api/v1/me/debates`, {
        headers: author,
        data: { title, body: '[DEMO] Texto do debate denunciado.' },
      })
    ).json();
    await request.post(`${API}/api/v1/me/reports`, {
      headers: reporter,
      data: { debateId: debate.id, category: 'off_topic' },
    });

    await page.goto('/moderacao?tipo=debates');
    await signIn(page, 'admin@e2e.test');
    await page.getByLabel('Código de 6 dígitos').fill('123456');
    await page.getByRole('button', { name: 'Verificar' }).click();
    await expect(page).toHaveURL(/\/moderacao\?tipo=debates$/);
    await expect(page.getByRole('link', { name: 'Debates' })).toHaveAttribute(
      'aria-current',
      'page',
    );

    const item = page.getByRole('article').filter({ hasText: title });
    await expect(item).toContainText('Por [DEMO] Autora do debate');
    await expect(item).toContainText('Fora do tema · 1');
    await expectNoA11yViolations(page);

    await item.getByRole('button', { name: 'Ocultar' }).click();
    await expect(page.getByRole('main').getByRole('status')).toHaveText(
      'Debate ocultado. Quem o abriu foi avisado.',
    );
    await page.getByRole('link', { name: 'Ocultados' }).click();
    await expect(page).toHaveURL(/tipo=debates&vista=hidden$/);
    const hidden = page.getByRole('article').filter({ hasText: title });
    await expect(hidden).toContainText('Ocultado por: Fora do tema');
    await hidden.getByRole('button', { name: 'Restaurar' }).click();
    await expect(page.getByRole('main').getByRole('status')).toHaveText('Debate restaurado.');
  });
});
