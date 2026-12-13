"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const publisherRepository_1 = require("../../repositories/publisherRepository");
const api_errors_1 = require("../../helpers/api-errors");
const reportRepository_1 = require("../../repositories/reportRepository");
const enumWeekDays_1 = require("../../types/enumWeekDays");
const Publisher_1 = require("../../entities/Publisher");
const congregationRepository_1 = require("../../repositories/congregationRepository");
const privileges_1 = require("../../types/privileges");
const userRepository_1 = require("../../repositories/userRepository");
const messageErrors_1 = require("../../helpers/messageErrors");
const permissions_1 = require("../../middlewares/permissions");
const publisherPrivilegeHelper_1 = require("../../helpers/publisherPrivilegeHelper");
const privilegesTranslations_1 = require("../../helpers/privilegesTranslations");
const privilegeRepository_1 = require("../../repositories/privilegeRepository");
const publisherPrivilegeRepository_1 = require("../../repositories/publisherPrivilegeRepository");
const totalsReportRepository_1 = require("../../repositories/totalsReportRepository");
const dayjs_1 = __importDefault(require("dayjs"));
class ReportController {
    async create(req, res) {
        var _a;
        const { month, year, publisher_id, hours, studies, observations } = req.body;
        if (!Object.values(enumWeekDays_1.Months).some(enumMonth => enumMonth === month)) {
            return res.status(400).json({ message: 'Invalid month value' });
        }
        const publisherExists = await publisherRepository_1.publisherRepository.findOne({
            where: {
                id: publisher_id
            },
            relations: ["privilegesRelation", "privilegesRelation.privilege", "congregation"]
        });
        if (!publisherExists)
            throw new api_errors_1.NotFoundError('Publisher was not found');
        if (!(0, publisherPrivilegeHelper_1.hasPrivilege)(publisherExists, privileges_1.PrivilegeCode.PUBLISHER)) {
            throw new api_errors_1.BadRequestError('This person is not an approved publisher');
        }
        if (publisherExists.situation === Publisher_1.Situation.Removido || publisherExists.situation === Publisher_1.Situation.Desassociado) {
            throw new api_errors_1.BadRequestError('Publisher is not authorized to submit reports');
        }
        const monthRange = (0, privilegesTranslations_1.getMonthDateRange)(month, year);
        if (monthRange) {
            const startOfTargetMonth = (0, dayjs_1.default)(monthRange.startDate);
            const deadline = startOfTargetMonth.add(1, "month").date(20).endOf("day");
            if ((0, dayjs_1.default)().isAfter(deadline)) {
                throw new api_errors_1.BadRequestError(`O prazo para enviar ou alterar o relatório de ${month} encerrou no dia 20 (os relatórios da congregação já foram enviados). Fale com o secretário caso precise de ajustes.`);
            }
        }
        if ((_a = publisherExists.congregation) === null || _a === void 0 ? void 0 : _a.id) {
            const totals = await totalsReportRepository_1.totalsReportsRepository.findOne({
                where: {
                    congregation: { id: publisherExists.congregation.id },
                    month: month,
                    year: String(year)
                }
            });
            if (totals) {
                throw new api_errors_1.BadRequestError(`O relatório de ${month} já foi fechado pelo secretário da congregação. Para qualquer alteração, fale diretamente com o secretário.`);
            }
        }
        const targetDate = monthRange ? new Date(monthRange.startDate) : new Date();
        const activePrivileges = (0, publisherPrivilegeHelper_1.getActivePrivilegeNamesPT)(publisherExists, targetDate);
        let existingReport = await reportRepository_1.reportRepository.findOne({
            where: {
                month: month,
                year,
                publisher: {
                    id: publisherExists.id
                }
            }
        });
        if (existingReport) {
            existingReport.hours = hours;
            existingReport.studies = studies;
            existingReport.observations = observations;
            if (!existingReport.privileges || existingReport.privileges.length === 0) {
                existingReport.privileges = activePrivileges;
            }
            await reportRepository_1.reportRepository.save(existingReport).then(updatedReport => {
                return res.status(200).json(updatedReport);
            }).catch(err => {
                console.log(err);
            });
        }
        else {
            const newReport = reportRepository_1.reportRepository.create({
                month: month,
                year,
                publisher: publisherExists,
                privileges: activePrivileges,
                hours,
                studies,
                observations
            });
            await reportRepository_1.reportRepository.save(newReport).then(createdReport => {
                return res.status(201).json(createdReport);
            }).catch(err => {
                console.log(err);
            });
        }
    }
    async getReports(req, res) {
        const { congregationId } = req.params;
        const congregation = await congregationRepository_1.congregationRepository.findOneBy({ id: congregationId });
        if (!congregation)
            throw new api_errors_1.NotFoundError('Congregation was not found');
        const reports = await reportRepository_1.reportRepository
            .createQueryBuilder("report")
            .innerJoinAndSelect("report.publisher", "publisher")
            .leftJoinAndSelect("publisher.privilegesRelation", "privilegesRelation")
            .leftJoinAndSelect("privilegesRelation.privilege", "privilege")
            .where("publisher.congregation_id = :congregationId", { congregationId })
            .getMany();
        if (reports.length === 0)
            throw new api_errors_1.NotFoundError('Any report in this congregation was found');
        const response = reports.map(report => ({
            id: report.id,
            month: report.month,
            year: report.year,
            hours: report.hours,
            studies: report.studies,
            observations: report.observations,
            publisher: {
                ...report.publisher
            },
            privileges: report.privileges
        }));
        res.json(response);
    }
    async getMyReports(req, res) {
        var _a;
        const userLogged = await (0, permissions_1.decoder)(req);
        const user = await userRepository_1.userRepository.findOne({ where: { id: userLogged.id }, relations: ["publisher"], select: ["publisher"] });
        if (!user)
            throw new api_errors_1.NotFoundError(messageErrors_1.messageErrors.notFound.user);
        if (!user.publisher)
            throw new api_errors_1.BadRequestError("You are not linked to a publisher yet");
        const reports = await reportRepository_1.reportRepository.find({
            where: {
                publisher: {
                    id: (_a = user === null || user === void 0 ? void 0 : user.publisher) === null || _a === void 0 ? void 0 : _a.id
                },
            },
        });
        res.json(reports);
    }
    async getReportsByMonth(req, res) {
        const { congregationId } = req.params;
        const congregation = await congregationRepository_1.congregationRepository.findOneBy({ id: congregationId });
        if (!congregation)
            throw new api_errors_1.NotFoundError('Congregation was not found');
        const reports = await reportRepository_1.reportRepository
            .createQueryBuilder("report")
            .innerJoinAndSelect("report.publisher", "publisher")
            .leftJoinAndSelect("publisher.privilegesRelation", "privilegesRelation")
            .leftJoinAndSelect("privilegesRelation.privilege", "privilege")
            .where("publisher.congregation_id = :congregationId", { congregationId })
            .getMany();
        if (reports.length === 0)
            throw new api_errors_1.NotFoundError('Any report in this congregation was found');
        const response = reports.map(report => ({
            id: report.id,
            month: report.month,
            year: report.year,
            hours: report.hours,
            studies: report.studies,
            observations: report.observations,
            publisher: {
                ...report.publisher
            },
            privileges: report.privileges
        }));
        res.json(response);
    }
    async updatePrivilege(req, res) {
        var _a;
        const { reports } = req.body;
        for (const report of reports) {
            // Encontre o relatório no banco de dados com base no report_id
            const existingReport = await reportRepository_1.reportRepository.findOneBy({ id: report.report_id });
            if (existingReport) {
                const privilegesExists = (_a = report.privileges) === null || _a === void 0 ? void 0 : _a.every(privilege => Object.values(privileges_1.Privileges).includes(privilege));
                if (!privilegesExists)
                    throw new api_errors_1.BadRequestError('Some privilege not exists');
                // Atualize o privilégio do relatório com os novos valores
                existingReport.privileges = report.privileges;
                // Salve a atualização no banco de dados
                await reportRepository_1.reportRepository.save(existingReport);
            }
        }
        res.send();
    }
    async deleteReport(req, res) {
        const { report_id: id } = req.params;
        const report = await reportRepository_1.reportRepository.findOne({
            where: {
                id
            },
        });
        if (!report)
            throw new api_errors_1.BadRequestError('Report not exists');
        await reportRepository_1.reportRepository.remove(report);
        return res.status(200).end();
    }
    async createReportManually(req, res) {
        var _a, _b;
        const { month, year, publisher, hours, studies, observations } = req.body;
        if (!Object.values(enumWeekDays_1.Months).some(enumMonth => enumMonth === month)) {
            return res.status(400).json({ message: 'Invalid month value' });
        }
        const publisherExists = await publisherRepository_1.publisherRepository.findOne({
            where: {
                id: publisher.id
            },
            relations: ["privilegesRelation", "privilegesRelation.privilege", "congregation"]
        });
        if (!publisherExists)
            throw new api_errors_1.NotFoundError('Publisher was not found');
        const monthRange = (0, privilegesTranslations_1.getMonthDateRange)(month, year);
        const targetDate = monthRange ? new Date(monthRange.startDate) : new Date();
        let reportPrivileges;
        const activeFromRelation = (0, publisherPrivilegeHelper_1.getActivePrivilegeNamesPT)(publisherExists, targetDate);
        if (activeFromRelation && activeFromRelation.length > 0) {
            reportPrivileges = activeFromRelation;
        }
        else if ((publisher === null || publisher === void 0 ? void 0 : publisher.privileges) && Array.isArray(publisher.privileges) && publisher.privileges.length > 0) {
            reportPrivileges = publisher.privileges;
        }
        else {
            reportPrivileges = ["Publicador"];
        }
        // Sincroniza designação de Pioneiro Auxiliar para o mês
        if (monthRange) {
            const formattedLegacyMonth = `${privilegesTranslations_1.PT_MONTH_NAMES[monthRange.monthIndex]}-${year}`;
            const isAuxSelected = reportPrivileges.some(p => p === "Pioneiro Auxiliar" || p === privileges_1.Privileges.PIONEIROAUXILIAR);
            let auxPrivilege = await privilegeRepository_1.privilegeRepository.findOne({
                where: [{ code: privileges_1.PrivilegeCode.AUXILIARY_PIONEER }, { name: "Auxiliary Pioneer" }]
            });
            if (!auxPrivilege) {
                auxPrivilege = await privilegeRepository_1.privilegeRepository.save({
                    code: privileges_1.PrivilegeCode.AUXILIARY_PIONEER,
                    name: "Auxiliary Pioneer"
                });
            }
            let pubMonths = publisherExists.pioneerMonths ? [...publisherExists.pioneerMonths] : [];
            let publisherUpdated = false;
            if (isAuxSelected) {
                if (!pubMonths.some(pm => pm.trim().toLowerCase() === formattedLegacyMonth.toLowerCase())) {
                    pubMonths.push(formattedLegacyMonth);
                    publisherExists.pioneerMonths = pubMonths;
                    publisherUpdated = true;
                }
                const existingAuxPrivilege = (_a = publisherExists.privilegesRelation) === null || _a === void 0 ? void 0 : _a.find(pp => {
                    var _a, _b;
                    return (((_a = pp.privilege) === null || _a === void 0 ? void 0 : _a.code) === privileges_1.PrivilegeCode.AUXILIARY_PIONEER ||
                        ((_b = pp.privilege) === null || _b === void 0 ? void 0 : _b.name) === "Auxiliary Pioneer") &&
                        (0, dayjs_1.default)(pp.startDate).format("YYYY-MM-DD") === monthRange.startDate &&
                        (0, dayjs_1.default)(pp.endDate).format("YYYY-MM-DD") === monthRange.endDate;
                });
                if (!existingAuxPrivilege) {
                    const newPriv = await publisherPrivilegeRepository_1.publisherPrivilegeRepository.save({
                        publisher: publisherExists,
                        publisherId: publisherExists.id,
                        privilege: auxPrivilege,
                        privilegeId: auxPrivilege.id,
                        startDate: monthRange.startDate,
                        endDate: monthRange.endDate
                    });
                    if (!publisherExists.privilegesRelation) {
                        publisherExists.privilegesRelation = [];
                    }
                    publisherExists.privilegesRelation.push(newPriv);
                }
            }
            else {
                if (pubMonths.some(pm => pm.trim().toLowerCase() === formattedLegacyMonth.toLowerCase())) {
                    pubMonths = pubMonths.filter(pm => pm.trim().toLowerCase() !== formattedLegacyMonth.toLowerCase());
                    publisherExists.pioneerMonths = pubMonths;
                    publisherUpdated = true;
                }
                const existingAuxPrivilege = (_b = publisherExists.privilegesRelation) === null || _b === void 0 ? void 0 : _b.find(pp => {
                    var _a, _b;
                    return (((_a = pp.privilege) === null || _a === void 0 ? void 0 : _a.code) === privileges_1.PrivilegeCode.AUXILIARY_PIONEER ||
                        ((_b = pp.privilege) === null || _b === void 0 ? void 0 : _b.name) === "Auxiliary Pioneer") &&
                        (0, dayjs_1.default)(pp.startDate).format("YYYY-MM-DD") === monthRange.startDate &&
                        (0, dayjs_1.default)(pp.endDate).format("YYYY-MM-DD") === monthRange.endDate;
                });
                if (existingAuxPrivilege) {
                    await publisherPrivilegeRepository_1.publisherPrivilegeRepository.remove(existingAuxPrivilege);
                    publisherExists.privilegesRelation = publisherExists.privilegesRelation.filter(pp => pp.id !== existingAuxPrivilege.id);
                }
            }
            if (publisherUpdated) {
                await publisherRepository_1.publisherRepository.update(publisherExists.id, {
                    pioneerMonths: pubMonths
                });
            }
        }
        let existingReport = await reportRepository_1.reportRepository.findOne({
            where: {
                month: month,
                year,
                publisher: {
                    id: publisherExists.id
                }
            }
        });
        if (existingReport) {
            existingReport.hours = hours;
            existingReport.studies = studies;
            existingReport.observations = observations;
            existingReport.privileges = reportPrivileges;
            const updatedReport = await reportRepository_1.reportRepository.save(existingReport);
            return res.status(200).json(updatedReport);
        }
        else {
            const newReport = reportRepository_1.reportRepository.create({
                month: month,
                year,
                publisher: publisherExists,
                privileges: reportPrivileges,
                hours,
                studies,
                observations
            });
            const createdReport = await reportRepository_1.reportRepository.save(newReport);
            return res.status(201).json(createdReport);
        }
    }
    async getReportStatus(req, res) {
        const { congregation_number } = req.params;
        const month = req.query.month;
        const year = req.query.year;
        if (!congregation_number || !month || !year) {
            return res.status(400).json({ message: 'Parâmetros inválidos' });
        }
        const congregation = await congregationRepository_1.congregationRepository.findOneBy({ number: congregation_number });
        if (!congregation) {
            throw new api_errors_1.NotFoundError('Congregação não encontrada');
        }
        const monthRange = (0, privilegesTranslations_1.getMonthDateRange)(month, year);
        let isExpired = false;
        let deadlineDate = "";
        if (monthRange) {
            const startOfTargetMonth = (0, dayjs_1.default)(monthRange.startDate);
            const deadline = startOfTargetMonth.add(1, "month").date(20).endOf("day");
            deadlineDate = deadline.format("DD/MM/YYYY");
            isExpired = (0, dayjs_1.default)().isAfter(deadline);
        }
        const cleanMonth = String(month).trim().toLowerCase();
        const monthIndex = privilegesTranslations_1.MONTH_MAP_PT[cleanMonth];
        const monthNamesEnum = [
            enumWeekDays_1.Months.JANEIRO, enumWeekDays_1.Months.FEVEREIRO, enumWeekDays_1.Months.MARCO, enumWeekDays_1.Months.ABRIL,
            enumWeekDays_1.Months.MAIO, enumWeekDays_1.Months.JUNHO, enumWeekDays_1.Months.JULHO, enumWeekDays_1.Months.AGOSTO,
            enumWeekDays_1.Months.SETEMBRO, enumWeekDays_1.Months.OUTUBRO, enumWeekDays_1.Months.NOVEMBRO, enumWeekDays_1.Months.DEZEMBRO
        ];
        const monthEnum = monthIndex !== undefined ? monthNamesEnum[monthIndex] : undefined;
        let isClosedBySecretary = false;
        if (monthEnum) {
            const totals = await totalsReportRepository_1.totalsReportsRepository.findOne({
                where: {
                    congregation: { id: congregation.id },
                    month: monthEnum,
                    year: String(year)
                }
            });
            isClosedBySecretary = !!totals;
        }
        const isLocked = isClosedBySecretary || isExpired;
        let message = null;
        if (isClosedBySecretary) {
            message = `O relatório de ${month} já foi fechado pelo secretário da congregação. Para qualquer alteração, fale diretamente com o secretário.`;
        }
        else if (isExpired) {
            message = `O prazo para envio do relatório de ${month} encerrou no dia 20 (os relatórios da congregação já foram enviados). Fale com o secretário caso precise enviar ou fazer ajustes.`;
        }
        return res.json({
            isLocked,
            isClosedBySecretary,
            isExpired,
            deadlineDate,
            message
        });
    }
}
exports.default = new ReportController();
