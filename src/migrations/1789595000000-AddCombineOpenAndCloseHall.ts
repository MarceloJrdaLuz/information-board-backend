import { MigrationInterface, QueryRunner } from "typeorm";

export class AddCombineOpenAndCloseHall1789595000000 implements MigrationInterface {
    name = "AddCombineOpenAndCloseHall1789595000000";

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`
            ALTER TYPE "public"."mechanical_role_enum" ADD VALUE IF NOT EXISTS 'OPEN_AND_CLOSE_HALL';
        `);

        await queryRunner.query(`
            ALTER TABLE "mechanical_schedule_config"
            ADD COLUMN IF NOT EXISTS "combineOpenAndCloseHall" boolean NOT NULL DEFAULT false;
        `);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`
            ALTER TABLE "mechanical_schedule_config"
            DROP COLUMN IF EXISTS "combineOpenAndCloseHall";
        `);
    }
}
