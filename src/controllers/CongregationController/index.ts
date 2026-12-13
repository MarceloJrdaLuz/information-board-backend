import { Request, Response } from "express";
import fs from 'fs-extra';
import { In } from "typeorm";
import { config } from "../../config";
import { Congregation, CongregationType } from "../../entities/Congregation";
import { Speaker } from "../../entities/Speaker";
import { validateCoordinates } from "../../functions/validateCoordinates";
import { BadRequestError, NotFoundError } from "../../helpers/api-errors";
import { messageErrors } from "../../helpers/messageErrors";
import { decoder } from "../../middlewares/permissions";
import { deleteFirebase, firebaseUpload } from "../../provider/firebaseStorage";
import { congregationRepository } from "../../repositories/congregationRepository";
import { congregationMeetingScheduleHistoryRepository } from "../../repositories/congregationMeetingScheduleHistoryRepository";
import { groupRepository } from "../../repositories/groupRepository";
import { publisherRepository } from "../../repositories/publisherRepository";
import { speakerRepository } from "../../repositories/speakerRepository";
import { userRepository } from "../../repositories/userRepository";
import { CustomRequest, CustomRequestPT, ParamsCustomRequest, QueryCustomRequest } from "../../types/customRequest";
import { NormalizeFiles } from "../../types/normalizeFile";
import { BodyAuxiliaryCongregationCreateTypes, BodyAuxiliaryCongregationUpdateTypes, BodyCongregationCreateTypes, BodyCongregationUpdateTypes, ParamsAddSpeakerCoordinatorTypes, ParamsAddWatchtowerConductorTypes, ParamsCongregationDeleteTypes, ParamsUpdateCongregationTypes, QueryCongregationDeleteTypes, QueryGetCongregationTypes } from "./types";


class CongregationController {
    async create(req: CustomRequest<BodyCongregationCreateTypes>, res: Response) {
        const { name, number, city, circuit, image_url, address, latitude, longitude } = req.body

        let latNum: number | undefined = undefined
        let lngNum: number | undefined = undefined

        if (latitude !== undefined) {
            latNum = parseFloat(latitude)
            if (isNaN(latNum)) {
                throw new BadRequestError("Invalid latitude format")
            }
        }

        if (longitude !== undefined) {
            lngNum = parseFloat(longitude)
            if (isNaN(lngNum)) {
                throw new BadRequestError("Invalid longitude format")
            }
        }

        if ((latitude != null && longitude == null) ||
            (longitude != null && latitude == null)) {
            throw new BadRequestError("Both latitude and longitude must be provided together")
        }

        if (latNum !== undefined && lngNum !== undefined) {
            validateCoordinates(latNum, lngNum)
        }

        const file = req.file as Express.Multer.File

        const congExists = await congregationRepository.findOne({
            where: [
                { number },                 // já verifica se o número existe
                { name, city }              // verifica se já existe name + city
            ]
        });

        if (congExists) {
            if (congExists.number === number) {
                throw new BadRequestError(`A congregation with number "${number}" already exists.`);
            } else {
                throw new BadRequestError(`A congregation with name "${name}" already exists in city "${city}".`);
            }
        }

        if (!file) {
            saveBD(null)
        }

        if (file) {
            switch (config.storage_type) {
                case 'local':
                    fs.move(`./tmp/uploads/${req.file?.filename}`, `./tmp/uploads/image-home/${number}/${req.file?.filename}`, function (err) {
                        if (err) {
                            console.log(err)
                        }
                    })
                    console.log('Moved')
                    saveBD(null)
                    break;
                case 'firebase':
                    await firebaseUpload(req, res, `image-home/${number}`, saveBD)
                    break;
                default:
                    res.send('Storage local type is not defined at .env')
                    break;
            }
        }

        async function saveBD(file: NormalizeFiles | null) {
            const newCongregation = congregationRepository.create({
                name,
                number,
                city,
                circuit,
                address,
                latitude: latNum,
                longitude: lngNum,
                type: CongregationType.SYSTEM,
                image_url: file?.url ?? "",
                imageKey: file?.key
            })

            await congregationRepository.save(newCongregation).then(() => {
                return res.status(201).send(newCongregation)
            }).catch(err => {
                console.log(err)
                return res.status(500).send({ message: 'Internal server error, checks the logs' })
            })
        }
    }

