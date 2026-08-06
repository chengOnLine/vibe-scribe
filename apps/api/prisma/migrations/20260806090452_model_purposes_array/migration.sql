/*
  Warnings:

  - You are about to drop the column `purpose` on the `model_configs` table. All the data in the column will be lost.

*/
-- AlterTable
ALTER TABLE `model_configs` DROP COLUMN `purpose`,
    ADD COLUMN `purposes` JSON NULL;
