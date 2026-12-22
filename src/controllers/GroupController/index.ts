import { Request, Response } from "express";
import { CustomRequest, CustomRequestPT, ParamsCustomRequest } from "../../types/customRequest";
import { BodyAddPublishersGroupTypes, BodyGroupCreateTypes, BodyUpdateGroupOverseerTypes, ParamsAddPublishersGroupTypes, ParamsDeleteGroupTypes, ParamsGetGroupsTypes } from "./types";
import { congregationRepository } from "../../repositories/congregationRepository";
import { BadRequestError, NotFoundError } from "../../helpers/api-errors";
import { groupOverseersRepository } from "../../repositories/groupOverseersRepository";
import { groupRepository } from "../../repositories/groupRepository";
import { messageErrors } from "../../helpers/messageErrors";
import { publisherRepository } from "../../repositories/publisherRepository";
import { Group } from "../../entities/Group";
import { GroupOverseers } from "../../entities/GroupOverseers";
import { hasPrivilege } from "../../helpers/publisherPrivilegeHelper";
import { PrivilegeCode } from "../../types/privileges";
import { syncLinkedModulesForCongregation } from "../../services/FieldServiceGroupSyncService";

class GroupController {
    async create(req: CustomRequest<BodyGroupCreateTypes>, res: Response) {
        const { name, number, congregation_id, publisher_id } = req.body;

        const congregation = await congregationRepository.findOneBy({ id: congregation_id });

        if (!congregation) throw new NotFoundError(messageErrors.notFound.congregation);

        if (!publisher_id) throw new BadRequestError("It is necessary to have a group overseer. Create one or provide the id.");

        const existingGroups = await groupRepository.find({
            where: { congregation: { id: congregation_id } }
        });

        // Determina o número final sequencial se não informado
        const finalNumber = number?.trim() || String(existingGroups.length + 1);

        const existingGroupNumber = existingGroups.find(g => g.number === finalNumber);
        if (existingGroupNumber) {
            throw new BadRequestError('Já existe um grupo com este número na congregação');
        }

        const trimmedName = name?.trim();
        const finalName = trimmedName || `Grupo ${finalNumber}`;

        if (trimmedName && !/^grupo\s*(?:n[º°o]?\s*)?\d+$/i.test(trimmedName)) {
            const existingGroupName = existingGroups.find(
                g => g.name.trim().toLowerCase() === trimmedName.toLowerCase()
            );
            if (existingGroupName) {
                throw new BadRequestError('Já existe um grupo com este nome na congregação');
            }
        }

        const publisher = await publisherRepository.findOneBy({ id: publisher_id });

        if (!publisher) throw new NotFoundError(messageErrors.notFound.publisher);

        // Verificar se o publisher já é um grupo de supervisores em algum grupo existente
        const existingGroupWithPublisher = await groupRepository.findOne({
            where: { groupOverseers: { publisher: { id: publisher_id } } }
        });

        if (existingGroupWithPublisher) {
            throw new BadRequestError('The publisher is already a group overseer for another group');
        }

        // Crie o grupo de supervisores
        const newGroupOverseers = groupOverseersRepository.create({
            publisher
        });

        const groupOverseers = await groupOverseersRepository.save(newGroupOverseers);

        // Crie o grupo e associe-o ao supervisor
        const newGroup = groupRepository.create({
            name: finalName,
            number: finalNumber,
            congregation,
            groupOverseers: groupOverseers // Adicione o grupo de supervisores aqui
        });

        const newGroupWithOverseers = await groupRepository.save(newGroup);

        // Adicione o group_overseers_id ao publisher
        publisher.groupOverseers = groupOverseers;
        publisher.group = newGroupWithOverseers
        await publisherRepository.save(publisher);

        await syncLinkedModulesForCongregation(congregation_id);

        // Retorne a resposta JSON
        const { congregation: _, ...rest } = newGroupWithOverseers;
        return res.json(rest);
    }