    async delete(req: QueryCustomRequest<QueryCongregationDeleteTypes>, res: Response) {
        const { id } = req.params

        const congregation = await congregationRepository.findOneBy({ id })

        if (!congregation) {
            throw new NotFoundError('Congregation not found')
        }

        await congregationRepository.remove(congregation)

        return res.status(200).end()
    }

    async update(req: CustomRequestPT<ParamsUpdateCongregationTypes, BodyCongregationUpdateTypes>, res: Response) {
        const {
            name,
            circuit,
            city,
            address,
            latitude,
            longitude,
            dayMeetingLifeAndMinistary,
            dayMeetingPublic,
            hourMeetingLifeAndMinistary,
            hourMeetingPublic
        } = req.body
        const { congregation_id } = req.params

        if (!congregation_id) new BadRequestError("Congregation Id does not provided")

        const congregation = await congregationRepository.findOneBy({ id: congregation_id })

        if (!congregation) new NotFoundError(messageErrors.notFound.congregation)

        const existingCongregation = await congregationRepository.findOne({
            where: {
                name, city
            }
        });

        if (existingCongregation && existingCongregation.id !== congregation_id) {
            throw new BadRequestError(
                `A congregation with name "${name}" already exists in city "${city}".`
            );
        }

        let latNum: number | undefined = undefined
        let lngNum: number | undefined = undefined

        if (latitude !== undefined) {
            latNum = parseFloat(latitude)
            if (isNaN(latNum)) {
                throw new BadRequestError("Invalid latitude format")
            }
        }

        if (longitude !== undefined) {
            lngNum = parseFloat(longitude)
            if (isNaN(lngNum)) {
                throw new BadRequestError("Invalid longitude format")
            }
        }

        if ((latitude != null && longitude == null) ||
            (longitude != null && latitude == null)) {
            throw new BadRequestError("Both latitude and longitude must be provided together")
        }

        if (latNum !== undefined && lngNum !== undefined) {
            validateCoordinates(latNum, lngNum)
        }

        if (congregation) {

            congregation.name = name ?? congregation?.name
            congregation.circuit = circuit ?? congregation?.circuit
            congregation.city = city ?? congregation?.city
            congregation.address = address ?? congregation?.address
            congregation.latitude = latNum ?? congregation?.latitude
            congregation.longitude = lngNum ?? congregation?.longitude
            congregation.dayMeetingLifeAndMinistary = dayMeetingLifeAndMinistary ?? congregation?.dayMeetingLifeAndMinistary
            congregation.hourMeetingLifeAndMinistary = hourMeetingLifeAndMinistary ?? congregation?.hourMeetingLifeAndMinistary
            congregation.dayMeetingPublic = dayMeetingPublic ?? congregation?.dayMeetingPublic
            congregation.hourMeetingPublic = hourMeetingPublic ?? congregation?.hourMeetingPublic
            congregation.type = CongregationType.SYSTEM

            await congregationRepository.save(congregation).then(suc => {
                return res.status(201).json(suc)
            }).catch(err => {
                console.log(err)
                return res.status(500).json({ message: 'Error saving to database' })
            })
        }
    }

