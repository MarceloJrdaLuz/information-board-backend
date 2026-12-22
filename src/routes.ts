import { Router } from "express"
import { uploadFile, uploadXml } from "./config/multer"
import { is, requirePublisher, verifyCronSecret } from "./middlewares/permissions"

// Controllers
import AccessRequestController from "./controllers/AccessRequestController"
import CategoryController from "./controllers/CategoryController"
import CleaningExceptionController from "./controllers/CleaningExceptionController"
import CleaningGroupController from "./controllers/CleaningGroupController"
import CleaningGroupUnavailabilityController from "./controllers/CleaningGroupUnavailabilityController"
import CleaningScheduleConfigController from "./controllers/CleaningScheduleConfigController"
import CleaningScheduleController from "./controllers/CleaningScheduleController"
import CongregationController from "./controllers/CongregationController"
import CronJobController from "./controllers/CronJobController"
import { DailyMinistryController } from "./controllers/DailyMinistryController"
import DataProcessingAgreementController from "./controllers/DataProcessingAgreement"
import DocumentController from "./controllers/DocumentController"
import EmergencyContactController from "./controllers/EmergencyContactController"
import ExternalTalkController from "./controllers/ExternalTalkController"
import FamilyController from "./controllers/FamilyController"
import FieldServiceExceptionController from "./controllers/FieldServiceExceptionController"
import FieldServiceScheduleController from "./controllers/FieldServiceScheduleController"
import FieldServiceTemplateController from "./controllers/FieldServiceTemplateController"
import FieldServiceTemplateLocationOverrideController from "./controllers/FieldServiceTemplateLocationOverrideController"
import FormDataController from "./controllers/FormDataController"
import GroupController from "./controllers/GroupController"
import HospitalityController from "./controllers/HospitalityController"
import HospitalityGroupController from "./controllers/HospitalityGroupController"
import { MechanicalScheduleController } from "./controllers/MechanicalScheduleController"
import MeetingAssistanceController from "./controllers/MeetingAssistanceController"
import { MidweekScheduleController } from "./controllers/MidweekScheduleController"
import NoticeController from "./controllers/NoticeController"
import NotificationController from "./controllers/NotificationController"
import PasskeyController from "./controllers/PasskeyController"
import PermissionController from "./controllers/PermissionController"
import ProfileController from "./controllers/ProfileController"
import PublicWitnessArrangementController from "./controllers/PublicWitnessArrangementController"
import PublicWitnessScheduleController from "./controllers/PublicWitnessScheduleController"
import PublisherControllers from "./controllers/PublisherControllers"
import PublisherReminderController from "./controllers/PublisherReminderController"
import PushNotificationController from "./controllers/PushNotificationController"
import ReportController from "./controllers/ReportController"
import RoleController from "./controllers/RoleController"
import { ScheduleReminderController } from "./controllers/ScheduleReminderController"
import SpeakerController from "./controllers/SpeakerController"
import SpeakerShareController from "./controllers/SpeakerShareController"
import SpecialEventController from "./controllers/SpecialEventController"
import TalkController from "./controllers/TalkController"
import TermsOfUseController from "./controllers/TermsOfUseController"
import TerritoryController from "./controllers/TerritoryController"
import TerritoryHistoryController from "./controllers/TerritoryHistoryController"
import TotalsReportsController from "./controllers/TotalsReportsController"
import UserController from "./controllers/UserController"
import VercelUsageController from "./controllers/VercelUsageController"
import WeekendScheduleController from "./controllers/WeekendScheduleController"
import { verifyGitHubCron } from "./middlewares/gitHubCronAuth"

const routes = Router()
const midweekController = new MidweekScheduleController()
const mechanicalController = new MechanicalScheduleController()
const scheduleReminderController = new ScheduleReminderController()

/* =========================================================
    ROTAS PÚBLICAS (sem autenticação)
========================================================= */

// Usuário e autenticação
routes.post('/user', UserController.create)
routes.post('/login', UserController.login)
routes.post('/recover-user-information', UserController.recoverUserInformation)
routes.get('/recover-user-information', UserController.recoverUserInformation)
routes.post('/forgot_password', UserController.forgot_password)
routes.post('/reset_password', UserController.reset_password)

// Chaves de Acesso / Passkeys (autenticação pública)
routes.get('/passkey/authentication/options', PasskeyController.getAuthenticationOptions)
routes.post('/passkey/authentication/verify', PasskeyController.verifyAuthentication)

// Congregações (dados públicos)
routes.get('/congregation/:number', CongregationController.getCongregation)

// Programação de hospitalidade (dados públicos)
routes.get('/congregation/:congregation_id/hospitality/weekends', HospitalityController.getWeekends)

// Publicadores (dados públicos)
routes.get('/publishers/congregationNumber/:congregationNumber', PublisherControllers.getPublishersWithCongregatioNumber)

// Anúncios (dados públicos)
routes.get('/notices/:congregation_id', NoticeController.getNotices)

// Serviço de campo (dados públicos)
routes.get("/field-service/schedules/futures/congregation/:congregation_id", FieldServiceScheduleController.getAllFutureSchedules);
// Testemunho público (dados públicos)
routes.get("/publicWitness/schedules/futures/congregation/:congregation_id", PublicWitnessScheduleController.getPublicWitnessScheduleByCongregation);

// Categorias (dados públicos)
routes.get('/categories', CategoryController.getCategories)
routes.get('/category/:category_id', CategoryController.getPermission)

// Discurso de fim de semana (público)
routes.get('/congregation/:congregation_id/weekendSchedules/public', WeekendScheduleController.getPublicSchedules)

// Reunião de meio de semana (público)
routes.get('/congregation/:congregation_id/midweekSchedules/public', midweekController.getPublicSchedules.bind(midweekController))

// Tarefas mecânicas (público)
routes.get('/congregation/:congregation_id/mechanical-schedules/public', mechanicalController.getPublicSchedules.bind(mechanicalController))

// Eventos especiais (dados públicos)
routes.get('/congregation/:congregation_id/special-events/public', SpecialEventController.getPublicEvents)
routes.get('/congregation/number/:number/special-events/public', SpecialEventController.getPublicEventsByNumber)

// Consentimentos (público)
routes.post("/consent/accept", DataProcessingAgreementController.accept)
routes.get("/consent", DataProcessingAgreementController.list)
routes.get("/consent/publisher/:publisher_id", DataProcessingAgreementController.getByPublisher)
routes.get("/consent/check", DataProcessingAgreementController.check)

// Termos de uso (público)
routes.get("/terms/active/:type", TermsOfUseController.getActive)

// Web Push (chave pública)
routes.get('/push/public-key', PushNotificationController.getPublicKey)

/* =========================================================
   🔒 ROTAS PRIVADAS (com autenticação e permissões)
========================================================= */

