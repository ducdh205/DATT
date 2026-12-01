-- Extra database for the backend test suite.
CREATE DATABASE IF NOT EXISTS homestay_test CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- Least privilege for the app user: only its own schemas,
-- plus Prisma's shadow databases (`migrate dev` creates/drops prisma_migrate_shadow_db_<uuid>).
GRANT ALL PRIVILEGES ON `homestay`.* TO 'app'@'%';
GRANT ALL PRIVILEGES ON `homestay_test`.* TO 'app'@'%';
GRANT ALL PRIVILEGES ON `prisma\_migrate\_shadow\_db\_%`.* TO 'app'@'%';
FLUSH PRIVILEGES;
