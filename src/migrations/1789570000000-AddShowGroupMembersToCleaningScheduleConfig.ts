import { MigrationInterface, QueryRunner } from "typeorm";

export class AddShowGroupMembersToCleaningScheduleConfig1789570000000 implements MigrationInterface {
    name = "AddShowGroupMembersToCleaningScheduleConfig1789570000000";

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`
            ALTER TABLE "cleaning_schedule_config"
            ADD COLUMN IF NOT EXISTS "show_group_members" boolean NOT NULL DEFAULT true;
        `);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`
            ALTER TABLE "cleaning_schedule_config"
            DROP COLUMN IF EXISTS "show_group_members";
        `);
    }
}
