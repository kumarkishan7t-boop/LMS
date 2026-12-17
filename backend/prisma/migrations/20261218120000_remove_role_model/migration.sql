-- DropForeignKey
ALTER TABLE `users` DROP FOREIGN KEY `users_roleId_fkey`;

-- Drop index on roleId before dropping column
DROP INDEX `users_roleId_idx` ON `users`;

-- Add roleName column with default
ALTER TABLE `users` ADD COLUMN `roleName` ENUM('ADMIN','LAB_STAFF','ANALYST','REVIEWER') NOT NULL DEFAULT 'LAB_STAFF';

-- Populate roleName from roles table
UPDATE `users` u
JOIN `roles` r ON u.`roleId` = r.`id`
SET u.`roleName` = r.`name`;

-- Drop roleId column
ALTER TABLE `users` DROP COLUMN `roleId`;

-- Drop roles table
DROP TABLE `roles`;

-- Add index on roleName
CREATE INDEX `roleName` ON `users`(`roleName`);