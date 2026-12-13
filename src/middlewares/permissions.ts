import { NextFunction, Request, Response } from "express";
import jwt from "jsonwebtoken";
import process from "process";
import { config } from "../config";
import { UnauthorizedError } from "../helpers/api-errors";
import { userRepository } from "../repositories/userRepository";

export async function decoder(request: Request) {
    const authHeader = request.headers.authorization

    if (!authHeader) {
        throw new UnauthorizedError('No token provided')
    }

    const parts = authHeader.split(' ')

    if (parts.length !== 2) {
        throw new UnauthorizedError('Token Error')
    }

    const [scheme, token] = parts

    if (!/^Bearer$/i.test(scheme)) {
        throw new UnauthorizedError('Token malformatted')
    }

    const jwtPass = process.env.JWT_PASS ?? ""

    jwt.verify(token, jwtPass, (err, decoded) => {
        if (err) {
            throw new UnauthorizedError('Token invalid')
        }
    })

    const payload = jwt.decode(token) as { sub?: string } | null
    const userId = payload?.sub?.toString()

    if (!userId) {
        throw new UnauthorizedError("User not found")
    }

    const user = await userRepository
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
        .getOne()

    if (!user) {
        throw new UnauthorizedError("User not found")
    }

    return {
        id: user.id,
        roles: user.roles,
        publisher_id: user.publisher?.id ?? null,
        congregation_id: user.congregation?.id ?? null,
    }

}

export function verifyCronSecret(req: Request, res: Response, next: NextFunction) {
    const authHeader = req.headers.authorization

    if (authHeader !== `Bearer ${config.cron_secret}`) {
        throw new UnauthorizedError('Cron secret invalid')
    }
    return next()
}

export function requirePublisher() {
    return async (req: Request, res: Response, next: NextFunction) => {
        const user = await decoder(req)

        if (!user.publisher_id) {
            throw new UnauthorizedError(
                "User is not linked to a publisher"
            )
        }

        return next()
    }
}

export function is(role: string[], options?: { skipCongregationCheck?: boolean }) {
    const roleAuthorized = async (req: Request, res: Response, next: NextFunction) => {
        const user = await decoder(req)

        // pega do body, dos params ou da query
        const congregation_id =
            req.body?.congregation_id ||
            req.body?.congregationId ||
            req.params?.congregation_id ||
            req.params?.congregationId ||
            req.query?.congregation_id ||
            req.query?.congregationId;

        const userRoles = user?.roles?.map(role => role.name)
        const rolesExists = userRoles?.some(r => role.includes(r))

        if (rolesExists) {
            if (userRoles?.includes("ADMIN") || options?.skipCongregationCheck) {
                return next()
            } else {
                // se for admin_congregation, precisa pertencer à congregação
                if (congregation_id && user.congregation_id !== congregation_id) {
                    throw new UnauthorizedError('User is not admin in this congregation')
                }
                return next()
            }
        }
        throw new UnauthorizedError('Unauthorized')
    }
    return roleAuthorized
}