-- 3B.8d: notícias e documentos internos. Quem vê passa ao modelo das sondagens e dos eventos:
-- `visibility` (public | internal) e `audience` (everyone | supporters | members). Público é
-- sempre para todos; interno é só para os filiados, ou para os filiados e os simpatizantes da
-- organização dona. Os valores antigos que não eram `public` (nunca usados) passam a internos
-- só para os filiados.

-- Notícias e artigos.
ALTER TABLE "posts" ADD COLUMN "audience" "poll_audience" NOT NULL DEFAULT 'everyone';
ALTER TABLE "posts" ALTER COLUMN "visibility" DROP DEFAULT;
ALTER TABLE "posts" ALTER COLUMN "visibility" TYPE "poll_visibility"
  USING (CASE WHEN "visibility" = 'public' THEN 'public' ELSE 'internal' END)::"poll_visibility";
ALTER TABLE "posts" ALTER COLUMN "visibility" SET DEFAULT 'public';
UPDATE "posts" SET "audience" = 'members' WHERE "visibility" = 'internal';
ALTER TABLE "posts" ADD CONSTRAINT "posts_audience_check"
  CHECK (("visibility" = 'public') = ("audience" = 'everyone'));

-- Documentos.
ALTER TABLE "documents" ADD COLUMN "audience" "poll_audience" NOT NULL DEFAULT 'everyone';
ALTER TABLE "documents" ALTER COLUMN "visibility" DROP DEFAULT;
ALTER TABLE "documents" ALTER COLUMN "visibility" TYPE "poll_visibility"
  USING (CASE WHEN "visibility" = 'public' THEN 'public' ELSE 'internal' END)::"poll_visibility";
ALTER TABLE "documents" ALTER COLUMN "visibility" SET DEFAULT 'public';
UPDATE "documents" SET "audience" = 'members' WHERE "visibility" = 'internal';
ALTER TABLE "documents" ADD CONSTRAINT "documents_audience_check"
  CHECK (("visibility" = 'public') = ("audience" = 'everyone'));