/* === Usuários === */
routes.post('/add-domain', is(['ADMIN', 'ADMIN_CONGREGATION']), UserController.addUserDomain)
routes.put('/user/roles', is(['ADMIN', 'ADMIN_CONGREGATION']), UserController.updateRoles)
routes.get('/users', is(['ADMIN']), UserController.getUsers)
routes.get('/users/:congregation_id', is(['ADMIN', 'ADMIN_CONGREGATION', 'PUBLISHERS_MANAGER']), UserController.getUsersByCongregation)
routes.delete('/users/:user_id/congregation/:congregation_id', is(['ADMIN', 'ADMIN_CONGREGATION']), UserController.revokeCongregationAccess)
routes.patch('/users/:user_id/link-publisher', is(['ADMIN_CONGREGATION']), UserController.linkPublisherToUser)

/* === Chaves de Acesso / Passkeys (área autenticada) === */
routes.get('/passkey/registration/options', PasskeyController.getRegistrationOptions)
routes.post('/passkey/registration/verify', PasskeyController.verifyRegistration)
routes.get('/passkey/list', PasskeyController.listUserPasskeys)
routes.delete('/passkey/:id', PasskeyController.deletePasskey)

/* === Solicitações de Acesso ao Domínio === */
routes.post('/access-requests', AccessRequestController.create)
routes.get('/access-requests/my', AccessRequestController.getMyRequests)
routes.delete('/access-requests/my/:id', AccessRequestController.cancelMyRequest)
routes.delete('/access-requests/my/:request_id', AccessRequestController.cancelMyRequest)
routes.get('/access-requests/congregation/:congregation_id', is(['ADMIN', 'ADMIN_CONGREGATION']), AccessRequestController.listByCongregation)
routes.patch('/access-requests/:id/approve', is(['ADMIN', 'ADMIN_CONGREGATION']), AccessRequestController.approve)
routes.patch('/access-requests/:id/reject', is(['ADMIN', 'ADMIN_CONGREGATION']), AccessRequestController.reject)
routes.patch('/access-requests/:request_id/approve', is(['ADMIN', 'ADMIN_CONGREGATION']), AccessRequestController.approve)
routes.patch('/access-requests/:request_id/reject', is(['ADMIN', 'ADMIN_CONGREGATION']), AccessRequestController.reject)
routes.patch('/access-requests/congregation/:congregation_id/:request_id/approve', is(['ADMIN', 'ADMIN_CONGREGATION']), AccessRequestController.approve)
routes.patch('/access-requests/congregation/:congregation_id/:request_id/reject', is(['ADMIN', 'ADMIN_CONGREGATION']), AccessRequestController.reject)

/* === Publicadores === */
routes.get('/publishers/congregationId/:congregation_id', is(['ADMIN', 'ADMIN_CONGREGATION', 'PUBLISHERS_MANAGER', 'PUBLISHERS_VIEWER', 'REPORTS_MANAGER']), PublisherControllers.getPublishers)
routes.get('/publisher/:publisher_id/assignment', PublisherControllers.getAssignmentPublisher)
routes.get('/publisher/:publisher_id', is(['ADMIN_CONGREGATION', 'PUBLISHERS_MANAGER']), PublisherControllers.getPublisher)
routes.post('/publisher', is(['ADMIN_CONGREGATION', 'PUBLISHERS_MANAGER']), PublisherControllers.create)
routes.delete('/publisher/:publisher_id', is(['ADMIN_CONGREGATION', 'PUBLISHERS_MANAGER']), PublisherControllers.delete)
routes.put('/publisher/:publisher_id', is(['ADMIN_CONGREGATION', 'PUBLISHERS_MANAGER']), PublisherControllers.update)
routes.patch('/publisher/:publisher_id/unlink-publisher', is(['ADMIN_CONGREGATION']), PublisherControllers.unlinkPublisherFromUser)
routes.put('/publishers/transfer-congregation', is(['ADMIN_CONGREGATION']), PublisherControllers.transferPublishers)
routes.get('/congregations/:congregation_id/auxiliary-pioneers', is(['ADMIN', 'ADMIN_CONGREGATION', 'REPORTS_MANAGER', 'PUBLISHERS_MANAGER', 'PUBLISHERS_VIEWER']), PublisherControllers.getAuxiliaryPioneersByMonth)
routes.post('/congregations/:congregation_id/auxiliary-pioneers', is(['ADMIN', 'ADMIN_CONGREGATION', 'REPORTS_MANAGER', 'PUBLISHERS_MANAGER']), PublisherControllers.setAuxiliaryPioneersByMonth)

/* === Lembretes pessoais === */
routes.post("/reminders/publishers/:publisher_id", requirePublisher(), PublisherReminderController.create)
routes.post("/reminders/:reminder_id/complete", requirePublisher(), PublisherReminderController.complete)
routes.patch("/reminders/:reminder_id", requirePublisher(), PublisherReminderController.update)
routes.delete("/reminders/:reminder_id", requirePublisher(), PublisherReminderController.delete)
routes.get("/reminders/:reminder_id", requirePublisher(), PublisherReminderController.getOne)
routes.get("/reminders/publishers/:publisher_id", requirePublisher(), PublisherReminderController.getActive)
routes.get("/reminders/publishers/:publisher_id/all", requirePublisher(), PublisherReminderController.getAll)

/* === Notificações Push === */
routes.post("/push/subscribe", PushNotificationController.subscribe)
routes.post("/push/unsubscribe", PushNotificationController.unsubscribe)
routes.get("/push/status", PushNotificationController.getStatus)
routes.post("/push/test", PushNotificationController.testNotification)

/* === Histórico de Notificações === */
routes.get("/notifications", NotificationController.list)
routes.get("/notifications/unread-count", NotificationController.getUnreadCount)
routes.patch("/notifications/read-all", NotificationController.markAllAsRead)
routes.patch("/notifications/:notification_id/read", NotificationController.markAsRead)


/* === Contatos de emergência === */
routes.get('/emergencyContacts/:congregation_id', is(['ADMIN_CONGREGATION', 'PUBLISHERS_MANAGER', 'PUBLISHERS_VIEWER']), EmergencyContactController.listByCongregation)
routes.get('/emergencyContact/:emergencyContact_id', is(['ADMIN_CONGREGATION', 'PUBLISHERS_MANAGER', 'PUBLISHERS_VIEWER']), EmergencyContactController.getEmergencyContact)
routes.post('/emergencyContact', is(['ADMIN_CONGREGATION', 'PUBLISHERS_MANAGER']), EmergencyContactController.create)
routes.put('/emergencyContact/:emergencyContact_id', is(['ADMIN_CONGREGATION', 'PUBLISHERS_MANAGER']), EmergencyContactController.update)
routes.delete('/emergencyContact/:emergencyContact_id', is(['ADMIN_CONGREGATION', 'PUBLISHERS_MANAGER']), EmergencyContactController.delete)