    async uploadCongregationPhoto(req: ParamsCustomRequest<ParamsUpdateCongregationTypes>, res: Response) {
        const { congregation_id } = req.params
        const image = req.file

        const congregation = await congregationRepository.findOneBy({ id: congregation_id })

        if (!congregation) throw new NotFoundError(messageErrors.notFound.congregation)

        if (!image) throw new BadRequestError('Any image provided')

        switch (config.storage_type) {
            case 'local':
                fs.move(`./tmp/uploads/${req.file?.filename}`, `./tmp/uploads/image-home/${congregation.number}/${req.file?.filename}`, function (err) {
                    if (err) {
                        console.log(err)
                    }
                })
                console.log('Moved')
                saveBD(null)
                break;
            case 'firebase':
                await firebaseUpload(req, res, `image-home/${congregation.number}`, saveBD)
                break;
            default:
                res.send('Storage local type is not defined at .env')
                break;
        }

        async function saveBD(file: NormalizeFiles | null) {
            if (congregation) {

                if (congregation?.imageKey) {
                    await deleteFirebase(congregation?.imageKey)
                }

                congregation.image_url = file?.url ?? ""
                congregation.imageKey = file?.key ?? ""


                await congregationRepository.save(congregation).then(suc => {
                    return res.status(201).json(suc)
                }).catch(err => {
                    console.log(err)
                    return res.status(500).json({ message: 'Error saving to database' })
                })
            }
        }
    }

    async list(req: Request, res: Response) {
        const requestByUserId = await decoder(req)

        const congregationsResponse: Congregation[] = []

        if (requestByUserId && requestByUserId.roles && requestByUserId.roles[0] && requestByUserId.roles[0].name === 'ADMIN_CONGREGATION') {
            const requestUser = await userRepository.findOne({
                where: {
                    id: requestByUserId.id
                }
            })

            if (requestUser) {
                const cong = await congregationRepository.findOne({
                    where: {
                        id: requestUser.congregation.id
                    }
                })

                if (cong) congregationsResponse.push(cong)
            }
        }

        if (requestByUserId && requestByUserId.roles && requestByUserId.roles[0] && requestByUserId.roles[0].name === 'ADMIN') {
            const congExists = await congregationRepository.find({
                where: {
                    type: CongregationType.SYSTEM
                }
            })

            if (congExists) congregationsResponse.push(...congExists)
        }


        if (!congregationsResponse) {
            throw new NotFoundError('Congregations not found')
        }

        return res.status(200).json(congregationsResponse)
    }

    async getCongregationSystemToTransferPublisher(req: Request, res: Response) {
        const congregations = await congregationRepository.find({
            where: {
                type: CongregationType.SYSTEM
            },
            select: ["name", "city", "circuit", "id"]
        })

        res.status(200).json(congregations)
    }

    async listSystemCongregations(req: Request, res: Response) {
        const congregations = await congregationRepository.find({
            where: {
                type: CongregationType.SYSTEM
            },
            select: ["id", "name", "city", "circuit", "number"],
            order: {
                name: "ASC"
            }
        });

        return res.status(200).json(congregations);
    }

    async getCongregation(req: QueryCustomRequest<QueryGetCongregationTypes>, res: Response) {

        const { number } = req.params

        const congExists = await congregationRepository.findOne({
            where: {
                number,
                type: CongregationType.SYSTEM
            },
            relations: ['meetingScheduleHistory']
        })

        if (!congExists) {
            throw new NotFoundError(messageErrors.notFound.congregation)
        }

        if (congExists.meetingScheduleHistory) {
            congExists.meetingScheduleHistory.sort((a, b) =>
                String(a.effectiveFrom).localeCompare(String(b.effectiveFrom))
            )
        }


        const groups = await groupRepository.find({
            where: {
                congregation: {
                    id: congExists.id
                }
            }, select: ["id", "name", "number"]
        })

        return res.status(200).json({ ...congExists, groups })
    }

