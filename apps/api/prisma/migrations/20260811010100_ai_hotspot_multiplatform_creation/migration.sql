-- AlterTable
ALTER TABLE `articles` ADD COLUMN `opportunity_id` VARCHAR(191) NULL;

-- AlterTable
ALTER TABLE `generation_traces` MODIFY `target_type` ENUM('article', 'article_variant', 'material', 'hotspot', 'style_check') NOT NULL;

-- AlterTable
ALTER TABLE `styles` ADD COLUMN `applicable_platforms` JSON NULL;

-- CreateTable
CREATE TABLE `strategy_platform_styles` (
    `id` VARCHAR(191) NOT NULL,
    `strategy_id` VARCHAR(191) NOT NULL,
    `platform` ENUM('xiaohongshu', 'toutiao', 'baijiahao') NOT NULL,
    `style_id` VARCHAR(191) NOT NULL,

    UNIQUE INDEX `strategy_platform_styles_strategy_id_platform_key`(`strategy_id`, `platform`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `creation_opportunities` (
    `id` VARCHAR(191) NOT NULL,
    `batch_id` VARCHAR(36) NOT NULL,
    `title` VARCHAR(255) NOT NULL,
    `angle` TEXT NOT NULL,
    `reason` TEXT NULL,
    `score` INTEGER NOT NULL,
    `verification_status` ENUM('verified', 'needs_review', 'degraded') NOT NULL,
    `degraded` BOOLEAN NOT NULL DEFAULT false,
    `strategy_id` VARCHAR(191) NULL,
    `style_snapshot` JSON NULL,
    `generation_snapshot` JSON NULL,
    `warnings` JSON NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `creation_opportunities_batch_id_idx`(`batch_id`),
    INDEX `creation_opportunities_created_at_idx`(`created_at`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `opportunity_hotspots` (
    `opportunity_id` VARCHAR(191) NOT NULL,
    `hotspot_id` VARCHAR(191) NOT NULL,
    `role` ENUM('primary', 'context', 'evidence') NOT NULL,
    `relevance_score` INTEGER NOT NULL,

    PRIMARY KEY (`opportunity_id`, `hotspot_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `article_variants` (
    `id` VARCHAR(191) NOT NULL,
    `article_id` VARCHAR(191) NOT NULL,
    `platform` ENUM('xiaohongshu', 'toutiao', 'baijiahao') NOT NULL,
    `style_id` VARCHAR(191) NULL,
    `title` VARCHAR(255) NULL,
    `body` LONGTEXT NULL,
    `summary` TEXT NULL,
    `tags` JSON NULL,
    `generation_status` ENUM('pending', 'generating', 'success', 'failed') NOT NULL DEFAULT 'pending',
    `error_message` TEXT NULL,
    `degraded` BOOLEAN NOT NULL DEFAULT false,
    `style_fallback` BOOLEAN NOT NULL DEFAULT false,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `article_variants_article_id_platform_key`(`article_id`, `platform`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateIndex
CREATE UNIQUE INDEX `articles_opportunity_id_key` ON `articles`(`opportunity_id`);

-- AddForeignKey
ALTER TABLE `articles` ADD CONSTRAINT `articles_opportunity_id_fkey` FOREIGN KEY (`opportunity_id`) REFERENCES `creation_opportunities`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `strategy_platform_styles` ADD CONSTRAINT `strategy_platform_styles_strategy_id_fkey` FOREIGN KEY (`strategy_id`) REFERENCES `content_strategies`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `strategy_platform_styles` ADD CONSTRAINT `strategy_platform_styles_style_id_fkey` FOREIGN KEY (`style_id`) REFERENCES `styles`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `creation_opportunities` ADD CONSTRAINT `creation_opportunities_strategy_id_fkey` FOREIGN KEY (`strategy_id`) REFERENCES `content_strategies`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `opportunity_hotspots` ADD CONSTRAINT `opportunity_hotspots_opportunity_id_fkey` FOREIGN KEY (`opportunity_id`) REFERENCES `creation_opportunities`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `opportunity_hotspots` ADD CONSTRAINT `opportunity_hotspots_hotspot_id_fkey` FOREIGN KEY (`hotspot_id`) REFERENCES `hotspots`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `article_variants` ADD CONSTRAINT `article_variants_article_id_fkey` FOREIGN KEY (`article_id`) REFERENCES `articles`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `article_variants` ADD CONSTRAINT `article_variants_style_id_fkey` FOREIGN KEY (`style_id`) REFERENCES `styles`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
