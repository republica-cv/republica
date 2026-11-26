-- CreateEnum
CREATE TYPE "volunteer_area" AS ENUM ('communication', 'design', 'technology', 'research', 'legal', 'events', 'audiovisual', 'organization', 'translation', 'education', 'community');

-- CreateEnum
CREATE TYPE "volunteer_availability" AS ENUM ('weekday_daytime', 'weekday_evening', 'weekend');

-- CreateEnum
CREATE TYPE "volunteer_opportunity_status" AS ENUM ('draft', 'open', 'closed');

-- CreateEnum
CREATE TYPE "volunteer_application_status" AS ENUM ('pending', 'accepted', 'declined');

-- AlterEnum
ALTER TYPE "notification_category" ADD VALUE 'volunteering';

-- CreateTable
CREATE TABLE "volunteers" (
    "user_id" UUID NOT NULL,
    "areas" "volunteer_area"[],
    "skills" TEXT[],
    "availability" "volunteer_availability"[],
    "remote" BOOLEAN NOT NULL DEFAULT false,
    "municipality_id" UUID,
    "diaspora_country" CHAR(2),
    "note" VARCHAR(500),
    "suggestions" BOOLEAN NOT NULL DEFAULT true,
    "is_demo" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "volunteers_pkey" PRIMARY KEY ("user_id")
);

-- CreateTable
CREATE TABLE "volunteer_opportunities" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "slug" VARCHAR(120) NOT NULL,
    "title" VARCHAR(200) NOT NULL,
    "description" VARCHAR(4000) NOT NULL,
    "areas" "volunteer_area"[],
    "skills" TEXT[],
    "availability" "volunteer_availability"[],
    "remote" BOOLEAN NOT NULL DEFAULT false,
    "municipality_id" UUID,
    "spots" INTEGER,
    "starts_on" DATE,
    "ends_on" DATE,
    "status" "volunteer_opportunity_status" NOT NULL DEFAULT 'draft',
    "created_by_id" UUID,
    "notified_at" TIMESTAMPTZ(3),
    "is_demo" BOOLEAN NOT NULL DEFAULT false,
    "published_at" TIMESTAMPTZ(3),
    "closed_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "volunteer_opportunities_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "volunteer_applications" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "opportunity_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "status" "volunteer_application_status" NOT NULL DEFAULT 'pending',
    "message" VARCHAR(500),
    "consent_at" TIMESTAMPTZ(3) NOT NULL,
    "decided_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "volunteer_applications_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "volunteers_municipality_id_idx" ON "volunteers"("municipality_id");

-- CreateIndex
CREATE UNIQUE INDEX "volunteer_opportunities_slug_key" ON "volunteer_opportunities"("slug");

-- CreateIndex
CREATE INDEX "volunteer_opportunities_status_published_at_idx" ON "volunteer_opportunities"("status", "published_at");

-- CreateIndex
CREATE INDEX "volunteer_opportunities_status_updated_at_idx" ON "volunteer_opportunities"("status", "updated_at");

-- CreateIndex
CREATE INDEX "volunteer_opportunities_municipality_id_idx" ON "volunteer_opportunities"("municipality_id");

-- CreateIndex
CREATE INDEX "volunteer_opportunities_created_by_id_idx" ON "volunteer_opportunities"("created_by_id");

-- CreateIndex
CREATE INDEX "volunteer_applications_user_id_idx" ON "volunteer_applications"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "volunteer_applications_opportunity_id_user_id_key" ON "volunteer_applications"("opportunity_id", "user_id");

-- AddForeignKey
ALTER TABLE "volunteers" ADD CONSTRAINT "volunteers_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "volunteers" ADD CONSTRAINT "volunteers_municipality_id_fkey" FOREIGN KEY ("municipality_id") REFERENCES "municipalities"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "volunteer_opportunities" ADD CONSTRAINT "volunteer_opportunities_municipality_id_fkey" FOREIGN KEY ("municipality_id") REFERENCES "municipalities"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "volunteer_opportunities" ADD CONSTRAINT "volunteer_opportunities_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "volunteer_applications" ADD CONSTRAINT "volunteer_applications_opportunity_id_fkey" FOREIGN KEY ("opportunity_id") REFERENCES "volunteer_opportunities"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "volunteer_applications" ADD CONSTRAINT "volunteer_applications_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- Coerência: título e descrição não vazios, lugares positivos, datas por ordem, até 10
-- competências, e o voluntário num concelho ou num país da diáspora (nunca os dois).
ALTER TABLE "volunteer_opportunities" ADD CONSTRAINT "volunteer_opportunities_text_check"
  CHECK (length(btrim("title")) > 0 AND length(btrim("description")) > 0);
ALTER TABLE "volunteer_opportunities" ADD CONSTRAINT "volunteer_opportunities_spots_check"
  CHECK ("spots" IS NULL OR "spots" > 0);
ALTER TABLE "volunteer_opportunities" ADD CONSTRAINT "volunteer_opportunities_dates_check"
  CHECK ("starts_on" IS NULL OR "ends_on" IS NULL OR "ends_on" >= "starts_on");
ALTER TABLE "volunteer_opportunities" ADD CONSTRAINT "volunteer_opportunities_skills_check"
  CHECK (cardinality("skills") <= 10);
ALTER TABLE "volunteers" ADD CONSTRAINT "volunteers_skills_check" CHECK (cardinality("skills") <= 10);
ALTER TABLE "volunteers" ADD CONSTRAINT "volunteers_place_check"
  CHECK (num_nonnulls("municipality_id", "diaspora_country") <= 1);

-- Como todas as tabelas: só a API lhes acede (docs/security.md).
ALTER TABLE "volunteers" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "volunteer_opportunities" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "volunteer_applications" ENABLE ROW LEVEL SECURITY;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON "volunteers", "volunteer_opportunities", "volunteer_applications" FROM anon, authenticated;
  END IF;
END $$;
