-- Eventos por organização (ADR-019, 3B.8a), como as sondagens e as consultas (3B.7). Sem
-- organização, são da plataforma: abertos a qualquer conta e públicos. Os de uma organização
-- escolhem quem se inscreve (filiados, filiados e simpatizantes, ou qualquer conta) e quem os
-- vê (público ou interno).

-- AlterTable
ALTER TABLE "events" ADD COLUMN     "visibility" "poll_visibility" NOT NULL DEFAULT 'public',
ALTER COLUMN "organization_id" DROP NOT NULL,
ALTER COLUMN "organization_id" DROP DEFAULT;

-- Dados (decisão do fundador, 2026-12-30): os abertos a todos passam a ser da plataforma; os
-- só para membros ficam do Movimento Libertário.
UPDATE "events" SET "organization_id" = NULL WHERE "audience" = 'everyone';

-- Os da plataforma: abertos a qualquer conta e públicos.
ALTER TABLE "events" ADD CONSTRAINT "events_platform_check"
  CHECK ("organization_id" IS NOT NULL OR ("audience" = 'everyone' AND "visibility" = 'public'));
