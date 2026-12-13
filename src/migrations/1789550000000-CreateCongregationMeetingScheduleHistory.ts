import { MigrationInterface, QueryRunner } from "typeorm";

export class CreateCongregationMeetingScheduleHistory1789550000000 implements MigrationInterface {
    name = "CreateCongregationMeetingScheduleHistory1789550000000";

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`
            CREATE TABLE IF NOT EXISTS "congregation_meeting_schedule_history" (
                "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
                "congregation_id" uuid NOT NULL,
                "effective_from" date NOT NULL,
                "day_meeting_life_and_ministary" "congregation_daymeetinglifeandministary_enum",
                "hour_meeting_life_and_ministary" time,
                "day_meeting_public" "congregation_daymeetingpublic_enum",
                "hour_meeting_public" time,
                "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                CONSTRAINT "PK_congregation_meeting_schedule_history" PRIMARY KEY ("id"),
                CONSTRAINT "UQ_congregation_meeting_schedule_effective" UNIQUE ("congregation_id", "effective_from"),
                CONSTRAINT "FK_congregation_meeting_schedule_congregation" FOREIGN KEY ("congregation_id") REFERENCES "congregation"("id") ON DELETE CASCADE
            );
        `);

        await queryRunner.query(`
            CREATE INDEX IF NOT EXISTS "IDX_congregation_meeting_schedule_congregation_effective"
            ON "congregation_meeting_schedule_history" ("congregation_id", "effective_from");
        `);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`DROP TABLE IF EXISTS "congregation_meeting_schedule_history";`);
    }
}
