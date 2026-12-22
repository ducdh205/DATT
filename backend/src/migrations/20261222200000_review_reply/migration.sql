-- AlterTable
ALTER TABLE `reviews` ADD COLUMN `host_replied_at` DATETIME(3) NULL,
    ADD COLUMN `host_reply` TEXT NULL;
