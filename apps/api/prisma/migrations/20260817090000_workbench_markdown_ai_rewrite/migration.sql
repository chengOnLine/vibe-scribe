-- Approved cleanup: remove legacy Article rows only.
-- Existing FK rules cascade to article_materials, article_versions and article_variants;
-- materials, styles and model_configs are not deletion targets.
DELETE FROM `articles`;

-- CreateTable
CREATE TABLE `article_ai_conversations` (
    `id` VARCHAR(191) NOT NULL,
    `article_id` VARCHAR(191) NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `article_ai_conversations_article_id_key`(`article_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `article_ai_messages` (
    `id` VARCHAR(191) NOT NULL,
    `conversation_id` VARCHAR(191) NOT NULL,
    `role` ENUM('user', 'assistant') NOT NULL,
    `content` LONGTEXT NOT NULL,
    `status` ENUM('success', 'failed') NOT NULL DEFAULT 'success',
    `proposal_id` VARCHAR(191) NULL,
    `context_snapshot` JSON NULL,
    `error_message` TEXT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `article_ai_messages_proposal_id_key`(`proposal_id`),
    INDEX `article_ai_messages_conversation_id_created_at_idx`(`conversation_id`, `created_at`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `article_rewrite_proposals` (
    `id` VARCHAR(191) NOT NULL,
    `article_id` VARCHAR(191) NOT NULL,
    `base_body_hash` VARCHAR(64) NOT NULL,
    `base_updated_at` DATETIME(3) NOT NULL,
    `base_markdown` LONGTEXT NOT NULL,
    `proposed_markdown` LONGTEXT NOT NULL,
    `diff_blocks` JSON NOT NULL,
    `style_id` VARCHAR(191) NULL,
    `model_config_id` VARCHAR(191) NULL,
    `generation_trace_id` VARCHAR(191) NULL,
    `status` ENUM('pending', 'applied', 'rejected', 'expired') NOT NULL DEFAULT 'pending',
    `applied_at` DATETIME(3) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `article_rewrite_proposals_generation_trace_id_key`(`generation_trace_id`),
    INDEX `article_rewrite_proposals_article_id_status_idx`(`article_id`, `status`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `article_ai_conversations` ADD CONSTRAINT `article_ai_conversations_article_id_fkey` FOREIGN KEY (`article_id`) REFERENCES `articles`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `article_ai_messages` ADD CONSTRAINT `article_ai_messages_conversation_id_fkey` FOREIGN KEY (`conversation_id`) REFERENCES `article_ai_conversations`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `article_ai_messages` ADD CONSTRAINT `article_ai_messages_proposal_id_fkey` FOREIGN KEY (`proposal_id`) REFERENCES `article_rewrite_proposals`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `article_rewrite_proposals` ADD CONSTRAINT `article_rewrite_proposals_article_id_fkey` FOREIGN KEY (`article_id`) REFERENCES `articles`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `article_rewrite_proposals` ADD CONSTRAINT `article_rewrite_proposals_style_id_fkey` FOREIGN KEY (`style_id`) REFERENCES `styles`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `article_rewrite_proposals` ADD CONSTRAINT `article_rewrite_proposals_model_config_id_fkey` FOREIGN KEY (`model_config_id`) REFERENCES `model_configs`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `article_rewrite_proposals` ADD CONSTRAINT `article_rewrite_proposals_generation_trace_id_fkey` FOREIGN KEY (`generation_trace_id`) REFERENCES `generation_traces`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
