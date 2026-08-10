-- CreateTable
CREATE TABLE `scheduled_task_runs` (
    `id` VARCHAR(191) NOT NULL,
    `task_key` VARCHAR(64) NOT NULL,
    `task_name` VARCHAR(255) NOT NULL,
    `status` ENUM('success', 'failed') NOT NULL,
    `detail` VARCHAR(1024) NULL,
    `error_message` TEXT NULL,
    `started_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `finished_at` DATETIME(3) NULL,

    INDEX `scheduled_task_runs_task_key_idx`(`task_key`),
    INDEX `scheduled_task_runs_started_at_idx`(`started_at`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
