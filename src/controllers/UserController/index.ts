import bcrypt from 'bcryptjs'
import { Response } from "express"
import { Request } from "express-serve-static-core"
import jwt from 'jsonwebtoken'
import moment from 'moment-timezone'
import { In } from "typeorm"
import { v4 } from "uuid"
import { config } from "../../config"
import { BadRequestError, NotFoundError, UnauthorizedError } from "../../helpers/api-errors"
import { messageErrors } from "../../helpers/messageErrors"
import { decoder } from "../../middlewares/permissions"
import { congregationRepository } from "../../repositories/congregationRepository"
import { passkeyCredentialRepository } from "../../repositories/passkeyCredentialRepository"
import { publisherRepository } from "../../repositories/publisherRepository"
import { roleRepository } from "../../repositories/roleRepository"
import { userRepository } from "../../repositories/userRepository"
import { CustomRequest, ParamsCustomRequest } from "../../types/customRequest"
import { BodyAddDomainsTypes, BodyLinkPublisherToUserTypes, BodyResetPasswordTypes, BodyUserCreateTypes, BodyUserLoginTypes, BodyUserUpdateTypes, ParamsGetUsersByCongregationTypes, ParamsLinkPublisherToUserTypes } from "./types"
//@ts-expect-error
import mailer from '../../modules/mailer'

class UserController {
    async create(req: CustomRequest<BodyUserCreateTypes>, res: Response) {
        const { email, password, fullName } = req.body

        const userExists = await userRepository.findOneBy({ email })

        const role = await roleRepository.findBy({ name: "USER" })

        if (userExists) {
            throw new BadRequestError('E-mail already exists')
        }

        let generateUserCode = v4().substring(0, 8).toUpperCase()

        do {
            // generateUserCode
        } while (await userRepository.findOneBy({ code: generateUserCode }))

        const hashPassword = await bcrypt.hash(password, 10)

        const newUser = userRepository.create({
            email,
            password: hashPassword,
            fullName,
            code: generateUserCode,
            roles: role
        })

        await userRepository.save(newUser)

        const { password: _, ...user } = newUser

        const token = jwt.sign({ id: user.id }, process.env.JWT_PASS ?? '', {
            subject: user.id,
            expiresIn: '8h'
        })

        res.status(201).json({ user, token })

        try {
            await mailer.sendMail({
                to: email,
                from: process.env.NODEMAILER_USER,
                subject: 'Cadastro efetuado com sucesso!',
                template: 'register/register_success',
                context: { code: generateUserCode }
            })
        } catch (err) {
            console.error('Erro ao enviar email de cadastro:', err)
        }
    }

    async login(req: CustomRequest<BodyUserLoginTypes>, res: Response) {
        const { email, password } = req.body

        const user = await userRepository.find({
            where: { email },
            relations: ['congregation', 'congregation.speakerCoordinator', 'congregation.watchtowerConductor', 'profile']
        })

        if (!user || user.length === 0) {
            throw new BadRequestError('Credentials invalid!')
        }

        const foundUser = user[0]

        const verifyPass = await bcrypt.compare(password, foundUser.password)

        if (!verifyPass) {
            throw new BadRequestError('Credentials invalid!')
        }

        const token = jwt.sign({ id: foundUser.id }, process.env.JWT_PASS ?? '', {
            subject: foundUser.id,
            expiresIn: '30d'
        })

        const { password: _, ...userLogin } = foundUser

        const passkeyCount = await passkeyCredentialRepository.count({
            where: { userId: foundUser.id }
        })

        return res.json({
            ok: true,
            hasPasskey: passkeyCount > 0,
            user: userLogin,
            token
        })
    }

    async updateRoles(req: CustomRequest<BodyUserUpdateTypes>, res: Response) {
        const { user_id, roles } = req.body

        const authHeader = req.headers.authorization

        if (!authHeader) {
            throw new UnauthorizedError('No token provided')
        }

        const parts = authHeader.split(' ')


        const [scheme, token] = parts


        const jwtPass = process.env.JWT_PASS ?? ""

        let userId

        jwt.verify(token, jwtPass, (err, decoded) => {
            if (err) {
                throw new UnauthorizedError('Token invalid')
            }

            userId = decoded?.sub?.toString()
        })

        const userRequest = await userRepository.findOneBy({ id: userId })

        const isAdmin = userRequest?.roles.some(role => role.name === "ADMIN")

        const userToUpdate = await userRepository.findOneBy({ id: user_id })

        const rolesExists = await roleRepository.findBy({ id: In(roles) })

        const updateToAdmin = rolesExists.some(r => r.name === 'ADMIN') //apenas ADMIN pode promover a ADMIN

        if (!rolesExists) {
            throw new NotFoundError('Any role not found')
        }

        if (updateToAdmin && !isAdmin) {
            throw new UnauthorizedError('Unauthorized to promove user to ADMIN')
        }

        const userUpdate = {
            ...userToUpdate,
            roles: [...rolesExists]
        }

        const updated = await userRepository.save(userUpdate)

        return res.status(201).json({ updated })
    }

