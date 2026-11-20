/** Âmbito de quem gere membros (a integração com a BD está em membership.integration.test.ts). */
import type { Principal } from '@republica/auth';
import { describe, expect, it } from 'vitest';
import { manageScope } from './routes/v1/membership.ts';

const principal = (roles: Principal['roles'], aal: 'aal1' | 'aal2' = 'aal2'): Principal => ({
  userId: 'u',
  sessionId: 's',
  aal,
  roles,
});

describe('manageScope', () => {
  it('administração nacional: todos os pedidos', () => {
    expect(manageScope(principal([{ role: 'ADMIN' }]))).toEqual({});
  });

  it('coordenador e admin regional: só o seu concelho ou a sua ilha', () => {
    expect(
      manageScope(
        principal([
          { role: 'LOCAL_COORDINATOR', scopeMunicipalityId: 'praia' },
          { role: 'REGIONAL_ADMIN', scopeRegionId: 'sal' },
        ]),
      ),
    ).toEqual({
      OR: [{ municipalityId: { in: ['praia'] } }, { municipality: { regionId: { in: ['sal'] } } }],
    });
  });

  it('sem a permissão, sem MFA ou papel com âmbito sem âmbito: nada (falha fechada)', () => {
    expect(manageScope(principal([{ role: 'MEMBER' }]))).toBeNull();
    expect(manageScope(principal([{ role: 'ADMIN' }], 'aal1'))).toBeNull();
    expect(manageScope(principal([{ role: 'LOCAL_COORDINATOR' }]))).toBeNull();
  });
});