    async getGroups(req: ParamsCustomRequest<ParamsGetGroupsTypes>, res: Response) {
        const { congregation_id } = req.params

        const groups = await groupRepository.find({
            where: {
                congregation: {
                    id: congregation_id
                }
            },
            relations: ["publishers", "publishers.privilegesRelation", "publishers.privilegesRelation.privilege"]
        })

        if (!groups) throw new NotFoundError(messageErrors.notFound.group)

        // Ordenação numérica por número de grupo
        groups.sort((a, b) => (parseInt(a.number, 10) || 0) - (parseInt(b.number, 10) || 0));

        const groupWith = groups.map(group => {
            const { id, name, number, groupOverseers, publishers } = group;
            const validPublishers = (publishers || []).filter(p => hasPrivilege(p, PrivilegeCode.PUBLISHER));

            if (!groupOverseers) {
                // Handle the case where groupOverseers is null
                return {
                    id,
                    name,
                    number,
                    groupOverseers: null,
                    publishers: validPublishers
                };
            }

            const { id: groupOverseersId, publisher } = groupOverseers;

            if (!publisher) {
                // Handle the case where publisher is null
                return {
                    id,
                    name,
                    number,
                    groupOverseers: {
                        id: groupOverseersId ?? null,
                        congregation: null, // Set congregation to null if publisher is null
                    },
                    publishers: validPublishers
                };
            }

            const { congregation: _, id: publisherId, ...rest } = publisher;

            return {
                id,
                name,
                number,
                groupOverseers: {
                    id: groupOverseersId ?? null,
                    publisherId,
                    ...rest
                },
                publishers: validPublishers
            };
        });

        res.status(200).json(groupWith);
    }


    async addPublishersGroup(req: CustomRequestPT<ParamsAddPublishersGroupTypes, BodyAddPublishersGroupTypes>, res: Response) {
        const { group_id } = req.params
        const { publishers_ids } = req.body

        const group = await groupRepository.findOne({
            where: { id: group_id },
            relations: ["congregation"]
        })

        if (!group) throw new NotFoundError(messageErrors.notFound.group)

        const publisherPromises = publishers_ids.map(async (publisher_id) => {
            const publisher = await publisherRepository.findOne({
                where: {
                    id: publisher_id
                },
                relations: ["privilegesRelation", "privilegesRelation.privilege"]
            });

            if (publisher && hasPrivilege(publisher, PrivilegeCode.PUBLISHER)) {
                publisher.group = group
                return publisherRepository.save(publisher);
            } else {
                return null; // Tratar caso não seja encontrado ou não tenha privilégio de publicador
            }
        });

        // Aguardar a resolução de todas as promessas
        const updatedPublishers = await Promise.all(publisherPromises);

        await syncLinkedModulesForCongregation(group.congregation?.id);

        res.send()
    }

    async updateGroupOverseer(req: CustomRequestPT<ParamsAddPublishersGroupTypes, BodyUpdateGroupOverseerTypes>, res: Response) {
        const { group_id } = req.params
        const { publisher_id } = req.body

        const group = await groupRepository.findOneBy({ id: group_id })

        if (!group) throw new NotFoundError(messageErrors.notFound.group)

        const publisher = await publisherRepository.findOneBy({ id: publisher_id });

        if (!publisher) throw new NotFoundError(messageErrors.notFound.publisher)

        const groupOverseerExists = await groupOverseersRepository.findOne({
            where: {
                publisher: {
                    id: publisher_id
                }
            }
        })

        if (groupOverseerExists) {
            group.groupOverseers = groupOverseerExists
            publisher.groupOverseers = groupOverseerExists
            await groupRepository.save(group)
            await publisherRepository.save(publisher)
            return res.send()
        } else {
            const newGroupOverseer = groupOverseersRepository.create({
                publisher
            })
            await groupOverseersRepository.save(newGroupOverseer).then(async (suc) => {
                publisher.groupOverseers = suc
                group.groupOverseers = suc
                await groupRepository.save(group)
                await publisherRepository.save(publisher)
            })
            return res.send()
        }
    }

