-- Papel ORG_ADMIN e permissão organization:manage (ADR-019, entrega 3B.3a). Dados de
-- referência: o seed volta a sincronizá-los a partir de @republica/auth, mas assim existem
-- em qualquer ambiente logo depois do deploy (user_roles refere roles).

INSERT INTO "roles" ("key", "description", "requires_mfa", "created_at", "updated_at")
VALUES ('ORG_ADMIN', 'Direção de uma organização: perfil, equipa e adesões (ADR-019)', true, now(), now())
ON CONFLICT ("key") DO NOTHING;

INSERT INTO "permissions" ("key", "description", "created_at", "updated_at")
VALUES ('organization:manage', 'Gerir o perfil e a equipa de uma organização (ADR-019)', now(), now())
ON CONFLICT ("key") DO NOTHING;

-- As mesmas permissões de ROLE_PERMISSIONS (a administração da plataforma também a tem, mas
-- os papéis sem organização não contam nas organizações).
INSERT INTO "role_permissions" ("role_key", "permission_key")
SELECT r, p FROM (VALUES
  ('ORG_ADMIN', 'self:read'), ('ORG_ADMIN', 'self:update'), ('ORG_ADMIN', 'self:sessions'),
  ('ORG_ADMIN', 'comment:create'), ('ORG_ADMIN', 'poll:answer'), ('ORG_ADMIN', 'consultation:answer'),
  ('ORG_ADMIN', 'debate:create'), ('ORG_ADMIN', 'event:register'), ('ORG_ADMIN', 'volunteer:join'),
  ('ORG_ADMIN', 'organization:manage'), ('ORG_ADMIN', 'member:manage'),
  ('SUPER_ADMIN', 'organization:manage'), ('ADMIN', 'organization:manage')
) AS v(r, p)
WHERE EXISTS (SELECT 1 FROM "roles" WHERE "key" = r)
  AND EXISTS (SELECT 1 FROM "permissions" WHERE "key" = p)
ON CONFLICT DO NOTHING;
