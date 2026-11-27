-- Certificat au choix du créateur.
ALTER TABLE "courses" ADD COLUMN "certificate_enabled" BOOLEAN NOT NULL DEFAULT true;

-- Chapitre étudié et pause volontaire, visibles aussi du formateur.
ALTER TABLE "study_sessions" ADD COLUMN "module_id" INTEGER,
ADD COLUMN "paused" BOOLEAN NOT NULL DEFAULT false;

-- Temps passé par chapitre.
CREATE TABLE "chapter_times" (
    "enrollment_id" INTEGER NOT NULL,
    "module_id" INTEGER NOT NULL,
    "seconds" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "chapter_times_pkey" PRIMARY KEY ("enrollment_id","module_id")
);

CREATE INDEX "chapter_times_module_id_idx" ON "chapter_times"("module_id");

ALTER TABLE "chapter_times" ADD CONSTRAINT "chapter_times_enrollment_id_fkey" FOREIGN KEY ("enrollment_id") REFERENCES "enrollments"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "chapter_times" ADD CONSTRAINT "chapter_times_module_id_fkey" FOREIGN KEY ("module_id") REFERENCES "modules"("id") ON DELETE CASCADE ON UPDATE CASCADE;
