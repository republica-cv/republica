/**
 * Imitação mínima do Supabase Auth (GoTrue) e das rotas /api/v1/me para os E2E:
 * login por password, TOTP, recuperação de password e sessões. Sem criptografia:
 * os tokens têm o formato JWT só para o cliente os conseguir ler (aal, exp).
 *
 * Contas (password "e2e-password-123", código TOTP válido "123456"):
 * - membro@e2e.test: sem MFA;
 * - editor@e2e.test: papel EDITOR com segundo fator já ativo;
 * - admin.novo@e2e.test: papel ADMIN sem segundo fator (cada login recomeça sem fator);
 * - admin@e2e.test: papel ADMIN com segundo fator já ativo (gere as feature flags);
 * - tesouraria@e2e.test: papel FINANCE com segundo fator já ativo (Transparência, 3.2c);
 * - coordenacao@e2e.test: papel REGIONAL_ADMIN da ilha de Santiago, com segundo fator já
 *   ativo (Território, 3.3c);
 * - direcao@e2e.test: sem papéis na plataforma; direção de um partido DEMO e edição numa
 *   associação DEMO (painel das organizações, 3B.3b), com segundo fator já ativo.
 *
 * Registo (ADR-016): POST /api/v1/auth/register cria uma conta por confirmar e põe o
 * "email" numa caixa de saída simulada (GET /__e2e/outbox?to=…); a ligação confirma-se
 * com POST /auth/v1/verify e a conta passa a entrar com a password que escolheu.
 */
import { randomUUID } from 'node:crypto';

const E2E_PASSWORD = 'e2e-password-123';
const VALID_CODE = '123456';
const RECOVERY_CODE = 'e2e-recovery';
const now = () => new Date().toISOString();

const users = new Map(
  [
    { email: 'membro@e2e.test', name: '[DEMO] Membro E2E', role: 'MEMBER', mfaRequired: false },
    { email: 'editor@e2e.test', name: '[DEMO] Editor E2E', role: 'EDITOR', mfaRequired: true },
    { email: 'admin.novo@e2e.test', name: '[DEMO] Admin E2E', role: 'ADMIN', mfaRequired: true },
    {
      email: 'admin@e2e.test',
      name: '[DEMO] Admin MFA E2E',
      role: 'ADMIN',
      mfaRequired: true,
      hasFactor: true,
    },
    {
      email: 'tesouraria@e2e.test',
      name: '[DEMO] Tesouraria E2E',
      role: 'FINANCE',
      mfaRequired: true,
      hasFactor: true,
    },
    {
      email: 'coordenacao@e2e.test',
      name: '[DEMO] Coordenação de Santiago E2E',
      role: 'REGIONAL_ADMIN',
      scopeRegion: 'santiago',
      mfaRequired: true,
      hasFactor: true,
    },
    // Os papéis nas organizações pedem o segundo fator (mfa.required), como na API.
    {
      email: 'direcao@e2e.test',
      name: '[DEMO] Direção E2E',
      role: 'USER',
      mfaRequired: true,
      hasFactor: true,
    },
  ].map((u, i) => [
    u.email,
    {
      ...u,
      id: `00000000-0000-4000-9000-${String(300 + i).padStart(12, '0')}`,
      factors:
        u.role === 'EDITOR' || u.hasFactor
          ? [
              {
                id: randomUUID(),
                factor_type: 'totp',
                status: 'verified',
                created_at: now(),
                updated_at: now(),
              },
            ]
          : [],
    },
  ]),
);

/** Contas por confirmar: token → { email, name }. Emails "enviados": endereço → [mensagens]. */
const pending = new Map();
const outbox = new Map();

/** Registo como a API real: resposta sempre igual; email de confirmação ou "já tem conta". */
export function handleRegister(method, pathname, body) {
  if (pathname !== '/api/v1/auth/register' || method !== 'POST') return undefined;
  const email = String(body.email ?? '')
    .trim()
    .toLowerCase();
  const name = String(body.displayName ?? '').trim();
  if (!/^\S+@\S+\.\S+$/.test(email) || name.length < 2 || body.acceptTerms !== true) {
    return {
      status: 400,
      body: { error: { code: 'VALIDATION_ERROR', message: 'x', details: [], requestId: 'e2e' } },
    };
  }
  const sent = outbox.get(email) ?? [];
  outbox.set(email, sent);
  if (users.has(email)) {
    sent.push({ kind: 'exists' });
  } else {
    for (const [token, entry] of pending) if (entry.email === email) pending.delete(token);
    const token = randomUUID();
    pending.set(token, { email, name });
    sent.push({ kind: 'confirm', token });
  }
  return { status: 202, body: { status: 'check_email' } };
}

