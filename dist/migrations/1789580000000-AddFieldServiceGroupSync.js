"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.AddFieldServiceGroupSync1789580000000 = void 0;
class AddFieldServiceGroupSync1789580000000 {
    constructor() {
        this.name = "AddFieldServiceGroupSync1789580000000";
    }
    async up(queryRunner) {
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
    async down(queryRunner) {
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
exports.AddFieldServiceGroupSync1789580000000 = AddFieldServiceGroupSync1789580000000;
