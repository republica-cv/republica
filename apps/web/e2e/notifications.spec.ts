import AxeBuilder from '@axe-core/playwright';
import { expect, test, type APIRequestContext, type Page } from '@playwright/test';
import { API, apiAccount, signIn } from './accounts';

/**
 * Notificações (entrega 2.5) contra a API simulada (e2e/mock-notifications.mjs): uma
 * resposta de outra pessoa notifica quem comentou. Cada teste usa as suas contas.
 */
async function expectNoA11yViolations(page: Page) {
  // Depois de uma navegação do lado do cliente, o Next põe o título a seguir ao conteúdo.
  await expect(page).toHaveTitle(/\S/);
  const { violations } = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze();
  expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(' | ')}`)).toEqual([]);
}

const PROPOSAL_ID = '00000000-0000-4000-9000-000000000008';

async function replyTo(
  request: APIRequestContext,
  headers: Record<string, string>,
  parentId: string,
  body: string,
) {
  await request.post(`${API}/api/v1/me/comments`, {
    headers,
    data: { proposalId: PROPOSAL_ID, parentId, body },
  });
}

test.describe('notificações', () => {
  test('resposta notifica; sino com contagem; abrir marca como lida; desligar a categoria', async ({
    page,
    request,
  }) => {
    test.slow();
    const author = await apiAccount(request, '[DEMO] Autora');
    const reader = await apiAccount(request, '[DEMO] Leitor');
    const comment = await (
      await request.post(`${API}/api/v1/me/comments`, {
        headers: author.headers,
        data: { proposalId: PROPOSAL_ID, body: '[DEMO] Comentário para notificar' },
      })
    ).json();
    await replyTo(request, reader.headers, comment.id, '[DEMO] Primeira resposta');

    await page.goto('/entrar?next=%2Fnotificacoes');
    await signIn(page, author.email);
    // O primeiro login depois de arrancar o servidor pode demorar mais.
    await expect(page).toHaveURL(/\/notificacoes$/, { timeout: 15_000 });
    await expect(page.getByRole('link', { name: 'Notificações: 1 por ler' })).toBeVisible();
    const list = page.getByRole('list', { name: 'Notificações' });
    await expect(list).toContainText(
      '[DEMO] Leitor respondeu ao seu comentário em «[DEMO] Proposta E2E 8».',
    );
    await expectNoA11yViolations(page);

    await list.getByRole('button', { name: 'Abrir' }).click();
    await expect(page).toHaveURL(/\/propostas\/e2e-proposta-8$/);
    await expect(page.getByRole('link', { name: 'Notificações', exact: true })).toBeVisible();

    // Preferências: sem respostas dentro da app; a segurança não se desliga.
    await page.goto('/perfil/notificacoes');
    const replies = page.getByRole('group', { name: 'Respostas aos meus comentários' });
    await replies.getByLabel('Na app').uncheck();
    const security = page.getByRole('group', { name: 'Segurança da conta' });
    await expect(security.getByLabel('Na app')).toBeDisabled();
    await expect(security.getByLabel('Na app')).toBeChecked();
    await expectNoA11yViolations(page);
    await page.getByRole('button', { name: 'Guardar' }).click();
    await expect(page.getByRole('main').getByRole('status')).toHaveText('Preferências guardadas.');
    await expect(replies.getByLabel('Na app')).not.toBeChecked();

    await replyTo(request, reader.headers, comment.id, '[DEMO] Segunda resposta');
    await page.goto('/notificacoes');
    await expect(page.getByRole('link', { name: 'Notificações', exact: true })).toBeVisible();
    await expect(
      page.getByRole('list', { name: 'Notificações' }).getByRole('listitem'),
    ).toHaveCount(1);
  });
});
