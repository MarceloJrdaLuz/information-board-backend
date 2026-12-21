"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const child_process_1 = require("child_process");
const dayjs_1 = __importDefault(require("dayjs"));
const moment_timezone_1 = __importDefault(require("moment-timezone"));
const typeorm_1 = require("typeorm");
const config_1 = require("../../config");
const MidweekMeetingPart_1 = require("../../entities/MidweekMeetingPart");
const Notification_1 = require("../../entities/Notification");
const getMonths_1 = require("../../functions/getMonths");
const resolveReminderOccurrence_1 = require("../../helpers/resolveReminderOccurrence");
const meetingAssistanceRepository_1 = require("../../repositories/meetingAssistanceRepository");
const noticeRepository_1 = require("../../repositories/noticeRepository");
const reportRepository_1 = require("../../repositories/reportRepository");
//@ts-expect-error
const mailer_1 = __importDefault(require("../../modules/mailer"));
const cleaningExceptionRepository_1 = require("../../repositories/cleaningExceptionRepository");
const cleaningScheduleRepository_1 = require("../../repositories/cleaningScheduleRepository");
const externalTalkRepository_1 = require("../../repositories/externalTalkRepository");
const fieldServiceExceptionRepository_1 = require("../../repositories/fieldServiceExceptionRepository");
const fieldServiceScheduleRepository_1 = require("../../repositories/fieldServiceScheduleRepository");
const fieldServiceTemplateLocationOverrideRepository_1 = require("../../repositories/fieldServiceTemplateLocationOverrideRepository");
const hospitalityAssignmentRepository_1 = require("../../repositories/hospitalityAssignmentRepository");
const mechanicalScheduleRepository_1 = require("../../repositories/mechanicalScheduleRepository");
const midweekScheduleRepository_1 = require("../../repositories/midweekScheduleRepository");
const publicWitnessAssignmentRepository_1 = require("../../repositories/publicWitnessAssignmentRepository");
const publisherReminderRepository_1 = require("../../repositories/publisherReminderRepository");
const territoryHistoryRepository_1 = require("../../repositories/territoryHistoryRepository");
const weekendScheduleRepository_1 = require("../../repositories/weekendScheduleRepository");
const pushNotificationService_1 = require("../../services/pushNotificationService");
const notificationRepository_1 = require("../../repositories/notificationRepository");
const userRepository_1 = require("../../repositories/userRepository");
const Publisher_1 = require("../../entities/Publisher");
const enumWeekDays_1 = require("../../types/enumWeekDays");
const mechanical_1 = require("../../types/mechanical");
const ScheduleReminderService_1 = require("../../services/ScheduleReminderService");
class CronJobController {
    async deleteExpiredNotices(req, res) {
        const startOfToday = (0, moment_timezone_1.default)().startOf("day").toDate();
        try {
            const expiredNotices = await noticeRepository_1.noticeRepository.find({
                where: {
                    expired: (0, typeorm_1.LessThan)(startOfToday),
                },
            });
            if (expiredNotices.length === 0) {
                return res.status(200).json({
                    message: "No expired notices found",
                    deleted: 0,
                });
            }
            await noticeRepository_1.noticeRepository.remove(expiredNotices);
            return res.status(200).json({
                message: "Expired notices deleted",
                deleted: expiredNotices.length,
                notices: expiredNotices,
            });
        }
        catch (error) {
            console.error(error);
            throw new Error("Error deleting expired notices");
        }
    }
    async cleanOldPublisherReminders(req, res) {
        var _a;
        const today = (0, dayjs_1.default)().startOf("day").format("YYYY-MM-DD");
        try {
            const result = await publisherReminderRepository_1.publisherReminderRepository.delete({
                isRecurring: false,
                endDate: (0, typeorm_1.And)((0, typeorm_1.Not)((0, typeorm_1.IsNull)()), (0, typeorm_1.LessThan)(today))
            });
            const deleted = (_a = result.affected) !== null && _a !== void 0 ? _a : 0;
            return res.json({
                message: "Old publisher reminders cleaned",
                deleted
            });
        }
        catch (error) {
            console.error(error);
            return res.status(500).json({
                message: "Error cleaning old publisher reminders",
                error: error.message
            });
        }
    }
    async reportsCleanUp(req, res) {
        const monthsListReports = (0, getMonths_1.getMonthsOld)(3);
        const monthsListMeetingAssistance = (0, getMonths_1.getMonthsOld)(4);
        if (monthsListMeetingAssistance.length > 0) {
            const deleteAssistanceResult = await meetingAssistanceRepository_1.meetingAssistanceRepository
                .createQueryBuilder()
                .delete()
                .where("LOWER(CAST(month AS text)) || ' ' || year IN (:...months)", {
                months: monthsListMeetingAssistance,
            })
                .execute();
            if (deleteAssistanceResult.affected) {
                console.log(`${deleteAssistanceResult.affected} Meeting Assistance records were deleted`);
            }
        }
        if (monthsListReports.length > 0) {
            const deleteReportsResult = await reportRepository_1.reportRepository
                .createQueryBuilder()
                .delete()
                .where("LOWER(CAST(month AS text)) || ' ' || year IN (:...months)", {
                months: monthsListReports,
            })
                .execute();
            if (deleteReportsResult.affected) {
                console.log(`${deleteReportsResult.affected} Reports records were deleted`);
            }
        }
        res.send();
    }
    async backup(req, res) {
        const dateNow = (0, moment_timezone_1.default)().format("DD/MM/YYYY");
        const dumpCommand = `pg_dump -U ${config_1.config.db_user} -h ${config_1.config.db_host} -p ${config_1.config.db_port} -d ${config_1.config.db_name}`;
        const child = (0, child_process_1.exec)(dumpCommand, {
            maxBuffer: 1024 * 1024 * 10,
            env: { ...process.env, PGPASSWORD: config_1.config.db_pass },
        }, (error, stdout, stderr) => {
            if (error) {
                console.error('Error executing pg_dump command:', error);
                return res.status(500).send({ message: 'Error executing database dump' });
            }
            if (stderr) {
                console.error('pg_dump stderr:', stderr);
            }
            // Send the email with the backup after capturing stdout
            const mailOptions = {
                from: process.env.EMAIL_USER,
                to: config_1.config.email_backup,
                subject: 'Database Backup',
                text: 'Attached is the database backup.',
                template: "backup/index",
                attachments: [
                    {
                        filename: `${dateNow} backup.sql`,
                        content: stdout, // Attach the captured stdout directly as content
                    },
                ],
            };
            mailer_1.default.sendMail(mailOptions, (err, info) => {
                if (err) {
                    console.error('Error sending email:', err);
                    return res.status(500).send({ message: "Error sending email" });
                }
                console.log('Email sent:', info.response);
                res.send({ message: 'Backup successfully emailed' });
            });
        });
    }
    async cleanTerritoryHistory(req, res) {
        try {
            const histories = await territoryHistoryRepository_1.territoryHistoryRepository.find({
                where: {
                    completion_date: (0, typeorm_1.Not)((0, typeorm_1.IsNull)())
                },
                relations: ["territory"],
                order: {
                    completion_date: "DESC"
                }
            });
            const grouped = {};
            for (const history of histories) {
                const territoryId = history.territory.id;
                if (!grouped[territoryId]) {
                    grouped[territoryId] = [];
                }
                grouped[territoryId].push(history);
            }
            const toDelete = [];
            for (const territoryId in grouped) {
                const records = grouped[territoryId];
                if (records.length > 4) {
                    const excess = records.slice(4);
                    toDelete.push(...excess);
                }
            }
            if (toDelete.length > 0) {
                await territoryHistoryRepository_1.territoryHistoryRepository.remove(toDelete);
            }
            const deleted = toDelete.length;
            await mailer_1.default.sendMail({
                from: process.env.EMAIL_USER,
                to: config_1.config.email_backup,
                subject: "🧹 Limpeza de histórico de territórios concluída",
                template: "cleanup/territoryHistory",
                context: {
                    deleted
                }
            });
            return res.json({
                message: "Territory history cleanup completed",
                deleted
            });
        }
        catch (error) {
            console.error(error);
            await mailer_1.default.sendMail({
                from: process.env.EMAIL_USER,
                to: config_1.config.email_backup,
                subject: "❌ Falha na limpeza de histórico de territórios",
                template: "cleanup/error",
                context: {
                    error: error.message
                }
            });
            return res.status(500).json({
                message: "Error cleaning territory history",
                error: error.message
            });
        }
    }
    async cleanOldFieldService(req, res) {
        var _a, _b, _c;
        const overrideLimitDate = (0, dayjs_1.default)()
            .startOf("isoWeek")
            .format("YYYY-MM-DD");
        const scheduleLimitDate = (0, dayjs_1.default)()
            .subtract(6, "month")
            .format("YYYY-MM-DD");
        const exceptionLimitDate = (0, dayjs_1.default)()
            .subtract(1, "month")
            .format("YYYY-MM-DD");
        try {
            // limpa overrides antigos
            const overrideResult = await fieldServiceTemplateLocationOverrideRepository_1.fieldServiceTemplateLocationOverrideRepository.delete({
                week_start: (0, typeorm_1.LessThan)(overrideLimitDate)
            });
            // limpa programações antigas
            const schedulesResult = await fieldServiceScheduleRepository_1.fieldServiceScheduleRepository.delete({
                date: (0, typeorm_1.LessThan)(scheduleLimitDate)
            });
            // limpa exceções antigas
            const exceptionsResult = await fieldServiceExceptionRepository_1.fieldServiceExceptionRepository.delete({
                date: (0, typeorm_1.LessThan)(exceptionLimitDate)
            });
            const deletedOverrides = (_a = overrideResult.affected) !== null && _a !== void 0 ? _a : 0;
            const deletedSchedules = (_b = schedulesResult.affected) !== null && _b !== void 0 ? _b : 0;
            const deletedExceptions = (_c = exceptionsResult.affected) !== null && _c !== void 0 ? _c : 0;
            await mailer_1.default.sendMail({
                from: process.env.EMAIL_USER,
                to: config_1.config.email_backup,
                subject: "🧹 Limpeza semanal de saída de campo",
                template: "cleanup/fieldService",
                context: {
                    deletedOverrides,
                    deletedSchedules,
                    deletedExceptions,
                    limitDateOverrides: overrideLimitDate,
                    limitDateSchedules: scheduleLimitDate,
                    limitDateExceptions: exceptionLimitDate
                }
            });
            return res.json({
                message: "Field service cleanup completed",
                deletedOverrides,
                deletedSchedules,
                deletedExceptions
            });
        }
        catch (error) {
            console.error(error);
            return res.status(500).json({
                message: "Error cleaning field service data",
                error: error.message
            });
        }
    }
    async cleanOldData(req, res) {
        var _a, _b;
        const scheduleLimitDate = (0, dayjs_1.default)().subtract(12, "month").format("YYYY-MM-DD");
        const exceptionLimitDate = (0, dayjs_1.default)().subtract(6, "month").format("YYYY-MM-DD");
        try {
            // Apaga schedules antigos
            const schedulesResult = await cleaningScheduleRepository_1.cleaningScheduleRepository.delete({
                date: (0, typeorm_1.LessThan)(scheduleLimitDate)
            });
            // Apaga exceptions antigas
            const exceptionsResult = await cleaningExceptionRepository_1.cleaningExceptionRepository.delete({
                date: (0, typeorm_1.LessThan)(exceptionLimitDate)
            });
            const deletedSchedules = (_a = schedulesResult.affected) !== null && _a !== void 0 ? _a : 0;
            const deletedExceptions = (_b = exceptionsResult.affected) !== null && _b !== void 0 ? _b : 0;
            await mailer_1.default.sendMail({
                from: process.env.EMAIL_USER,
                to: config_1.config.email_backup,
                subject: "🧹 Limpeza automática concluída",
                template: "cleanup/success",
                context: {
                    deletedSchedules,
                    deletedExceptions,
                    scheduleLimitDate,
                    exceptionLimitDate,
                }
            });
            return res.json({
                message: "Cleanup completed",
                deletedSchedules,
                deletedExceptions,
            });
        }
        catch (error) {
            console.error("Cleanup error:", error);
            await mailer_1.default.sendMail({
                from: process.env.EMAIL_USER,
                to: config_1.config.email_backup,
                subject: "❌ Falha na limpeza automática",
                template: "cleanup/error",
                context: {
                    error: error.message
                }
            });
            return res.status(500).json({
                message: "Error cleaning old data",
                error: error.message
            });
        }
    }
    /**
     * Cron Job diário para disparar notificações push de lembretes pessoais e designações
     */
    async dispatchDailyNotifications(req, res) {
        var _a, _b, _c, _d, _e, _f, _g, _h, _j, _k, _l, _m, _o, _p, _q, _r, _s, _t, _u, _v, _w, _x, _y, _z, _0, _1, _2, _3, _4, _5, _6, _7, _8, _9, _10, _11, _12, _13, _14, _15, _16, _17, _18, _19, _20;
        const today = (0, dayjs_1.default)((0, moment_timezone_1.default)().tz("America/Sao_Paulo").format("YYYY-MM-DD")).startOf("day");
        const todayStr = today.format("YYYY-MM-DD");
        const tomorrow = today.add(1, "day");
        const tomorrowStr = tomorrow.format("YYYY-MM-DD");
        let notificationsSent = 0;
        const sentDetails = [];
        const errors = [];
        const sendNotification = async (pubId, payload, errorType, extraErrorData = {}) => {
            try {
                const result = await pushNotificationService_1.pushNotificationService.sendToPublisher(pubId, payload);
                if (result) {
                    notificationsSent++;
                    sentDetails.push({
                        publisherId: pubId,
                        type: payload.type,
                        title: payload.title,
                        body: payload.body
                    });
                }
            }
            catch (err) {
                errors.push({ type: errorType, publisherId: pubId, error: err.message, ...extraErrorData });
            }
        };
        try {
            // ==========================================
            // 1. LEMBRETES PESSOAIS DO DIA
            // ==========================================
            const activeReminders = await publisherReminderRepository_1.publisherReminderRepository.find({
                where: { isActive: true },
                relations: ["publisher"]
            });
            for (const reminder of activeReminders) {
                if (!reminder.publisher)
                    continue;
                const occurrence = (0, resolveReminderOccurrence_1.resolveReminderOccurrence)(reminder, today);
                if (occurrence) {
                    await sendNotification(reminder.publisher.id, {
                        title: `Lembrete: ${occurrence.title}`,
                        body: occurrence.description || "Você tem um lembrete pessoal agendado para hoje.",
                        type: Notification_1.NotificationType.REMINDER,
                        data: { url: "/dashboard", reminderId: reminder.id }
                    }, "REMINDER", { reminderId: reminder.id });
                }
            }
            // ==========================================
            // 2. DESIGNAÇÕES DE REUNIÃO DE FIM DE SEMANA (Hoje e Amanhã)
            // ==========================================
            const weekendSchedules = await weekendScheduleRepository_1.weekendScheduleRepository.find({
                where: [
                    { date: todayStr },
                    { date: tomorrowStr }
                ],
                relations: ["chairman", "reader", "speaker", "speaker.publisher", "talk", "congregation"]
            });
            for (const s of weekendSchedules) {
                const isToday = s.date === todayStr;
                const timeLabel = isToday ? "hoje" : "amanhã";
                // Presidente
                if ((_a = s.chairman) === null || _a === void 0 ? void 0 : _a.id) {
                    await sendNotification(s.chairman.id, {
                        title: "Designação de Presidente",
                        body: `Você está designado como Presidente da Reunião ${timeLabel} (${(0, dayjs_1.default)(s.date).format("DD/MM")}).`,
                        type: Notification_1.NotificationType.CHAIRMAN,
                        data: { url: "/dashboard", date: s.date }
                    }, "CHAIRMAN");
                }
                // Leitor
                if ((_b = s.reader) === null || _b === void 0 ? void 0 : _b.id) {
                    await sendNotification(s.reader.id, {
                        title: "Designação de Leitor",
                        body: `Você está designado como Leitor da revista A Sentinela ${timeLabel} (${(0, dayjs_1.default)(s.date).format("DD/MM")}).`,
                        type: Notification_1.NotificationType.READING,
                        data: { url: "/dashboard", date: s.date }
                    }, "READING");
                }
                // Orador local
                if ((_d = (_c = s.speaker) === null || _c === void 0 ? void 0 : _c.publisher) === null || _d === void 0 ? void 0 : _d.id) {
                    const talkTitle = ((_e = s.talk) === null || _e === void 0 ? void 0 : _e.title) ? ` - Tema: "${s.talk.title}"` : "";
                    await sendNotification(s.speaker.publisher.id, {
                        title: "Designação de Orador",
                        body: `Você proferirá o discurso público ${timeLabel} (${(0, dayjs_1.default)(s.date).format("DD/MM")})${talkTitle}.`,
                        type: Notification_1.NotificationType.SPEAKER,
                        data: { url: "/dashboard", date: s.date }
                    }, "SPEAKER");
                }
            }
            // ==========================================
            // 2.1 TAREFAS MECÂNICAS DE FIM DE SEMANA (Hoje e Amanhã)
            // ==========================================
            const mechanicalWeekendSchedules = await mechanicalScheduleRepository_1.mechanicalScheduleRepository.find({
                where: [
                    { date: todayStr, meetingType: mechanical_1.MechanicalMeetingType.WEEKEND },
                    { date: tomorrowStr, meetingType: mechanical_1.MechanicalMeetingType.WEEKEND }
                ],
                relations: [
                    "assignments",
                    "assignments.publisher"
                ],
                order: {
                    assignments: {
                        order: "ASC"
                    }
                }
            });
            for (const ms of mechanicalWeekendSchedules) {
                if (ms.hasNoMeeting)
                    continue;
                const isToday = ms.date === todayStr;
                const timeLabel = isToday ? "hoje" : "amanhã";
                const dateFmt = (0, dayjs_1.default)(ms.date).format("DD/MM");
                // Agrupa designações por publicador para o caso de um irmão ter mais de uma função
                const pubMechMap = new Map();
                for (const ma of ms.assignments || []) {
                    if ((_f = ma.publisher) === null || _f === void 0 ? void 0 : _f.id) {
                        const roleLabel = mechanical_1.MechanicalRoleLabels[ma.role] || ma.role;
                        const roleWithOrder = ma.order && ma.order > 1 && (ma.role === mechanical_1.MechanicalRole.ATTENDANT || ma.role === mechanical_1.MechanicalRole.ROVING_MIC || ma.role === mechanical_1.MechanicalRole.STAGE_MIC)
                            ? `${roleLabel} ${ma.order}`
                            : roleLabel;
                        if (!pubMechMap.has(ma.publisher.id)) {
                            pubMechMap.set(ma.publisher.id, []);
                        }
                        pubMechMap.get(ma.publisher.id).push(roleWithOrder);
                    }
                }
                for (const [pubId, roles] of pubMechMap.entries()) {
                    const rolesText = roles.join(", ");
                    const body = roles.length === 1
                        ? `Você está designado para ${rolesText} ${timeLabel} (${dateFmt}) na Reunião de Fim de Semana.`
                        : `Você está designado para (${rolesText}) ${timeLabel} (${dateFmt}) na Reunião de Fim de Semana.`;
                    await sendNotification(pubId, {
                        title: "Tarefa Mecânica • Fim de Semana",
                        body,
                        type: Notification_1.NotificationType.REMINDER,
                        data: { url: "/dashboard", date: ms.date, scheduleId: ms.id }
                    }, "MECHANICAL_WEEKEND", { scheduleId: ms.id });
                }
            }
            // ==========================================
            // 3. DESIGNAÇÕES DE LIMPEZA DO SALÃO (Hoje e Amanhã)
            // ==========================================
            const cleaningSchedules = await cleaningScheduleRepository_1.cleaningScheduleRepository.find({
                where: [
                    { date: todayStr },
                    { date: tomorrowStr }
                ],
                relations: ["group", "group.publishers"]
            });
            for (const c of cleaningSchedules) {
                const isToday = c.date === todayStr;
                const timeLabel = isToday ? "hoje" : "amanhã";
                const publishers = ((_g = c.group) === null || _g === void 0 ? void 0 : _g.publishers) || [];
                const generalSuffix = c.isGeneralCleaning ? " (inclui Limpeza Geral)" : "";
                for (const pub of publishers) {
                    await sendNotification(pub.id, {
                        title: c.isGeneralCleaning
                            ? "Limpeza do Salão + Limpeza Geral"
                            : "Limpeza do Salão do Reino",
                        body: `Seu grupo (${((_h = c.group) === null || _h === void 0 ? void 0 : _h.name) || "Limpeza"}) está escalado para a limpeza do salão ${timeLabel} (${(0, dayjs_1.default)(c.date).format("DD/MM")})${generalSuffix}.`,
                        type: Notification_1.NotificationType.CLEANING,
                        data: { url: "/dashboard", date: c.date, isGeneralCleaning: Boolean(c.isGeneralCleaning) }
                    }, "CLEANING");
                }
            }
            // ==========================================
            // 4. DESIGNAÇÕES DE SAÍDA DE CAMPO (Hoje e Amanhã)
            // ==========================================
            const fieldServiceSchedules = await fieldServiceScheduleRepository_1.fieldServiceScheduleRepository.find({
                where: [
                    { date: todayStr },
                    { date: tomorrowStr }
                ],
                relations: ["leader", "template"]
            });
            for (const fs of fieldServiceSchedules) {
                if ((_j = fs.leader) === null || _j === void 0 ? void 0 : _j.id) {
                    const isToday = fs.date === todayStr;
                    const timeLabel = isToday ? "hoje" : "amanhã";
                    const timeStr = ((_k = fs.template) === null || _k === void 0 ? void 0 : _k.time) ? ` às ${fs.template.time}` : "";
                    const locStr = ((_l = fs.template) === null || _l === void 0 ? void 0 : _l.location) ? ` (${fs.template.location})` : "";
                    await sendNotification(fs.leader.id, {
                        title: "Dirigente de Saída de Campo",
                        body: `Você está escalado como Dirigente de Campo ${timeLabel} (${(0, dayjs_1.default)(fs.date).format("DD/MM")})${timeStr}${locStr}.`,
                        type: Notification_1.NotificationType.FIELD_SERVICE,
                        data: { url: "/dashboard", date: fs.date }
                    }, "FIELD_SERVICE");
                }
            }
            // ==========================================
            // 5. TESTEMUNHO PÚBLICO (Hoje e Amanhã)
            // ==========================================
            const publicWitnessAssignments = await publicWitnessAssignmentRepository_1.publicWitnessAssignmentRepository
                .createQueryBuilder("pw")
                .leftJoinAndSelect("pw.publishers", "allPublishers")
                .leftJoinAndSelect("allPublishers.publisher", "publisher")
                .leftJoinAndSelect("pw.timeSlot", "timeSlot")
                .leftJoinAndSelect("timeSlot.arrangement", "arrangement")
                .where("pw.date IN (:...dates)", { dates: [todayStr, tomorrowStr] })
                .getMany();
            for (const pw of publicWitnessAssignments) {
                const isToday = pw.date === todayStr;
                const timeLabel = isToday ? "hoje" : "amanhã";
                const title = ((_o = (_m = pw.timeSlot) === null || _m === void 0 ? void 0 : _m.arrangement) === null || _o === void 0 ? void 0 : _o.title) || "Testemunho Público";
                const period = pw.timeSlot ? ` (${pw.timeSlot.start_time} - ${pw.timeSlot.end_time})` : "";
                for (const pubRel of pw.publishers || []) {
                    if ((_p = pubRel.publisher) === null || _p === void 0 ? void 0 : _p.id) {
                        await sendNotification(pubRel.publisher.id, {
                            title: "Testemunho Público",
                            body: `Você tem designação no arranjo "${title}" ${timeLabel} (${(0, dayjs_1.default)(pw.date).format("DD/MM")})${period}.`,
                            type: Notification_1.NotificationType.PUBLICWITNESS,
                            data: { url: "/dashboard", date: pw.date }
                        }, "PUBLICWITNESS");
                    }
                }
            }
            // ==========================================
            // 6. DISCURSOS EXTERNOS (Hoje e Amanhã)
            // ==========================================
            const externalTalks = await externalTalkRepository_1.externalTalkRepository.find({
                where: [
                    { date: todayStr },
                    { date: tomorrowStr }
                ],
                relations: ["speaker", "speaker.publisher", "destinationCongregation", "talk"]
            });
            for (const ext of externalTalks) {
                if ((_r = (_q = ext.speaker) === null || _q === void 0 ? void 0 : _q.publisher) === null || _r === void 0 ? void 0 : _r.id) {
                    const isToday = ext.date === todayStr;
                    const timeLabel = isToday ? "hoje" : "amanhã";
                    const cong = ((_s = ext.destinationCongregation) === null || _s === void 0 ? void 0 : _s.name) ? ` na congregação ${ext.destinationCongregation.name}` : "";
                    await sendNotification(ext.speaker.publisher.id, {
                        title: "Discurso fora",
                        body: `Você tem discurso fora agendado ${timeLabel} (${(0, dayjs_1.default)(ext.date).format("DD/MM")})${cong}.`,
                        type: Notification_1.NotificationType.SPEAKER,
                        data: { url: "/dashboard", date: ext.date }
                    }, "EXTERNAL_TALK");
                }
            }
            // ==========================================
            // 7. HOSPITALIDADE (Hoje e Amanhã)
            // ==========================================
            const hospitalityAssignments = await hospitalityAssignmentRepository_1.hospitalityAssignmentRepository.find({
                where: [
                    { weekend: { date: todayStr } },
                    { weekend: { date: tomorrowStr } }
                ],
                relations: ["group", "group.members", "group.host", "weekend"]
            });
            for (const h of hospitalityAssignments) {
                const isToday = ((_t = h.weekend) === null || _t === void 0 ? void 0 : _t.date) === todayStr;
                const timeLabel = isToday ? "hoje" : "amanhã";
                const dateFmt = (0, dayjs_1.default)((_u = h.weekend) === null || _u === void 0 ? void 0 : _u.date).format("DD/MM");
                // Host
                if ((_w = (_v = h.group) === null || _v === void 0 ? void 0 : _v.host) === null || _w === void 0 ? void 0 : _w.id) {
                    await sendNotification(h.group.host.id, {
                        title: "Arranjo de Hospitalidade",
                        body: `Você é o anfitrião do arranjo de hospitalidade ${timeLabel} (${dateFmt}).`,
                        type: Notification_1.NotificationType.HOSPITALITY,
                        data: { url: "/dashboard", date: (_x = h.weekend) === null || _x === void 0 ? void 0 : _x.date }
                    }, "HOSPITALITY_HOST");
                }
                // Grupo
                for (const member of ((_y = h.group) === null || _y === void 0 ? void 0 : _y.members) || []) {
                    if (member.id !== ((_0 = (_z = h.group) === null || _z === void 0 ? void 0 : _z.host) === null || _0 === void 0 ? void 0 : _0.id)) {
                        await sendNotification(member.id, {
                            title: "Arranjo de Hospitalidade",
                            body: `Seu grupo (${((_1 = h.group) === null || _1 === void 0 ? void 0 : _1.name) || ""}) está designado para o arranjo de hospitalidade ${timeLabel} (${dateFmt}).`,
                            type: Notification_1.NotificationType.HOSPITALITY,
                            data: { url: "/dashboard", date: (_2 = h.weekend) === null || _2 === void 0 ? void 0 : _2.date }
                        }, "HOSPITALITY_MEMBER");
                    }
                }
            }
            // ==========================================
            // 8. NOTIFICAÇÃO CONSOLIDADA DA REUNIÃO DE MEIO DE SEMANA (Toda Segunda-feira)
            // ==========================================
            const isMonday = today.day() === 1 || ((_3 = req.query) === null || _3 === void 0 ? void 0 : _3.forceMidweek) === "true" || ((_4 = req.body) === null || _4 === void 0 ? void 0 : _4.forceMidweek) === true;
            if (isMonday) {
                // Início (segunda) e fim (domingo) da semana atual
                const weekMonday = today.day() === 0 ? today.subtract(6, "day") : today.subtract(today.day() - 1, "day");
                const mondayStr = weekMonday.format("YYYY-MM-DD");
                const sundayStr = weekMonday.add(6, "day").format("YYYY-MM-DD");
                const midweekSchedules = await midweekScheduleRepository_1.midweekScheduleRepository.find({
                    where: [
                        { weekDate: mondayStr },
                        { weekDate: (0, typeorm_1.Between)(mondayStr, sundayStr) },
                        { meetingDate: (0, typeorm_1.Between)(mondayStr, sundayStr) }
                    ],
                    relations: [
                        "congregation",
                        "chairman",
                        "openingPrayer",
                        "closingPrayer",
                        "auxCounselor1",
                        "auxCounselor2",
                        "cbsConductor",
                        "cbsReader",
                        "parts",
                        "parts.assignedPublisher",
                        "parts.assistantPublisher"
                    ],
                    order: {
                        parts: {
                            orderIndex: "ASC"
                        }
                    }
                });
                // Deduplica programações caso correspondam a mais de uma condição
                const uniqueSchedules = Array.from(new Map(midweekSchedules.map(s => [s.id, s])).values());
                // Busca designações mecânicas da reunião de meio de semana para o mesmo período
                const mechanicalMidweekSchedules = await mechanicalScheduleRepository_1.mechanicalScheduleRepository.find({
                    where: [
                        { weekStartDate: mondayStr, meetingType: mechanical_1.MechanicalMeetingType.MIDWEEK },
                        { weekStartDate: (0, typeorm_1.Between)(mondayStr, sundayStr), meetingType: mechanical_1.MechanicalMeetingType.MIDWEEK },
                        { date: (0, typeorm_1.Between)(mondayStr, sundayStr), meetingType: mechanical_1.MechanicalMeetingType.MIDWEEK }
                    ],
                    relations: [
                        "congregation",
                        "assignments",
                        "assignments.publisher"
                    ],
                    order: {
                        assignments: {
                            order: "ASC"
                        }
                    }
                });
                const uniqueMechanicalSchedules = Array.from(new Map(mechanicalMidweekSchedules.map(s => [s.id, s])).values());
                const processedMechScheduleIds = new Set();
                const formatMechanicalRole = (role, order) => {
                    const roleLabel = mechanical_1.MechanicalRoleLabels[role] || role;
                    const roleWithOrder = order && order > 1 && (role === mechanical_1.MechanicalRole.ATTENDANT || role === mechanical_1.MechanicalRole.ROVING_MIC || role === mechanical_1.MechanicalRole.STAGE_MIC)
                        ? `${roleLabel} ${order}`
                        : roleLabel;
                    return `${roleWithOrder} (Tarefa Mecânica)`;
                };
                const getRoomSuffix = (room) => {
                    if (room === MidweekMeetingPart_1.MidweekRoom.AUXILIARY_1)
                        return " (Sala Auxiliar 1)";
                    if (room === MidweekMeetingPart_1.MidweekRoom.AUXILIARY_2)
                        return " (Sala Auxiliar 2)";
                    return "";
                };
                for (const schedule of uniqueSchedules) {
                    const meetingDateObj = schedule.meetingDate ? (0, dayjs_1.default)(schedule.meetingDate) : (0, dayjs_1.default)(schedule.weekDate);
                    const meetingDateFmt = meetingDateObj.format("DD/MM");
                    // Mapeia designações por publicador para agrupar em uma só notificação
                    const pubMap = new Map();
                    const addAssignment = (pub, desc) => {
                        if (!(pub === null || pub === void 0 ? void 0 : pub.id))
                            return;
                        if (!pubMap.has(pub.id)) {
                            pubMap.set(pub.id, { id: pub.id, name: pub.name, items: [] });
                        }
                        pubMap.get(pub.id).items.push(desc);
                    };
                    if ((_5 = schedule.chairman) === null || _5 === void 0 ? void 0 : _5.id)
                        addAssignment(schedule.chairman, "Presidente da Reunião");
                    if ((_6 = schedule.openingPrayer) === null || _6 === void 0 ? void 0 : _6.id)
                        addAssignment(schedule.openingPrayer, "Oração Inicial");
                    if ((_7 = schedule.closingPrayer) === null || _7 === void 0 ? void 0 : _7.id)
                        addAssignment(schedule.closingPrayer, "Oração Final");
                    if ((_8 = schedule.auxCounselor1) === null || _8 === void 0 ? void 0 : _8.id)
                        addAssignment(schedule.auxCounselor1, "Conselheiro - Sala Auxiliar 1");
                    if ((_9 = schedule.auxCounselor2) === null || _9 === void 0 ? void 0 : _9.id)
                        addAssignment(schedule.auxCounselor2, "Conselheiro - Sala Auxiliar 2");
                    if ((_10 = schedule.cbsConductor) === null || _10 === void 0 ? void 0 : _10.id)
                        addAssignment(schedule.cbsConductor, "Dirigente do Estudo Bíblico de Congregação");
                    if ((_11 = schedule.cbsReader) === null || _11 === void 0 ? void 0 : _11.id)
                        addAssignment(schedule.cbsReader, "Leitor do Estudo Bíblico de Congregação");
                    const activeParts = (schedule.parts || [])
                        .filter(p => p.isActive !== false)
                        .sort((a, b) => { var _a, _b; return ((_a = a.orderIndex) !== null && _a !== void 0 ? _a : 0) - ((_b = b.orderIndex) !== null && _b !== void 0 ? _b : 0); });
                    for (const part of activeParts) {
                        const roomSuffix = getRoomSuffix(part.room);
                        // Titular da parte
                        if ((_12 = part.assignedPublisher) === null || _12 === void 0 ? void 0 : _12.id) {
                            let desc = part.title || "Parte";
                            const assistantName = ((_13 = part.assistantPublisher) === null || _13 === void 0 ? void 0 : _13.nickname) || ((_14 = part.assistantPublisher) === null || _14 === void 0 ? void 0 : _14.fullName);
                            if (assistantName) {
                                desc += ` (com ${assistantName})`;
                            }
                            desc += roomSuffix;
                            addAssignment(part.assignedPublisher, desc);
                        }
                        // Ajudante da parte
                        if ((_15 = part.assistantPublisher) === null || _15 === void 0 ? void 0 : _15.id) {
                            let desc = `${part.title || "Parte"} - Ajudante`;
                            const titularName = ((_16 = part.assignedPublisher) === null || _16 === void 0 ? void 0 : _16.nickname) || ((_17 = part.assignedPublisher) === null || _17 === void 0 ? void 0 : _17.fullName);
                            if (titularName) {
                                desc += ` de ${titularName}`;
                            }
                            desc += roomSuffix;
                            addAssignment(part.assistantPublisher, desc);
                        }
                    }
                    // Anexa tarefas mecânicas da congregação para a mesma semana na notificação consolidada
                    const scheduleCongId = ((_18 = schedule.congregation) === null || _18 === void 0 ? void 0 : _18.id) || schedule.congregation_id;
                    const matchingMechSchedules = uniqueMechanicalSchedules.filter(ms => { var _a; return (ms.congregation_id === scheduleCongId || ((_a = ms.congregation) === null || _a === void 0 ? void 0 : _a.id) === scheduleCongId) && !ms.hasNoMeeting; });
                    for (const mechSched of matchingMechSchedules) {
                        processedMechScheduleIds.add(mechSched.id);
                        for (const ma of mechSched.assignments || []) {
                            if ((_19 = ma.publisher) === null || _19 === void 0 ? void 0 : _19.id) {
                                addAssignment(ma.publisher, formatMechanicalRole(ma.role, ma.order));
                            }
                        }
                    }
                    for (const [pubId, digest] of pubMap.entries()) {
                        const itemsList = digest.items.map(item => `• ${item}`).join("\n");
                        const title = `Reunião Meio de Semana (${meetingDateFmt})`;
                        const body = digest.items.length === 1
                            ? `Você tem 1 designação nesta semana:\n${itemsList}`
                            : `Você tem ${digest.items.length} designações nesta semana:\n${itemsList}`;
                        await sendNotification(pubId, {
                            title,
                            body,
                            type: Notification_1.NotificationType.REMINDER,
                            data: {
                                url: "/dashboard",
                                scheduleId: schedule.id,
                                meetingDate: schedule.meetingDate || schedule.weekDate
                            }
                        }, "MIDWEEK_WEEKLY_DIGEST", { scheduleId: schedule.id });
                    }
                }
                // Caso existam congregações com tarefas mecânicas cadastradas mas sem programação de meio de semana no banco
                const remainingMechSchedules = uniqueMechanicalSchedules.filter(ms => !processedMechScheduleIds.has(ms.id) && !ms.hasNoMeeting);
                for (const mechSched of remainingMechSchedules) {
                    const meetingDateObj = mechSched.date ? (0, dayjs_1.default)(mechSched.date) : (0, dayjs_1.default)(mechSched.weekStartDate);
                    const meetingDateFmt = meetingDateObj.format("DD/MM");
                    const pubMap = new Map();
                    const addAssignment = (pub, desc) => {
                        if (!(pub === null || pub === void 0 ? void 0 : pub.id))
                            return;
                        if (!pubMap.has(pub.id)) {
                            pubMap.set(pub.id, { id: pub.id, name: pub.name, items: [] });
                        }
                        pubMap.get(pub.id).items.push(desc);
                    };
                    for (const ma of mechSched.assignments || []) {
                        if ((_20 = ma.publisher) === null || _20 === void 0 ? void 0 : _20.id) {
                            addAssignment(ma.publisher, formatMechanicalRole(ma.role, ma.order));
                        }
                    }
                    for (const [pubId, digest] of pubMap.entries()) {
                        const itemsList = digest.items.map(item => `• ${item}`).join("\n");
                        const title = `Reunião Meio de Semana (${meetingDateFmt})`;
                        const body = digest.items.length === 1
                            ? `Você tem 1 designação nesta semana:\n${itemsList}`
                            : `Você tem ${digest.items.length} designações nesta semana:\n${itemsList}`;
                        await sendNotification(pubId, {
                            title,
                            body,
                            type: Notification_1.NotificationType.REMINDER,
                            data: {
                                url: "/dashboard",
                                scheduleId: mechSched.id,
                                meetingDate: mechSched.date || mechSched.weekStartDate
                            }
                        }, "MIDWEEK_WEEKLY_DIGEST", { scheduleId: mechSched.id });
                    }
                }
            }
            // ==========================================
            // 10. LEMBRETES DE RELATÓRIO DE SERVIÇO DE CAMPO (Dias 1 a 20)
            // ==========================================
            const currentDay = today.date();
            if (currentDay >= 1 && currentDay <= 20) {
                const targetPeriodDate = today.subtract(1, "month");
                const targetMonthIndex = targetPeriodDate.month(); // 0 a 11
                const targetYear = targetPeriodDate.format("YYYY");
                const MONTHS_BY_INDEX = [
                    enumWeekDays_1.Months.JANEIRO,
                    enumWeekDays_1.Months.FEVEREIRO,
                    enumWeekDays_1.Months.MARCO,
                    enumWeekDays_1.Months.ABRIL,
                    enumWeekDays_1.Months.MAIO,
                    enumWeekDays_1.Months.JUNHO,
                    enumWeekDays_1.Months.JULHO,
                    enumWeekDays_1.Months.AGOSTO,
                    enumWeekDays_1.Months.SETEMBRO,
                    enumWeekDays_1.Months.OUTUBRO,
                    enumWeekDays_1.Months.NOVEMBRO,
                    enumWeekDays_1.Months.DEZEMBRO,
                ];
                const targetMonthName = MONTHS_BY_INDEX[targetMonthIndex];
                // Buscar usuários com notificações ativas vinculados a publicadores ativos
                const usersWithPush = await userRepository_1.userRepository
                    .createQueryBuilder("user")
                    .innerJoinAndSelect("user.pushSubscriptions", "sub")
                    .innerJoinAndSelect("user.publisher", "publisher")
                    .leftJoinAndSelect("publisher.congregation", "congregation")
                    .leftJoinAndSelect("user.congregation", "userCongregation")
                    .where("publisher.situation = :situation", { situation: Publisher_1.Situation.Ativo })
                    .getMany();
                // Busca em lote apenas os IDs dos publicadores que já enviaram o relatório do mês de referência
                const submittedReports = await reportRepository_1.reportRepository
                    .createQueryBuilder("report")
                    .select("report.publisher_id", "publisherId")
                    .where("report.month = :month", { month: targetMonthName })
                    .andWhere("TRIM(report.year) = :year", { year: targetYear.trim() })
                    .getRawMany();
                const submittedPublisherIds = new Set(submittedReports.map(r => r.publisherId).filter(Boolean));
                for (const user of usersWithPush) {
                    if (!user.publisher)
                        continue;
                    // Se já enviou o relatório, não envia notificação
                    if (submittedPublisherIds.has(user.publisher.id))
                        continue;
                    // Verifica a última notificação de relatório deste usuário
                    const lastReportNotification = await notificationRepository_1.notificationRepository.findOne({
                        select: ["id", "created_at"],
                        where: {
                            user_id: user.id,
                            type: Notification_1.NotificationType.REPORT,
                        },
                        order: { created_at: "DESC" },
                    });
                    const isDayOne = currentDay === 1;
                    if (isDayOne) {
                        // No dia 1, se já enviou hoje, não duplica
                        const alreadySentToday = lastReportNotification &&
                            (0, dayjs_1.default)(lastReportNotification.created_at).isSame(today, "day");
                        if (alreadySentToday)
                            continue;
                    }
                    else {
                        // Dias 2 a 20: notifica apenas se passaram 2 ou mais dias desde a última notificação
                        if (lastReportNotification) {
                            const daysSinceLast = today.diff((0, dayjs_1.default)(lastReportNotification.created_at).startOf("day"), "day");
                            if (daysSinceLast < 2) {
                                continue;
                            }
                        }
                    }
                    const cong = user.publisher.congregation || user.congregation;
                    const congNumber = cong === null || cong === void 0 ? void 0 : cong.number;
                    const reportUrl = congNumber ? `/${congNumber}/relatorio` : "/dashboard";
                    const title = isDayOne
                        ? `Relatório de Serviço de Campo`
                        : `Lembrete: Relatório de ${targetMonthName}`;
                    const body = isDayOne
                        ? `O mês de ${targetMonthName} encerrou! Não se esqueça de enviar seu relatório de atividade.`
                        : `Você ainda não enviou seu relatório de ${targetMonthName}. Toque aqui para enviar.`;
                    await sendNotification(user.publisher.id, {
                        title,
                        body,
                        type: Notification_1.NotificationType.REPORT,
                        data: {
                            url: reportUrl,
                            type: Notification_1.NotificationType.REPORT,
                            month: targetMonthName,
                            year: targetYear,
                        },
                    }, "REPORT_REMINDER", { publisherId: user.publisher.id, month: targetMonthName, year: targetYear });
                }
            }
            return res.json({
                message: "Daily notifications dispatched successfully",
                notificationsSent,
                sentDetails,
                errorsCount: errors.length,
                errors: errors.length > 0 ? errors : undefined,
            });
        }
        catch (error) {
            console.error("Error dispatching daily notifications:", error);
            return res.status(500).json({
                message: "Error dispatching daily notifications",
                error: error.message
            });
        }
    }
    /**
     * Cron Job diário por volta do meio-dia para disparar notificações push
     * aos responsáveis por programações pendentes do próximo mês.
     */
    async dispatchScheduleReminders(req, res) {
        try {
            const result = await ScheduleReminderService_1.scheduleReminderService.dispatchDailyScheduleReminders();
            return res.status(200).json({
                message: "Lembretes de programações disparados com sucesso",
                ...result
            });
        }
        catch (error) {
            console.error("Erro ao disparar lembretes de programações:", error);
            return res.status(500).json({
                message: "Erro ao disparar lembretes de programações",
                error: (error === null || error === void 0 ? void 0 : error.message) || String(error)
            });
        }
    }
}
exports.default = new CronJobController();
