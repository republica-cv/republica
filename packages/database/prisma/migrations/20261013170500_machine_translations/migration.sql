-- CreateTable
CREATE TABLE "machine_translations" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "source_hash" CHAR(64) NOT NULL,
    "source_lang" VARCHAR(10) NOT NULL,
    "target_lang" VARCHAR(10) NOT NULL,
    "source_text" TEXT NOT NULL,
    "translated_text" TEXT NOT NULL,
    "provider" VARCHAR(30) NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "machine_translations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "machine_translation_usage" (
    "day" DATE NOT NULL,
    "characters" INTEGER NOT NULL DEFAULT 0,
    "requests" INTEGER NOT NULL DEFAULT 0,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "machine_translation_usage_pkey" PRIMARY KEY ("day")
);

-- CreateIndex
CREATE INDEX "machine_translations_target_lang_idx" ON "machine_translations"("target_lang");

-- CreateIndex
CREATE UNIQUE INDEX "machine_translations_source_hash_source_lang_target_lang_key" ON "machine_translations"("source_hash", "source_lang", "target_lang");

-- RLS e sem acesso para os papéis públicos (como na migração init).
ALTER TABLE "machine_translations" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "machine_translation_usage" ENABLE ROW LEVEL SECURITY;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON "machine_translations", "machine_translation_usage" FROM anon, authenticated;
  END IF;
END $$;
