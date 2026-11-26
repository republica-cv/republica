-- CreateEnum
CREATE TYPE "event_status" AS ENUM ('draft', 'published', 'cancelled');

-- CreateEnum
CREATE TYPE "event_format" AS ENUM ('in_person', 'online', 'hybrid');

-- AlterEnum
ALTER TYPE "notification_category" ADD VALUE 'events';

-- CreateTable
CREATE TABLE "events" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "slug" VARCHAR(120) NOT NULL,
    "title" VARCHAR(200) NOT NULL,
    "summary" VARCHAR(300),
    "description" VARCHAR(8000),
    "format" "event_format" NOT NULL DEFAULT 'in_person',
    "starts_at" TIMESTAMPTZ(3) NOT NULL,
    "ends_at" TIMESTAMPTZ(3) NOT NULL,
    "time_zone" VARCHAR(60) NOT NULL DEFAULT 'Atlantic/Cape_Verde',
    "venue" VARCHAR(200),
    "address" VARCHAR(300),
    "municipality_id" UUID,
    "stream_url" VARCHAR(500),
    "capacity" INTEGER,
    "audience" "poll_audience" NOT NULL DEFAULT 'everyone',
    "registration_closes_at" TIMESTAMPTZ(3),
    "status" "event_status" NOT NULL DEFAULT 'draft',
    "cancel_reason" VARCHAR(500),
    "author_id" UUID,
    "is_demo" BOOLEAN NOT NULL DEFAULT false,
    "published_at" TIMESTAMPTZ(3),
    "cancelled_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "event_registrations" (
    "event_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "event_registrations_pkey" PRIMARY KEY ("event_id","user_id")
);

-- CreateIndex
CREATE UNIQUE INDEX "events_slug_key" ON "events"("slug");

-- CreateIndex
CREATE INDEX "events_status_starts_at_idx" ON "events"("status", "starts_at");

-- CreateIndex
CREATE INDEX "events_status_updated_at_idx" ON "events"("status", "updated_at");

-- CreateIndex
CREATE INDEX "events_municipality_id_idx" ON "events"("municipality_id");

-- CreateIndex
CREATE INDEX "events_author_id_idx" ON "events"("author_id");

-- CreateIndex
CREATE INDEX "event_registrations_user_id_created_at_idx" ON "event_registrations"("user_id", "created_at");

-- AddForeignKey
ALTER TABLE "events" ADD CONSTRAINT "events_municipality_id_fkey" FOREIGN KEY ("municipality_id") REFERENCES "municipalities"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "events" ADD CONSTRAINT "events_author_id_fkey" FOREIGN KEY ("author_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "event_registrations" ADD CONSTRAINT "event_registrations_event_id_fkey" FOREIGN KEY ("event_id") REFERENCES "events"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "event_registrations" ADD CONSTRAINT "event_registrations_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- Coerência do evento: termina depois de começar, lugares positivos, transmissão só https,
-- título não vazio e cancelamento sempre com motivo e hora.
ALTER TABLE "events" ADD CONSTRAINT "events_time_check" CHECK ("ends_at" > "starts_at");
ALTER TABLE "events" ADD CONSTRAINT "events_capacity_check"
  CHECK ("capacity" IS NULL OR "capacity" > 0);
ALTER TABLE "events" ADD CONSTRAINT "events_stream_url_check"
  CHECK ("stream_url" IS NULL OR "stream_url" LIKE 'https://%');
ALTER TABLE "events" ADD CONSTRAINT "events_title_check" CHECK (length(btrim("title")) > 0);
ALTER TABLE "events" ADD CONSTRAINT "events_cancel_check"
  CHECK ("status" <> 'cancelled' OR ("cancelled_at" IS NOT NULL AND "cancel_reason" IS NOT NULL));

-- Como todas as tabelas: só a API lhes acede (docs/security.md).
ALTER TABLE "events" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "event_registrations" ENABLE ROW LEVEL SECURITY;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON "events", "event_registrations" FROM anon, authenticated;
  END IF;
END $$;
