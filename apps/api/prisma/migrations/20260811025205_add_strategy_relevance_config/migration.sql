-- AlterTable
ALTER TABLE `content_strategies` ADD COLUMN `exclude_keywords` JSON NULL,
    ADD COLUMN `include_keywords` JSON NULL,
    ADD COLUMN `relevance_mode` VARCHAR(16) NOT NULL DEFAULT 'standard';