    async removePublishersGroup(req: CustomRequestPT<ParamsAddPublishersGroupTypes, BodyAddPublishersGroupTypes>, res: Response) {
        const { group_id } = req.params
        const { publishers_ids } = req.body

        const group = await groupRepository.findOne({
            where: { id: group_id },
            relations: ["congregation"]
        })

        if (!group) throw new NotFoundError(messageErrors.notFound.group)

        const publisherPromises = publishers_ids.map(async (publisher_id) => {
            const publisher = await publisherRepository.findOne({
                where: {
                    id: publisher_id
                }
            });

            if (publisher) {
                publisher.group = null
                return publisherRepository.save(publisher);
            } else {
                return null; // Tratar caso o publisher não seja encontrado
            }
        });

        // Aguardar a resolução de todas as promessas
        await Promise.all(publisherPromises);

        await syncLinkedModulesForCongregation(group.congregation?.id);

        res.send()
    }

    async delete(req: ParamsCustomRequest<ParamsDeleteGroupTypes>, res: Response) {
        const { group_id } = req.params

        const group = await groupRepository.findOne({
            where: { id: group_id },
            relations: ["congregation"]
        })

        if (!group) {
            throw new NotFoundError(messageErrors.notFound.group)
        }

        const congregationId = group.congregation?.id

        const publishers = await publisherRepository.find({
            where: {
                group: {
                    id: group_id
                }
            }
        })

        for (const publisher of publishers) {
            publisher.group = null;
            // Salve as alterações no banco de dados
            await publisherRepository.save(publisher);
        }

        await groupRepository.remove(group)

        // Se houver congregação, reordenar e renomear os grupos restantes
        if (congregationId) {
            const remainingGroups = await groupRepository.find({
                where: { congregation: { id: congregationId } }
            })

            // Ordena numericamente pelo número
            remainingGroups.sort((a, b) => {
                const numA = parseInt(a.number, 10) || 0
                const numB = parseInt(b.number, 10) || 0
                return numA - numB
            })

            const updatedGroups: Group[] = []
            for (let i = 0; i < remainingGroups.length; i++) {
                const g = remainingGroups[i]
                const newNum = String(i + 1)
                const isDefaultName = !g.name || /^grupo\s*(?:n[º°o]?\s*)?\d+$/i.test(g.name.trim())

                let changed = false
                if (g.number !== newNum) {
                    g.number = newNum
                    changed = true
                }
                if (isDefaultName && g.name !== `Grupo ${newNum}`) {
                    g.name = `Grupo ${newNum}`
                    changed = true
                }

                if (changed) {
                    updatedGroups.push(g)
                }
            }

            if (updatedGroups.length > 0) {
                await groupRepository.save(updatedGroups)
            }

            await syncLinkedModulesForCongregation(congregationId)
        }

        return res.status(200).end()
    }

    async reorderGroups(req: Request, res: Response) {
        const { congregation_id } = req.params;
        const { orderedGroupIds } = req.body as { orderedGroupIds: string[] };

        if (!orderedGroupIds || !Array.isArray(orderedGroupIds) || orderedGroupIds.length === 0) {
            throw new BadRequestError("A lista de grupos não pode estar vazia");
        }

        const groups = await groupRepository.find({
            where: { congregation: { id: congregation_id } },
        });

        if (groups.length !== orderedGroupIds.length) {
            throw new BadRequestError("A quantidade de grupos enviada não corresponde aos grupos existentes");
        }

        const groupMap = new Map(groups.map(g => [g.id, g]));
        const updatedGroups: Group[] = [];

        orderedGroupIds.forEach((id, index) => {
            const group = groupMap.get(id);
            if (!group) throw new NotFoundError(`Grupo ${id} não encontrado`);

            const newNum = String(index + 1);
            const isDefaultName = !group.name || /^grupo\s*(?:n[º°o]?\s*)?\d+$/i.test(group.name.trim());

            group.number = newNum;
            if (isDefaultName) {
                group.name = `Grupo ${newNum}`;
            }
            updatedGroups.push(group);
        });

        await groupRepository.save(updatedGroups);
        await syncLinkedModulesForCongregation(congregation_id);
        return res.status(200).json(updatedGroups);
    }

}

export default new GroupController()
