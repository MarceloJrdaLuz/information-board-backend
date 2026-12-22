import { MigrationInterface, QueryRunner } from "typeorm";

export class AddFieldServiceGroupSync1789580000000 implements MigrationInterface {
    name = "AddFieldServiceGroupSync1789580000000";

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`
            ALTER TABLE "congregation"
            ADD COLUMN IF NOT EXISTS "cleaning_uses_field_groups" boolean NOT NULL DEFAULT false,
            ADD COLUMN IF NOT EXISTS "hospitality_uses_field_groups" boolean NOT NULL DEFAULT false;
        `);

        await queryRunner.query(`
            ALTER TABLE "cleaning_group"
            ADD COLUMN IF NOT EXISTS "field_service_group_id" uuid;
        `);

        await queryRunner.query(`
            ALTER TABLE "hospitality_group"
            ADD COLUMN IF NOT EXISTS "field_service_group_id" uuid;
        `);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`
            ALTER TABLE "hospitality_group"
            DROP COLUMN IF EXISTS "field_service_group_id";
        `);

        await queryRunner.query(`
            ALTER TABLE "cleaning_group"
            DROP COLUMN IF EXISTS "field_service_group_id";
        `);

        await queryRunner.query(`
            ALTER TABLE "congregation"
            DROP COLUMN IF EXISTS "hospitality_uses_field_groups",
            DROP COLUMN IF EXISTS "cleaning_uses_field_groups";
        `);
    }
}
