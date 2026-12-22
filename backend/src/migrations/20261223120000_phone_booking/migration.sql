-- AlterTable: đơn chủ nhà nhập cho khách gọi điện không có tài khoản khách (guest_id trống).
ALTER TABLE `bookings` MODIFY `guest_id` INTEGER NULL,
    ADD COLUMN `guest_name` VARCHAR(191) NULL,
    ADD COLUMN `guest_phone` VARCHAR(191) NULL;