/* === Congregações === */
routes.post('/congregation', is(['ADMIN']), uploadFile.single('image'), CongregationController.create)
routes.delete('/congregation/:id', is(['ADMIN']), CongregationController.delete)
routes.get('/congregations', is(['ADMIN', 'ADMIN_CONGREGATION']), CongregationController.list)
routes.get('/congregations/system', CongregationController.listSystemCongregations)
routes.get('/congregations/toTransfer', is(['ADMIN_CONGREGATION']), CongregationController.getCongregationSystemToTransferPublisher)
routes.put('/congregation/:congregation_id', is(['ADMIN', 'ADMIN_CONGREGATION']), CongregationController.update)
routes.post('/congregation/:congregation_id/speakerCoordinator/:publisher_id', is(['ADMIN_CONGREGATION']), CongregationController.addAndUpdateSpeakerCoordinator)
routes.post('/congregation/:congregation_id/watchtowerConductor/:publisher_id', is(['ADMIN_CONGREGATION']), CongregationController.addAndUpdateWatchtowerConductor)
routes.put('/congregation/:congregation_id/photo', is(['ADMIN', 'ADMIN_CONGREGATION']), uploadFile.single('image'), CongregationController.uploadCongregationPhoto)
routes.get('/congregation/:congregation_id/meeting-schedule-history', is(['ADMIN', 'ADMIN_CONGREGATION']), CongregationController.listMeetingScheduleHistory)
routes.post('/congregation/:congregation_id/meeting-schedule-history', is(['ADMIN', 'ADMIN_CONGREGATION']), CongregationController.upsertMeetingScheduleHistory)
routes.delete('/congregation/:congregation_id/meeting-schedule-history/:history_id', is(['ADMIN', 'ADMIN_CONGREGATION']), CongregationController.deleteMeetingScheduleHistory)

/* === Congregações auxiliares === */
routes.get('/auxiliaryCongregations', is(['ADMIN_CONGREGATION', 'TALK_MANAGER']), CongregationController.getAuxiliaryCongregations)
routes.post('/auxiliaryCongregations', is(['ADMIN_CONGREGATION', 'TALK_MANAGER']), CongregationController.createAuxiliaryCongregation)
routes.patch('/auxiliaryCongregation/:congregation_id', is(['ADMIN_CONGREGATION', 'TALK_MANAGER'], { skipCongregationCheck: true }), CongregationController.updateAuxiliaryCongregation)
routes.delete('/auxiliaryCongregation/:congregation_id', is(['ADMIN_CONGREGATION', 'TALK_MANAGER'], { skipCongregationCheck: true }), CongregationController.deleteAuxiliaryCongregation)

/* === Grupos de hospitalidade === */
routes.get('/congregation/:congregation_id/hospitalityGroups', is(['ADMIN_CONGREGATION', "TALK_MANAGER"]), HospitalityGroupController.getHospitalityGroups)
routes.get('/hospitalityGroup/:hospitalityGroup_id', is(['ADMIN_CONGREGATION', "TALK_MANAGER"]), HospitalityGroupController.getHospitalityGroup)
routes.post('/congregation/:congregation_id/hospitalityGroup', is(['ADMIN_CONGREGATION', "TALK_MANAGER"]), HospitalityGroupController.create)
routes.patch('/hospitalityGroup/:hospitalityGroup_id', is(['ADMIN_CONGREGATION', "TALK_MANAGER"]), HospitalityGroupController.update)
routes.patch('/congregation/:congregation_id/groups/reorder', is(['ADMIN_CONGREGATION', "TALK_MANAGER"]), HospitalityGroupController.reorderGroups)
routes.patch('/congregation/:congregation_id/hospitalityGroups/reorder', is(['ADMIN_CONGREGATION', "TALK_MANAGER"]), HospitalityGroupController.reorderGroups)
routes.post('/congregation/:congregation_id/hospitalityGroups/sync-field-groups', is(['ADMIN_CONGREGATION', "TALK_MANAGER"]), HospitalityGroupController.toggleUseFieldGroups)
routes.delete('/hospitalityGroup/:hospitalityGroup_id', is(['ADMIN_CONGREGATION', "TALK_MANAGER"]), HospitalityGroupController.delete)

/* === Categorias === */
routes.post('/category', is(['ADMIN']), CategoryController.create)
routes.put('/category/:category_id', is(['ADMIN']), CategoryController.update)

/* === Limpeza configurações === */
routes.post("/cleaning/schedule-config/congregation/:congregation_id", is(['ADMIN_CONGREGATION', 'CLEANING_MANAGER']), CleaningScheduleConfigController.create);
routes.get("/cleaning/schedule-config/congregation/:congregation_id", is(['ADMIN_CONGREGATION', 'CLEANING_MANAGER']), CleaningScheduleConfigController.getByCongregation);
routes.patch("/cleaning/schedule-config/:config_id", is(['ADMIN_CONGREGATION', 'CLEANING_MANAGER']), CleaningScheduleConfigController.update);
routes.get("/cleaning/schedule-config/:config_id", is(['ADMIN_CONGREGATION', 'CLEANING_MANAGER']), CleaningScheduleConfigController.getOne);
routes.delete("/cleaning/schedule-config/:config_id", is(['ADMIN_CONGREGATION', 'CLEANING_MANAGER']), CleaningScheduleConfigController.delete);

/* === Grupos de Limpeza === */
routes.post("/cleaning/groups/congregation/:congregation_id", is(['ADMIN_CONGREGATION', 'CLEANING_MANAGER']), CleaningGroupController.create);
routes.get("/cleaning/groups/congregation/:congregation_id", is(['ADMIN_CONGREGATION', 'CLEANING_MANAGER']), CleaningGroupController.getGroups);
routes.patch("/cleaning/groups/congregation/:congregation_id/reorder", is(['ADMIN_CONGREGATION', 'CLEANING_MANAGER']), CleaningGroupController.reorderGroups);
routes.post("/cleaning/groups/congregation/:congregation_id/sync-field-groups", is(['ADMIN_CONGREGATION', 'CLEANING_MANAGER']), CleaningGroupController.toggleUseFieldGroups);
routes.get("/cleaning/groups/:group_id", is(['ADMIN_CONGREGATION', 'CLEANING_MANAGER']), CleaningGroupController.getGroup);
routes.patch("/cleaning/groups/:group_id", is(['ADMIN_CONGREGATION', 'CLEANING_MANAGER']), CleaningGroupController.update);
routes.delete("/cleaning/groups/:group_id", is(['ADMIN_CONGREGATION', 'CLEANING_MANAGER']), CleaningGroupController.delete);
routes.delete("/cleaning/groups/:groupId", is(['ADMIN_CONGREGATION', 'CLEANING_MANAGER']), CleaningGroupController.delete);

