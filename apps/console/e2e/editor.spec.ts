import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page, type TestInfo } from '@playwright/test';

/**
 * Editor de conteúdo no painel das organizações (3B.8c), contra o CMS simulado em memória
 * (apps/web/e2e/mock-cms.mjs, uma cópia por sessão). A direção do [DEMO] Partido E2E escreve,
 * revê e publica; o editor é o mesmo do painel da plataforma de antes (@republica/management).
 */
const PARTY = '/demo-partido-e2e';

async function signInAsDirection(page: Page, path: string) {
  await page.goto(path);
  await page.getByLabel('Email').fill('direcao@e2e.test');
  await page.getByLabel('Password', { exact: true }).fill('e2e-password-123');
  await page.getByRole('button', { name: 'Entrar' }).click();
  await page.getByLabel('Código de 6 dígitos').fill('123456');
  await page.getByRole('button', { name: 'Verificar' }).click();
}

/** Título único por execução (projetos, tentativas e reexecuções partilham a API simulada). */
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

test.describe('propostas', () => {
  test('criar: validação junto aos campos, sem perder o que se escreveu', async ({
    page,
  }, info) => {
    await signInAsDirection(page, `${PARTY}/propostas`);
    await page.getByRole('link', { name: 'Nova proposta' }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Nova proposta');

    await page.getByRole('button', { name: 'Criar rascunho' }).click();
    await expect(formAlert(page)).toHaveText('Corrija os campos assinalados.');
    await expect(page.getByLabel('Título', { exact: true })).toHaveAccessibleDescription(
      'Preencha este campo.',
    );

    const title = unique(info, 'Proposta');
    await page.getByLabel('Título', { exact: true }).fill(title);
    await page.getByLabel('Setor').selectOption('energia');
    await page.getByLabel('Custo estimado (CVE)').fill('abc');
    await page.getByRole('button', { name: 'Criar rascunho' }).click();
    await expect(page.getByLabel('Custo estimado (CVE)')).toHaveAccessibleDescription(
      /Número inválido\./,
    );
    await expect(page.getByLabel('Título', { exact: true })).toHaveValue(title);

    await page.getByLabel('Custo estimado (CVE)').fill('2 500 000,50');
    await page.getByRole('button', { name: 'Criar rascunho' }).click();
    await expect(page).toHaveURL(/\/propostas\/[0-9a-f-]+\?criado=1$/);
    await expect(statusMessage(page)).toHaveText('Rascunho criado. Pode continuar a editar.');
    await expect(page.getByLabel('Custo estimado (CVE)')).toHaveValue('2500000.50');
    await expectNoA11yViolations(page);
  });

  test('rever → publicar exige os campos editoriais → guardar → publicar', async ({
    page,
  }, info) => {
    await signInAsDirection(page, `${PARTY}/propostas/nova`);
    await page.getByLabel('Título', { exact: true }).fill(unique(info, 'Publicar'));
    await page.getByLabel('Setor').selectOption('ambiente');
    await page.getByRole('button', { name: 'Criar rascunho' }).click();
    await expect(page).toHaveURL(/criado=1/);

    await page.getByRole('button', { name: 'Enviar para revisão' }).click();
    await expect(statusMessage(page)).toHaveText('Estado alterado.');
    await page.getByRole('button', { name: 'Publicar' }).click();
    await expect(formAlert(page)).toContainText('faltam campos');
    await expect(page.getByLabel('Problema', { exact: true })).toHaveAccessibleDescription(
      'Obrigatório para publicar.',
    );

    for (const label of ['Problema', 'Diagnóstico', 'Objetivo', 'Solução', 'Beneficiários']) {
      await page.getByLabel(label, { exact: true }).fill(`[DEMO] ${label} de teste.`);
    }
    await page.getByLabel('Resumo', { exact: true }).fill('[DEMO] Resumo de teste.');
    await page.getByLabel('Nota da alteração (opcional)').fill('Texto completo');
    await page.getByRole('button', { name: 'Guardar alterações' }).click();
    await expect(statusMessage(page)).toHaveText('Alterações guardadas.');
    await expect(page.getByText('Versão 2', { exact: true })).toBeVisible();

    await page.getByRole('button', { name: 'Publicar' }).click();
    await expect(statusMessage(page)).toHaveText('Estado alterado.');
    await expect(page.locator('[data-status="public"]')).toBeVisible();
    await expect(page.getByRole('link', { name: 'Ver no site' })).toHaveAttribute(
      'href',
      /\/propostas\/demo-publicar/,
    );
    // Publicada: o endereço deixa de poder mudar.
    await expect(page.getByText('Publicado: o endereço já não pode mudar.')).toBeVisible();
  });

  test('guardar sem alterações e conflito entre duas janelas', async ({ page, context }, info) => {
    await signInAsDirection(page, `${PARTY}/propostas/nova`);
    await page.getByLabel('Título', { exact: true }).fill(unique(info, 'Conflito'));
    await page.getByLabel('Setor').selectOption('saude');
    await page.getByRole('button', { name: 'Criar rascunho' }).click();
    await expect(page).toHaveURL(/criado=1/);
    const editUrl = page.url().split('?')[0] ?? '';

    await page.getByRole('button', { name: 'Guardar alterações' }).click();
    await expect(formAlert(page)).toHaveText('Não há alterações para guardar.');

    const other = await context.newPage();
    await other.goto(editUrl);
    await page.goto(editUrl);
    await other.getByLabel('Resumo', { exact: true }).fill('[DEMO] Mudado noutra janela.');
    await other.getByRole('button', { name: 'Guardar alterações' }).click();
    await expect(other.locator('main [role=status]').first()).toHaveText('Alterações guardadas.');

    await page.getByLabel('Resumo', { exact: true }).fill('[DEMO] Mudado nesta janela.');
    await page.getByRole('button', { name: 'Guardar alterações' }).click();
    await expect(formAlert(page)).toContainText('Alguém alterou este conteúdo entretanto.');
  });

  test('indicadores e fontes cabem na caixa (sem sair para fora)', async ({ page }) => {
    await signInAsDirection(page, `${PARTY}/propostas/nova`);
    const section = page.getByRole('region', { name: 'Fontes' });
    const box = await section.boundingBox();
    const field = await page.getByLabel('Data da fonte 1').boundingBox();
    expect(box && field && field.x + field.width <= box.x + box.width).toBe(true);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    expect(overflow).toBeLessThanOrEqual(0);
  });

  test('lista com filtro por estado (GET, no URL)', async ({ page }, info) => {
    const draft = unique(info, 'Filtro rascunho');
    const review = unique(info, 'Filtro revisão');
    await signInAsDirection(page, `${PARTY}/propostas/nova`);
    for (const title of [draft, review]) {
      await page.goto(`${PARTY}/propostas/nova`);
      await page.getByLabel('Título', { exact: true }).fill(title);
      await page.getByLabel('Setor').selectOption('energia');
      await page.getByRole('button', { name: 'Criar rascunho' }).click();
      await expect(page).toHaveURL(/criado=1/);
    }
    await page.getByRole('button', { name: 'Enviar para revisão' }).click();
    await expect(statusMessage(page)).toHaveText('Estado alterado.');

    await page.goto(`${PARTY}/propostas`);
    const list = page.getByRole('list', { name: 'Propostas' });
    await expect(list.getByRole('link', { name: draft })).toBeVisible();
    await expect(list.getByRole('link', { name: review })).toBeVisible();
    await page.getByLabel('Estado').selectOption('draft');
    await page.getByRole('button', { name: 'Filtrar' }).click();
    await expect(page).toHaveURL(/estado=draft/);
    await expect(list.getByRole('link', { name: draft })).toBeVisible();
    await expect(list.getByRole('link', { name: review })).toHaveCount(0);
    await expect(list.locator('[data-status]').filter({ hasNotText: 'Rascunho' })).toHaveCount(0);
    await expectNoA11yViolations(page);

    await page.getByRole('link', { name: 'Limpar' }).click();
    await expect(page).toHaveURL(/\/demo-partido-e2e\/propostas$/);
  });
});

test.describe('notícias e documentos', () => {
  test('notícia: criar, rever e publicar', async ({ page }, info) => {
    await signInAsDirection(page, `${PARTY}/noticias`);
    await page.getByRole('link', { name: 'Nova notícia ou artigo' }).click();
    await page.getByLabel('Categoria').selectOption('economia');
    await page.getByLabel('Título', { exact: true }).fill(unique(info, 'Notícia'));
    await page.getByLabel('Excerto').fill('[DEMO] Excerto.');
    await page.getByLabel('Texto', { exact: true }).fill('[DEMO] Corpo **em Markdown**.');
    await page.getByRole('button', { name: 'Criar rascunho' }).click();
    await expect(page).toHaveURL(/\/noticias\/[0-9a-f-]+\?criado=1$/);

    await page.getByRole('button', { name: 'Enviar para revisão' }).click();
    await expect(statusMessage(page)).toHaveText('Estado alterado.');
    await page.getByRole('button', { name: 'Publicar' }).click();
    await expect(page.locator('[data-status="published"]')).toBeVisible();
    await expect(page.getByRole('link', { name: 'Ver no site' })).toHaveAttribute(
      'href',
      /\/media\/noticias\//,
    );
    await expectNoA11yViolations(page);
  });

  test('documento: criar com etiquetas e acrescentar uma versão', async ({ page }, info) => {
    await signInAsDirection(page, `${PARTY}/documentos/nova`);
    await page.getByLabel('Título', { exact: true }).fill(unique(info, 'Documento'));
    await page.getByLabel('Categoria').selectOption('report');
    await page.getByLabel('Etiquetas').fill('Demo, Teste');
    await page.getByRole('button', { name: 'Criar rascunho' }).click();
    await expect(page).toHaveURL(/\/documentos\/[0-9a-f-]+\?criado=1$/);
    await expect(page.getByLabel('Etiquetas')).toHaveValue('demo, teste');

    await page.getByRole('button', { name: 'Criar a versão 2' }).click();
    await expect(page.getByLabel('O que mudou nesta versão')).toHaveAccessibleDescription(
      'Preencha este campo.',
    );
    await page.getByLabel('O que mudou nesta versão').fill('Revisão de números');
    await page.getByRole('button', { name: 'Criar a versão 2' }).click();
    await expect(statusMessage(page)).toHaveText('Versão criada.');
    await expect(page.getByRole('button', { name: 'Criar a versão 3' })).toBeVisible();
    await expectNoA11yViolations(page);
  });

  test('documento: carregar o PDF (recusa o que não é PDF) e descarregar', async ({
    page,
  }, info) => {
    await signInAsDirection(page, `${PARTY}/documentos/nova`);
    await page.getByLabel('Título', { exact: true }).fill(unique(info, 'Com PDF'));
    await page.getByLabel('Categoria').selectOption('report');
    await page.getByLabel('Descrição').fill('[DEMO] Documento com PDF.');
    await page.getByRole('button', { name: 'Criar rascunho' }).click();
    await expect(page).toHaveURL(/criado=1/);

    const files = page.getByRole('region', { name: 'Ficheiros (PDF)' });
    await expect(files.getByText('Sem ficheiro')).toBeVisible();

    // Sem ficheiro escolhido.
    await files.getByRole('button', { name: 'Carregar o PDF da versão 1' }).click();
    await expect(files.getByLabel(/Ficheiro PDF/)).toHaveAccessibleDescription(
      'Escolha um ficheiro PDF.',
    );

    // Nome .pdf mas conteúdo HTML: recusado pelo conteúdo.
    await files.getByLabel(/Ficheiro PDF/).setInputFiles({
      name: 'falso.pdf',
      mimeType: 'application/pdf',
      buffer: Buffer.from('<html>não sou um PDF</html>'),
    });
    await files.getByRole('button', { name: 'Carregar o PDF da versão 1' }).click();
    await expect(files.getByLabel(/Ficheiro PDF/)).toHaveAccessibleDescription(
      'O ficheiro não é um PDF válido.',
    );

    await files.getByLabel(/Ficheiro PDF/).setInputFiles({
      name: 'relatorio.pdf',
      mimeType: 'application/pdf',
      buffer: Buffer.from('%PDF-1.7\n[DEMO]\n%%EOF\n'),
    });
    // O PDF vai diretamente do navegador para o storage (não passa pelo servidor do painel).
    const directPut = page.waitForRequest(
      (r) => r.method() === 'PUT' && r.url().includes('/__storage/'),
    );
    await files.getByRole('button', { name: 'Carregar o PDF da versão 1' }).click();
    await directPut;
    await expect(statusMessage(page)).toHaveText('Ficheiro carregado.');
    // Ficheiro pequeno: mostra kB (nunca "0 MB").
    await expect(files.getByText('PDF · 1 kB')).toBeVisible();
    await expect(files.getByRole('button', { name: 'Substituir o PDF da versão 1' })).toBeVisible();

    // Descarregar: o painel pede a ligação temporária e redireciona.
    const href = await files
      .getByRole('link', { name: 'Descarregar o PDF da versão 1' })
      .getAttribute('href');
    const res = await page.request.get(href ?? '', { maxRedirects: 0 });
    expect(res.status()).toBe(303);
    expect(res.headers().location).toMatch(/^https:\/\/ficheiros\.test\/.+-v1\.pdf$/);
    await expectNoA11yViolations(page);

    // Depois de publicado, o ficheiro da versão fica fechado (só com uma versão nova).
    await page.getByRole('button', { name: 'Enviar para revisão' }).click();
    await expect(page.locator('[data-status="in_review"]')).toBeVisible();
    await page.getByRole('button', { name: 'Publicar' }).click();
    await expect(page.locator('[data-status="published"]')).toBeVisible();
    await expect(
      files.getByText('Documento publicado: para mudar o ficheiro, crie uma nova versão.'),
    ).toBeVisible();
    await expect(files.getByRole('button', { name: /PDF da versão 1/ })).toHaveCount(0);
  });

  test('novo documento: escolher o PDF logo na criação', async ({ page }, info) => {
    await signInAsDirection(page, `${PARTY}/documentos/nova`);
    const title = unique(info, 'PDF na criação');
    await page.getByLabel('Título', { exact: true }).fill(title);
    await page.getByLabel('Categoria').selectOption('program');
    const input = page.getByLabel(/Ficheiro PDF/);
    await expect(input).toHaveAccessibleDescription(/Opcional/);

    // Falso PDF: recusado antes de criar (não fica um rascunho a meio).
    await input.setInputFiles({
      name: 'falso.pdf',
      mimeType: 'application/pdf',
      buffer: Buffer.from('<html>não</html>'),
    });
    await page.getByRole('button', { name: 'Criar rascunho' }).click();
    await expect(page.getByLabel(/Ficheiro PDF/)).toHaveAccessibleDescription(
      /O ficheiro não é um PDF válido\./,
    );
    await expect(page).toHaveURL(/\/documentos\/nova$/);
    await expect(page.getByLabel('Título', { exact: true })).toHaveValue(title);

    await page.getByLabel(/Ficheiro PDF/).setInputFiles({
      name: 'programa.pdf',
      mimeType: 'application/pdf',
      buffer: Buffer.from('%PDF-1.7\n[DEMO]\n%%EOF\n'),
    });
    const directPut = page.waitForRequest(
      (r) => r.method() === 'PUT' && r.url().includes('/__storage/'),
    );
    await page.getByRole('button', { name: 'Criar rascunho' }).click();
    await directPut;
    await expect(page).toHaveURL(/\/documentos\/[0-9a-f-]+\?criado=1$/);
    const files = page.getByRole('region', { name: 'Ficheiros (PDF)' });
    await expect(files.getByText('PDF · 1 kB')).toBeVisible();
    await expect(files.getByRole('link', { name: 'Descarregar o PDF da versão 1' })).toBeVisible();
  });

  test('envio direto interrompido: erro claro e nenhum ficheiro registado', async ({
    page,
  }, info) => {
    await signInAsDirection(page, `${PARTY}/documentos/nova`);
    await page.getByLabel('Título', { exact: true }).fill(unique(info, 'Envio falhado'));
    await page.getByLabel('Categoria').selectOption('report');
    await page.getByRole('button', { name: 'Criar rascunho' }).click();
    await expect(page).toHaveURL(/criado=1/);

    // A ligação ao storage cai a meio do envio.
    await page.route('**/__storage/**', (route) => route.abort('connectionreset'));
    const files = page.getByRole('region', { name: 'Ficheiros (PDF)' });
    await files.getByLabel(/Ficheiro PDF/).setInputFiles({
      name: 'relatorio.pdf',
      mimeType: 'application/pdf',
      buffer: Buffer.from('%PDF-1.7\n[DEMO]\n%%EOF\n'),
    });
    await files.getByRole('button', { name: 'Carregar o PDF da versão 1' }).click();
    await expect(files.getByLabel(/Ficheiro PDF/)).toHaveAccessibleDescription(
      'O envio do ficheiro não chegou ao fim. Verifique a ligação e tente de novo.',
    );
    await expect(files.getByText('Sem ficheiro')).toBeVisible();
    await expectNoA11yViolations(page);
  });

  test('a lista abre o editor do conteúdo criado', async ({ page }, info) => {
    await signInAsDirection(page, `${PARTY}/documentos/nova`);
    const title = unique(info, 'Na lista');
    await page.getByLabel('Título', { exact: true }).fill(title);
    await page.getByLabel('Categoria').selectOption('study');
    await page.getByRole('button', { name: 'Criar rascunho' }).click();
    await expect(page).toHaveURL(/criado=1/);
    await page.getByRole('link', { name: 'Voltar à lista' }).click();
    await page.getByRole('link', { name: title }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(title);
  });
});