/** Conta com este email (painel das organizações: dar um papel), ou null. */
export function accountByEmail(email) {
  const user = users.get(String(email).trim().toLowerCase());
  return user ? { id: user.id, name: user.name } : null;
}

/** Ligações de uso único da recuperação de password: token → email. */
const linkTokens = new Map();

/**
 * Recuperar a password (como a API real): resposta sempre igual; com conta, um "email" com
 * a ligação de uso único na caixa de saída simulada.
 */
export function handlePasswordReset(method, pathname, body) {
  if (pathname !== '/api/v1/auth/password-reset' || method !== 'POST') return undefined;
  const email = String(body.email ?? '')
    .trim()
    .toLowerCase();
  if (!/^\S+@\S+\.\S+$/.test(email)) {
    return {
      status: 400,
      body: { error: { code: 'VALIDATION_ERROR', message: 'x', details: [], requestId: 'e2e' } },
    };
  }
  if (users.has(email)) {
    const token = randomUUID();
    linkTokens.set(token, email);
    const sent = outbox.get(email) ?? [];
    outbox.set(email, sent);
    sent.push({ kind: 'recover', token });
  }
  return { status: 202, body: { status: 'check_email' } };
}

/** Último email "enviado" para um endereço (só nos testes). */
export const lastEmail = (to) => outbox.get(String(to).toLowerCase())?.at(-1) ?? null;

/** Sessões: id → { email, aal, userAgent, revoked }. Tokens de refresh → id. */
const sessions = new Map();
const refreshTokens = new Map();

const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const decode = (token) => {
  try {
    return JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString());
  } catch {
    return null;
  }
};

function publicUser(user) {
  return {
    id: user.id,
    aud: 'authenticated',
    role: 'authenticated',
    email: user.email,
    email_confirmed_at: now(),
    app_metadata: { provider: 'email', providers: ['email'] },
    user_metadata: {},
    identities: [],
    created_at: now(),
    updated_at: now(),
    factors: user.factors,
  };
}

function issue(sessionId) {
  const session = sessions.get(sessionId);
  const user = users.get(session.email);
  const iat = Math.floor(Date.now() / 1000);
  const access = [
    b64({ alg: 'HS256', typ: 'JWT' }),
    b64({
      sub: user.id,
      email: user.email,
      role: 'authenticated',
      aud: 'authenticated',
      session_id: sessionId,
      aal: session.aal,
      amr: [{ method: session.aal === 'aal2' ? 'totp' : 'password', timestamp: iat }],
      iat,
      exp: iat + 3600,
    }),
    'e2e',
  ].join('.');
  const refresh = randomUUID();
  refreshTokens.set(refresh, sessionId);
  return {
    access_token: access,
    token_type: 'bearer',
    expires_in: 3600,
    expires_at: iat + 3600,
    refresh_token: refresh,
    user: publicUser(user),
  };
}

function startSession(email, userAgent) {
  const id = randomUUID();
  sessions.set(id, { email, aal: 'aal1', userAgent, createdAt: now(), revoked: false });
  return issue(id);
}

/** Sessão válida a partir do header Authorization (como a API real: revogação imediata). */
export function sessionOf(headers) {
  const token = (headers.authorization ?? '').replace(/^Bearer /, '');
  const claims = decode(token);
  const session = claims && sessions.get(claims.session_id);
  if (!session || session.revoked || claims.exp * 1000 < Date.now()) return null;
  return { id: claims.session_id, session, user: users.get(session.email) };
}

const fail = (status, code, msg = code) => ({
  status,
  body: { code: status, error_code: code, msg },
});

