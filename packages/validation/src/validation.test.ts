import { describe, expect, it } from 'vitest';
import {
  accentColorSchema,
  FIRST_ORGANIZATION_ID,
  createCommentSchema,
  createReportSchema,
  debateCreateSchema,
  eventCreateSchema,
  eventUpdateSchema,
  isTimeZone,
  groupCreateSchema,
  consultationAnswerSchema,
  consultationCreateSchema,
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

  it('cria com valores por defeito: escolha única, resultados depois de fechar, para todos e pública', () => {
    expect(pollCreateSchema.parse(base)).toEqual({
      question: 'Pergunta?',
      options: ['Sim', 'Não'],
      audience: 'everyone',
      visibility: 'public',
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

describe('consultas (2.7)', () => {
  const text = { kind: 'text', prompt: 'Comentário' } as const;
  const base = { title: 'Consulta', questions: [text] };

  it('por defeito: nacional, para todos, resultados depois de fechar; perguntas obrigatórias', () => {
    expect(consultationCreateSchema.parse(base)).toMatchObject({
      audience: 'everyone',
      scope: 'national',
      resultsVisibility: 'after_close',
      questions: [{ kind: 'text', required: true, maxChoices: 1, options: [] }],
    });
  });

  it('perguntas de escolha: 2 a 10 opções sem repetidas; escolhas até ao número de opções', () => {
    const choice = (q: object) =>
      consultationCreateSchema.safeParse({ ...base, questions: [{ prompt: 'P', ...q }] }).success;
    expect(choice({ kind: 'single_choice', options: ['Sim'] })).toBe(false);
    expect(choice({ kind: 'single_choice', options: ['Sim', ' sim'] })).toBe(false);
    expect(choice({ kind: 'single_choice', options: ['Sim', 'Não'] })).toBe(true);
    expect(choice({ kind: 'multiple_choice', options: ['A', 'B'], maxChoices: 3 })).toBe(false);
    expect(choice({ kind: 'scale', options: ['A', 'B'] })).toBe(false);
  });

  it('âmbito fora do nacional: só membros e com o território indicado', () => {
    const scoped = (v: object) => consultationCreateSchema.safeParse({ ...base, ...v }).success;
    expect(scoped({ scope: 'diaspora' })).toBe(false);
    expect(scoped({ scope: 'diaspora', audience: 'members' })).toBe(true);
    expect(scoped({ scope: 'island', audience: 'members' })).toBe(false);
  });

  it('resposta: uma coisa por pergunta (opções, valor ou texto) e sem perguntas repetidas', () => {
    const q = '00000000-0000-4000-8000-000000000001';
    const parse = (answers: object[]) => consultationAnswerSchema.safeParse({ answers }).success;
    expect(parse([{ questionId: q, value: 3 }])).toBe(true);
    expect(parse([{ questionId: q, value: 6 }])).toBe(false);
    expect(parse([{ questionId: q, value: 3, text: 'x' }])).toBe(false);
    expect(parse([{ questionId: q }])).toBe(false);
    expect(parse([{ questionId: q, text: '  ' }])).toBe(false);
    expect(
      parse([
        { questionId: q, value: 1 },
        { questionId: q, value: 2 },
      ]),
    ).toBe(false);
  });
});

describe('Ágora (2.8)', () => {
  const id = '00000000-0000-4000-8000-000000000001';

  it('comentário: numa proposta ou num debate, nunca nos dois nem em nenhum', () => {
    expect(createCommentSchema.safeParse({ proposalId: id, body: 'x' }).success).toBe(true);
    expect(createCommentSchema.safeParse({ debateId: id, body: 'x' }).success).toBe(true);
    expect(createCommentSchema.safeParse({ proposalId: id, debateId: id, body: 'x' }).success).toBe(
      false,
    );
    expect(createCommentSchema.safeParse({ body: 'x' }).success).toBe(false);
  });

  it('denúncia: um comentário, um debate ou um grupo (exatamente um)', () => {
    expect(createReportSchema.safeParse({ groupId: id, category: 'spam' }).success).toBe(true);
    expect(
      createReportSchema.safeParse({ commentId: id, debateId: id, category: 'spam' }).success,
    ).toBe(false);
    expect(createReportSchema.safeParse({ category: 'spam' }).success).toBe(false);
  });

  it('debate e grupo: título e nome com pelo menos 3 letras, texto não vazio', () => {
    expect(debateCreateSchema.safeParse({ title: ' Ok ', body: 'x' }).success).toBe(false);
    expect(debateCreateSchema.safeParse({ title: 'Título', body: '   ' }).success).toBe(false);
    expect(debateCreateSchema.parse({ title: '  Título  ', body: ' Texto ' })).toEqual({
      title: 'Título',
      body: 'Texto',
    });
    expect(groupCreateSchema.safeParse({ name: 'Gr', description: 'x' }).success).toBe(false);
  });
});

describe('eventos (2.9)', () => {
  const base = {
    title: 'Encontro',
    startsAt: '2026-12-10T19:00:00.000Z',
    endsAt: '2026-12-10T21:00:00.000Z',
    venue: 'Sala',
  };

  it('termina depois de começar e dura no máximo 14 dias', () => {
    expect(eventCreateSchema.safeParse(base).success).toBe(true);
    expect(eventCreateSchema.safeParse({ ...base, endsAt: base.startsAt }).success).toBe(false);
    expect(
      eventCreateSchema.safeParse({ ...base, endsAt: '2026-12-30T19:00:00.000Z' }).success,
    ).toBe(false);
    expect(
      eventCreateSchema.safeParse({ ...base, registrationClosesAt: '2026-12-11T00:00:00.000Z' })
        .success,
    ).toBe(false);
  });

  it('presencial ou híbrido pede o local; online não; transmissão só https', () => {
    const noVenue = { title: base.title, startsAt: base.startsAt, endsAt: base.endsAt };
    expect(eventCreateSchema.safeParse(noVenue).success).toBe(false);
    expect(eventCreateSchema.safeParse({ ...noVenue, format: 'online' }).success).toBe(true);
    expect(
      eventCreateSchema.safeParse({ ...base, streamUrl: 'http://exemplo.cv/live' }).success,
    ).toBe(false);
    expect(
      eventCreateSchema.safeParse({ ...base, streamUrl: 'https://exemplo.cv/live' }).success,
    ).toBe(true);
  });

  it('fuso horário conhecido; por defeito, o de Cabo Verde; editar pede algum campo', () => {
    expect(isTimeZone('Europe/Lisbon')).toBe(true);
    expect(isTimeZone('Marte/Olympus')).toBe(false);
    expect(eventCreateSchema.parse(base).timeZone).toBe('Atlantic/Cape_Verde');
    expect(eventUpdateSchema.safeParse({}).success).toBe(false);
    expect(eventUpdateSchema.safeParse({ capacity: 0 }).success).toBe(false);
  });
});

describe('organizações (ADR-019)', () => {
  it('cor de destaque em #RRGGBB, guardada em maiúsculas', () => {
    expect(accentColorSchema.parse(' #1261a0 ')).toBe('#1261A0');
    expect(accentColorSchema.safeParse('#126').success).toBe(false);
    expect(accentColorSchema.safeParse('azul').success).toBe(false);
  });

  it('o id da organização n.º 1 é um UUID fixo', () => {
    expect(FIRST_ORGANIZATION_ID).toMatch(/^[0-9a-f-]{36}$/);
  });
});
