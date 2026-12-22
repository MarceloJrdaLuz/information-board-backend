"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.AddShowGroupMembersToCleaningScheduleConfig1789570000000 = void 0;
class AddShowGroupMembersToCleaningScheduleConfig1789570000000 {
    constructor() {
        this.name = "AddShowGroupMembersToCleaningScheduleConfig1789570000000";
    }
    async up(queryRunner) {
        await queryRunner.query(`
            ALTER TABLE "cleaning_schedule_config"
            ADD COLUMN IF NOT EXISTS "show_group_members" boolean NOT NULL DEFAULT true;
        `);
    }
    async down(queryRunner) {
        await queryRunner.query(`
            ALTER TABLE "cleaning_schedule_config"
            DROP COLUMN IF EXISTS "show_group_members";
        `);
    }
}
exports.AddShowGroupMembersToCleaningScheduleConfig1789570000000 = AddShowGroupMembersToCleaningScheduleConfig1789570000000;
