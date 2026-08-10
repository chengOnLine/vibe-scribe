-- AlterTable
ALTER TABLE `scheduled_task_runs` ADD COLUMN `params` JSON NULL;

-- CreateTable
CREATE TABLE `scheduled_task_configs` (
    `task_key` VARCHAR(191) NOT NULL,
    `cron` VARCHAR(64) NULL,
    `enabled` BOOLEAN NULL DEFAULT true,
    `params` JSON NULL,
    `updated_at` DATETIME(3) NOT NULL,

    PRIMARY KEY (`task_key`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
