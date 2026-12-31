import { ROLES, ROLES_REQUIRING_MFA, type Role } from '@republica/validation';
import { describe, expect, it } from 'vitest';
import {
  activeRoles,
  ALL_PERMISSIONS,
  organizationPermissions,
  organizationRoles,
  authorize,
  effectivePermissions,
  needsMfa,
  ROLE_PERMISSIONS,
  type Permission,
  type Principal,
  type RoleGrant,
} from './index';

const SANTIAGO = 'region-santiago';
const FOGO = 'region-fogo';
const PRAIA = 'mun-praia';
const SAO_FILIPE = 'mun-sao-filipe';

function principal(roles: (Role | RoleGrant)[], aal: 'aal1' | 'aal2' = 'aal1'): Principal {
  return {
    userId: 'u1',
    sessionId: 's1',
    aal,
    roles: roles.map((r) => (typeof r === 'string' ? { role: r } : r)),
  };
}

describe('catálogo', () => {
  it('todos os 14 papéis têm permissões definidas', () => {
    expect(Object.keys(ROLE_PERMISSIONS).sort()).toEqual([...ROLES].sort());
  });

  it('só referencia permissões do catálogo', () => {
    for (const perms of Object.values(ROLE_PERMISSIONS)) {
      for (const p of perms) expect(ALL_PERMISSIONS).toContain(p);
    }
  });

  it('todos os papéis podem comentar, denunciar e responder a sondagens (participação)', () => {
    for (const role of ROLES) {
      expect(ROLE_PERMISSIONS[role]).toEqual(
        expect.arrayContaining([
          'comment:create',
          'poll:answer',
          'consultation:answer',
          'debate:create',
          'event:register',
          'volunteer:join',
        ]),
      );
    }
  });

  it('qualquer membro cria grupos na Ágora; quem só tem conta não', () => {
    // Ágora global (2026-12-29): qualquer conta cria grupos.
    expect(ROLE_PERMISSIONS.MEMBER).toContain('group:create');
    expect(ROLE_PERMISSIONS.USER).toContain('group:create');
  });

  it.each(['poll:manage', 'consultation:manage', 'event:manage'] as const)(
    'a administração, os editores e a direção de uma organização têm %s (3B.7 e 3B.8)',
    (permission) => {
      const managers = ROLES.filter((role) => ROLE_PERMISSIONS[role].includes(permission));
      expect(managers.sort()).toEqual(['ADMIN', 'EDITOR', 'ORG_ADMIN', 'SUPER_ADMIN']);
    },
  );

  it('as contas são da administração, da tesouraria e da direção de uma organização (3B.9)', () => {
    const managers = ROLES.filter((role) => ROLE_PERMISSIONS[role].includes('finance:manage'));
    expect(managers.sort()).toEqual(['ADMIN', 'FINANCE', 'ORG_ADMIN', 'SUPER_ADMIN']);
  });

  it('os indicadores do Observatório são da administração, dos editores e dos analistas', () => {
    const managers = ROLES.filter((role) => ROLE_PERMISSIONS[role].includes('data:manage'));
    expect(managers.sort()).toEqual(['ADMIN', 'ANALYST', 'EDITOR', 'SUPER_ADMIN']);
  });

  it('todos os utilizadores podem gerir a própria conta', () => {
    for (const role of ROLES) {
      expect(ROLE_PERMISSIONS[role]).toEqual(
        expect.arrayContaining(['self:read', 'self:update', 'self:sessions']),
      );
    }
  });
});

