-- CreateTable
CREATE TABLE `roles` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `name` ENUM('ADMIN', 'LAB_STAFF', 'ANALYST', 'REVIEWER') NOT NULL,
    `description` VARCHAR(255) NULL,

    UNIQUE INDEX `roles_name_key`(`name`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `users` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `email` VARCHAR(191) NOT NULL,
    `passwordHash` VARCHAR(255) NOT NULL,
    `fullName` VARCHAR(150) NOT NULL,
    `roleId` INTEGER NOT NULL,
    `isActive` BOOLEAN NOT NULL DEFAULT true,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `users_email_key`(`email`),
    INDEX `users_roleId_idx`(`roleId`),
    INDEX `users_isActive_idx`(`isActive`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `refresh_tokens` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `userId` INTEGER NOT NULL,
    `tokenHash` VARCHAR(64) NOT NULL,
    `familyId` VARCHAR(36) NOT NULL,
    `expiresAt` DATETIME(3) NOT NULL,
    `revokedAt` DATETIME(3) NULL,
    `replacedByTokenId` INTEGER NULL,
    `ipAddress` VARCHAR(45) NULL,
    `userAgent` VARCHAR(255) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `refresh_tokens_tokenHash_key`(`tokenHash`),
    UNIQUE INDEX `refresh_tokens_replacedByTokenId_key`(`replacedByTokenId`),
    INDEX `refresh_tokens_userId_idx`(`userId`),
    INDEX `refresh_tokens_familyId_idx`(`familyId`),
    INDEX `refresh_tokens_expiresAt_idx`(`expiresAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `customers` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `name` VARCHAR(200) NOT NULL,
    `contactName` VARCHAR(150) NULL,
    `email` VARCHAR(191) NULL,
    `phone` VARCHAR(50) NULL,
    `address` TEXT NULL,
    `isActive` BOOLEAN NOT NULL DEFAULT true,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `customers_name_idx`(`name`),
    INDEX `customers_isActive_idx`(`isActive`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `samples` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `code` VARCHAR(20) NOT NULL,
    `name` VARCHAR(200) NOT NULL,
    `description` TEXT NULL,
    `customerId` INTEGER NOT NULL,
    `customerSampleRef` VARCHAR(100) NULL,
    `collectionDate` DATE NOT NULL,
    `receivedDate` DATE NOT NULL,
    `sampleType` VARCHAR(100) NOT NULL,
    `quantity` DECIMAL(12, 3) NOT NULL,
    `unit` VARCHAR(30) NOT NULL,
    `condition` VARCHAR(100) NULL,
    `priority` ENUM('LOW', 'NORMAL', 'HIGH', 'URGENT') NOT NULL DEFAULT 'NORMAL',
    `remarks` TEXT NULL,
    `status` ENUM('REGISTERED', 'TESTS_ASSIGNED', 'IN_TESTING', 'UNDER_REVIEW', 'APPROVED', 'REPORT_GENERATED') NOT NULL DEFAULT 'REGISTERED',
    `version` INTEGER NOT NULL DEFAULT 1,
    `registeredAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `createdById` INTEGER NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `samples_code_key`(`code`),
    INDEX `samples_status_idx`(`status`),
    INDEX `samples_registeredAt_idx`(`registeredAt`),
    INDEX `samples_customerId_idx`(`customerId`),
    INDEX `samples_priority_idx`(`priority`),
    UNIQUE INDEX `samples_customerId_customerSampleRef_key`(`customerId`, `customerSampleRef`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `test_definitions` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `code` VARCHAR(40) NOT NULL,
    `name` VARCHAR(200) NOT NULL,
    `description` TEXT NULL,
    `method` VARCHAR(200) NULL,
    `isActive` BOOLEAN NOT NULL DEFAULT true,
    `deactivatedAt` DATETIME(3) NULL,
    `createdById` INTEGER NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `test_definitions_code_key`(`code`),
    INDEX `test_definitions_isActive_idx`(`isActive`),
    INDEX `test_definitions_createdById_idx`(`createdById`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `test_parameters` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `testDefinitionId` INTEGER NOT NULL,
    `name` VARCHAR(150) NOT NULL,
    `unit` VARCHAR(30) NULL,
    `dataType` ENUM('NUMERIC', 'TEXT') NOT NULL,
    `minValue` DECIMAL(18, 6) NULL,
    `maxValue` DECIMAL(18, 6) NULL,
    `sortOrder` INTEGER NOT NULL DEFAULT 0,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `test_parameters_testDefinitionId_idx`(`testDefinitionId`),
    UNIQUE INDEX `test_parameters_testDefinitionId_name_key`(`testDefinitionId`, `name`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `sample_tests` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `sampleId` INTEGER NOT NULL,
    `testDefinitionId` INTEGER NOT NULL,
    `analystId` INTEGER NOT NULL,
    `assignedById` INTEGER NOT NULL,
    `status` ENUM('ASSIGNED', 'DRAFT', 'SUBMITTED', 'APPROVED', 'REJECTED', 'CORRECTION_REQUESTED') NOT NULL DEFAULT 'ASSIGNED',
    `version` INTEGER NOT NULL DEFAULT 1,
    `assignedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `submittedAt` DATETIME(3) NULL,
    `decidedAt` DATETIME(3) NULL,
    `snapshotCode` VARCHAR(40) NOT NULL,
    `snapshotName` VARCHAR(200) NOT NULL,
    `snapshotMethod` VARCHAR(200) NULL,
    `parameterSnapshot` JSON NOT NULL,
    `supersedesId` INTEGER NULL,
    `supersededAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `sample_tests_supersedesId_key`(`supersedesId`),
    INDEX `sample_tests_analystId_status_idx`(`analystId`, `status`),
    INDEX `sample_tests_sampleId_status_idx`(`sampleId`, `status`),
    INDEX `sample_tests_status_idx`(`status`),
    INDEX `sample_tests_testDefinitionId_idx`(`testDefinitionId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `test_results` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `sampleTestId` INTEGER NOT NULL,
    `observations` TEXT NULL,
    `enteredById` INTEGER NOT NULL,
    `version` INTEGER NOT NULL DEFAULT 1,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `test_results_sampleTestId_key`(`sampleTestId`),
    INDEX `test_results_enteredById_idx`(`enteredById`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `result_values` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `testResultId` INTEGER NOT NULL,
    `parameterName` VARCHAR(150) NOT NULL,
    `unit` VARCHAR(30) NULL,
    `dataType` ENUM('NUMERIC', 'TEXT') NOT NULL,
    `minValue` DECIMAL(18, 6) NULL,
    `maxValue` DECIMAL(18, 6) NULL,
    `valueText` TEXT NOT NULL,
    `valueNumeric` DECIMAL(18, 6) NULL,
    `isOutOfSpec` BOOLEAN NOT NULL DEFAULT false,
    `sortOrder` INTEGER NOT NULL DEFAULT 0,

    INDEX `result_values_testResultId_idx`(`testResultId`),
    UNIQUE INDEX `result_values_testResultId_parameterName_key`(`testResultId`, `parameterName`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `result_revisions` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `sampleTestId` INTEGER NOT NULL,
    `revisionNumber` INTEGER NOT NULL,
    `snapshot` JSON NOT NULL,
    `decision` ENUM('APPROVED', 'REJECTED', 'CORRECTION_REQUESTED') NULL,
    `reviewerId` INTEGER NULL,
    `comment` TEXT NULL,
    `submittedById` INTEGER NOT NULL,
    `submittedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `decidedAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `result_revisions_sampleTestId_idx`(`sampleTestId`),
    INDEX `result_revisions_reviewerId_idx`(`reviewerId`),
    UNIQUE INDEX `result_revisions_sampleTestId_revisionNumber_key`(`sampleTestId`, `revisionNumber`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `attachments` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `sampleTestId` INTEGER NOT NULL,
    `resultRevisionId` INTEGER NULL,
    `uploadedById` INTEGER NOT NULL,
    `originalName` VARCHAR(255) NOT NULL,
    `storedName` VARCHAR(100) NOT NULL,
    `mimeType` VARCHAR(100) NOT NULL,
    `sizeBytes` INTEGER NOT NULL,
    `checksum` VARCHAR(64) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `attachments_storedName_key`(`storedName`),
    INDEX `attachments_sampleTestId_idx`(`sampleTestId`),
    INDEX `attachments_resultRevisionId_idx`(`resultRevisionId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `reports` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `sampleId` INTEGER NOT NULL,
    `reportNumber` VARCHAR(40) NOT NULL,
    `version` INTEGER NOT NULL,
    `storedName` VARCHAR(100) NOT NULL,
    `fileName` VARCHAR(255) NOT NULL,
    `generatedById` INTEGER NOT NULL,
    `generatedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `reports_reportNumber_key`(`reportNumber`),
    UNIQUE INDEX `reports_storedName_key`(`storedName`),
    INDEX `reports_sampleId_idx`(`sampleId`),
    UNIQUE INDEX `reports_sampleId_version_key`(`sampleId`, `version`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `activity_logs` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `actorId` INTEGER NULL,
    `action` VARCHAR(80) NOT NULL,
    `entityType` VARCHAR(40) NOT NULL,
    `entityId` VARCHAR(64) NOT NULL,
    `before` JSON NULL,
    `after` JSON NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `activity_logs_entityType_entityId_idx`(`entityType`, `entityId`),
    INDEX `activity_logs_createdAt_idx`(`createdAt`),
    INDEX `activity_logs_actorId_idx`(`actorId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `sample_code_counters` (
    `year` INTEGER NOT NULL,
    `lastValue` INTEGER NOT NULL DEFAULT 0,
    `updatedAt` DATETIME(3) NOT NULL,

    PRIMARY KEY (`year`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `users` ADD CONSTRAINT `users_roleId_fkey` FOREIGN KEY (`roleId`) REFERENCES `roles`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `refresh_tokens` ADD CONSTRAINT `refresh_tokens_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `refresh_tokens` ADD CONSTRAINT `refresh_tokens_replacedByTokenId_fkey` FOREIGN KEY (`replacedByTokenId`) REFERENCES `refresh_tokens`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `samples` ADD CONSTRAINT `samples_customerId_fkey` FOREIGN KEY (`customerId`) REFERENCES `customers`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `samples` ADD CONSTRAINT `samples_createdById_fkey` FOREIGN KEY (`createdById`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `test_definitions` ADD CONSTRAINT `test_definitions_createdById_fkey` FOREIGN KEY (`createdById`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `test_parameters` ADD CONSTRAINT `test_parameters_testDefinitionId_fkey` FOREIGN KEY (`testDefinitionId`) REFERENCES `test_definitions`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `sample_tests` ADD CONSTRAINT `sample_tests_sampleId_fkey` FOREIGN KEY (`sampleId`) REFERENCES `samples`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `sample_tests` ADD CONSTRAINT `sample_tests_testDefinitionId_fkey` FOREIGN KEY (`testDefinitionId`) REFERENCES `test_definitions`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `sample_tests` ADD CONSTRAINT `sample_tests_analystId_fkey` FOREIGN KEY (`analystId`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `sample_tests` ADD CONSTRAINT `sample_tests_assignedById_fkey` FOREIGN KEY (`assignedById`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `sample_tests` ADD CONSTRAINT `sample_tests_supersedesId_fkey` FOREIGN KEY (`supersedesId`) REFERENCES `sample_tests`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `test_results` ADD CONSTRAINT `test_results_sampleTestId_fkey` FOREIGN KEY (`sampleTestId`) REFERENCES `sample_tests`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `test_results` ADD CONSTRAINT `test_results_enteredById_fkey` FOREIGN KEY (`enteredById`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `result_values` ADD CONSTRAINT `result_values_testResultId_fkey` FOREIGN KEY (`testResultId`) REFERENCES `test_results`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `result_revisions` ADD CONSTRAINT `result_revisions_sampleTestId_fkey` FOREIGN KEY (`sampleTestId`) REFERENCES `sample_tests`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `result_revisions` ADD CONSTRAINT `result_revisions_reviewerId_fkey` FOREIGN KEY (`reviewerId`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `result_revisions` ADD CONSTRAINT `result_revisions_submittedById_fkey` FOREIGN KEY (`submittedById`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `attachments` ADD CONSTRAINT `attachments_sampleTestId_fkey` FOREIGN KEY (`sampleTestId`) REFERENCES `sample_tests`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `attachments` ADD CONSTRAINT `attachments_resultRevisionId_fkey` FOREIGN KEY (`resultRevisionId`) REFERENCES `result_revisions`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `attachments` ADD CONSTRAINT `attachments_uploadedById_fkey` FOREIGN KEY (`uploadedById`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `reports` ADD CONSTRAINT `reports_sampleId_fkey` FOREIGN KEY (`sampleId`) REFERENCES `samples`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `reports` ADD CONSTRAINT `reports_generatedById_fkey` FOREIGN KEY (`generatedById`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `activity_logs` ADD CONSTRAINT `activity_logs_actorId_fkey` FOREIGN KEY (`actorId`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
