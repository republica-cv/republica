import { describe, expect, it } from 'vitest';
import {
  consultationAnswersFromForm,
  consultationOutcomeFrom,
  encodeConsultationErrors,
} from './consultation-form';

/** Formulário de consulta sem JavaScript, partilhado pela web e pelo apps/civic (2.12). */
describe('formulário de consulta', () => {
  const q1 = '00000000-0000-4000-8000-0000000000a1';
  const q2 = '00000000-0000-4000-8000-0000000000a2';
  const q3 = '00000000-0000-4000-8000-0000000000a3';
  const o1 = '00000000-0000-4000-8000-0000000000b1';
  const o2 = '00000000-0000-4000-8000-0000000000b2';

  it('campos → respostas: várias opções, escala e comentário; vazios e estranhos ignorados', () => {
    const fields: [string, unknown][] = [
      [`o:${q1}`, o1],
      [`o:${q1}`, o2],
      [`v:${q2}`, '4'],
      [`t:${q3}`, '  Mais indicadores.  '],
      ['t:00000000-0000-4000-8000-0000000000a4', '   '],
      ['consultationId', q1],
      ['x:abc', 'y'],
    ];
    const form = { entries: () => fields };
    expect(consultationAnswersFromForm(form)).toEqual([
      { questionId: q1, optionIds: [o1, o2] },
      { questionId: q2, value: 4 },
      { questionId: q3, text: 'Mais indicadores.' },
    ]);
  });

  it('erros por pergunta vão e voltam pelo URL; motivos desconhecidos não passam', () => {
    const encoded = encodeConsultationErrors([
      { path: `body.answers.${q1}`, issue: 'required' },
      { path: `body.answers.${q2}`, issue: 'inventado' },
      { path: 'consultation', issue: 'closed' },
    ]);
    expect(encoded).toBe(`${q1}:required`);
    expect(
      consultationOutcomeFrom({ erro: 'form', perguntas: `${encoded},nao-e-id:required` }),
    ).toEqual({ answered: false, error: 'form', questions: { [q1]: 'required' } });
    expect(consultationOutcomeFrom({ resposta: 'ok', erro: '<script>' })).toEqual({
      answered: true,
      error: null,
      questions: {},
    });
  });
});
