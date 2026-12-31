-- 3B.8c-4: a coordenação de uma ilha ou de um concelho passa a ser de cada organização (ADR-019).
-- A coordenação que já existia na plataforma ganha o mesmo papel, no mesmo território, no
-- Movimento Libertário (a organização n.º 1). O papel da plataforma fica, por agora, para os
-- núcleos e o voluntariado (ainda da plataforma). Só dados: o esquema não muda.
INSERT INTO "user_roles" (
  "user_id",
  "role_key",
  "scope_region_id",
  "scope_municipality_id",
  "scope_organization_id",
  "granted_by_id",
  "updated_at"
)
SELECT
  r."user_id",
  r."role_key",
  r."scope_region_id",
  r."scope_municipality_id",
  o."id",
  r."granted_by_id",
  CURRENT_TIMESTAMP
FROM "user_roles" r
JOIN "organizations" o ON o."id" = '00000000-0000-4000-9000-000000000001'::uuid
WHERE r."role_key" IN ('REGIONAL_ADMIN', 'LOCAL_COORDINATOR')
  AND r."scope_organization_id" IS NULL
  AND r."revoked_at" IS NULL
  AND (r."scope_region_id" IS NOT NULL OR r."scope_municipality_id" IS NOT NULL)
  AND NOT EXISTS (
    SELECT 1
    FROM "user_roles" x
    WHERE x."user_id" = r."user_id"
      AND x."role_key" = r."role_key"
      AND x."scope_organization_id" = o."id"
      AND x."revoked_at" IS NULL
      AND x."scope_region_id" IS NOT DISTINCT FROM r."scope_region_id"
      AND x."scope_municipality_id" IS NOT DISTINCT FROM r."scope_municipality_id"
  );
