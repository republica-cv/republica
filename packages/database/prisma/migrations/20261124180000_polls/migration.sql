-- CreateEnum
CREATE TYPE "poll_status" AS ENUM ('draft', 'published');

-- CreateEnum
CREATE TYPE "poll_audience" AS ENUM ('everyone', 'members');

-- CreateEnum
CREATE TYPE "poll_results_visibility" AS ENUM ('after_close', 'after_answer');

-- CreateTable
CREATE TABLE "polls" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "question" VARCHAR(200) NOT NULL,
    "description" VARCHAR(1000),
    "status" "poll_status" NOT NULL DEFAULT 'draft',
    "audience" "poll_audience" NOT NULL DEFAULT 'everyone',
    "results_visibility" "poll_results_visibility" NOT NULL DEFAULT 'after_close',
    "max_choices" SMALLINT NOT NULL DEFAULT 1,
    "closes_at" TIMESTAMPTZ(3),
    "author_id" UUID,
    "is_demo" BOOLEAN NOT NULL DEFAULT false,
    "published_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "polls_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "poll_options" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "poll_id" UUID NOT NULL,
    "label" VARCHAR(120) NOT NULL,
    "sort_order" SMALLINT NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "poll_options_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "poll_participations" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "poll_id" UUID NOT NULL,
    "user_id" UUID,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT date_trunc('hour', now()),

    CONSTRAINT "poll_participations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "poll_answers" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "poll_id" UUID NOT NULL,
    "option_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT date_trunc('hour', now()),

    CONSTRAINT "poll_answers_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "polls_status_published_at_idx" ON "polls"("status", "published_at");

-- CreateIndex
CREATE INDEX "polls_status_updated_at_idx" ON "polls"("status", "updated_at");

-- CreateIndex
CREATE INDEX "polls_author_id_idx" ON "polls"("author_id");

-- CreateIndex
CREATE UNIQUE INDEX "poll_options_poll_id_sort_order_key" ON "poll_options"("poll_id", "sort_order");

-- CreateIndex
CREATE UNIQUE INDEX "poll_options_id_poll_id_key" ON "poll_options"("id", "poll_id");

-- CreateIndex
CREATE INDEX "poll_participations_user_id_idx" ON "poll_participations"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "poll_participations_poll_id_user_id_key" ON "poll_participations"("poll_id", "user_id");

-- CreateIndex
CREATE INDEX "poll_answers_poll_id_option_id_idx" ON "poll_answers"("poll_id", "option_id");

-- CreateIndex
CREATE INDEX "poll_answers_option_id_poll_id_idx" ON "poll_answers"("option_id", "poll_id");

-- AddForeignKey
ALTER TABLE "polls" ADD CONSTRAINT "polls_author_id_fkey" FOREIGN KEY ("author_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "poll_options" ADD CONSTRAINT "poll_options_poll_id_fkey" FOREIGN KEY ("poll_id") REFERENCES "polls"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "poll_participations" ADD CONSTRAINT "poll_participations_poll_id_fkey" FOREIGN KEY ("poll_id") REFERENCES "polls"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "poll_participations" ADD CONSTRAINT "poll_participations_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "poll_answers" ADD CONSTRAINT "poll_answers_poll_id_fkey" FOREIGN KEY ("poll_id") REFERENCES "polls"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "poll_answers" ADD CONSTRAINT "poll_answers_option_id_poll_id_fkey" FOREIGN KEY ("option_id", "poll_id") REFERENCES "poll_options"("id", "poll_id") ON DELETE CASCADE ON UPDATE CASCADE;



-- Publicar exige data de fecho depois da abertura; rascunhos podem não a ter ainda.
ALTER TABLE "polls" ADD CONSTRAINT "polls_published_check"
  CHECK (status = 'draft' OR (published_at IS NOT NULL AND closes_at IS NOT NULL AND closes_at > published_at));
ALTER TABLE "polls" ADD CONSTRAINT "polls_question_check" CHECK (length(btrim(question)) > 0);
ALTER TABLE "polls" ADD CONSTRAINT "polls_max_choices_check" CHECK (max_choices BETWEEN 1 AND 10);
ALTER TABLE "poll_options" ADD CONSTRAINT "poll_options_label_check" CHECK (length(btrim(label)) > 0);

-- Separação participação/resposta (docs/voting.md): hora sempre arredondada à hora, para
-- não se poder cruzar "quem participou" com "o que respondeu" pelo instante exato.
ALTER TABLE "poll_participations" ADD CONSTRAINT "poll_participations_hour_check"
  CHECK (created_at = date_trunc('hour', created_at));
ALTER TABLE "poll_answers" ADD CONSTRAINT "poll_answers_hour_check"
  CHECK (created_at = date_trunc('hour', created_at));

-- Como todas as tabelas: só a API lhes acede (docs/security.md).
ALTER TABLE "polls" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "poll_options" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "poll_participations" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "poll_answers" ENABLE ROW LEVEL SECURITY;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON "polls", "poll_options", "poll_participations", "poll_answers" FROM anon, authenticated;
  END IF;
END $$;
