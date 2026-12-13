"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveMeetingConfigForDate = void 0;
const dayjs_1 = __importDefault(require("dayjs"));
/**
 * Resolves the active meeting days and hours for a congregation on a specific date.
 * Uses the latest history entry whose effectiveFrom <= targetDate; otherwise falls
 * back to the congregation's base configuration.
 */
function resolveMeetingConfigForDate(congregation, targetDate) {
    var _a, _b, _c, _d;
    if (!congregation) {
        return {
            dayMeetingLifeAndMinistary: undefined,
            hourMeetingLifeAndMinistary: undefined,
            dayMeetingPublic: undefined,
            hourMeetingPublic: undefined,
        };
    }
    const targetDateStr = (0, dayjs_1.default)(targetDate).format("YYYY-MM-DD");
    const history = congregation.meetingScheduleHistory;
    if (!history || history.length === 0) {
        return {
            dayMeetingLifeAndMinistary: congregation.dayMeetingLifeAndMinistary,
            hourMeetingLifeAndMinistary: congregation.hourMeetingLifeAndMinistary,
            dayMeetingPublic: congregation.dayMeetingPublic,
            hourMeetingPublic: congregation.hourMeetingPublic,
        };
    }
    const sorted = [...history].sort((a, b) => String(a.effectiveFrom).localeCompare(String(b.effectiveFrom)));
    let activeEntry = null;
    for (const entry of sorted) {
        const entryDate = String(entry.effectiveFrom).slice(0, 10);
        if (entryDate <= targetDateStr) {
            activeEntry = entry;
        }
        else {
            break;
        }
    }
    if (!activeEntry) {
        return {
            dayMeetingLifeAndMinistary: congregation.dayMeetingLifeAndMinistary,
            hourMeetingLifeAndMinistary: congregation.hourMeetingLifeAndMinistary,
            dayMeetingPublic: congregation.dayMeetingPublic,
            hourMeetingPublic: congregation.hourMeetingPublic,
        };
    }
    return {
        dayMeetingLifeAndMinistary: (_a = activeEntry.dayMeetingLifeAndMinistary) !== null && _a !== void 0 ? _a : congregation.dayMeetingLifeAndMinistary,
        hourMeetingLifeAndMinistary: (_b = activeEntry.hourMeetingLifeAndMinistary) !== null && _b !== void 0 ? _b : congregation.hourMeetingLifeAndMinistary,
        dayMeetingPublic: (_c = activeEntry.dayMeetingPublic) !== null && _c !== void 0 ? _c : congregation.dayMeetingPublic,
        hourMeetingPublic: (_d = activeEntry.hourMeetingPublic) !== null && _d !== void 0 ? _d : congregation.hourMeetingPublic,
    };
}
exports.resolveMeetingConfigForDate = resolveMeetingConfigForDate;
