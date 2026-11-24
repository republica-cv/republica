-- CreateEnum
CREATE TYPE "consultation_question_kind" AS ENUM ('single_choice', 'multiple_choice', 'scale', 'text');

-- CreateEnum
CREATE TYPE "consultation_scope" AS ENUM ('national', 'island', 'municipality', 'diaspora');

-- CreateTable
CREATE TABLE "consultations" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "title" VARCHAR(200) NOT NULL,
    "description" VARCHAR(4000),
    "proposal_id" UUID,
    "status" "poll_status" NOT NULL DEFAULT 'draft',
    "audience" "poll_audience" NOT NULL DEFAULT 'everyone',
    "scope" "consultation_scope" NOT NULL DEFAULT 'national',
    "scope_region_id" UUID,
    "scope_municipality_id" UUID,
    "results_visibility" "poll_results_visibility" NOT NULL DEFAULT 'after_close',
    "closes_at" TIMESTAMPTZ(3),
    "author_id" UUID,
    "is_demo" BOOLEAN NOT NULL DEFAULT false,
    "published_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "consultations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "consultation_questions" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "consultation_id" UUID NOT NULL,
    "kind" "consultation_question_kind" NOT NULL,
    "prompt" VARCHAR(300) NOT NULL,
    "required" BOOLEAN NOT NULL DEFAULT true,
    "max_choices" SMALLINT NOT NULL DEFAULT 1,
    "scale_min_label" VARCHAR(60),
    "scale_max_label" VARCHAR(60),
    "sort_order" SMALLINT NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "consultation_questions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "consultation_options" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "question_id" UUID NOT NULL,
    "label" VARCHAR(120) NOT NULL,
    "sort_order" SMALLINT NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "consultation_options_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "consultation_participations" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "consultation_id" UUID NOT NULL,
    "user_id" UUID,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT date_trunc('hour'::text, now()),

    CONSTRAINT "consultation_participations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "consultation_answers" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "consultation_id" UUID NOT NULL,
    "question_id" UUID NOT NULL,
    "option_id" UUID,
    "scale_value" SMALLINT,
    "text" VARCHAR(1000),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT date_trunc('hour'::text, now()),

    CONSTRAINT "consultation_answers_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "consultations_status_published_at_idx" ON "consultations"("status", "published_at");

-- CreateIndex
CREATE INDEX "consultations_status_updated_at_idx" ON "consultations"("status", "updated_at");

-- CreateIndex
CREATE INDEX "consultations_proposal_id_idx" ON "consultations"("proposal_id");

-- CreateIndex
CREATE INDEX "consultations_author_id_idx" ON "consultations"("author_id");

-- CreateIndex
CREATE INDEX "consultations_scope_region_id_idx" ON "consultations"("scope_region_id");

-- CreateIndex
CREATE INDEX "consultations_scope_municipality_id_idx" ON "consultations"("scope_municipality_id");

-- CreateIndex
CREATE UNIQUE INDEX "consultation_questions_consultation_id_sort_order_key" ON "consultation_questions"("consultation_id", "sort_order");

-- CreateIndex
CREATE UNIQUE INDEX "consultation_questions_id_consultation_id_key" ON "consultation_questions"("id", "consultation_id");

-- CreateIndex
CREATE UNIQUE INDEX "consultation_options_question_id_sort_order_key" ON "consultation_options"("question_id", "sort_order");

-- CreateIndex
CREATE UNIQUE INDEX "consultation_options_id_question_id_key" ON "consultation_options"("id", "question_id");

-- CreateIndex
CREATE INDEX "consultation_participations_user_id_idx" ON "consultation_participations"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "consultation_participations_consultation_id_user_id_key" ON "consultation_participations"("consultation_id", "user_id");

-- CreateIndex
CREATE INDEX "consultation_answers_consultation_id_question_id_idx" ON "consultation_answers"("consultation_id", "question_id");

-- CreateIndex
CREATE INDEX "consultation_answers_question_id_consultation_id_idx" ON "consultation_answers"("question_id", "consultation_id");

-- CreateIndex
CREATE INDEX "consultation_answers_option_id_question_id_idx" ON "consultation_answers"("option_id", "question_id");