    async getAuxiliaryCongregations(req: Request, res: Response) {
        const requestByUserId = await decoder(req)
        const requestUser = await userRepository.findOne({
            where: {
                id: requestByUserId.id
            }
        })

        if (requestUser) {
            const congregations = await congregationRepository.find({
                where: {
                    type: CongregationType.AUXILIARY,
                    creatorCongregation: {
                        id: requestUser.congregation.id
                    }
                }
            })
            let speakers: Speaker[] = [];
            const congregationIds = congregations.map(c => c.id);

            if (congregationIds.length > 0) {
                speakers = await speakerRepository.find({
                    where: {
                        originCongregation: { id: In(congregationIds) }
                    },
                    relations: ["originCongregation"]
                })
            }
            //  Mapear os speakers para a congregação correspondente
            const congregationsWithSpeakers = congregations.map(c => ({
                ...c,
                speakers: speakers.filter(s => s.originCongregation.id === c.id)
            }));

            return res.status(200).json(congregationsWithSpeakers);
        }
    }

    async createAuxiliaryCongregation(req: CustomRequest<BodyAuxiliaryCongregationCreateTypes>, res: Response) {
        const { name, number, city, circuit, dayMeetingPublic, hourMeetingPublic, address, latitude, longitude } = req.body

        const requestUser = await decoder(req)
        const userReq = await userRepository.findOne({
            where: {
                id: requestUser.id
            },
            relations: ['congregation']
        })

        if (number) {
            const existingByNumber = await congregationRepository.findOne({ where: { number } });
            if (existingByNumber) {
                throw new BadRequestError(`A congregation with number "${number}" already exists.`);
            }
        }

        if (userReq?.congregation?.id) {
            const existingByNameCity = await congregationRepository.findOne({
                where: {
                    name,
                    city,
                    type: CongregationType.AUXILIARY,
                    creatorCongregation: { id: userReq.congregation.id }
                }
            });
            if (existingByNameCity) {
                throw new BadRequestError(`A congregation with name "${name}" already exists in city "${city}".`);
            }
        }

        let latNum: number | undefined = undefined
        let lngNum: number | undefined = undefined

        if (latitude !== undefined) {
            latNum = parseFloat(latitude)
            if (isNaN(latNum)) {
                throw new BadRequestError("Invalid latitude format")
            }
        }

        if (longitude !== undefined) {
            lngNum = parseFloat(longitude)
            if (isNaN(lngNum)) {
                throw new BadRequestError("Invalid longitude format")
            }
        }

        if ((latitude != null && longitude == null) ||
            (longitude != null && latitude == null)) {
            throw new BadRequestError("Both latitude and longitude must be provided together")
        }

        if (latNum !== undefined && lngNum !== undefined) {
            validateCoordinates(latNum, lngNum)
        }

        const newCongregation = congregationRepository.create({
            name,
            number,
            city,
            circuit,
            address,
            latitude: latNum,
            longitude: lngNum,
            type: CongregationType.AUXILIARY,
            dayMeetingPublic,
            hourMeetingPublic,
            creatorCongregation: userReq?.congregation
        })

        await congregationRepository.save(newCongregation)
        res.status(201).send(newCongregation)
    }