describe('separação de funções (docs/voting.md)', () => {
  const separated: Permission[] = ['election:manage', 'election:trustee', 'identity:review'];

  it.each(['SUPER_ADMIN', 'ADMIN'] as const)(
    '%s não tem funções eleitorais nem de identidade',
    (role) => {
      for (const p of separated) {
        expect(authorize(principal([role], 'aal2'), p)).toEqual({
          allowed: false,
          reason: 'FORBIDDEN',
        });
      }
    },
  );

  it('cada função eleitoral só pertence ao seu papel', () => {
    const owners = (p: Permission) => ROLES.filter((r) => ROLE_PERMISSIONS[r].includes(p));
    expect(owners('election:manage')).toEqual(['ELECTION_COMMISSION']);
    expect(owners('election:trustee')).toEqual(['ELECTION_TRUSTEE']);
    expect(owners('identity:review')).toEqual(['IDENTITY_REVIEWER']);
  });

  it('só SUPER_ADMIN atribui papéis', () => {
    expect(ROLES.filter((r) => ROLE_PERMISSIONS[r].includes('role:assign'))).toEqual([
      'SUPER_ADMIN',
    ]);
  });
});

describe('MFA obrigatório para papéis administrativos', () => {
  it('EDITOR sem MFA: MFA_REQUIRED para publicar', () => {
    expect(authorize(principal(['EDITOR', 'USER']), 'proposal:publish')).toEqual({
      allowed: false,
      reason: 'MFA_REQUIRED',
    });
  });

  it('EDITOR com MFA (aal2): pode publicar', () => {
    expect(authorize(principal(['EDITOR', 'USER'], 'aal2'), 'proposal:publish')).toEqual({
      allowed: true,
    });
  });

  it('EDITOR sem MFA continua a gerir a própria conta (via USER)', () => {
    expect(authorize(principal(['EDITOR', 'USER']), 'self:sessions').allowed).toBe(true);
  });

  it('MEMBER não precisa de MFA para criar propostas', () => {
    expect(authorize(principal(['MEMBER']), 'proposal:create').allowed).toBe(true);
  });

  it('USER sem a permissão: FORBIDDEN (não MFA_REQUIRED)', () => {
    expect(authorize(principal(['USER']), 'proposal:publish')).toEqual({
      allowed: false,
      reason: 'FORBIDDEN',
    });
  });

  it('needsMfa identifica quem deve configurar o segundo fator', () => {
    expect(needsMfa(principal(['USER', 'MEMBER']))).toBe(false);
    for (const role of ROLES_REQUIRING_MFA) expect(needsMfa(principal([role]))).toBe(true);
  });
});

describe('papéis com âmbito territorial', () => {
  const regional = { role: 'REGIONAL_ADMIN', scopeRegionId: SANTIAGO } as const;
  const local = { role: 'LOCAL_COORDINATOR', scopeMunicipalityId: PRAIA } as const;

  it('REGIONAL_ADMIN atua dentro da sua ilha', () => {
    const p = principal([regional], 'aal2');
    expect(authorize(p, 'member:manage', { regionId: SANTIAGO }).allowed).toBe(true);
    expect(authorize(p, 'member:manage', { regionId: FOGO }).allowed).toBe(false);
  });

  it('LOCAL_COORDINATOR atua só no seu concelho, com o segundo fator (3B.8c-4)', () => {
    const p = principal([local], 'aal2');
    expect(authorize(p, 'member:manage', { municipalityId: PRAIA }).allowed).toBe(true);
    expect(authorize(p, 'member:manage', { municipalityId: SAO_FILIPE }).allowed).toBe(false);
    expect(authorize(principal([local]), 'member:manage', { municipalityId: PRAIA })).toEqual({
      allowed: false,
      reason: 'MFA_REQUIRED',
    });
  });

  it('papel com âmbito mas sem âmbito definido não concede nada (falha fechada)', () => {
    const p = principal([{ role: 'LOCAL_COORDINATOR' }]);
    expect(authorize(p, 'member:manage').allowed).toBe(false);
    expect(effectivePermissions(p)).not.toContain('member:manage');
  });
});

