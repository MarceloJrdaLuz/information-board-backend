"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.MidweekScheduleService = exports.clearWorkbookWeeksCache = void 0;
const dayjs_1 = __importDefault(require("dayjs"));
const isoWeek_1 = __importDefault(require("dayjs/plugin/isoWeek"));
const isSameOrAfter_1 = __importDefault(require("dayjs/plugin/isSameOrAfter"));
const isSameOrBefore_1 = __importDefault(require("dayjs/plugin/isSameOrBefore"));
const typeorm_1 = require("typeorm");
const SpecialEventController_1 = require("../../controllers/SpecialEventController");
const data_source_1 = require("../../data-source");
const MidweekMeetingPart_1 = require("../../entities/MidweekMeetingPart");
const MidweekSchedule_1 = require("../../entities/MidweekSchedule");
const MidweekWorkbookPart_1 = require("../../entities/MidweekWorkbookPart");
const midweekMeetingPartRepository_1 = require("../../repositories/midweekMeetingPartRepository");
const midweekScheduleRepository_1 = require("../../repositories/midweekScheduleRepository");
const midweekWorkbookWeekRepository_1 = require("../../repositories/midweekWorkbookWeekRepository");
const specialEventRepository_1 = require("../../repositories/specialEventRepository");
dayjs_1.default.extend(isoWeek_1.default);
dayjs_1.default.extend(isSameOrBefore_1.default);
dayjs_1.default.extend(isSameOrAfter_1.default);
const WORKBOOK_WEEKS_CACHE_TTL_MS = 30 * 60 * 1000;
const workbookWeeksCache = new Map();
function clearWorkbookWeeksCache() {
    workbookWeeksCache.clear();
}
exports.clearWorkbookWeeksCache = clearWorkbookWeeksCache;
class MidweekScheduleService {
    createScheduleWithMinimalPublishersQuery() {
        return midweekScheduleRepository_1.midweekScheduleRepository
            .createQueryBuilder("schedule")
            .leftJoin("schedule.chairman", "chairman")
            .addSelect(["chairman.id", "chairman.fullName", "chairman.nickname"])
            .leftJoin("schedule.openingPrayer", "openingPrayer")
            .addSelect(["openingPrayer.id", "openingPrayer.fullName", "openingPrayer.nickname"])
            .leftJoin("schedule.closingPrayer", "closingPrayer")
            .addSelect(["closingPrayer.id", "closingPrayer.fullName", "closingPrayer.nickname"])
            .leftJoin("schedule.auxCounselor1", "auxCounselor1")
            .addSelect(["auxCounselor1.id", "auxCounselor1.fullName", "auxCounselor1.nickname"])
            .leftJoin("schedule.auxCounselor2", "auxCounselor2")
            .addSelect(["auxCounselor2.id", "auxCounselor2.fullName", "auxCounselor2.nickname"])
            .leftJoin("schedule.cbsConductor", "cbsConductor")
            .addSelect(["cbsConductor.id", "cbsConductor.fullName", "cbsConductor.nickname"])
            .leftJoin("schedule.cbsReader", "cbsReader")
            .addSelect(["cbsReader.id", "cbsReader.fullName", "cbsReader.nickname"])
            .leftJoinAndSelect("schedule.parts", "parts")
            .leftJoin("parts.assignedPublisher", "assignedPublisher")
            .addSelect(["assignedPublisher.id", "assignedPublisher.fullName", "assignedPublisher.nickname"])
            .leftJoin("parts.assistantPublisher", "assistantPublisher")
            .addSelect(["assistantPublisher.id", "assistantPublisher.fullName", "assistantPublisher.nickname"])
            .orderBy("parts.orderIndex", "ASC");
    }
    async getOrGenerateMonthSchedules(congregationId, year, month) {
        const startDate = (0, dayjs_1.default)(`${year}-${String(month).padStart(2, '0')}-01`).startOf('month');
        const endDate = startDate.endOf('month');
        const firstDayRange = startDate.subtract(7, 'day').format('YYYY-MM-DD');
        const lastDayRange = endDate.add(7, 'day').format('YYYY-MM-DD');
        const cacheKey = `${firstDayRange}:${lastDayRange}`;
        const now = Date.now();
        const cachedWorkbook = workbookWeeksCache.get(cacheKey);
        let workbookWeeks;
        if (cachedWorkbook && cachedWorkbook.expiresAt > now) {
            workbookWeeks = cachedWorkbook.weeks;
        }
        else {
            workbookWeeks = await midweekWorkbookWeekRepository_1.midweekWorkbookWeekRepository.find({
                where: {
                    weekDate: (0, typeorm_1.Between)(firstDayRange, lastDayRange)
                },
                relations: ["parts"]
            });
            workbookWeeksCache.set(cacheKey, {
                weeks: workbookWeeks,
                expiresAt: now + WORKBOOK_WEEKS_CACHE_TTL_MS
            });
        }
        const existingSchedules = await this.createScheduleWithMinimalPublishersQuery()
            .where("schedule.congregation_id = :congregationId", { congregationId })
            .andWhere("schedule.weekDate BETWEEN :firstDayRange AND :lastDayRange", {
            firstDayRange,
            lastDayRange
        })
            .getMany();
        const existingMap = new Map();
        existingSchedules.forEach(s => {
            if (s.parts) {
                s.parts.sort((a, b) => { var _a, _b; return ((_a = a.orderIndex) !== null && _a !== void 0 ? _a : 0) - ((_b = b.orderIndex) !== null && _b !== void 0 ? _b : 0); });
            }
            existingMap.set(s.weekDate, s);
        });
        const schedulesToReturn = [];
        for (const wbWeek of workbookWeeks) {
            const weekStart = (0, dayjs_1.default)(wbWeek.weekDate).startOf('day');
            const weekEnd = weekStart.add(6, 'day').endOf('day');
            const isWeekInMonth = weekStart.isSameOrBefore(endDate) && weekEnd.isSameOrAfter(startDate);
            if (existingMap.has(wbWeek.weekDate)) {
                const existing = existingMap.get(wbWeek.weekDate);
                await this.syncMissingMinistryTeachingParts(existing, wbWeek);
                if (isWeekInMonth) {
                    schedulesToReturn.push(existing);
                }
                continue;
            }
            const newSchedule = await this.instantiateScheduleFromWorkbook(congregationId, wbWeek);
            if (isWeekInMonth) {
                schedulesToReturn.push(newSchedule);
            }
        }
        // Sincroniza automaticamente com eventos especiais da congregação
        try {
            const specialEvents = await specialEventRepository_1.specialEventRepository.find({
                where: {
                    congregation_id: congregationId,
                    startDate: (0, typeorm_1.LessThanOrEqual)(lastDayRange),
                    endDate: (0, typeorm_1.MoreThanOrEqual)(firstDayRange)
                }
            });
            for (const schedule of schedulesToReturn) {
                const schedWeekStart = (0, dayjs_1.default)(schedule.weekDate).startOf("isoWeek");
                const schedWeekEnd = (0, dayjs_1.default)(schedule.weekDate).endOf("isoWeek");
                const matchingEvent = specialEvents.find(ev => {
                    const evStart = (0, dayjs_1.default)(ev.startDate);
                    const evEnd = (0, dayjs_1.default)(ev.endDate);
                    if (ev.affectsWholeWeek) {
                        return evStart.startOf("isoWeek").isSameOrBefore(schedWeekEnd) && evEnd.endOf("isoWeek").isSameOrAfter(schedWeekStart);
                    }
                    return evStart.isSameOrBefore(schedWeekEnd) && evEnd.isSameOrAfter(schedWeekStart);
                });
                if (matchingEvent && (matchingEvent.cancelMidweekMeeting || matchingEvent.isCircuitOverseerVisit)) {
                    if (!schedule.isSpecial || schedule.specialName !== matchingEvent.title) {
                        schedule.isSpecial = true;
                        schedule.specialName = matchingEvent.title;
                        if (matchingEvent.cancelMidweekMeeting) {
                            schedule.specialType = (0, SpecialEventController_1.mapSpecialEventTypeToMidweek)(matchingEvent.type);
                        }
                        else if (matchingEvent.isCircuitOverseerVisit) {
                            schedule.specialType = MidweekSchedule_1.MidweekSpecialType.CIRCUIT_OVERSEER_VISIT;
                        }
                        await midweekScheduleRepository_1.midweekScheduleRepository.save(schedule);
                    }
                }
                else if (schedule.isSpecial) {
                    // Não há evento especial ativo para esta semana. Reverte para reunião normal!
                    schedule.isSpecial = false;
                    schedule.specialType = MidweekSchedule_1.MidweekSpecialType.NONE;
                    schedule.specialName = null;
                    await midweekScheduleRepository_1.midweekScheduleRepository.save(schedule);
                }
            }
        }
        catch (error) {
            console.error("Erro ao sincronizar eventos especiais em MidweekScheduleService:", error);
        }
        return schedulesToReturn.sort((a, b) => a.weekDate.localeCompare(b.weekDate));
    }
    async syncMissingMinistryTeachingParts(schedule, wbWeek) {
        var _a, _b;
        const teachingWbParts = (wbWeek.parts || []).filter(wp => wp.section === MidweekWorkbookPart_1.MidweekSection.MINISTRY && wp.partType === MidweekWorkbookPart_1.MidweekPartType.TALK);
        if (teachingWbParts.length === 0)
            return;
        const existingParts = schedule.parts || [];
        const roomsInSchedule = [MidweekMeetingPart_1.MidweekRoom.MAIN];
        if (existingParts.some(p => p.room === MidweekMeetingPart_1.MidweekRoom.AUXILIARY_1)) {
            roomsInSchedule.push(MidweekMeetingPart_1.MidweekRoom.AUXILIARY_1);
        }
        if (existingParts.some(p => p.room === MidweekMeetingPart_1.MidweekRoom.AUXILIARY_2)) {
            roomsInSchedule.push(MidweekMeetingPart_1.MidweekRoom.AUXILIARY_2);
        }
        const newPartsToSave = [];
        const partsToShift = [];
        for (const room of roomsInSchedule) {
            const roomParts = existingParts.filter(p => p.room === room);
            for (const wp of teachingWbParts) {
                const alreadyExists = roomParts.some(p => p.workbook_part_id === wp.id ||
                    (p.section === MidweekWorkbookPart_1.MidweekSection.MINISTRY &&
                        p.partType === MidweekWorkbookPart_1.MidweekPartType.TALK &&
                        p.title.trim().toLowerCase() === wp.title.trim().toLowerCase()));
                if (alreadyExists)
                    continue;
                for (const ep of roomParts) {
                    if (ep.section === MidweekWorkbookPart_1.MidweekSection.MINISTRY && ((_a = ep.orderIndex) !== null && _a !== void 0 ? _a : 0) >= wp.orderIndex) {
                        ep.orderIndex = ((_b = ep.orderIndex) !== null && _b !== void 0 ? _b : 0) + 1;
                        if (!partsToShift.includes(ep)) {
                            partsToShift.push(ep);
                        }
                    }
                }
                const mp = new MidweekMeetingPart_1.MidweekMeetingPart();
                mp.schedule_id = schedule.id;
                mp.workbook_part_id = wp.id;
                mp.section = wp.section;
                mp.partType = wp.partType;
                mp.title = wp.title;
                mp.sourceMaterial = wp.sourceMaterial;
                mp.timeMinutes = wp.timeMinutes;
                mp.lessonNumber = wp.lessonNumber;
                mp.studyPoint = wp.studyPoint;
                mp.studyPointDescription = wp.studyPointDescription;
                mp.brochure = wp.brochure;
                mp.requiresAssistant = wp.requiresAssistant;
                mp.method = wp.method;
                mp.prompts = wp.prompts;
                mp.orderIndex = wp.orderIndex;
                mp.room = room;
                mp.isActive = true;
                mp.isCompleted = false;
                newPartsToSave.push(mp);
            }
        }
        if (partsToShift.length > 0) {
            await midweekMeetingPartRepository_1.midweekMeetingPartRepository.save(partsToShift);
        }
        if (newPartsToSave.length > 0) {
            const savedNewParts = await midweekMeetingPartRepository_1.midweekMeetingPartRepository.save(newPartsToSave);
            schedule.parts = [...existingParts, ...savedNewParts].sort((a, b) => { var _a, _b; return ((_a = a.orderIndex) !== null && _a !== void 0 ? _a : 0) - ((_b = b.orderIndex) !== null && _b !== void 0 ? _b : 0); });
        }
    }
    async instantiateScheduleFromWorkbook(congregationId, wbWeek) {
        return await data_source_1.AppDataSource.transaction(async (manager) => {
            const schedule = new MidweekSchedule_1.MidweekSchedule();
            schedule.congregation_id = congregationId;
            schedule.workbook_week_id = wbWeek.id;
            schedule.weekDate = wbWeek.weekDate;
            schedule.meetingDate = wbWeek.weekDate;
            schedule.weeklyBibleReading = wbWeek.weeklyBibleReading;
            schedule.watchtowerStudyTheme = wbWeek.watchtowerStudyTheme;
            schedule.songOpen = wbWeek.songOpen;
            schedule.songMiddle = wbWeek.songMiddle;
            schedule.songEnd = wbWeek.songEnd;
            schedule.isSpecial = false;
            schedule.specialType = MidweekSchedule_1.MidweekSpecialType.NONE;
            const savedSchedule = await manager.save(MidweekSchedule_1.MidweekSchedule, schedule);
            if (wbWeek.parts && wbWeek.parts.length > 0) {
                const meetingParts = wbWeek.parts.map(wp => {
                    const mp = new MidweekMeetingPart_1.MidweekMeetingPart();
                    mp.schedule_id = savedSchedule.id;
                    mp.workbook_part_id = wp.id;
                    mp.section = wp.section;
                    mp.partType = wp.partType;
                    mp.title = wp.title;
                    mp.sourceMaterial = wp.sourceMaterial;
                    mp.timeMinutes = wp.timeMinutes;
                    mp.lessonNumber = wp.lessonNumber;
                    mp.studyPoint = wp.studyPoint;
                    mp.studyPointDescription = wp.studyPointDescription;
                    mp.brochure = wp.brochure;
                    mp.requiresAssistant = wp.requiresAssistant;
                    mp.method = wp.method;
                    mp.prompts = wp.prompts;
                    mp.room = MidweekMeetingPart_1.MidweekRoom.MAIN;
                    mp.orderIndex = wp.orderIndex;
                    mp.isActive = true;
                    mp.isCompleted = false;
                    return mp;
                });
                savedSchedule.parts = await manager.save(MidweekMeetingPart_1.MidweekMeetingPart, meetingParts);
            }
            else {
                savedSchedule.parts = [];
            }
            return savedSchedule;
        });
    }
    async getScheduleById(scheduleId, congregationId) {
        const schedule = await this.createScheduleWithMinimalPublishersQuery()
            .where("schedule.id = :scheduleId", { scheduleId })
            .andWhere("schedule.congregation_id = :congregationId", { congregationId })
            .getOne();
        if (!schedule) {
            throw new Error("Programação não encontrada.");
        }
        return schedule;
    }
    async updateSchedule(scheduleId, congregationId, data) {
        const schedule = await this.getScheduleById(scheduleId, congregationId);
        if (data.meetingDate !== undefined)
            schedule.meetingDate = data.meetingDate;
        if (data.isSpecial !== undefined)
            schedule.isSpecial = data.isSpecial;
        if (data.specialType !== undefined)
            schedule.specialType = data.specialType;
        if (data.specialName !== undefined)
            schedule.specialName = data.specialName;
        if (data.notes !== undefined)
            schedule.notes = data.notes;
        if (data.songOpen !== undefined)
            schedule.songOpen = data.songOpen;
        if (data.songMiddle !== undefined)
            schedule.songMiddle = data.songMiddle;
        if (data.songEnd !== undefined)
            schedule.songEnd = data.songEnd;
        // Se a semana for marcada como Assembleia, Congresso, Celebração ou evento especial sem reunião:
        // Limpa automaticamente todos os participantes designados da reunião!
        const clearsParticipants = schedule.isSpecial === true &&
            schedule.specialType !== MidweekSchedule_1.MidweekSpecialType.NONE &&
            schedule.specialType !== MidweekSchedule_1.MidweekSpecialType.CIRCUIT_OVERSEER_VISIT;
        if (clearsParticipants) {
            schedule.chairman = null;
            schedule.chairman_id = null;
            schedule.custom_chairman_name = null;
            schedule.openingPrayer = null;
            schedule.opening_prayer_id = null;
            schedule.custom_opening_prayer_name = null;
            schedule.closingPrayer = null;
            schedule.closing_prayer_id = null;
            schedule.custom_closing_prayer_name = null;
            schedule.auxCounselor1 = null;
            schedule.aux_counselor_1_id = null;
            schedule.custom_aux_counselor_1_name = null;
            schedule.auxCounselor2 = null;
            schedule.aux_counselor_2_id = null;
            schedule.custom_aux_counselor_2_name = null;
            schedule.cbsConductor = null;
            schedule.cbs_conductor_id = null;
            schedule.custom_cbs_conductor_name = null;
            schedule.cbsReader = null;
            schedule.cbs_reader_id = null;
            schedule.custom_cbs_reader_name = null;
            // Desmarca todos os oradores/ajudantes das partes desta semana
            await midweekMeetingPartRepository_1.midweekMeetingPartRepository
                .createQueryBuilder()
                .update(MidweekMeetingPart_1.MidweekMeetingPart)
                .set({
                assigned_publisher_id: null,
                assistant_publisher_id: null,
                custom_speaker_name: null,
                custom_assistant_name: null
            })
                .where("schedule_id = :scheduleId", { scheduleId: schedule.id })
                .execute();
        }
        else {
            if (data.chairman_id !== undefined) {
                schedule.chairman_id = data.chairman_id;
                schedule.chairman = data.chairman_id ? { id: data.chairman_id } : null;
                if (data.chairman_id)
                    schedule.custom_chairman_name = null;
            }
            if (data.custom_chairman_name !== undefined) {
                schedule.custom_chairman_name = data.custom_chairman_name;
                if (data.custom_chairman_name) {
                    schedule.chairman_id = null;
                    schedule.chairman = null;
                }
            }
            if (data.opening_prayer_id !== undefined) {
                schedule.opening_prayer_id = data.opening_prayer_id;
                schedule.openingPrayer = data.opening_prayer_id ? { id: data.opening_prayer_id } : null;
                if (data.opening_prayer_id)
                    schedule.custom_opening_prayer_name = null;
            }
            if (data.custom_opening_prayer_name !== undefined) {
                schedule.custom_opening_prayer_name = data.custom_opening_prayer_name;
                if (data.custom_opening_prayer_name) {
                    schedule.opening_prayer_id = null;
                    schedule.openingPrayer = null;
                }
            }
            if (data.closing_prayer_id !== undefined) {
                schedule.closing_prayer_id = data.closing_prayer_id;
                schedule.closingPrayer = data.closing_prayer_id ? { id: data.closing_prayer_id } : null;
                if (data.closing_prayer_id)
                    schedule.custom_closing_prayer_name = null;
            }
            if (data.custom_closing_prayer_name !== undefined) {
                schedule.custom_closing_prayer_name = data.custom_closing_prayer_name;
                if (data.custom_closing_prayer_name) {
                    schedule.closing_prayer_id = null;
                    schedule.closingPrayer = null;
                }
            }
            if (data.aux_counselor_1_id !== undefined) {
                schedule.aux_counselor_1_id = data.aux_counselor_1_id;
                schedule.auxCounselor1 = data.aux_counselor_1_id ? { id: data.aux_counselor_1_id } : null;
                if (data.aux_counselor_1_id)
                    schedule.custom_aux_counselor_1_name = null;
            }
            if (data.custom_aux_counselor_1_name !== undefined) {
                schedule.custom_aux_counselor_1_name = data.custom_aux_counselor_1_name;
                if (data.custom_aux_counselor_1_name) {
                    schedule.aux_counselor_1_id = null;
                    schedule.auxCounselor1 = null;
                }
            }
            if (data.aux_counselor_2_id !== undefined) {
                schedule.aux_counselor_2_id = data.aux_counselor_2_id;
                schedule.auxCounselor2 = data.aux_counselor_2_id ? { id: data.aux_counselor_2_id } : null;
                if (data.aux_counselor_2_id)
                    schedule.custom_aux_counselor_2_name = null;
            }
            if (data.custom_aux_counselor_2_name !== undefined) {
                schedule.custom_aux_counselor_2_name = data.custom_aux_counselor_2_name;
                if (data.custom_aux_counselor_2_name) {
                    schedule.aux_counselor_2_id = null;
                    schedule.auxCounselor2 = null;
                }
            }
            if (data.cbs_conductor_id !== undefined) {
                schedule.cbs_conductor_id = data.cbs_conductor_id;
                schedule.cbsConductor = data.cbs_conductor_id ? { id: data.cbs_conductor_id } : null;
                if (data.cbs_conductor_id)
                    schedule.custom_cbs_conductor_name = null;
            }
            if (data.custom_cbs_conductor_name !== undefined) {
                schedule.custom_cbs_conductor_name = data.custom_cbs_conductor_name;
                if (data.custom_cbs_conductor_name) {
                    schedule.cbs_conductor_id = null;
                    schedule.cbsConductor = null;
                }
            }
            if (data.cbs_reader_id !== undefined) {
                schedule.cbs_reader_id = data.cbs_reader_id;
                schedule.cbsReader = data.cbs_reader_id ? { id: data.cbs_reader_id } : null;
                if (data.cbs_reader_id)
                    schedule.custom_cbs_reader_name = null;
            }
            if (data.custom_cbs_reader_name !== undefined) {
                schedule.custom_cbs_reader_name = data.custom_cbs_reader_name;
                if (data.custom_cbs_reader_name) {
                    schedule.cbs_reader_id = null;
                    schedule.cbsReader = null;
                }
            }
        }
        await midweekScheduleRepository_1.midweekScheduleRepository.save(schedule);
        return this.getScheduleById(scheduleId, congregationId);
    }
    async updatePart(partId, congregationId, data) {
        const part = await midweekMeetingPartRepository_1.midweekMeetingPartRepository.findOne({
            where: { id: partId },
            relations: ["schedule"]
        });
        if (!part || part.schedule.congregation_id !== congregationId) {
            throw new Error("Parte da reunião não encontrada.");
        }
        if (data.assigned_publisher_id !== undefined) {
            part.assigned_publisher_id = data.assigned_publisher_id;
            if (data.assigned_publisher_id) {
                part.custom_speaker_name = null;
            }
        }
        if (data.custom_speaker_name !== undefined) {
            part.custom_speaker_name = data.custom_speaker_name;
            if (data.custom_speaker_name) {
                part.assigned_publisher_id = null;
                part.assignedPublisher = null;
            }
        }
        if (data.assistant_publisher_id !== undefined) {
            part.assistant_publisher_id = data.assistant_publisher_id;
            if (data.assistant_publisher_id) {
                part.custom_assistant_name = null;
            }
        }
        if (data.custom_assistant_name !== undefined) {
            part.custom_assistant_name = data.custom_assistant_name;
            if (data.custom_assistant_name) {
                part.assistant_publisher_id = null;
                part.assistantPublisher = null;
            }
        }
        if (data.room !== undefined)
            part.room = data.room;
        if (data.title !== undefined) {
            part.title = data.title;
            if (part.room === MidweekMeetingPart_1.MidweekRoom.MAIN && part.orderIndex !== undefined && part.orderIndex !== null) {
                await midweekMeetingPartRepository_1.midweekMeetingPartRepository.update({
                    schedule_id: part.schedule_id,
                    orderIndex: part.orderIndex,
                    section: part.section
                }, { title: data.title });
            }
        }
        if (data.sourceMaterial !== undefined)
            part.sourceMaterial = data.sourceMaterial;
        if (data.timeMinutes !== undefined)
            part.timeMinutes = data.timeMinutes;
        if (data.lessonNumber !== undefined)
            part.lessonNumber = data.lessonNumber;
        if (data.studyPoint !== undefined)
            part.studyPoint = data.studyPoint;
        if (data.studyPointDescription !== undefined)
            part.studyPointDescription = data.studyPointDescription;
        if (data.brochure !== undefined)
            part.brochure = data.brochure;
        if (data.requiresAssistant !== undefined)
            part.requiresAssistant = data.requiresAssistant;
        if (data.method !== undefined)
            part.method = data.method;
        if (data.isActive !== undefined)
            part.isActive = data.isActive;
        if (data.isCompleted !== undefined)
            part.isCompleted = data.isCompleted;
        if (data.orderIndex !== undefined)
            part.orderIndex = data.orderIndex;
        await midweekMeetingPartRepository_1.midweekMeetingPartRepository.save(part);
        const updatedPart = await midweekMeetingPartRepository_1.midweekMeetingPartRepository.findOne({
            where: { id: partId },
            relations: ["assignedPublisher", "assistantPublisher"]
        });
        return updatedPart;
    }
    async createCustomPart(scheduleId, congregationId, partData) {
        const schedule = await this.getScheduleById(scheduleId, congregationId);
        const newPart = new MidweekMeetingPart_1.MidweekMeetingPart();
        newPart.schedule_id = schedule.id;
        newPart.section = partData.section || MidweekWorkbookPart_1.MidweekSection.LIVING;
        newPart.partType = partData.partType || MidweekWorkbookPart_1.MidweekPartType.CUSTOM;
        newPart.title = partData.title || "Parte Personalizada";
        newPart.sourceMaterial = partData.sourceMaterial || null;
        newPart.timeMinutes = partData.timeMinutes || 5;
        newPart.method = partData.method || "Discurso";
        newPart.room = partData.room || MidweekMeetingPart_1.MidweekRoom.MAIN;
        newPart.requiresAssistant = partData.requiresAssistant || false;
        newPart.assigned_publisher_id = partData.assigned_publisher_id || null;
        newPart.assistant_publisher_id = partData.assistant_publisher_id || null;
        newPart.custom_speaker_name = partData.custom_speaker_name || null;
        newPart.custom_assistant_name = partData.custom_assistant_name || null;
        newPart.orderIndex = partData.orderIndex || 99;
        newPart.isActive = true;
        return await midweekMeetingPartRepository_1.midweekMeetingPartRepository.save(newPart);
    }
    async deletePart(partId, congregationId) {
        const part = await midweekMeetingPartRepository_1.midweekMeetingPartRepository.findOne({
            where: { id: partId },
            relations: ["schedule"]
        });
        if (!part || part.schedule.congregation_id !== congregationId) {
            throw new Error("Parte não encontrada.");
        }
        await midweekMeetingPartRepository_1.midweekMeetingPartRepository.remove(part);
    }
    async duplicateStudentPartsForRoom(scheduleId, congregationId, targetRoom) {
        const schedule = await this.getScheduleById(scheduleId, congregationId);
        const mainStudentParts = schedule.parts.filter(p => (p.section === MidweekWorkbookPart_1.MidweekSection.MINISTRY || p.partType === MidweekWorkbookPart_1.MidweekPartType.BIBLE_READING) &&
            p.room === MidweekMeetingPart_1.MidweekRoom.MAIN &&
            p.partType !== MidweekWorkbookPart_1.MidweekPartType.WHAT_WOULD_YOU_SAY);
        const createdParts = [];
        for (const mainPart of mainStudentParts) {
            const exists = schedule.parts.some(p => p.room === targetRoom && p.orderIndex === mainPart.orderIndex && p.title === mainPart.title);
            if (!exists) {
                const roomPart = new MidweekMeetingPart_1.MidweekMeetingPart();
                roomPart.schedule_id = schedule.id;
                roomPart.workbook_part_id = mainPart.workbook_part_id;
                roomPart.section = mainPart.section;
                roomPart.partType = mainPart.partType;
                roomPart.title = mainPart.title;
                roomPart.sourceMaterial = mainPart.sourceMaterial;
                roomPart.timeMinutes = mainPart.timeMinutes;
                roomPart.lessonNumber = mainPart.lessonNumber;
                roomPart.studyPoint = mainPart.studyPoint;
                roomPart.studyPointDescription = mainPart.studyPointDescription;
                roomPart.brochure = mainPart.brochure;
                roomPart.requiresAssistant = mainPart.requiresAssistant;
                roomPart.method = mainPart.method;
                roomPart.prompts = mainPart.prompts;
                roomPart.room = targetRoom;
                roomPart.orderIndex = mainPart.orderIndex;
                roomPart.isActive = true;
                createdParts.push(roomPart);
            }
        }
        if (createdParts.length > 0) {
            return await midweekMeetingPartRepository_1.midweekMeetingPartRepository.save(createdParts);
        }
        return [];
    }
}
exports.MidweekScheduleService = MidweekScheduleService;
