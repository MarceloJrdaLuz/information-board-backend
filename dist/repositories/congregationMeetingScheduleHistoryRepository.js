"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.congregationMeetingScheduleHistoryRepository = void 0;
const data_source_1 = require("../data-source");
const CongregationMeetingScheduleHistory_1 = require("../entities/CongregationMeetingScheduleHistory");
exports.congregationMeetingScheduleHistoryRepository = data_source_1.AppDataSource.getRepository(CongregationMeetingScheduleHistory_1.CongregationMeetingScheduleHistory);
