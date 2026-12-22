import dayjs from "dayjs"
import { Request } from "express"
import { Response } from "express-serve-static-core"
import { In, MoreThanOrEqual, Not } from "typeorm"
import { Congregation, CongregationType } from "../../entities/Congregation"
import { EmergencyContact } from "../../entities/EmergencyContact"
import { Family } from "../../entities/Family"
import { FieldServiceRotationMember } from "../../entities/FieldServiceRotationMember"
import { FieldServiceSchedule } from "../../entities/FieldServiceSchedule"
import { FieldServiceTemplate } from "../../entities/FieldServiceTemplate"
import { Group } from "../../entities/Group"
import { GroupOverseers } from "../../entities/GroupOverseers"
import { HospitalityGroup } from "../../entities/HospitalityGroup."
import { MechanicalAssignment } from "../../entities/MechanicalAssignment"
import { MidweekMeetingPart } from "../../entities/MidweekMeetingPart"
import { MidweekSchedule } from "../../entities/MidweekSchedule"
import { PublicWitnessArrangementPublisher } from "../../entities/PublicWitnessArrangementPublisher"
import { PublicWitnessAssignmentPublisher } from "../../entities/PublicWitnessAssignmentPublisher"
import { PublicWitnessTimeSlotDefaultPublisher } from "../../entities/PublicWitnessTimeSlotDefaultPublisher"
import { PublicWitnessTimeSlotPreference } from "../../entities/PublicWitnessTimeSlotPreference"
import { Publisher, Situation } from "../../entities/Publisher"
import { Speaker } from "../../entities/Speaker"
import { User } from "../../entities/User"
import { WeekendSchedule } from "../../entities/WeekendSchedule"
import { convertMeetingDayPortugueseToIso } from "../../functions/cleaningFunctions"
import { BadRequestError, NotFoundError } from "../../helpers/api-errors"
import { messageErrors } from "../../helpers/messageErrors"
import {
  PT_MONTH_NAMES,
  getMonthDateRange,
  parsePioneerMonthString,
  privilegePTtoEN,
  translatePrivilegesPTToEN
} from "../../helpers/privilegesTranslations"
import { hasPrivilege } from "../../helpers/publisherPrivilegeHelper"
import { cleaningScheduleRepository } from "../../repositories/cleaningScheduleRepository"
import { congregationRepository } from "../../repositories/congregationRepository"
import { emergencyContactRepository } from "../../repositories/emergencyContact"
import { externalTalkRepository } from "../../repositories/externalTalkRepository"
import { fieldServiceScheduleRepository } from "../../repositories/fieldServiceScheduleRepository"
import { hospitalityAssignmentRepository } from "../../repositories/hospitalityAssignmentRepository"
import { mechanicalAssignmentRepository } from "../../repositories/mechanicalAssignmentRepository"
import { midweekMeetingPartRepository } from "../../repositories/midweekMeetingPartRepository"
import { midweekScheduleRepository } from "../../repositories/midweekScheduleRepository"
import { privilegeRepository } from "../../repositories/privilegeRepository"
import { publicWitnessAssignmentRepository } from "../../repositories/publicWitnessAssignmentRepository"
import { publisherPrivilegeRepository } from "../../repositories/publisherPrivilegeRepository"
import { publisherRepository } from "../../repositories/publisherRepository"
import { userRepository } from "../../repositories/userRepository"
import { weekendScheduleRepository } from "../../repositories/weekendScheduleRepository"
import { CustomRequest, CustomRequestPT, ParamsCustomRequest } from "../../types/customRequest"
import { MechanicalRole, MechanicalRoleLabels } from "../../types/mechanical"
import { PrivilegeCode, Privileges } from "../../types/privileges"
import {
  BodyPublisherCreateTypes,
  BodyPublisherUpdateTypes,
  BodySetAuxiliaryPioneersTypes,
  ParamsGetPublisherTypes,
  ParamsGetPublishersTypes,
  ParamsGetPublishersWithCongregationNumberTypes,
  ParamsPublisherDeleteAndUpdateTypes,
  ParamsUnLinkPublisherToUserTypes
} from "./types"

interface UnifiedAssignment {
  id?: string
  role: string
  date: string
  title?: string | null
  room?: string
  partner?: string
  status?: string
  eventType?: string
  fieldServiceLocation?: string
  fieldServiceHour?: string
  talk?: any
  group?: {
    id?: string
    name?: string
  },
  destinationCongregation?: {
    name?: string
    city?: string
    address?: string
    latitude?: number | string
    longitude?: number | string
    dayMeetingPublic?: any
    hourMeetingPublic?: string
  }
  publishers?: {
    id: string
    name: string
  }[]
  start_time?: string
  end_time?: string
  section?: string
  timeMinutes?: number
  partType?: string
  mechanicalRole?: string
  mechanicalRoleLabel?: string
  meetingType?: string
  order?: number
}

class PublisherControler {
  async create(req: CustomRequest<BodyPublisherCreateTypes>, res: Response) {
    const { fullName, nickname, privileges, congregation_id, gender, hope, dateImmersed, birthDate, pioneerMonths, startPioneer, startDatePublisher, situation, phone, address, emergencyContact_id, user_id } = req.body

    if (privileges) {
      if (privileges.includes(Privileges.PIONEIROREGULAR) && !startPioneer) {
        throw new BadRequestError('You must provide the "startPioneer" field when assigning the "Pioneiro Regular" privilege')
      }
    }

    const privilegesExists = privileges?.every(privilege => Object.values(Privileges).includes(privilege as Privileges))

    const congregation = await congregationRepository.findOneBy({ id: congregation_id })

    if (!congregation) throw new BadRequestError('Congregation not exists')

    // Verificar se o fullName já existe na congregação
    const existingPublisherSomeFullName = await publisherRepository.find({
      where: {
        fullName,
        congregation: {
          id: congregation.id
        }
      }
    })

    if (existingPublisherSomeFullName.length > 0) {
      if (!nickname) {
        throw new BadRequestError('A nickname is required to differentiate the publisher')
      }
      const nicknameAlreadyExists = existingPublisherSomeFullName.some(publisher => publisher.nickname === nickname)

      if (nicknameAlreadyExists) throw new BadRequestError('Nickname already exists too')
    }

    if (!privilegesExists) throw new BadRequestError('Some privilege not exists')

    const finalPrivileges = privileges ? [...privileges] : []
    const hasAnyEcclesiasticalPrivilege = finalPrivileges.some(p =>
      p === Privileges.PIONEIROREGULAR ||
      p === Privileges.PIONEIROAUXILIAR ||
      p === Privileges.AUXILIARINDETERMINADO ||
      p === Privileges.AUXILIARTEMPOINDETERMINADO ||
      p === Privileges.PIONEIROESPECIAL ||
      p === Privileges.MISSIONARIOEMCAMPO ||
      p === Privileges.ANCIAO ||
      p === Privileges.SM
    )
    if ((hasAnyEcclesiasticalPrivilege || startDatePublisher) && !finalPrivileges.includes(Privileges.PUBLICADOR)) {
      finalPrivileges.push(Privileges.PUBLICADOR)
    }

    const newPublisher = publisherRepository.create({
      fullName,
      nickname,
      gender,
      hope,
      dateImmersed,
      birthDate,
      privileges: finalPrivileges,
      pioneerMonths: pioneerMonths || [],
      congregation,
      startPioneer,
      situation,
      phone,
      address
    })

    if (emergencyContact_id) {
      const contact = await emergencyContactRepository.findOneBy({ id: emergencyContact_id })
      newPublisher.emergencyContact = contact ?? null
    }
    await publisherRepository.save(newPublisher).catch(err => {
      throw new BadRequestError(err)
    })

    if (finalPrivileges?.length) {
      for (const privilegePT of finalPrivileges) {
        const privilegeEN = privilegePTtoEN[privilegePT];
        if (!privilegeEN || privilegeEN === "Auxiliary Pioneer") continue;

        const codeGuess = privilegeEN.toUpperCase().replace(/\s+/g, '_');
        const privilegeEntity = await privilegeRepository.findOne({
          where: [{ code: codeGuess }, { name: privilegeEN }]
        });
        if (privilegeEntity) {
          const isPioneerRole = ["Regular Pioneer", "Continuous Auxiliary Pioneer", "Special Pioneer"].includes(privilegeEN);
          const isPublisherRole = privilegeEN === "Publisher" || privilegeEntity.code === PrivilegeCode.PUBLISHER;
          let sDate: Date | null = null;
          if (isPioneerRole && startPioneer) sDate = new Date(startPioneer);
          if (isPublisherRole && startDatePublisher) sDate = new Date(startDatePublisher);

          await publisherPrivilegeRepository.save({
            publisher: newPublisher,
            privilege: privilegeEntity,
            startDate: sDate,
            endDate: null
          });
        }
      }
    }

    if (pioneerMonths?.length) {
      let auxPrivilege = await privilegeRepository.findOne({
        where: [{ code: PrivilegeCode.AUXILIARY_PIONEER }, { name: "Auxiliary Pioneer" }]
      });
      if (!auxPrivilege) {
        auxPrivilege = await privilegeRepository.save({
          code: PrivilegeCode.AUXILIARY_PIONEER,
          name: "Auxiliary Pioneer"
        });
      }

      for (const pm of pioneerMonths) {
        const range = parsePioneerMonthString(pm);
        if (range) {
          await publisherPrivilegeRepository.save({
            publisher: newPublisher,
            privilege: auxPrivilege,
            startDate: new Date(range.startDate + "T00:00:00Z"),
            endDate: new Date(range.endDate + "T23:59:59Z")
          });
        }
      }
    }

    if (user_id) {
      const userToLink = await userRepository.findOne({ where: { id: user_id } });
      if (userToLink) {
        userToLink.publisher = newPublisher;
        await userRepository.save(userToLink);
      }
    }

    return res.status(201).json(newPublisher)
  }