    async recoverUserInformation(req: Request, res: Response) {
        const authHeader = req.headers.authorization

        if (!authHeader) {
            throw new UnauthorizedError('No token provided')
        }

        const parts = authHeader.split(' ')

        const [scheme, token] = parts

        const jwtPass = process.env.JWT_PASS ?? ""

        let userId

        jwt.verify(token, jwtPass, (err, decoded) => {
            if (err) {
                throw new UnauthorizedError('Token invalid')
            }

            userId = decoded?.sub?.toString()
        })

        const user = await userRepository.findOne({
            where: { id: userId },
            relations: ['congregation', 'congregation.speakerCoordinator', 'congregation.watchtowerConductor', 'profile', 'publisher']
        })

        if (!user) {
            throw new BadRequestError('E-mail não cadastrado')
        }

        const { password: _, ...userLogin } = user

        return res.status(200).json(userLogin)
    }

    async forgot_password(req: CustomRequest<{ email: string }>, res: Response) {
        const { email } = req.body

        const user = await userRepository.findOneBy({ email })

        if (!user) {
            throw new BadRequestError(`User wasn't found`)
        }

        const token = v4()

        const now = moment.tz('America/Sao_Paulo')
        console.log(now)

        const expiredToken = now.add(1, 'hour')

        await userRepository.save({
            ...user,
            passwordResetToken: token,
            passwordResetExpires: expiredToken.toString()
        })

        const urlApi = config.app_url

        mailer.sendMail({
            to: email,
            from: process.env.NODEMAILER_USER,
            subject: 'Redefinição de Senha',
            template: 'auth/forgot-password',
            context: { token, email, urlApi }
        }, (err: any) => {
            if (err) {
                console.log(err)
                return res.status(400).send({ error: 'Cannot send forgot password email' })
            }

            return res.send()
        })
    }

    async reset_password(req: CustomRequest<BodyResetPasswordTypes>, res: Response) {
        const { email, newPassword, token } = req.body

        const user = await userRepository.findOneBy({
            email
        })

        if (!user) {
            throw new BadRequestError('User not found')
        }

        if (token !== user.passwordResetToken) {
            throw new BadRequestError('Token invalid')
        }

        const now = moment.tz('America/Sao_Paulo')

        const date = new Date(user.passwordResetExpires)

        const expiredToken = moment(date)

        if (now > expiredToken) {
            throw new BadRequestError('Token expired, generate a new one')
        }

        const hashPassword = await bcrypt.hash(newPassword, 10)

        const updateUser = userRepository.create({
            ...user,
            //@ts-expect-error
            password: hashPassword,
            passwordResetToken: null,
            passwordResetExpires: null
        })

        await userRepository.save(updateUser)

        const { password: _, ...userResponse } = updateUser

        return res.status(200).json(userResponse)
    }

    async generatedCodeAllUsers(req: Request, res: Response) {

        const users = await userRepository.find()


        for (const user of users) {
            let generateUserCode = v4().substring(0, 8)

            do {
                // generateUserCode
            } while (await userRepository.findOneBy({ code: generateUserCode }))

            user.code = generateUserCode

            await userRepository.save(user)
        }

        res.send().end()
    }

    async addUserDomain(req: CustomRequest<BodyAddDomainsTypes>, res: Response) {
        const { congregation_number, user_code: code } = req.body

        const requestByUserId = await decoder(req)

        const user = await userRepository.findOneBy({ code })

        const congregation = await congregationRepository.findOneBy({ number: congregation_number })

        if (!user) {
            throw new BadRequestError('User code not exists')
        }

        if (!congregation) {
            throw new BadRequestError('Congregation not exists')
        }

        if (requestByUserId && requestByUserId.roles && requestByUserId.roles[0] && requestByUserId.roles[0].name === 'ADMIN_CONGREGATION') {
            const requestUserIsCongregation = await userRepository.findOne({
                where: {
                    congregation: {
                        number: congregation_number
                    },
                    id: requestByUserId.id
                }
            })

            if (!requestUserIsCongregation) {
                throw new UnauthorizedError('The user making the request is attempting to add a user to a domain that does not belong to their congregation.')
            }
        }

        user.congregation = congregation

        await userRepository.save(user).then(() => {
            return res.send({ message: `User add congregation ${congregation.name} de ${congregation.city}` })
        }).catch(err => {
            console.log(err)
            res.status(500).send({ message: 'Internal server error, check the logs' }).end()
        })
    }

