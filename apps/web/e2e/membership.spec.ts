import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { API, createAccount, signIn } from './accounts';

/**
 * Seguir e pedir a filiação em cada organização (entregas 2.2b e 3B.6b) contra a API
 * simulada (e2e/mock-membership.mjs). Cada teste cria a sua conta pelo registo simulado (os
 * testes em paralelo não se cruzam).
 */
async function expectNoA11yViolations(page: Page) {
  // Depois de uma navegação do lado do cliente, o Next põe o título a seguir ao conteúdo.
  await expect(page).toHaveTitle(/\S/);
  const { violations } = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze();
  expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(' | ')}`)).toEqual([]);
}

const FILIATION_CONSENT = /dado sensível da minha filiação/;
const FOLLOW_CONSENT = /dado sensível de que sigo/;

test.describe('seguir e filiar-se', () => {
  test('Movimento Libertário: pedido, retirar, diáspora, aprovação e acolhimento', async ({
    page,
    request,
  }) => {
    const email = await createAccount(request, '[DEMO] Futuro Membro');

    // Sem sessão: explicação e caminho para entrar (volta à página). O endereço antigo abre.
    await page.goto('/participar/membro');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Seguir ou filiar-se');
    await expect(page.getByText('[DEMO] Texto a definir pela direção.').first()).toBeVisible();
    await expectNoA11yViolations(page);
    await page.getByRole('main').getByRole('link', { name: 'Entrar' }).click();
    await signIn(page, email);
    await expect(page).toHaveURL(/\/organizacoes\/libertario\/membro$/);

    // Sem escolhas: erros em cada campo.
    const submit = page.getByRole('button', { name: 'Enviar pedido' });
    await submit.click();
    await expect(page.getByText('Escolha o concelho ou o país.')).toBeVisible();
    await expect(page.getByLabel(/Li e aceito os princípios/)).toHaveAccessibleDescription(
      'Aceite os princípios para continuar.',
    );
    await expect(page.getByLabel(FILIATION_CONSENT)).toHaveAccessibleDescription(
      'Sem este consentimento não é possível continuar.',
    );
    await expectNoA11yViolations(page);

    await page.getByLabel('Concelho').selectOption('praia');
    await page.getByLabel(/Li e aceito os princípios/).check();
    await page.getByLabel(FILIATION_CONSENT).check();
    await submit.click();
    await expect(page.getByRole('main').getByRole('status')).toHaveText('Pedido enviado.');
    await expect(page.getByRole('heading', { name: 'Pedido de filiação pendente' })).toBeVisible();
    // Com o pedido em curso, nem seguir nem pedir de novo.
    await expect(page.getByRole('region', { name: 'Seguir' })).toHaveCount(0);

    // Retirar pede confirmação; depois pode pedir de novo (agora da diáspora).
    await page.getByText('Retirar o pedido').click();
    await page.getByRole('button', { name: 'Sim, confirmar' }).click();
    await expect(page.getByRole('heading', { name: 'Filiação cancelada' })).toBeVisible();
    await page.getByLabel('Fora de Cabo Verde').check();
    await page.getByLabel('País').selectOption('PT');
    await page.getByLabel(/Li e aceito os princípios/).check();
    await page.getByLabel(FILIATION_CONSENT).check();
    await page.getByRole('button', { name: 'Enviar pedido' }).click();
    await expect(page.getByRole('heading', { name: 'Pedido de filiação pendente' })).toBeVisible();

    // O perfil mostra as minhas organizações.
    await page.goto('/perfil');
    const mine = page.getByRole('region', { name: 'As minhas organizações' });
    await expect(mine.getByRole('link', { name: 'Movimento Libertário' })).toHaveAttribute(
      'href',
      '/organizacoes/libertario/membro',
    );
    await expect(mine).toContainText('Pedido de filiação pendente');

    // Aprovado: acolhimento guardado no servidor.
    await request.post(`${API}/__e2e/membership/approve`, { data: { email } });
    await page.goto('/organizacoes/libertario/membro');
    await expect(page.getByRole('heading', { name: 'Filiação aprovada' })).toBeVisible();
    const onboarding = page.getByRole('region', { name: 'Acolhimento' });
    await expect(onboarding).toContainText('0 de 4 passos feitos');
    await onboarding.getByRole('button', { name: 'Marcar como feito' }).first().click();
    await expect(onboarding).toContainText('1 de 4 passos feitos');
    await expect(onboarding.getByText('Feito', { exact: true })).toHaveCount(1);
    await expectNoA11yViolations(page);
  });

  test('partido: seguir, deixar de seguir, a declaração e uma só filiação partidária', async ({
    page,
    request,
  }) => {
    const email = await createAccount(request, '[DEMO] Simpatizante');
    await page.goto('/organizacoes/demo-partido-e2e');
    await page
      .getByRole('region', { name: 'Participar' })
      .getByRole('link', { name: 'Seguir' })
      .click();
    await expect(page).toHaveURL(/\/organizacoes\/demo-partido-e2e\/membro#seguir$/);
    await expect(page.getByText(/só se pode ter uma filiação partidária ativa/)).toBeVisible();
    await page.getByRole('main').getByRole('link', { name: 'Entrar' }).click();
    await signIn(page, email);
    await expect(page).toHaveURL(/\/organizacoes\/demo-partido-e2e\/membro$/);

    // Seguir: só com o consentimento para esta organização.
    const follow = page.getByRole('region', { name: 'Seguir' });
    await follow.getByRole('button', { name: 'Seguir' }).click();
    await expect(page.getByLabel(FOLLOW_CONSENT)).toHaveAccessibleDescription(
      'Sem este consentimento não é possível continuar.',
    );
    await page.getByLabel(FOLLOW_CONSENT).check();
    await page
      .getByRole('region', { name: 'Seguir' })
      .getByRole('button', { name: 'Seguir' })
      .click();
    await expect(page.getByRole('main').getByRole('status')).toHaveText(
      'Passou a seguir esta organização.',
    );
    await expect(page.getByRole('heading', { name: 'Segue esta organização' })).toBeVisible();
    await expect(page.getByText(/o pedido substitui o seguir/)).toBeVisible();
    await expectNoA11yViolations(page);

    // Deixar de seguir pede confirmação.
    await page.getByText('Deixar de seguir').click();
    await page.getByRole('button', { name: 'Sim, confirmar' }).click();
    await expect(page.getByRole('heading', { name: 'Segue esta organização' })).toHaveCount(0);
    await expect(page.getByRole('region', { name: 'Seguir' })).toBeVisible();

    // A filiação num partido pede a declaração (art. 13.º).
    const filiation = page.getByRole('region', { name: 'Pedir a filiação' });
    await filiation.getByLabel('Concelho').selectOption('praia');
    await filiation.getByLabel(/estatutos e os princípios de \[DEMO\] Partido E2E/).check();
    await filiation.getByLabel(FILIATION_CONSENT).check();
    await filiation.getByRole('button', { name: 'Enviar pedido' }).click();
    const declaration = page.getByLabel(/Declaro que tenho a cidadania cabo-verdiana/);
    await expect(declaration).toHaveAccessibleDescription(
      'Num partido, esta declaração é obrigatória.',
    );
    await expectNoA11yViolations(page);
    // O que se escolheu fica; falta só a declaração.
    await declaration.check();
    await page.getByRole('button', { name: 'Enviar pedido' }).click();
    await expect(page.getByRole('heading', { name: 'Pedido de filiação pendente' })).toBeVisible();

    // Já filiado noutro partido: a lei só permite uma, e não se diz qual.
    await page.getByText('Retirar o pedido').click();
    await page.getByRole('button', { name: 'Sim, confirmar' }).click();
    await expect(page.getByRole('heading', { name: 'Filiação cancelada' })).toBeVisible();
    await request.post(`${API}/__e2e/membership/party-elsewhere`, { data: { email } });
    await page.getByLabel('Concelho').selectOption('praia');
    await page.getByLabel(/estatutos e os princípios/).check();
    await page.getByLabel(FILIATION_CONSENT).check();
    await page.getByLabel(/Declaro que tenho a cidadania cabo-verdiana/).check();
    await page.getByRole('button', { name: 'Enviar pedido' }).click();
    await expect(page.getByText(/Já tem uma filiação partidária ativa/)).toBeVisible();
  });
});
