"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const dayjs_1 = __importDefault(require("dayjs"));
const moment_1 = __importDefault(require("moment"));
const typeorm_1 = require("typeorm");
const Notification_1 = require("../../entities/Notification");
const WeekendSchedule_1 = require("../../entities/WeekendSchedule");
const normalize_1 = require("../../functions/normalize");
const api_errors_1 = require("../../helpers/api-errors");
const handleWeekend_1 = require("../../helpers/handleWeekend");
const resolveMeetingConfig_1 = require("../../helpers/resolveMeetingConfig");
const messageErrors_1 = require("../../helpers/messageErrors");
const months_1 = require("../../helpers/months");
const congregationRepository_1 = require("../../repositories/congregationRepository");
const externalTalkRepository_1 = require("../../repositories/externalTalkRepository");
const hospitalityAssignmentRepository_1 = require("../../repositories/hospitalityAssignmentRepository");
const publisherRepository_1 = require("../../repositories/publisherRepository");
const speakerRepository_1 = require("../../repositories/speakerRepository");
const specialEventRepository_1 = require("../../repositories/specialEventRepository");
const midweekWorkbookWeekRepository_1 = require("../../repositories/midweekWorkbookWeekRepository");
const talkRepository_1 = require("../../repositories/talkRepository");
const weekendScheduleRepository_1 = require("../../repositories/weekendScheduleRepository");
const SpecialEventController_1 = require("../SpecialEventController");
const pushHelper_1 = require("./pushHelper");
class WeekendScheduleController {
    async create(req, res) {
        var _a, _b, _c, _d, _e, _f, _g, _h, _j;
        const { congregation_id } = req.params;
        const { schedules } = req.body;
        if (!schedules || schedules.length === 0) {
            throw new api_errors_1.BadRequestError("Schedules array is required");
        }
        const schedulesToSave = [];
        let groupIndex = 0;
        for (const item of schedules) {
            const scheduleDate = (0, moment_1.default)(item.date).format("YYYY-MM-DD");
            const existing = await weekendScheduleRepository_1.weekendScheduleRepository.findOne({
                where: { date: scheduleDate, congregation: { id: congregation_id } },
            });
            if (existing)
                throw new api_errors_1.BadRequestError(`A schedule already exists for ${scheduleDate}`);
            // Busca relacionamentos em paralelo
            const [speaker, talk, chairman, reader, visitingCongregation] = await Promise.all([
                item.speaker_id
                    ? speakerRepository_1.speakerRepository.findOne({
                        where: { id: item.speaker_id },
                        relations: ["originCongregation"],
                    })
                    : null,
                item.talk_id ? talkRepository_1.talkRepository.findOneBy({ id: item.talk_id }) : null,
                item.chairman_id ? publisherRepository_1.publisherRepository.findOneBy({ id: item.chairman_id }) : null,
                item.reader_id ? publisherRepository_1.publisherRepository.findOneBy({ id: item.reader_id }) : null,
                item.visitingCongregation_id
                    ? congregationRepository_1.congregationRepository.findOneBy({ id: item.visitingCongregation_id })
                    : null,
            ]);
            if (item.speaker_id && !speaker)
                throw new api_errors_1.NotFoundError(`Speaker ${item.speaker_id} not found`);
            if (speaker && visitingCongregation && speaker.originCongregation.id !== visitingCongregation.id) {
                throw new api_errors_1.BadRequestError(`Speaker ${speaker.fullName} does not belong to the visiting congregation ${visitingCongregation.name}`);
            }
            if (item.talk_id && !talk)
                throw new api_errors_1.NotFoundError(`Talk ${item.talk_id} not found`);
            if (item.chairman_id && !chairman)
                throw new api_errors_1.NotFoundError(`Chairman ${item.chairman_id} not found`);
            if (item.reader_id && !reader)
                throw new api_errors_1.NotFoundError(`Reader ${item.reader_id} not found`);
            const newSchedule = weekendScheduleRepository_1.weekendScheduleRepository.create({
                date: scheduleDate,
                speaker,
                visitingCongregation,
                talk,
                chairman,
                reader,
                watchTowerStudyTitle: (_a = item.watchTowerStudyTitle) !== null && _a !== void 0 ? _a : null,
                congregation: { id: congregation_id },
                isSpecial: (_b = item.isSpecial) !== null && _b !== void 0 ? _b : false,
                specialName: (_c = item.specialName) !== null && _c !== void 0 ? _c : null,
                manualSpeaker: (_d = item.manualSpeaker) !== null && _d !== void 0 ? _d : null,
                manualTalk: (_e = item.manualTalk) !== null && _e !== void 0 ? _e : null,
            });
            schedulesToSave.push(newSchedule);
        }
        const savedSchedules = await weekendScheduleRepository_1.weekendScheduleRepository.save(schedulesToSave);
        // Dispara notificações push imediatas agregadas
        const eventsByUser = new Map();
        for (const schedule of savedSchedules) {
            const dateFmt = (0, dayjs_1.default)(schedule.date).format("DD/MM/YYYY");
            const strDate = String(schedule.date);
            if ((_f = schedule.chairman) === null || _f === void 0 ? void 0 : _f.id) {
                (0, pushHelper_1.addPushEvent)(eventsByUser, schedule.chairman.id, { type: 'NEW', role: 'Presidente', dateFmt, notifType: Notification_1.NotificationType.CHAIRMAN, url: "/dashboard", date: strDate });
            }
            if ((_g = schedule.reader) === null || _g === void 0 ? void 0 : _g.id) {
                (0, pushHelper_1.addPushEvent)(eventsByUser, schedule.reader.id, { type: 'NEW', role: 'Leitor', dateFmt, notifType: Notification_1.NotificationType.READING, url: "/dashboard", date: strDate });
            }
            if ((_j = (_h = schedule.speaker) === null || _h === void 0 ? void 0 : _h.publisher) === null || _j === void 0 ? void 0 : _j.id) {
                (0, pushHelper_1.addPushEvent)(eventsByUser, schedule.speaker.publisher.id, { type: 'NEW', role: 'Orador', dateFmt, notifType: Notification_1.NotificationType.SPEAKER, url: "/dashboard", date: strDate });
            }
        }
        await (0, pushHelper_1.dispatchAggregatedPushes)(eventsByUser);
        return res.status(201).json(savedSchedules);
    }
    async update(req, res) {
        var _a, _b, _c, _d, _e;
        const { schedules } = req.body;
        if (!schedules || schedules.length === 0)
            throw new api_errors_1.BadRequestError("Schedules array is required");
        const schedulesToSave = [];
        const eventsByUser = new Map();
        for (const item of schedules) {
            if (!item.id)
                throw new api_errors_1.BadRequestError("Schedule ID is required for update");
            const schedule = await weekendScheduleRepository_1.weekendScheduleRepository.findOne({
                where: { id: item.id },
                relations: ["speaker", "talk", "chairman", "reader", "hospitalityGroup", "congregation", "speaker.publisher"]
            });
            if (!schedule)
                throw new api_errors_1.NotFoundError(`WeekendSchedule ${item.id} not found`);
            // Armazena quem eram os antigos para comparar
            const oldChairmanId = (_a = schedule.chairman) === null || _a === void 0 ? void 0 : _a.id;
            const oldReaderId = (_b = schedule.reader) === null || _b === void 0 ? void 0 : _b.id;
            const oldSpeakerPubId = (_d = (_c = schedule.speaker) === null || _c === void 0 ? void 0 : _c.publisher) === null || _d === void 0 ? void 0 : _d.id;
            if (item.date) {
                const newDate = (0, moment_1.default)(item.date).format("YYYY-MM-DD");
                const conflict = await weekendScheduleRepository_1.weekendScheduleRepository.findOne({
                    where: { date: newDate, congregation: { id: schedule.congregation.id } }
                });
                if (conflict && conflict.id !== schedule.id)
                    throw new api_errors_1.BadRequestError(`A schedule already exists for ${newDate}`);
                schedule.date = newDate;
            }
            // Busca relacionamentos em paralelo
            const [speaker, talk, chairman, reader, visitingCongregation] = await Promise.all([
                item.speaker_id
                    ? speakerRepository_1.speakerRepository.findOne({
                        where: { id: item.speaker_id },
                        relations: ["originCongregation", "publisher"],
                    })
                    : null,
                item.talk_id ? talkRepository_1.talkRepository.findOneBy({ id: item.talk_id }) : null,
                item.chairman_id ? publisherRepository_1.publisherRepository.findOneBy({ id: item.chairman_id }) : null,
                item.reader_id ? publisherRepository_1.publisherRepository.findOneBy({ id: item.reader_id }) : null,
                item.visitingCongregation_id
                    ? congregationRepository_1.congregationRepository.findOneBy({ id: item.visitingCongregation_id })
                    : null,
            ]);
            if (item.speaker_id && !speaker)
                throw new api_errors_1.NotFoundError(`Speaker ${item.speaker_id} not found`);
            if (speaker) {
                const visitingCong = visitingCongregation !== null && visitingCongregation !== void 0 ? visitingCongregation : schedule.visitingCongregation;
                if (visitingCong && speaker.originCongregation.id !== visitingCong.id) {
                    throw new api_errors_1.BadRequestError(`Speaker ${speaker.fullName} does not belong to the visiting congregation ${visitingCong.name}`);
                }
            }
            if (item.talk_id && !talk)
                throw new api_errors_1.NotFoundError(`Talk ${item.talk_id} not found`);
            if (item.chairman_id && !chairman)
                throw new api_errors_1.NotFoundError(`Chairman ${item.chairman_id} not found`);
            if (item.reader_id && !reader)
                throw new api_errors_1.NotFoundError(`Reader ${item.reader_id} not found`);
            schedule.speaker = speaker;
            if (item.visitingCongregation_id !== undefined) {
                schedule.visitingCongregation = visitingCongregation;
            }
            schedule.talk = talk;
            schedule.chairman = chairman;
            schedule.reader = reader;
            schedule.watchTowerStudyTitle = item.watchTowerStudyTitle !== undefined ? item.watchTowerStudyTitle : schedule.watchTowerStudyTitle;
            if (item.isSpecial !== undefined) {
                schedule.isSpecial = item.isSpecial;
            }
            if (item.specialName !== undefined) {
                schedule.specialName = item.specialName;
            }
            if (item.manualSpeaker !== undefined) {
                schedule.manualSpeaker = item.manualSpeaker;
            }
            if (item.manualTalk !== undefined) {
                schedule.manualTalk = item.manualTalk;
            }
            // Lógica de Cancelamento vs Nova Designação
            const dateFmt = (0, dayjs_1.default)(schedule.date).format("DD/MM/YYYY");
            const strDate = String(schedule.date);
            // Chairman
            if (oldChairmanId !== (chairman === null || chairman === void 0 ? void 0 : chairman.id)) {
                if (oldChairmanId) {
                    (0, pushHelper_1.addPushEvent)(eventsByUser, oldChairmanId, { type: 'CANCELED', role: 'Presidente', dateFmt, notifType: Notification_1.NotificationType.CHAIRMAN, url: "/dashboard", date: strDate });
                }
                if (chairman === null || chairman === void 0 ? void 0 : chairman.id) {
                    (0, pushHelper_1.addPushEvent)(eventsByUser, chairman.id, { type: 'NEW', role: 'Presidente', dateFmt, notifType: Notification_1.NotificationType.CHAIRMAN, url: "/dashboard", date: strDate });
                }
            }
            // Reader
            if (oldReaderId !== (reader === null || reader === void 0 ? void 0 : reader.id)) {
                if (oldReaderId) {
                    (0, pushHelper_1.addPushEvent)(eventsByUser, oldReaderId, { type: 'CANCELED', role: 'Leitor', dateFmt, notifType: Notification_1.NotificationType.READING, url: "/dashboard", date: strDate });
                }
                if (reader === null || reader === void 0 ? void 0 : reader.id) {
                    (0, pushHelper_1.addPushEvent)(eventsByUser, reader.id, { type: 'NEW', role: 'Leitor', dateFmt, notifType: Notification_1.NotificationType.READING, url: "/dashboard", date: strDate });
                }
            }
            // Speaker
            const newSpeakerPubId = (_e = speaker === null || speaker === void 0 ? void 0 : speaker.publisher) === null || _e === void 0 ? void 0 : _e.id;
            if (oldSpeakerPubId !== newSpeakerPubId) {
                if (oldSpeakerPubId) {
                    (0, pushHelper_1.addPushEvent)(eventsByUser, oldSpeakerPubId, { type: 'CANCELED', role: 'Orador', dateFmt, notifType: Notification_1.NotificationType.SPEAKER, url: "/dashboard", date: strDate });
                }
                if (newSpeakerPubId) {
                    (0, pushHelper_1.addPushEvent)(eventsByUser, newSpeakerPubId, { type: 'NEW', role: 'Orador', dateFmt, notifType: Notification_1.NotificationType.SPEAKER, url: "/dashboard", date: strDate });
                }
            }
            schedulesToSave.push(schedule);
        }
        const savedSchedules = await weekendScheduleRepository_1.weekendScheduleRepository.save(schedulesToSave);
        // Dispara em lote todas as notificações agrupadas
        await (0, pushHelper_1.dispatchAggregatedPushes)(eventsByUser);
        return res.json(savedSchedules);
    }
    async delete(req, res) {
        const { weekendSchedule_id } = req.params;
        const schedule = await weekendScheduleRepository_1.weekendScheduleRepository.findOneBy({ id: weekendSchedule_id });
        if (!schedule)
            throw new api_errors_1.NotFoundError(messageErrors_1.messageErrors.notFound.weekendSchedule);
        await weekendScheduleRepository_1.weekendScheduleRepository.remove(schedule);
        return res.status(200).end();
    }
    async getSchedules(req, res) {
        const { congregation_id } = req.params;
        let schedules = await weekendScheduleRepository_1.weekendScheduleRepository.find({
            where: { congregation: { id: congregation_id } },
            relations: ["speaker", "talk", "chairman", "reader", "congregation", "visitingCongregation"],
            order: { date: "ASC" },
        });
        const congregation = await congregationRepository_1.congregationRepository.findOne({
            where: { id: congregation_id },
            relations: ["meetingScheduleHistory"]
        });
        const specialEvents = await specialEventRepository_1.specialEventRepository.find({
            where: {
                congregation: { id: congregation_id }
            }
        });
        const activeSpecialDates = new Map();
        for (const se of specialEvents) {
            const dates = (0, SpecialEventController_1.getAffectedWeekendDates)(se.startDate, se.endDate, se.affectsWholeWeek, (0, resolveMeetingConfig_1.resolveMeetingConfigForDate)(congregation, se.startDate).dayMeetingPublic);
            for (const d of dates) {
                activeSpecialDates.set(d, { title: se.title, cancelMeeting: Boolean(se.cancelWeekendMeeting) });
            }
        }
        for (const [date, info] of activeSpecialDates.entries()) {
            let ws = schedules.find(s => s.date === date);
            if (ws) {
                const needsSpecialUpdate = !ws.isSpecial || ws.specialName !== info.title;
                const hasPartsAssigned = Boolean(ws.speaker || ws.talk || ws.chairman || ws.reader || ws.visitingCongregation || ws.manualSpeaker || ws.manualTalk || ws.watchTowerStudyTitle);
                const needsCancel = info.cancelMeeting && hasPartsAssigned;
                if (needsSpecialUpdate || needsCancel) {
                    ws.isSpecial = true;
                    ws.specialName = info.title;
                    if (info.cancelMeeting) {
                        ws.speaker = null;
                        ws.speaker_id = null;
                        ws.talk = null;
                        ws.talk_id = null;
                        ws.chairman = null;
                        ws.chairman_id = null;
                        ws.reader = null;
                        ws.reader_id = null;
                        ws.visitingCongregation = null;
                        ws.visitingCongregation_id = null;
                        ws.manualSpeaker = null;
                        ws.manualTalk = null;
                        await weekendScheduleRepository_1.weekendScheduleRepository
                            .createQueryBuilder()
                            .update(WeekendSchedule_1.WeekendSchedule)
                            .set({
                            speaker: null,
                            speaker_id: null,
                            talk: null,
                            talk_id: null,
                            chairman: null,
                            chairman_id: null,
                            reader: null,
                            reader_id: null,
                            visitingCongregation: null,
                            visitingCongregation_id: null,
                            manualSpeaker: null,
                            manualTalk: null,
                            isSpecial: true,
                            specialName: info.title
                        })
                            .where("id = :id", { id: ws.id })
                            .execute();
                    }
                    else {
                        await weekendScheduleRepository_1.weekendScheduleRepository.save(ws);
                    }
                }
            }
            else {
                const newWs = weekendScheduleRepository_1.weekendScheduleRepository.create({
                    congregation: { id: congregation_id },
                    date,
                    isSpecial: true,
                    specialName: info.title,
                    watchTowerStudyTitle: null,
                    chairman: null,
                    chairman_id: null,
                    reader: null,
                    reader_id: null,
                    speaker: null,
                    speaker_id: null,
                    talk: null,
                    talk_id: null,
                    visitingCongregation: null,
                    visitingCongregation_id: null,
                    manualSpeaker: null,
                    manualTalk: null
                });
                await weekendScheduleRepository_1.weekendScheduleRepository.save(newWs);
                schedules.push(newWs);
            }
        }
        // Auto-reversão para reuniões de fim de semana sem evento ativo
        const schedulesToKeep = [];
        for (const ws of schedules) {
            if (ws.isSpecial && !activeSpecialDates.has(ws.date)) {
                const isEmptyPlaceholder = !ws.speaker && !ws.talk && !ws.chairman && !ws.reader &&
                    !ws.visitingCongregation && !ws.manualSpeaker && !ws.manualTalk && !ws.watchTowerStudyTitle;
                if (isEmptyPlaceholder) {
                    await weekendScheduleRepository_1.weekendScheduleRepository.delete(ws.id);
                    continue;
                }
                else {
                    ws.isSpecial = false;
                    ws.specialName = null;
                    await weekendScheduleRepository_1.weekendScheduleRepository.save(ws);
                    schedulesToKeep.push(ws);
                }
            }
            else {
                schedulesToKeep.push(ws);
            }
        }
        schedules = schedulesToKeep.filter(ws => (0, resolveMeetingConfig_1.isDateMatchingPublicMeetingDay)(congregation, ws.date));
        schedules.sort((a, b) => a.date.localeCompare(b.date));
        return res.json(schedules);
    }
    async getSchedule(req, res) {
        const { weekendSchedule_id } = req.params;
        const schedule = await weekendScheduleRepository_1.weekendScheduleRepository.findOne({
            where: { id: weekendSchedule_id },
            relations: ["speaker", "talk", "chairman", "reader", "visitingCongregation"],
        });
        if (!schedule)
            throw new api_errors_1.NotFoundError(messageErrors_1.messageErrors.notFound.weekendSchedule);
        return res.json(schedule);
    }
    async getPublicSchedules(req, res) {
        const { congregation_id } = req.params;
        let schedules = await weekendScheduleRepository_1.weekendScheduleRepository.find({
            where: {
                congregation: {
                    id: congregation_id
                },
                date: (0, typeorm_1.MoreThanOrEqual)((0, moment_1.default)().format("YYYY-MM-DD"))
            },
            relations: ["speaker", "talk", "chairman", "reader", "speaker.originCongregation"],
            order: { date: "ASC" },
        });
        const congregation = await congregationRepository_1.congregationRepository.findOne({
            where: { id: congregation_id },
            relations: ["meetingScheduleHistory"]
        });
        const specialEvents = await specialEventRepository_1.specialEventRepository.find({
            where: {
                congregation: { id: congregation_id }
            }
        });
        const activeSpecialDates = new Map();
        for (const se of specialEvents) {
            const dates = (0, SpecialEventController_1.getAffectedWeekendDates)(se.startDate, se.endDate, se.affectsWholeWeek, (0, resolveMeetingConfig_1.resolveMeetingConfigForDate)(congregation, se.startDate).dayMeetingPublic);
            for (const d of dates) {
                activeSpecialDates.set(d, { title: se.title, cancelMeeting: Boolean(se.cancelWeekendMeeting) });
            }
        }
        for (const [date, info] of activeSpecialDates.entries()) {
            let ws = schedules.find(s => s.date === date);
            if (ws) {
                ws.isSpecial = true;
                ws.specialName = info.title;
                if (info.cancelMeeting) {
                    ws.speaker = null;
                    ws.speaker_id = null;
                    ws.talk = null;
                    ws.talk_id = null;
                    ws.chairman = null;
                    ws.chairman_id = null;
                    ws.reader = null;
                    ws.reader_id = null;
                    ws.visitingCongregation = null;
                    ws.visitingCongregation_id = null;
                    ws.manualSpeaker = null;
                    ws.manualTalk = null;
                    ws.watchTowerStudyTitle = null;
                }
            }
            else {
                const newWs = weekendScheduleRepository_1.weekendScheduleRepository.create({
                    congregation: { id: congregation_id },
                    date,
                    isSpecial: true,
                    specialName: info.title,
                    watchTowerStudyTitle: null,
                    chairman: null,
                    chairman_id: null,
                    reader: null,
                    reader_id: null,
                    speaker: null,
                    speaker_id: null,
                    talk: null,
                    talk_id: null,
                    visitingCongregation: null,
                    visitingCongregation_id: null,
                    manualSpeaker: null,
                    manualTalk: null
                });
                await weekendScheduleRepository_1.weekendScheduleRepository.save(newWs);
                schedules.push(newWs);
            }
        }
        const schedulesToKeep = [];
        for (const ws of schedules) {
            if (ws.isSpecial && !activeSpecialDates.has(ws.date)) {
                const isEmptyPlaceholder = !ws.speaker && !ws.talk && !ws.chairman && !ws.reader &&
                    !ws.visitingCongregation && !ws.manualSpeaker && !ws.manualTalk && !ws.watchTowerStudyTitle;
                if (isEmptyPlaceholder) {
                    await weekendScheduleRepository_1.weekendScheduleRepository.delete(ws.id);
                    continue;
                }
                else {
                    ws.isSpecial = false;
                    ws.specialName = null;
                    await weekendScheduleRepository_1.weekendScheduleRepository.save(ws);
                    schedulesToKeep.push(ws);
                }
            }
            else {
                schedulesToKeep.push(ws);
            }
        }
        schedules = schedulesToKeep;
        schedules.sort((a, b) => a.date.localeCompare(b.date));
        const externalTalks = await externalTalkRepository_1.externalTalkRepository.find({
            where: {
                originCongregation: {
                    id: congregation_id
                }
            },
            relations: ["speaker", "talk", "destinationCongregation"]
        });
        const hospitality = await hospitalityAssignmentRepository_1.hospitalityAssignmentRepository.find({
            where: {
                weekend: {
                    congregation_id
                }
            },
            relations: ["weekend", "group", "group.host", "group.members"]
        });
        const workbookWeeks = await midweekWorkbookWeekRepository_1.midweekWorkbookWeekRepository.find({
            order: { weekDate: "ASC" }
        });
        const today = (0, moment_1.default)();
        const mapped = schedules
            .filter(s => (0, resolveMeetingConfig_1.isDateMatchingPublicMeetingDay)(congregation, s.date))
            .map(s => {
            var _a;
            const date = (0, moment_1.default)(s.date, "YYYY-MM-DD");
            const month = months_1.monthNames[date.month()];
            const externals = (0, handleWeekend_1.filterExternalTalksForWeekend)(externalTalks, s.date);
            const assignments = hospitality.filter(assign => (0, moment_1.default)(assign.weekend.date).isSame(date, "day"));
            const matchingEvent = specialEvents.find(se => {
                const dates = (0, SpecialEventController_1.getAffectedWeekendDates)(se.startDate, se.endDate, se.affectsWholeWeek, (0, resolveMeetingConfig_1.resolveMeetingConfigForDate)(congregation, se.startDate).dayMeetingPublic);
                return dates.includes(s.date);
            });
            return {
                id: s.id,
                date: s.date,
                month,
                isCurrentWeek: (0, handleWeekend_1.isCurrentWeekend)(s.date),
                isSpecial: s.isSpecial,
                specialName: s.specialName || (matchingEvent === null || matchingEvent === void 0 ? void 0 : matchingEvent.title),
                specialTheme: (matchingEvent === null || matchingEvent === void 0 ? void 0 : matchingEvent.theme) || null,
                specialLocation: (matchingEvent === null || matchingEvent === void 0 ? void 0 : matchingEvent.location) || null,
                chairman: s.chairman ? { name: s.chairman.nickname ? (_a = s.chairman) === null || _a === void 0 ? void 0 : _a.nickname : s.chairman.fullName } : null,
                reader: s.reader ? { name: s.reader.nickname ? s.reader.nickname : s.reader.fullName } : null,
                speaker: s.speaker
                    ? {
                        name: s.speaker.fullName,
                        congregation: s.speaker.originCongregation
                            ? (0, normalize_1.normalize)(s.speaker.originCongregation.city) === (0, normalize_1.normalize)(s.speaker.originCongregation.name)
                                ? `${(0, normalize_1.normalize)(s.speaker.originCongregation.city)}`
                                : `${(0, normalize_1.normalize)(s.speaker.originCongregation.name)} - ${(0, normalize_1.normalize)(s.speaker.originCongregation.city)}`
                            : null,
                    }
                    : (s.manualSpeaker ? { name: s.manualSpeaker } : null),
                talk: s.talk
                    ? { title: s.talk.title, number: s.talk.number }
                    : (s.manualTalk ? { title: s.manualTalk } : null),
                watchTowerStudyTitle: (() => {
                    if (s.watchTowerStudyTitle)
                        return s.watchTowerStudyTitle;
                    const mondayStr = (0, moment_1.default)(s.date, "YYYY-MM-DD").isoWeekday(1).format("YYYY-MM-DD");
                    const matchingWb = workbookWeeks.find(wb => wb.weekDate === mondayStr);
                    return (matchingWb === null || matchingWb === void 0 ? void 0 : matchingWb.watchtowerStudyTheme) || null;
                })(),
                externalTalks: externals.map(ext => ({
                    id: ext.id,
                    date: ext.date,
                    speaker: ext.speaker ? { name: ext.speaker.fullName } : null,
                    destinationCongregation: ext.destinationCongregation
                        ? {
                            id: ext.destinationCongregation.id,
                            name: ext.destinationCongregation.name,
                            city: ext.destinationCongregation.city,
                            dayMeetingPublic: ext.destinationCongregation.dayMeetingPublic,
                            hourMeetingPublic: ext.destinationCongregation.hourMeetingPublic
                        }
                        : null,
                    talk: ext.talk
                        ? { title: ext.talk.title, number: ext.talk.number }
                        : (ext.manualTalk ? { title: ext.manualTalk } : null),
                })),
                hospitality: assignments.map(assign => {
                    var _a, _b, _c, _d, _e, _f, _g, _h;
                    return ({
                        eventType: assign.eventType,
                        completed: assign.completed,
                        group: (_a = assign.group) === null || _a === void 0 ? void 0 : _a.name,
                        host: ((_c = (_b = assign.group) === null || _b === void 0 ? void 0 : _b.host) === null || _c === void 0 ? void 0 : _c.nickname) ? (_e = (_d = assign.group) === null || _d === void 0 ? void 0 : _d.host) === null || _e === void 0 ? void 0 : _e.nickname : (_g = (_f = assign.group) === null || _f === void 0 ? void 0 : _f.host) === null || _g === void 0 ? void 0 : _g.fullName,
                        members: ((_h = assign.group) === null || _h === void 0 ? void 0 : _h.members)
                            ? assign.group.members.map(m => m.nickname ? m.nickname : m.fullName)
                            : []
                    });
                })
            };
        });
        const grouped = mapped.reduce((acc, item) => {
            if (!acc[item.month])
                acc[item.month] = [];
            acc[item.month].push(item);
            return acc;
        }, {});
        return res.json(grouped);
    }
}
exports.default = new WeekendScheduleController();
