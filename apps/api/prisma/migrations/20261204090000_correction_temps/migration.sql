-- AlterTable
ALTER TABLE "study_sessions" ADD COLUMN     "in_call" BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE "study_corrections" (
    "id" SERIAL NOT NULL,
    "session_id" INTEGER NOT NULL,
    "before_seconds" INTEGER NOT NULL,
    "after_seconds" INTEGER NOT NULL,
    "reason" TEXT NOT NULL,
    "author_id" INTEGER,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "study_corrections_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "study_corrections_session_id_idx" ON "study_corrections"("session_id");

-- CreateIndex
CREATE INDEX "study_corrections_author_id_idx" ON "study_corrections"("author_id");

-- AddForeignKey
ALTER TABLE "study_corrections" ADD CONSTRAINT "study_corrections_session_id_fkey" FOREIGN KEY ("session_id") REFERENCES "study_sessions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "study_corrections" ADD CONSTRAINT "study_corrections_author_id_fkey" FOREIGN KEY ("author_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