-- AddForeignKey
ALTER TABLE "consultations" ADD CONSTRAINT "consultations_proposal_id_fkey" FOREIGN KEY ("proposal_id") REFERENCES "proposals"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "consultations" ADD CONSTRAINT "consultations_scope_region_id_fkey" FOREIGN KEY ("scope_region_id") REFERENCES "regions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "consultations" ADD CONSTRAINT "consultations_scope_municipality_id_fkey" FOREIGN KEY ("scope_municipality_id") REFERENCES "municipalities"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "consultations" ADD CONSTRAINT "consultations_author_id_fkey" FOREIGN KEY ("author_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "consultation_questions" ADD CONSTRAINT "consultation_questions_consultation_id_fkey" FOREIGN KEY ("consultation_id") REFERENCES "consultations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "consultation_options" ADD CONSTRAINT "consultation_options_question_id_fkey" FOREIGN KEY ("question_id") REFERENCES "consultation_questions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "consultation_participations" ADD CONSTRAINT "consultation_participations_consultation_id_fkey" FOREIGN KEY ("consultation_id") REFERENCES "consultations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "consultation_participations" ADD CONSTRAINT "consultation_participations_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "consultation_answers" ADD CONSTRAINT "consultation_answers_consultation_id_fkey" FOREIGN KEY ("consultation_id") REFERENCES "consultations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "consultation_answers" ADD CONSTRAINT "consultation_answers_question_id_consultation_id_fkey" FOREIGN KEY ("question_id", "consultation_id") REFERENCES "consultation_questions"("id", "consultation_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "consultation_answers" ADD CONSTRAINT "consultation_answers_option_id_question_id_fkey" FOREIGN KEY ("option_id", "question_id") REFERENCES "consultation_options"("id", "question_id") ON DELETE CASCADE ON UPDATE CASCADE;



-- Publicar exige data de fecho depois da abertura; rascunhos podem não a ter ainda.
ALTER TABLE "consultations" ADD CONSTRAINT "consultations_published_check"
  CHECK (status = 'draft' OR (published_at IS NOT NULL AND closes_at IS NOT NULL AND closes_at > published_at));
ALTER TABLE "consultations" ADD CONSTRAINT "consultations_title_check" CHECK (length(btrim(title)) > 0);
-- Âmbito coerente: cada âmbito com o seu território (e só esse); fora do nacional, só membros.
ALTER TABLE "consultations" ADD CONSTRAINT "consultations_scope_check" CHECK (
  (scope IN ('national', 'diaspora') AND scope_region_id IS NULL AND scope_municipality_id IS NULL)
  OR (scope = 'island' AND scope_region_id IS NOT NULL AND scope_municipality_id IS NULL)
  OR (scope = 'municipality' AND scope_municipality_id IS NOT NULL AND scope_region_id IS NULL)
);
ALTER TABLE "consultations" ADD CONSTRAINT "consultations_scope_members_check"
  CHECK (scope = 'national' OR audience = 'members');

ALTER TABLE "consultation_questions" ADD CONSTRAINT "consultation_questions_prompt_check"
  CHECK (length(btrim(prompt)) > 0);
ALTER TABLE "consultation_questions" ADD CONSTRAINT "consultation_questions_max_choices_check"
  CHECK (max_choices BETWEEN 1 AND 10);
ALTER TABLE "consultation_options" ADD CONSTRAINT "consultation_options_label_check"
  CHECK (length(btrim(label)) > 0);

-- Cada resposta é exatamente uma coisa: uma opção, um valor da escala (1 a 5) ou um texto.
ALTER TABLE "consultation_answers" ADD CONSTRAINT "consultation_answers_one_value_check"
  CHECK (num_nonnulls(option_id, scale_value, text) = 1);
ALTER TABLE "consultation_answers" ADD CONSTRAINT "consultation_answers_scale_check"
  CHECK (scale_value IS NULL OR scale_value BETWEEN 1 AND 5);
ALTER TABLE "consultation_answers" ADD CONSTRAINT "consultation_answers_text_check"
  CHECK (text IS NULL OR length(btrim(text)) > 0);

-- Separação participação/resposta (docs/voting.md): hora sempre arredondada à hora.
ALTER TABLE "consultation_participations" ADD CONSTRAINT "consultation_participations_hour_check"
  CHECK (created_at = date_trunc('hour', created_at));
ALTER TABLE "consultation_answers" ADD CONSTRAINT "consultation_answers_hour_check"
  CHECK (created_at = date_trunc('hour', created_at));

-- Como todas as tabelas: só a API lhes acede (docs/security.md).
ALTER TABLE "consultations" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "consultation_questions" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "consultation_options" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "consultation_participations" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "consultation_answers" ENABLE ROW LEVEL SECURITY;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON "consultations", "consultation_questions", "consultation_options",
      "consultation_participations", "consultation_answers" FROM anon, authenticated;
  END IF;
END $$;
