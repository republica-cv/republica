import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page, type TestInfo } from '@playwright/test';

/** Eventos no painel (entrega 2.9b) contra a API simulada (apps/web/e2e/mock-events.mjs). */

async function signInAsEditor(page: Page, path: string) {
  await page.goto(path);
  await page.getByLabel('Email').fill('editor@e2e.test');
  await page.getByLabel('Password', { exact: true }).fill('e2e-password-123');
  await page.getByRole('button', { name: 'Entrar' }).click();
  await page.getByLabel('Código de 6 dígitos').fill('123456');
  await page.getByRole('button', { name: 'Verificar' }).click();
}

/** Título único por execução (projetos e tentativas partilham a API simulada). */
const unique = (info: TestInfo) =>
  `[DEMO] Evento ${info.project.name} ${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

/** Valor de um campo datetime-local na hora de Cabo Verde (UTC−1), daqui a `ms`. */
const cvLocal = (ms: number) =>
  new Date(Date.now() + ms - 60 * 60 * 1000).toISOString().slice(0, 16);
const DAY = 24 * 60 * 60 * 1000;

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

test.describe('eventos', () => {
  test('criar (regras junto aos campos) → publicar → cancelar com motivo', async ({
    page,
  }, info) => {
    await signInAsEditor(page, '/eventos');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Eventos');
    const nav = page.getByRole('navigation', { name: 'Navegação do painel' });
    await expect(nav.getByRole('link', { name: 'Eventos' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    await expectNoA11yViolations(page);

    await page.getByRole('link', { name: 'Novo evento' }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Novo evento');
    const title = unique(info);
    await page.getByLabel('Título').fill(title);
    // Termina antes de começar e presencial sem local: recusado junto aos campos.
    await page.getByLabel('Começa').fill(cvLocal(3 * DAY));
    await page.getByLabel('Termina').fill(cvLocal(2 * DAY));
    await page.getByRole('button', { name: 'Criar rascunho' }).click();
    await expect(formAlert(page)).toHaveText('Corrija os campos assinalados.');
    await expect(page.getByLabel('Termina')).toHaveAccessibleDescription(
      'O evento tem de terminar depois de começar.',
    );
    await expect(page.getByLabel('Local', { exact: true })).toHaveAccessibleDescription(
      /Indique o local/,
    );
    // O que se escreveu não se perde.
    await expect(page.getByLabel('Título')).toHaveValue(title);

    await page.getByLabel('Termina').fill(cvLocal(3 * DAY + 2 * 60 * 60 * 1000));
    await page.getByLabel('Local', { exact: true }).fill('[DEMO] Sala de teste');
    await page.getByLabel('Lugares (opcional)').fill('30');
    await page.getByRole('button', { name: 'Criar rascunho' }).click();
    await expect(page).toHaveURL(/\/eventos\/[0-9a-f-]+\?feito=created$/);
    await expect(statusMessage(page)).toHaveText('Rascunho criado. Pode continuar a editar.');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(title);
    await expect(page.getByText('Rascunho', { exact: true })).toBeVisible();
    await expectNoA11yViolations(page);

    await page.getByRole('button', { name: 'Publicar na agenda' }).click();
    await expect(statusMessage(page)).toHaveText('Evento publicado na agenda.');
    await expect(page.getByText('Publicado', { exact: true })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Ver na agenda do site' })).toBeVisible();

    // Cancelar pede motivo; depois fica cancelado e já não se edita.
    await page.getByLabel('Motivo (visível no evento e no aviso)').fill('[DEMO] Mau tempo');
    await page.getByRole('button', { name: 'Cancelar o evento' }).click();
    await expect(statusMessage(page)).toHaveText(
      'Evento cancelado. Quem se inscreveu foi avisado.',
    );
    await expect(page.getByText('Cancelado', { exact: true })).toBeVisible();
    await expect(page.getByText('[DEMO] Mau tempo')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Guardar' })).toHaveCount(0);

    await page.getByRole('link', { name: 'Ver quem se inscreveu' }).click();
    await expect(page.getByText('Ainda ninguém se inscreveu.')).toBeVisible();

    await page.goto('/eventos?estado=cancelled');
    await expect(page.getByRole('link', { name: title })).toBeVisible();
  });
});
