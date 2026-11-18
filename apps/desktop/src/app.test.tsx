import type { ProposalSummary } from '@republica/validation';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createMemoryHistory, RouterProvider } from '@tanstack/react-router';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { detectLocale, I18nProvider } from './i18n';
import { createAppRouter } from './router';

const proposal: ProposalSummary = {
  id: '00000000-0000-4000-8000-000000000001',
  slug: 'agua-para-todos',
  locale: 'pt-PT',
  title: '[DEMO] Água para todos',
  summary: 'Resumo da proposta.',
  sector: 'water',
  priority: 'high',
  status: 'public',
  municipality: null,
  estimatedCost: '1500000.00',
  currency: 'CVE',
  timelineMonths: 6,
  publishedAt: '2026-10-01T10:00:00Z',
  isDemo: true,
};

/** API simulada: lista de propostas e números da plataforma. */
function mockApi() {
  return vi.fn(async (input: RequestInfo | URL) => {
    const url = new URL(String(input));
    const json = (body: unknown) =>
      new Response(JSON.stringify(body), { headers: { 'content-type': 'application/json' } });
    if (url.pathname === '/api/v1/proposals') return json({ data: [proposal], nextCursor: null });
    if (url.pathname === '/api/v1/stats') {
      return json({ proposals: 1, documents: 2, news: 3, municipalities: 22 });
    }
    return new Response('{}', { status: 404 });
  });
}

async function renderApp(path = '/') {
  const router = createAppRouter(createMemoryHistory({ initialEntries: [path] }));
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <I18nProvider locale="pt-PT">
        <RouterProvider router={router} />
      </I18nProvider>
    </QueryClientProvider>,
  );
  await act(() => router.load());
  return router;
}

beforeEach(() => {
  vi.stubGlobal('fetch', mockApi());
});
afterEach(() => vi.unstubAllGlobals());

describe('idioma', () => {
  it('como na web: inglês abre em inglês; qualquer outra língua, em português', () => {
    expect(detectLocale(['en-US'])).toBe('en');
    expect(detectLocale(['fr-FR'])).toBe('pt-PT');
    expect(detectLocale([])).toBe('pt-PT');
  });
});

describe('janela da app', () => {
  it('sidebar com a página atual marcada e números reais da API', async () => {
    await renderApp('/');
    const nav = screen.getByRole('navigation', { name: 'Navegação principal' });
    expect(within(nav).getByRole('link', { name: 'Início' }).getAttribute('aria-current')).toBe(
      'page',
    );
    expect(await screen.findByText('[DEMO] Água para todos')).toBeTruthy();
    expect(await screen.findByText('concelhos de Cabo Verde')).toBeTruthy();
    expect(screen.getByText(/Ambiente de demonstração/)).toBeTruthy();
  });

  it('Ctrl+K abre a paleta; escolher uma proposta abre o detalhe', async () => {
    const router = await renderApp('/');
    fireEvent.keyDown(window, { key: 'k', ctrlKey: true });
    const dialog = await screen.findByRole('dialog');
    await userEvent.type(within(dialog).getByRole('combobox'), 'água');
    await userEvent.click(await within(dialog).findByRole('option', { name: /Água para todos/ }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/propostas/agua-para-todos'));
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('propostas em duas colunas: sem escolha, pede para escolher', async () => {
    await renderApp('/propostas');
    expect(
      await screen.findByText('Escolha uma proposta da lista para ver o detalhe.'),
    ).toBeTruthy();
    expect(await screen.findByRole('link', { name: /Água para todos/ })).toBeTruthy();
  });

  it('endereço inválido de proposta: nunca chega a pedir à API', async () => {
    const fetch = mockApi();
    vi.stubGlobal('fetch', fetch);
    await renderApp('/propostas/NAO_VALIDO!');
    expect(
      await screen.findByText('Esta proposta não existe ou deixou de estar pública.'),
    ).toBeTruthy();
    expect(fetch.mock.calls.some(([url]) => String(url).includes('NAO_VALIDO'))).toBe(false);
  });
});
