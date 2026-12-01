-- CreateEnum
CREATE TYPE "StepExit" AS ENUM ('LESSON', 'PAUSE', 'LEAVE', 'TIMEOUT');

-- AlterTable
ALTER TABLE "enrollments" ADD COLUMN     "final_seconds" INTEGER;

-- CreateTable
CREATE TABLE "study_steps" (
    "id" SERIAL NOT NULL,
    "session_id" INTEGER NOT NULL,
    "lesson_id" INTEGER,
    "lesson_title" TEXT NOT NULL,
    "started_at" TIMESTAMP(3) NOT NULL,
    "ended_at" TIMESTAMP(3) NOT NULL,
    "exit" "StepExit",

    CONSTRAINT "study_steps_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "study_steps_session_id_idx" ON "study_steps"("session_id");

-- CreateIndex
CREATE INDEX "study_steps_lesson_id_idx" ON "study_steps"("lesson_id");

-- AddForeignKey
ALTER TABLE "study_steps" ADD CONSTRAINT "study_steps_session_id_fkey" FOREIGN KEY ("session_id") REFERENCES "study_sessions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "study_steps" ADD CONSTRAINT "study_steps_lesson_id_fkey" FOREIGN KEY ("lesson_id") REFERENCES "lessons"("id") ON DELETE SET NULL ON UPDATE CASCADE;


-- Formations déjà terminées : le temps final est la somme des séances jusqu'à la fin.
UPDATE "enrollments" e
SET "final_seconds" = (
  SELECT COALESCE(SUM(GREATEST(0, LEAST(43200, FLOOR(EXTRACT(EPOCH FROM (
    LEAST(COALESCE(s."ended_at", s."last_seen_at"), e."completed_at") - s."started_at"
  )))))), 0)::int
  FROM "study_sessions" s
  WHERE s."enrollment_id" = e."id"
)
WHERE e."completed_at" IS NOT NULL;
