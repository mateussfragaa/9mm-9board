-- CreateTable
CREATE TABLE "job_assignees" (
    "job_id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "assigned_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "job_assignees_pkey" PRIMARY KEY ("job_id","user_id")
);

-- CreateIndex
CREATE INDEX "job_assignees_user_id_idx" ON "job_assignees"("user_id");

-- AddForeignKey
ALTER TABLE "job_assignees" ADD CONSTRAINT "job_assignees_job_id_fkey" FOREIGN KEY ("job_id") REFERENCES "jobs"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "job_assignees" ADD CONSTRAINT "job_assignees_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Migrate existing single assignees before dropping assignee_id
INSERT INTO "job_assignees" ("job_id", "user_id")
SELECT "id", "assignee_id"
FROM "jobs"
WHERE "assignee_id" IS NOT NULL
ON CONFLICT DO NOTHING;

-- DropForeignKey
ALTER TABLE "jobs" DROP CONSTRAINT "jobs_assignee_id_fkey";

-- DropIndex
DROP INDEX "jobs_assignee_id_idx";

-- AlterTable
ALTER TABLE "jobs" DROP COLUMN "assignee_id",
ADD COLUMN     "estimated_hours" DOUBLE PRECISION;
