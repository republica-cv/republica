import { describe, expect, it } from 'vitest';
import {
  pollAnswerSchema,
  pollCreateSchema,
  pollUpdateSchema,
  canTransitionProposal,
  localeSchema,
  paginationQuerySchema,
  PROPOSAL_STATUSES,
  PROPOSAL_TRANSITIONS,
  slugSchema,
} from './index';

describe('slugSchema', () => {
  it('aceita slugs válidos', () => {
    expect(slugSchema.safeParse('reforma-da-justica-2026').success).toBe(true);
  });

  it.each(['Reforma', 'com espaço', '-inicio', 'fim-', 'duplo--hifen', 'acentuação', ''])(
    'rejeita %j',
    (value) => {
      expect(slugSchema.safeParse(value).success).toBe(false);
    },
  );
});

describe('localeSchema', () => {
  it('aceita os 6 idiomas previstos', () => {
    for (const locale of ['pt-PT', 'pt-BR', 'kea', 'en', 'fr', 'es']) {
      expect(localeSchema.safeParse(locale).success).toBe(true);
    }
  });

  it('rejeita idiomas não suportados', () => {
    expect(localeSchema.safeParse('de').success).toBe(false);
  });
});

describe('paginationQuerySchema', () => {
  it('aplica o limite por defeito', () => {
    expect(paginationQuerySchema.parse({})).toEqual({ limit: 20 });
  });

  it('converte strings da query string', () => {
    expect(paginationQuerySchema.parse({ limit: '50', cursor: 'abc' })).toEqual({
      limit: 50,
      cursor: 'abc',
    });
  });

  it.each([0, 101, 2.5, 'x'])('rejeita limit=%j', (limit) => {
    expect(paginationQuerySchema.safeParse({ limit }).success).toBe(false);
  });
});

describe('transições de propostas', () => {
  it('define transições para todos os estados', () => {
    expect(Object.keys(PROPOSAL_TRANSITIONS).sort()).toEqual([...PROPOSAL_STATUSES].sort());
  });

  it('permite o fluxo normal até concluída', () => {
    const flow = [
      'draft',
      'in_review',
      'public',
      'in_consultation',
      'approved',
      'implementation',
      'completed',
    ] as const;
    const steps = flow.slice(1).map((to, i) => [flow[i], to] as const);
    for (const [from, to] of steps) {
      expect(from && canTransitionProposal(from, to)).toBe(true);
    }
  });

  it('impede saltos (rascunho → aprovada)', () => {
    expect(canTransitionProposal('draft', 'approved')).toBe(false);
  });

  it('permite arquivar a partir de qualquer estado exceto arquivada', () => {
    for (const status of PROPOSAL_STATUSES) {
      expect(canTransitionProposal(status, 'archived')).toBe(status !== 'archived');
    }
  });
});

describe('sondagens (2.6)', () => {
  const base = { question: ' Pergunta? ', options: ['Sim', 'Não'] };

  it('cria com valores por defeito: escolha única, resultados depois de fechar, para todos', () => {
    expect(pollCreateSchema.parse(base)).toEqual({
      question: 'Pergunta?',
      options: ['Sim', 'Não'],
      audience: 'everyone',
      resultsVisibility: 'after_close',
      maxChoices: 1,
    });
  });

  it('recusa opções repetidas (sem distinguir maiúsculas), a menos de 2 e mais escolhas do que opções', () => {
    expect(pollCreateSchema.safeParse({ ...base, options: ['Sim', ' sim'] }).success).toBe(false);
    expect(pollCreateSchema.safeParse({ ...base, options: ['Sim'] }).success).toBe(false);
    expect(pollCreateSchema.safeParse({ ...base, maxChoices: 3 }).success).toBe(false);
    expect(pollUpdateSchema.safeParse({ maxChoices: 3, options: ['A', 'B'] }).success).toBe(false);
    expect(pollUpdateSchema.safeParse({}).success).toBe(false);
  });

  it('resposta: pelo menos uma opção, sem repetir', () => {
    const id = '00000000-0000-4000-8000-000000000001';
    expect(pollAnswerSchema.safeParse({ optionIds: [] }).success).toBe(false);
    expect(pollAnswerSchema.safeParse({ optionIds: [id, id] }).success).toBe(false);
    expect(pollAnswerSchema.safeParse({ optionIds: [id] }).success).toBe(true);
  });
});
