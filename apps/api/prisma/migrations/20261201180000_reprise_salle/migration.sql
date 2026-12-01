-- CreateTable
CREATE TABLE "work_positions" (
    "enrollment_id" INTEGER NOT NULL,
    "user_id" INTEGER NOT NULL,
    "lesson_id" INTEGER NOT NULL,
    "ratio" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "work_positions_pkey" PRIMARY KEY ("enrollment_id","user_id")
);

-- CreateIndex
CREATE INDEX "work_positions_lesson_id_idx" ON "work_positions"("lesson_id");

-- CreateIndex
CREATE INDEX "work_positions_user_id_idx" ON "work_positions"("user_id");

-- AddForeignKey
ALTER TABLE "work_positions" ADD CONSTRAINT "work_positions_enrollment_id_fkey" FOREIGN KEY ("enrollment_id") REFERENCES "enrollments"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "work_positions" ADD CONSTRAINT "work_positions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "work_positions" ADD CONSTRAINT "work_positions_lesson_id_fkey" FOREIGN KEY ("lesson_id") REFERENCES "lessons"("id") ON DELETE CASCADE ON UPDATE CASCADE;

