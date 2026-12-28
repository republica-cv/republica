import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { API, createAccount, signIn } from './accounts';

/**
 * Agenda (entrega 2.9b) contra a API simulada (e2e/mock-events.mjs). Cada teste com sessão
 * usa uma conta nova (as inscrições não se cruzam entre testes em paralelo).
 */
async function expectNoA11yViolations(page: Page) {
  // Depois de uma navegação do lado do cliente, o Next põe o título a seguir ao conteúdo.
  await expect(page).toHaveTitle(/\S/);
  const { violations } = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze();
  expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(' | ')}`)).toEqual([]);
}

async function signInTo(page: Page, email: string, path: string) {
  await page.goto(`/entrar?next=${encodeURIComponent(path)}`);
  await signIn(page, email);
  await expect(page).toHaveURL(new RegExp(`${path}$`), { timeout: 20_000 });
}

test.describe('agenda', () => {
  test('sem sessão: próximos e passados, cancelado com o motivo, convite para entrar', async ({
    page,
  }) => {
    await page.goto('/agenda');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Agenda');
    const list = page.getByRole('main');
    await expect(list.getByRole('link', { name: '[DEMO] Encontro E2E na Praia' })).toBeVisible();
    await expect(
      list.getByRole('article').filter({ hasText: '[DEMO] Evento E2E cancelado' }),
    ).toContainText('Cancelado');
    await expect(list.getByText('[DEMO] Assembleia E2E passada')).toHaveCount(0);
    await expectNoA11yViolations(page);

    await page.getByRole('link', { name: 'Passados' }).click();
    await expect(page).toHaveURL(/quando=passados$/);
    await expect(list.getByRole('link', { name: '[DEMO] Assembleia E2E passada' })).toBeVisible();

    await page.goto('/agenda/e2e-evento-cancelado');
    await expect(page.getByText('Este evento foi cancelado.')).toBeVisible();
    await expect(page.getByText('Motivo: [DEMO] Mau tempo')).toBeVisible();
    await expect(page.getByRole('link', { name: 'Adicionar ao calendário' })).toHaveCount(0);

    await page.goto('/agenda/e2e-encontro-praia');
    const registration = page.getByRole('region', { name: 'Inscrição' });
    await expect(registration.getByRole('link', { name: 'Entre na sua conta' })).toHaveAttribute(
      'href',
      /\/entrar\?next=/,
    );
    await expectNoA11yViolations(page);
  });

  test('inscrever-se, adicionar ao calendário e cancelar a inscrição', async ({
    page,
    request,
  }) => {
    test.slow();
    const email = await createAccount(request, '[DEMO] Participante da agenda');
    await signInTo(page, email, '/agenda/e2e-encontro-praia');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(
      '[DEMO] Encontro E2E na Praia',
    );
    const registration = page.getByRole('region', { name: 'Inscrição' });
    await registration.getByRole('button', { name: 'Inscrever-me' }).click();
    await expect(page.getByRole('main').getByRole('status')).toHaveText(
      'Inscrição feita. Até lá!',
      { timeout: 15_000 },
    );
    await expect(registration).toContainText('Está inscrito neste evento.');
    await expect(page.getByText('1 pessoa inscrita')).toBeVisible();
    await expectNoA11yViolations(page);

    // Adicionar ao calendário: o ficheiro .ics vem da API (com lembretes).
    const calendar = registration.getByRole('link', { name: 'Adicionar ao calendário' });
    const href = await calendar.getAttribute('href');
    expect(href).toBe(`${API}/api/v1/events/e2e-encontro-praia/calendar.ics`);
    const ics = await request.get(href ?? '');
    expect(ics.headers()['content-type']).toContain('text/calendar');
    expect(await ics.text()).toContain('TRIGGER:-P1D');

    // Na lista, o evento aparece como "Inscrito".
    await page.goto('/agenda');
    await expect(
      page.getByRole('article').filter({ hasText: '[DEMO] Encontro E2E na Praia' }),
    ).toContainText('Inscrito');

    await page.goto('/agenda/e2e-encontro-praia');
    await registration.getByRole('button', { name: 'Cancelar a minha inscrição' }).click();
    await expect(page.getByRole('main').getByRole('status')).toHaveText(
      'A sua inscrição foi cancelada.',
      { timeout: 15_000 },
    );
    await expect(registration.getByRole('button', { name: 'Inscrever-me' })).toBeVisible();
  });

  test('evento só para membros: quem não é membro vê como ser membro', async ({
    page,
    request,
  }) => {
    const email = await createAccount(request, '[DEMO] Sem adesão');
    await signInTo(page, email, '/agenda/e2e-oficina-membros');
    const registration = page.getByRole('region', { name: 'Inscrição' });
    await expect(registration).toContainText('Este evento é só para membros.');
    await expect(registration.getByRole('link', { name: 'Saiba como ser membro' })).toBeVisible();
    await expect(registration.getByRole('button', { name: 'Inscrever-me' })).toHaveCount(0);
    await expect(page.getByRole('link', { name: 'Abrir a transmissão' })).toHaveAttribute(
      'href',
      'https://exemplo.invalid/e2e',
    );
  });
});