/* === Exceções de Limpeza === */
routes.post("/cleaning-exception/congregation/:congregation_id", is(['ADMIN_CONGREGATION', 'CLEANING_MANAGER']), CleaningExceptionController.create);
routes.get("/cleaning-exception/congregation/:congregation_id", is(['ADMIN_CONGREGATION', 'CLEANING_MANAGER']), CleaningExceptionController.getByCongregation);
routes.get("/cleaning-exception/:group_id", is(['ADMIN_CONGREGATION', 'CLEANING_MANAGER']), CleaningExceptionController.getOne);
routes.patch("/cleaning-exception/:group_id", is(['ADMIN_CONGREGATION', 'CLEANING_MANAGER']), CleaningExceptionController.update);
routes.delete("/cleaning-exception/:groupId", is(['ADMIN_CONGREGATION', 'CLEANING_MANAGER']), CleaningExceptionController.delete);

/* === Gerar programação de limpeza === */
routes.post("/cleaning/generate-schedule/congregation/:congregation_id", is(['ADMIN_CONGREGATION', 'CLEANING_MANAGER']), CleaningScheduleController.generate);
routes.get("/cleaning/schedule/congregation/:congregation_id", CleaningScheduleController.getFutureSchedules);
routes.patch("/cleaning/schedule/:id", is(['ADMIN_CONGREGATION', 'CLEANING_MANAGER']), CleaningScheduleController.updateGroup);
routes.delete("/cleaning/schedule/:id", is(['ADMIN_CONGREGATION', 'CLEANING_MANAGER']), CleaningScheduleController.delete);

/* === Indisponibilidades de Grupos de Limpeza === */
routes.post("/cleaning/group-unavailabilities/congregation/:congregation_id", is(['ADMIN_CONGREGATION', 'CLEANING_MANAGER']), CleaningGroupUnavailabilityController.create);
routes.get("/cleaning/group-unavailabilities/congregation/:congregation_id", is(['ADMIN_CONGREGATION', 'CLEANING_MANAGER']), CleaningGroupUnavailabilityController.getByCongregation);
routes.delete("/cleaning/group-unavailabilities/:id", is(['ADMIN_CONGREGATION', 'CLEANING_MANAGER']), CleaningGroupUnavailabilityController.delete);

/* === Famílias === */

routes.post("/families/congregation/:congregation_id", is(['ADMIN_CONGREGATION', 'PUBLISHER_MANAGER']), FamilyController.create);
routes.get("/families/congregation/:congregation_id", is(['ADMIN_CONGREGATION', 'PUBLISHER_MANAGER']), FamilyController.getFamilies);
routes.get("/families/:family_id", is(['ADMIN_CONGREGATION', 'PUBLISHER_MANAGER']), FamilyController.getFamily);
routes.patch("/families/:family_id", is(['ADMIN_CONGREGATION', 'PUBLISHER_MANAGER']), FamilyController.update);
routes.delete("/families/:family_id", is(['ADMIN_CONGREGATION', 'PUBLISHER_MANAGER']), FamilyController.delete);

/* === Documentos === */
routes.post('/new-document', is(['ADMIN_CONGREGATION', 'DOCUMENTS_MANAGER']), uploadFile.single('file'), DocumentController.create)
routes.get('/documents-congregation/:congregation_id', DocumentController.filter)
routes.delete('/document/:document_id', is(['ADMIN_CONGREGATION', 'DOCUMENTS_MANAGER']), DocumentController.delete)

/* === Perfis === */
routes.post('/profile/:user_id', uploadFile.single('avatar'), ProfileController.create)
routes.put('/profile/:profile_id', uploadFile.single('avatar'), ProfileController.update)
routes.delete('/profile/:id', ProfileController.delete)

/* === Territórios === */
routes.get('/territories/:congregation_id', is(['ADMIN_CONGREGATION', 'TERRITORIES_MANAGER', 'TERRITORIES_VIEWER']), TerritoryController.getTerritories)
routes.get('/territory/:territory_id', is(['ADMIN_CONGREGATION', 'TERRITORIES_MANAGER', 'TERRITORIES_VIEWER']), TerritoryController.getTerritory)
routes.post('/territory/:congregation_id', is(['ADMIN_CONGREGATION', 'TERRITORIES_MANAGER']), uploadFile.single('territory_image'), TerritoryController.create)
routes.put('/territory/:territory_id', is(['ADMIN_CONGREGATION', 'TERRITORIES_MANAGER']), uploadFile.single('territory_image'), TerritoryController.update)
routes.delete('/territory/:territory_id', is(['ADMIN_CONGREGATION', 'TERRITORIES_MANAGER']), TerritoryController.delete)

/* === Histórico de territórios === */
routes.get('/territoriesHistory/:congregation_id', TerritoryHistoryController.getTerritoriesHistory)
routes.get('/territoryHistory/:territory_id', is(['ADMIN_CONGREGATION', 'TERRITORIES_MANAGER']), TerritoryHistoryController.getTerritoryHistory)
routes.post('/territoryHistory/:territory_id', is(['ADMIN_CONGREGATION', 'TERRITORIES_MANAGER']), TerritoryHistoryController.create)
routes.put('/territoryHistory/:territoryHistory_id', is(['ADMIN_CONGREGATION', 'TERRITORIES_MANAGER']), TerritoryHistoryController.update)
routes.delete('/territoryHistory/:territoryHistory_id', is(['ADMIN_CONGREGATION', 'TERRITORIES_MANAGER']), TerritoryHistoryController.delete)

/* === Funções e permissões === */
routes.post('/role', is(['ADMIN']), RoleController.create)
routes.get('/roles', is(['ADMIN', 'ADMIN_CONGREGATION']), RoleController.getRoles)
routes.get('/role/:role_id', is(['ADMIN']), RoleController.getRole)
routes.delete('/role/:role_id', is(['ADMIN']), RoleController.delete)
routes.put('/role/:role_id', is(['ADMIN']), RoleController.update)

routes.post('/permission', is(['ADMIN']), PermissionController.create)
routes.put('/permission/:permission_id', is(['ADMIN']), PermissionController.update)
routes.delete('/permission/:permission_id', is(['ADMIN']), PermissionController.delete)
routes.get('/permission', is(['ADMIN']), PermissionController.getPermissions)
routes.get('/permission/:permission_id', is(['ADMIN']), PermissionController.getPermission)

/* === Anúncios === */
routes.post('/notice/:congregation_id', is(['ADMIN_CONGREGATION', 'NOTICES_MANAGER']), NoticeController.create)
routes.get('/notice/:notice_id', is(['ADMIN_CONGREGATION', 'NOTICES_MANAGER']), NoticeController.getNotice)
routes.delete('/notice/:notice_id', is(['ADMIN_CONGREGATION', 'NOTICES_MANAGER']), NoticeController.delete)
routes.put('/notice/:notice_id', is(['ADMIN_CONGREGATION', 'NOTICES_MANAGER']), NoticeController.update)

