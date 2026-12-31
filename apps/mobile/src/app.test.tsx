import { ApiClientError } from '@republica/api-client';
import type { ProposalSummary } from '@republica/validation';
import { describe, expect, it, jest } from '@jest/globals';
import { fireEvent, screen } from '@testing-library/react-native';
import { ProposalCard } from '@/components/proposal-card';
import { ErrorState } from '@/components/states';
import { detectLocale } from '@/i18n';
import { renderWithIntl } from '@/test-utils';

jest.mock('expo-router', () => ({
  // A ligação real precisa do router; aqui só interessa o conteúdo.
  Link: ({ children }: { children: unknown }) => children,
}));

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
  timelineMonths: 1,
  publishedAt: '2026-10-01T10:00:00Z',
  isDemo: true,
  supportCount: 3,
  organization: { slug: 'libertario', name: 'Movimento Libertário' },
};

describe('idioma', () => {
  it('como na web: inglês abre em inglês; qualquer outra língua, em português', () => {
    expect(detectLocale(['en-GB'])).toBe('en');
    expect(detectLocale(['fr-FR', 'en-US'])).toBe('pt-PT');
    expect(detectLocale(['pt-BR'])).toBe('pt-PT');
    expect(detectLocale([])).toBe('pt-PT');
  });
});

describe('ProposalCard', () => {
  it('mostra título, estado, âmbito, custo e prazo (plural correto) e é uma ligação', async () => {
    await renderWithIntl(<ProposalCard proposal={proposal} />);
    expect(screen.getByRole('link')).toBeTruthy();
    expect(screen.getByRole('header', { name: '[DEMO] Água para todos' })).toBeTruthy();
    expect(screen.getByText('Nacional')).toBeTruthy();
    expect(screen.getByText(/^Custo: /)).toBeTruthy();
    expect(screen.getByText('Prazo: 1 mês')).toBeTruthy();
  });

  it('em inglês, com as mesmas mensagens da web', async () => {
    await renderWithIntl(<ProposalCard proposal={{ ...proposal, timelineMonths: 6 }} />, 'en');
    expect(screen.getByText('National')).toBeTruthy();
    expect(screen.getByText('Timeline: 6 months')).toBeTruthy();
  });
});

describe('ErrorState', () => {
  it('sem rede, diz que está sem ligação (e não "erro"); tentar de novo funciona', async () => {
    const retry = jest.fn();
    await renderWithIntl(
      <ErrorState error={new ApiClientError('NETWORK_ERROR', 0)} onRetry={retry} />,
    );
    expect(screen.getByText('Sem ligação à internet. Ligue-se e tente de novo.')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Tentar novamente' }));
    expect(retry).toHaveBeenCalledTimes(1);
  });

  it('outros erros: mensagem genérica, sem detalhes técnicos', async () => {
    await renderWithIntl(<ErrorState error={new ApiClientError('INTERNAL_ERROR', 500)} />);
    expect(screen.getByText('Não foi possível carregar este conteúdo.')).toBeTruthy();
    expect(screen.queryByRole('button')).toBeNull();
  });
});