    async updateAuxiliaryCongregation(req: CustomRequestPT<ParamsUpdateCongregationTypes, BodyAuxiliaryCongregationUpdateTypes>, res: Response) {
        const { congregation_id } = req.params
        const { name, number, city, circuit, dayMeetingPublic, hourMeetingPublic, address, latitude, longitude } = req.body

        const requestUser = await decoder(req)
        const userReq = await userRepository.findOne({
            where: {
                id: requestUser.id
            },
            relations: ['congregation']
        })

        const isSystemAdmin = requestUser.roles?.some(r => r.name === "ADMIN")

        const congregation = await congregationRepository.findOne({
            where: isSystemAdmin
                ? { id: congregation_id, type: CongregationType.AUXILIARY }
                : {
                    id: congregation_id,
                    type: CongregationType.AUXILIARY,
                    creatorCongregation: {
                        id: userReq?.congregation?.id
                    }
                },
            relations: ['creatorCongregation']
        })

        if (!congregation) {
            throw new BadRequestError(messageErrors.notFound.congregation)
        }

        if (number !== undefined && number !== congregation.number) {
            const existingByNumber = await congregationRepository.findOne({ where: { number } });
            if (existingByNumber && existingByNumber.id !== congregation_id) {
                throw new BadRequestError(`A congregation with number "${number}" already exists.`);
            }
        }

        const targetName = name ?? congregation.name;
        const targetCity = city ?? congregation.city;
        const ownerCongregationId = congregation.creatorCongregation?.id ?? userReq?.congregation?.id;

        if (ownerCongregationId) {
            const existingByNameCity = await congregationRepository.findOne({
                where: {
                    name: targetName,
                    city: targetCity,
                    type: CongregationType.AUXILIARY,
                    creatorCongregation: { id: ownerCongregationId }
                }
            });
            if (existingByNameCity && existingByNameCity.id !== congregation_id) {
                throw new BadRequestError(`A congregation with name "${targetName}" already exists in city "${targetCity}".`);
            }
        }

        let latNum: number | undefined = undefined
        let lngNum: number | undefined = undefined

        if (latitude !== undefined) {
            latNum = parseFloat(latitude)
            if (isNaN(latNum)) {
                throw new BadRequestError("Invalid latitude format")
            }
        }

        if (longitude !== undefined) {
            lngNum = parseFloat(longitude)
            if (isNaN(lngNum)) {
                throw new BadRequestError("Invalid longitude format")
            }
        }

        if ((latitude != null && longitude == null) ||
            (longitude != null && latitude == null)) {
            throw new BadRequestError("Both latitude and longitude must be provided together")
        }

        if (latNum !== undefined && lngNum !== undefined) {
            validateCoordinates(latNum, lngNum)
        }

        congregation.name = name ?? congregation.name
        congregation.number = number ?? congregation.number
        congregation.city = city ?? congregation.city
        congregation.circuit = circuit ?? congregation.circuit
        congregation.address = address ?? congregation.address
        congregation.latitude = latNum ?? congregation.latitude
        congregation.longitude = lngNum ?? congregation.longitude
        congregation.type = congregation.type
        congregation.dayMeetingPublic = dayMeetingPublic ?? congregation.dayMeetingPublic
        congregation.hourMeetingPublic = hourMeetingPublic ?? congregation.hourMeetingPublic

        await congregationRepository.save(congregation)
        res.status(201).send(congregation)
    }

    async deleteAuxiliaryCongregation(req: QueryCustomRequest<ParamsCongregationDeleteTypes>, res: Response) {
        const { congregation_id: id } = req.params
        const requestByUserId = await decoder(req)
        const requestUser = await userRepository.findOne({
            where: {
                id: requestByUserId.id
            }
        })

        if (requestUser) {
            const congregation = await congregationRepository.findOne({
                where: {
                    id,
                    type: CongregationType.AUXILIARY,
                    creatorCongregation: {
                        id: requestUser.congregation.id
                    }
                }
            })

            if (!congregation) {
                throw new NotFoundError(messageErrors.notFound.congregation)
            }
            await congregationRepository.remove(congregation)
        }
        return res.status(200).end()
    }

    async addAndUpdateSpeakerCoordinator(req: ParamsCustomRequest<ParamsAddSpeakerCoordinatorTypes>, res: Response) {
        const { congregation_id, publisher_id } = req.params

        const congregation = await congregationRepository.findOne({
            where: {
                id: congregation_id,
                type: CongregationType.SYSTEM
            }
        })

        if (!congregation) {
            throw new NotFoundError(messageErrors.notFound.congregation)
        }

        const publisher = await publisherRepository.findOneBy({ id: publisher_id })

        if (!publisher) {
            throw new NotFoundError(messageErrors.notFound.publisher)
        }

        congregation.speakerCoordinator = publisher

        await congregationRepository.save(congregation)
       
        return res.status(200).end()
    }

