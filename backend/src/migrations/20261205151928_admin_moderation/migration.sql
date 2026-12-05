-- AlterTable
ALTER TABLE `homestays` ADD COLUMN `admin_hidden_at` DATETIME(3) NULL,
    ADD COLUMN `admin_hidden_reason` TEXT NULL;

-- AlterTable
ALTER TABLE `reviews` ADD COLUMN `hidden_at` DATETIME(3) NULL,
    ADD COLUMN `hidden_reason` TEXT NULL;

-- AlterTable
ALTER TABLE `users` ADD COLUMN `locked_at` DATETIME(3) NULL,
    ADD COLUMN `locked_reason` TEXT NULL,
    ADD COLUMN `status` ENUM('active', 'locked') NOT NULL DEFAULT 'active';
