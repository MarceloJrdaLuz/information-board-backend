import dayjs from "dayjs"
import { Response } from "express-serve-static-core"
import moment from "moment"
import { MoreThanOrEqual } from "typeorm"
import { NotificationType } from "../../entities/Notification"
import { WeekendSchedule } from "../../entities/WeekendSchedule"
import { normalize } from "../../functions/normalize"
import { BadRequestError, NotFoundError } from "../../helpers/api-errors"
import { filterExternalTalksForWeekend, isCurrentWeekend } from "../../helpers/handleWeekend"
import { isDateMatchingPublicMeetingDay, resolveMeetingConfigForDate } from "../../helpers/resolveMeetingConfig"
import { messageErrors } from "../../helpers/messageErrors"
import { monthNames } from "../../helpers/months"
import { congregationRepository } from "../../repositories/congregationRepository"
import { externalTalkRepository } from "../../repositories/externalTalkRepository"
import { hospitalityAssignmentRepository } from "../../repositories/hospitalityAssignmentRepository"
import { publisherRepository } from "../../repositories/publisherRepository"
import { speakerRepository } from "../../repositories/speakerRepository"
import { specialEventRepository } from "../../repositories/specialEventRepository"
import { midweekWorkbookWeekRepository } from "../../repositories/midweekWorkbookWeekRepository"
import { talkRepository } from "../../repositories/talkRepository"
import { weekendScheduleRepository } from "../../repositories/weekendScheduleRepository"
import { CustomRequest, CustomRequestPT, ParamsCustomRequest } from "../../types/customRequest"
import { getAffectedWeekendDates } from "../SpecialEventController"
import {
  BodyWeekendScheduleCreateTypes,
  BodyWeekendScheduleUpdateTypes,
  ParamsGetWeekendScheduleTypes,
  ParamsWeekendScheduleCreateTypes,
  ParamsWeekendScheduleTypes
} from "./types"

import { addPushEvent, dispatchAggregatedPushes, PushEvent } from "./pushHelper"

class WeekendScheduleController {
  async create(req: CustomRequestPT<ParamsWeekendScheduleCreateTypes, BodyWeekendScheduleCreateTypes>, res: Response) {
    const { congregation_id } = req.params
    const { schedules } = req.body

    if (!schedules || schedules.length === 0) {
      throw new BadRequestError("Schedules array is required")
    }

    const schedulesToSave = []
    let groupIndex = 0

    for (const item of schedules) {
      const scheduleDate = moment(item.date).format("YYYY-MM-DD")

      const existing = await weekendScheduleRepository.findOne({
        where: { date: scheduleDate, congregation: { id: congregation_id } },
      })
      if (existing) throw new BadRequestError(`A schedule already exists for ${scheduleDate}`)

      // Busca relacionamentos em paralelo
      const [
        speaker,
        talk,
        chairman,
        reader,
        visitingCongregation
      ] = await Promise.all([
        item.speaker_id
          ? speakerRepository.findOne({
            where: { id: item.speaker_id },
            relations: ["originCongregation"],
          })
          : null,
        item.talk_id ? talkRepository.findOneBy({ id: item.talk_id }) : null,
        item.chairman_id ? publisherRepository.findOneBy({ id: item.chairman_id }) : null,
        item.reader_id ? publisherRepository.findOneBy({ id: item.reader_id }) : null,
        item.visitingCongregation_id
          ? congregationRepository.findOneBy({ id: item.visitingCongregation_id })
          : null,
      ])


      if (item.speaker_id && !speaker) throw new NotFoundError(`Speaker ${item.speaker_id} not found`)
      if (speaker && visitingCongregation && speaker.originCongregation.id !== visitingCongregation.id) {
        throw new BadRequestError(
          `Speaker ${speaker.fullName} does not belong to the visiting congregation ${visitingCongregation.name}`
        )
      }

      if (item.talk_id && !talk) throw new NotFoundError(`Talk ${item.talk_id} not found`)
      if (item.chairman_id && !chairman) throw new NotFoundError(`Chairman ${item.chairman_id} not found`)
      if (item.reader_id && !reader) throw new NotFoundError(`Reader ${item.reader_id} not found`)

      const newSchedule = weekendScheduleRepository.create({
        date: scheduleDate,
        speaker,
        visitingCongregation,
        talk,
        chairman,
        reader,
        watchTowerStudyTitle: item.watchTowerStudyTitle ?? null,
        congregation: { id: congregation_id },
        isSpecial: item.isSpecial ?? false,
        specialName: item.specialName ?? null,
        manualSpeaker: item.manualSpeaker ?? null,
        manualTalk: item.manualTalk ?? null,
      })

      schedulesToSave.push(newSchedule)
    }

    const savedSchedules = await weekendScheduleRepository.save(schedulesToSave)

    // Dispara notificações push imediatas agregadas
    const eventsByUser = new Map<string, PushEvent[]>()

    for (const schedule of savedSchedules) {
      const dateFmt = dayjs(schedule.date).format("DD/MM/YYYY")
      const strDate = String(schedule.date)

      if (schedule.chairman?.id) {
        addPushEvent(eventsByUser, schedule.chairman.id, { type: 'NEW', role: 'Presidente', dateFmt, notifType: NotificationType.CHAIRMAN, url: "/dashboard", date: strDate })
      }
      if (schedule.reader?.id) {
        addPushEvent(eventsByUser, schedule.reader.id, { type: 'NEW', role: 'Leitor', dateFmt, notifType: NotificationType.READING, url: "/dashboard", date: strDate })
      }
      if (schedule.speaker?.publisher?.id) {
        addPushEvent(eventsByUser, schedule.speaker.publisher.id, { type: 'NEW', role: 'Orador', dateFmt, notifType: NotificationType.SPEAKER, url: "/dashboard", date: strDate })
      }
    }

    await dispatchAggregatedPushes(eventsByUser)

    return res.status(201).json(savedSchedules)
  }

