"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.is = exports.requirePublisher = exports.verifyCronSecret = exports.decoder = void 0;
const jsonwebtoken_1 = __importDefault(require("jsonwebtoken"));
const process_1 = __importDefault(require("process"));
const config_1 = require("../config");
const api_errors_1 = require("../helpers/api-errors");
const userRepository_1 = require("../repositories/userRepository");
async function decoder(request) {
    var _a, _b, _c, _d, _e, _f;
    const authHeader = request.headers.authorization;
    if (!authHeader) {
        throw new api_errors_1.UnauthorizedError('No token provided');
    }
    const parts = authHeader.split(' ');
    if (parts.length !== 2) {
        throw new api_errors_1.UnauthorizedError('Token Error');
    }
    const [scheme, token] = parts;
    if (!/^Bearer$/i.test(scheme)) {
        throw new api_errors_1.UnauthorizedError('Token malformatted');
    }
    const jwtPass = (_a = process_1.default.env.JWT_PASS) !== null && _a !== void 0 ? _a : "";
    jsonwebtoken_1.default.verify(token, jwtPass, (err, decoded) => {
        if (err) {
            throw new api_errors_1.UnauthorizedError('Token invalid');
        }
    });
    const payload = jsonwebtoken_1.default.decode(token);
    const userId = (_b = payload === null || payload === void 0 ? void 0 : payload.sub) === null || _b === void 0 ? void 0 : _b.toString();
    if (!userId) {
        throw new api_errors_1.UnauthorizedError("User not found");
    }
    const user = await userRepository_1.userRepository
        .createQueryBuilder("user")
        .leftJoin("user.congregation", "congregation")
        .leftJoin("user.publisher", "publisher")
        .leftJoin("user.roles", "roles")
        .select([
        "user.id",
        "congregation.id",
        "publisher.id",
        "roles.id",
        "roles.name",
        "roles.description",
        "roles.created_at",
        "roles.updated_at",
    ])
        .where("user.id = :id", { id: userId })
        .getOne();
    if (!user) {
        throw new api_errors_1.UnauthorizedError("User not found");
    }
    return {
        id: user.id,
        roles: user.roles,
        publisher_id: (_d = (_c = user.publisher) === null || _c === void 0 ? void 0 : _c.id) !== null && _d !== void 0 ? _d : null,
        congregation_id: (_f = (_e = user.congregation) === null || _e === void 0 ? void 0 : _e.id) !== null && _f !== void 0 ? _f : null,
    };
}
exports.decoder = decoder;
function verifyCronSecret(req, res, next) {
    const authHeader = req.headers.authorization;
    if (authHeader !== `Bearer ${config_1.config.cron_secret}`) {
        throw new api_errors_1.UnauthorizedError('Cron secret invalid');
    }
    return next();
}
exports.verifyCronSecret = verifyCronSecret;
function requirePublisher() {
    return async (req, res, next) => {
        const user = await decoder(req);
        if (!user.publisher_id) {
            throw new api_errors_1.UnauthorizedError("User is not linked to a publisher");
        }
        return next();
    };
}
exports.requirePublisher = requirePublisher;
function is(role, options) {
    const roleAuthorized = async (req, res, next) => {
        var _a, _b, _c, _d, _e, _f, _g;
        const user = await decoder(req);
        // pega do body, dos params ou da query
        const congregation_id = ((_a = req.body) === null || _a === void 0 ? void 0 : _a.congregation_id) ||
            ((_b = req.body) === null || _b === void 0 ? void 0 : _b.congregationId) ||
            ((_c = req.params) === null || _c === void 0 ? void 0 : _c.congregation_id) ||
            ((_d = req.params) === null || _d === void 0 ? void 0 : _d.congregationId) ||
            ((_e = req.query) === null || _e === void 0 ? void 0 : _e.congregation_id) ||
            ((_f = req.query) === null || _f === void 0 ? void 0 : _f.congregationId);
        const userRoles = (_g = user === null || user === void 0 ? void 0 : user.roles) === null || _g === void 0 ? void 0 : _g.map(role => role.name);
        const rolesExists = userRoles === null || userRoles === void 0 ? void 0 : userRoles.some(r => role.includes(r));
        if (rolesExists) {
            if ((userRoles === null || userRoles === void 0 ? void 0 : userRoles.includes("ADMIN")) || (options === null || options === void 0 ? void 0 : options.skipCongregationCheck)) {
                return next();
            }
            else {
                // se for admin_congregation, precisa pertencer à congregação
                if (congregation_id && user.congregation_id !== congregation_id) {
                    throw new api_errors_1.UnauthorizedError('User is not admin in this congregation');
                }
                return next();
            }
        }
        throw new api_errors_1.UnauthorizedError('Unauthorized');
    };
    return roleAuthorized;
}
exports.is = is;
