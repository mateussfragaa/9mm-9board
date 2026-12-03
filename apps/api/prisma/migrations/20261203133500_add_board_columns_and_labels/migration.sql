-- CreateEnum
CREATE TYPE "board_column_type" AS ENUM ('LINK', 'TEXT', 'NUMBER', 'DATE');

-- CreateEnum
CREATE TYPE "board_label_kind" AS ENUM ('STATUS', 'PRIORITY');

-- AlterTable: preserve existing status and priority values when migrating from enum to TEXT
ALTER TABLE "jobs"
    ALTER COLUMN "status" DROP DEFAULT,
    ALTER COLUMN "status" TYPE TEXT USING "status"::TEXT,
    ALTER COLUMN "status" SET DEFAULT 'BACKLOG',
    ALTER COLUMN "priority" DROP DEFAULT,
    ALTER COLUMN "priority" TYPE TEXT USING "priority"::TEXT,
    ALTER COLUMN "priority" SET DEFAULT 'MEDIUM';

-- DropEnum
DROP TYPE "job_priority";

-- DropEnum
DROP TYPE "job_status";

-- CreateTable
CREATE TABLE "board_columns" (
    "id" TEXT NOT NULL,
    "board_id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "type" "board_column_type" NOT NULL,
    "position" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "board_columns_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "board_labels" (
    "id" TEXT NOT NULL,
    "board_id" TEXT NOT NULL,
    "kind" "board_label_kind" NOT NULL,
    "key" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "color" TEXT NOT NULL,
    "position" INTEGER NOT NULL DEFAULT 0,
    "is_done" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "board_labels_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "job_column_values" (
    "id" TEXT NOT NULL,
    "job_id" TEXT NOT NULL,
    "column_id" TEXT NOT NULL,
    "value" TEXT NOT NULL,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "job_column_values_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "board_columns_board_id_position_idx" ON "board_columns"("board_id", "position");

-- CreateIndex
CREATE INDEX "board_labels_board_id_kind_position_idx" ON "board_labels"("board_id", "kind", "position");

-- CreateIndex
CREATE UNIQUE INDEX "board_labels_board_id_kind_key_key" ON "board_labels"("board_id", "kind", "key");

-- CreateIndex
CREATE INDEX "job_column_values_column_id_idx" ON "job_column_values"("column_id");

-- CreateIndex
CREATE UNIQUE INDEX "job_column_values_job_id_column_id_key" ON "job_column_values"("job_id", "column_id");

-- AddForeignKey
ALTER TABLE "board_columns" ADD CONSTRAINT "board_columns_board_id_fkey" FOREIGN KEY ("board_id") REFERENCES "boards"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "board_labels" ADD CONSTRAINT "board_labels_board_id_fkey" FOREIGN KEY ("board_id") REFERENCES "boards"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "job_column_values" ADD CONSTRAINT "job_column_values_job_id_fkey" FOREIGN KEY ("job_id") REFERENCES "jobs"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "job_column_values" ADD CONSTRAINT "job_column_values_column_id_fkey" FOREIGN KEY ("column_id") REFERENCES "board_columns"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Backfill default LINK columns (Briefing, Link Final) for existing boards
INSERT INTO "board_columns" ("id", "board_id", "name", "type", "position", "created_at", "updated_at")
SELECT
    'col_' || substr(md5(b."id" || ':briefing'), 1, 20),
    b."id",
    'Briefing',
    'LINK'::"board_column_type",
    0,
    CURRENT_TIMESTAMP,
    CURRENT_TIMESTAMP
FROM "boards" b
WHERE NOT EXISTS (
    SELECT 1 FROM "board_columns" bc
    WHERE bc."board_id" = b."id" AND lower(bc."name") = 'briefing'
);

INSERT INTO "board_columns" ("id", "board_id", "name", "type", "position", "created_at", "updated_at")
SELECT
    'col_' || substr(md5(b."id" || ':link_final'), 1, 20),
    b."id",
    'Link Final',
    'LINK'::"board_column_type",
    1,
    CURRENT_TIMESTAMP,
    CURRENT_TIMESTAMP
FROM "boards" b
WHERE NOT EXISTS (
    SELECT 1 FROM "board_columns" bc
    WHERE bc."board_id" = b."id" AND lower(bc."name") = 'link final'
);

-- Backfill default STATUS and PRIORITY labels for existing boards
INSERT INTO "board_labels" ("id", "board_id", "kind", "key", "label", "color", "position", "is_done", "created_at", "updated_at")
SELECT
    'lbl_' || substr(md5(b."id" || ':' || v."kind" || ':' || v."key"), 1, 20),
    b."id",
    v."kind"::"board_label_kind",
    v."key",
    v."label",
    v."color",
    v."position",
    v."is_done",
    CURRENT_TIMESTAMP,
    CURRENT_TIMESTAMP
FROM "boards" b
CROSS JOIN (
    VALUES
        ('STATUS', 'BACKLOG', 'Backlog', '#64748B', 0, false),
        ('STATUS', 'IN_PROGRESS', 'Em Produção', '#FDAB3D', 1, false),
        ('STATUS', 'IN_REVIEW', 'Em Revisão', '#A25DDC', 2, false),
        ('STATUS', 'WAITING_CLIENT', 'Aguardando Cliente', '#0086C0', 3, false),
        ('STATUS', 'DONE', 'Concluído', '#00C875', 4, true),
        ('STATUS', 'BLOCKED', 'Travado', '#E2445C', 5, false),
        ('PRIORITY', 'LOW', 'Baixa', '#579BFC', 0, false),
        ('PRIORITY', 'MEDIUM', 'Média', '#FDAB3D', 1, false),
        ('PRIORITY', 'HIGH', 'Alta', '#FF642E', 2, false),
        ('PRIORITY', 'URGENT', 'Urgente', '#E2445C', 3, false)
) AS v("kind", "key", "label", "color", "position", "is_done")
ON CONFLICT ("board_id", "kind", "key") DO NOTHING;
