"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.syncLinkedModulesForCongregation = exports.syncHospitalityGroupsWithFieldService = exports.syncCleaningGroupsWithFieldService = void 0;
const typeorm_1 = require("typeorm");
const cleaningGroupRepository_1 = require("../repositories/cleaningGroupRepository");
const cleaningScheduleRepository_1 = require("../repositories/cleaningScheduleRepository");
const congregationRepository_1 = require("../repositories/congregationRepository");
const groupRepository_1 = require("../repositories/groupRepository");
const hospitalityAssignmentRepository_1 = require("../repositories/hospitalityAssignmentRepository");
const hospitalityGroupRepository_1 = require("../repositories/hospitalityGroupRepository");
const publisherRepository_1 = require("../repositories/publisherRepository");
async function loadFieldServiceGroups(congregationId) {
    const fieldGroups = await groupRepository_1.groupRepository.find({
        where: { congregation: { id: congregationId } },
        relations: ["publishers", "groupOverseers", "groupOverseers.publisher"],
    });
    fieldGroups.sort((a, b) => (parseInt(a.number, 10) || 0) - (parseInt(b.number, 10) || 0));
    return fieldGroups;
}
async function syncCleaningGroupsWithFieldService(congregationId) {
    var _a, _b, _c, _d, _e;
    const congregation = await congregationRepository_1.congregationRepository.findOneBy({ id: congregationId });
    if (!congregation)
        return [];
    const fieldGroups = await loadFieldServiceGroups(congregationId);
    const existingCleaningGroups = await cleaningGroupRepository_1.cleaningGroupRepository.find({
        where: { congregation: { id: congregationId } },
        relations: ["publishers"],
        order: { order: "ASC" },
    });
    const claimedIds = new Set();
    const resultGroups = [];
    for (let i = 0; i < fieldGroups.length; i++) {
        const fg = fieldGroups[i];
        const targetOrder = parseInt(fg.number, 10) || i + 1;
        const normalizedFgName = (_a = fg.name) === null || _a === void 0 ? void 0 : _a.trim().toLowerCase();
        let match = (_c = (_b = existingCleaningGroups.find((cg) => !claimedIds.has(cg.id) && cg.fieldServiceGroupId === fg.id)) !== null && _b !== void 0 ? _b : existingCleaningGroups.find((cg) => !claimedIds.has(cg.id) && cg.order === targetOrder)) !== null && _c !== void 0 ? _c : existingCleaningGroups.find((cg) => { var _a; return !claimedIds.has(cg.id) && ((_a = cg.name) === null || _a === void 0 ? void 0 : _a.trim().toLowerCase()) === normalizedFgName; });
        if (match) {
            claimedIds.add(match.id);
            match.fieldServiceGroupId = fg.id;
            match.name = fg.name;
            match.order = targetOrder;
            match.publishers = (_d = fg.publishers) !== null && _d !== void 0 ? _d : [];
            resultGroups.push(await cleaningGroupRepository_1.cleaningGroupRepository.save(match));
        }
        else {
            const created = cleaningGroupRepository_1.cleaningGroupRepository.create({
                congregation,
                fieldServiceGroupId: fg.id,
                name: fg.name,
                order: targetOrder,
                dayPreference: "ALL",
                publishers: (_e = fg.publishers) !== null && _e !== void 0 ? _e : [],
            });
            resultGroups.push(await cleaningGroupRepository_1.cleaningGroupRepository.save(created));
        }
    }
    // Remove grupos antigos não vinculados que não possuam programações de limpeza
    const leftovers = existingCleaningGroups.filter((cg) => !claimedIds.has(cg.id));
    for (const leftover of leftovers) {
        const scheduleCount = await cleaningScheduleRepository_1.cleaningScheduleRepository.count({
            where: { group_id: leftover.id },
        });
        if (scheduleCount === 0) {
            await cleaningGroupRepository_1.cleaningGroupRepository.remove(leftover);
        }
        else if (leftover.fieldServiceGroupId) {
            leftover.fieldServiceGroupId = null;
            await cleaningGroupRepository_1.cleaningGroupRepository.save(leftover);
        }
    }
    return resultGroups;
}
exports.syncCleaningGroupsWithFieldService = syncCleaningGroupsWithFieldService;
async function syncHospitalityGroupsWithFieldService(congregationId) {
    var _a, _b, _c, _d, _e, _f, _g, _h;
    const congregation = await congregationRepository_1.congregationRepository.findOneBy({ id: congregationId });
    if (!congregation)
        return [];
    const fieldGroups = await loadFieldServiceGroups(congregationId);
    const existingHospitalityGroups = await hospitalityGroupRepository_1.hospitalityGroupRepository.find({
        where: { congregation: { id: congregationId } },
        relations: ["members", "host"],
        order: { position: "ASC" },
    });
    const claimedIds = new Set();
    const desiredNames = new Set(fieldGroups.map((fg) => { var _a; return (_a = fg.name) === null || _a === void 0 ? void 0 : _a.trim().toLowerCase(); }));
    // Pré-match para identificar quais grupos serão aproveitados
    const matchedMap = new Map();
    for (let i = 0; i < fieldGroups.length; i++) {
        const fg = fieldGroups[i];
        const targetPosition = parseInt(fg.number, 10) || i + 1;
        const normalizedFgName = (_a = fg.name) === null || _a === void 0 ? void 0 : _a.trim().toLowerCase();
        const match = (_c = (_b = existingHospitalityGroups.find((hg) => !claimedIds.has(hg.id) && hg.fieldServiceGroupId === fg.id)) !== null && _b !== void 0 ? _b : existingHospitalityGroups.find((hg) => { var _a; return !claimedIds.has(hg.id) && ((_a = hg.name) === null || _a === void 0 ? void 0 : _a.trim().toLowerCase()) === normalizedFgName; })) !== null && _c !== void 0 ? _c : existingHospitalityGroups.find((hg) => !claimedIds.has(hg.id) && hg.position === targetPosition);
        if (match) {
            claimedIds.add(match.id);
            matchedMap.set(fg.id, match);
        }
    }
    // Remove sobras sem histórico de hospitalidade antes de renomear (evita colisão na unique (congregation, name))
    const leftovers = existingHospitalityGroups.filter((hg) => !claimedIds.has(hg.id));
    for (const leftover of leftovers) {
        const assignmentCount = await hospitalityAssignmentRepository_1.hospitalityAssignmentRepository.count({
            where: { group: { id: leftover.id } },
        });
        if (assignmentCount === 0) {
            await publisherRepository_1.publisherRepository
                .createQueryBuilder()
                .update()
                .set({ hospitalityGroup: null })
                .where("hospitality_group_id = :id", { id: leftover.id })
                .execute();
            await hospitalityGroupRepository_1.hospitalityGroupRepository.remove(leftover);
        }
        else {
            leftover.fieldServiceGroupId = null;
            if (desiredNames.has((_d = leftover.name) === null || _d === void 0 ? void 0 : _d.trim().toLowerCase())) {
                leftover.name = `${leftover.name} (Antigo)`;
            }
            await hospitalityGroupRepository_1.hospitalityGroupRepository.save(leftover);
        }
    }
    // Atualiza ou cria cada grupo de hospitalidade e sincroniza os membros
    const resultGroups = [];
    const assignedPublisherIds = new Set();
    for (let i = 0; i < fieldGroups.length; i++) {
        const fg = fieldGroups[i];
        const targetPosition = parseInt(fg.number, 10) || i + 1;
        let hg = matchedMap.get(fg.id);
        if (hg) {
            hg.fieldServiceGroupId = fg.id;
            hg.name = fg.name;
            hg.position = targetPosition;
            if (!hg.host && ((_e = fg.groupOverseers) === null || _e === void 0 ? void 0 : _e.publisher)) {
                hg.host = fg.groupOverseers.publisher;
            }
            hg = await hospitalityGroupRepository_1.hospitalityGroupRepository.save(hg);
        }
        else {
            hg = hospitalityGroupRepository_1.hospitalityGroupRepository.create({
                congregation,
                fieldServiceGroupId: fg.id,
                name: fg.name,
                position: targetPosition,
                host: (_g = (_f = fg.groupOverseers) === null || _f === void 0 ? void 0 : _f.publisher) !== null && _g !== void 0 ? _g : null,
            });
            hg = await hospitalityGroupRepository_1.hospitalityGroupRepository.save(hg);
        }
        const memberIds = ((_h = fg.publishers) !== null && _h !== void 0 ? _h : []).map((p) => p.id);
        memberIds.forEach((id) => assignedPublisherIds.add(id));
        if (memberIds.length > 0) {
            await publisherRepository_1.publisherRepository
                .createQueryBuilder()
                .update()
                .set({ hospitalityGroup: hg })
                .where("id IN (:...memberIds)", { memberIds })
                .execute();
        }
        resultGroups.push(hg);
    }
    // Remove vínculo de publicadores que saíram dos grupos de campo
    if (resultGroups.length > 0) {
        const resultGroupIds = resultGroups.map((g) => g.id);
        const qb = publisherRepository_1.publisherRepository
            .createQueryBuilder()
            .update()
            .set({ hospitalityGroup: null })
            .where("hospitality_group_id IN (:...resultGroupIds)", { resultGroupIds });
        if (assignedPublisherIds.size > 0) {
            qb.andWhere("id NOT IN (:...assignedPublisherIds)", {
                assignedPublisherIds: Array.from(assignedPublisherIds),
            });
        }
        await qb.execute();
    }
    return hospitalityGroupRepository_1.hospitalityGroupRepository.find({
        where: { id: (0, typeorm_1.In)(resultGroups.map((g) => g.id)) },
        relations: ["members", "host"],
        order: { position: "ASC" },
    });
}
exports.syncHospitalityGroupsWithFieldService = syncHospitalityGroupsWithFieldService;
async function syncLinkedModulesForCongregation(congregationId) {
    if (!congregationId)
        return;
    const congregation = await congregationRepository_1.congregationRepository.findOne({
        where: { id: congregationId },
        select: ["id", "cleaningUsesFieldGroups", "hospitalityUsesFieldGroups"],
    });
    if (!congregation)
        return;
    if (congregation.cleaningUsesFieldGroups) {
        await syncCleaningGroupsWithFieldService(congregationId);
    }
    if (congregation.hospitalityUsesFieldGroups) {
        await syncHospitalityGroupsWithFieldService(congregationId);
    }
}
exports.syncLinkedModulesForCongregation = syncLinkedModulesForCongregation;
