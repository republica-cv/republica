-- Sondagens e consultas por organização (ADR-019, 3B.7). Sem organização, são da
-- plataforma: abertas a todos e públicas. As de uma organização escolhem quem responde
-- (filiados, filiados e simpatizantes, ou qualquer conta) e quem as vê (pública ou interna).

-- CreateEnum
CREATE TYPE "poll_visibility" AS ENUM ('public', 'internal');

-- AlterEnum
ALTER TYPE "poll_audience" ADD VALUE 'supporters';

-- AlterTable
ALTER TABLE "consultations" ADD COLUMN     "visibility" "poll_visibility" NOT NULL DEFAULT 'public',
ALTER COLUMN "organization_id" DROP NOT NULL,
ALTER COLUMN "organization_id" DROP DEFAULT;

-- AlterTable
ALTER TABLE "polls" ADD COLUMN     "visibility" "poll_visibility" NOT NULL DEFAULT 'public',
ALTER COLUMN "organization_id" DROP NOT NULL,
ALTER COLUMN "organization_id" DROP DEFAULT;

-- Dados: as abertas a todos passam a ser da plataforma (decisão do fundador, 2026-12-29).
-- As só para membros ficam do Movimento Libertário, e as consultas sobre uma proposta ficam
-- da organização dona da proposta.
UPDATE "polls" SET "organization_id" = NULL WHERE "audience" = 'everyone';
UPDATE "consultations" c SET "organization_id" = p."organization_id"
  FROM "proposals" p WHERE p."id" = c."proposal_id";
UPDATE "consultations" SET "organization_id" = NULL
  WHERE "audience" = 'everyone' AND "proposal_id" IS NULL;

-- As da plataforma: abertas a qualquer conta, públicas e (nas consultas) sem proposta.
ALTER TABLE "polls" ADD CONSTRAINT "polls_platform_check"
  CHECK ("organization_id" IS NOT NULL OR ("audience" = 'everyone' AND "visibility" = 'public'));
ALTER TABLE "consultations" ADD CONSTRAINT "consultations_platform_check"
  CHECK ("organization_id" IS NOT NULL
    OR ("audience" = 'everyone' AND "visibility" = 'public' AND "proposal_id" IS NULL));
