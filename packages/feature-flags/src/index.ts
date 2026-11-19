import {
  flagRulesSchema,
  type AppEnvironment,
  type FlagRules,
  type Platform,
} from '@republica/validation';

/**
 * Avaliação das feature flags (docs/deployment.md). Pura e determinística: a API usa-a
 * para responder a cada cliente, e o resultado é o mesmo em qualquer plataforma.
 */

export interface FlagDefinition {
  key: string;
  enabled: boolean;
  /** Regras tal como estão na BD (validadas aqui: inválidas desligam a flag). */
  rules: unknown;
}

export interface FlagContext {
  platform?: Platform | undefined;
  /** Papéis de quem pede (vazio sem sessão). */
  roles?: readonly string[] | undefined;
  /** Para a percentagem: a mesma pessoa fica sempre do mesmo lado. */
  userId?: string | null | undefined;
  environment?: AppEnvironment | undefined;
}

/** Hash FNV-1a de 32 bits: estável e igual em qualquer motor JavaScript. */
export function stableHash(text: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash;
}

/** Em que "balde" (0–99) cai esta pessoa para esta flag (independente entre flags). */
export const bucketOf = (key: string, userId: string) => stableHash(`${key}:${userId}`) % 100;

function matches(rules: FlagRules, ctx: FlagContext, key: string): boolean {
  if (rules.environments && (!ctx.environment || !rules.environments.includes(ctx.environment))) {
    return false;
  }
  if (rules.platforms && (!ctx.platform || !rules.platforms.includes(ctx.platform))) {
    return false;
  }
  if (rules.roles && !rules.roles.some((role) => ctx.roles?.includes(role))) {
    return false;
  }
  if (rules.percentage !== undefined && rules.percentage < 100) {
    if (rules.percentage === 0 || !ctx.userId) return false;
    return bucketOf(key, ctx.userId) < rules.percentage;
  }
  return true;
}

export function evaluateFlag(flag: FlagDefinition, ctx: FlagContext = {}): boolean {
  if (!flag.enabled) return false;
  const rules = flagRulesSchema.safeParse(flag.rules ?? {});
  // Regras inválidas (ex.: editadas à mão na BD): desligada, nunca ligada por engano.
  if (!rules.success) return false;
  return matches(rules.data, ctx, flag.key);
}

/** Todas as flags para um contexto: chave → ligada. */
export function evaluateFlags(
  flags: readonly FlagDefinition[],
  ctx: FlagContext = {},
): Record<string, boolean> {
  return Object.fromEntries(flags.map((flag) => [flag.key, evaluateFlag(flag, ctx)]));
}
