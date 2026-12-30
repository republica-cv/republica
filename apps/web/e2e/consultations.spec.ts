import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { createAccount, signIn } from './accounts';

/**
 * Consultas (entrega 2.7b) contra a API simulada (e2e/mock-consultations.mjs). Cada teste
 * com sessão usa uma conta nova (as respostas não se cruzam entre testes em paralelo).
 */
async function expectNoA11yViolations(page: Page) {
  // Depois de uma navegação do lado do cliente, o Next põe o título a seguir ao conteúdo.
  await expect(page).toHaveTitle(/\S/);
  const { violations } = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze();
  expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(' | ')}`)).toEqual([]);
}

const OPEN = '/agora/consultas/00000000-0000-4000-9000-000000000970';

async function signInTo(page: Page, request: Parameters<typeof createAccount>[0], path: string) {
  const email = await createAccount(request, '[DEMO] Participante');
  await page.goto(`/entrar?next=${encodeURIComponent(path)}`);
  await signIn(page, email);
  // A primeira visita a uma rota pode demorar (compilação em desenvolvimento).
  await expect(page).toHaveURL(new RegExp(`${path}$`), { timeout: 20_000 });
}

test.describe('consultas', () => {
  test('proposta "Em consulta" → consulta; sem sessão, ligação para entrar', async ({ page }) => {
    await page.goto('/propostas/e2e-proposta-2');
    const card = page.getByRole('region', { name: 'Consulta sobre esta proposta' });
    await expect(card).toContainText('Está aberta uma consulta sobre esta proposta');
    await card.getByRole('link', { name: /Responder/ }).click();
    await expect(page).toHaveURL(new RegExp(`${OPEN}$`));
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('[DEMO] Consulta E2E aberta');
    await expect(page.getByRole('link', { name: 'Entrar para responder' })).toBeVisible();
    await expect(page.getByText('Resultado indicativo, não vinculativo.')).toBeVisible();
    // É do Movimento Libertário: o espaço cívico (da plataforma) não a tem.
    await expect(page.getByRole('link', { name: 'Abrir no espaço cívico' })).toHaveCount(0);
    await expectNoA11yViolations(page);
  });

  test('com sessão: obrigatória em falta assinalada; responder; não responde duas vezes', async ({
    page,
    request,
  }) => {
    await signInTo(page, request, OPEN);
    const q1 = page.getByRole('group', { name: /Concorda com a proposta/ });
    await q1.getByRole('radio', { name: 'Concordo em parte' }).check();
    const q2 = page.getByRole('group', { name: /Que prioridade lhe daria/ });
    await q2.getByRole('radio', { name: '5 (Alta)' }).check();
    // A escolha múltipla obrigatória fica em falta: a API devolve o erro dessa pergunta.
    await page.getByRole('button', { name: 'Enviar respostas' }).click();
    await expect(page.getByRole('alert').filter({ hasText: 'Verifique' })).toHaveText(
      'Verifique as perguntas assinaladas.',
    );
    const q3 = page.getByRole('group', { name: /O que melhorar/ });
    await expect(q3).toHaveAccessibleDescription(/Responda a esta pergunta\./);
    await expectNoA11yViolations(page);

    await page
      .getByRole('group', { name: /Concorda com a proposta/ })
      .getByRole('radio', { name: 'Concordo', exact: true })
      .check();
    await page
      .getByRole('group', { name: /Que prioridade lhe daria/ })
      .getByRole('radio', { name: '3' })
      .check();
    await q3.getByRole('checkbox', { name: 'Prazo' }).check();
    await page.getByLabel(/Comentário/).fill('[DEMO] Mais indicadores, por favor.');
    await page.getByRole('button', { name: 'Enviar respostas' }).click();
    await expect(page.getByRole('status').filter({ hasText: 'Obrigado' })).toHaveText(
      'Obrigado. As suas respostas foram registadas.',
    );
    await expect(page.getByText(/Já respondeu a esta consulta\./)).toBeVisible();
    await expect(page.getByRole('button', { name: 'Enviar respostas' })).toHaveCount(0);
  });

  test('fechada: resultados por pergunta (escala com média; comentários só contados)', async ({
    page,
  }) => {
    await page.goto('/agora/consultas?fase=fechadas');
    await page
      .getByRole('link', { name: /^Ver resultados\s*: \[DEMO\] Consulta E2E fechada$/ })
      .click();
    await expect(page.getByRole('heading', { name: 'Resultados' })).toBeVisible();
    await expect(page.getByText('Média: 3 (de 1 a 5)')).toBeVisible();
    await expect(page.getByText('1 comentário (no relatório)')).toBeVisible();
    // O texto dos comentários não é público.
    await expect(page.getByText('Um comentário anónimo')).toHaveCount(0);
    await expectNoA11yViolations(page);
  });

  test('só para membros: quem não é membro vê o aviso, sem formulário', async ({
    page,
    request,
  }) => {
    await signInTo(page, request, '/agora/consultas/00000000-0000-4000-9000-000000000990');
    await expect(
      page.getByText('Esta consulta é só para os filiados de Movimento Libertário.'),
    ).toBeVisible();
    await expect(page.getByRole('link', { name: 'Seguir ou filiar-se' })).toHaveAttribute(
      'href',
      '/organizacoes/libertario/membro',
    );
    await expect(page.getByRole('button', { name: 'Enviar respostas' })).toHaveCount(0);
  });

  test('as de uma organização estão na página dela; o caminho diz de quem é', async ({ page }) => {
    await page.goto('/organizacoes/libertario/consultas');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Consultas');
    await page.getByRole('link', { name: '[DEMO] Consulta E2E aberta', exact: true }).click();
    await expect(page).toHaveURL(new RegExp(`${OPEN}$`));
    await expect(
      page.getByRole('link', { name: 'Consulta de Movimento Libertário' }),
    ).toBeVisible();
    const crumbs = page.getByRole('navigation', { name: 'Caminho' });
    await expect(crumbs.getByRole('link', { name: 'Consultas' })).toHaveAttribute(
      'href',
      '/organizacoes/libertario/consultas',
    );
    // A da plataforma não está na lista do movimento.
    await page.goto('/organizacoes/libertario/consultas');
    await expect(page.getByText('[DEMO] Consulta E2E da plataforma')).toHaveCount(0);
    await expectNoA11yViolations(page);
    // A da plataforma abre também no espaço cívico (2.12).
    await page.goto('/agora/consultas/00000000-0000-4000-9000-000000000960');
    await expect(page.getByRole('link', { name: 'Abrir no espaço cívico' })).toHaveAttribute(
      'href',
      'http://localhost:3102/consultas/00000000-0000-4000-9000-000000000960',
    );
  });
});