    async addAndUpdateWatchtowerConductor(req: ParamsCustomRequest<ParamsAddWatchtowerConductorTypes>, res: Response) {
        const { congregation_id, publisher_id } = req.params

        const congregation = await congregationRepository.findOne({
            where: {
                id: congregation_id,
                type: CongregationType.SYSTEM
            }
        })

        if (!congregation) {
            throw new NotFoundError(messageErrors.notFound.congregation)
        }

        const publisher = await publisherRepository.findOneBy({ id: publisher_id })

        if (!publisher) {
            throw new NotFoundError(messageErrors.notFound.publisher)
        }

        congregation.watchtowerConductor = publisher

        await congregationRepository.save(congregation)
       
        return res.status(200).end()
    }

    async listMeetingScheduleHistory(req: Request, res: Response) {
        const { congregation_id } = req.params

        const history = await congregationMeetingScheduleHistoryRepository.find({
            where: { congregation: { id: congregation_id } },
            order: { effectiveFrom: "ASC" }
        })

        return res.status(200).json(history)
    }

    async upsertMeetingScheduleHistory(req: Request, res: Response) {
        const { congregation_id } = req.params
        const {
            effectiveFrom,
            dayMeetingLifeAndMinistary,
            hourMeetingLifeAndMinistary,
            dayMeetingPublic,
            hourMeetingPublic
        } = req.body

        if (!effectiveFrom || !/^\d{4}-\d{2}-\d{2}$/.test(String(effectiveFrom))) {
            throw new BadRequestError("Valid effectiveFrom (YYYY-MM-DD) is required")
        }

        const congregation = await congregationRepository.findOneBy({ id: congregation_id })
        if (!congregation) {
            throw new NotFoundError(messageErrors.notFound.congregation)
        }

        let entry = await congregationMeetingScheduleHistoryRepository.findOne({
            where: {
                congregation: { id: congregation_id },
                effectiveFrom: String(effectiveFrom)
            }
        })

        if (!entry) {
            entry = congregationMeetingScheduleHistoryRepository.create({
                congregation,
                effectiveFrom: String(effectiveFrom),
                dayMeetingLifeAndMinistary: dayMeetingLifeAndMinistary ?? congregation.dayMeetingLifeAndMinistary ?? null,
                hourMeetingLifeAndMinistary: hourMeetingLifeAndMinistary ?? congregation.hourMeetingLifeAndMinistary ?? null,
                dayMeetingPublic: dayMeetingPublic ?? congregation.dayMeetingPublic ?? null,
                hourMeetingPublic: hourMeetingPublic ?? congregation.hourMeetingPublic ?? null,
            })
        } else {
            if (dayMeetingLifeAndMinistary !== undefined) entry.dayMeetingLifeAndMinistary = dayMeetingLifeAndMinistary
            if (hourMeetingLifeAndMinistary !== undefined) entry.hourMeetingLifeAndMinistary = hourMeetingLifeAndMinistary
            if (dayMeetingPublic !== undefined) entry.dayMeetingPublic = dayMeetingPublic
            if (hourMeetingPublic !== undefined) entry.hourMeetingPublic = hourMeetingPublic
        }

        const saved = await congregationMeetingScheduleHistoryRepository.save(entry)
        return res.status(200).json(saved)
    }

    async deleteMeetingScheduleHistory(req: Request, res: Response) {
        const { congregation_id, history_id } = req.params

        const entry = await congregationMeetingScheduleHistoryRepository.findOne({
            where: {
                id: history_id,
                congregation: { id: congregation_id }
            }
        })

        if (!entry) {
            throw new NotFoundError("Meeting schedule history entry not found")
        }

        await congregationMeetingScheduleHistoryRepository.remove(entry)
        return res.status(200).end()
    }
}

export default new CongregationController()
