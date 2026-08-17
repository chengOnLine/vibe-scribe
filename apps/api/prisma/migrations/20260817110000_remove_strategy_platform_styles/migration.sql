-- DropForeignKey
ALTER TABLE `strategy_platform_styles` DROP FOREIGN KEY `strategy_platform_styles_strategy_id_fkey`;

-- DropForeignKey
ALTER TABLE `strategy_platform_styles` DROP FOREIGN KEY `strategy_platform_styles_style_id_fkey`;

-- DropTable
DROP TABLE `strategy_platform_styles`;
