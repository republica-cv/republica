import { describe, expect, it } from 'vitest';
import { bucketOf, evaluateFlag, evaluateFlags, stableHash } from './index';

const flag = (rules: unknown, enabled = true) => ({ key: 'agora', enabled, rules });

describe('evaluateFlag', () => {
  it('desligada é sempre falsa; ligada sem regras vale para todos', () => {
    expect(evaluateFlag(flag({}, false), { roles: ['SUPER_ADMIN'] })).toBe(false);
    expect(evaluateFlag(flag({}))).toBe(true);
  });

  it('plataforma, papel e ambiente: todas as regras têm de se cumprir', () => {
    const rules = { platforms: ['ios', 'android'], roles: ['MEMBER'], environments: ['staging'] };
    const ok = { platform: 'ios' as const, roles: ['MEMBER'], environment: 'staging' as const };
    expect(evaluateFlag(flag(rules), ok)).toBe(true);
    expect(evaluateFlag(flag(rules), { ...ok, platform: 'web' })).toBe(false);
    expect(evaluateFlag(flag(rules), { ...ok, roles: ['USER'] })).toBe(false);
    expect(evaluateFlag(flag(rules), { ...ok, roles: [] })).toBe(false);
    expect(evaluateFlag(flag(rules), { ...ok, environment: 'production' })).toBe(false);
    // Sem contexto (ex.: plataforma desconhecida), a regra não se cumpre.
    expect(evaluateFlag(flag({ platforms: ['ios'] }))).toBe(false);
  });

  it('percentagem: estável por pessoa, exige sessão, 0 e 100 nos extremos', () => {
    const half = flag({ percentage: 50 });
    const users = Array.from({ length: 2000 }, (_, i) => `user-${i}`);
    const on = users.filter((userId) => evaluateFlag(half, { userId })).length;
    // Distribuição razoável (não exata): entre 40 % e 60 %.
    expect(on).toBeGreaterThan(800);
    expect(on).toBeLessThan(1200);
    // A mesma pessoa tem sempre o mesmo resultado.
    expect(evaluateFlag(half, { userId: 'user-7' })).toBe(evaluateFlag(half, { userId: 'user-7' }));
    expect(evaluateFlag(half, {})).toBe(false);
    expect(evaluateFlag(flag({ percentage: 0 }), { userId: 'x' })).toBe(false);
    expect(evaluateFlag(flag({ percentage: 100 }), {})).toBe(true);
  });

  it('regras inválidas desligam a flag (falha fechada)', () => {
    expect(evaluateFlag(flag({ platforms: ['nintendo'] }), { platform: 'web' })).toBe(false);
    expect(evaluateFlag(flag({ percentage: 150 }), { userId: 'x' })).toBe(false);
    expect(evaluateFlag(flag({ desconhecida: true }))).toBe(false);
    expect(evaluateFlag(flag('não é um objeto'))).toBe(false);
  });
});

describe('estabilidade', () => {
  it('hash fixo (igual em todas as plataformas) e baldes independentes entre flags', () => {
    expect(stableHash('')).toBe(0x811c9dc5);
    expect(stableHash('republica')).toBe(stableHash('republica'));
    const differs = Array.from({ length: 50 }, (_, i) => `u${i}`).some(
      (u) => bucketOf('agora', u) !== bucketOf('ai.assistant', u),
    );
    expect(differs).toBe(true);
  });

  it('evaluateFlags devolve chave → ligada', () => {
    expect(
      evaluateFlags(
        [
          { key: 'a', enabled: true, rules: {} },
          { key: 'b', enabled: false, rules: {} },
        ],
        {},
      ),
    ).toEqual({ a: true, b: false });
  });
});
