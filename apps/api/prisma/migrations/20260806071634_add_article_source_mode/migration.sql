-- AlterTable
ALTER TABLE `articles` ADD COLUMN `source_mode` ENUM('manual', 'strategy_hotspot', 'radar_selected') NOT NULL DEFAULT 'manual';