/* === Relatórios === */
routes.put('/report', is(['ADMIN_CONGREGATION', 'REPORTS_MANAGER']), ReportController.updatePrivilege)
routes.post('/reportManually', is(['ADMIN_CONGREGATION', 'REPORTS_MANAGER']), ReportController.createReportManually)
routes.delete('/report/:report_id', is(['ADMIN_CONGREGATION', 'REPORTS_MANAGER']), ReportController.deleteReport)
routes.post('/report/totals/:congregation_id', is(['ADMIN_CONGREGATION', 'REPORTS_MANAGER']), TotalsReportsController.create)
routes.get('/report/totals/:congregation_id', is(['ADMIN_CONGREGATION', 'REPORTS_MANAGER']), TotalsReportsController.get)
routes.post('/report', ReportController.create)
routes.get('/report/status/:congregation_number', ReportController.getReportStatus)
routes.get('/reports/:congregationId', is(['ADMIN_CONGREGATION', 'REPORTS_MANAGER', 'REPORTS_VIEWER']), ReportController.getReports)
routes.get('/myReports', requirePublisher(), ReportController.getMyReports)

/* === Diário de Campo / Meu Ministério (Pessoal do Publicador) === */
const dailyMinistryController = new DailyMinistryController()
routes.get('/daily-ministry/activities', requirePublisher(), dailyMinistryController.getMonthActivities)
routes.post('/daily-ministry/activities', requirePublisher(), dailyMinistryController.createActivity)
routes.put('/daily-ministry/activities/:activity_id', requirePublisher(), dailyMinistryController.updateActivity)
routes.delete('/daily-ministry/activities/:activity_id', requirePublisher(), dailyMinistryController.deleteActivity)

routes.get('/daily-ministry/students', requirePublisher(), dailyMinistryController.getStudents)
routes.post('/daily-ministry/students', requirePublisher(), dailyMinistryController.createStudent)
routes.put('/daily-ministry/students/:student_id', requirePublisher(), dailyMinistryController.updateStudent)
routes.delete('/daily-ministry/students/:student_id', requirePublisher(), dailyMinistryController.deleteStudent)

routes.post('/daily-ministry/submit-report', requirePublisher(), dailyMinistryController.submitMonthReport)

/* === Grupos === */
routes.post('/group/:group_id/add-publishers', is(['ADMIN_CONGREGATION', 'GROUPS_MANAGER']), GroupController.addPublishersGroup)
routes.delete('/group/:group_id/remove-publishers', is(['ADMIN_CONGREGATION', 'GROUPS_MANAGER']), GroupController.removePublishersGroup)
routes.delete('/group/:group_id', is(['ADMIN_CONGREGATION', 'GROUPS_MANAGER']), GroupController.delete)
routes.post('/group', is(['ADMIN_CONGREGATION', 'GROUPS_MANAGER']), GroupController.create)
routes.get('/groups/:congregation_id', is(['ADMIN_CONGREGATION', 'GROUPS_MANAGER', 'GROUPS_VIEWER']), GroupController.getGroups)
routes.patch('/groups/:congregation_id/reorder', is(['ADMIN_CONGREGATION', 'GROUPS_MANAGER']), GroupController.reorderGroups)
routes.put('/group/:group_id/change-groupOverseer', is(['ADMIN_CONGREGATION', 'GROUPS_MANAGER']), GroupController.updateGroupOverseer)

/* === Assistência nas reuniões === */
routes.post('/assistance/:congregation_id', is(['ADMIN_CONGREGATION', 'ASSISTANCE_MANAGER']), MeetingAssistanceController.create)
routes.get('/assistance/:congregation_id', is(['ADMIN_CONGREGATION', 'ASSISTANCE_MANAGER', 'ASSISTANCE_VIEWER']), MeetingAssistanceController.getAssistance)

/* === Discursos === */
routes.post('/talk', is(['ADMIN']), TalkController.create)
routes.post('/talks', is(['ADMIN']), TalkController.importFromData)
routes.patch('/talk/:talk_id', is(['ADMIN']), TalkController.update)
routes.delete('/talk/:talk_id', is(['ADMIN']), TalkController.delete)
routes.get('/talk/:talk_id', is(['ADMIN', 'ADMIN_CONGREGATION', 'TALK_MANAGER']), TalkController.getTalk)
routes.get('/talks', is(['ADMIN', 'ADMIN_CONGREGATION', 'TALK_MANAGER']), TalkController.getTalks)

/* === Programação de fim de semana === */
routes.get('/congregation/:congregation_id/weekendSchedules', is(['ADMIN_CONGREGATION', 'TALK_MANAGER']), WeekendScheduleController.getSchedules)
routes.get('/weekendSchedule/:weekendSchedule_id', is(['ADMIN_CONGREGATION', 'TALK_MANAGER']), WeekendScheduleController.getSchedule)
routes.post('/congregation/:congregation_id/weekendSchedule', is(['ADMIN_CONGREGATION', 'TALK_MANAGER']), WeekendScheduleController.create)
routes.patch('/weekendSchedule', is(['ADMIN_CONGREGATION', 'TALK_MANAGER']), WeekendScheduleController.update)
routes.delete('/weekendSchedule/:weekendSchedule_id', is(['ADMIN_CONGREGATION', 'TALK_MANAGER']), WeekendScheduleController.delete)

/* === Hospitalidade === */
routes.post("/congregation/:congregation_id/hospitality/weekends", is(["ADMIN_CONGREGATION", "TALK_MANAGER"]), HospitalityController.createOrUpdateBatch)
routes.patch("/assignment/:assignment_id/status", is(["ADMIN_CONGREGATION", "TALK_MANAGER"]), HospitalityController.updateAssignmentStatus)
routes.delete("/assignment/:assignment_id", is(["ADMIN_CONGREGATION", "TALK_MANAGER"]), HospitalityController.deleteAssignment)
routes.delete("/weekend/:weekend_id", is(["ADMIN_CONGREGATION", "TALK_MANAGER"]), HospitalityController.deleteWeekend)

/* === Discursos externos === */
routes.post('/congregation/:congregation_id/externalTalks', is(['ADMIN_CONGREGATION', "TALK_MANAGER"]), ExternalTalkController.create)
routes.get('/congregation/:congregation_id/externalTalks/', is(['ADMIN_CONGREGATION', "TALK_MANAGER"]), ExternalTalkController.getExternalTalks)
routes.get('/congregation/:congregation_id/externalTalks/period', is(['ADMIN_CONGREGATION', "TALK_MANAGER"]), ExternalTalkController.getExternalTalksByPeriod)
routes.patch('/externalTalk/:externalTalk_id', is(['ADMIN_CONGREGATION', "TALK_MANAGER"]), ExternalTalkController.update)
routes.patch('/externalTalk/:externalTalk_id/status', is(['ADMIN_CONGREGATION', "TALK_MANAGER"]), ExternalTalkController.updateStatus)
routes.delete('/externalTalk/:externalTalk_id', is(['ADMIN_CONGREGATION', "TALK_MANAGER"]), ExternalTalkController.delete)

