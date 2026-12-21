import { MigrationInterface, QueryRunner } from "typeorm";

export class AddIsGeneralCleaningToCleaningSchedule1789560000000 implements MigrationInterface {
    name = "AddIsGeneralCleaningToCleaningSchedule1789560000000";

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`
            ALTER TABLE "cleaning_schedule"
            ADD COLUMN IF NOT EXISTS "is_general_cleaning" boolean NOT NULL DEFAULT false;
        `);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`
            ALTER TABLE "cleaning_schedule"
            DROP COLUMN IF EXISTS "is_general_cleaning";
        `);
    }
}
