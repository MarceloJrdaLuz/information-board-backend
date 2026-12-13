import { AppDataSource } from "../data-source";
import { CongregationMeetingScheduleHistory } from "../entities/CongregationMeetingScheduleHistory";

export const congregationMeetingScheduleHistoryRepository = AppDataSource.getRepository(
    CongregationMeetingScheduleHistory
);