  async update(req: CustomRequest<BodyPublisherUpdateTypes>, res: Response) {
    const { publisher_id: id } = req.params
    const { fullName, nickname, privileges, gender, hope, dateImmersed, birthDate, pioneerMonths, situation, phone, address, startPioneer, startDatePublisher, emergencyContact_id, user_id } = req.body
    const publisher = await publisherRepository.findOne({
      where: { id },
      relations: ["congregation", "privilegesRelation", "privilegesRelation.privilege"]
    })

    if (!publisher) {
      throw new NotFoundError(messageErrors.notFound.publisher)
    }

    if (privileges) {
      if (privileges.includes(Privileges.PIONEIROREGULAR) && !startPioneer && !publisher.startPioneer) {
        throw new BadRequestError('You must provide the "startPioneer" field when assigning the "Pioneiro Regular" privilege')
      }

      const privilegesExists = privileges?.every(privilege => Object.values(Privileges).includes(privilege as Privileges))
      if (!privilegesExists) {
        throw new BadRequestError('Some privilege not exists')
      }
    }

    if (emergencyContact_id !== undefined) {
      if (!emergencyContact_id) {
        publisher.emergencyContact = null
      } else {
        const contact = await emergencyContactRepository.findOneBy({ id: emergencyContact_id })
        publisher.emergencyContact = contact ?? null
      }
    }

    if (fullName && fullName !== publisher.fullName) {
      const existingPublisherSomeFullName = await publisherRepository.find({
        where: {
          fullName,
          congregation: {
            id: publisher.congregation.id
          }
        }
      })

      if (existingPublisherSomeFullName.length > 0 && !nickname) {
        throw new BadRequestError('This fullname already exists in the congregation, a nickname is required to differentiate the publisher')
      }

      const nicknameAlreadyExists = existingPublisherSomeFullName.some(publisher => publisher.nickname === nickname)

      if (nicknameAlreadyExists) throw new BadRequestError('Nickname already exists too')
    }

    let finalPrivileges = privileges !== undefined ? [...privileges] : undefined
    if (finalPrivileges) {
      const hasAnyEcclesiasticalPrivilege = finalPrivileges.some(p =>
        p === Privileges.PIONEIROREGULAR ||
        p === Privileges.PIONEIROAUXILIAR ||
        p === Privileges.AUXILIARINDETERMINADO ||
        p === Privileges.AUXILIARTEMPOINDETERMINADO ||
        p === Privileges.PIONEIROESPECIAL ||
        p === Privileges.MISSIONARIOEMCAMPO ||
        p === Privileges.ANCIAO ||
        p === Privileges.SM
      )
      if ((hasAnyEcclesiasticalPrivilege || startDatePublisher) && !finalPrivileges.includes(Privileges.PUBLICADOR)) {
        finalPrivileges.push(Privileges.PUBLICADOR)
      }
    }

    const hasPioneerPrivilege =
      finalPrivileges?.includes(Privileges.PIONEIROREGULAR) ||
      finalPrivileges?.includes(Privileges.PIONEIROAUXILIAR) ||
      finalPrivileges?.includes(Privileges.AUXILIARINDETERMINADO) ||
      finalPrivileges?.includes(Privileges.AUXILIARTEMPOINDETERMINADO)

    // Atualizar as propriedades do publisher
    publisher.fullName = fullName !== undefined ? fullName : publisher.fullName
    publisher.nickname = nickname !== undefined ? nickname : publisher.nickname
    publisher.gender = gender !== undefined ? gender : publisher.gender
    publisher.hope = hope !== undefined ? hope : publisher.hope
    publisher.privileges = finalPrivileges !== undefined ? finalPrivileges : publisher.privileges
    publisher.pioneerMonths = pioneerMonths !== undefined ? pioneerMonths : publisher.pioneerMonths
    publisher.birthDate = birthDate !== undefined ? (birthDate ? birthDate : null) as any : publisher.birthDate
    publisher.dateImmersed = dateImmersed !== undefined ? (dateImmersed ? dateImmersed : null) as any : publisher.dateImmersed
    publisher.situation = situation !== undefined ? situation : publisher.situation
    if (finalPrivileges && !hasPioneerPrivilege) {
      publisher.startPioneer = null
    } else {
      publisher.startPioneer =
        startPioneer !== undefined
          ? (startPioneer ? startPioneer : null)
          : publisher.startPioneer
    }
    publisher.phone = phone !== undefined ? phone : publisher.phone
    publisher.address = address !== undefined ? address : publisher.address

    await publisherRepository.save(publisher)

    // Sincroniza privilégios contínuos / eclesiásticos
    if (finalPrivileges !== undefined) {
      const continuousPrivilegesPT = finalPrivileges.filter(p => p !== Privileges.PIONEIROAUXILIAR)
      const continuousPrivilegesEN = translatePrivilegesPTToEN(continuousPrivilegesPT)
      const codesGuess = continuousPrivilegesEN.map(n => n.toUpperCase().replace(/\s+/g, '_'))

      const privilegeEntities = continuousPrivilegesEN.length > 0
        ? await privilegeRepository.find({
            where: [
              { name: In(continuousPrivilegesEN) },
              { code: In(codesGuess) }
            ]
          })
        : []
      const continuousIds = privilegeEntities.map(p => p.id)

      const currentPrivileges = await publisherPrivilegeRepository.find({
        where: { publisher: { id: publisher.id } },
        relations: ["privilege"]
      })

      // Encerra privilégios que deixaram de existir com endDate para preservar histórico
      for (const cp of currentPrivileges) {
        if (cp.privilege?.code === PrivilegeCode.AUXILIARY_PIONEER || cp.privilege?.name === "Auxiliary Pioneer") continue
        // Nunca encerra Publisher se a pessoa ainda possui algum privilégio contínuo ativo
        if ((cp.privilege?.code === PrivilegeCode.PUBLISHER || cp.privilege?.name === "Publisher") && continuousIds.length > 0) continue
        if (!continuousIds.includes(cp.privilege?.id)) {
          if (!cp.endDate) {
            cp.endDate = new Date()
            await publisherPrivilegeRepository.save(cp)
          }
        }
      }

      for (const privEntity of privilegeEntities) {
        let activeInstance = currentPrivileges.find(cp => cp.privilege?.id === privEntity.id && !cp.endDate)
        const isPioneerRole = ["Regular Pioneer", "Continuous Auxiliary Pioneer", "Special Pioneer"].includes(privEntity.name) ||
          ["REGULAR_PIONEER", "CONTINUOUS_AUXILIARY_PIONEER", "SPECIAL_PIONEER"].includes(privEntity.code)
        const isPublisherRole = ["Publisher"].includes(privEntity.name) || privEntity.code === PrivilegeCode.PUBLISHER

        // Se o privilégio foi encerrado previamente (por exemplo, por este bug), reabre-o limpando endDate
        if (!activeInstance) {
          const previouslyClosedInstance = currentPrivileges.find(cp => cp.privilege?.id === privEntity.id && cp.endDate)
          if (previouslyClosedInstance) {
            previouslyClosedInstance.endDate = null
            if (isPioneerRole && startPioneer !== undefined) {
              previouslyClosedInstance.startDate = startPioneer ? new Date(startPioneer) : previouslyClosedInstance.startDate
            } else if (isPublisherRole && startDatePublisher !== undefined) {
              previouslyClosedInstance.startDate = startDatePublisher ? new Date(startDatePublisher) : previouslyClosedInstance.startDate
            }
            await publisherPrivilegeRepository.save(previouslyClosedInstance)
            activeInstance = previouslyClosedInstance
          }
        }

        if (!activeInstance) {
          let sDate: Date | null = null
          if (isPioneerRole) {
            sDate = publisher.startPioneer ? new Date(publisher.startPioneer) : new Date()
          } else if (isPublisherRole) {
            sDate = startDatePublisher ? new Date(startDatePublisher) : null
          } else {
            sDate = new Date()
          }
          await publisherPrivilegeRepository.save({
            publisher,
            privilege: privEntity,
            startDate: sDate,
            endDate: null
          })
        } else {
          if (isPioneerRole && startPioneer !== undefined) {
            activeInstance.startDate = startPioneer ? new Date(startPioneer) : null
            await publisherPrivilegeRepository.save(activeInstance)
          } else if (isPublisherRole && startDatePublisher !== undefined) {
            activeInstance.startDate = startDatePublisher ? new Date(startDatePublisher) : null
            await publisherPrivilegeRepository.save(activeInstance)
          }
        }
      }
    }

    // Sincroniza meses discretos de Pioneiro Auxiliar se pioneerMonths foi enviado
    if (pioneerMonths !== undefined) {
      let auxPrivilege = await privilegeRepository.findOne({
        where: [{ code: PrivilegeCode.AUXILIARY_PIONEER }, { name: "Auxiliary Pioneer" }]
      })
      if (!auxPrivilege) {
        auxPrivilege = await privilegeRepository.save({
          code: PrivilegeCode.AUXILIARY_PIONEER,
          name: "Auxiliary Pioneer"
        })
      }

      const existingAuxPrivs = await publisherPrivilegeRepository.find({
        where: { publisher: { id: publisher.id }, privilege: { id: auxPrivilege.id } }
      })

      const targetRanges = pioneerMonths
        .map(pm => parsePioneerMonthString(pm))
        .filter((r): r is NonNullable<typeof r> => r !== null)

      for (const ep of existingAuxPrivs) {
        const epStartStr = dayjs(ep.startDate).format("YYYY-MM-DD")
        const epEndStr = dayjs(ep.endDate).format("YYYY-MM-DD")
        const match = targetRanges.find(tr => tr.startDate === epStartStr && tr.endDate === epEndStr)
        if (!match) {
          await publisherPrivilegeRepository.remove(ep)
        }
      }

      for (const tr of targetRanges) {
        const alreadyExists = existingAuxPrivs.some(ep => {
          const epStartStr = dayjs(ep.startDate).format("YYYY-MM-DD")
          const epEndStr = dayjs(ep.endDate).format("YYYY-MM-DD")
          return epStartStr === tr.startDate && epEndStr === tr.endDate
        })

        if (!alreadyExists) {
          await publisherPrivilegeRepository.save({
            publisher,
            privilege: auxPrivilege,
            startDate: new Date(tr.startDate + "T00:00:00Z"),
            endDate: new Date(tr.endDate + "T23:59:59Z")
          })
        }
      }
    }

    if (user_id !== undefined) {
      if (user_id === null) {
        const currentUser = await userRepository.findOne({ where: { publisher: { id: publisher.id } } });
        if (currentUser) {
          currentUser.publisher = null;
          await userRepository.save(currentUser);
        }
      } else {
        const userToLink = await userRepository.findOne({ where: { id: user_id } });
        if (userToLink) {
          const currentUser = await userRepository.findOne({ where: { publisher: { id: publisher.id } } });
          if (currentUser && currentUser.id !== userToLink.id) {
            currentUser.publisher = null;
            await userRepository.save(currentUser);
          }
          userToLink.publisher = publisher;
          await userRepository.save(userToLink);
        }
      }
    }

    // Se a situação foi alterada para Removido ou Desassociado, desvincula o usuário da congregação e revoga permissões locais
    if (situation === Situation.Removido || situation === Situation.Desassociado) {
      const linkedUser = await userRepository.findOne({
        where: { publisher: { id: publisher.id } },
        relations: ["roles", "congregation"]
      })

      if (linkedUser) {
        linkedUser.publisher = null
        if (linkedUser.congregation?.id === publisher.congregation?.id || !linkedUser.congregation) {
          linkedUser.congregation = null as any
          linkedUser.roles = linkedUser.roles ? linkedUser.roles.filter(r => r.name === "ADMIN") : []
        }
        await userRepository.save(linkedUser)
      }
    }

    return res.status(200).json(publisher)
  }

