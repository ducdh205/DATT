-- AlterTable
ALTER TABLE `homestays` MODIFY `status` ENUM('published', 'pending_review', 'rejected', 'hidden') NOT NULL DEFAULT 'published';

-- AlterTable
ALTER TABLE `approval_requests` MODIFY `type` ENUM('late_cancellation', 'homestay_publish', 'date_change') NOT NULL;

-- Trước đây admin từ chối thì homestay vẫn nằm ở "chờ duyệt": sửa lại các homestay cũ bị kẹt như vậy.
UPDATE `homestays`
SET `status` = 'rejected'
WHERE `status` = 'pending_review'
  AND EXISTS (
    SELECT 1 FROM `approval_requests` AS r
    WHERE r.`homestay_id` = `homestays`.`id` AND r.`type` = 'homestay_publish' AND r.`status` = 'rejected'
  )
  AND NOT EXISTS (
    SELECT 1 FROM `approval_requests` AS r
    WHERE r.`homestay_id` = `homestays`.`id` AND r.`type` = 'homestay_publish' AND r.`status` = 'pending'
  );
