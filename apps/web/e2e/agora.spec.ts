import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { createAccount, signIn } from './accounts';

/**
 * Ágora (entrega 2.8b) contra a API simulada (e2e/mock-agora.mjs). Cada teste usa contas
 * novas e títulos com o projeto e a hora (os testes em paralelo não se cruzam).
 */
async function expectNoA11yViolations(page: Page) {
  // Depois de uma navegação do lado do cliente, o Next põe o título a seguir ao conteúdo.
  await expect(page).toHaveTitle(/\S/);
  const { violations } = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze();
  expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(' | ')}`)).toEqual([]);
}

/** Entra e volta ao caminho pedido (a primeira visita pode demorar em desenvolvimento). */
async function signInTo(page: Page, email: string, path: string) {
  await page.goto(`/entrar?next=${encodeURIComponent(path)}`);
  await signIn(page, email);
  await expect(page).toHaveURL(new RegExp(`${path.replace(/[?]/g, '\\?')}$`), {
    timeout: 20_000,
  });
}

/** Caminho da página atual, sem o resultado da ação (`?novo=1`). */
const pathOf = (page: Page) => new URL(page.url()).pathname;

test.describe('ágora', () => {
  test('sem sessão: debates e grupos visíveis, convite para entrar', async ({ page }) => {
    await page.goto('/agora');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Ágora');
    const debates = page.getByRole('region', { name: 'Debates com atividade' });
    await expect(debates.getByRole('listitem').first()).toBeVisible();
    await expect(
      page.getByRole('region', { name: 'Grupos' }).getByRole('link', {
        name: '[DEMO] Grupo E2E de leitura',
      }),
    ).toBeVisible();
    await expectNoA11yViolations(page);

    await page.goto('/agora/debates/e2e-debate-reunioes');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(
      '[DEMO] Debate E2E sobre reuniões de bairro',
    );
    await expect(page.getByRole('link', { name: /^Apoiar/ })).toHaveAttribute(
      'href',
      /\/entrar\?next=/,
    );
    const comments = page.getByRole('region', { name: 'Comentários' });
    await expect(comments.getByText(/Entre na sua conta/)).toBeVisible();
    await expect(comments.getByRole('textbox')).toHaveCount(0);
    await expectNoA11yViolations(page);
  });

  test('publicar, comentar, apoiar e seguir um debate (aviso a quem segue)', async ({
    page,
    browser,
    request,
  }, info) => {
    // Fluxo longo com duas sessões (autora e leitor): mais tempo que o normal.
    test.slow();
    const run = `${info.project.name} ${Date.now()}`;
    const title = `[DEMO] Debate ${run}`;
    const commentText = `[DEMO] Comentário no debate ${run}`;
    const author = await createAccount(request, '[DEMO] Autora do debate');
    const reader = await createAccount(request, '[DEMO] Leitor do debate');

    // Autora: erros do formulário; depois publica e passa a seguir.
    await signInTo(page, author, '/agora/debates/novo');
    await page.getByRole('button', { name: 'Publicar o debate' }).click();
    await expect(page.getByLabel('Título')).toHaveAccessibleDescription(
      /O título precisa de pelo menos 3 caracteres\./,
    );
    await expect(page.getByLabel('Texto', { exact: true })).toHaveAccessibleDescription(
      /Escreva o texto do debate\./,
    );
    await expectNoA11yViolations(page);
    await page.getByLabel('Título').fill(title);
    await page.getByLabel('Texto', { exact: true }).fill('[DEMO] Texto do debate de teste.');
    await page.getByRole('button', { name: 'Publicar o debate' }).click();
    await expect(page).toHaveURL(/\/agora\/debates\/demo-debate-[a-z0-9-]+\?novo=1$/, {
      timeout: 20_000,
    });
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(title);
    await expect(page.getByRole('main').getByRole('status')).toContainText('Debate publicado.');
    await expect(page.getByRole('button', { name: 'A seguir' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await expect(page.getByText('Denunciar o debate')).toHaveCount(0);
    await expectNoA11yViolations(page);
    const path = pathOf(page);

    // Leitor (outra sessão): apoia, segue, comenta e denuncia.
    const context = await browser.newContext();
    const other = await context.newPage();
    await signInTo(other, reader, path);
    await other.getByRole('button', { name: 'Apoiar', exact: true }).click();
    await expect(other.getByRole('button', { name: 'Apoiado' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await other.getByRole('button', { name: 'Seguir', exact: true }).click();
    await expect(other.getByRole('button', { name: 'A seguir' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await expect(other.getByText('1 apoio · 2 pessoas seguem')).toBeVisible();
    const comments = other.getByRole('region', { name: 'Comentários' });
    await comments.getByLabel('Escrever um comentário').fill(commentText);
    await comments.getByRole('button', { name: 'Publicar' }).click();
    await expect(comments.getByRole('article').filter({ hasText: commentText })).toBeVisible();
    await other.getByText('Denunciar o debate').click();
    await other.getByLabel('Fora do tema').check();
    await other.getByRole('button', { name: 'Enviar denúncia' }).click();
    await expect(other.getByRole('main').getByRole('status')).toContainText(
      'A denúncia foi recebida',
    );
    await expectNoA11yViolations(other);
    await context.close();

    // A autora segue o debate: recebe o aviso do comentário e abre o debate.
    await page.goto('/notificacoes');
    const list = page.getByRole('list', { name: 'Notificações' });
    await expect(list).toContainText(
      `[DEMO] Leitor do debate comentou no debate «${title}», que segue.`,
    );
    await list.getByRole('button', { name: 'Abrir' }).first().click();
    await expect(page).toHaveURL(new RegExp(`${path}$`));
    await expect(page.getByText('1 apoio · 2 pessoas seguem')).toBeVisible();

    // Apagar: pede confirmação; o debate sai da lista e fica o aviso.
    await page.getByText('Apagar o debate').click();
    await page.getByRole('button', { name: 'Sim, apagar' }).click();
    await expect(page).toHaveURL(/\/agora\/debates\?apagado=1$/);
    await expect(page.getByRole('main').getByRole('status')).toHaveText('O debate foi apagado.');
    await expect(page.getByRole('link', { name: title })).toHaveCount(0);
    await page.goto(path);
    await expect(page.getByText('Este debate foi apagado por quem o abriu.')).toBeVisible();
  });

  test('grupos: só membros criam; qualquer conta entra e abre um debate no grupo', async ({
    page,
    browser,
    request,
  }, info) => {
    test.slow();
    const run = `${info.project.name} ${Date.now()}`;
    const name = `[DEMO] Grupo ${run}`;
    const title = `[DEMO] Debate no grupo ${run}`;

    // Conta sem adesão: explica como ser membro em vez de criar.
    const user = await createAccount(request, '[DEMO] Participante');
    await signInTo(page, user, '/agora/grupos');
    await expect(page.getByRole('link', { name: 'Criar um grupo' })).toHaveCount(0);
    await expect(page.getByRole('main').getByText(/Só os membros criam grupos/)).toBeVisible();
    await expectNoA11yViolations(page);

    // Membro (outra sessão): cria o grupo e fica como dono.
    const context = await browser.newContext();
    const member = await context.newPage();
    await signInTo(member, 'membro@e2e.test', '/agora/grupos/novo');
    await member.getByLabel('Nome do grupo').fill(name);
    await member.getByLabel('Descrição').fill('[DEMO] Grupo criado nos testes.');
    await member.getByRole('button', { name: 'Criar o grupo' }).click();
    await expect(member).toHaveURL(/\/agora\/grupos\/demo-grupo-[a-z0-9-]+\?novo=1$/, {
      timeout: 20_000,
    });
    await expect(member.getByRole('main').getByRole('status')).toContainText('Grupo criado.');
    await expect(member.getByText('Criou este grupo e faz parte dele.')).toBeVisible();
    await expectNoA11yViolations(member);
    const groupPath = pathOf(member);
    await context.close();

    // A conta sem adesão entra no grupo e abre um debate nele.
    await page.goto(groupPath);
    await page.getByRole('button', { name: 'Entrar no grupo' }).click();
    await expect(page.getByText('Faz parte deste grupo.')).toBeVisible({ timeout: 15_000 });
    await expect(page.getByRole('button', { name: 'Sair do grupo' })).toBeVisible();
    await page.getByRole('link', { name: 'Abrir um debate neste grupo' }).click();
    await expect(page.getByText(`O debate vai ser publicado no grupo ${name}.`)).toBeVisible();
    await page.getByLabel('Título').fill(title);
    await page.getByLabel('Texto', { exact: true }).fill('[DEMO] Debate aberto dentro do grupo.');
    await page.getByRole('button', { name: 'Publicar o debate' }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(title, { timeout: 20_000 });
    await page.getByRole('link', { name: `Grupo: ${name}` }).click();
    await expect(
      page.getByRole('region', { name: 'Debates do grupo' }).getByRole('link', { name: title }),
    ).toBeVisible();
    await expectNoA11yViolations(page);

    // Sair do grupo: deixa de poder abrir debates nele.
    await page.getByRole('button', { name: 'Sair do grupo' }).click();
    // A ação volta à mesma página (sem JavaScript também funciona): pode demorar a responder.
    await expect(page.getByRole('button', { name: 'Entrar no grupo' })).toBeVisible({
      timeout: 15_000,
    });
    await expect(page.getByRole('link', { name: 'Abrir um debate neste grupo' })).toHaveCount(0);
  });
});