  async delete(req: ParamsCustomRequest<ParamsPublisherDeleteAndUpdateTypes>, res: Response) {
    const { publisher_id: id } = req.params

    const publisher = await publisherRepository.findOne({
      where: {
        id
      },
      relations: ["congregation"]
    })

    if (!publisher) throw new BadRequestError('Publisher not exists')

    // Se o publicador possuía uma conta de usuário vinculada, desvincula da congregação e revoga roles locais
    const linkedUser = await userRepository.findOne({
      where: { publisher: { id } },
      relations: ["roles", "congregation"]
    })

    if (linkedUser) {
      linkedUser.publisher = null
      if (linkedUser.congregation?.id === publisher.congregation?.id || !linkedUser.congregation) {
        linkedUser.congregation = null as any
        // Preserva apenas roles globais de sistema (ex: ADMIN), revogando todas as roles de congregação
        linkedUser.roles = linkedUser.roles ? linkedUser.roles.filter(r => r.name === "ADMIN") : []
      }
      await userRepository.save(linkedUser)
    }

    await publisherRepository.remove(publisher)

    return res.status(200).end()
  }

  async getPublishers(req: ParamsCustomRequest<ParamsGetPublishersTypes>, res: Response) {
    const { congregation_id } = req.params

    const congregation = await congregationRepository.findOneBy({ id: congregation_id })

    if (!congregation) throw new NotFoundError(messageErrors.notFound.congregation)

    const publishers = await publisherRepository.find({
      where: {
        congregation: {
          id: congregation_id
        }
      }, relations: ['group', 'congregation', "emergencyContact", "hospitalityGroup", "privilegesRelation", "privilegesRelation.privilege"]
    }).catch(err => console.log(err))

    return res.status(200).json(publishers)
  }

