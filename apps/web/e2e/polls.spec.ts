import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { createAccount, signIn } from './accounts';

/**
 * Sondagens (entrega 2.6b) contra a API simulada (e2e/mock-polls.mjs). Cada teste com
 * sessão usa uma conta nova (as respostas não se cruzam entre testes em paralelo).
 */
async function expectNoA11yViolations(page: Page) {
  // Depois de uma navegação do lado do cliente, o Next põe o título a seguir ao conteúdo.
  await expect(page).toHaveTitle(/\S/);
  const { violations } = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze();
  expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(' | ')}`)).toEqual([]);
}

const card = (page: Page, question: string) => page.getByRole('article', { name: question });

async function signInTo(page: Page, request: Parameters<typeof createAccount>[0], path: string) {
  const email = await createAccount(request, '[DEMO] Participante');
  await page.goto(`/entrar?next=${encodeURIComponent(path)}`);
  await signIn(page, email);
  // A primeira visita a uma rota pode demorar (compilação em desenvolvimento).
  await expect(page).toHaveURL(new RegExp(`${path}$`), { timeout: 20_000 });
}

test.describe('sondagens', () => {
  test('sem sessão: abertas e fechadas, sempre indicativas, ligação para entrar', async ({
    page,
  }) => {
    await page.goto('/agora/sondagens');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Sondagens');
    const open = card(page, '[DEMO] Sondagem E2E aberta');
    await expect(open).toContainText('Resultado indicativo, não vinculativo.');
    await expect(open.getByRole('link', { name: 'Entrar para responder' })).toBeVisible();
    // Abertas: nenhum resultado parcial.
    await expect(open.getByRole('heading', { name: 'Resultados', exact: true })).toHaveCount(0);
    await expectNoA11yViolations(page);

    await page.getByRole('link', { name: 'Fechadas' }).click();
    await expect(page).toHaveURL(/fase=fechadas/);
    await expect(page.getByRole('link', { name: 'Fechadas' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    const closed = card(page, '[DEMO] Sondagem E2E fechada');
    await expect(closed.getByRole('heading', { name: 'Resultados', exact: true })).toBeVisible();
    await expect(closed).toContainText('Presencial');
    await expect(closed).toContainText('3 respostas (75%)');
    await expect(closed).toContainText('Fechou a');
    await expectNoA11yViolations(page);
  });

  test('com sessão: responder uma vez; resultados conforme a sondagem; só membros', async ({
    page,
    request,
  }) => {
    await signInTo(page, request, '/agora/sondagens');

    const open = card(page, '[DEMO] Sondagem E2E aberta');
    await open.getByRole('radio', { name: 'Tarde' }).check();
    await open.getByRole('button', { name: 'Responder' }).click();
    await expect(open.getByRole('status')).toHaveText('Obrigado. A sua resposta foi registada.');
    await expect(open).toContainText('Já respondeu a esta sondagem.');
    await expect(open).toContainText('Os resultados aparecem quando a sondagem fechar');
    // Respondida: sem formulário e (por defeito) sem resultados até fechar.
    await expect(open.getByRole('button', { name: 'Responder' })).toHaveCount(0);
    await expect(open.getByRole('heading', { name: 'Resultados', exact: true })).toHaveCount(0);

    // Esta mostra os resultados a quem já respondeu (escolha múltipla).
    const visible = card(page, '[DEMO] Sondagem E2E com resultados');
    await expect(visible).toContainText('Escolha até 2 opções.');
    await visible.getByRole('checkbox', { name: 'Propostas' }).check();
    await visible.getByRole('checkbox', { name: 'Documentos' }).check();
    await visible.getByRole('button', { name: 'Responder' }).click();
    await expect(visible.getByRole('heading', { name: 'Resultados', exact: true })).toBeVisible();
    await expect(visible).toContainText('Cada pessoa podia escolher até 2 opções');
    await expectNoA11yViolations(page);

    // As só para membros são de uma organização (3B.7): não estão com as da plataforma, mas
    // abrem pela ligação.
    await expect(card(page, '[DEMO] Sondagem E2E só para membros')).toHaveCount(0);
    await page.goto('/agora/sondagens/00000000-0000-4000-9000-000000000097');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(
      '[DEMO] Sondagem E2E só para membros',
    );
    const members = page.getByRole('article');
    // É do Movimento Libertário: diz-se de quem é e onde seguir ou pedir a filiação.
    await expect(members).toContainText(
      'Esta sondagem é só para os filiados de Movimento Libertário.',
    );
    await expect(members.getByRole('link', { name: 'Seguir ou filiar-se' })).toHaveAttribute(
      'href',
      '/organizacoes/libertario/membro',
    );
    await expect(
      page.getByRole('link', { name: 'Sondagem de Movimento Libertário' }),
    ).toBeVisible();
    await expect(
      page.getByRole('navigation', { name: 'Caminho' }).getByRole('link', { name: 'Sondagens' }),
    ).toHaveAttribute('href', '/organizacoes/libertario/sondagens');
    await expect(members.getByRole('button', { name: 'Responder' })).toHaveCount(0);
  });

  test('fechou antes de a resposta chegar: aviso claro, sem contar', async ({ page, request }) => {
    await signInTo(page, request, '/agora/sondagens');
    const closing = card(page, '[DEMO] Sondagem E2E a fechar');
    await closing.getByRole('radio', { name: 'A', exact: true }).check();
    await closing.getByRole('button', { name: 'Responder' }).click();
    await expect(closing.getByRole('alert')).toHaveText(
      'A sondagem fechou antes de a sua resposta chegar. A resposta não foi contada.',
    );
  });

  test('página da sondagem: a pergunta é o título; sem escolher, aviso junto à sondagem', async ({
    page,
    request,
  }) => {
    const path = '/agora/sondagens/00000000-0000-4000-9000-000000000095';
    await signInTo(page, request, path);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('[DEMO] Sondagem E2E aberta');
    const poll = page.getByRole('article');
    await poll.getByRole('button', { name: 'Responder' }).click();
    await expect(poll.getByRole('alert')).toHaveText('Escolha pelo menos uma opção.');
    await expect(page).toHaveURL(/\/agora\/sondagens\/0{8}-0000-4000-9000-0{10}95\?/);
    await poll.getByRole('radio', { name: 'Noite' }).check();
    await poll.getByRole('button', { name: 'Responder' }).click();
    await expect(poll.getByRole('status')).toHaveText('Obrigado. A sua resposta foi registada.');
    await expectNoA11yViolations(page);

    await page.goto('/agora/sondagens/00000000-0000-4000-9000-000000000001');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Página não encontrada');
  });

  test('as de uma organização estão na página dela, com quem pode responder', async ({ page }) => {
    await page.goto('/organizacoes/libertario');
    await page
      .getByRole('region', { name: 'Nesta base' })
      .getByRole('link', { name: 'Sondagens' })
      .click();
    await expect(page).toHaveURL(/\/organizacoes\/libertario\/sondagens$/);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Sondagens');
    await expect(page.getByText(/As sondagens de Movimento Libertário/)).toBeVisible();
    const members = card(page, '[DEMO] Sondagem E2E só para membros');
    await expect(members.getByText('Só para filiados')).toBeVisible();
    // As da plataforma não estão aqui.
    await expect(card(page, '[DEMO] Sondagem E2E aberta')).toHaveCount(0);
    await expectNoA11yViolations(page);
  });
});
