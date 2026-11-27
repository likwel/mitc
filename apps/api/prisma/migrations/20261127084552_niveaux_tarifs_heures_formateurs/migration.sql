-- CreateEnum
CREATE TYPE "EntrySource" AS ENUM ('TIMER', 'MANUAL');

-- CreateEnum
CREATE TYPE "StatementStatus" AS ENUM ('SUBMITTED', 'PAID', 'RECEIVED', 'REJECTED');

-- CreateEnum
CREATE TYPE "PaymentMethod" AS ENUM ('MOBILE_MONEY', 'BANK_TRANSFER', 'CASH', 'CHECK');

-- AlterEnum
ALTER TYPE "Level" ADD VALUE 'EXPERT';

-- AlterTable
ALTER TABLE "courses" ADD COLUMN     "deliverable" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "prerequisites" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "price_ar" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "session_count" INTEGER NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "users" ADD COLUMN     "hourly_rate_ar" INTEGER;

-- CreateTable
CREATE TABLE "time_entries" (
    "id" SERIAL NOT NULL,
    "instructor_id" INTEGER NOT NULL,
    "course_id" INTEGER,
    "note" TEXT NOT NULL DEFAULT '',
    "started_at" TIMESTAMP(3) NOT NULL,
    "ended_at" TIMESTAMP(3),
    "rate_ar" INTEGER NOT NULL,
    "source" "EntrySource" NOT NULL,
    "statement_id" INTEGER,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "time_entries_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "payment_statements" (
    "id" SERIAL NOT NULL,
    "instructor_id" INTEGER NOT NULL,
    "status" "StatementStatus" NOT NULL DEFAULT 'SUBMITTED',
    "total_seconds" INTEGER NOT NULL,
    "total_ar" INTEGER NOT NULL,
    "lines" JSONB NOT NULL,
    "decided_by_id" INTEGER,
    "decided_at" TIMESTAMP(3),
    "method" "PaymentMethod",
    "reference" TEXT NOT NULL DEFAULT '',
    "rejection_reason" TEXT NOT NULL DEFAULT '',
    "received_at" TIMESTAMP(3),
    "submitted_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "payment_statements_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "time_entries_instructor_id_started_at_idx" ON "time_entries"("instructor_id", "started_at");

-- CreateIndex
CREATE INDEX "time_entries_statement_id_idx" ON "time_entries"("statement_id");

-- CreateIndex
CREATE INDEX "payment_statements_instructor_id_submitted_at_idx" ON "payment_statements"("instructor_id", "submitted_at");

-- CreateIndex
CREATE INDEX "payment_statements_status_idx" ON "payment_statements"("status");

-- AddForeignKey
ALTER TABLE "time_entries" ADD CONSTRAINT "time_entries_instructor_id_fkey" FOREIGN KEY ("instructor_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "time_entries" ADD CONSTRAINT "time_entries_course_id_fkey" FOREIGN KEY ("course_id") REFERENCES "courses"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "time_entries" ADD CONSTRAINT "time_entries_statement_id_fkey" FOREIGN KEY ("statement_id") REFERENCES "payment_statements"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payment_statements" ADD CONSTRAINT "payment_statements_instructor_id_fkey" FOREIGN KEY ("instructor_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payment_statements" ADD CONSTRAINT "payment_statements_decided_by_id_fkey" FOREIGN KEY ("decided_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