  async getPublishersWithCongregatioNumber(req: ParamsCustomRequest<ParamsGetPublishersWithCongregationNumberTypes>, res: Response) {
    const { congregationNumber } = req.params

    const congregation = await congregationRepository.findOneBy({ number: congregationNumber })

    if (!congregation) throw new NotFoundError(messageErrors.notFound.congregation)

    const publishers = await publisherRepository.find({
      where: {
        congregation: {
          id: congregation.id
        }
      },
      relations: ["congregation", "privilegesRelation", "privilegesRelation.privilege"],
    })

    const validPublishers = publishers.filter(p =>
      hasPrivilege(p, PrivilegeCode.PUBLISHER) &&
      p.situation !== Situation.Removido &&
      p.situation !== Situation.Desassociado
    )

    const publishersNames = validPublishers.map(publisher => ({
      id: publisher.id,
      fullName: publisher.fullName,
      nickname: publisher.nickname,
      congregation_id: congregation.id,
      congregation_number: congregation.number
    }))

    return res.status(200).json(publishersNames)
  }

  async getPublisher(req: ParamsCustomRequest<ParamsGetPublisherTypes>, res: Response) {
    const { publisher_id } = req.params

    const publisher = await publisherRepository.findOne({
      where: {
        id: publisher_id
      },
      relations: ["user", "emergencyContact", "congregation", "group", "privilegesRelation", "privilegesRelation.privilege"],
    })

    if (!publisher) throw new NotFoundError(messageErrors.notFound.publisher)

    return res.status(200).json(publisher)
  }

  async getAuxiliaryPioneersByMonth(req: Request, res: Response) {
    const { congregation_id } = req.params
    const { month, year } = req.query as { month?: string; year?: string }

    if (!month || !year) {
      throw new BadRequestError("Parâmetros 'month' e 'year' são obrigatórios")
    }

    const range = getMonthDateRange(month, year)
    if (!range) {
      throw new BadRequestError("Mês ou ano inválido")
    }

    const congregation = await congregationRepository.findOneBy({ id: congregation_id })
    if (!congregation) {
      throw new NotFoundError(messageErrors.notFound.congregation)
    }

    const formattedLegacyMonth = `${PT_MONTH_NAMES[range.monthIndex]}-${year}`

    const allPublishers = await publisherRepository.find({
      where: { congregation: { id: congregation_id } },
      relations: ["privilegesRelation", "privilegesRelation.privilege"]
    })

    const result = allPublishers
      .map(pub => {
        const isContinuous =
          pub.privilegesRelation?.some(pp => {
            const isCont =
              pp.privilege?.name === "Continuous Auxiliary Pioneer" ||
              pp.privilege?.code === PrivilegeCode.CONTINUOUS_AUXILIARY_PIONEER
            if (!isCont) return false
            const endValid = pp.endDate && dayjs(pp.endDate).isValid()
            const startValid = pp.startDate && dayjs(pp.startDate).isValid()
            if (endValid && dayjs(pp.endDate).format("YYYY-MM-DD") < range.startDate) return false
            if (startValid && dayjs(pp.startDate).format("YYYY-MM-DD") > range.endDate) return false
            return true
          })

        const isMonthAux =
          pub.privilegesRelation?.some(pp => {
            const isAux =
              pp.privilege?.name === "Auxiliary Pioneer" ||
              pp.privilege?.code === PrivilegeCode.AUXILIARY_PIONEER
            if (!isAux || !pp.startDate || !dayjs(pp.startDate).isValid()) return false

            const startStr = dayjs(pp.startDate).format("YYYY-MM-DD")

            if (!pp.endDate || !dayjs(pp.endDate).isValid()) {
              // Se não possui data de término válida, restringe unicamente ao mês de início
              return startStr.substring(0, 7) === range.startDate.substring(0, 7)
            }

            const endStr = dayjs(pp.endDate).format("YYYY-MM-DD")
            return startStr <= range.endDate && endStr >= range.startDate
          })

        const isActive = Boolean(isContinuous || isMonthAux)

        return {
          publisherId: pub.id,
          fullName: pub.fullName,
          nickname: pub.nickname,
          privilegeName: isContinuous ? "Continuous Auxiliary Pioneer" : "Auxiliary Pioneer",
          isContinuous: Boolean(isContinuous),
          isActive
        }
      })
      .filter(item => item.isActive)
      .map(({ isActive, ...rest }) => rest)

    return res.status(200).json(result)
  }

  async setAuxiliaryPioneersByMonth(req: Request, res: Response) {
    const { congregation_id } = req.params
    const { month, year, publisherIds } = req.body as BodySetAuxiliaryPioneersTypes


    const range = getMonthDateRange(month, year)
    if (!range) {
      throw new BadRequestError("Mês ou ano inválido")
    }

    const congregation = await congregationRepository.findOneBy({ id: congregation_id })
    if (!congregation) {
      throw new NotFoundError(messageErrors.notFound.congregation)
    }

    let auxPrivilege = await privilegeRepository.findOneBy({ name: "Auxiliary Pioneer" })
    if (!auxPrivilege) {
      auxPrivilege = await privilegeRepository.save({ name: "Auxiliary Pioneer" })
    }

    const formattedLegacyMonth = `${PT_MONTH_NAMES[range.monthIndex]}-${year}`

    const allPublishers = await publisherRepository.find({
      where: { congregation: { id: congregation_id } },
      relations: ["privilegesRelation", "privilegesRelation.privilege"]
    })

    for (const pub of allPublishers) {
      const shouldBeAux = publisherIds.includes(pub.id)
      const existingAuxPrivilege = pub.privilegesRelation?.find(
        pp => (pp.privilege?.name === "Auxiliary Pioneer" || pp.privilege?.code === PrivilegeCode.AUXILIARY_PIONEER) &&
              dayjs(pp.startDate).format("YYYY-MM-DD") === range.startDate &&
              dayjs(pp.endDate).format("YYYY-MM-DD") === range.endDate
      )

      let pubMonths = pub.pioneerMonths ? [...pub.pioneerMonths] : []
      let pubPrivileges = pub.privileges ? [...pub.privileges] : []
      let updated = false

      if (shouldBeAux) {
        if (!existingAuxPrivilege) {
          const newPriv = await publisherPrivilegeRepository.save({
            publisher: pub,
            publisherId: pub.id,
            privilege: auxPrivilege,
            privilegeId: auxPrivilege.id,
            startDate: range.startDate as any,
            endDate: range.endDate as any
          })
          if (!pub.privilegesRelation) {
            pub.privilegesRelation = []
          }
          pub.privilegesRelation.push(newPriv)
        }
        if (!pubMonths.some(pm => pm.trim().toLowerCase() === formattedLegacyMonth.toLowerCase())) {
          pubMonths.push(formattedLegacyMonth)
          pub.pioneerMonths = pubMonths
          updated = true
        }
        if (!pubPrivileges.includes("Pioneiro Auxiliar")) {
          pubPrivileges.push("Pioneiro Auxiliar")
          pub.privileges = pubPrivileges
          updated = true
        }
      } else {
        if (existingAuxPrivilege) {
          await publisherPrivilegeRepository.remove(existingAuxPrivilege)
          pub.privilegesRelation = pub.privilegesRelation.filter(
            pp => pp.id !== existingAuxPrivilege.id
          )
        }
        if (pubMonths.some(pm => pm.trim().toLowerCase() === formattedLegacyMonth.toLowerCase())) {
          pubMonths = pubMonths.filter(m => m.trim().toLowerCase() !== formattedLegacyMonth.toLowerCase())
          pub.pioneerMonths = pubMonths
          updated = true
        }
        if (pubMonths.length === 0 && pubPrivileges.includes("Pioneiro Auxiliar")) {
          pubPrivileges = pubPrivileges.filter(p => p !== "Pioneiro Auxiliar")
          pub.privileges = pubPrivileges
          updated = true
        }
      }

      if (updated) {
        await publisherRepository.update(pub.id, {
          pioneerMonths: pubMonths,
          privileges: pubPrivileges
        })
      }
    }

    return res.status(200).json({ success: true, count: publisherIds.length })
  }

