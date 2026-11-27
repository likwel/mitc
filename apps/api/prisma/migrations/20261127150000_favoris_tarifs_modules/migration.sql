-- AlterTable
ALTER TABLE "courses" ADD COLUMN     "show_price_in_lists" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "modules" ADD COLUMN     "hourly_rate_ar" INTEGER;

-- CreateTable
CREATE TABLE "folders" (
    "id" SERIAL NOT NULL,
    "name" TEXT NOT NULL,
    "owner_id" INTEGER NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "folders_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "folder_courses" (
    "folder_id" INTEGER NOT NULL,
    "course_id" INTEGER NOT NULL,
    "added_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "folder_courses_pkey" PRIMARY KEY ("folder_id","course_id")
);

-- CreateTable
CREATE TABLE "folder_invitations" (
    "id" SERIAL NOT NULL,
    "folder_id" INTEGER NOT NULL,
    "email" TEXT NOT NULL,
    "token_hash" TEXT NOT NULL,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "accepted_at" TIMESTAMP(3),
    "user_id" INTEGER,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "folder_invitations_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "folders_owner_id_name_key" ON "folders"("owner_id", "name");

-- CreateIndex
CREATE INDEX "folder_courses_course_id_idx" ON "folder_courses"("course_id");

-- CreateIndex
CREATE UNIQUE INDEX "folder_invitations_token_hash_key" ON "folder_invitations"("token_hash");

-- CreateIndex
CREATE INDEX "folder_invitations_user_id_idx" ON "folder_invitations"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "folder_invitations_folder_id_email_key" ON "folder_invitations"("folder_id", "email");

-- AddForeignKey
ALTER TABLE "folders" ADD CONSTRAINT "folders_owner_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "folder_courses" ADD CONSTRAINT "folder_courses_folder_id_fkey" FOREIGN KEY ("folder_id") REFERENCES "folders"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "folder_courses" ADD CONSTRAINT "folder_courses_course_id_fkey" FOREIGN KEY ("course_id") REFERENCES "courses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "folder_invitations" ADD CONSTRAINT "folder_invitations_folder_id_fkey" FOREIGN KEY ("folder_id") REFERENCES "folders"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "folder_invitations" ADD CONSTRAINT "folder_invitations_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- L'ancien tarif global (par participant) devient un tarif horaire sur chaque module :
-- les prix déjà saisis restent les mêmes.
UPDATE "modules" AS m
SET "hourly_rate_ar" = LEAST(1000000, GREATEST(1000, ROUND(c."price_ar" * 60.0 / t."minutes")))::int
FROM "courses" AS c
JOIN (
    SELECT mm."course_id", SUM(l."duration_minutes") AS "minutes"
    FROM "modules" AS mm
    JOIN "lessons" AS l ON l."module_id" = mm."id"
    GROUP BY mm."course_id"
) AS t ON t."course_id" = c."id"
WHERE m."course_id" = c."id" AND c."price_ar" > 0 AND t."minutes" > 0;