  async update(req: CustomRequest<BodyWeekendScheduleUpdateTypes>, res: Response) {
    const { schedules } = req.body
    if (!schedules || schedules.length === 0) throw new BadRequestError("Schedules array is required")

    const schedulesToSave = []
    const eventsByUser = new Map<string, PushEvent[]>()

    for (const item of schedules) {
      if (!item.id) throw new BadRequestError("Schedule ID is required for update")

      const schedule = await weekendScheduleRepository.findOne({
        where: { id: item.id },
        relations: ["speaker", "talk", "chairman", "reader", "hospitalityGroup", "congregation", "speaker.publisher"]
      })
      if (!schedule) throw new NotFoundError(`WeekendSchedule ${item.id} not found`)

      // Armazena quem eram os antigos para comparar
      const oldChairmanId = schedule.chairman?.id
      const oldReaderId = schedule.reader?.id
      const oldSpeakerPubId = schedule.speaker?.publisher?.id

      if (item.date) {
        const newDate = moment(item.date).format("YYYY-MM-DD")
        const conflict = await weekendScheduleRepository.findOne({
          where: { date: newDate, congregation: { id: schedule.congregation.id } }
        })
        if (conflict && conflict.id !== schedule.id) throw new BadRequestError(`A schedule already exists for ${newDate}`)
        schedule.date = newDate
      }

      // Busca relacionamentos em paralelo
      const [
        speaker,
        talk,
        chairman,
        reader,
        visitingCongregation
      ] = await Promise.all([
        item.speaker_id
          ? speakerRepository.findOne({
            where: { id: item.speaker_id },
            relations: ["originCongregation", "publisher"],
          })
          : null,
        item.talk_id ? talkRepository.findOneBy({ id: item.talk_id }) : null,
        item.chairman_id ? publisherRepository.findOneBy({ id: item.chairman_id }) : null,
        item.reader_id ? publisherRepository.findOneBy({ id: item.reader_id }) : null,
        item.visitingCongregation_id
          ? congregationRepository.findOneBy({ id: item.visitingCongregation_id })
          : null,
      ])


      if (item.speaker_id && !speaker) throw new NotFoundError(`Speaker ${item.speaker_id} not found`)

      if (speaker) {
        const visitingCong = visitingCongregation ?? schedule.visitingCongregation
        if (visitingCong && speaker.originCongregation.id !== visitingCong.id) {
          throw new BadRequestError(
            `Speaker ${speaker.fullName} does not belong to the visiting congregation ${visitingCong.name}`
          )
        }
      }
      if (item.talk_id && !talk) throw new NotFoundError(`Talk ${item.talk_id} not found`)
      if (item.chairman_id && !chairman) throw new NotFoundError(`Chairman ${item.chairman_id} not found`)
      if (item.reader_id && !reader) throw new NotFoundError(`Reader ${item.reader_id} not found`)

      schedule.speaker = speaker
      if (item.visitingCongregation_id !== undefined) {
        schedule.visitingCongregation = visitingCongregation
      }
      schedule.talk = talk
      schedule.chairman = chairman
      schedule.reader = reader
      schedule.watchTowerStudyTitle = item.watchTowerStudyTitle !== undefined ? item.watchTowerStudyTitle : schedule.watchTowerStudyTitle
      if (item.isSpecial !== undefined) {
        schedule.isSpecial = item.isSpecial
      }
      if (item.specialName !== undefined) {
        schedule.specialName = item.specialName
      }
      if (item.manualSpeaker !== undefined) {
        schedule.manualSpeaker = item.manualSpeaker
      }
      if (item.manualTalk !== undefined) {
        schedule.manualTalk = item.manualTalk
      }

      // Lógica de Cancelamento vs Nova Designação
      const dateFmt = dayjs(schedule.date).format("DD/MM/YYYY")
      const strDate = String(schedule.date)

      // Chairman
      if (oldChairmanId !== chairman?.id) {
        if (oldChairmanId) {
          addPushEvent(eventsByUser, oldChairmanId, { type: 'CANCELED', role: 'Presidente', dateFmt, notifType: NotificationType.CHAIRMAN, url: "/dashboard", date: strDate })
        }
        if (chairman?.id) {
          addPushEvent(eventsByUser, chairman.id, { type: 'NEW', role: 'Presidente', dateFmt, notifType: NotificationType.CHAIRMAN, url: "/dashboard", date: strDate })
        }
      }

      // Reader
      if (oldReaderId !== reader?.id) {
        if (oldReaderId) {
          addPushEvent(eventsByUser, oldReaderId, { type: 'CANCELED', role: 'Leitor', dateFmt, notifType: NotificationType.READING, url: "/dashboard", date: strDate })
        }
        if (reader?.id) {
          addPushEvent(eventsByUser, reader.id, { type: 'NEW', role: 'Leitor', dateFmt, notifType: NotificationType.READING, url: "/dashboard", date: strDate })
        }
      }

      // Speaker
      const newSpeakerPubId = speaker?.publisher?.id
      if (oldSpeakerPubId !== newSpeakerPubId) {
        if (oldSpeakerPubId) {
          addPushEvent(eventsByUser, oldSpeakerPubId, { type: 'CANCELED', role: 'Orador', dateFmt, notifType: NotificationType.SPEAKER, url: "/dashboard", date: strDate })
        }
        if (newSpeakerPubId) {
          addPushEvent(eventsByUser, newSpeakerPubId, { type: 'NEW', role: 'Orador', dateFmt, notifType: NotificationType.SPEAKER, url: "/dashboard", date: strDate })
        }
      }

      schedulesToSave.push(schedule)
    }

    const savedSchedules = await weekendScheduleRepository.save(schedulesToSave)
    
    // Dispara em lote todas as notificações agrupadas
    await dispatchAggregatedPushes(eventsByUser)
    
    return res.json(savedSchedules)
  }


