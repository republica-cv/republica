import { describe, expect, it } from 'vitest';
import { financeAmountSchema, financeEntryCreateSchema } from './finance';

/** Transparência (3.2): sem nomes de pessoas, categoria certa por tipo, valores positivos. */
describe('entradas financeiras', () => {
  const expense = {
    kind: 'expense',
    category: 'services',
    date: '2026-11-30',
    amount: '1500.50',
    counterpartyKind: 'organization',
    counterpartyName: '[DEMO] Empresa de serviços',
    description: '[DEMO] Aluguer de som para um encontro.',
  } as const;

  it('valores em CVE com até 2 casas, sempre positivos', () => {
    expect(financeAmountSchema.safeParse('1500').success).toBe(true);
    expect(financeAmountSchema.safeParse('1500.5').success).toBe(true);
    for (const bad of ['0', '0.00', '-1', '1,50', '1500.505', 'abc']) {
      expect(financeAmountSchema.safeParse(bad).success).toBe(false);
    }
  });

  it('organizações com nome; pessoas singulares nunca com nome', () => {
    expect(financeEntryCreateSchema.safeParse(expense).success).toBe(true);
    expect(financeEntryCreateSchema.safeParse({ ...expense, counterpartyName: null }).success).toBe(
      false,
    );
    expect(
      financeEntryCreateSchema.safeParse({ ...expense, counterpartyKind: 'person' }).success,
    ).toBe(false);
    expect(
      financeEntryCreateSchema.safeParse({
        ...expense,
        counterpartyKind: 'person',
        counterpartyName: null,
      }).success,
    ).toBe(true);
  });

  it('doações: sem nome nem categoria, com o tipo de doador', () => {
    const donation = {
      kind: 'donation',
      date: '2026-11-30',
      amount: '5000',
      counterpartyKind: 'person',
      description: '[DEMO] Doação de teste.',
    } as const;
    expect(financeEntryCreateSchema.safeParse(donation).success).toBe(true);
    expect(
      financeEntryCreateSchema.safeParse({ ...donation, counterpartyName: 'Alguém' }).success,
    ).toBe(false);
    expect(financeEntryCreateSchema.safeParse({ ...donation, category: 'other' }).success).toBe(
      false,
    );
    expect(
      financeEntryCreateSchema.safeParse({ ...donation, counterpartyKind: null }).success,
    ).toBe(false);
  });

  it('a categoria tem de ser do tipo (quotas são receita, não despesa)', () => {
    expect(
      financeEntryCreateSchema.safeParse({ ...expense, category: 'membership_fees' }).success,
    ).toBe(false);
    expect(
      financeEntryCreateSchema.safeParse({
        ...expense,
        kind: 'revenue',
        category: 'membership_fees',
        counterpartyKind: null,
        counterpartyName: null,
      }).success,
    ).toBe(true);
  });
});