/** Rotas /auth/v1/* (GoTrue). Devolve { status, body } ou undefined. */
export function handleAuth(method, pathname, searchParams, headers, body) {
  if (!pathname.startsWith('/auth/v1/')) return undefined;
  const path = pathname.slice('/auth/v1'.length);

  if (method === 'POST' && path === '/token') {
    const grant = searchParams.get('grant_type');
    if (grant === 'password') {
      const user = users.get(String(body.email ?? '').toLowerCase());
      if (!user || body.password !== (user.password ?? E2E_PASSWORD)) {
        return fail(400, 'invalid_credentials', 'Invalid login credentials');
      }
      // A conta "nova" recomeça sempre sem segundo fator (testes repetíveis).
      if (user.role === 'ADMIN' && !user.hasFactor) user.factors = [];
      return { status: 200, body: startSession(user.email, headers['user-agent'] ?? null) };
    }
    if (grant === 'refresh_token') {
      const id = refreshTokens.get(body.refresh_token);
      if (!id || sessions.get(id)?.revoked) return fail(400, 'refresh_token_not_found');
      return { status: 200, body: issue(id) };
    }
    if (grant === 'pkce') {
      if (body.auth_code !== RECOVERY_CODE) return fail(400, 'flow_state_not_found');
      return { status: 200, body: startSession('membro@e2e.test', headers['user-agent'] ?? null) };
    }
  }

  if (method === 'POST' && path === '/recover') return { status: 200, body: {} };

  // Confirmação do email de uma conta nova (verifyOtp com o token da ligação).
  if (method === 'POST' && path === '/verify') {
    // Ligação de uso único (recuperação de password): abre a sessão da conta.
    if (body.type === 'magiclink') {
      const email = linkTokens.get(body.token_hash);
      if (!email) return fail(403, 'otp_expired', 'Email link is invalid or has expired');
      linkTokens.delete(body.token_hash);
      return { status: 200, body: startSession(email, headers['user-agent'] ?? null) };
    }
    const entry = body.type === 'signup' && pending.get(body.token_hash);
    if (!entry) return fail(403, 'otp_expired', 'Email link is invalid or has expired');
    pending.delete(body.token_hash);
    users.set(entry.email, {
      email: entry.email,
      name: entry.name,
      role: 'USER',
      mfaRequired: false,
      registered: true,
      id: randomUUID(),
      factors: [],
    });
    return { status: 200, body: startSession(entry.email, headers['user-agent'] ?? null) };
  }

  const current = sessionOf(headers);
  if (!current) return fail(401, 'session_not_found', 'Session not found');
  const { user } = current;

  if (method === 'GET' && path === '/user') return { status: 200, body: publicUser(user) };
  if (method === 'PUT' && path === '/user') {
    if (typeof body.password === 'string' && body.password.length < 10) {
      return fail(422, 'weak_password');
    }
    // Só as contas criadas nos testes guardam a password (as do seed usam a comum).
    if (user.registered && typeof body.password === 'string') user.password = body.password;
    return { status: 200, body: publicUser(user) };
  }
  if (method === 'POST' && path === '/logout') {
    current.session.revoked = true;
    return { status: 204, body: null };
  }

  if (method === 'POST' && path === '/factors') {
    const factor = {
      id: randomUUID(),
      factor_type: 'totp',
      status: 'unverified',
      created_at: now(),
      updated_at: now(),
    };
    user.factors.push(factor);
    const svg =
      '<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"><rect width="10" height="10"/></svg>';
    return {
      status: 200,
      body: {
        id: factor.id,
        type: 'totp',
        totp: {
          qr_code: `data:image/svg+xml;utf-8,${svg}`,
          secret: 'E2EDEMOSECRET234',
          uri: 'otpauth://totp/REPUBLICA:e2e?secret=E2EDEMOSECRET234',
        },
      },
    };
  }
  const factorPath = new RegExp('^/factors/([0-9a-f-]+)(/challenge|/verify)?' + '$').exec(path);
  if (factorPath) {
    const factor = user.factors.find((f) => f.id === factorPath[1]);
    if (!factor) return fail(404, 'mfa_factor_not_found');
    if (method === 'DELETE' && !factorPath[2]) {
      user.factors = user.factors.filter((f) => f !== factor);
      return { status: 200, body: { id: factor.id } };
    }
    if (method === 'POST' && factorPath[2] === '/challenge') {
      const expires = Math.floor(Date.now() / 1000) + 300;
      return { status: 200, body: { id: randomUUID(), type: 'totp', expires_at: expires } };
    }
    if (method === 'POST' && factorPath[2] === '/verify') {
      if (body.code !== VALID_CODE)
        return fail(422, 'mfa_verification_failed', 'Invalid TOTP code');
      factor.status = 'verified';
      current.session.aal = 'aal2';
      return { status: 200, body: issue(current.id) };
    }
  }
  return fail(404, 'not_found');
}

