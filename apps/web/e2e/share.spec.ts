import { expect, test, type Page } from '@playwright/test';

/**
 * Partilhar e ligações das apps (entrega 2.11a). A partilha do sistema e a área de
 * transferência são simuladas (dependem do navegador e do sistema operativo).
 */
async function stubShare(page: Page, clipboard: 'ok' | 'blocked') {
  await page.addInitScript((mode) => {
    const w = window as unknown as { shared: string[] };
    w.shared = [];
    Object.defineProperty(navigator, 'share', { value: undefined, configurable: true });
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: {
        writeText: async (text: string) => {
          if (mode === 'blocked') throw new DOMException('Bloqueado', 'NotAllowedError');
          w.shared.push(text);
        },
      },
    });
  }, clipboard);
}

test.describe('partilhar', () => {
  test('sem partilha do sistema: copia a ligação do site', async ({ page, baseURL }) => {
    await stubShare(page, 'ok');
    await page.goto('/agora/eventos/e2e-encontro-praia');
    await page.getByRole('button', { name: 'Partilhar' }).click();
    await expect(page.getByText('Ligação copiada.')).toBeVisible();
    const shared = await page.evaluate(() => (window as unknown as { shared: string[] }).shared);
    expect(shared).toEqual([`${baseURL}/agora/eventos/e2e-encontro-praia`]);
  });

  test('sem área de transferência: mostra a ligação para copiar', async ({ page, baseURL }) => {
    await stubShare(page, 'blocked');
    await page.goto('/agora/eventos/e2e-encontro-praia');
    await page.getByRole('button', { name: 'Partilhar' }).click();
    await expect(page.getByLabel('Copie a ligação:')).toHaveValue(
      `${baseURL}/agora/eventos/e2e-encontro-praia`,
    );
  });
});

test.describe('ligações das apps', () => {
  test('o site declara os caminhos que abrem nas apps', async ({ request }) => {
    const apple = await request.get('/.well-known/apple-app-site-association');
    expect(apple.status()).toBe(200);
    expect(apple.headers()['content-type']).toContain('application/json');
    const { applinks } = (await apple.json()) as {
      applinks: { details: { appIDs: string[]; components: { '/': string }[] }[] };
    };
    expect(applinks.details[0]?.appIDs).toEqual(['E2ETEAM01.cv.republica.app']);
    const paths = applinks.details[0]?.components.map((c) => c['/']) ?? [];
    expect(paths).toContain('/agora/eventos/*');
    expect(paths).toContain('/agenda/*');
    expect(paths).toContain('/organizacoes/libertario/agenda/*');
    expect(paths).toContain('/*/agenda/*');
    expect(paths).not.toContain('/media/noticias/*');

    const android = await request.get('/.well-known/assetlinks.json');
    expect(android.status()).toBe(200);
    expect(await android.json()).toEqual([
      {
        relation: ['delegate_permission/common.handle_all_urls'],
        target: {
          namespace: 'android_app',
          package_name: 'cv.republica.app',
          sha256_cert_fingerprints: ['AA:BB:CC'],
        },
      },
    ]);
  });
});
