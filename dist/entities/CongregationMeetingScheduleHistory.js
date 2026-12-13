"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.CongregationMeetingScheduleHistory = void 0;
const typeorm_1 = require("typeorm");
const enumWeekDays_1 = require("../types/enumWeekDays");
const Congregation_1 = require("./Congregation");
let CongregationMeetingScheduleHistory = class CongregationMeetingScheduleHistory {
};
__decorate([
    (0, typeorm_1.PrimaryGeneratedColumn)("uuid"),
    __metadata("design:type", String)
], CongregationMeetingScheduleHistory.prototype, "id", void 0);
__decorate([
    (0, typeorm_1.ManyToOne)(() => Congregation_1.Congregation, (congregation) => congregation.meetingScheduleHistory, {
        onDelete: "CASCADE",
    }),
    (0, typeorm_1.JoinColumn)({ name: "congregation_id" }),
    __metadata("design:type", Congregation_1.Congregation)
], CongregationMeetingScheduleHistory.prototype, "congregation", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: "effective_from", type: "date" }),
    __metadata("design:type", String)
], CongregationMeetingScheduleHistory.prototype, "effectiveFrom", void 0);
__decorate([
    (0, typeorm_1.Column)({
        name: "day_meeting_life_and_ministary",
        type: "enum",
        enum: enumWeekDays_1.MidweekDays,
        nullable: true,
    }),
    __metadata("design:type", Object)
], CongregationMeetingScheduleHistory.prototype, "dayMeetingLifeAndMinistary", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: "hour_meeting_life_and_ministary", type: "time", nullable: true }),
    __metadata("design:type", Object)
], CongregationMeetingScheduleHistory.prototype, "hourMeetingLifeAndMinistary", void 0);
__decorate([
    (0, typeorm_1.Column)({
        name: "day_meeting_public",
        type: "enum",
        enum: enumWeekDays_1.EndweekDays,
        nullable: true,
    }),
    __metadata("design:type", Object)
], CongregationMeetingScheduleHistory.prototype, "dayMeetingPublic", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: "hour_meeting_public", type: "time", nullable: true }),
    __metadata("design:type", Object)
], CongregationMeetingScheduleHistory.prototype, "hourMeetingPublic", void 0);
__decorate([
    (0, typeorm_1.CreateDateColumn)({ name: "created_at" }),
    __metadata("design:type", Date)
], CongregationMeetingScheduleHistory.prototype, "createdAt", void 0);
__decorate([
    (0, typeorm_1.UpdateDateColumn)({ name: "updated_at" }),
    __metadata("design:type", Date)
], CongregationMeetingScheduleHistory.prototype, "updatedAt", void 0);
CongregationMeetingScheduleHistory = __decorate([
    (0, typeorm_1.Entity)("congregation_meeting_schedule_history"),
    (0, typeorm_1.Unique)("UQ_congregation_meeting_schedule_effective", ["congregation", "effectiveFrom"])
], CongregationMeetingScheduleHistory);
exports.CongregationMeetingScheduleHistory = CongregationMeetingScheduleHistory;
