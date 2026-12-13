import {
    Column,
    CreateDateColumn,
    Entity,
    JoinColumn,
    ManyToOne,
    PrimaryGeneratedColumn,
    Unique,
    UpdateDateColumn,
} from "typeorm";
import { EndweekDays, MidweekDays } from "../types/enumWeekDays";
import { Congregation } from "./Congregation";

@Entity("congregation_meeting_schedule_history")
@Unique("UQ_congregation_meeting_schedule_effective", ["congregation", "effectiveFrom"])
export class CongregationMeetingScheduleHistory {
    @PrimaryGeneratedColumn("uuid")
    id: string;

    @ManyToOne(() => Congregation, (congregation) => congregation.meetingScheduleHistory, {
        onDelete: "CASCADE",
    })
    @JoinColumn({ name: "congregation_id" })
    congregation: Congregation;

    @Column({ name: "effective_from", type: "date" })
    effectiveFrom: string;

    @Column({
        name: "day_meeting_life_and_ministary",
        type: "enum",
        enum: MidweekDays,
        nullable: true,
    })
    dayMeetingLifeAndMinistary: MidweekDays | null;

    @Column({ name: "hour_meeting_life_and_ministary", type: "time", nullable: true })
    hourMeetingLifeAndMinistary: string | null;

    @Column({
        name: "day_meeting_public",
        type: "enum",
        enum: EndweekDays,
        nullable: true,
    })
    dayMeetingPublic: EndweekDays | null;

    @Column({ name: "hour_meeting_public", type: "time", nullable: true })
    hourMeetingPublic: string | null;

    @CreateDateColumn({ name: "created_at" })
    createdAt: Date;

    @UpdateDateColumn({ name: "updated_at" })
    updatedAt: Date;
}
