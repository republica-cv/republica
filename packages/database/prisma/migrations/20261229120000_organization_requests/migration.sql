-- Pedido e verificação das organizações (ADR-019, entrega 3B.4a): quem pediu, o motivo da
-- última decisão e quando foi; a categoria de notificações «organizations»; e a permissão
-- organization:verify (equipa da plataforma).

-- AlterEnum
ALTER TYPE "notification_category" ADD VALUE 'organizations';

-- AlterTable
ALTER TABLE "organizations" ADD COLUMN     "requested_by_id" UUID,
ADD COLUMN     "status_changed_at" TIMESTAMPTZ(3),
ADD COLUMN     "status_reason" VARCHAR(500);

-- CreateIndex
CREATE INDEX "organizations_requested_by_id_status_idx" ON "organizations"("requested_by_id", "status");

-- AddForeignKey
ALTER TABLE "organizations" ADD CONSTRAINT "organizations_requested_by_id_fkey" FOREIGN KEY ("requested_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Dados de referência (o seed volta a sincronizá-los a partir de @republica/auth).
INSERT INTO "permissions" ("key", "description", "created_at", "updated_at")
VALUES ('organization:verify', 'Rever os pedidos das organizações: verificar, recusar, suspender (ADR-019)', now(), now())
ON CONFLICT ("key") DO NOTHING;

INSERT INTO "role_permissions" ("role_key", "permission_key")
SELECT r, 'organization:verify' FROM (VALUES ('SUPER_ADMIN'), ('ADMIN')) AS v(r)
WHERE EXISTS (SELECT 1 FROM "roles" WHERE "key" = r)
ON CONFLICT DO NOTHING;
