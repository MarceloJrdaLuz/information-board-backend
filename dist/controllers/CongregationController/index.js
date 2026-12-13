"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const fs_extra_1 = __importDefault(require("fs-extra"));
const typeorm_1 = require("typeorm");
const config_1 = require("../../config");
const Congregation_1 = require("../../entities/Congregation");
const validateCoordinates_1 = require("../../functions/validateCoordinates");
const api_errors_1 = require("../../helpers/api-errors");
const messageErrors_1 = require("../../helpers/messageErrors");
const permissions_1 = require("../../middlewares/permissions");
const firebaseStorage_1 = require("../../provider/firebaseStorage");
const congregationRepository_1 = require("../../repositories/congregationRepository");
const congregationMeetingScheduleHistoryRepository_1 = require("../../repositories/congregationMeetingScheduleHistoryRepository");
const groupRepository_1 = require("../../repositories/groupRepository");
const publisherRepository_1 = require("../../repositories/publisherRepository");
const speakerRepository_1 = require("../../repositories/speakerRepository");
const userRepository_1 = require("../../repositories/userRepository");
class CongregationController {
    async create(req, res) {
        var _a, _b;
        const { name, number, city, circuit, image_url, address, latitude, longitude } = req.body;
        let latNum = undefined;
        let lngNum = undefined;
        if (latitude !== undefined) {
            latNum = parseFloat(latitude);
            if (isNaN(latNum)) {
                throw new api_errors_1.BadRequestError("Invalid latitude format");
            }
        }
        if (longitude !== undefined) {
            lngNum = parseFloat(longitude);
            if (isNaN(lngNum)) {
                throw new api_errors_1.BadRequestError("Invalid longitude format");
            }
        }
        if ((latitude != null && longitude == null) ||
            (longitude != null && latitude == null)) {
            throw new api_errors_1.BadRequestError("Both latitude and longitude must be provided together");
        }
        if (latNum !== undefined && lngNum !== undefined) {
            (0, validateCoordinates_1.validateCoordinates)(latNum, lngNum);
        }
        const file = req.file;
        const congExists = await congregationRepository_1.congregationRepository.findOne({
            where: [
                { number },
                { name, city } // verifica se já existe name + city
            ]
        });
        if (congExists) {
            if (congExists.number === number) {
                throw new api_errors_1.BadRequestError(`A congregation with number "${number}" already exists.`);
            }
            else {
                throw new api_errors_1.BadRequestError(`A congregation with name "${name}" already exists in city "${city}".`);
            }
        }
        if (!file) {
            saveBD(null);
        }
        if (file) {
            switch (config_1.config.storage_type) {
                case 'local':
                    fs_extra_1.default.move(`./tmp/uploads/${(_a = req.file) === null || _a === void 0 ? void 0 : _a.filename}`, `./tmp/uploads/image-home/${number}/${(_b = req.file) === null || _b === void 0 ? void 0 : _b.filename}`, function (err) {
                        if (err) {
                            console.log(err);
                        }
                    });
                    console.log('Moved');
                    saveBD(null);
                    break;
                case 'firebase':
                    await (0, firebaseStorage_1.firebaseUpload)(req, res, `image-home/${number}`, saveBD);
                    break;
                default:
                    res.send('Storage local type is not defined at .env');
                    break;
            }
        }
        async function saveBD(file) {
            var _a;
            const newCongregation = congregationRepository_1.congregationRepository.create({
                name,
                number,
                city,
                circuit,
                address,
                latitude: latNum,
                longitude: lngNum,
                type: Congregation_1.CongregationType.SYSTEM,
                image_url: (_a = file === null || file === void 0 ? void 0 : file.url) !== null && _a !== void 0 ? _a : "",
                imageKey: file === null || file === void 0 ? void 0 : file.key
            });
            await congregationRepository_1.congregationRepository.save(newCongregation).then(() => {
                return res.status(201).send(newCongregation);
            }).catch(err => {
                console.log(err);
                return res.status(500).send({ message: 'Internal server error, checks the logs' });
            });
        }
    }
    async delete(req, res) {
        const { id } = req.params;
        const congregation = await congregationRepository_1.congregationRepository.findOneBy({ id });
        if (!congregation) {
            throw new api_errors_1.NotFoundError('Congregation not found');
        }
        await congregationRepository_1.congregationRepository.remove(congregation);
        return res.status(200).end();
    }
    async update(req, res) {
        const { name, circuit, city, address, latitude, longitude, dayMeetingLifeAndMinistary, dayMeetingPublic, hourMeetingLifeAndMinistary, hourMeetingPublic } = req.body;
        const { congregation_id } = req.params;
        if (!congregation_id)
            new api_errors_1.BadRequestError("Congregation Id does not provided");
        const congregation = await congregationRepository_1.congregationRepository.findOneBy({ id: congregation_id });
        if (!congregation)
            new api_errors_1.NotFoundError(messageErrors_1.messageErrors.notFound.congregation);
        const existingCongregation = await congregationRepository_1.congregationRepository.findOne({
            where: {
                name, city
            }
        });
        if (existingCongregation && existingCongregation.id !== congregation_id) {
            throw new api_errors_1.BadRequestError(`A congregation with name "${name}" already exists in city "${city}".`);
        }
        let latNum = undefined;
        let lngNum = undefined;
        if (latitude !== undefined) {
            latNum = parseFloat(latitude);
            if (isNaN(latNum)) {
                throw new api_errors_1.BadRequestError("Invalid latitude format");
            }
        }
        if (longitude !== undefined) {
            lngNum = parseFloat(longitude);
            if (isNaN(lngNum)) {
                throw new api_errors_1.BadRequestError("Invalid longitude format");
            }
        }
        if ((latitude != null && longitude == null) ||
            (longitude != null && latitude == null)) {
            throw new api_errors_1.BadRequestError("Both latitude and longitude must be provided together");
        }
        if (latNum !== undefined && lngNum !== undefined) {
            (0, validateCoordinates_1.validateCoordinates)(latNum, lngNum);
        }
        if (congregation) {
            congregation.name = name !== null && name !== void 0 ? name : congregation === null || congregation === void 0 ? void 0 : congregation.name;
            congregation.circuit = circuit !== null && circuit !== void 0 ? circuit : congregation === null || congregation === void 0 ? void 0 : congregation.circuit;
            congregation.city = city !== null && city !== void 0 ? city : congregation === null || congregation === void 0 ? void 0 : congregation.city;
            congregation.address = address !== null && address !== void 0 ? address : congregation === null || congregation === void 0 ? void 0 : congregation.address;
            congregation.latitude = latNum !== null && latNum !== void 0 ? latNum : congregation === null || congregation === void 0 ? void 0 : congregation.latitude;
            congregation.longitude = lngNum !== null && lngNum !== void 0 ? lngNum : congregation === null || congregation === void 0 ? void 0 : congregation.longitude;
            congregation.dayMeetingLifeAndMinistary = dayMeetingLifeAndMinistary !== null && dayMeetingLifeAndMinistary !== void 0 ? dayMeetingLifeAndMinistary : congregation === null || congregation === void 0 ? void 0 : congregation.dayMeetingLifeAndMinistary;
            congregation.hourMeetingLifeAndMinistary = hourMeetingLifeAndMinistary !== null && hourMeetingLifeAndMinistary !== void 0 ? hourMeetingLifeAndMinistary : congregation === null || congregation === void 0 ? void 0 : congregation.hourMeetingLifeAndMinistary;
            congregation.dayMeetingPublic = dayMeetingPublic !== null && dayMeetingPublic !== void 0 ? dayMeetingPublic : congregation === null || congregation === void 0 ? void 0 : congregation.dayMeetingPublic;
            congregation.hourMeetingPublic = hourMeetingPublic !== null && hourMeetingPublic !== void 0 ? hourMeetingPublic : congregation === null || congregation === void 0 ? void 0 : congregation.hourMeetingPublic;
            congregation.type = Congregation_1.CongregationType.SYSTEM;
            await congregationRepository_1.congregationRepository.save(congregation).then(suc => {
                return res.status(201).json(suc);
            }).catch(err => {
                console.log(err);
                return res.status(500).json({ message: 'Error saving to database' });
            });
        }
    }
    async uploadCongregationPhoto(req, res) {
        var _a, _b;
        const { congregation_id } = req.params;
        const image = req.file;
        const congregation = await congregationRepository_1.congregationRepository.findOneBy({ id: congregation_id });
        if (!congregation)
            throw new api_errors_1.NotFoundError(messageErrors_1.messageErrors.notFound.congregation);
        if (!image)
            throw new api_errors_1.BadRequestError('Any image provided');
        switch (config_1.config.storage_type) {
            case 'local':
                fs_extra_1.default.move(`./tmp/uploads/${(_a = req.file) === null || _a === void 0 ? void 0 : _a.filename}`, `./tmp/uploads/image-home/${congregation.number}/${(_b = req.file) === null || _b === void 0 ? void 0 : _b.filename}`, function (err) {
                    if (err) {
                        console.log(err);
                    }
                });
                console.log('Moved');
                saveBD(null);
                break;
            case 'firebase':
                await (0, firebaseStorage_1.firebaseUpload)(req, res, `image-home/${congregation.number}`, saveBD);
                break;
            default:
                res.send('Storage local type is not defined at .env');
                break;
        }
        async function saveBD(file) {
            var _a, _b;
            if (congregation) {
                if (congregation === null || congregation === void 0 ? void 0 : congregation.imageKey) {
                    await (0, firebaseStorage_1.deleteFirebase)(congregation === null || congregation === void 0 ? void 0 : congregation.imageKey);
                }
                congregation.image_url = (_a = file === null || file === void 0 ? void 0 : file.url) !== null && _a !== void 0 ? _a : "";
                congregation.imageKey = (_b = file === null || file === void 0 ? void 0 : file.key) !== null && _b !== void 0 ? _b : "";
                await congregationRepository_1.congregationRepository.save(congregation).then(suc => {
                    return res.status(201).json(suc);
                }).catch(err => {
                    console.log(err);
                    return res.status(500).json({ message: 'Error saving to database' });
                });
            }
        }
    }
    async list(req, res) {
        const requestByUserId = await (0, permissions_1.decoder)(req);
        const congregationsResponse = [];
        if (requestByUserId && requestByUserId.roles && requestByUserId.roles[0] && requestByUserId.roles[0].name === 'ADMIN_CONGREGATION') {
            const requestUser = await userRepository_1.userRepository.findOne({
                where: {
                    id: requestByUserId.id
                }
            });
            if (requestUser) {
                const cong = await congregationRepository_1.congregationRepository.findOne({
                    where: {
                        id: requestUser.congregation.id
                    }
                });
                if (cong)
                    congregationsResponse.push(cong);
            }
        }
        if (requestByUserId && requestByUserId.roles && requestByUserId.roles[0] && requestByUserId.roles[0].name === 'ADMIN') {
            const congExists = await congregationRepository_1.congregationRepository.find({
                where: {
                    type: Congregation_1.CongregationType.SYSTEM
                }
            });
            if (congExists)
                congregationsResponse.push(...congExists);
        }
        if (!congregationsResponse) {
            throw new api_errors_1.NotFoundError('Congregations not found');
        }
        return res.status(200).json(congregationsResponse);
    }
    async getCongregationSystemToTransferPublisher(req, res) {
        const congregations = await congregationRepository_1.congregationRepository.find({
            where: {
                type: Congregation_1.CongregationType.SYSTEM
            },
            select: ["name", "city", "circuit", "id"]
        });
        res.status(200).json(congregations);
    }
    async listSystemCongregations(req, res) {
        const congregations = await congregationRepository_1.congregationRepository.find({
            where: {
                type: Congregation_1.CongregationType.SYSTEM
            },
            select: ["id", "name", "city", "circuit", "number"],
            order: {
                name: "ASC"
            }
        });
        return res.status(200).json(congregations);
    }
    async getCongregation(req, res) {
        const { number } = req.params;
        const congExists = await congregationRepository_1.congregationRepository.findOne({
            where: {
                number,
                type: Congregation_1.CongregationType.SYSTEM
            },
            relations: ['meetingScheduleHistory']
        });
        if (!congExists) {
            throw new api_errors_1.NotFoundError(messageErrors_1.messageErrors.notFound.congregation);
        }
        if (congExists.meetingScheduleHistory) {
            congExists.meetingScheduleHistory.sort((a, b) => String(a.effectiveFrom).localeCompare(String(b.effectiveFrom)));
        }
        const groups = await groupRepository_1.groupRepository.find({
            where: {
                congregation: {
                    id: congExists.id
                }
            }, select: ["id", "name", "number"]
        });
        return res.status(200).json({ ...congExists, groups });
    }
    async getAuxiliaryCongregations(req, res) {
        const requestByUserId = await (0, permissions_1.decoder)(req);
        const requestUser = await userRepository_1.userRepository.findOne({
            where: {
                id: requestByUserId.id
            }
        });
        if (requestUser) {
            const congregations = await congregationRepository_1.congregationRepository.find({
                where: {
                    type: Congregation_1.CongregationType.AUXILIARY,
                    creatorCongregation: {
                        id: requestUser.congregation.id
                    }
                }
            });
            let speakers = [];
            const congregationIds = congregations.map(c => c.id);
            if (congregationIds.length > 0) {
                speakers = await speakerRepository_1.speakerRepository.find({
                    where: {
                        originCongregation: { id: (0, typeorm_1.In)(congregationIds) }
                    },
                    relations: ["originCongregation"]
                });
            }
            //  Mapear os speakers para a congregação correspondente
            const congregationsWithSpeakers = congregations.map(c => ({
                ...c,
                speakers: speakers.filter(s => s.originCongregation.id === c.id)
            }));
            return res.status(200).json(congregationsWithSpeakers);
        }
    }
    async createAuxiliaryCongregation(req, res) {
        var _a;
        const { name, number, city, circuit, dayMeetingPublic, hourMeetingPublic, address, latitude, longitude } = req.body;
        const requestUser = await (0, permissions_1.decoder)(req);
        const userReq = await userRepository_1.userRepository.findOne({
            where: {
                id: requestUser.id
            },
            relations: ['congregation']
        });
        if (number) {
            const existingByNumber = await congregationRepository_1.congregationRepository.findOne({ where: { number } });
            if (existingByNumber) {
                throw new api_errors_1.BadRequestError(`A congregation with number "${number}" already exists.`);
            }
        }
        if ((_a = userReq === null || userReq === void 0 ? void 0 : userReq.congregation) === null || _a === void 0 ? void 0 : _a.id) {
            const existingByNameCity = await congregationRepository_1.congregationRepository.findOne({
                where: {
                    name,
                    city,
                    type: Congregation_1.CongregationType.AUXILIARY,
                    creatorCongregation: { id: userReq.congregation.id }
                }
            });
            if (existingByNameCity) {
                throw new api_errors_1.BadRequestError(`A congregation with name "${name}" already exists in city "${city}".`);
            }
        }
        let latNum = undefined;
        let lngNum = undefined;
        if (latitude !== undefined) {
            latNum = parseFloat(latitude);
            if (isNaN(latNum)) {
                throw new api_errors_1.BadRequestError("Invalid latitude format");
            }
        }
        if (longitude !== undefined) {
            lngNum = parseFloat(longitude);
            if (isNaN(lngNum)) {
                throw new api_errors_1.BadRequestError("Invalid longitude format");
            }
        }
        if ((latitude != null && longitude == null) ||
            (longitude != null && latitude == null)) {
            throw new api_errors_1.BadRequestError("Both latitude and longitude must be provided together");
        }
        if (latNum !== undefined && lngNum !== undefined) {
            (0, validateCoordinates_1.validateCoordinates)(latNum, lngNum);
        }
        const newCongregation = congregationRepository_1.congregationRepository.create({
            name,
            number,
            city,
            circuit,
            address,
            latitude: latNum,
            longitude: lngNum,
            type: Congregation_1.CongregationType.AUXILIARY,
            dayMeetingPublic,
            hourMeetingPublic,
            creatorCongregation: userReq === null || userReq === void 0 ? void 0 : userReq.congregation
        });
        await congregationRepository_1.congregationRepository.save(newCongregation);
        res.status(201).send(newCongregation);
    }
    async updateAuxiliaryCongregation(req, res) {
        var _a, _b, _c, _d, _e;
        const { congregation_id } = req.params;
        const { name, number, city, circuit, dayMeetingPublic, hourMeetingPublic, address, latitude, longitude } = req.body;
        const requestUser = await (0, permissions_1.decoder)(req);
        const userReq = await userRepository_1.userRepository.findOne({
            where: {
                id: requestUser.id
            },
            relations: ['congregation']
        });
        const isSystemAdmin = (_a = requestUser.roles) === null || _a === void 0 ? void 0 : _a.some(r => r.name === "ADMIN");
        const congregation = await congregationRepository_1.congregationRepository.findOne({
            where: isSystemAdmin
                ? { id: congregation_id, type: Congregation_1.CongregationType.AUXILIARY }
                : {
                    id: congregation_id,
                    type: Congregation_1.CongregationType.AUXILIARY,
                    creatorCongregation: {
                        id: (_b = userReq === null || userReq === void 0 ? void 0 : userReq.congregation) === null || _b === void 0 ? void 0 : _b.id
                    }
                },
            relations: ['creatorCongregation']
        });
        if (!congregation) {
            throw new api_errors_1.BadRequestError(messageErrors_1.messageErrors.notFound.congregation);
        }
        if (number !== undefined && number !== congregation.number) {
            const existingByNumber = await congregationRepository_1.congregationRepository.findOne({ where: { number } });
            if (existingByNumber && existingByNumber.id !== congregation_id) {
                throw new api_errors_1.BadRequestError(`A congregation with number "${number}" already exists.`);
            }
        }
        const targetName = name !== null && name !== void 0 ? name : congregation.name;
        const targetCity = city !== null && city !== void 0 ? city : congregation.city;
        const ownerCongregationId = (_d = (_c = congregation.creatorCongregation) === null || _c === void 0 ? void 0 : _c.id) !== null && _d !== void 0 ? _d : (_e = userReq === null || userReq === void 0 ? void 0 : userReq.congregation) === null || _e === void 0 ? void 0 : _e.id;
        if (ownerCongregationId) {
            const existingByNameCity = await congregationRepository_1.congregationRepository.findOne({
                where: {
                    name: targetName,
                    city: targetCity,
                    type: Congregation_1.CongregationType.AUXILIARY,
                    creatorCongregation: { id: ownerCongregationId }
                }
            });
            if (existingByNameCity && existingByNameCity.id !== congregation_id) {
                throw new api_errors_1.BadRequestError(`A congregation with name "${targetName}" already exists in city "${targetCity}".`);
            }
        }
        let latNum = undefined;
        let lngNum = undefined;
        if (latitude !== undefined) {
            latNum = parseFloat(latitude);
            if (isNaN(latNum)) {
                throw new api_errors_1.BadRequestError("Invalid latitude format");
            }
        }
        if (longitude !== undefined) {
            lngNum = parseFloat(longitude);
            if (isNaN(lngNum)) {
                throw new api_errors_1.BadRequestError("Invalid longitude format");
            }
        }
        if ((latitude != null && longitude == null) ||
            (longitude != null && latitude == null)) {
            throw new api_errors_1.BadRequestError("Both latitude and longitude must be provided together");
        }
        if (latNum !== undefined && lngNum !== undefined) {
            (0, validateCoordinates_1.validateCoordinates)(latNum, lngNum);
        }
        congregation.name = name !== null && name !== void 0 ? name : congregation.name;
        congregation.number = number !== null && number !== void 0 ? number : congregation.number;
        congregation.city = city !== null && city !== void 0 ? city : congregation.city;
        congregation.circuit = circuit !== null && circuit !== void 0 ? circuit : congregation.circuit;
        congregation.address = address !== null && address !== void 0 ? address : congregation.address;
        congregation.latitude = latNum !== null && latNum !== void 0 ? latNum : congregation.latitude;
        congregation.longitude = lngNum !== null && lngNum !== void 0 ? lngNum : congregation.longitude;
        congregation.type = congregation.type;
        congregation.dayMeetingPublic = dayMeetingPublic !== null && dayMeetingPublic !== void 0 ? dayMeetingPublic : congregation.dayMeetingPublic;
        congregation.hourMeetingPublic = hourMeetingPublic !== null && hourMeetingPublic !== void 0 ? hourMeetingPublic : congregation.hourMeetingPublic;
        await congregationRepository_1.congregationRepository.save(congregation);
        res.status(201).send(congregation);
    }
    async deleteAuxiliaryCongregation(req, res) {
        const { congregation_id: id } = req.params;
        const requestByUserId = await (0, permissions_1.decoder)(req);
        const requestUser = await userRepository_1.userRepository.findOne({
            where: {
                id: requestByUserId.id
            }
        });
        if (requestUser) {
            const congregation = await congregationRepository_1.congregationRepository.findOne({
                where: {
                    id,
                    type: Congregation_1.CongregationType.AUXILIARY,
                    creatorCongregation: {
                        id: requestUser.congregation.id
                    }
                }
            });
            if (!congregation) {
                throw new api_errors_1.NotFoundError(messageErrors_1.messageErrors.notFound.congregation);
            }
            await congregationRepository_1.congregationRepository.remove(congregation);
        }
        return res.status(200).end();
    }
    async addAndUpdateSpeakerCoordinator(req, res) {
        const { congregation_id, publisher_id } = req.params;
        const congregation = await congregationRepository_1.congregationRepository.findOne({
            where: {
                id: congregation_id,
                type: Congregation_1.CongregationType.SYSTEM
            }
        });
        if (!congregation) {
            throw new api_errors_1.NotFoundError(messageErrors_1.messageErrors.notFound.congregation);
        }
        const publisher = await publisherRepository_1.publisherRepository.findOneBy({ id: publisher_id });
        if (!publisher) {
            throw new api_errors_1.NotFoundError(messageErrors_1.messageErrors.notFound.publisher);
        }
        congregation.speakerCoordinator = publisher;
        await congregationRepository_1.congregationRepository.save(congregation);
        return res.status(200).end();
    }
    async addAndUpdateWatchtowerConductor(req, res) {
        const { congregation_id, publisher_id } = req.params;
        const congregation = await congregationRepository_1.congregationRepository.findOne({
            where: {
                id: congregation_id,
                type: Congregation_1.CongregationType.SYSTEM
            }
        });
        if (!congregation) {
            throw new api_errors_1.NotFoundError(messageErrors_1.messageErrors.notFound.congregation);
        }
        const publisher = await publisherRepository_1.publisherRepository.findOneBy({ id: publisher_id });
        if (!publisher) {
            throw new api_errors_1.NotFoundError(messageErrors_1.messageErrors.notFound.publisher);
        }
        congregation.watchtowerConductor = publisher;
        await congregationRepository_1.congregationRepository.save(congregation);
        return res.status(200).end();
    }
    async listMeetingScheduleHistory(req, res) {
        const { congregation_id } = req.params;
        const history = await congregationMeetingScheduleHistoryRepository_1.congregationMeetingScheduleHistoryRepository.find({
            where: { congregation: { id: congregation_id } },
            order: { effectiveFrom: "ASC" }
        });
        return res.status(200).json(history);
    }
    async upsertMeetingScheduleHistory(req, res) {
        var _a, _b, _c, _d;
        const { congregation_id } = req.params;
        const { effectiveFrom, dayMeetingLifeAndMinistary, hourMeetingLifeAndMinistary, dayMeetingPublic, hourMeetingPublic } = req.body;
        if (!effectiveFrom || !/^\d{4}-\d{2}-\d{2}$/.test(String(effectiveFrom))) {
            throw new api_errors_1.BadRequestError("Valid effectiveFrom (YYYY-MM-DD) is required");
        }
        const congregation = await congregationRepository_1.congregationRepository.findOneBy({ id: congregation_id });
        if (!congregation) {
            throw new api_errors_1.NotFoundError(messageErrors_1.messageErrors.notFound.congregation);
        }
        let entry = await congregationMeetingScheduleHistoryRepository_1.congregationMeetingScheduleHistoryRepository.findOne({
            where: {
                congregation: { id: congregation_id },
                effectiveFrom: String(effectiveFrom)
            }
        });
        if (!entry) {
            entry = congregationMeetingScheduleHistoryRepository_1.congregationMeetingScheduleHistoryRepository.create({
                congregation,
                effectiveFrom: String(effectiveFrom),
                dayMeetingLifeAndMinistary: (_a = dayMeetingLifeAndMinistary !== null && dayMeetingLifeAndMinistary !== void 0 ? dayMeetingLifeAndMinistary : congregation.dayMeetingLifeAndMinistary) !== null && _a !== void 0 ? _a : null,
                hourMeetingLifeAndMinistary: (_b = hourMeetingLifeAndMinistary !== null && hourMeetingLifeAndMinistary !== void 0 ? hourMeetingLifeAndMinistary : congregation.hourMeetingLifeAndMinistary) !== null && _b !== void 0 ? _b : null,
                dayMeetingPublic: (_c = dayMeetingPublic !== null && dayMeetingPublic !== void 0 ? dayMeetingPublic : congregation.dayMeetingPublic) !== null && _c !== void 0 ? _c : null,
                hourMeetingPublic: (_d = hourMeetingPublic !== null && hourMeetingPublic !== void 0 ? hourMeetingPublic : congregation.hourMeetingPublic) !== null && _d !== void 0 ? _d : null,
            });
        }
        else {
            if (dayMeetingLifeAndMinistary !== undefined)
                entry.dayMeetingLifeAndMinistary = dayMeetingLifeAndMinistary;
            if (hourMeetingLifeAndMinistary !== undefined)
                entry.hourMeetingLifeAndMinistary = hourMeetingLifeAndMinistary;
            if (dayMeetingPublic !== undefined)
                entry.dayMeetingPublic = dayMeetingPublic;
            if (hourMeetingPublic !== undefined)
                entry.hourMeetingPublic = hourMeetingPublic;
        }
        const saved = await congregationMeetingScheduleHistoryRepository_1.congregationMeetingScheduleHistoryRepository.save(entry);
        return res.status(200).json(saved);
    }
    async deleteMeetingScheduleHistory(req, res) {
        const { congregation_id, history_id } = req.params;
        const entry = await congregationMeetingScheduleHistoryRepository_1.congregationMeetingScheduleHistoryRepository.findOne({
            where: {
                id: history_id,
                congregation: { id: congregation_id }
            }
        });
        if (!entry) {
            throw new api_errors_1.NotFoundError("Meeting schedule history entry not found");
        }
        await congregationMeetingScheduleHistoryRepository_1.congregationMeetingScheduleHistoryRepository.remove(entry);
        return res.status(200).end();
    }
}
exports.default = new CongregationController();
