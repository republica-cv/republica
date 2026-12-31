import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

/**
 * Painel das organizações (3B.3b) contra a API simulada (apps/web/e2e/mock-console.mjs).
 * Contas do Supabase Auth simulado: password comum, código TOTP válido "123456".
 * direcao@e2e.test dirige o [DEMO] Partido E2E e só edita na [DEMO] Associação E2E (suspensa);
 * membro@e2e.test é filiado do partido (escreve propostas, sem o segundo fator).
 */
const PASSWORD = 'e2e-password-123';
const PARTY = '/demo-partido-e2e';
const ASSOCIATION = '/demo-associacao-e2e';

async function signIn(page: Page, email: string) {
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password', { exact: true }).fill(PASSWORD);
  await page.getByRole('button', { name: 'Entrar' }).click();
}

async function verify(page: Page) {
  await page.getByLabel('Código de 6 dígitos').fill('123456');
  await page.getByRole('button', { name: 'Verificar' }).click();
}

async function signInAsDirection(page: Page, path = '/') {
  await page.goto(path);
  await signIn(page, 'direcao@e2e.test');
  await verify(page);
}

/** Valor de um campo datetime-local na hora de Cabo Verde (UTC−1), daqui a `ms`. */
const cvLocal = (ms: number) =>
  new Date(Date.now() + ms - 60 * 60 * 1000).toISOString().slice(0, 16);

