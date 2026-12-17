-- AlterTable
ALTER TABLE `result_values` MODIFY `dataType` ENUM('NUMERIC', 'TEXT', 'QUALITATIVE') NOT NULL;

-- AlterTable
ALTER TABLE `test_parameters` ADD COLUMN `options` JSON NULL,
    MODIFY `dataType` ENUM('NUMERIC', 'TEXT', 'QUALITATIVE') NOT NULL;
