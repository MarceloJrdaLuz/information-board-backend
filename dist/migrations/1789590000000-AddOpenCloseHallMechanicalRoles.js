"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.AddOpenCloseHallMechanicalRoles1789590000000 = void 0;
class AddOpenCloseHallMechanicalRoles1789590000000 {
    constructor() {
        this.name = "AddOpenCloseHallMechanicalRoles1789590000000";
    }
    async up(queryRunner) {
        await queryRunner.query(`
            ALTER TYPE "public"."mechanical_role_enum" ADD VALUE IF NOT EXISTS 'OPEN_HALL';
        `);
        await queryRunner.query(`
            ALTER TYPE "public"."mechanical_role_enum" ADD VALUE IF NOT EXISTS 'CLOSE_HALL';
        `);
        await queryRunner.query(`
            ALTER TYPE "public"."mechanical_role_enum" ADD VALUE IF NOT EXISTS 'OPEN_AND_CLOSE_HALL';
        `);
        await queryRunner.query(`
            ALTER TABLE "mechanical_schedule_config"
            ADD COLUMN IF NOT EXISTS "combineOpenAndCloseHall" boolean NOT NULL DEFAULT false,
            ADD COLUMN IF NOT EXISTS "midweekOpenHallCount" integer NOT NULL DEFAULT 0,
            ADD COLUMN IF NOT EXISTS "midweekCloseHallCount" integer NOT NULL DEFAULT 0,
            ADD COLUMN IF NOT EXISTS "weekendOpenHallCount" integer NOT NULL DEFAULT 0,
            ADD COLUMN IF NOT EXISTS "weekendCloseHallCount" integer NOT NULL DEFAULT 0;
        `);
    }
    async down(queryRunner) {
        await queryRunner.query(`
            ALTER TABLE "mechanical_schedule_config"
            DROP COLUMN IF EXISTS "weekendCloseHallCount",
            DROP COLUMN IF EXISTS "weekendOpenHallCount",
            DROP COLUMN IF EXISTS "midweekCloseHallCount",
            DROP COLUMN IF EXISTS "midweekOpenHallCount",
            DROP COLUMN IF EXISTS "combineOpenAndCloseHall";
        `);
    }
}
exports.AddOpenCloseHallMechanicalRoles1789590000000 = AddOpenCloseHallMechanicalRoles1789590000000;