    async linkPublisherToUser(req: Request<ParamsLinkPublisherToUserTypes, any, BodyLinkPublisherToUserTypes>, res: Response) {
        const { user_id } = req.params;
        const { publisher_id, force } = req.body;

        const user = await userRepository.findOne({
            where: { id: user_id },
            relations: ["publisher"]
        });
        const publisher = await publisherRepository.findOne({
            where: { id: publisher_id },
            relations: ["user"]
        });

        if (!user) {
            throw new NotFoundError(messageErrors.notFound.user);
        }
        if (!publisher) {
            throw new NotFoundError(messageErrors.notFound.publisher);
        }

        // Cenário: Publisher já está vinculado a outro User
        // Verifica se o publisher já tem um user E se esse user não é o que estamos tentando vincular
        if (publisher.user && publisher.user.id !== user.id) {
            if (!force) {
                return res.status(409).json({
                    message: `Publisher ${publisher.id} is already linked to another user (${publisher.user.id}). Use 'force: true' to override.`
                });
            } else {
                // Se houver force, desvincula o publisher do usuário anterior
                const previousUserLinkedToPublisher = await userRepository.findOne({ where: { id: publisher.user.id } });
                if (previousUserLinkedToPublisher) {
                    previousUserLinkedToPublisher.publisher = null; // Desvincula o publisher do usuário anterior
                    await userRepository.save(previousUserLinkedToPublisher);
                }
                publisher.user = null; // Garante que a relação no objeto publisher seja nula antes de reatribuir
            }
        }

        // Cenário: User já está vinculado a outro Publisher
        // Verifica se o user já tem um publisher E se esse publisher não é o que estamos tentando vincular
        if (user.publisher && user.publisher.id !== publisher.id) {
            if (!force) {
                // Se não houver force, impede a operação
                return res.status(409).json({
                    message: `User (${user.id}) is already linked to another publisher (${user.publisher.id}). Use 'force: true' to override.`
                });
            } else {
                // Se houver force, desvincula o user do publisher anterior
                user.publisher = null; // Desvincula o publisher do usuário atual
                await userRepository.save(user); // Salva para efetivar a desvinculação
            }
        }

        // Cenário: Já estão vinculados (ou tentando vincular ao mesmo)
        // Se ambos já estão vinculados um ao outro, não há necessidade de fazer nada.
        if (user.publisher?.id === publisher.id && publisher.user?.id === user.id) {
            return res.status(409).json({ message: "User and Publisher are already linked." });
        }


        // 6. Realizar a vinculação (ou atualização)
        // Atribui o publisher ao user
        user.publisher = publisher;
        await userRepository.save(user);

        return res.status(200).json({ message: "Publisher linked successfully" });
    }

    async getUsers(req: Request, res: Response) {
        const users = await userRepository.find({
            relations: ["roles", "publisher", "congregation"]
        })

        if (!users || users.length === 0) {
            throw new NotFoundError("No users found")
        }

        const safeUsers = users.map(user => ({
            id: user.id,
            email: user.email,
            fullName: user.fullName,
            code: user.code,
            publisher: user.publisher ? { id: user.publisher.id, fullName: user.publisher.fullName } : null,
            roles: user.roles ? user.roles.map(r => ({ id: r.id, name: r.name, description: r.description })) : []
        }))

        return res.status(200).json(safeUsers)
    }


    async getUsersByCongregation(req: ParamsCustomRequest<ParamsGetUsersByCongregationTypes>, res: Response) {
        const { congregation_id } = req.params

        const users = await userRepository.find({
            where: { congregation: { id: congregation_id } },
            relations: ["publisher", "roles"]
        })

        if (!users || users.length === 0) {
            return res.status(200).json([])
        }

        const safeUsers = users.map(user => ({
            id: user.id,
            email: user.email,
            fullName: user.fullName,
            code: user.code,
            publisher: user.publisher ? { id: user.publisher.id, fullName: user.publisher.fullName, situation: user.publisher.situation } : null,
            roles: user.roles ? user.roles.map(r => ({ id: r.id, name: r.name, description: r.description })) : []
        }))

        return res.status(200).json(safeUsers)
    }

    async revokeCongregationAccess(req: Request, res: Response) {
        const { user_id, congregation_id } = req.params;

        if (!user_id || !congregation_id) {
            throw new BadRequestError("user_id and congregation_id are required");
        }

        const requestingUser = await decoder(req);
        if (requestingUser.id === user_id) {
            throw new BadRequestError("Você não pode revogar seu próprio acesso à congregação.");
        }

        const targetUser = await userRepository.findOne({
            where: { id: user_id },
            relations: ["congregation", "roles", "publisher"]
        });

        if (!targetUser) {
            throw new NotFoundError("Usuário não encontrado.");
        }

        if (targetUser.congregation?.id !== congregation_id) {
            throw new BadRequestError("Este usuário não pertence a esta congregação.");
        }

        // Desvincula congregação e publicador
        targetUser.congregation = null as any;
        targetUser.publisher = null;

        // Revoga roles locais da congregação (preservando apenas ADMIN global caso possua)
        targetUser.roles = targetUser.roles ? targetUser.roles.filter(r => r.name === "ADMIN") : [];

        await userRepository.save(targetUser);

        return res.status(200).json({ message: "Acesso à congregação revogado com sucesso!" });
    }
}

export default new UserController()