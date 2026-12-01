-- AlterTable
ALTER TABLE "chapter_times" ADD COLUMN     "final_seconds" INTEGER;


-- Formations déjà terminées : le temps connu de chaque chapitre devient le temps facturé.
UPDATE "chapter_times" t SET "final_seconds" = t."seconds"
FROM "enrollments" e
WHERE e."id" = t."enrollment_id" AND e."completed_at" IS NOT NULL;