/* === Oradores === */
routes.get('/speakers', is(['ADMIN_CONGREGATION', "TALK_MANAGER"]), SpeakerController.getSpeakers)
routes.get('/my-congregation/speakers', is(['ADMIN_CONGREGATION', "TALK_MANAGER"]), SpeakerController.getPublishersSpeaker)
routes.get('/speaker/:speaker_id', is(['ADMIN_CONGREGATION', "TALK_MANAGER"]), SpeakerController.getSpeaker)
routes.post('/speaker', is(['ADMIN_CONGREGATION', "TALK_MANAGER"]), SpeakerController.create)
routes.patch('/speaker/:speaker_id', is(['ADMIN_CONGREGATION', "TALK_MANAGER"]), SpeakerController.update)
routes.delete('/speaker/:speaker_id', is(['ADMIN_CONGREGATION', "TALK_MANAGER"]), SpeakerController.delete)

/* === Compartilhamento de Oradores entre Congregações === */
routes.post('/speakers/share/generate', is(['ADMIN_CONGREGATION', "TALK_MANAGER"]), SpeakerShareController.generateToken)
routes.get('/speakers/share/preview/:token', is(['ADMIN_CONGREGATION', "TALK_MANAGER"]), SpeakerShareController.previewByToken)
routes.post('/speakers/share/import', is(['ADMIN_CONGREGATION', "TALK_MANAGER"]), SpeakerShareController.importByToken)

/* === Field Service Templates === */

routes.post("/field-service/templates/congregation/:congregation_id", is(["ADMIN_CONGREGATION", "FIELD_SERVICE_MANAGER"]), FieldServiceTemplateController.create);
routes.get("/field-service/templates/congregation/:congregation_id", is(["ADMIN_CONGREGATION", "FIELD_SERVICE_MANAGER"]), FieldServiceTemplateController.getByCongregation);
routes.get("/field-service/templates/:template_id", is(["ADMIN_CONGREGATION", "FIELD_SERVICE_MANAGER"]), FieldServiceTemplateController.getOne);
routes.patch("/field-service/templates/:template_id", is(["ADMIN_CONGREGATION", "FIELD_SERVICE_MANAGER"]), FieldServiceTemplateController.update);
routes.delete("/field-service/templates/:template_id", is(["ADMIN_CONGREGATION", "FIELD_SERVICE_MANAGER"]), FieldServiceTemplateController.delete);

routes.post("/field-service/templates/:template_id/location-overrides", is(["ADMIN_CONGREGATION", "FIELD_SERVICE_MANAGER"]), FieldServiceTemplateLocationOverrideController.upsert);
/* === Field Service Schedules === */

routes.post("/field-service/templates/:template_id/schedules", is(["ADMIN_CONGREGATION", "FIELD_SERVICE_MANAGER"]), FieldServiceScheduleController.create);
routes.post("/field-service/templates/:template_id/generate-schedules", is(["ADMIN_CONGREGATION", "FIELD_SERVICE_MANAGER"]), FieldServiceScheduleController.generateByPeriod);

routes.get("/field-service/templates/:template_id/schedules", is(["ADMIN_CONGREGATION", "FIELD_SERVICE_MANAGER"]), FieldServiceScheduleController.getByTemplate);
routes.get("/field-service/schedules/congregation/:congregation_id", is(["ADMIN_CONGREGATION", "FIELD_SERVICE_MANAGER"]), FieldServiceScheduleController.getByCongregation);
routes.get("/field-service/schedules/pdf/congregation/:congregation_id", is(["ADMIN_CONGREGATION", "FIELD_SERVICE_MANAGER"]), FieldServiceScheduleController.pdf);
routes.get("/field-service/schedules/:schedule_id", is(["ADMIN_CONGREGATION", "FIELD_SERVICE_MANAGER"]), FieldServiceScheduleController.getOne);
routes.patch("/field-service/schedules/:schedule_id", is(["ADMIN_CONGREGATION", "FIELD_SERVICE_MANAGER"]), FieldServiceScheduleController.update)
routes.delete("/field-service/schedules/:schedule_id", is(["ADMIN_CONGREGATION", "FIELD_SERVICE_MANAGER"]), FieldServiceScheduleController.delete);

/* === Field Service Exceptions === */

routes.post("/field-service/exceptions/congregation/:congregation_id", is(["ADMIN_CONGREGATION", "FIELD_SERVICE_MANAGER"]), FieldServiceExceptionController.create);
routes.get("/field-service/exceptions/congregation/:congregation_id", is(["ADMIN_CONGREGATION", "FIELD_SERVICE_MANAGER"]), FieldServiceExceptionController.getByCongregation);
routes.get("/field-service/exceptions/:exception_id", is(["ADMIN_CONGREGATION", "FIELD_SERVICE_MANAGER"]), FieldServiceExceptionController.getOne);
routes.patch("/field-service/exceptions/:exception_id", is(["ADMIN_CONGREGATION", "FIELD_SERVICE_MANAGER"]), FieldServiceExceptionController.update);
routes.delete("/field-service/exceptions/:exception_id", is(["ADMIN_CONGREGATION", "FIELD_SERVICE_MANAGER"]), FieldServiceExceptionController.delete);

/* === Public Witness Arrangements === */

routes.post("/public-witness/arrangements/congregation/:congregation_id", is(["ADMIN_CONGREGATION", "PUBLIC_WITNESS_MANAGER"]), PublicWitnessArrangementController.create)
routes.get("/public-witness/arrangements/congregation/:congregation_id", is(["ADMIN_CONGREGATION", "PUBLIC_WITNESS_MANAGER"]), PublicWitnessArrangementController.getByCongregation)
routes.get("/public-witness/arrangements/:arrangement_id", is(["ADMIN_CONGREGATION", "PUBLIC_WITNESS_MANAGER"]), PublicWitnessArrangementController.getOne)
routes.patch("/public-witness/arrangements/:arrangement_id", is(["ADMIN_CONGREGATION", "PUBLIC_WITNESS_MANAGER"]), PublicWitnessArrangementController.update)
routes.patch("/public-witness/arrangements/:arrangement_id/publishers", is(["ADMIN_CONGREGATION", "PUBLIC_WITNESS_MANAGER"]), PublicWitnessArrangementController.updateArrangementPublishers)
routes.patch("/public-witness/arrangements/:arrangement_id/slot-preferences", is(["ADMIN_CONGREGATION", "PUBLIC_WITNESS_MANAGER"]), PublicWitnessArrangementController.updateSlotPreferences)
routes.delete("/public-witness/arrangements/:arrangement_id", is(["ADMIN_CONGREGATION", "PUBLIC_WITNESS_MANAGER"]), PublicWitnessArrangementController.delete)

