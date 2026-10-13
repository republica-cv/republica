import { describe, expect, it } from 'vitest';
import ptPT from '../messages/pt-PT.json' with { type: 'json' };
import {
  applyMessageTranslations,
  fromTranslatedHtml,
  toTranslatableHtml,
  translatableTexts,
} from './machine';
import { translationCoverage } from './prepared';

describe('mensagens ICU para tradução automática', () => {
  it('extrai só texto: nunca variáveis nem sintaxe de plural', () => {
    const texts = translatableTexts({
      a: 'Prazo: {months, plural, one {# mês} other {# meses}}',
      b: '© {year} REPÚBLICA',
    });
    // '©' sozinho não tem letras: não vai ao tradutor. 'REPÚBLICA' vai, mas protegido (translate="no").
    expect(texts.sort()).toEqual(['mês', 'meses', 'Prazo:', 'REPÚBLICA'].sort());
    expect(texts.join(' ')).not.toMatch(/months|plural|\{|\}|#/);
  });

  it('reconstrói a mensagem traduzida mantendo variáveis, plurais e espaços', () => {
    const out = applyMessageTranslations(
      { a: 'Prazo: {months, plural, one {# mês} other {# meses}}' },
      new Map([
        ['Prazo:', 'Délai :'],
        ['mês', 'mois'],
        ['meses', 'mois'],
      ]),
    );
    expect(out.a).toBe('Délai : {months,plural,one{# mois} other{# mois}}');
  });

  it('traduz árvores aninhadas e deixa intacto o que não tem tradução', () => {
    const out = applyMessageTranslations(
      { x: { y: 'Olá', z: 'Fica' } },
      new Map([['Olá', 'Hello']]),
    );
    expect(out).toEqual({ x: { y: 'Hello', z: 'Fica' } });
  });

  it('todas as mensagens reais do português são analisáveis (sem ICU inválido)', () => {
    expect(() => translatableTexts(ptPT)).not.toThrow();
    expect(translatableTexts(ptPT).length).toBeGreaterThan(50);
  });
});

describe('HTML enviado ao tradutor', () => {
  it('protege o nome REPÚBLICA e escapa HTML', () => {
    expect(toTranslatableHtml('A <REPÚBLICA> & nós')).toBe(
      'A &lt;<span translate="no">REPÚBLICA</span>&gt; &amp; nós',
    );
  });

  it('volta a texto simples (entidades e spans removidos)', () => {
    expect(
      fromTranslatedHtml('L&#39;<span translate="no">REPÚBLICA</span> &amp; nous &quot;ok&quot;'),
    ).toBe('L\'REPÚBLICA & nous "ok"');
  });
});

describe('Kriolu (em preparação)', () => {
  it('só usa chaves que existem no português', () => {
    expect(translationCoverage('kea').translated).toBeLessThanOrEqual(
      translationCoverage('kea').total,
    );
  });

  it('reporta a cobertura e as chaves em falta', () => {
    const c = translationCoverage('kea');
    expect(c.total).toBeGreaterThan(50);
    expect(c.missing.length).toBe(c.total - c.translated);
  });
});
