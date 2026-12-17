-- AlterTable
ALTER TABLE `samples` ADD COLUMN `reviewerId` INTEGER NULL,
    ADD COLUMN `staffId` INTEGER NULL;

-- CreateIndex
CREATE INDEX `samples_staffId_idx` ON `samples`(`staffId`);

-- CreateIndex
CREATE INDEX `samples_reviewerId_idx` ON `samples`(`reviewerId`);

-- AddForeignKey
ALTER TABLE `samples` ADD CONSTRAINT `samples_staffId_fkey` FOREIGN KEY (`staffId`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `samples` ADD CONSTRAINT `samples_reviewerId_fkey` FOREIGN KEY (`reviewerId`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