  async delete(req: ParamsCustomRequest<ParamsWeekendScheduleTypes>, res: Response) {
    const { weekendSchedule_id } = req.params
    const schedule = await weekendScheduleRepository.findOneBy({ id: weekendSchedule_id })
    if (!schedule) throw new NotFoundError(messageErrors.notFound.weekendSchedule)

    await weekendScheduleRepository.remove(schedule)
    return res.status(200).end()
  }

  async getSchedules(req: ParamsCustomRequest<ParamsGetWeekendScheduleTypes>, res: Response) {
    const { congregation_id } = req.params
    let schedules = await weekendScheduleRepository.find({
      where: { congregation: { id: congregation_id } },
      relations: ["speaker", "talk", "chairman", "reader", "congregation", "visitingCongregation"],
      order: { date: "ASC" },
    })

    const congregation = await congregationRepository.findOne({
      where: { id: congregation_id },
      relations: ["meetingScheduleHistory"]
    })
    const specialEvents = await specialEventRepository.find({
      where: {
        congregation: { id: congregation_id }
      }
    })

    const activeSpecialDates = new Map<string, { title: string; cancelMeeting: boolean }>();
    for (const se of specialEvents) {
      const dates = getAffectedWeekendDates(
        se.startDate,
        se.endDate,
        se.affectsWholeWeek,
        resolveMeetingConfigForDate(congregation, se.startDate).dayMeetingPublic
      )
      for (const d of dates) {
        activeSpecialDates.set(d, { title: se.title, cancelMeeting: Boolean(se.cancelWeekendMeeting) });
      }
    }

    for (const [date, info] of activeSpecialDates.entries()) {
      let ws = schedules.find(s => s.date === date)
      if (ws) {
        const needsSpecialUpdate = !ws.isSpecial || ws.specialName !== info.title;
        const hasPartsAssigned = Boolean(ws.speaker || ws.talk || ws.chairman || ws.reader || ws.visitingCongregation || ws.manualSpeaker || ws.manualTalk || ws.watchTowerStudyTitle);
        const needsCancel = info.cancelMeeting && hasPartsAssigned;

        if (needsSpecialUpdate || needsCancel) {
          ws.isSpecial = true
          ws.specialName = info.title
          if (info.cancelMeeting) {
            ws.speaker = null
            ws.speaker_id = null
            ws.talk = null
            ws.talk_id = null
            ws.chairman = null
            ws.chairman_id = null
            ws.reader = null
            ws.reader_id = null
            ws.visitingCongregation = null
            ws.visitingCongregation_id = null
            ws.manualSpeaker = null
            ws.manualTalk = null

            await weekendScheduleRepository
              .createQueryBuilder()
              .update(WeekendSchedule)
              .set({
                speaker: null,
                speaker_id: null,
                talk: null,
                talk_id: null,
                chairman: null,
                chairman_id: null,
                reader: null,
                reader_id: null,
                visitingCongregation: null,
                visitingCongregation_id: null,
                manualSpeaker: null,
                manualTalk: null,
                isSpecial: true,
                specialName: info.title
              })
              .where("id = :id", { id: ws.id })
              .execute();
          } else {
            await weekendScheduleRepository.save(ws);
          }
        }
      } else {
        const newWs = weekendScheduleRepository.create({
          congregation: { id: congregation_id },
          date,
          isSpecial: true,
          specialName: info.title,
          watchTowerStudyTitle: null,
          chairman: null,
          chairman_id: null,
          reader: null,
          reader_id: null,
          speaker: null,
          speaker_id: null,
          talk: null,
          talk_id: null,
          visitingCongregation: null,
          visitingCongregation_id: null,
          manualSpeaker: null,
          manualTalk: null
        })
        await weekendScheduleRepository.save(newWs)
        schedules.push(newWs)
      }
    }

    // Auto-reversão para reuniões de fim de semana sem evento ativo
    const schedulesToKeep: typeof schedules = [];
    for (const ws of schedules) {
      if (ws.isSpecial && !activeSpecialDates.has(ws.date)) {
        const isEmptyPlaceholder = !ws.speaker && !ws.talk && !ws.chairman && !ws.reader &&
          !ws.visitingCongregation && !ws.manualSpeaker && !ws.manualTalk && !ws.watchTowerStudyTitle;

        if (isEmptyPlaceholder) {
          await weekendScheduleRepository.delete(ws.id);
          continue;
        } else {
          ws.isSpecial = false;
          ws.specialName = null;
          await weekendScheduleRepository.save(ws);
          schedulesToKeep.push(ws);
        }
      } else {
        schedulesToKeep.push(ws);
      }
    }

    schedules = schedulesToKeep.filter(ws => isDateMatchingPublicMeetingDay(congregation, ws.date));
    schedules.sort((a, b) => a.date.localeCompare(b.date))
    return res.json(schedules)
  }

