"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.AddIsGeneralCleaningToCleaningSchedule1789560000000 = void 0;
class AddIsGeneralCleaningToCleaningSchedule1789560000000 {
    constructor() {
        this.name = "AddIsGeneralCleaningToCleaningSchedule1789560000000";
    }
    async up(queryRunner) {
        await queryRunner.query(`
            ALTER TABLE "cleaning_schedule"
            ADD COLUMN IF NOT EXISTS "is_general_cleaning" boolean NOT NULL DEFAULT false;
        `);
    }
    async down(queryRunner) {
        await queryRunner.query(`
            ALTER TABLE "cleaning_schedule"
            DROP COLUMN IF EXISTS "is_general_cleaning";
        `);
    }
}
exports.AddIsGeneralCleaningToCleaningSchedule1789560000000 = AddIsGeneralCleaningToCleaningSchedule1789560000000;