  async getAssignmentPublisher(req: ParamsCustomRequest<ParamsGetPublisherTypes>, res: Response) {
    const { publisher_id } = req.params

    const publisher = await publisherRepository.findOne({
      where: {
        id: publisher_id
      },
      relations: ["congregation"]
    })

    if (!publisher) {
      throw new BadRequestError(messageErrors.notFound.publisher)
    }

    const assignmentsMeeting = await weekendScheduleRepository.find({
      where: [
        { chairman: { id: publisher_id }, date: MoreThanOrEqual(dayjs().format("YYYY-MM-DD")) },
        { reader: { id: publisher_id }, date: MoreThanOrEqual(dayjs().format("YYYY-MM-DD")) },
        { speaker: { publisher: { id: publisher_id } }, date: MoreThanOrEqual(dayjs().format("YYYY-MM-DD")) },
      ],
      relations: ["chairman", "reader", "speaker", "speaker.publisher", "talk", "congregation"],
      order: { date: "ASC" }
    })

    const cleaningSchedules = await cleaningScheduleRepository.find({
      where: {
        date: MoreThanOrEqual(dayjs().format("YYYY-MM-DD")),
        group: {
          publishers: {
            id: publisher_id
          }
        }
      },
      relations: [
        "group",
        "group.publishers"
      ],
      order: {
        date: "ASC"
      }
    });

    const publicWitnessAssignments =
      await publicWitnessAssignmentRepository
        .createQueryBuilder("pw")
        .innerJoin("pw.publishers", "pp")
        .innerJoin("pp.publisher", "publisherFilter")
        .leftJoinAndSelect("pw.publishers", "allPublishers")
        .leftJoinAndSelect("allPublishers.publisher", "publisher")
        .leftJoinAndSelect("pw.timeSlot", "timeSlot")
        .leftJoinAndSelect("timeSlot.arrangement", "arrangement")
        .where("publisherFilter.id = :publisher_id", { publisher_id })
        .andWhere("pw.date >= :today", {
          today: dayjs().format("YYYY-MM-DD")
        })
        .orderBy("pw.date", "ASC")
        .getMany()


    const hospitality = await hospitalityAssignmentRepository.find({
      where: {
        weekend: {
          date: MoreThanOrEqual(dayjs().format("YYYY-MM-DD"))
        }
      },
      relations: ['group', 'group.members', 'group.host', 'weekend']
    })

    const externalTalks = await externalTalkRepository.find({
      where: {
        speaker: {
          publisher: {
            id: publisher_id
          }
        },
        date: MoreThanOrEqual(dayjs().format("YYYY-MM-DD"))
      },
      relations: ['destinationCongregation', 'talk']
    })

    const fieldServiceRotationAssignments =
      await fieldServiceScheduleRepository.find({
        where: {
          leader: { id: publisher_id },
          date: MoreThanOrEqual(dayjs().format("YYYY-MM-DD")),
        },
        order: {
          date: "ASC",
        },
        relations: ["template", "leader"],
      })


    const filteredHospitality = hospitality.filter(h =>
      // Verifica se o publisher é host OU membro do grupo
      h.group?.host?.id === publisher_id ||
      h.group?.members?.some(member => member.id === publisher_id)
    )

    const publicWitnessMapped: UnifiedAssignment[] =
      publicWitnessAssignments.map(pw => ({
        role: "Testemunho Público",
        date: pw.date,
        title: pw.timeSlot.arrangement.title,
        start_time: pw.timeSlot.start_time,
        end_time: pw.timeSlot.end_time,
        publishers: pw.publishers.map(p => ({
          id: p.publisher.id,
          name: p.publisher.nickname ?? p.publisher.fullName ?? "-"
        }))
      }))


    // 4️⃣ Mapeia as designações de hospitalidade
    const hospitalityAssignments = filteredHospitality.map((h) => ({
      role: h.group?.host?.id === publisher_id ? "Anfitrião" : "Hospitalidade",
      eventType: h.eventType,
      date: h.weekend.date,
      group: {
        id: h.group?.id,
        name: h.group?.name,
      },
    }))

    const assignments = assignmentsMeeting.map((s) => {
      const pubCongId = publisher.congregation?.id;
      const sCongId = s.congregation?.id;
      if (s.chairman?.id === publisher_id && sCongId && pubCongId && sCongId === pubCongId) {
        return {
          role: "Presidente",
          date: s.date,
        }
      }
      if (s.reader?.id === publisher_id && sCongId && pubCongId && sCongId === pubCongId) {
        return {
          role: "Leitor",
          date: s.date,
        }
      }
      if (s.speaker?.publisher?.id === publisher_id) {
        return {
          role: "Orador",
          date: s.date,
          destinationCongregation: s.congregation,
          talk: s.talk ? { number: s.talk.number, title: s.talk.title } : null,
        }
      }

      return undefined
    }).filter(Boolean)

    // 🔹 Mapeia designações de limpeza
    const cleaningAssignments = cleaningSchedules.map((c) => ({
      role: "Limpeza do Salão",
      date: c.date,
      isGeneralCleaning: Boolean(c.isGeneralCleaning),
    }));

    const fieldServiceRotationMapped: UnifiedAssignment[] =
      fieldServiceRotationAssignments.map(fs => ({
        role: "Dirigente de Campo",
        date: fs.date,
        fieldServiceHour: fs.template.time,
        fieldServiceLocation: fs.template.location,
      }))

    // 🔹 Mapeia designações externas
    const externalAssignments = externalTalks.map(e => ({
      role: "Discurso Externo",
      date: e.date,
      status: e.status,
      talk: e.talk ? e.talk : e.manualTalk,
      destinationCongregation: e.destinationCongregation ? {
        name: e.destinationCongregation?.name,
        city: e.destinationCongregation?.city,
        address: e.destinationCongregation?.address,
        latitude: e.destinationCongregation?.latitude,
        longitude: e.destinationCongregation?.longitude,
        dayMeetingPublic: e.destinationCongregation?.dayMeetingPublic,
        hourMeetingPublic: e.destinationCongregation?.hourMeetingPublic,
      } : null,
    }))

    // 🔹 Mapeia designações da Reunião de Meio de Semana (Funções Gerais)
    const todayStr = dayjs().format("YYYY-MM-DD")

    const getMidweekMeetingDate = (weekDate: string, explicitMeetingDate?: string | null, cong?: any | null) => {
      if (explicitMeetingDate && explicitMeetingDate !== weekDate) {
        return explicitMeetingDate;
      }
      const congMeetingDay = cong?.dayMeetingLifeAndMinistary || publisher.congregation?.dayMeetingLifeAndMinistary;
      if (congMeetingDay) {
        const isoDay = convertMeetingDayPortugueseToIso(congMeetingDay);
        return dayjs(weekDate).add(isoDay - 1, "day").format("YYYY-MM-DD");
      }
      return explicitMeetingDate || weekDate;
    };

    // Início da semana atual (segunda-feira) para não filtrar a semana corrente se a reunião for na quarta/quinta
    const currentWeekStartStr = dayjs().startOf("isoWeek").format("YYYY-MM-DD")

    const midweekSchedules = await midweekScheduleRepository.find({
      where: [
        { chairman_id: publisher_id, meetingDate: MoreThanOrEqual(currentWeekStartStr) },
        { chairman_id: publisher_id, weekDate: MoreThanOrEqual(currentWeekStartStr) },
        { opening_prayer_id: publisher_id, meetingDate: MoreThanOrEqual(currentWeekStartStr) },
        { opening_prayer_id: publisher_id, weekDate: MoreThanOrEqual(currentWeekStartStr) },
        { closing_prayer_id: publisher_id, meetingDate: MoreThanOrEqual(currentWeekStartStr) },
        { closing_prayer_id: publisher_id, weekDate: MoreThanOrEqual(currentWeekStartStr) },
        { aux_counselor_1_id: publisher_id, meetingDate: MoreThanOrEqual(currentWeekStartStr) },
        { aux_counselor_1_id: publisher_id, weekDate: MoreThanOrEqual(currentWeekStartStr) },
        { aux_counselor_2_id: publisher_id, meetingDate: MoreThanOrEqual(currentWeekStartStr) },
        { aux_counselor_2_id: publisher_id, weekDate: MoreThanOrEqual(currentWeekStartStr) },
        { cbs_conductor_id: publisher_id, meetingDate: MoreThanOrEqual(currentWeekStartStr) },
        { cbs_conductor_id: publisher_id, weekDate: MoreThanOrEqual(currentWeekStartStr) },
        { cbs_reader_id: publisher_id, meetingDate: MoreThanOrEqual(currentWeekStartStr) },
        { cbs_reader_id: publisher_id, weekDate: MoreThanOrEqual(currentWeekStartStr) },
      ],
      relations: ["congregation"],
      order: { meetingDate: "ASC" }
    })

    const midweekGeneralAssignments: UnifiedAssignment[] = []
    const uniqueMidweekSchedules = Array.from(new Map(midweekSchedules.map(s => [s.id, s])).values())

    for (const s of uniqueMidweekSchedules) {
      if (s.isSpecial && s.specialType !== "NONE" && s.specialType !== "CIRCUIT_OVERSEER_VISIT") {
        continue
      }
      const schedDate = getMidweekMeetingDate(s.weekDate, s.meetingDate, s.congregation);
      if (schedDate < todayStr) continue

      if (s.chairman_id === publisher_id) {
        midweekGeneralAssignments.push({
          role: "Presidente",
          title: "Reunião de Meio de Semana",
          date: schedDate
        })
      }
      if (s.opening_prayer_id === publisher_id) {
        midweekGeneralAssignments.push({
          role: "Oração Inicial",
          title: "Reunião de Meio de Semana",
          date: schedDate
        })
      }
      if (s.closing_prayer_id === publisher_id) {
        midweekGeneralAssignments.push({
          role: "Oração Final",
          title: "Reunião de Meio de Semana",
          date: schedDate
        })
      }
      if (s.aux_counselor_1_id === publisher_id) {
        midweekGeneralAssignments.push({
          role: "Conselheiro",
          title: "Sala Auxiliar 1",
          room: "Sala Auxiliar 1",
          date: schedDate
        })
      }
      if (s.aux_counselor_2_id === publisher_id) {
        midweekGeneralAssignments.push({
          role: "Conselheiro",
          title: "Sala Auxiliar 2",
          room: "Sala Auxiliar 2",
          date: schedDate
        })
      }
      if (s.cbs_conductor_id === publisher_id) {
        midweekGeneralAssignments.push({
          role: "Dirigente do Estudo Bíblico",
          title: "Estudo Bíblico de Congregação",
          date: schedDate
        })
      }
      if (s.cbs_reader_id === publisher_id) {
        midweekGeneralAssignments.push({
          role: "Leitor do Estudo Bíblico",
          title: "Estudo Bíblico de Congregação",
          date: schedDate
        })
      }
    }

    // 🔹 Mapeia partes de estudantes e discursos do Meio de Semana
    const midweekParts = await midweekMeetingPartRepository.find({
      where: [
        { assigned_publisher_id: publisher_id, isActive: true },
        { assistant_publisher_id: publisher_id, isActive: true }
      ],
      relations: [
        "schedule",
        "schedule.congregation",
        "assignedPublisher",
        "assistantPublisher"
      ]
    })

    const midweekPartAssignments: UnifiedAssignment[] = []
    for (const part of midweekParts) {
      if (!part.schedule) continue
      if (part.schedule.isSpecial && part.schedule.specialType !== "NONE" && part.schedule.specialType !== "CIRCUIT_OVERSEER_VISIT") {
        continue
      }
      const partDate = getMidweekMeetingDate(part.schedule.weekDate, part.schedule.meetingDate, part.schedule.congregation);
      if (partDate < todayStr) continue

      const roomName = part.room === "AUXILIARY_1" ? "Sala Auxiliar 1" : part.room === "AUXILIARY_2" ? "Sala Auxiliar 2" : "Sala Principal"

      if (part.assigned_publisher_id === publisher_id) {
        const asstName = part.assistantPublisher?.nickname || part.assistantPublisher?.fullName
        midweekPartAssignments.push({
          role: "Meio de Semana",
          title: part.title,
          room: roomName,
          partner: asstName || undefined,
          date: partDate,
          section: part.section,
          timeMinutes: part.timeMinutes,
          partType: part.partType
        })
      }

      if (part.assistant_publisher_id === publisher_id) {
        const studentName = part.assignedPublisher?.nickname || part.assignedPublisher?.fullName
        midweekPartAssignments.push({
          role: "Ajudante (Meio de Semana)",
          title: part.title,
          room: roomName,
          partner: studentName || undefined,
          date: partDate,
          section: part.section,
          timeMinutes: part.timeMinutes,
          partType: part.partType
        })
      }
    }

    // 🔹 Mapeia designações de partes mecânicas
    const mechanicalAssignmentsQuery = mechanicalAssignmentRepository
      .createQueryBuilder("ma")
      .innerJoinAndSelect("ma.schedule", "sched")
      .where("ma.publisher_id = :publisher_id", { publisher_id })
      .andWhere("sched.date >= :todayStr", { todayStr })

    if (publisher.congregation?.id) {
      mechanicalAssignmentsQuery.andWhere("sched.congregation_id = :congregation_id", {
        congregation_id: publisher.congregation.id
      })
    }

    const mechanicalAssignments = await mechanicalAssignmentsQuery
      .orderBy("sched.date", "ASC")
      .addOrderBy("ma.order", "ASC")
      .getMany()

    const mechanicalAssignmentsMapped: UnifiedAssignment[] = mechanicalAssignments
      .filter(ma => ma.schedule && !ma.schedule.hasNoMeeting)
      .map(ma => {
        const roleLabel = MechanicalRoleLabels[ma.role] || ma.role
        const roleWithOrder =
          ma.order && ma.order > 1 && (ma.role === MechanicalRole.ATTENDANT || ma.role === MechanicalRole.ROVING_MIC || ma.role === MechanicalRole.STAGE_MIC)
            ? `${roleLabel} ${ma.order}`
            : roleLabel

        return {
          id: ma.id,
          role: "Tarefa Mecânica",
          title: roleWithOrder,
          mechanicalRole: ma.role,
          mechanicalRoleLabel: roleLabel,
          order: ma.order,
          meetingType: ma.schedule.meetingType,
          date: ma.schedule.date
        }
      })

    const allAssignments: UnifiedAssignment[] = [
      ...assignments as UnifiedAssignment[],
      ...hospitalityAssignments as UnifiedAssignment[],
      ...externalAssignments as UnifiedAssignment[],
      ...cleaningAssignments as UnifiedAssignment[],
      ...fieldServiceRotationMapped as UnifiedAssignment[],
      ...publicWitnessMapped,
      ...midweekGeneralAssignments,
      ...midweekPartAssignments,
      ...mechanicalAssignmentsMapped
    ]

    // 🔹 Ordena por data
    allAssignments.sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime())

