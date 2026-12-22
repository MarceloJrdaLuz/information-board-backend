import { In } from "typeorm";
import { CleaningGroup } from "../entities/CleaningGroup";
import { Group } from "../entities/Group";
import { HospitalityGroup } from "../entities/HospitalityGroup.";
import { cleaningGroupRepository } from "../repositories/cleaningGroupRepository";
import { cleaningScheduleRepository } from "../repositories/cleaningScheduleRepository";
import { congregationRepository } from "../repositories/congregationRepository";
import { groupRepository } from "../repositories/groupRepository";
import { hospitalityAssignmentRepository } from "../repositories/hospitalityAssignmentRepository";
import { hospitalityGroupRepository } from "../repositories/hospitalityGroupRepository";
import { publisherRepository } from "../repositories/publisherRepository";

async function loadFieldServiceGroups(congregationId: string): Promise<Group[]> {
    const fieldGroups = await groupRepository.find({
        where: { congregation: { id: congregationId } },
        relations: ["publishers", "groupOverseers", "groupOverseers.publisher"],
    });

    fieldGroups.sort((a, b) => (parseInt(a.number, 10) || 0) - (parseInt(b.number, 10) || 0));
    return fieldGroups;
}

export async function syncCleaningGroupsWithFieldService(congregationId: string): Promise<CleaningGroup[]> {
    const congregation = await congregationRepository.findOneBy({ id: congregationId });
    if (!congregation) return [];

    const fieldGroups = await loadFieldServiceGroups(congregationId);
    const existingCleaningGroups = await cleaningGroupRepository.find({
        where: { congregation: { id: congregationId } },
        relations: ["publishers"],
        order: { order: "ASC" },
    });

    const claimedIds = new Set<string>();
    const resultGroups: CleaningGroup[] = [];

    for (let i = 0; i < fieldGroups.length; i++) {
        const fg = fieldGroups[i];
        const targetOrder = parseInt(fg.number, 10) || i + 1;
        const normalizedFgName = fg.name?.trim().toLowerCase();

        let match =
            existingCleaningGroups.find((cg) => !claimedIds.has(cg.id) && cg.fieldServiceGroupId === fg.id) ??
            existingCleaningGroups.find((cg) => !claimedIds.has(cg.id) && cg.order === targetOrder) ??
            existingCleaningGroups.find(
                (cg) => !claimedIds.has(cg.id) && cg.name?.trim().toLowerCase() === normalizedFgName
            );

        if (match) {
            claimedIds.add(match.id);
            match.fieldServiceGroupId = fg.id;
            match.name = fg.name;
            match.order = targetOrder;
            match.publishers = fg.publishers ?? [];
            resultGroups.push(await cleaningGroupRepository.save(match));
        } else {
            const created = cleaningGroupRepository.create({
                congregation,
                fieldServiceGroupId: fg.id,
                name: fg.name,
                order: targetOrder,
                dayPreference: "ALL",
                publishers: fg.publishers ?? [],
            });
            resultGroups.push(await cleaningGroupRepository.save(created));
        }
    }

    // Remove grupos antigos não vinculados que não possuam programações de limpeza
    const leftovers = existingCleaningGroups.filter((cg) => !claimedIds.has(cg.id));
    for (const leftover of leftovers) {
        const scheduleCount = await cleaningScheduleRepository.count({
            where: { group_id: leftover.id },
        });
        if (scheduleCount === 0) {
            await cleaningGroupRepository.remove(leftover);
        } else if (leftover.fieldServiceGroupId) {
            leftover.fieldServiceGroupId = null;
            await cleaningGroupRepository.save(leftover);
        }
    }

    return resultGroups;
}