describe('effectivePermissions', () => {
  it('acumula papéis e respeita o MFA', () => {
    const withoutMfa = effectivePermissions(principal(['EDITOR', 'MEMBER']));
    expect(withoutMfa).toContain('proposal:create');
    expect(withoutMfa).not.toContain('proposal:publish');
    expect(effectivePermissions(principal(['EDITOR', 'MEMBER'], 'aal2'))).toContain(
      'proposal:publish',
    );
  });

  it('não devolve duplicados e vem ordenado', () => {
    const perms = effectivePermissions(principal(['USER', 'MEMBER', 'VOLUNTEER']));
    expect(perms).toEqual([...new Set(perms)].sort());
  });
});

describe('activeRoles', () => {
  it('papéis administrativos só contam com MFA; de âmbito só com âmbito', () => {
    expect(activeRoles(principal(['ADMIN', 'MEMBER']))).toEqual(['MEMBER']);
    expect(activeRoles(principal(['ADMIN', 'MEMBER'], 'aal2'))).toEqual(['ADMIN', 'MEMBER']);
    expect(activeRoles(principal([{ role: 'LOCAL_COORDINATOR' }]))).toEqual([]);
  });
});

describe('papéis por organização (ADR-019)', () => {
  const PARTIDO_A = 'org-partido-a';
  const PARTIDO_B = 'org-partido-b';
  const editorA = { role: 'EDITOR', scopeOrganizationId: PARTIDO_A } as const;
  const coordA = {
    role: 'LOCAL_COORDINATOR',
    scopeOrganizationId: PARTIDO_A,
    scopeMunicipalityId: PRAIA,
  } as const;

  it('um papel de uma organização só conta nos recursos dela', () => {
    const p = principal([editorA], 'aal2');
    expect(authorize(p, 'post:publish', { organizationId: PARTIDO_A }).allowed).toBe(true);
    expect(authorize(p, 'post:publish', { organizationId: PARTIDO_B }).allowed).toBe(false);
    // Nem nos da plataforma (nem nas rotas que ainda não indicam a organização).
    expect(authorize(p, 'post:publish').allowed).toBe(false);
  });

  it('a equipa da plataforma não entra nas organizações', () => {
    const admin = principal(['ADMIN'], 'aal2');
    expect(authorize(admin, 'member:manage').allowed).toBe(true);
    expect(authorize(admin, 'member:manage', { organizationId: PARTIDO_A }).allowed).toBe(false);
  });

  it('organização e território juntos: o coordenador só no seu concelho e na sua organização', () => {
    const p = principal([coordA], 'aal2');
    const praiaA = { organizationId: PARTIDO_A, municipalityId: PRAIA };
    expect(authorize(p, 'proposal:create', praiaA).allowed).toBe(true);
    expect(
      authorize(p, 'proposal:create', { organizationId: PARTIDO_A, municipalityId: SAO_FILIPE })
        .allowed,
    ).toBe(false);
    expect(
      authorize(p, 'proposal:create', { organizationId: PARTIDO_B, municipalityId: PRAIA }).allowed,
    ).toBe(false);
    // Numa organização, a coordenação só trata das propostas (os filiados são da direção).
    expect(authorize(p, 'member:manage', praiaA).allowed).toBe(false);
    expect(organizationPermissions(p, PARTIDO_A)).not.toContain('member:manage');
    expect(organizationPermissions(p, PARTIDO_A)).toContain('proposal:create');
  });

  it('as permissões e os papéis da plataforma não incluem os das organizações', () => {
    const p = principal(['MEMBER', editorA], 'aal2');
    expect(activeRoles(p)).toEqual(['MEMBER']);
    expect(effectivePermissions(p)).not.toContain('post:publish');
    expect(organizationRoles(p, PARTIDO_A)).toEqual(['EDITOR']);
    expect(organizationPermissions(p, PARTIDO_A)).toContain('post:publish');
    expect(organizationRoles(p, PARTIDO_B)).toEqual([]);
  });

  it('os papéis administrativos de uma organização também pedem MFA', () => {
    const p = principal([editorA]);
    expect(authorize(p, 'post:publish', { organizationId: PARTIDO_A })).toEqual({
      allowed: false,
      reason: 'MFA_REQUIRED',
    });
  });
});