  async getSchedule(req: ParamsCustomRequest<ParamsWeekendScheduleTypes>, res: Response) {
    const { weekendSchedule_id } = req.params
    const schedule = await weekendScheduleRepository.findOne({
      where: { id: weekendSchedule_id },
      relations: ["speaker", "talk", "chairman", "reader", "visitingCongregation"],
    })
    if (!schedule) throw new NotFoundError(messageErrors.notFound.weekendSchedule)

    return res.json(schedule)
  }

  async getPublicSchedules(req: ParamsCustomRequest<ParamsGetWeekendScheduleTypes>, res: Response) {
    const { congregation_id } = req.params
    let schedules = await weekendScheduleRepository.find({
      where: {
        congregation: {
          id: congregation_id
        },
        date: MoreThanOrEqual(moment().format("YYYY-MM-DD"))
      },
      relations: ["speaker", "talk", "chairman", "reader", "speaker.originCongregation"],
      order: { date: "ASC" },
    })

    const congregation = await congregationRepository.findOne({
      where: { id: congregation_id },
      relations: ["meetingScheduleHistory"]
    })
    const specialEvents = await specialEventRepository.find({
      where: {
        congregation: { id: congregation_id }
      }
    })

    const activeSpecialDates = new Map<string, { title: string; cancelMeeting: boolean }>();
    for (const se of specialEvents) {
      const dates = getAffectedWeekendDates(
        se.startDate,
        se.endDate,
        se.affectsWholeWeek,
        resolveMeetingConfigForDate(congregation, se.startDate).dayMeetingPublic
      )
      for (const d of dates) {
        activeSpecialDates.set(d, { title: se.title, cancelMeeting: Boolean(se.cancelWeekendMeeting) });
      }
    }

    for (const [date, info] of activeSpecialDates.entries()) {
      let ws = schedules.find(s => s.date === date)
      if (ws) {
        ws.isSpecial = true
        ws.specialName = info.title
        if (info.cancelMeeting) {
          ws.speaker = null
          ws.speaker_id = null
          ws.talk = null
          ws.talk_id = null
          ws.chairman = null
          ws.chairman_id = null
          ws.reader = null
          ws.reader_id = null
          ws.visitingCongregation = null
          ws.visitingCongregation_id = null
          ws.manualSpeaker = null
          ws.manualTalk = null
          ws.watchTowerStudyTitle = null
        }
      } else {
        const newWs = weekendScheduleRepository.create({
          congregation: { id: congregation_id },
          date,
          isSpecial: true,
          specialName: info.title,
          watchTowerStudyTitle: null,
          chairman: null,
          chairman_id: null,
          reader: null,
          reader_id: null,
          speaker: null,
          speaker_id: null,
          talk: null,
          talk_id: null,
          visitingCongregation: null,
          visitingCongregation_id: null,
          manualSpeaker: null,
          manualTalk: null
        })
        await weekendScheduleRepository.save(newWs)
        schedules.push(newWs)
      }
    }

    const schedulesToKeep: typeof schedules = [];
    for (const ws of schedules) {
      if (ws.isSpecial && !activeSpecialDates.has(ws.date)) {
        const isEmptyPlaceholder = !ws.speaker && !ws.talk && !ws.chairman && !ws.reader &&
          !ws.visitingCongregation && !ws.manualSpeaker && !ws.manualTalk && !ws.watchTowerStudyTitle;

        if (isEmptyPlaceholder) {
          await weekendScheduleRepository.delete(ws.id);
          continue;
        } else {
          ws.isSpecial = false;
          ws.specialName = null;
          await weekendScheduleRepository.save(ws);
          schedulesToKeep.push(ws);
        }
      } else {
        schedulesToKeep.push(ws);
      }
    }
    schedules = schedulesToKeep;

    schedules.sort((a, b) => a.date.localeCompare(b.date))
    const externalTalks = await externalTalkRepository.find({
      where: {
        originCongregation: {
          id: congregation_id
        }
      },
      relations: ["speaker", "talk", "destinationCongregation"]
    })
    const hospitality = await hospitalityAssignmentRepository.find({
      where: {
        weekend: {
          congregation_id
        }
      },
      relations: ["weekend", "group", "group.host", "group.members"]
    })

    const workbookWeeks = await midweekWorkbookWeekRepository.find({
      order: { weekDate: "ASC" }
    });

    const today = moment()

    const mapped = schedules
      .filter(s => isDateMatchingPublicMeetingDay(congregation, s.date))
      .map(s => {
      const date = moment(s.date, "YYYY-MM-DD")
      const month = monthNames[date.month()]
      const externals = filterExternalTalksForWeekend(externalTalks, s.date);
      const assignments = hospitality.filter(assign => moment(assign.weekend.date).isSame(date, "day"))

      const matchingEvent = specialEvents.find(se => {
        const dates = getAffectedWeekendDates(
          se.startDate,
          se.endDate,
          se.affectsWholeWeek,
          resolveMeetingConfigForDate(congregation, se.startDate).dayMeetingPublic
        )
        return dates.includes(s.date)
      })

      return {
        id: s.id,
        date: s.date,
        month,
        isCurrentWeek: isCurrentWeekend(s.date),
        isSpecial: s.isSpecial,
        specialName: s.specialName || matchingEvent?.title,
        specialTheme: matchingEvent?.theme || null,
        specialLocation: matchingEvent?.location || null,
        chairman: s.chairman ? { name: s.chairman.nickname ? s.chairman?.nickname : s.chairman.fullName } : null,
        reader: s.reader ? { name: s.reader.nickname ? s.reader.nickname : s.reader.fullName } : null,
        speaker: s.speaker
          ? {
            name: s.speaker.fullName,
            congregation: s.speaker.originCongregation
              ? normalize(s.speaker.originCongregation.city) === normalize(s.speaker.originCongregation.name)
                ? `${normalize(s.speaker.originCongregation.city)}`
                : `${normalize(s.speaker.originCongregation.name)} - ${normalize(s.speaker.originCongregation.city)}`
              : null,
          }
          : (s.manualSpeaker ? { name: s.manualSpeaker } : null),
        talk: s.talk
          ? { title: s.talk.title, number: s.talk.number }
          : (s.manualTalk ? { title: s.manualTalk } : null),
        watchTowerStudyTitle: (() => {
          if (s.watchTowerStudyTitle) return s.watchTowerStudyTitle;
          const mondayStr = moment(s.date, "YYYY-MM-DD").isoWeekday(1).format("YYYY-MM-DD");
          const matchingWb = workbookWeeks.find(wb => wb.weekDate === mondayStr);
          return matchingWb?.watchtowerStudyTheme || null;
        })(),
        externalTalks: externals.map(ext => ({
          id: ext.id,
          date: ext.date,
          speaker: ext.speaker ? { name: ext.speaker.fullName } : null,
          destinationCongregation: ext.destinationCongregation
            ? {
              id: ext.destinationCongregation.id,
              name: ext.destinationCongregation.name,
              city: ext.destinationCongregation.city,
              dayMeetingPublic: ext.destinationCongregation.dayMeetingPublic,
              hourMeetingPublic: ext.destinationCongregation.hourMeetingPublic
            }
            : null,
          talk: ext.talk
            ? { title: ext.talk.title, number: ext.talk.number }
            : (ext.manualTalk ? { title: ext.manualTalk } : null),
        })),
        hospitality: assignments.map(assign => ({
          eventType: assign.eventType,
          completed: assign.completed,
          group: assign.group?.name,
          host: assign.group?.host?.nickname ? assign.group?.host?.nickname : assign.group?.host?.fullName,
          members: assign.group?.members
            ? assign.group.members.map(m => m.nickname ? m.nickname : m.fullName)
            : []
        }))
      }
    })

    const grouped = mapped.reduce((acc, item) => {
      if (!acc[item.month]) acc[item.month] = []
      acc[item.month].push(item)
      return acc
    }, {} as Record<string, typeof mapped>)
    return res.json(grouped)
  }
}

export default new WeekendScheduleController()