/**
 * Permissões efetivas (como a API real): papéis administrativos só contam com MFA (aal2).
 */
const EDITORIAL = [
  'proposal:create',
  'proposal:edit',
  'proposal:publish',
  'post:create',
  'post:edit',
  'post:publish',
  'document:create',
  'document:edit',
  'document:publish',
];
export function permissionsOf(user, session) {
  const self = ['self:read', 'self:sessions', 'self:update'];
  if (user.role === 'MEMBER') return [...self, 'proposal:create', 'group:create'];
  // Ágora global: qualquer conta cria grupos.
  if (user.role === 'USER') return [...self, 'group:create'];
  if (session.aal !== 'aal2') return self;
  if (user.role === 'FINANCE') return [...self, 'finance:manage'];
  if (user.role === 'REGIONAL_ADMIN') {
    return [...self, 'proposal:create', 'member:manage', 'volunteer:manage', 'territory:manage'];
  }
  return user.role === 'ADMIN'
    ? [
        ...self,
        ...EDITORIAL,
        'feature_flag:manage',
        'member:manage',
        'comment:moderate',
        'user:manage',
        'poll:manage',
        'consultation:manage',
        'group:create',
        'event:manage',
        'volunteer:manage',
        'data:manage',
        'finance:manage',
        'territory:manage',
        'organization:verify',
      ]
    : [...self, ...EDITORIAL, 'poll:manage', 'consultation:manage', 'event:manage', 'data:manage'];
}

/** Rotas /api/v1/me* da API, com a mesma regra da real: token + sessão ativa. */
export function handleMe(method, pathname, headers) {
  if (!pathname.startsWith('/api/v1/me')) return undefined;
  const current = sessionOf(headers);
  if (!current) {
    return {
      status: 401,
      body: { error: { code: 'UNAUTHORIZED', message: 'x', details: [], requestId: 'e2e' } },
    };
  }
  const { user, session } = current;

  if (method === 'GET' && pathname === '/api/v1/me') {
    return {
      status: 200,
      body: {
        id: user.id,
        profile: { displayName: user.name, bio: null, municipality: null },
        roles: [
          { role: user.role, scopeRegion: user.scopeRegion ?? null, scopeMunicipality: null },
        ],
        permissions: permissionsOf(user, session),
        mfa: { required: user.mfaRequired, aal: session.aal },
        preferences: { locale: 'pt-PT', theme: 'system', reducedMotion: false, fontScale: 1 },
      },
    };
  }

  const mine = [...sessions.entries()].filter(([, s]) => s.email === user.email && !s.revoked);
  if (method === 'GET' && pathname === '/api/v1/me/sessions') {
    return {
      status: 200,
      body: {
        data: mine.map(([id, s]) => ({
          id,
          current: id === current.id,
          createdAt: s.createdAt,
          lastActiveAt: s.createdAt,
          userAgent: s.userAgent,
          aal: s.aal,
          device: null,
        })),
      },
    };
  }
  const revoke = new RegExp('^/api/v1/me/sessions/([0-9a-f-]+)' + '$').exec(pathname);
  if (method === 'DELETE' && revoke) {
    const target = sessions.get(revoke[1]);
    if (!target || target.email !== user.email) return { status: 404, body: null };
    target.revoked = true;
    return { status: 204, body: null };
  }
  if (method === 'POST' && pathname === '/api/v1/me/sessions/revoke-others') {
    let revoked = 0;
    for (const [id, s] of mine) {
      if (id !== current.id) {
        s.revoked = true;
        revoked++;
      }
    }
    return { status: 200, body: { revoked } };
  }
  return undefined;
}