    return res.status(200).json(allAssignments)
  }

  async unlinkPublisherFromUser(req: ParamsCustomRequest<ParamsUnLinkPublisherToUserTypes>, res: Response) {
    const { publisher_id } = req.params

    const publisher = await publisherRepository.findOne({
      where: {
        id: publisher_id
      },
      relations: ["user"]
    })

    if (!publisher) {
      throw new NotFoundError(messageErrors.notFound.publisher)
    }


    if (!publisher.user) {
      throw new BadRequestError("This publisher is not linked to any user")
    }

    const user = publisher.user

    // remove vínculo
    user.publisher = null
    await userRepository.save(user)

    return res.json({ message: "Publisher unlinked successfully" })
  }

  async transferPublishers(
    req: CustomRequestPT<{}, { publisherIds: string[]; newCongregationId: string }>,
    res: Response
  ) {
    const { publisherIds, newCongregationId } = req.body

    if (!Array.isArray(publisherIds) || publisherIds.length === 0) {
      throw new BadRequestError("You must send at least one publisherId")
    }

    if (!newCongregationId) {
      throw new BadRequestError("New congregation is required")
    }

    const newCongregation = await congregationRepository.findOne({
      where: {
        id: newCongregationId,
        type: CongregationType.SYSTEM,
      },
    })

    if (!newCongregation) {
      throw new BadRequestError("New congregation does not exist or is not type SYSTEM")
    }

    const results: any[] = []

    await publisherRepository.manager.transaction(async (manager) => {
      const txPublisherRepo = manager.getRepository(Publisher)
      const txSpeakerRepo = manager.getRepository(Speaker)
      const txGroupOverseersRepo = manager.getRepository(GroupOverseers)
      const txHospitalityGroupRepo = manager.getRepository(HospitalityGroup)
      const txUserRepo = manager.getRepository(User)
      const txEmergencyContactRepo = manager.getRepository(EmergencyContact)
      const txFamilyRepo = manager.getRepository(Family)
      const txCongregationRepo = manager.getRepository(Congregation)
      const txGroupRepo = manager.getRepository(Group)
      const txMidweekScheduleRepo = manager.getRepository(MidweekSchedule)
      const txMidweekMeetingPartRepo = manager.getRepository(MidweekMeetingPart)
      const txWeekendScheduleRepo = manager.getRepository(WeekendSchedule)
      const txMechanicalAssignmentRepo = manager.getRepository(MechanicalAssignment)
      const txFieldServiceRotationMemberRepo = manager.getRepository(FieldServiceRotationMember)
      const txFieldServiceTemplateRepo = manager.getRepository(FieldServiceTemplate)
      const txFieldServiceScheduleRepo = manager.getRepository(FieldServiceSchedule)
      const txPublicWitnessArrangementPublisherRepo = manager.getRepository(PublicWitnessArrangementPublisher)
      const txPublicWitnessTimeSlotDefaultPublisherRepo = manager.getRepository(PublicWitnessTimeSlotDefaultPublisher)
      const txPublicWitnessTimeSlotPreferenceRepo = manager.getRepository(PublicWitnessTimeSlotPreference)
      const txPublicWitnessAssignmentPublisherRepo = manager.getRepository(PublicWitnessAssignmentPublisher)

      const todayStr = dayjs().format("YYYY-MM-DD")

      for (const publisher_id of publisherIds) {
        const txPublisher = await txPublisherRepo.findOne({
          where: { id: publisher_id },
          relations: [
            "group",
            "hospitalityGroup",
            "user",
            "emergencyContact",
            "congregation",
            "family",
          ],
        })

        if (!txPublisher) {
          results.push({
            publisherId: publisher_id,
            status: "not_found",
          })
          continue
        }

        const oldCongregationId = txPublisher.congregation?.id

        // Já pertence à mesma congregação
        if (oldCongregationId === newCongregationId) {
          results.push({
            publisherId: publisher_id,
            status: "already_in_congregation",
          })
          continue
        }

        // === LIMPEZA DAS RELAÇÕES NA CONGREGAÇÃO ANTIGA ===

        // 1 — Grupo de Campo
        txPublisher.group = null
        if ((txPublisher as any).group_id) {
          (txPublisher as any).group_id = null
        }
        txPublisher.groupOverseers = null

        // Se este publicador era superintendente de algum grupo, desassocia o grupo
        await manager.query(
          'UPDATE "group" SET "group_overseers_id" = NULL WHERE "group_overseers_id" IN (SELECT "id" FROM "groupOverseers" WHERE "publisher_id" = $1)',
          [txPublisher.id]
        )
        const overseersDeleted = await txGroupOverseersRepo.delete({
          publisher: { id: txPublisher.id } as any,
        })

        // 2 — Hospedagem (Hospitality Group)
        const hostGroups = await txHospitalityGroupRepo.find({
          where: { host: { id: txPublisher.id } },
        })
        for (const hg of hostGroups) {
          hg.host = null
          await txHospitalityGroupRepo.save(hg)
        }
        if (txPublisher.hospitality_group_id) {
          txPublisher.hospitality_group_id = null
        }
        txPublisher.hospitalityGroup = null

        // 3 — Grupos de Limpeza (tabela many-to-many cleaning_group_publishers_publishers)
        await manager.query(
          'DELETE FROM "cleaning_group_publishers_publishers" WHERE "publishersId" = $1',
          [txPublisher.id]
        )

        // 4 — Contatos de Emergência
        if (txPublisher.emergencyContact) {
          const oldContact = txPublisher.emergencyContact

          // Verifica se algum outro publicador na congregação antiga ainda usa esse mesmo contato
          const otherPublisherInOldCongregation = oldCongregationId
            ? await txPublisherRepo.findOne({
                where: {
                  emergencyContact: { id: oldContact.id },
                  congregation: { id: oldCongregationId },
                  id: Not(In(publisherIds)),
                },
              })
            : null

          // Verifica se a nova congregação já tem um contato idêntico cadastrado (mesmo nome e telefone)
          const existingInNew = await txEmergencyContactRepo.findOne({
            where: {
              name: oldContact.name,
              phone: oldContact.phone,
              congregation: { id: newCongregationId },
            },
          })

          if (existingInNew) {
            txPublisher.emergencyContact = existingInNew
            // Se ninguém mais na congregação antiga usa o contato anterior, exclui para não deixar órfão
            if (!otherPublisherInOldCongregation) {
              await txEmergencyContactRepo.remove(oldContact)
            }
          } else if (!otherPublisherInOldCongregation) {
            // Ninguém mais na antiga congregação usa: transfere o contato para a nova congregação!
            // Assim ele sai da congregação antiga e continua com o publicador na nova.
            oldContact.congregation = { id: newCongregationId } as any
            await txEmergencyContactRepo.save(oldContact)
            txPublisher.emergencyContact = oldContact
          } else {
            // Outro publicador que ficou na antiga congregação compartilha o contato:
            // Mantém o original na antiga e clona um para a nova congregação.
            const clonedContact = txEmergencyContactRepo.create({
              name: oldContact.name,
              phone: oldContact.phone,
              relationship: oldContact.relationship,
              isTj: oldContact.isTj,
              congregation: { id: newCongregationId } as any,
            })
            await txEmergencyContactRepo.save(clonedContact)
            txPublisher.emergencyContact = clonedContact
          }
        }

        // 5 — Famílias
        await manager.query(
          'UPDATE "families" SET "responsible_publisher_id" = NULL WHERE "responsible_publisher_id" = $1',
          [txPublisher.id]
        )
        txPublisher.family = null
        if ((txPublisher as any).family_id) {
          (txPublisher as any).family_id = null
        }

        // 6 — Papéis de liderança na congregação antiga
        await manager.query(
          'UPDATE "congregation" SET "speaker_coordinator_id" = NULL WHERE "speaker_coordinator_id" = $1',
          [txPublisher.id]
        )
        await manager.query(
          'UPDATE "congregation" SET "watchtower_conductor_id" = NULL WHERE "watchtower_conductor_id" = $1',
          [txPublisher.id]
        )

        // 7 — Testemunho Público / Carrinho
        await txPublicWitnessArrangementPublisherRepo.delete({
          publisher_id: txPublisher.id,
        })
        await txPublicWitnessTimeSlotDefaultPublisherRepo.delete({
          publisher_id: txPublisher.id,
        })
        await txPublicWitnessTimeSlotPreferenceRepo.delete({
          publisher_id: txPublisher.id,
        })
        await txPublicWitnessAssignmentPublisherRepo.delete({
          publisher_id: txPublisher.id,
        })

        // 8 — Saída de Campo
        await manager.query(
          'DELETE FROM "field_service_rotation_members" WHERE "publisher_id" = $1',
          [txPublisher.id]
        )
        await manager.query(
          'UPDATE "field_service_templates" SET "leader_id" = NULL WHERE "leader_id" = $1',
          [txPublisher.id]
        )
        await manager.query(
          'DELETE FROM "field_service_schedules" WHERE "leader_id" = $1 AND "date" >= $2',
          [txPublisher.id, todayStr]
        )

        // 9 — Designações Mecânicas futuras
        await manager.query(
          'UPDATE "mechanical_assignments" SET "publisher_id" = NULL WHERE "publisher_id" = $1',
          [txPublisher.id]
        )

        // 10 — Reunião Meio de Semana (Midweek) futuras na congregação antiga
        if (oldCongregationId) {
          const futureMidweekSchedules = await txMidweekScheduleRepo.find({
            where: {
              congregation_id: oldCongregationId,
              meetingDate: MoreThanOrEqual(todayStr),
            },
          })

          for (const schedule of futureMidweekSchedules) {
            let changed = false
            if (schedule.chairman_id === txPublisher.id) {
              schedule.chairman = null
              schedule.chairman_id = null
              changed = true
            }
            if (schedule.opening_prayer_id === txPublisher.id) {
              schedule.openingPrayer = null
              schedule.opening_prayer_id = null
              changed = true
            }
            if (schedule.closing_prayer_id === txPublisher.id) {
              schedule.closingPrayer = null
              schedule.closing_prayer_id = null
              changed = true
            }
            if (schedule.aux_counselor_1_id === txPublisher.id) {
              schedule.auxCounselor1 = null
              schedule.aux_counselor_1_id = null
              changed = true
            }
            if (schedule.aux_counselor_2_id === txPublisher.id) {
              schedule.auxCounselor2 = null
              schedule.aux_counselor_2_id = null
              changed = true
            }
            if (schedule.cbs_conductor_id === txPublisher.id) {
              schedule.cbsConductor = null
              schedule.cbs_conductor_id = null
              changed = true
            }
            if (schedule.cbs_reader_id === txPublisher.id) {
              schedule.cbsReader = null
              schedule.cbs_reader_id = null
              changed = true
            }
            if (changed) {
              await txMidweekScheduleRepo.save(schedule)
            }
          }

          if (futureMidweekSchedules.length > 0) {
            const scheduleIds = futureMidweekSchedules.map((s) => s.id)
            await txMidweekMeetingPartRepo.update(
              {
                schedule: { id: In(scheduleIds) } as any,
                assigned_publisher_id: txPublisher.id,
              },
              { assignedPublisher: null, assigned_publisher_id: null }
            )
            await txMidweekMeetingPartRepo.update(
              {
                schedule: { id: In(scheduleIds) } as any,
                assistant_publisher_id: txPublisher.id,
              },
              { assistantPublisher: null, assistant_publisher_id: null }
            )
          }

          // 11 — Reunião Fim de Semana (Weekend) futuras na congregação antiga
          const futureWeekendSchedules = await txWeekendScheduleRepo.find({
            where: {
              congregation: { id: oldCongregationId } as any,
              date: MoreThanOrEqual(todayStr),
            },
          })
          for (const ws of futureWeekendSchedules) {
            let wsChanged = false
            if (ws.chairman_id === txPublisher.id) {
              ws.chairman = null
              ws.chairman_id = null
              wsChanged = true
            }
            if (ws.reader_id === txPublisher.id) {
              ws.reader = null
              ws.reader_id = null
              wsChanged = true
            }
            if (wsChanged) {
              await txWeekendScheduleRepo.save(ws)
            }
          }
        }

        // 12 — Usuário vinculado
        let userUpdated = false
        if (txPublisher.user) {
          const txUser = await txUserRepo.findOne({
            where: { id: txPublisher.user.id },
            relations: ["roles"]
          })
          if (txUser) {
            txUser.congregation = { id: newCongregationId } as any
            // Limpa as roles da congregação anterior (preserva apenas ADMIN global caso possua)
            txUser.roles = txUser.roles ? txUser.roles.filter(r => r.name === "ADMIN") : []
            await txUserRepo.save(txUser)
            userUpdated = true
          }
        }

        // 13 — Oradores (Speakers)
        const speakers = await txSpeakerRepo.find({
          where: { publisher: { id: txPublisher.id } },
        })
        let speakerUpdatedCount = 0
        for (const sp of speakers) {
          sp.originCongregation = { id: newCongregationId } as any
          sp.creatorCongregation = { id: newCongregationId } as any
          await txSpeakerRepo.save(sp)
          speakerUpdatedCount++
        }

        // 14 — Atualiza para a nova congregação
        txPublisher.congregation = { id: newCongregationId } as any

        await txPublisherRepo.save(txPublisher)

        results.push({
          publisherId: txPublisher.id,
          status: "transferred",
          overseersRemoved: overseersDeleted.affected ?? 0,
          userUpdated,
          speakersUpdated: speakerUpdatedCount,
        })
      }
    })

    return res.json({
      message: "Publishers processed.",
      results,
    })
  }
}

export default new PublisherControler()