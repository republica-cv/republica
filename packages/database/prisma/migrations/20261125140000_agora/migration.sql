-- CreateEnum
CREATE TYPE "group_role" AS ENUM ('owner', 'member');

-- AlterEnum
ALTER TYPE "notification_category" ADD VALUE 'following';

-- AlterTable
ALTER TABLE "endorsements" ADD COLUMN     "debate_id" UUID;

-- AlterTable
ALTER TABLE "comments" ADD COLUMN     "debate_id" UUID;

-- AlterTable
ALTER TABLE "reports" ADD COLUMN     "debate_id" UUID,
ADD COLUMN     "group_id" UUID;

-- CreateTable
CREATE TABLE "groups" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "slug" VARCHAR(80) NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    "description" VARCHAR(1000) NOT NULL,
    "creator_id" UUID,
    "status" "comment_status" NOT NULL DEFAULT 'visible',
    "hidden_reason" "report_category",
    "is_demo" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "groups_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "group_members" (
    "group_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "role" "group_role" NOT NULL DEFAULT 'member',
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "group_members_pkey" PRIMARY KEY ("group_id","user_id")
);

-- CreateTable
CREATE TABLE "debates" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "slug" VARCHAR(120) NOT NULL,
    "title" VARCHAR(200) NOT NULL,
    "body" VARCHAR(10000) NOT NULL,
    "author_id" UUID,
    "group_id" UUID,
    "status" "comment_status" NOT NULL DEFAULT 'visible',
    "hidden_reason" "report_category",
    "is_demo" BOOLEAN NOT NULL DEFAULT false,
    "last_activity_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "debates_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "follows" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "user_id" UUID NOT NULL,
    "debate_id" UUID,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "follows_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "groups_slug_key" ON "groups"("slug");

-- CreateIndex
CREATE INDEX "groups_status_created_at_idx" ON "groups"("status", "created_at");

-- CreateIndex
CREATE INDEX "groups_creator_id_idx" ON "groups"("creator_id");

-- CreateIndex
CREATE INDEX "group_members_user_id_idx" ON "group_members"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "debates_slug_key" ON "debates"("slug");

-- CreateIndex
CREATE INDEX "debates_status_created_at_idx" ON "debates"("status", "created_at");

-- CreateIndex
CREATE INDEX "debates_status_last_activity_at_idx" ON "debates"("status", "last_activity_at");

-- CreateIndex
CREATE INDEX "debates_group_id_status_idx" ON "debates"("group_id", "status");

-- CreateIndex
CREATE INDEX "debates_author_id_idx" ON "debates"("author_id");

-- CreateIndex
CREATE INDEX "follows_debate_id_idx" ON "follows"("debate_id");

-- CreateIndex
CREATE UNIQUE INDEX "follows_user_id_debate_id_key" ON "follows"("user_id", "debate_id");

-- CreateIndex
CREATE INDEX "endorsements_debate_id_idx" ON "endorsements"("debate_id");

-- CreateIndex
CREATE UNIQUE INDEX "endorsements_user_id_debate_id_key" ON "endorsements"("user_id", "debate_id");

-- CreateIndex
CREATE INDEX "comments_debate_id_created_at_idx" ON "comments"("debate_id", "created_at");

-- CreateIndex
CREATE INDEX "reports_debate_id_idx" ON "reports"("debate_id");

-- CreateIndex
CREATE INDEX "reports_group_id_idx" ON "reports"("group_id");

-- CreateIndex
CREATE UNIQUE INDEX "reports_reporter_id_debate_id_key" ON "reports"("reporter_id", "debate_id");

-- CreateIndex
CREATE UNIQUE INDEX "reports_reporter_id_group_id_key" ON "reports"("reporter_id", "group_id");

-- AddForeignKey
ALTER TABLE "endorsements" ADD CONSTRAINT "endorsements_debate_id_fkey" FOREIGN KEY ("debate_id") REFERENCES "debates"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "comments" ADD CONSTRAINT "comments_debate_id_fkey" FOREIGN KEY ("debate_id") REFERENCES "debates"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reports" ADD CONSTRAINT "reports_debate_id_fkey" FOREIGN KEY ("debate_id") REFERENCES "debates"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reports" ADD CONSTRAINT "reports_group_id_fkey" FOREIGN KEY ("group_id") REFERENCES "groups"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "groups" ADD CONSTRAINT "groups_creator_id_fkey" FOREIGN KEY ("creator_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "group_members" ADD CONSTRAINT "group_members_group_id_fkey" FOREIGN KEY ("group_id") REFERENCES "groups"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "group_members" ADD CONSTRAINT "group_members_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "debates" ADD CONSTRAINT "debates_author_id_fkey" FOREIGN KEY ("author_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "debates" ADD CONSTRAINT "debates_group_id_fkey" FOREIGN KEY ("group_id") REFERENCES "groups"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "follows" ADD CONSTRAINT "follows_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "follows" ADD CONSTRAINT "follows_debate_id_fkey" FOREIGN KEY ("debate_id") REFERENCES "debates"("id") ON DELETE CASCADE ON UPDATE CASCADE;



-- Exatamente um alvo por linha (os debates juntam-se às propostas; grupos às denúncias).
ALTER TABLE "comments" DROP CONSTRAINT "comments_one_target_check";
ALTER TABLE "comments" ADD CONSTRAINT "comments_one_target_check"
  CHECK (num_nonnulls("proposal_id", "debate_id") = 1);
ALTER TABLE "endorsements" DROP CONSTRAINT "endorsements_one_target_check";
ALTER TABLE "endorsements" ADD CONSTRAINT "endorsements_one_target_check"
  CHECK (num_nonnulls("proposal_id", "debate_id") = 1);
ALTER TABLE "reports" DROP CONSTRAINT "reports_one_target_check";
ALTER TABLE "reports" ADD CONSTRAINT "reports_one_target_check"
  CHECK (num_nonnulls("comment_id", "debate_id", "group_id") = 1);
ALTER TABLE "follows" ADD CONSTRAINT "follows_one_target_check"
  CHECK (num_nonnulls("debate_id") = 1);

-- Texto não vazio (o apagado pela pessoa fica com texto vazio só no estado "deleted").
ALTER TABLE "debates" ADD CONSTRAINT "debates_text_check"
  CHECK (status = 'deleted' OR (length(btrim(title)) > 0 AND length(btrim(body)) > 0));
ALTER TABLE "groups" ADD CONSTRAINT "groups_text_check"
  CHECK (status = 'deleted' OR (length(btrim(name)) > 0 AND length(btrim(description)) > 0));

-- Como todas as tabelas: só a API lhes acede (docs/security.md).
ALTER TABLE "groups" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "group_members" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "debates" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "follows" ENABLE ROW LEVEL SECURITY;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON "groups", "group_members", "debates", "follows" FROM anon, authenticated;
  END IF;
END $$;