/* === Public Witness Schedules === */
routes.post("/public-witness/arrangements/:arrangement_id/schedules", is(["ADMIN_CONGREGATION", "PUBLIC_WITNESS_MANAGER"]), PublicWitnessScheduleController.createMultiple)
routes.post("/public-witness/arrangements/:arrangement_id/generate-schedules", is(["ADMIN_CONGREGATION", "PUBLIC_WITNESS_MANAGER"]), PublicWitnessScheduleController.generate)
routes.get("/public-witness/arrangements/:arrangement_id/schedules", is(["ADMIN_CONGREGATION", "PUBLIC_WITNESS_MANAGER"]), PublicWitnessScheduleController.getByDateRange)
routes.get("/public-witness/schedules/pdf/congregation/:congregation_id", is(["ADMIN_CONGREGATION", "PUBLIC_WITNESS_MANAGER"]), PublicWitnessScheduleController.getPdfByCongregation)
routes.get("/public-witness/schedules/congregation/:congregation_id/history", is(["ADMIN_CONGREGATION", "PUBLIC_WITNESS_MANAGER"]), PublicWitnessScheduleController.getAssignmentsHistory)



/* === Termos de uso (administração) === */
routes.post("/terms", is(['ADMIN']), TermsOfUseController.create)
routes.get("/terms", is(['ADMIN']), TermsOfUseController.list)
routes.delete("/terms/:term_id", is(['ADMIN']), TermsOfUseController.delete)

/* === Consentimentos LGPD (administração) === */
routes.get("/consent/congregation/:congregation_id", is(['ADMIN_CONGREGATION']), DataProcessingAgreementController.getByCongregation)

/* === Formulários === */
routes.get('/form-data', is(['ADMIN_CONGREGATION', 'PUBLISHERS_MANAGER', 'TALK_MANAGER']), FormDataController.getFormData)

/* === Eventos Especiais === */
routes.get(
    '/congregation/:congregation_id/special-events',
    is(['ADMIN', 'ADMIN_CONGREGATION', 'MIDWEEK_MANAGER', 'TALK_MANAGER', 'CLEANING_MANAGER', 'FIELD_SERVICE_MANAGER', 'PUBLIC_WITNESS_MANAGER', 'VIEWER']),
    SpecialEventController.list
)
routes.post(
    '/congregation/:congregation_id/special-events',
    is(['ADMIN', 'ADMIN_CONGREGATION', 'MIDWEEK_MANAGER', 'TALK_MANAGER', 'CLEANING_MANAGER', 'FIELD_SERVICE_MANAGER', 'PUBLIC_WITNESS_MANAGER']),
    SpecialEventController.create
)
routes.put(
    '/special-events/:id',
    is(['ADMIN', 'ADMIN_CONGREGATION', 'MIDWEEK_MANAGER', 'TALK_MANAGER', 'CLEANING_MANAGER', 'FIELD_SERVICE_MANAGER', 'PUBLIC_WITNESS_MANAGER']),
    SpecialEventController.update
)
routes.delete(
    '/special-events/:id',
    is(['ADMIN', 'ADMIN_CONGREGATION', 'MIDWEEK_MANAGER', 'TALK_MANAGER', 'CLEANING_MANAGER', 'FIELD_SERVICE_MANAGER', 'PUBLIC_WITNESS_MANAGER']),
    SpecialEventController.delete
)

/* === Lembretes e Responsáveis de Programações === */
routes.get(
    "/schedule-reminders/config/congregation/:congregation_id",
    is(['ADMIN', 'ADMIN_CONGREGATION', 'MIDWEEK_MANAGER', 'TALK_MANAGER', 'CLEANING_MANAGER', 'FIELD_SERVICE_MANAGER', 'PUBLIC_WITNESS_MANAGER']),
    scheduleReminderController.getConfig
)
routes.put(
    "/schedule-reminders/config/congregation/:congregation_id",
    is(['ADMIN', 'ADMIN_CONGREGATION']),
    scheduleReminderController.updateConfig
)
routes.get(
    "/schedule-reminders/responsibles/congregation/:congregation_id",
    is(['ADMIN', 'ADMIN_CONGREGATION']),
    scheduleReminderController.getResponsibles
)
routes.post(
    "/schedule-reminders/responsibles/congregation/:congregation_id",
    is(['ADMIN', 'ADMIN_CONGREGATION']),
    scheduleReminderController.updateResponsibles
)
routes.get(
    "/schedule-reminders/alerts/congregation/:congregation_id",
    is(['ADMIN', 'ADMIN_CONGREGATION', 'MIDWEEK_MANAGER', 'TALK_MANAGER', 'CLEANING_MANAGER', 'FIELD_SERVICE_MANAGER', 'PUBLIC_WITNESS_MANAGER', 'VIEWER']),
    scheduleReminderController.getAlerts
)

/* === Cron Jobs === */
routes.get('/deleteExpiredNotices', verifyGitHubCron, CronJobController.deleteExpiredNotices)
routes.delete('/cron/clean-old-territoryHistory', verifyGitHubCron, CronJobController.cleanTerritoryHistory)
routes.delete('/cron/clean-old-schedules', verifyGitHubCron, CronJobController.cleanOldData)
routes.delete("/cron/clean-field-service-overrides", verifyGitHubCron, CronJobController.cleanOldFieldService)
routes.delete("/cron/clean-publisher-reminders", verifyGitHubCron, CronJobController.cleanOldPublisherReminders)
routes.get('/cron/daily-notifications', verifyGitHubCron, CronJobController.dispatchDailyNotifications)
routes.post('/cron/daily-notifications', verifyGitHubCron, CronJobController.dispatchDailyNotifications)
routes.get('/cron/schedule-reminders', verifyGitHubCron, CronJobController.dispatchScheduleReminders)
routes.post('/cron/schedule-reminders', verifyGitHubCron, CronJobController.dispatchScheduleReminders)
routes.get('/reportsCleanUp', verifyCronSecret, CronJobController.reportsCleanUp)
routes.get('/backup', verifyCronSecret, CronJobController.backup)
routes.get("/usage", is(["ADMIN"]), VercelUsageController.getUsage);


/* =========================================================
    REUNIÃO DE MEIO DE SEMANA (MIDWEEK SCHEDULE ASSISTANT)
========================================================= */

// Importação do XML da Apostila
routes.post(
    "/midweek/import-xml",
    is(["ADMIN", "ADMIN_CONGREGATION", "MIDWEEK_MANAGER"]),
    uploadXml.single("file"),
    midweekController.importXml.bind(midweekController)
);

// Programação do Mês e Detalhes da Semana
routes.get(
    "/midweek/schedules/congregation/:congregation_id",
    is(["ADMIN", "ADMIN_CONGREGATION", "MIDWEEK_MANAGER", "MIDWEEK_VIEWER"]),
    midweekController.getMonthSchedules.bind(midweekController)
);

routes.get(
    "/midweek/schedules/:schedule_id/congregation/:congregation_id",
    is(["ADMIN", "ADMIN_CONGREGATION", "MIDWEEK_MANAGER", "MIDWEEK_VIEWER"]),
    midweekController.getScheduleById.bind(midweekController)
);

routes.patch(
    "/midweek/schedules/:schedule_id/congregation/:congregation_id",
    is(["ADMIN", "ADMIN_CONGREGATION", "MIDWEEK_MANAGER"]),
    midweekController.updateSchedule.bind(midweekController)
);

