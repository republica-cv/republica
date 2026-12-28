/**
 * Feature flags simuladas para os E2E: o público recebe só chave → ligada; a gestão
 * exige feature_flag:manage (com MFA), como na API real. As regras são avaliadas só
 * pelo "ligada" (a avaliação completa é testada na API e em @republica/feature-flags).
 * As alterações ficam por sessão: os testes em paralelo (desktop e mobile) não se cruzam.
 */
import { permissionsOf, sessionOf } from './mock-auth.mjs';

const initialFlags = () =>
  new Map(
    [
      { key: 'agora', description: 'Ágora: debates e grupos (2.8)', enabled: true },
      { key: 'events', description: 'Agenda: eventos e inscrições (2.9)', enabled: true },
      { key: 'volunteering', description: 'Voluntariado com matching (2.10)', enabled: true },
      { key: 'voting.binding', description: 'Votação vinculativa (Fase 2B)', enabled: false },
      { key: 'pwa.install-prompt', description: 'Convite para instalar a PWA', enabled: true },
      { key: 'comments', description: 'Comentários nas propostas (2.4)', enabled: true },
      { key: 'polls', description: 'Sondagens (2.6)', enabled: true },
      { key: 'consultations', description: 'Consultas (2.7)', enabled: true },
      { key: 'observatory', description: 'Observatório (3.1)', enabled: true },
      { key: 'transparency', description: 'Transparência (3.2)', enabled: true },
      { key: 'territory', description: 'Território e Diáspora (3.3)', enabled: true },
      { key: 'organizations', description: 'Organizações (Fase 3B)', enabled: true },
    ].map((f) => [f.key, { ...f, rules: {}, updatedAt: '2026-11-01T00:00:00.000Z' }]),
  );
const bySession = new Map();
const flagsOf = (sessionId) => {
  if (!bySession.has(sessionId)) bySession.set(sessionId, initialFlags());
  return bySession.get(sessionId);
};

const fail = (status, code, details = []) => ({
  status,
  body: { error: { code, message: 'x', details, requestId: 'e2e' } },
});
const RULE_KEYS = ['environments', 'platforms', 'roles', 'percentage'];

export function handleFlags(method, pathname, headers, body) {
  if (method === 'GET' && pathname === '/api/v1/flags') {
    return {
      status: 200,
      body: {
        flags: Object.fromEntries([...initialFlags().values()].map((f) => [f.key, f.enabled])),
      },
    };
  }
  const m = /^\/api\/v1\/admin\/flags(?:\/([a-z0-9.-]+))?$/.exec(pathname);
  if (!m) return undefined;
  const current = sessionOf(headers);
  if (!current) return fail(401, 'UNAUTHORIZED');
  if (!permissionsOf(current.user, current.session).includes('feature_flag:manage')) {
    return fail(403, current.session.aal === 'aal2' ? 'FORBIDDEN' : 'MFA_REQUIRED');
  }
  const flags = flagsOf(current.id);
  if (method === 'GET' && !m[1]) return { status: 200, body: { data: [...flags.values()] } };
  if (method === 'PATCH' && m[1]) {
    const flag = flags.get(m[1]);
    if (!flag) return fail(404, 'NOT_FOUND');
    const rules = body.rules ?? flag.rules;
    const percentage = rules.percentage;
    if (
      Object.keys(rules).some((k) => !RULE_KEYS.includes(k)) ||
      (percentage !== undefined &&
        !(Number.isInteger(percentage) && percentage >= 0 && percentage <= 100))
    ) {
      return fail(400, 'VALIDATION_ERROR', [{ path: 'body.rules', issue: 'invalid' }]);
    }
    Object.assign(flag, {
      enabled: body.enabled ?? flag.enabled,
      rules,
      updatedAt: new Date().toISOString(),
    });
    return { status: 200, body: flag };
  }
  return undefined;
}
