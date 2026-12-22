"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.MechanicalScheduleService = void 0;
const dayjs_1 = __importDefault(require("dayjs"));
const isBetween_1 = __importDefault(require("dayjs/plugin/isBetween"));
const midweekEnums_1 = require("../../entities/midweekEnums");
const Publisher_1 = require("../../entities/Publisher");
const cleaningFunctions_1 = require("../../functions/cleaningFunctions");
const api_errors_1 = require("../../helpers/api-errors");
const congregationRepository_1 = require("../../repositories/congregationRepository");
const mechanicalAssignmentRepository_1 = require("../../repositories/mechanicalAssignmentRepository");
const mechanicalScheduleConfigRepository_1 = require("../../repositories/mechanicalScheduleConfigRepository");
const mechanicalScheduleRepository_1 = require("../../repositories/mechanicalScheduleRepository");
const midweekScheduleRepository_1 = require("../../repositories/midweekScheduleRepository");
const privilegeRepository_1 = require("../../repositories/privilegeRepository");
const publisherPrivilegeRepository_1 = require("../../repositories/publisherPrivilegeRepository");
const publisherRepository_1 = require("../../repositories/publisherRepository");
const specialEventRepository_1 = require("../../repositories/specialEventRepository");
const mechanical_1 = require("../../types/mechanical");
const privileges_1 = require("../../types/privileges");
const publisherPrivilegeHelper_1 = require("../../helpers/publisherPrivilegeHelper");
const resolveMeetingConfig_1 = require("../../helpers/resolveMeetingConfig");
dayjs_1.default.extend(isBetween_1.default);
class MechanicalScheduleService {
    async getConfig(congregationId) {
        let config = await mechanicalScheduleConfigRepository_1.mechanicalScheduleConfigRepository.findOne({
            where: { congregation_id: congregationId }
        });
        if (!config) {
            config = mechanicalScheduleConfigRepository_1.mechanicalScheduleConfigRepository.create({
                congregation_id: congregationId,
                combineSoundAndMedia: false,
                combineOpenAndCloseHall: false,
                midweekAttendantsCount: 2,
                midweekSoundCount: 1,
                midweekMediaCount: 1,
                midweekRovingMicsCount: 2,
                midweekStageMicsCount: 1,
                midweekOpenHallCount: 0,
                midweekCloseHallCount: 0,
                weekendAttendantsCount: 2,
                weekendSoundCount: 1,
                weekendMediaCount: 1,
                weekendRovingMicsCount: 2,
                weekendStageMicsCount: 1,
                weekendOpenHallCount: 0,
                weekendCloseHallCount: 0
            });
            await mechanicalScheduleConfigRepository_1.mechanicalScheduleConfigRepository.save(config);
        }
        return config;
    }
    async saveConfig(congregationId, data) {
        const config = await this.getConfig(congregationId);
        Object.assign(config, data);
        return await mechanicalScheduleConfigRepository_1.mechanicalScheduleConfigRepository.save(config);
    }
    async getMonthSchedules(congregationId, year, month, monthsCount = 1) {
        const startOfMonth = (0, dayjs_1.default)(`${year}-${String(month).padStart(2, "0")}-01`);
        const safeMonths = Math.min(Math.max(monthsCount, 1), 6);
        const endOfMonth = startOfMonth.add(safeMonths - 1, "month").endOf("month");
        // Semana começa na segunda-feira antes ou no primeiro dia do mês inicial
        const firstWeekMonday = startOfMonth.startOf("isoWeek").format("YYYY-MM-DD");
        const lastWeekSunday = endOfMonth.endOf("isoWeek").format("YYYY-MM-DD");
        const congregation = await congregationRepository_1.congregationRepository.findOne({
            where: { id: congregationId },
            relations: ["meetingScheduleHistory"]
        });
        const midweekDayOfWeek = (congregation === null || congregation === void 0 ? void 0 : congregation.dayMeetingLifeAndMinistary)
            ? (0, cleaningFunctions_1.convertMeetingDayPortugueseToIso)(congregation.dayMeetingLifeAndMinistary)
            : 3;
        const weekendDayOfWeek = (congregation === null || congregation === void 0 ? void 0 : congregation.dayMeetingPublic)
            ? (0, cleaningFunctions_1.convertMeetingDayPortugueseToIso)(congregation.dayMeetingPublic)
            : 7;
        // Garante que todas as semanas do período existam
        let curMonday = (0, dayjs_1.default)(firstWeekMonday);
        const endSun = (0, dayjs_1.default)(lastWeekSunday);
        const allWeekKeys = [];
        while (curMonday.isBefore(endSun)) {
            allWeekKeys.push(curMonday.format("YYYY-MM-DD"));
            curMonday = curMonday.add(1, "week");
        }
        const schedules = await mechanicalScheduleRepository_1.mechanicalScheduleRepository
            .createQueryBuilder("sched")
            .leftJoinAndSelect("sched.assignments", "assignments")
            .leftJoinAndSelect("assignments.publisher", "publisher")
            .where("sched.congregation_id = :congregationId", { congregationId })
            .andWhere("sched.weekStartDate IN (:...allWeekKeys)", { allWeekKeys })
            .orderBy("sched.date", "ASC")
            .addOrderBy("assignments.order", "ASC")
            .getMany();
        // Busca registros de MidweekSchedule no mesmo período para detectar eventos especiais
        const midweekSchedules = await midweekScheduleRepository_1.midweekScheduleRepository
            .createQueryBuilder("mid")
            .where("mid.congregation_id = :congregationId", { congregationId })
            .andWhere("mid.weekDate IN (:...allWeekKeys)", { allWeekKeys })
            .getMany();
        // Busca registros de SpecialEvent no mesmo período para checar cancelamento de partes mecânicas
        const specialEvents = await specialEventRepository_1.specialEventRepository
            .createQueryBuilder("evt")
            .where("evt.congregation_id = :congregationId", { congregationId })
            .andWhere("evt.startDate <= :endPeriod AND evt.endDate >= :startPeriod", {
            startPeriod: firstWeekMonday,
            endPeriod: lastWeekSunday
        })
            .getMany();
        // Agrupa por semana (weekStartDate) e reconcilia alterações de dias de reunião
        const weeksMap = new Map();
        for (const weekStartDate of allWeekKeys) {
            const monday = (0, dayjs_1.default)(weekStartDate);
            const midweekConfig = (0, resolveMeetingConfig_1.resolveMeetingConfigForDate)(congregation, monday);
            const weekendConfig = (0, resolveMeetingConfig_1.resolveMeetingConfigForDate)(congregation, monday.endOf("isoWeek"));
            const weekMidweekDay = midweekConfig.dayMeetingLifeAndMinistary
                ? (0, cleaningFunctions_1.convertMeetingDayPortugueseToIso)(midweekConfig.dayMeetingLifeAndMinistary)
                : 3;
            const weekWeekendDay = weekendConfig.dayMeetingPublic
                ? (0, cleaningFunctions_1.convertMeetingDayPortugueseToIso)(weekendConfig.dayMeetingPublic)
                : 7;
            const expectedMidweekDate = monday.isoWeekday(weekMidweekDay).format("YYYY-MM-DD");
            const expectedWeekendDate = monday.isoWeekday(weekWeekendDay).format("YYYY-MM-DD");
            const weekScheds = schedules.filter(s => s.weekStartDate === weekStartDate);
            // Reconcilia MIDWEEK
            const midweekList = weekScheds.filter(s => s.meetingType === mechanical_1.MechanicalMeetingType.MIDWEEK);
            let validMidweek = null;
            if (midweekList.length > 0) {
                validMidweek = midweekList.find(s => s.date === expectedMidweekDate) || midweekList[0];
                if (validMidweek.date !== expectedMidweekDate) {
                    validMidweek.date = expectedMidweekDate;
                    await mechanicalScheduleRepository_1.mechanicalScheduleRepository.save(validMidweek);
                }
                for (const extra of midweekList) {
                    if (extra.id !== validMidweek.id) {
                        await mechanicalScheduleRepository_1.mechanicalScheduleRepository.delete(extra.id);
                    }
                }
            }
            // Reconcilia WEEKEND
            const weekendList = weekScheds.filter(s => s.meetingType === mechanical_1.MechanicalMeetingType.WEEKEND);
            let validWeekend = null;
            if (weekendList.length > 0) {
                validWeekend = weekendList.find(s => s.date === expectedWeekendDate) || weekendList[0];
                if (validWeekend.date !== expectedWeekendDate) {
                    validWeekend.date = expectedWeekendDate;
                    await mechanicalScheduleRepository_1.mechanicalScheduleRepository.save(validWeekend);
                }
                for (const extra of weekendList) {
                    if (extra.id !== validWeekend.id) {
                        await mechanicalScheduleRepository_1.mechanicalScheduleRepository.delete(extra.id);
                    }
                }
            }
            // Remove outros órfãos
            for (const s of weekScheds) {
                if (s.meetingType !== mechanical_1.MechanicalMeetingType.MIDWEEK &&
                    s.meetingType !== mechanical_1.MechanicalMeetingType.WEEKEND) {
                    await mechanicalScheduleRepository_1.mechanicalScheduleRepository.delete(s.id);
                }
            }
            const cleanWeekList = [];
            if (validMidweek)
                cleanWeekList.push(validMidweek);
            if (validWeekend)
                cleanWeekList.push(validWeekend);
            cleanWeekList.sort((a, b) => (0, dayjs_1.default)(a.date).diff((0, dayjs_1.default)(b.date)));
            weeksMap.set(weekStartDate, cleanWeekList);
        }
        const weeks = allWeekKeys.map((weekStartDate) => {
            var _a;
            const monday = (0, dayjs_1.default)(weekStartDate);
            const sunday = monday.add(6, "day");
            const weekSchedules = weeksMap.get(weekStartDate) || [];
            // Verifica se a semana foi explicitamente marcada nas partes mecânicas
            const hasExplicitSetting = weekSchedules.length > 0;
            const explicitNoMeeting = hasExplicitSetting && weekSchedules.every(s => s.hasNoMeeting);
            const explicitEventTitle = ((_a = weekSchedules.find(s => s.eventTitle)) === null || _a === void 0 ? void 0 : _a.eventTitle) || null;
            // Verifica se há evento especial registrado no midweek
            const mid = midweekSchedules.find(m => m.weekDate === weekStartDate);
            const isMidweekSpecialNoMeeting = (mid === null || mid === void 0 ? void 0 : mid.isSpecial) === true &&
                (mid === null || mid === void 0 ? void 0 : mid.specialType) !== midweekEnums_1.MidweekSpecialType.NONE &&
                (mid === null || mid === void 0 ? void 0 : mid.specialType) !== midweekEnums_1.MidweekSpecialType.CIRCUIT_OVERSEER_VISIT;
            let fallbackEventTitle = null;
            if (isMidweekSpecialNoMeeting) {
                if ((mid === null || mid === void 0 ? void 0 : mid.specialName) && mid.specialName.trim()) {
                    fallbackEventTitle = mid.specialName.trim();
                }
                else if ((mid === null || mid === void 0 ? void 0 : mid.specialType) === midweekEnums_1.MidweekSpecialType.CIRCUIT_ASSEMBLY) {
                    fallbackEventTitle = "Assembleia de Circuito";
                }
                else if ((mid === null || mid === void 0 ? void 0 : mid.specialType) === midweekEnums_1.MidweekSpecialType.REGIONAL_CONVENTION) {
                    fallbackEventTitle = "Congresso Regional";
                }
                else if ((mid === null || mid === void 0 ? void 0 : mid.specialType) === midweekEnums_1.MidweekSpecialType.MEMORIAL) {
                    fallbackEventTitle = "Celebração da Morte de Cristo";
                }
                else {
                    fallbackEventTitle = "Evento Especial";
                }
            }
            // Verifica se há evento especial registrado com cancelMechanical = true
            const sundayStr = sunday.format("YYYY-MM-DD");
            const specialEvt = specialEvents.find(evt => evt.cancelMechanical &&
                evt.startDate <= sundayStr &&
                evt.endDate >= weekStartDate);
            const specialEventNoMeeting = !!specialEvt;
            const specialEventTitle = (specialEvt === null || specialEvt === void 0 ? void 0 : specialEvt.title) || null;
            const isManuallyActivated = weekSchedules.some(s => s.notes === "MANUALLY_ACTIVATED");
            const isManuallyDeactivated = weekSchedules.some(s => s.hasNoMeeting);
            let hasNoMeeting = false;
            let eventTitle = null;
            if (isManuallyActivated) {
                hasNoMeeting = false;
                eventTitle = null;
            }
            else if (isManuallyDeactivated) {
                hasNoMeeting = true;
                eventTitle = explicitEventTitle || specialEventTitle || fallbackEventTitle || "Sem Reunião";
            }
            else if (specialEventNoMeeting) {
                hasNoMeeting = true;
                eventTitle = specialEventTitle;
            }
            else if (isMidweekSpecialNoMeeting) {
                hasNoMeeting = true;
                eventTitle = fallbackEventTitle;
            }
            else {
                hasNoMeeting = false;
                eventTitle = null;
            }
            return {
                weekStartDate,
                weekEndDate: sunday.format("YYYY-MM-DD"),
                formattedWeek: `Semana de ${monday.format("DD/MM")} a ${sunday.format("DD/MM/YYYY")}`,
                hasNoMeeting,
                eventTitle,
                isSpecialEvent: specialEventNoMeeting,
                specialEventId: specialEventNoMeeting ? ((specialEvt === null || specialEvt === void 0 ? void 0 : specialEvt.id) || null) : null,
                schedules: weekSchedules
            };
        });
        const allCleanSchedules = [];
        for (const weekList of weeksMap.values()) {
            allCleanSchedules.push(...weekList);
        }
        return {
            year,
            month,
            monthsCount: safeMonths,
            weeks,
            schedules: allCleanSchedules
        };
    }
    async toggleWeekMeeting(congregationId, weekStartDate, hasNoMeeting, eventTitle) {
        const monday = (0, dayjs_1.default)(weekStartDate);
        const congregation = await congregationRepository_1.congregationRepository.findOne({
            where: { id: congregationId },
            relations: ["meetingScheduleHistory"]
        });
        if (!congregation) {
            throw new api_errors_1.NotFoundError("Congregação não encontrada.");
        }
        const midweekConfig = (0, resolveMeetingConfig_1.resolveMeetingConfigForDate)(congregation, monday);
        const weekendConfig = (0, resolveMeetingConfig_1.resolveMeetingConfigForDate)(congregation, monday.endOf("isoWeek"));
        const midweekDayOfWeek = midweekConfig.dayMeetingLifeAndMinistary
            ? (0, cleaningFunctions_1.convertMeetingDayPortugueseToIso)(midweekConfig.dayMeetingLifeAndMinistary)
            : 3;
        const weekendDayOfWeek = weekendConfig.dayMeetingPublic
            ? (0, cleaningFunctions_1.convertMeetingDayPortugueseToIso)(weekendConfig.dayMeetingPublic)
            : 7;
        const midweekDate = monday.isoWeekday(midweekDayOfWeek).format("YYYY-MM-DD");
        const weekendDate = monday.isoWeekday(weekendDayOfWeek).format("YYYY-MM-DD");
        const meetingInfos = [
            { date: midweekDate, type: mechanical_1.MechanicalMeetingType.MIDWEEK },
            { date: weekendDate, type: mechanical_1.MechanicalMeetingType.WEEKEND }
        ];
        const updatedSchedules = [];
        for (const info of meetingInfos) {
            const existingSchedules = await mechanicalScheduleRepository_1.mechanicalScheduleRepository.find({
                where: {
                    congregation_id: congregationId,
                    weekStartDate,
                    meetingType: info.type
                },
                relations: ["assignments"]
            });
            let sched;
            const exactMatch = existingSchedules.find(s => s.date === info.date);
            if (exactMatch) {
                sched = exactMatch;
                for (const extra of existingSchedules) {
                    if (extra.id !== sched.id) {
                        await mechanicalScheduleRepository_1.mechanicalScheduleRepository.delete(extra.id);
                    }
                }
            }
            else if (existingSchedules.length > 0) {
                sched = existingSchedules[0];
                sched.date = info.date;
                for (let i = 1; i < existingSchedules.length; i++) {
                    await mechanicalScheduleRepository_1.mechanicalScheduleRepository.delete(existingSchedules[i].id);
                }
            }
            else {
                sched = mechanicalScheduleRepository_1.mechanicalScheduleRepository.create({
                    congregation_id: congregationId,
                    weekStartDate,
                    date: info.date,
                    meetingType: info.type,
                    assignments: []
                });
            }
            sched.hasNoMeeting = hasNoMeeting;
            sched.eventTitle = hasNoMeeting ? (eventTitle || null) : null;
            sched.notes = !hasNoMeeting ? "MANUALLY_ACTIVATED" : null;
            // Se marcou como sem reunião, remove todas as atribuições
            if (hasNoMeeting && sched.id) {
                await mechanicalAssignmentRepository_1.mechanicalAssignmentRepository.delete({ schedule_id: sched.id });
                sched.assignments = [];
            }
            await mechanicalScheduleRepository_1.mechanicalScheduleRepository.save(sched);
            updatedSchedules.push(sched);
        }
        // Limpa quaisquer escalas órfãs para a semana
        const allWeekSchedules = await mechanicalScheduleRepository_1.mechanicalScheduleRepository.find({
            where: {
                congregation_id: congregationId,
                weekStartDate
            }
        });
        for (const s of allWeekSchedules) {
            if (s.date !== midweekDate && s.date !== weekendDate) {
                await mechanicalAssignmentRepository_1.mechanicalAssignmentRepository.delete({ schedule_id: s.id });
                await mechanicalScheduleRepository_1.mechanicalScheduleRepository.delete(s.id);
            }
        }
        return {
            success: true,
            weekStartDate,
            hasNoMeeting,
            eventTitle: eventTitle || null,
            schedules: updatedSchedules
        };
    }
    async updateAssignment(assignmentId, publisherId) {
        var _a;
        const assignment = await mechanicalAssignmentRepository_1.mechanicalAssignmentRepository.findOne({
            where: { id: assignmentId },
            relations: ["schedule"]
        });
        if (!assignment) {
            throw new api_errors_1.NotFoundError("Designação não encontrada.");
        }
        let validPublisherId = null;
        if (publisherId) {
            const pub = await publisherRepository_1.publisherRepository.findOne({
                where: { id: publisherId }
            });
            if (pub) {
                validPublisherId = pub.id;
            }
        }
        // Atualiza a designação diretamente no banco de dados para evitar conflito com relações em cache
        await mechanicalAssignmentRepository_1.mechanicalAssignmentRepository.update(assignmentId, {
            publisher_id: validPublisherId,
            isManual: true
        });
        // Se a congregação usa a mesma equipe a semana toda, sincroniza com a reunião irmã da mesma semana
        const config = await this.getConfig(assignment.schedule.congregation_id);
        if (config.sameTeamWholeWeek) {
            const otherSchedules = await mechanicalScheduleRepository_1.mechanicalScheduleRepository.find({
                where: {
                    congregation_id: assignment.schedule.congregation_id,
                    weekStartDate: assignment.schedule.weekStartDate
                },
                relations: ["assignments"]
            });
            for (const sched of otherSchedules) {
                if (sched.id === assignment.schedule.id)
                    continue;
                let siblingAssignment = (_a = sched.assignments) === null || _a === void 0 ? void 0 : _a.find(a => a.role === assignment.role && a.order === assignment.order);
                if (!siblingAssignment) {
                    siblingAssignment = mechanicalAssignmentRepository_1.mechanicalAssignmentRepository.create({
                        schedule_id: sched.id,
                        role: assignment.role,
                        order: assignment.order,
                        publisher_id: validPublisherId,
                        isManual: true
                    });
                    await mechanicalAssignmentRepository_1.mechanicalAssignmentRepository.save(siblingAssignment);
                }
                else {
                    await mechanicalAssignmentRepository_1.mechanicalAssignmentRepository.update(siblingAssignment.id, {
                        publisher_id: validPublisherId,
                        isManual: true
                    });
                }
            }
        }
        return await mechanicalAssignmentRepository_1.mechanicalAssignmentRepository.findOne({
            where: { id: assignmentId },
            relations: ["schedule", "publisher"]
        });
    }
    async getPublisherSuggestionsForRole(role, scheduleId, congregationId) {
        var _a, _b;
        const schedule = await mechanicalScheduleRepository_1.mechanicalScheduleRepository.findOne({
            where: { id: scheduleId, congregation_id: congregationId },
            relations: ["assignments"]
        });
        if (!schedule) {
            throw new api_errors_1.NotFoundError("Reunião não encontrada.");
        }
        const meetingDate = schedule.date;
        const targetDateObj = (0, dayjs_1.default)(meetingDate);
        // Busca o presidente do meio de semana da mesma semana
        const midweekSched = await midweekScheduleRepository_1.midweekScheduleRepository.findOne({
            where: {
                congregation_id: congregationId,
                weekDate: schedule.weekStartDate
            }
        });
        const midweekChairmanId = (midweekSched === null || midweekSched === void 0 ? void 0 : midweekSched.chairman_id) || null;
        // Busca o dirigente de A Sentinela da congregação
        const congregation = await congregationRepository_1.congregationRepository.findOne({
            where: { id: congregationId },
            relations: ["watchtowerConductor"]
        });
        const watchtowerConductorId = ((_a = congregation === null || congregation === void 0 ? void 0 : congregation.watchtowerConductor) === null || _a === void 0 ? void 0 : _a.id) || null;
        // Publicadores ativos varões da congregação
        const publishers = await publisherRepository_1.publisherRepository.find({
            where: {
                congregation: { id: congregationId },
                situation: Publisher_1.Situation.Ativo,
                gender: Publisher_1.Gender.Masculino
            },
            relations: ["privilegesRelation", "privilegesRelation.privilege", "unavailabilities"]
        });
        // Quem já está designado nesta mesma reunião
        const assignedInThisMeeting = new Set();
        for (const a of schedule.assignments) {
            if (a.publisher_id) {
                assignedInThisMeeting.add(a.publisher_id);
            }
        }
        // Histórico de designações mecânicas
        const historyAssignments = await mechanicalAssignmentRepository_1.mechanicalAssignmentRepository
            .createQueryBuilder("assign")
            .innerJoinAndSelect("assign.schedule", "sched")
            .where("sched.congregation_id = :congregationId", { congregationId })
            .andWhere("sched.date < :meetingDate", { meetingDate })
            .andWhere("assign.publisher_id IS NOT NULL")
            .orderBy("sched.date", "DESC")
            .getMany();
        const lastAnyDateMap = new Map();
        const lastAnyRoleMap = new Map();
        const lastThisRoleDateMap = new Map();
        for (const ha of historyAssignments) {
            if (!ha.publisher_id)
                continue;
            const dt = ha.schedule.date;
            if (!lastAnyDateMap.has(ha.publisher_id)) {
                lastAnyDateMap.set(ha.publisher_id, dt);
                lastAnyRoleMap.set(ha.publisher_id, ha.role);
            }
            if (ha.role === role && !lastThisRoleDateMap.has(ha.publisher_id)) {
                lastThisRoleDateMap.set(ha.publisher_id, dt);
            }
        }
        const suggestions = [];
        for (const pub of publishers) {
            const isQualified = this.isPublisherQualifiedForRole(pub, role);
            // Indisponibilidade
            let isUnavailable = false;
            let unavailabilityReason = null;
            if ((_b = pub.unavailabilities) === null || _b === void 0 ? void 0 : _b.length) {
                for (const unav of pub.unavailabilities) {
                    const start = (0, dayjs_1.default)(unav.startDate);
                    const end = (0, dayjs_1.default)(unav.endDate);
                    if ((targetDateObj.isAfter(start, "day") || targetDateObj.isSame(start, "day")) &&
                        (targetDateObj.isBefore(end, "day") || targetDateObj.isSame(end, "day"))) {
                        isUnavailable = true;
                        unavailabilityReason = unav.reason || "Ausente / Indisponível";
                        break;
                    }
                }
            }
            const isMidweekChairman = Boolean(midweekChairmanId && pub.id === midweekChairmanId);
            const isWatchtowerConductor = Boolean(schedule.meetingType === mechanical_1.MechanicalMeetingType.WEEKEND &&
                watchtowerConductorId &&
                pub.id === watchtowerConductorId);
            const isAssignedThisMeeting = assignedInThisMeeting.has(pub.id);
            const lastAny = lastAnyDateMap.get(pub.id) || null;
            const daysSinceLastAny = lastAny ? targetDateObj.diff((0, dayjs_1.default)(lastAny), "day") : null;
            const lastThis = lastThisRoleDateMap.get(pub.id) || null;
            const daysSinceLastThisRole = lastThis ? targetDateObj.diff((0, dayjs_1.default)(lastThis), "day") : null;
            const lastRole = lastAnyRoleMap.get(pub.id) || null;
            // Cálculo da pontuação inteligente de recomendação
            let score = 1000;
            if (isUnavailable)
                score -= 50000;
            if (isMidweekChairman)
                score -= 40000; // Alerta forte, presidente não deve ser colocado
            if (isWatchtowerConductor)
                score -= 40000; // Alerta forte, dirigente de A Sentinela não deve ser colocado no fim de semana
            if (isAssignedThisMeeting)
                score -= 30000;
            if (!isQualified)
                score -= 15000;
            // LRU (mais antigo primeiro)
            if (daysSinceLastAny === null) {
                score += 10000; // Nunca fez
            }
            else {
                score += daysSinceLastAny * 15;
            }
            // Mesclagem (alternância de papéis)
            if (lastRole === role) {
                score -= 4000; // Fez essa mesma função da última vez
            }
            else if (lastRole !== null) {
                score += 2000; // Bônus de diversificação
            }
            if (daysSinceLastThisRole === null) {
                score += 1500;
            }
            else {
                score += daysSinceLastThisRole * 5;
            }
            suggestions.push({
                id: pub.id,
                fullName: pub.fullName,
                nickname: pub.nickname,
                isQualified,
                isUnavailable,
                unavailabilityReason,
                isMidweekChairman,
                isWatchtowerConductor,
                isAssignedThisMeeting,
                daysSinceLastAny,
                daysSinceLastThisRole,
                lastRole,
                score
            });
        }
        // Ordena: maior pontuação primeiro
        return suggestions.sort((a, b) => b.score - a.score);
    }
    isPublisherQualifiedForRole(pub, role) {
        switch (role) {
            case mechanical_1.MechanicalRole.ATTENDANT:
                return (0, publisherPrivilegeHelper_1.hasPrivilege)(pub, privileges_1.PrivilegeCode.ATTENDANT);
            case mechanical_1.MechanicalRole.SOUND:
                return (0, publisherPrivilegeHelper_1.hasPrivilege)(pub, privileges_1.PrivilegeCode.SOUND) || (0, publisherPrivilegeHelper_1.hasPrivilege)(pub, privileges_1.PrivilegeCode.SOUND_AND_MEDIA);
            case mechanical_1.MechanicalRole.MEDIA:
                return (0, publisherPrivilegeHelper_1.hasPrivilege)(pub, privileges_1.PrivilegeCode.MEDIA) || (0, publisherPrivilegeHelper_1.hasPrivilege)(pub, privileges_1.PrivilegeCode.SOUND_AND_MEDIA);
            case mechanical_1.MechanicalRole.SOUND_AND_MEDIA:
                return ((0, publisherPrivilegeHelper_1.hasPrivilege)(pub, privileges_1.PrivilegeCode.SOUND_AND_MEDIA) ||
                    ((0, publisherPrivilegeHelper_1.hasPrivilege)(pub, privileges_1.PrivilegeCode.SOUND) && (0, publisherPrivilegeHelper_1.hasPrivilege)(pub, privileges_1.PrivilegeCode.MEDIA)));
            case mechanical_1.MechanicalRole.ROVING_MIC:
                return (0, publisherPrivilegeHelper_1.hasPrivilege)(pub, privileges_1.PrivilegeCode.MICROPHONE_ATTENDANT);
            case mechanical_1.MechanicalRole.STAGE_MIC:
                return (0, publisherPrivilegeHelper_1.hasPrivilege)(pub, privileges_1.PrivilegeCode.STAGE_ATTENDANT);
            case mechanical_1.MechanicalRole.OPEN_HALL:
            case mechanical_1.MechanicalRole.CLOSE_HALL:
            case mechanical_1.MechanicalRole.OPEN_AND_CLOSE_HALL:
                return (0, publisherPrivilegeHelper_1.hasPrivilege)(pub, privileges_1.PrivilegeCode.OPEN_AND_CLOSE_HALL);
            default:
                return true;
        }
    }
    async getQualifications(congregationId) {
        const publishers = await publisherRepository_1.publisherRepository.find({
            where: {
                congregation: { id: congregationId },
                situation: Publisher_1.Situation.Ativo,
                gender: Publisher_1.Gender.Masculino
            },
            relations: ["privilegesRelation", "privilegesRelation.privilege"],
            order: { fullName: "ASC" }
        });
        return publishers.map(pub => ({
            id: pub.id,
            fullName: pub.fullName,
            nickname: pub.nickname,
            canAttendant: (0, publisherPrivilegeHelper_1.hasPrivilege)(pub, privileges_1.PrivilegeCode.ATTENDANT),
            canSound: (0, publisherPrivilegeHelper_1.hasPrivilege)(pub, privileges_1.PrivilegeCode.SOUND),
            canMedia: (0, publisherPrivilegeHelper_1.hasPrivilege)(pub, privileges_1.PrivilegeCode.MEDIA),
            canSoundAndMedia: (0, publisherPrivilegeHelper_1.hasPrivilege)(pub, privileges_1.PrivilegeCode.SOUND_AND_MEDIA),
            canRovingMic: (0, publisherPrivilegeHelper_1.hasPrivilege)(pub, privileges_1.PrivilegeCode.MICROPHONE_ATTENDANT),
            canStageMic: (0, publisherPrivilegeHelper_1.hasPrivilege)(pub, privileges_1.PrivilegeCode.STAGE_ATTENDANT),
            canOpenCloseHall: (0, publisherPrivilegeHelper_1.hasPrivilege)(pub, privileges_1.PrivilegeCode.OPEN_AND_CLOSE_HALL)
        }));
    }
    async toggleQualification(publisherId, role, enabled) {
        const publisher = await publisherRepository_1.publisherRepository.findOne({
            where: { id: publisherId },
            relations: ["privilegesRelation", "privilegesRelation.privilege"]
        });
        if (!publisher) {
            throw new api_errors_1.NotFoundError("Publicador não encontrado.");
        }
        const rolePrivilegeMap = {
            [mechanical_1.MechanicalRole.ATTENDANT]: { pt: "Indicador", en: "Attendant", code: privileges_1.PrivilegeCode.ATTENDANT },
            [mechanical_1.MechanicalRole.SOUND]: { pt: "Som", en: "Sound", code: privileges_1.PrivilegeCode.SOUND },
            [mechanical_1.MechanicalRole.MEDIA]: { pt: "Mídias", en: "Media", code: privileges_1.PrivilegeCode.MEDIA },
            [mechanical_1.MechanicalRole.SOUND_AND_MEDIA]: { pt: "Som e Mídias", en: "Sound and Media", code: privileges_1.PrivilegeCode.SOUND_AND_MEDIA },
            [mechanical_1.MechanicalRole.ROVING_MIC]: { pt: "Microfone Volante", en: "Microphone Attendant", code: privileges_1.PrivilegeCode.MICROPHONE_ATTENDANT },
            [mechanical_1.MechanicalRole.STAGE_MIC]: { pt: "Pedestal", en: "Stage Attendant", code: privileges_1.PrivilegeCode.STAGE_ATTENDANT },
            [mechanical_1.MechanicalRole.OPEN_HALL]: { pt: "Abrir e Fechar o Salão", en: "Open and Close Hall", code: privileges_1.PrivilegeCode.OPEN_AND_CLOSE_HALL },
            [mechanical_1.MechanicalRole.CLOSE_HALL]: { pt: "Abrir e Fechar o Salão", en: "Open and Close Hall", code: privileges_1.PrivilegeCode.OPEN_AND_CLOSE_HALL },
            [mechanical_1.MechanicalRole.OPEN_AND_CLOSE_HALL]: { pt: "Abrir e Fechar o Salão", en: "Open and Close Hall", code: privileges_1.PrivilegeCode.OPEN_AND_CLOSE_HALL }
        };
        const target = rolePrivilegeMap[role];
        if (!target) {
            throw new api_errors_1.BadRequestError("Função inválida.");
        }
        const namesToMatch = [target.pt, target.en, target.code];
        if (role === mechanical_1.MechanicalRole.STAGE_MIC) {
            namesToMatch.push("Stage");
        }
        let privilegesList = publisher.privileges ? [...publisher.privileges] : [];
        if (enabled) {
            if (!privilegesList.includes(target.pt)) {
                privilegesList.push(target.pt);
            }
        }
        else {
            privilegesList = privilegesList.filter(p => !namesToMatch.includes(p));
        }
        publisher.privileges = privilegesList;
        await publisherRepository_1.publisherRepository.save(publisher);
        // Sincroniza tabela publisher_privileges
        const privilegeWhere = [
            { code: target.code },
            { name: target.en },
            { name: target.pt }
        ];
        if (role === mechanical_1.MechanicalRole.STAGE_MIC) {
            privilegeWhere.push({ name: "Stage" });
        }
        const matchingPrivileges = await privilegeRepository_1.privilegeRepository.find({
            where: privilegeWhere
        });
        let primaryPrivilege = matchingPrivileges.find(p => p.code === target.code) || matchingPrivileges[0];
        if (!primaryPrivilege) {
            primaryPrivilege = await privilegeRepository_1.privilegeRepository.save({
                code: target.code,
                name: target.en
            });
            matchingPrivileges.push(primaryPrivilege);
        }
        if (enabled) {
            const existing = await publisherPrivilegeRepository_1.publisherPrivilegeRepository.findOne({
                where: {
                    publisher: { id: publisher.id },
                    privilege: { id: primaryPrivilege.id }
                }
            });
            if (!existing) {
                await publisherPrivilegeRepository_1.publisherPrivilegeRepository.save({
                    publisher,
                    privilege: primaryPrivilege,
                    startDate: null,
                    endDate: null
                });
            }
            else if (existing.endDate) {
                existing.endDate = null;
                await publisherPrivilegeRepository_1.publisherPrivilegeRepository.save(existing);
            }
        }
        else {
            for (const priv of matchingPrivileges) {
                const existingRelations = await publisherPrivilegeRepository_1.publisherPrivilegeRepository.find({
                    where: {
                        publisher: { id: publisher.id },
                        privilege: { id: priv.id }
                    }
                });
                if (existingRelations.length > 0) {
                    await publisherPrivilegeRepository_1.publisherPrivilegeRepository.remove(existingRelations);
                }
            }
        }
        return { success: true };
    }
}
exports.MechanicalScheduleService = MechanicalScheduleService;