async function expectNoA11yViolations(page: Page) {
  // Depois de uma navegação do lado do cliente, o Next põe o título a seguir ao conteúdo.
  await expect(page).toHaveTitle(/\S/);
  const { violations } = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze();
  expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(' | ')}`)).toEqual([]);
}

test.describe('porta do painel das organizações', () => {
  test('sem sessão: login com segundo fator e regresso à organização; privado e noindex', async ({
    page,
  }) => {
    const res = await page.goto(PARTY);
    await expect(page).toHaveURL(/\/entrar\?next=%2Fdemo-partido-e2e$/);
    expect(res?.headers()['x-robots-tag']).toBe('noindex, nofollow');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Entrar');
    // Sem password (esquecida ou conta criada com o Google): define-se no site.
    await expect(page.getByRole('link', { name: 'Definir a password' })).toHaveAttribute(
      'href',
      /\/recuperar-password$/,
    );
    await expectNoA11yViolations(page);

    await signIn(page, 'direcao@e2e.test');
    await expect(page).toHaveURL(/\/entrar\/verificar\?next=%2Fdemo-partido-e2e$/);
    await verify(page);
    await expect(page).toHaveURL(/\/demo-partido-e2e$/);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('[DEMO] Partido E2E');
  });

  test('a equipa da plataforma não vê organizações; quem não tem papel também não', async ({
    page,
  }) => {
    await page.goto('/');
    await signIn(page, 'admin@e2e.test');
    await verify(page);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('As suas organizações');
    await expect(page.getByText('Ainda não tem um papel em nenhuma organização.')).toBeVisible();
    // A organização dos outros: nem se sabe que existe.
    await page.goto(PARTY);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Página não encontrada');
  });
});

test.describe('uma organização', () => {
  test('seletor das organizações e início do partido, com a cor dele', async ({ page }) => {
    await signInAsDirection(page);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('As suas organizações');
    await expectNoA11yViolations(page);
    await expect(page.getByRole('link', { name: /\[DEMO\] Associação E2E/ })).toBeVisible();
    await page.getByRole('link', { name: /\[DEMO\] Partido E2E/ }).click();

    await expect(page).toHaveURL(/\/demo-partido-e2e$/);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('[DEMO] Partido E2E');
    const nav = page.getByRole('navigation', { name: 'Navegação da organização' });
    await expect(nav.getByRole('link', { name: 'Perfil' })).toBeVisible();
    await expect(nav.getByRole('link', { name: 'Equipa' })).toBeVisible();
    await expect(page.getByText('Direção da organização')).toBeVisible();
    await expectNoA11yViolations(page);
  });

  test('associação suspensa onde só edita: só leitura, sem perfil nem equipa', async ({ page }) => {
    await signInAsDirection(page, ASSOCIATION);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('[DEMO] Associação E2E');
    await expect(page.getByText(/não está ativa \(suspensa\)/)).toBeVisible();
    const nav = page.getByRole('navigation', { name: 'Navegação da organização' });
    await expect(nav.getByRole('link', { name: 'Perfil' })).toHaveCount(0);
    await expectNoA11yViolations(page);
    await page.goto(`${ASSOCIATION}/equipa`);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Página não encontrada');
  });

  test('perfil: muda a sigla e a cor, com pré-visualização; cor inválida assinalada', async ({
    page,
  }) => {
    await signInAsDirection(page, `${PARTY}/perfil`);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Perfil');
    await expect(page.getByText('Pré-visualização')).toBeVisible();
    await expectNoA11yViolations(page);

    await page.getByLabel('Cor da organização').fill('azul');
    await expect(
      page.getByText('Sem cor: a organização usa as cores da plataforma.'),
    ).toBeVisible();
    await page.getByRole('button', { name: 'Guardar o perfil' }).click();
    await expect(page.getByText('Indique uma cor no formato #RRGGBB.')).toBeVisible();
    // O que foi escrito não se perde.
    await expect(page.getByLabel('Cor da organização')).toHaveValue('azul');

    await page.getByLabel('Sigla').fill('PE2E');
    await page.getByLabel('Cor da organização').fill('#ffff00');
    await expect(page.getByText('Pré-visualização')).toBeVisible();
    await page.getByRole('button', { name: 'Guardar o perfil' }).click();
    await expect(page.getByText('Perfil guardado.')).toBeVisible();
    await expect(page.getByLabel('Sigla')).toHaveValue('PE2E');
    await expect(page.getByLabel('Cor da organização')).toHaveValue('#FFFF00');
    // A faixa da organização mostra a sigla nova.
    await expect(page.locator('aside').getByText('PE2E')).toBeVisible();

    await page.getByRole('button', { name: 'Guardar o perfil' }).click();
    await expect(page.getByText('Não há alterações para guardar.')).toBeVisible();
  });

  test('perfil: carregar e retirar o símbolo (3B.5d)', async ({ page }) => {
    // Um PNG de 1×1.
    const png = Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
      'base64',
    );
    await signInAsDirection(page, `${PARTY}/perfil`);
    const section = page.getByRole('region', { name: 'Símbolo' });
    await expect(section.getByText('Ainda sem símbolo.')).toBeVisible();

    // O tipo vê-se pelo conteúdo, não pelo nome.
    await section.getByLabel('Imagem do símbolo').setInputFiles({
      name: 'falso.png',
      mimeType: 'image/png',
      buffer: Buffer.from('não sou uma imagem'),
    });
    await section.getByRole('button', { name: 'Carregar o símbolo' }).click();
    await expect(section.getByLabel('Imagem do símbolo')).toHaveAccessibleDescription(
      /A imagem tem de ser PNG, JPEG ou WebP\./,
    );

    await section
      .getByLabel('Imagem do símbolo')
      .setInputFiles({ name: 'simbolo.png', mimeType: 'image/png', buffer: png });
    await section.getByRole('button', { name: 'Carregar o símbolo' }).click();
    await expect(section.getByText('Símbolo carregado.')).toBeVisible();
    const img = section.getByRole('img', { name: 'Símbolo de [DEMO] Partido E2E' });
    await expect(img).toBeVisible();
    await expect.poll(() => img.evaluate((el) => (el as HTMLImageElement).naturalWidth)).toBe(1);
    await expectNoA11yViolations(page);

    await section.getByRole('button', { name: 'Retirar o símbolo' }).click();
    await expect(section.getByText('Símbolo retirado.')).toBeVisible();
    await expect(section.getByText('Ainda sem símbolo.')).toBeVisible();
  });

  test('equipa: dar e retirar um papel; a única pessoa na direção não sai', async ({
    page,
  }, testInfo) => {
    await signInAsDirection(page, `${PARTY}/equipa`);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Equipa');
    await expect(page.getByText('Única pessoa na direção')).toBeVisible();
    await expectNoA11yViolations(page);

    await page.getByLabel('Email da conta').fill('ninguem@e2e.test');
    await page.getByRole('button', { name: 'Dar o papel' }).click();
    await expect(page.getByText('Não há nenhuma conta confirmada com este email.')).toBeVisible();

    // Cada projeto (computador, telemóvel) usa uma conta diferente; a cópia é por sessão.
    const [email, name] =
      testInfo.project.name === 'mobile'
        ? ['tesouraria@e2e.test', '[DEMO] Tesouraria E2E']
        : ['membro@e2e.test', '[DEMO] Membro E2E'];
    await page.getByLabel('Email da conta').fill(email);
    await page.getByRole('button', { name: 'Dar o papel' }).click();
    await expect(page.getByText('Papel atribuído.')).toBeVisible();
    await expect(page.getByText(name)).toBeVisible();

    await page.getByLabel('Email da conta').fill(email);
    await page.getByRole('button', { name: 'Dar o papel' }).click();
    await expect(page.getByText('Esta pessoa já tem este papel.')).toBeVisible();

    await page.getByRole('button', { name: `Retirar o papel Editor a ${name}` }).click();
    await expect(page.getByText(name)).toHaveCount(0);
    await expectNoA11yViolations(page);
  });

  test('equipa: a coordenação de concelho leva o concelho (3B.8c-4)', async ({ page }) => {
    await signInAsDirection(page, `${PARTY}/equipa`);
    await page.getByLabel('Email da conta').fill('editor@e2e.test');
    await page.getByLabel('Papel', { exact: true }).selectOption('LOCAL_COORDINATOR');
    await page.getByRole('button', { name: 'Dar o papel' }).click();
    // Sem o concelho: erro junto ao campo; o papel escolhido fica.
    await expect(page.getByLabel('Território')).toHaveAccessibleDescription(
      /Escolha uma ilha para a coordenação de ilha, ou um concelho para a de concelho\./,
    );
    await expect(page.getByLabel('Papel', { exact: true })).toHaveValue('LOCAL_COORDINATOR');
    await page.getByLabel('Território').selectOption('municipality:praia');
    await page.getByRole('button', { name: 'Dar o papel' }).click();
    await expect(page.getByText('Papel atribuído.')).toBeVisible();
    await expect(page.getByText('Coordenação de concelho · Praia')).toBeVisible();
    await expectNoA11yViolations(page);

    await page
      .getByRole('button', {
        name: 'Retirar o papel Coordenação de concelho (Praia) a [DEMO] Editor E2E',
      })
      .click();
    await expect(page.getByText('Coordenação de concelho · Praia')).toHaveCount(0);
  });

  test('membros: a direção aprova e recusa pedidos de filiação; vê os simpatizantes', async ({
    page,
  }) => {
    await signInAsDirection(page, PARTY);
    const nav = page.getByRole('navigation', { name: 'Navegação da organização' });
    await nav.getByRole('link', { name: 'Membros' }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Membros');
    const pessoa = page.getByRole('article', { name: '[DEMO] Pessoa E2E' });
    await expect(pessoa.getByText('Praia')).toBeVisible();
    await expect(pessoa.getByText(/Declarou ser cidadão cabo-verdiano/)).toBeVisible();
    await expectNoA11yViolations(page);

    await pessoa.getByRole('button', { name: 'Aprovar' }).click();
    await expect(page.getByText('Pedido aprovado. A pessoa foi avisada.')).toBeVisible();
    await expect(page.getByRole('article', { name: '[DEMO] Pessoa E2E' })).toHaveCount(0);

    const outra = page.getByRole('article', { name: '[DEMO] Outra Pessoa E2E' });
    await expect(outra.getByText('Diáspora: Portugal')).toBeVisible();
    await outra.getByText('Recusar', { exact: true }).click();
    await outra.getByLabel('Motivo da recusa (opcional, a pessoa vê-o)').fill('[DEMO] Motivo');
    await outra.getByRole('button', { name: 'Confirmar a recusa' }).click();
    await expect(page.getByText('Pedido recusado. A pessoa foi avisada.')).toBeVisible();

    await page.getByRole('link', { name: 'Filiados' }).click();
    await expect(page.getByRole('article', { name: '[DEMO] Pessoa E2E' })).toBeVisible();
    await page.getByRole('link', { name: 'Simpatizantes' }).click();
    await expect(page.getByRole('article', { name: '[DEMO] Simpatizante E2E' })).toBeVisible();
    await page.getByRole('link', { name: 'Recusados' }).click();
    await expect(page.getByText('[DEMO] Motivo')).toBeVisible();
    await expectNoA11yViolations(page);
  });

  test('sondagens: a direção cria uma interna só para filiados e publica-a', async ({
    page,
  }, info) => {
    const question = `[DEMO] Sondagem do partido ${info.project.name} ${Date.now().toString(36)}`;
    await signInAsDirection(page, PARTY);
    const nav = page.getByRole('navigation', { name: 'Navegação da organização' });
    await nav.getByRole('link', { name: 'Sondagens' }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Sondagens');
    await page.getByRole('link', { name: 'Nova sondagem' }).click();
    // Numa organização, escolhe-se quem responde e quem vê.
    await page.getByLabel('Pergunta', { exact: true }).fill(question);
    await page.getByLabel('Opções', { exact: true }).fill('Sim\nNão');
    await page.getByLabel('Quem pode responder').selectOption('members');
    await page.getByLabel('Quem vê').selectOption('internal');
    await page.getByLabel('Fecha em').fill(cvLocal(2 * 24 * 60 * 60 * 1000));
    // No telemóvel, o formulário cabe na largura do ecrã (sem deslocamento horizontal).
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
    ).toBe(true);
    await expectNoA11yViolations(page);
    await page.getByRole('button', { name: 'Criar rascunho' }).click();
    await expect(page).toHaveURL(/\/demo-partido-e2e\/sondagens\/[0-9a-f-]{36}\?feito=created$/);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(question);
    await page.getByRole('button', { name: 'Publicar' }).click();
    await expect(page).toHaveURL(/\?feito=published$/);
    await expect(page.getByText('Só filiados').first()).toBeVisible();
    await expect(page.getByText('Interna', { exact: true }).first()).toBeVisible();

    await page.goto(`${PARTY}/sondagens?fase=open`);
    await expect(page.getByRole('link', { name: question })).toBeVisible();
    await expectNoA11yViolations(page);
  });

  test('consultas: a direção cria um rascunho com o questionário', async ({ page }, info) => {
    const title = `[DEMO] Consulta do partido ${info.project.name} ${Date.now().toString(36)}`;
    await signInAsDirection(page, `${PARTY}/consultas`);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Consultas');
    await page.getByRole('link', { name: 'Nova consulta' }).click();
    await page.getByLabel('Título').fill(title);
    await page.getByLabel('Quem pode responder').selectOption('supporters');
    await page.getByLabel('Texto da pergunta').first().fill('[DEMO] Que tema prefere?');
    await page.getByLabel('Opções (uma por linha)').first().fill('Saúde\nEducação');
    await page.getByRole('button', { name: 'Criar rascunho' }).click();
    await expect(page).toHaveURL(/\/demo-partido-e2e\/consultas\/[0-9a-f-]{36}\?feito=created$/);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(title);
    await expect(page.getByText('Filiados e simpatizantes').first()).toBeVisible();
    await expectNoA11yViolations(page);
  });

  test('sondagens numa organização suspensa: só leitura', async ({ page }) => {
    await signInAsDirection(page, `${ASSOCIATION}/sondagens/nova`);
    await expect(page.getByText('Esta organização não está ativa: o painel só lê.')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Criar rascunho' })).toHaveCount(0);
  });

  test('eventos: a direção cria um evento interno só para filiados e publica-o', async ({
    page,
  }, info) => {
    const title = `[DEMO] Evento do partido ${info.project.name} ${Date.now().toString(36)}`;
    await signInAsDirection(page, PARTY);
    await page
      .getByRole('navigation', { name: 'Navegação da organização' })
      .getByRole('link', { name: 'Eventos' })
      .click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Eventos');
    await page.getByRole('link', { name: 'Novo evento' }).click();
    await page.getByLabel('Título').fill(title);
    await page.getByLabel('Começa', { exact: true }).fill(cvLocal(3 * 24 * 60 * 60 * 1000));
    await page
      .getByLabel('Termina', { exact: true })
      .fill(cvLocal(3 * 24 * 60 * 60 * 1000 + 2 * 60 * 60 * 1000));
    await page.getByLabel('Local', { exact: true }).fill('[DEMO] Sede do partido');
    await page.getByLabel('Quem se pode inscrever').selectOption('members');
    await page.getByLabel('Quem vê').selectOption('internal');
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
    ).toBe(true);
    await expectNoA11yViolations(page);
    await page.getByRole('button', { name: 'Criar rascunho' }).click();
    await expect(page).toHaveURL(/\/demo-partido-e2e\/eventos\/[0-9a-f-]{36}\?feito=created$/);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(title);
    await page.getByRole('button', { name: 'Publicar' }).click();
    await expect(page).toHaveURL(/\?feito=published$/);
    await expect(page.getByText('Só filiados').first()).toBeVisible();
    await expect(page.getByText('Interno', { exact: true }).first()).toBeVisible();
    await expect(page.getByRole('link', { name: 'Ver na agenda do site' })).toHaveAttribute(
      'href',
      /\/agora\/eventos\//,
    );
    await page.goto(`${PARTY}/eventos?estado=published`);
    await expect(page.getByRole('link', { name: title })).toBeVisible();
  });

  test('tesouraria: num partido, os avisos da lei pedem confirmação e ficam para quem confirma', async ({
    page,
  }, info) => {
    const description = `[DEMO] Doação em numerário ${info.project.name} ${Date.now().toString(36)}`;
    await signInAsDirection(page, PARTY);
    await page
      .getByRole('navigation', { name: 'Navegação da organização' })
      .getByRole('link', { name: 'Tesouraria' })
      .click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Tesouraria');
    await page.getByRole('link', { name: 'Nova entrada' }).click();
    // Nos partidos, o formulário lembra as regras da lei.
    await expect(page.getByText(/as doações de estrangeiros são proibidas/)).toBeVisible();
    await page.getByLabel('Tipo').selectOption({ label: 'Doação' });
    await page.getByLabel('Data do movimento').fill('2026-05-02');
    await page.getByLabel('Valor (CVE)').fill('20 000');
    await page.getByLabel('Meio de pagamento').selectOption({ label: 'Numerário' });
    await page.getByLabel('Descrição').fill(description);
    await page
      .getByLabel('Quem', { exact: true })
      .selectOption({ label: 'Pessoa singular (sem nome)' });
    await page.getByRole('button', { name: 'Lançar a entrada' }).click();

    // A API avisa (art. 24.º, n.º 5) e nada se grava até quem lança aceitar.
    const law = page.getByRole('region', { name: 'Avisos da lei dos partidos' });
    await expect(law).toContainText('art. 24.º, n.º 5');
    await expect(page.getByLabel('Descrição')).toHaveValue(description);
    await expectNoA11yViolations(page);
    await law.getByLabel('Li os avisos e quero gravar a entrada na mesma.').check();
    await page.getByRole('button', { name: 'Lançar a entrada' }).click();
    await expect(page).toHaveURL(/\/demo-partido-e2e\/tesouraria\/[0-9a-f-]{36}\?feito=created$/);
    await expect(
      page.getByText('Entrada lançada. Falta a confirmação de outra pessoa.'),
    ).toBeVisible();
    // Quem confirmar vê os avisos aceites; quem lançou não confirma.
    await expect(page.getByRole('region', { name: 'Avisos da lei aceites' })).toContainText(
      'art. 24.º, n.º 5',
    );
    await expect(
      page.getByText('Foi a sua conta que preparou esta entrada', { exact: false }),
    ).toBeVisible();
    await expect(page.getByRole('button', { name: 'Confirmar e publicar' })).toHaveCount(0);
    await expectNoA11yViolations(page);

    await page.goto(`${PARTY}/tesouraria?estado=pending`);
    const item = page.getByRole('listitem').filter({ hasText: description });
    await expect(item.getByText('1 aviso da lei')).toBeVisible();
  });

  test('conteúdo: a direção escreve uma notícia, envia-a para revisão e publica-a', async ({
    page,
  }, info) => {
    const title = `[DEMO] Notícia do partido ${info.project.name} ${Date.now().toString(36)}`;
    await signInAsDirection(page, PARTY);
    const nav = page.getByRole('navigation', { name: 'Navegação da organização' });
    await expect(nav.getByRole('link', { name: 'Propostas' })).toBeVisible();
    await expect(nav.getByRole('link', { name: 'Documentos' })).toBeVisible();
    await nav.getByRole('link', { name: 'Notícias e artigos' }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Notícias e artigos');
    await page.getByRole('link', { name: 'Nova notícia ou artigo' }).click();
    await page.getByLabel('Categoria').selectOption('economia');
    await page.getByLabel('Título', { exact: true }).fill(title);
    await page.getByLabel('Excerto').fill('[DEMO] Excerto.');
    await page.getByLabel('Texto', { exact: true }).fill('[DEMO] Corpo da notícia.');
    // Interna, só para os filiados (3B.8d).
    await page.getByLabel('Quem vê').selectOption('members');
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
    ).toBe(true);
    await expectNoA11yViolations(page);
    await page.getByRole('button', { name: 'Criar rascunho' }).click();
    await expect(page).toHaveURL(/\/demo-partido-e2e\/noticias\/[0-9a-f-]{36}\?criado=1$/);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(title);

    await page.getByRole('button', { name: 'Enviar para revisão' }).click();
    await expect(page.getByText('Estado alterado.')).toBeVisible();
    await page.getByRole('button', { name: 'Publicar' }).click();
    await expect(page.locator('[data-status="published"]')).toBeVisible();
    // Na página pública do partido (3B.8c).
    await expect(page.getByRole('link', { name: 'Ver no site' })).toHaveAttribute(
      'href',
      /\/organizacoes\/demo-partido-e2e\/media\/noticias\//,
    );
    await page.goto(`${PARTY}/noticias?estado=published`);
    await expect(page.getByRole('link', { name: title })).toBeVisible();
    await expect(page.getByRole('listitem').filter({ hasText: title })).toContainText(
      'Só os filiados',
    );
  });

  test('conteúdo: o filiado escreve uma proposta e envia-a para revisão, sem publicar', async ({
    page,
  }, info) => {
    const title = `[DEMO] Proposta de um filiado ${info.project.name} ${Date.now().toString(36)}`;
    await page.goto('/');
    await signIn(page, 'membro@e2e.test');
    // Só é filiado do partido: entra diretamente nele, sem o segundo fator.
    await expect(page).toHaveURL(/\/demo-partido-e2e$/);
    const nav = page.getByRole('navigation', { name: 'Navegação da organização' });
    await expect(nav.getByRole('link', { name: 'Notícias e artigos' })).toHaveCount(0);
    await expect(nav.getByRole('link', { name: 'Membros' })).toHaveCount(0);
    await page.getByRole('link', { name: 'Escrever propostas e enviá-las para revisão' }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Propostas');
    await expect(page.getByText(/Aqui escreve as suas propostas/)).toBeVisible();
    await page.getByRole('link', { name: 'Nova proposta' }).click();
    await page.getByLabel('Título', { exact: true }).fill(title);
    await page.getByLabel('Setor').selectOption('ambiente');
    await page.getByRole('button', { name: 'Criar rascunho' }).click();
    await expect(page).toHaveURL(/\/demo-partido-e2e\/propostas\/[0-9a-f-]{36}\?criado=1$/);

    await page.getByRole('button', { name: 'Enviar para revisão' }).click();
    await expect(page.getByText('Estado alterado.')).toBeVisible();
    await expect(page.locator('[data-status="in_review"]')).toBeVisible();
    // Publicar é da direção e dos editores.
    await expect(page.getByRole('button', { name: 'Publicar' })).toHaveCount(0);
    await expectNoA11yViolations(page);
    await page.goto(`${PARTY}/noticias`);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Página não encontrada');
  });

  test('conteúdo numa organização suspensa: só leitura', async ({ page }) => {
    await signInAsDirection(page, `${ASSOCIATION}/noticias`);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Notícias e artigos');
    await expect(page.getByRole('link', { name: 'Nova notícia ou artigo' })).toHaveCount(0);
    await page.goto(`${ASSOCIATION}/noticias/nova`);
    await expect(page.getByText('Esta organização não está ativa: o painel só lê.')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Criar rascunho' })).toHaveCount(0);
  });
});