// Partes da Reunião
routes.patch(
    "/midweek/parts/:part_id/congregation/:congregation_id",
    is(["ADMIN", "ADMIN_CONGREGATION", "MIDWEEK_MANAGER"]),
    midweekController.updatePart.bind(midweekController)
);

routes.post(
    "/midweek/schedules/:schedule_id/parts/congregation/:congregation_id",
    is(["ADMIN", "ADMIN_CONGREGATION", "MIDWEEK_MANAGER"]),
    midweekController.createCustomPart.bind(midweekController)
);

routes.post(
    "/midweek/schedules/:schedule_id/custom-part/congregation/:congregation_id",
    is(["ADMIN", "ADMIN_CONGREGATION", "MIDWEEK_MANAGER"]),
    midweekController.createCustomPart.bind(midweekController)
);

routes.delete(
    "/midweek/parts/:part_id/congregation/:congregation_id",
    is(["ADMIN", "ADMIN_CONGREGATION", "MIDWEEK_MANAGER"]),
    midweekController.deletePart.bind(midweekController)
);

routes.post(
    "/midweek/schedules/:schedule_id/rooms/:room/duplicate/congregation/:congregation_id",
    is(["ADMIN", "ADMIN_CONGREGATION", "MIDWEEK_MANAGER"]),
    midweekController.duplicateStudentPartsForRoom.bind(midweekController)
);

routes.post(
    "/midweek/schedules/:schedule_id/duplicate-room/congregation/:congregation_id",
    is(["ADMIN", "ADMIN_CONGREGATION", "MIDWEEK_MANAGER"]),
    midweekController.duplicateStudentPartsForRoom.bind(midweekController)
);

// Sugestões de Publicadores (Histórico e Regras)
routes.get(
    "/midweek/parts/:part_id/suggestions/congregation/:congregation_id",
    is(["ADMIN", "ADMIN_CONGREGATION", "MIDWEEK_MANAGER"]),
    midweekController.getSuggestionsForPart.bind(midweekController)
);

routes.get(
    "/midweek/schedules/:schedule_id/role-suggestions/congregation/:congregation_id",
    is(["ADMIN", "ADMIN_CONGREGATION", "MIDWEEK_MANAGER"]),
    midweekController.getSuggestionsForRole.bind(midweekController)
);

// Atribuição Automática Inteligente
routes.post(
    "/midweek/schedules/:schedule_id/auto-assign/congregation/:congregation_id",
    is(["ADMIN", "ADMIN_CONGREGATION", "MIDWEEK_MANAGER"]),
    midweekController.autoAssignSchedule.bind(midweekController)
);

routes.post(
    "/midweek/schedules/month-auto-assign/congregation/:congregation_id",
    is(["ADMIN", "ADMIN_CONGREGATION", "MIDWEEK_MANAGER"]),
    midweekController.autoAssignMonth.bind(midweekController)
);

// Qualificações de Publicadores
routes.get(
    "/midweek/publishers/:publisher_id/qualification",
    is(["ADMIN", "ADMIN_CONGREGATION", "MIDWEEK_MANAGER"]),
    midweekController.getPublisherQualification.bind(midweekController)
);

routes.patch(
    "/midweek/publishers/:publisher_id/qualification",
    is(["ADMIN", "ADMIN_CONGREGATION", "MIDWEEK_MANAGER"]),
    midweekController.updatePublisherQualification.bind(midweekController)
);

routes.put(
    "/midweek/publishers/:publisher_id/qualification",
    is(["ADMIN", "ADMIN_CONGREGATION", "MIDWEEK_MANAGER"]),
    midweekController.updatePublisherQualification.bind(midweekController)
);

// Ausências e Indisponibilidades
routes.get(
    "/midweek/unavailabilities/congregation/:congregation_id",
    is(["ADMIN", "ADMIN_CONGREGATION", "MIDWEEK_MANAGER", "PUBLISHERS_MANAGER", "PUBLIC_WITNESS_MANAGER", "FIELD_SERVICE_MANAGER", "TALK_MANAGER"]),
    midweekController.getUnavailabilities.bind(midweekController)
);

routes.post(
    "/midweek/unavailabilities",
    is(["ADMIN", "ADMIN_CONGREGATION", "MIDWEEK_MANAGER", "PUBLISHERS_MANAGER", "PUBLIC_WITNESS_MANAGER", "FIELD_SERVICE_MANAGER", "TALK_MANAGER"]),
    midweekController.createUnavailability.bind(midweekController)
);

routes.delete(
    "/midweek/unavailabilities/:unavailability_id",
    is(["ADMIN", "ADMIN_CONGREGATION", "MIDWEEK_MANAGER", "PUBLISHERS_MANAGER", "PUBLIC_WITNESS_MANAGER", "FIELD_SERVICE_MANAGER", "TALK_MANAGER"]),
    midweekController.deleteUnavailability.bind(midweekController)
);

// Partes Mecânicas (Meeting Duties)
routes.get(
    "/congregations/:congregation_id/mechanical-config",
    is(["ADMIN", "ADMIN_CONGREGATION"]),
    mechanicalController.getConfig.bind(mechanicalController)
);

routes.put(
    "/congregations/:congregation_id/mechanical-config",
    is(["ADMIN", "ADMIN_CONGREGATION"]),
    mechanicalController.saveConfig.bind(mechanicalController)
);

routes.get(
    "/congregations/:congregation_id/mechanical-schedules",
    is(["ADMIN", "ADMIN_CONGREGATION", "PUBLISHERS_VIEWER", "PUBLISHERS_MANAGER"]),
    mechanicalController.getMonthSchedules.bind(mechanicalController)
);

routes.post(
    "/congregations/:congregation_id/mechanical-schedules/generate",
    is(["ADMIN", "ADMIN_CONGREGATION"]),
    mechanicalController.autoAssignMonth.bind(mechanicalController)
);

routes.post(
    "/congregations/:congregation_id/mechanical-schedules/toggle-week",
    is(["ADMIN", "ADMIN_CONGREGATION"]),
    mechanicalController.toggleWeekMeeting.bind(mechanicalController)
);

routes.put(
    "/mechanical-assignments/:assignment_id",
    is(["ADMIN", "ADMIN_CONGREGATION"]),
    mechanicalController.updateAssignment.bind(mechanicalController)
);

routes.get(
    "/congregations/:congregation_id/mechanical-suggestions",
    is(["ADMIN", "ADMIN_CONGREGATION"]),
    mechanicalController.getSuggestions.bind(mechanicalController)
);

routes.get(
    "/congregations/:congregation_id/mechanical-qualifications",
    is(["ADMIN", "ADMIN_CONGREGATION"]),
    mechanicalController.getQualifications.bind(mechanicalController)
);

routes.post(
    "/congregations/:congregation_id/mechanical-qualifications/toggle",
    is(["ADMIN", "ADMIN_CONGREGATION"]),
    mechanicalController.toggleQualification.bind(mechanicalController)
);

export default routes

