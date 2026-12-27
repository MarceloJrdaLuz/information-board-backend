import dayjs from "dayjs";
import isoWeek from "dayjs/plugin/isoWeek";
import { Congregation } from "../entities/Congregation";

dayjs.extend(isoWeek);
import { CongregationMeetingScheduleHistory } from "../entities/CongregationMeetingScheduleHistory";
import { EndweekDays, MidweekDays } from "../types/enumWeekDays";

export interface ResolvedMeetingConfig {
    dayMeetingLifeAndMinistary: MidweekDays | null | undefined;
    hourMeetingLifeAndMinistary: string | null | undefined;
    dayMeetingPublic: EndweekDays | null | undefined;
    hourMeetingPublic: string | null | undefined;
}

type CongregationWithHistory = Pick<
    Congregation,
    | "dayMeetingLifeAndMinistary"
    | "hourMeetingLifeAndMinistary"
    | "dayMeetingPublic"
    | "hourMeetingPublic"
> & {
    meetingScheduleHistory?: CongregationMeetingScheduleHistory[] | null;
};

/**
 * Resolves the active meeting days and hours for a congregation on a specific date.
 * Uses the latest history entry whose effectiveFrom <= targetDate; otherwise falls
 * back to the congregation's base configuration.
 */
export function resolveMeetingConfigForDate(
    congregation: CongregationWithHistory | null | undefined,
    targetDate: string | Date | dayjs.Dayjs
): ResolvedMeetingConfig {
    if (!congregation) {
        return {
            dayMeetingLifeAndMinistary: undefined,
            hourMeetingLifeAndMinistary: undefined,
            dayMeetingPublic: undefined,
            hourMeetingPublic: undefined,
        };
    }

    const targetDateStr = dayjs(targetDate).format("YYYY-MM-DD");
    const history = congregation.meetingScheduleHistory;

    if (!history || history.length === 0) {
        return {
            dayMeetingLifeAndMinistary: congregation.dayMeetingLifeAndMinistary,
            hourMeetingLifeAndMinistary: congregation.hourMeetingLifeAndMinistary,
            dayMeetingPublic: congregation.dayMeetingPublic,
            hourMeetingPublic: congregation.hourMeetingPublic,
        };
    }

    const sorted = [...history].sort((a, b) =>
        String(a.effectiveFrom).localeCompare(String(b.effectiveFrom))
    );

    let activeEntry: CongregationMeetingScheduleHistory | null = null;
    for (const entry of sorted) {
        const entryDate = String(entry.effectiveFrom).slice(0, 10);
        if (entryDate <= targetDateStr) {
            activeEntry = entry;
        } else {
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
        dayMeetingLifeAndMinistary:
            activeEntry.dayMeetingLifeAndMinistary ?? congregation.dayMeetingLifeAndMinistary,
        hourMeetingLifeAndMinistary:
            activeEntry.hourMeetingLifeAndMinistary ?? congregation.hourMeetingLifeAndMinistary,
        dayMeetingPublic:
            activeEntry.dayMeetingPublic ?? congregation.dayMeetingPublic,
        hourMeetingPublic:
            activeEntry.hourMeetingPublic ?? congregation.hourMeetingPublic,
    };
}

const PUBLIC_DAY_ISO_MAP: Record<EndweekDays, number> = {
    [EndweekDays.SABADO]: 6,
    [EndweekDays.DOMINGO]: 7,
};

export function isDateMatchingPublicMeetingDay(
    congregation: CongregationWithHistory | null | undefined,
    date: string | Date | dayjs.Dayjs
): boolean {
    if (!congregation) return true;
    const d = dayjs(date);
    const resolved = resolveMeetingConfigForDate(congregation, d.endOf("isoWeek"));
    if (!resolved.dayMeetingPublic) return true;
    const targetIsoDay = PUBLIC_DAY_ISO_MAP[resolved.dayMeetingPublic];
    return targetIsoDay ? d.isoWeekday() === targetIsoDay : true;
}
