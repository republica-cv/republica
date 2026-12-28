import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

/**
 * «Registar uma organização» (3B.4b) contra a API simulada (apps/web/e2e/mock-console.mjs):
 * o comprovativo vai diretamente para o storage simulado e só depois segue o pedido.
 */
const PDF = Buffer.from('%PDF-1.7\n[DEMO] comprovativo de teste\n%%EOF');

async function signInAsDirection(page: Page, path: string) {
  await page.goto(path);
  await page.getByLabel('Email').fill('direcao@e2e.test');
  await page.getByLabel('Password', { exact: true }).fill('e2e-password-123');
  await page.getByRole('button', { name: 'Entrar' }).click();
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

test.describe('registar uma organização', () => {
  test('o pedido segue com o comprovativo e fica por verificar, só de leitura', async ({
    page,
  }) => {
    await signInAsDirection(page, '/');
    await page.getByRole('link', { name: 'Registar uma organização' }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Registar uma organização');
    await expectNoA11yViolations(page);

    const send = page.getByRole('button', { name: 'Enviar o pedido' });
    const proof = page.getByLabel('Comprovativo do registo (PDF)');
    await send.click();
    await expect(page.getByText('Escolha o comprovativo (PDF).')).toBeVisible();

    // O tipo verifica-se pelo conteúdo, não pelo nome do ficheiro.
    await proof.setInputFiles({
      name: 'nota.pdf',
      mimeType: 'application/pdf',
      buffer: Buffer.from('isto não é um PDF'),
    });
    await send.click();
    await expect(page.getByText('O comprovativo tem de ser um PDF.')).toBeVisible();

    await page.getByLabel('Associação', { exact: true }).check();
    await page.getByLabel('Nome', { exact: true }).fill('[DEMO] Associação Registada E2E');
    await page.getByLabel('Email de contacto').fill('geral@associacao.e2e.test');
    await page.getByLabel('Referência do registo').fill('[DEMO] Registo de constituição n.º 1');
    await proof.setInputFiles({ name: 'registo.pdf', mimeType: 'application/pdf', buffer: PDF });

    // Sem a declaração: o resto fica como estava.
    await send.click();
    await expect(page.getByText('Confirme a declaração para enviar o pedido.')).toBeVisible();
    await expect(page.getByLabel('Nome', { exact: true })).toHaveValue(
      '[DEMO] Associação Registada E2E',
    );
    await expectNoA11yViolations(page);

    await page.getByLabel(/Declaro que represento esta organização/).check();
    await send.click();
    await expect(page).toHaveURL(/\/demo-associacao-registada-e2e$/);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(
      '[DEMO] Associação Registada E2E',
    );
    await expect(
      page.getByText(/O pedido está a ser revisto pela equipa da plataforma/),
    ).toBeVisible();
    await expect(page.getByText('Pedido por verificar')).toBeVisible();
    await expectNoA11yViolations(page);
  });
});
