"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.AddCombineOpenAndCloseHall1789595000000 = void 0;
class AddCombineOpenAndCloseHall1789595000000 {
    constructor() {
        this.name = "AddCombineOpenAndCloseHall1789595000000";
    }
    async up(queryRunner) {
        await queryRunner.query(`
            ALTER TYPE "public"."mechanical_role_enum" ADD VALUE IF NOT EXISTS 'OPEN_AND_CLOSE_HALL';
        `);
        await queryRunner.query(`
            ALTER TABLE "mechanical_schedule_config"
            ADD COLUMN IF NOT EXISTS "combineOpenAndCloseHall" boolean NOT NULL DEFAULT false;
        `);
    }
    async down(queryRunner) {
        await queryRunner.query(`
            ALTER TABLE "mechanical_schedule_config"
            DROP COLUMN IF EXISTS "combineOpenAndCloseHall";
        `);
    }
}
exports.AddCombineOpenAndCloseHall1789595000000 = AddCombineOpenAndCloseHall1789595000000;
