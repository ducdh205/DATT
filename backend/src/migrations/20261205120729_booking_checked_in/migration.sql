-- AlterTable
ALTER TABLE `bookings` ADD COLUMN `checked_in_at` DATETIME(3) NULL,
    ADD COLUMN `checked_out_at` DATETIME(3) NULL,
    MODIFY `status` ENUM('pending', 'confirmed', 'checked_in', 'cancelled', 'completed', 'rejected') NOT NULL DEFAULT 'pending';
