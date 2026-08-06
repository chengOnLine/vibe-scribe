-- CreateTable
CREATE TABLE `articles` (
    `id` VARCHAR(191) NOT NULL,
    `user_id` VARCHAR(191) NULL,
    `title` VARCHAR(255) NULL,
    `topic` VARCHAR(255) NULL,
    `angle` VARCHAR(255) NULL,
    `summary` TEXT NULL,
    `body` LONGTEXT NULL,
    `status` ENUM('idea', 'ready_to_draft', 'draft', 'completed', 'archived') NOT NULL DEFAULT 'idea',
    `tags` JSON NULL,
    `cover_image_ids` JSON NULL,
    `strategy_id` VARCHAR(191) NULL,
    `style_id` VARCHAR(191) NULL,
    `archived_from_status` VARCHAR(32) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `articles_status_idx`(`status`),
    INDEX `articles_updated_at_idx`(`updated_at`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `materials` (
    `id` VARCHAR(191) NOT NULL,
    `user_id` VARCHAR(191) NULL,
    `type` ENUM('article', 'media_pack') NOT NULL,
    `title` VARCHAR(255) NOT NULL,
    `description` TEXT NULL,
    `keyword` VARCHAR(255) NOT NULL,
    `keywords` JSON NULL,
    `ai_summary` TEXT NULL,
    `body` LONGTEXT NULL,
    `my_thought` TEXT NULL,
    `source_type` ENUM('manual_upload', 'hotspot_radar') NOT NULL DEFAULT 'manual_upload',
    `source_text` VARCHAR(255) NULL,
    `original_url` VARCHAR(1024) NULL,
    `source_id` VARCHAR(191) NULL,
    `hotspot_id` VARCHAR(191) NULL,
    `status` ENUM('active', 'disabled', 'archived') NOT NULL DEFAULT 'active',
    `collected_at` VARCHAR(255) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `materials_type_idx`(`type`),
    INDEX `materials_status_idx`(`status`),
    INDEX `materials_hotspot_id_idx`(`hotspot_id`),
    INDEX `materials_source_id_idx`(`source_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `media_files` (
    `id` VARCHAR(191) NOT NULL,
    `material_id` VARCHAR(191) NULL,
    `kind` ENUM('image', 'video') NOT NULL,
    `name` VARCHAR(255) NOT NULL,
    `mime_type` VARCHAR(128) NULL,
    `size` BIGINT NULL,
    `url` VARCHAR(1024) NOT NULL,
    `thumbnail_url` VARCHAR(1024) NULL,
    `sort_order` INTEGER NOT NULL DEFAULT 0,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `media_files_material_id_idx`(`material_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `article_materials` (
    `id` VARCHAR(191) NOT NULL,
    `article_id` VARCHAR(191) NOT NULL,
    `material_id` VARCHAR(191) NOT NULL,
    `usage_type` ENUM('reference', 'cover_image', 'evidence') NOT NULL DEFAULT 'reference',
    `note` VARCHAR(255) NULL,
    `added_by` ENUM('user', 'system', 'ai') NOT NULL DEFAULT 'user',
    `added_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `article_materials_article_id_idx`(`article_id`),
    INDEX `article_materials_material_id_idx`(`material_id`),
    UNIQUE INDEX `article_materials_article_id_material_id_usage_type_key`(`article_id`, `material_id`, `usage_type`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `hotspots` (
    `id` VARCHAR(191) NOT NULL,
    `type` ENUM('article') NOT NULL DEFAULT 'article',
    `title` VARCHAR(255) NOT NULL,
    `keyword` VARCHAR(255) NOT NULL,
    `keywords` JSON NULL,
    `summary` TEXT NULL,
    `content` LONGTEXT NULL,
    `source_id` VARCHAR(191) NULL,
    `source_text` VARCHAR(255) NULL,
    `source_url` VARCHAR(1024) NULL,
    `heat_score` INTEGER NULL,
    `collected_at` VARCHAR(255) NULL,
    `status` ENUM('active', 'disabled') NOT NULL DEFAULT 'active',
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `hotspots_type_idx`(`type`),
    INDEX `hotspots_status_idx`(`status`),
    INDEX `hotspots_source_id_idx`(`source_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `content_strategies` (
    `id` VARCHAR(191) NOT NULL,
    `user_id` VARCHAR(191) NULL,
    `name` VARCHAR(255) NOT NULL,
    `industry` VARCHAR(255) NOT NULL DEFAULT '通用',
    `description` TEXT NULL,
    `audience` TEXT NOT NULL,
    `business_goal` TEXT NULL,
    `pain_points` TEXT NULL,
    `angles` TEXT NULL,
    `tone` TEXT NULL,
    `status` ENUM('active', 'disabled') NOT NULL DEFAULT 'active',
    `is_current` BOOLEAN NOT NULL DEFAULT false,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `content_strategies_status_idx`(`status`),
    INDEX `content_strategies_is_current_idx`(`is_current`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `styles` (
    `id` VARCHAR(191) NOT NULL,
    `user_id` VARCHAR(191) NULL,
    `name` VARCHAR(255) NOT NULL,
    `description` TEXT NULL,
    `prompt` LONGTEXT NOT NULL,
    `status` ENUM('draft', 'active', 'disabled', 'archived') NOT NULL DEFAULT 'draft',
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `styles_status_idx`(`status`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `sources` (
    `id` VARCHAR(191) NOT NULL,
    `user_id` VARCHAR(191) NULL,
    `name` VARCHAR(255) NOT NULL,
    `status` ENUM('active', 'disabled') NOT NULL DEFAULT 'active',
    `type` VARCHAR(64) NOT NULL,
    `url` VARCHAR(1024) NULL,
    `reliability` VARCHAR(32) NULL,
    `description` TEXT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `sources_status_idx`(`status`),
    INDEX `sources_type_idx`(`type`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `model_configs` (
    `id` VARCHAR(191) NOT NULL,
    `user_id` VARCHAR(191) NULL,
    `protocol` VARCHAR(64) NOT NULL,
    `name` VARCHAR(255) NOT NULL,
    `model_id` VARCHAR(255) NOT NULL,
    `base_url` VARCHAR(1024) NOT NULL,
    `api_key_encrypted` TEXT NOT NULL,
    `status` ENUM('active', 'disabled') NOT NULL DEFAULT 'active',
    `purpose` VARCHAR(255) NULL,
    `description` TEXT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `model_configs_status_idx`(`status`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `generation_traces` (
    `id` VARCHAR(191) NOT NULL,
    `target_type` ENUM('article', 'material', 'hotspot', 'style_check') NOT NULL,
    `target_id` VARCHAR(191) NULL,
    `action` ENUM('generate_draft', 'rewrite', 'extract_material', 'summarize', 'recommend_opportunities', 'check_quality') NOT NULL,
    `model_config_id` VARCHAR(191) NULL,
    `request_snapshot` JSON NULL,
    `response_snapshot` JSON NULL,
    `status` ENUM('pending', 'success', 'failed') NOT NULL DEFAULT 'pending',
    `error_message` TEXT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `generation_traces_target_type_target_id_idx`(`target_type`, `target_id`),
    INDEX `generation_traces_model_config_id_idx`(`model_config_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `article_versions` (
    `id` VARCHAR(191) NOT NULL,
    `article_id` VARCHAR(191) NOT NULL,
    `title` VARCHAR(255) NULL,
    `body` LONGTEXT NULL,
    `source` ENUM('manual', 'ai_generate', 'ai_rewrite', 'restore') NOT NULL,
    `generation_trace_id` VARCHAR(191) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `article_versions_article_id_idx`(`article_id`),
    INDEX `article_versions_generation_trace_id_idx`(`generation_trace_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `articles` ADD CONSTRAINT `articles_strategy_id_fkey` FOREIGN KEY (`strategy_id`) REFERENCES `content_strategies`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `articles` ADD CONSTRAINT `articles_style_id_fkey` FOREIGN KEY (`style_id`) REFERENCES `styles`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `materials` ADD CONSTRAINT `materials_source_id_fkey` FOREIGN KEY (`source_id`) REFERENCES `sources`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `materials` ADD CONSTRAINT `materials_hotspot_id_fkey` FOREIGN KEY (`hotspot_id`) REFERENCES `hotspots`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `media_files` ADD CONSTRAINT `media_files_material_id_fkey` FOREIGN KEY (`material_id`) REFERENCES `materials`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `article_materials` ADD CONSTRAINT `article_materials_article_id_fkey` FOREIGN KEY (`article_id`) REFERENCES `articles`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `article_materials` ADD CONSTRAINT `article_materials_material_id_fkey` FOREIGN KEY (`material_id`) REFERENCES `materials`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `hotspots` ADD CONSTRAINT `hotspots_source_id_fkey` FOREIGN KEY (`source_id`) REFERENCES `sources`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `generation_traces` ADD CONSTRAINT `generation_traces_model_config_id_fkey` FOREIGN KEY (`model_config_id`) REFERENCES `model_configs`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `article_versions` ADD CONSTRAINT `article_versions_article_id_fkey` FOREIGN KEY (`article_id`) REFERENCES `articles`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `article_versions` ADD CONSTRAINT `article_versions_generation_trace_id_fkey` FOREIGN KEY (`generation_trace_id`) REFERENCES `generation_traces`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