export async function syncHospitalityGroupsWithFieldService(congregationId: string): Promise<HospitalityGroup[]> {
    const congregation = await congregationRepository.findOneBy({ id: congregationId });
    if (!congregation) return [];

    const fieldGroups = await loadFieldServiceGroups(congregationId);
    const existingHospitalityGroups = await hospitalityGroupRepository.find({
        where: { congregation: { id: congregationId } },
        relations: ["members", "host"],
        order: { position: "ASC" },
    });

    const claimedIds = new Set<string>();
    const desiredNames = new Set(fieldGroups.map((fg) => fg.name?.trim().toLowerCase()));

    // Pré-match para identificar quais grupos serão aproveitados
    const matchedMap = new Map<string, HospitalityGroup>();
    for (let i = 0; i < fieldGroups.length; i++) {
        const fg = fieldGroups[i];
        const targetPosition = parseInt(fg.number, 10) || i + 1;
        const normalizedFgName = fg.name?.trim().toLowerCase();

        const match =
            existingHospitalityGroups.find((hg) => !claimedIds.has(hg.id) && hg.fieldServiceGroupId === fg.id) ??
            existingHospitalityGroups.find(
                (hg) => !claimedIds.has(hg.id) && hg.name?.trim().toLowerCase() === normalizedFgName
            ) ??
            existingHospitalityGroups.find((hg) => !claimedIds.has(hg.id) && hg.position === targetPosition);

        if (match) {
            claimedIds.add(match.id);
            matchedMap.set(fg.id, match);
        }
    }

    // Remove sobras sem histórico de hospitalidade antes de renomear (evita colisão na unique (congregation, name))
    const leftovers = existingHospitalityGroups.filter((hg) => !claimedIds.has(hg.id));
    for (const leftover of leftovers) {
        const assignmentCount = await hospitalityAssignmentRepository.count({
            where: { group: { id: leftover.id } },
        });
        if (assignmentCount === 0) {
            await publisherRepository
                .createQueryBuilder()
                .update()
                .set({ hospitalityGroup: null })
                .where("hospitality_group_id = :id", { id: leftover.id })
                .execute();
            await hospitalityGroupRepository.remove(leftover);
        } else {
            leftover.fieldServiceGroupId = null;
            if (desiredNames.has(leftover.name?.trim().toLowerCase())) {
                leftover.name = `${leftover.name} (Antigo)`;
            }
            await hospitalityGroupRepository.save(leftover);
        }
    }

    // Atualiza ou cria cada grupo de hospitalidade e sincroniza os membros
    const resultGroups: HospitalityGroup[] = [];
    const assignedPublisherIds = new Set<string>();

    for (let i = 0; i < fieldGroups.length; i++) {
        const fg = fieldGroups[i];
        const targetPosition = parseInt(fg.number, 10) || i + 1;
        let hg = matchedMap.get(fg.id);

        if (hg) {
            hg.fieldServiceGroupId = fg.id;
            hg.name = fg.name;
            hg.position = targetPosition;
            if (!hg.host && fg.groupOverseers?.publisher) {
                hg.host = fg.groupOverseers.publisher;
            }
            hg = await hospitalityGroupRepository.save(hg);
        } else {
            hg = hospitalityGroupRepository.create({
                congregation,
                fieldServiceGroupId: fg.id,
                name: fg.name,
                position: targetPosition,
                host: fg.groupOverseers?.publisher ?? null,
            });
            hg = await hospitalityGroupRepository.save(hg);
        }

        const memberIds = (fg.publishers ?? []).map((p) => p.id);
        memberIds.forEach((id) => assignedPublisherIds.add(id));

        if (memberIds.length > 0) {
            await publisherRepository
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
        const qb = publisherRepository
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

    return hospitalityGroupRepository.find({
        where: { id: In(resultGroups.map((g) => g.id)) },
        relations: ["members", "host"],
        order: { position: "ASC" },
    });
}

export async function syncLinkedModulesForCongregation(congregationId?: string | null): Promise<void> {
    if (!congregationId) return;

    const congregation = await congregationRepository.findOne({
        where: { id: congregationId },
        select: ["id", "cleaningUsesFieldGroups", "hospitalityUsesFieldGroups"],
    });

    if (!congregation) return;

    if (congregation.cleaningUsesFieldGroups) {
        await syncCleaningGroupsWithFieldService(congregationId);
    }

    if (congregation.hospitalityUsesFieldGroups) {
        await syncHospitalityGroupsWithFieldService(congregationId);
    }
}
