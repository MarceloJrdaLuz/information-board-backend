"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const multer_1 = require("./config/multer");
const permissions_1 = require("./middlewares/permissions");
// Controllers
const AccessRequestController_1 = __importDefault(require("./controllers/AccessRequestController"));
const CategoryController_1 = __importDefault(require("./controllers/CategoryController"));
const CleaningExceptionController_1 = __importDefault(require("./controllers/CleaningExceptionController"));
const CleaningGroupController_1 = __importDefault(require("./controllers/CleaningGroupController"));
const CleaningGroupUnavailabilityController_1 = __importDefault(require("./controllers/CleaningGroupUnavailabilityController"));
const CleaningScheduleConfigController_1 = __importDefault(require("./controllers/CleaningScheduleConfigController"));
const CleaningScheduleController_1 = __importDefault(require("./controllers/CleaningScheduleController"));
const CongregationController_1 = __importDefault(require("./controllers/CongregationController"));
const CronJobController_1 = __importDefault(require("./controllers/CronJobController"));
const DailyMinistryController_1 = require("./controllers/DailyMinistryController");
const DataProcessingAgreement_1 = __importDefault(require("./controllers/DataProcessingAgreement"));
const DocumentController_1 = __importDefault(require("./controllers/DocumentController"));
const EmergencyContactController_1 = __importDefault(require("./controllers/EmergencyContactController"));
const ExternalTalkController_1 = __importDefault(require("./controllers/ExternalTalkController"));
const FamilyController_1 = __importDefault(require("./controllers/FamilyController"));
const FieldServiceExceptionController_1 = __importDefault(require("./controllers/FieldServiceExceptionController"));
const FieldServiceScheduleController_1 = __importDefault(require("./controllers/FieldServiceScheduleController"));
const FieldServiceTemplateController_1 = __importDefault(require("./controllers/FieldServiceTemplateController"));
const FieldServiceTemplateLocationOverrideController_1 = __importDefault(require("./controllers/FieldServiceTemplateLocationOverrideController"));
const FormDataController_1 = __importDefault(require("./controllers/FormDataController"));
const GroupController_1 = __importDefault(require("./controllers/GroupController"));
const HospitalityController_1 = __importDefault(require("./controllers/HospitalityController"));
const HospitalityGroupController_1 = __importDefault(require("./controllers/HospitalityGroupController"));
const MechanicalScheduleController_1 = require("./controllers/MechanicalScheduleController");
const MeetingAssistanceController_1 = __importDefault(require("./controllers/MeetingAssistanceController"));
const MidweekScheduleController_1 = require("./controllers/MidweekScheduleController");
const NoticeController_1 = __importDefault(require("./controllers/NoticeController"));
const NotificationController_1 = __importDefault(require("./controllers/NotificationController"));
const PasskeyController_1 = __importDefault(require("./controllers/PasskeyController"));
const PermissionController_1 = __importDefault(require("./controllers/PermissionController"));
const ProfileController_1 = __importDefault(require("./controllers/ProfileController"));
const PublicWitnessArrangementController_1 = __importDefault(require("./controllers/PublicWitnessArrangementController"));
const PublicWitnessScheduleController_1 = __importDefault(require("./controllers/PublicWitnessScheduleController"));
const PublisherControllers_1 = __importDefault(require("./controllers/PublisherControllers"));
const PublisherReminderController_1 = __importDefault(require("./controllers/PublisherReminderController"));
const PushNotificationController_1 = __importDefault(require("./controllers/PushNotificationController"));
const ReportController_1 = __importDefault(require("./controllers/ReportController"));
const RoleController_1 = __importDefault(require("./controllers/RoleController"));
const ScheduleReminderController_1 = require("./controllers/ScheduleReminderController");
const SpeakerController_1 = __importDefault(require("./controllers/SpeakerController"));
const SpeakerShareController_1 = __importDefault(require("./controllers/SpeakerShareController"));
const SpecialEventController_1 = __importDefault(require("./controllers/SpecialEventController"));
const TalkController_1 = __importDefault(require("./controllers/TalkController"));
const TermsOfUseController_1 = __importDefault(require("./controllers/TermsOfUseController"));
const TerritoryController_1 = __importDefault(require("./controllers/TerritoryController"));
const TerritoryHistoryController_1 = __importDefault(require("./controllers/TerritoryHistoryController"));
const TotalsReportsController_1 = __importDefault(require("./controllers/TotalsReportsController"));
const UserController_1 = __importDefault(require("./controllers/UserController"));
const VercelUsageController_1 = __importDefault(require("./controllers/VercelUsageController"));
const WeekendScheduleController_1 = __importDefault(require("./controllers/WeekendScheduleController"));
const gitHubCronAuth_1 = require("./middlewares/gitHubCronAuth");
const routes = (0, express_1.Router)();
const midweekController = new MidweekScheduleController_1.MidweekScheduleController();
const mechanicalController = new MechanicalScheduleController_1.MechanicalScheduleController();
const scheduleReminderController = new ScheduleReminderController_1.ScheduleReminderController();
/* =========================================================
    ROTAS PÚBLICAS (sem autenticação)
========================================================= */
// Usuário e autenticação
routes.post('/user', UserController_1.default.create);
routes.post('/login', UserController_1.default.login);
routes.post('/recover-user-information', UserController_1.default.recoverUserInformation);
routes.get('/recover-user-information', UserController_1.default.recoverUserInformation);
routes.post('/forgot_password', UserController_1.default.forgot_password);
routes.post('/reset_password', UserController_1.default.reset_password);
// Chaves de Acesso / Passkeys (autenticação pública)
routes.get('/passkey/authentication/options', PasskeyController_1.default.getAuthenticationOptions);
routes.post('/passkey/authentication/verify', PasskeyController_1.default.verifyAuthentication);
// Congregações (dados públicos)
routes.get('/congregation/:number', CongregationController_1.default.getCongregation);
// Programação de hospitalidade (dados públicos)
routes.get('/congregation/:congregation_id/hospitality/weekends', HospitalityController_1.default.getWeekends);
// Publicadores (dados públicos)
routes.get('/publishers/congregationNumber/:congregationNumber', PublisherControllers_1.default.getPublishersWithCongregatioNumber);
// Anúncios (dados públicos)
routes.get('/notices/:congregation_id', NoticeController_1.default.getNotices);
// Serviço de campo (dados públicos)
routes.get("/field-service/schedules/futures/congregation/:congregation_id", FieldServiceScheduleController_1.default.getAllFutureSchedules);
// Testemunho público (dados públicos)
routes.get("/publicWitness/schedules/futures/congregation/:congregation_id", PublicWitnessScheduleController_1.default.getPublicWitnessScheduleByCongregation);
// Categorias (dados públicos)
routes.get('/categories', CategoryController_1.default.getCategories);
routes.get('/category/:category_id', CategoryController_1.default.getPermission);
// Discurso de fim de semana (público)
routes.get('/congregation/:congregation_id/weekendSchedules/public', WeekendScheduleController_1.default.getPublicSchedules);
// Reunião de meio de semana (público)
routes.get('/congregation/:congregation_id/midweekSchedules/public', midweekController.getPublicSchedules.bind(midweekController));
// Tarefas mecânicas (público)
routes.get('/congregation/:congregation_id/mechanical-schedules/public', mechanicalController.getPublicSchedules.bind(mechanicalController));
// Eventos especiais (dados públicos)
routes.get('/congregation/:congregation_id/special-events/public', SpecialEventController_1.default.getPublicEvents);
routes.get('/congregation/number/:number/special-events/public', SpecialEventController_1.default.getPublicEventsByNumber);
// Consentimentos (público)
routes.post("/consent/accept", DataProcessingAgreement_1.default.accept);
routes.get("/consent", DataProcessingAgreement_1.default.list);
routes.get("/consent/publisher/:publisher_id", DataProcessingAgreement_1.default.getByPublisher);
routes.get("/consent/check", DataProcessingAgreement_1.default.check);
// Termos de uso (público)
routes.get("/terms/active/:type", TermsOfUseController_1.default.getActive);
// Web Push (chave pública)
routes.get('/push/public-key', PushNotificationController_1.default.getPublicKey);
/* =========================================================
   🔒 ROTAS PRIVADAS (com autenticação e permissões)
========================================================= */
/* === Usuários === */
routes.post('/add-domain', (0, permissions_1.is)(['ADMIN', 'ADMIN_CONGREGATION']), UserController_1.default.addUserDomain);
routes.put('/user/roles', (0, permissions_1.is)(['ADMIN', 'ADMIN_CONGREGATION']), UserController_1.default.updateRoles);
routes.get('/users', (0, permissions_1.is)(['ADMIN']), UserController_1.default.getUsers);
routes.get('/users/:congregation_id', (0, permissions_1.is)(['ADMIN', 'ADMIN_CONGREGATION', 'PUBLISHERS_MANAGER']), UserController_1.default.getUsersByCongregation);
routes.delete('/users/:user_id/congregation/:congregation_id', (0, permissions_1.is)(['ADMIN', 'ADMIN_CONGREGATION']), UserController_1.default.revokeCongregationAccess);
routes.patch('/users/:user_id/link-publisher', (0, permissions_1.is)(['ADMIN_CONGREGATION']), UserController_1.default.linkPublisherToUser);
/* === Chaves de Acesso / Passkeys (área autenticada) === */
routes.get('/passkey/registration/options', PasskeyController_1.default.getRegistrationOptions);
routes.post('/passkey/registration/verify', PasskeyController_1.default.verifyRegistration);
routes.get('/passkey/list', PasskeyController_1.default.listUserPasskeys);
routes.delete('/passkey/:id', PasskeyController_1.default.deletePasskey);
/* === Solicitações de Acesso ao Domínio === */
routes.post('/access-requests', AccessRequestController_1.default.create);
routes.get('/access-requests/my', AccessRequestController_1.default.getMyRequests);
routes.delete('/access-requests/my/:id', AccessRequestController_1.default.cancelMyRequest);
routes.delete('/access-requests/my/:request_id', AccessRequestController_1.default.cancelMyRequest);
routes.get('/access-requests/congregation/:congregation_id', (0, permissions_1.is)(['ADMIN', 'ADMIN_CONGREGATION']), AccessRequestController_1.default.listByCongregation);
routes.patch('/access-requests/:id/approve', (0, permissions_1.is)(['ADMIN', 'ADMIN_CONGREGATION']), AccessRequestController_1.default.approve);
routes.patch('/access-requests/:id/reject', (0, permissions_1.is)(['ADMIN', 'ADMIN_CONGREGATION']), AccessRequestController_1.default.reject);
routes.patch('/access-requests/:request_id/approve', (0, permissions_1.is)(['ADMIN', 'ADMIN_CONGREGATION']), AccessRequestController_1.default.approve);
routes.patch('/access-requests/:request_id/reject', (0, permissions_1.is)(['ADMIN', 'ADMIN_CONGREGATION']), AccessRequestController_1.default.reject);
routes.patch('/access-requests/congregation/:congregation_id/:request_id/approve', (0, permissions_1.is)(['ADMIN', 'ADMIN_CONGREGATION']), AccessRequestController_1.default.approve);
routes.patch('/access-requests/congregation/:congregation_id/:request_id/reject', (0, permissions_1.is)(['ADMIN', 'ADMIN_CONGREGATION']), AccessRequestController_1.default.reject);
/* === Publicadores === */
routes.get('/publishers/congregationId/:congregation_id', (0, permissions_1.is)(['ADMIN', 'ADMIN_CONGREGATION', 'PUBLISHERS_MANAGER', 'PUBLISHERS_VIEWER', 'REPORTS_MANAGER']), PublisherControllers_1.default.getPublishers);
routes.get('/publisher/:publisher_id/assignment', PublisherControllers_1.default.getAssignmentPublisher);
routes.get('/publisher/:publisher_id', (0, permissions_1.is)(['ADMIN_CONGREGATION', 'PUBLISHERS_MANAGER']), PublisherControllers_1.default.getPublisher);
routes.post('/publisher', (0, permissions_1.is)(['ADMIN_CONGREGATION', 'PUBLISHERS_MANAGER']), PublisherControllers_1.default.create);
routes.delete('/publisher/:publisher_id', (0, permissions_1.is)(['ADMIN_CONGREGATION', 'PUBLISHERS_MANAGER']), PublisherControllers_1.default.delete);
routes.put('/publisher/:publisher_id', (0, permissions_1.is)(['ADMIN_CONGREGATION', 'PUBLISHERS_MANAGER']), PublisherControllers_1.default.update);
routes.patch('/publisher/:publisher_id/unlink-publisher', (0, permissions_1.is)(['ADMIN_CONGREGATION']), PublisherControllers_1.default.unlinkPublisherFromUser);
routes.put('/publishers/transfer-congregation', (0, permissions_1.is)(['ADMIN_CONGREGATION']), PublisherControllers_1.default.transferPublishers);
routes.get('/congregations/:congregation_id/auxiliary-pioneers', (0, permissions_1.is)(['ADMIN', 'ADMIN_CONGREGATION', 'REPORTS_MANAGER', 'PUBLISHERS_MANAGER', 'PUBLISHERS_VIEWER']), PublisherControllers_1.default.getAuxiliaryPioneersByMonth);
routes.post('/congregations/:congregation_id/auxiliary-pioneers', (0, permissions_1.is)(['ADMIN', 'ADMIN_CONGREGATION', 'REPORTS_MANAGER', 'PUBLISHERS_MANAGER']), PublisherControllers_1.default.setAuxiliaryPioneersByMonth);
/* === Lembretes pessoais === */
routes.post("/reminders/publishers/:publisher_id", (0, permissions_1.requirePublisher)(), PublisherReminderController_1.default.create);
routes.post("/reminders/:reminder_id/complete", (0, permissions_1.requirePublisher)(), PublisherReminderController_1.default.complete);
routes.patch("/reminders/:reminder_id", (0, permissions_1.requirePublisher)(), PublisherReminderController_1.default.update);
routes.delete("/reminders/:reminder_id", (0, permissions_1.requirePublisher)(), PublisherReminderController_1.default.delete);
routes.get("/reminders/:reminder_id", (0, permissions_1.requirePublisher)(), PublisherReminderController_1.default.getOne);
routes.get("/reminders/publishers/:publisher_id", (0, permissions_1.requirePublisher)(), PublisherReminderController_1.default.getActive);
routes.get("/reminders/publishers/:publisher_id/all", (0, permissions_1.requirePublisher)(), PublisherReminderController_1.default.getAll);
/* === Notificações Push === */
routes.post("/push/subscribe", PushNotificationController_1.default.subscribe);
routes.post("/push/unsubscribe", PushNotificationController_1.default.unsubscribe);
routes.get("/push/status", PushNotificationController_1.default.getStatus);
routes.post("/push/test", PushNotificationController_1.default.testNotification);
/* === Histórico de Notificações === */
routes.get("/notifications", NotificationController_1.default.list);
routes.get("/notifications/unread-count", NotificationController_1.default.getUnreadCount);
routes.patch("/notifications/read-all", NotificationController_1.default.markAllAsRead);
routes.patch("/notifications/:notification_id/read", NotificationController_1.default.markAsRead);
/* === Contatos de emergência === */
routes.get('/emergencyContacts/:congregation_id', (0, permissions_1.is)(['ADMIN_CONGREGATION', 'PUBLISHERS_MANAGER', 'PUBLISHERS_VIEWER']), EmergencyContactController_1.default.listByCongregation);
routes.get('/emergencyContact/:emergencyContact_id', (0, permissions_1.is)(['ADMIN_CONGREGATION', 'PUBLISHERS_MANAGER', 'PUBLISHERS_VIEWER']), EmergencyContactController_1.default.getEmergencyContact);
routes.post('/emergencyContact', (0, permissions_1.is)(['ADMIN_CONGREGATION', 'PUBLISHERS_MANAGER']), EmergencyContactController_1.default.create);
routes.put('/emergencyContact/:emergencyContact_id', (0, permissions_1.is)(['ADMIN_CONGREGATION', 'PUBLISHERS_MANAGER']), EmergencyContactController_1.default.update);
routes.delete('/emergencyContact/:emergencyContact_id', (0, permissions_1.is)(['ADMIN_CONGREGATION', 'PUBLISHERS_MANAGER']), EmergencyContactController_1.default.delete);
/* === Congregações === */
routes.post('/congregation', (0, permissions_1.is)(['ADMIN']), multer_1.uploadFile.single('image'), CongregationController_1.default.create);
routes.delete('/congregation/:id', (0, permissions_1.is)(['ADMIN']), CongregationController_1.default.delete);
routes.get('/congregations', (0, permissions_1.is)(['ADMIN', 'ADMIN_CONGREGATION']), CongregationController_1.default.list);
routes.get('/congregations/system', CongregationController_1.default.listSystemCongregations);
routes.get('/congregations/toTransfer', (0, permissions_1.is)(['ADMIN_CONGREGATION']), CongregationController_1.default.getCongregationSystemToTransferPublisher);
routes.put('/congregation/:congregation_id', (0, permissions_1.is)(['ADMIN', 'ADMIN_CONGREGATION']), CongregationController_1.default.update);
routes.post('/congregation/:congregation_id/speakerCoordinator/:publisher_id', (0, permissions_1.is)(['ADMIN_CONGREGATION']), CongregationController_1.default.addAndUpdateSpeakerCoordinator);
routes.post('/congregation/:congregation_id/watchtowerConductor/:publisher_id', (0, permissions_1.is)(['ADMIN_CONGREGATION']), CongregationController_1.default.addAndUpdateWatchtowerConductor);
routes.put('/congregation/:congregation_id/photo', (0, permissions_1.is)(['ADMIN', 'ADMIN_CONGREGATION']), multer_1.uploadFile.single('image'), CongregationController_1.default.uploadCongregationPhoto);
routes.get('/congregation/:congregation_id/meeting-schedule-history', (0, permissions_1.is)(['ADMIN', 'ADMIN_CONGREGATION']), CongregationController_1.default.listMeetingScheduleHistory);
routes.post('/congregation/:congregation_id/meeting-schedule-history', (0, permissions_1.is)(['ADMIN', 'ADMIN_CONGREGATION']), CongregationController_1.default.upsertMeetingScheduleHistory);
routes.delete('/congregation/:congregation_id/meeting-schedule-history/:history_id', (0, permissions_1.is)(['ADMIN', 'ADMIN_CONGREGATION']), CongregationController_1.default.deleteMeetingScheduleHistory);
/* === Congregações auxiliares === */
routes.get('/auxiliaryCongregations', (0, permissions_1.is)(['ADMIN_CONGREGATION', 'TALK_MANAGER']), CongregationController_1.default.getAuxiliaryCongregations);
routes.post('/auxiliaryCongregations', (0, permissions_1.is)(['ADMIN_CONGREGATION', 'TALK_MANAGER']), CongregationController_1.default.createAuxiliaryCongregation);
routes.patch('/auxiliaryCongregation/:congregation_id', (0, permissions_1.is)(['ADMIN_CONGREGATION', 'TALK_MANAGER'], { skipCongregationCheck: true }), CongregationController_1.default.updateAuxiliaryCongregation);
routes.delete('/auxiliaryCongregation/:congregation_id', (0, permissions_1.is)(['ADMIN_CONGREGATION', 'TALK_MANAGER'], { skipCongregationCheck: true }), CongregationController_1.default.deleteAuxiliaryCongregation);
/* === Grupos de hospitalidade === */
routes.get('/congregation/:congregation_id/hospitalityGroups', (0, permissions_1.is)(['ADMIN_CONGREGATION', "TALK_MANAGER"]), HospitalityGroupController_1.default.getHospitalityGroups);
routes.get('/hospitalityGroup/:hospitalityGroup_id', (0, permissions_1.is)(['ADMIN_CONGREGATION', "TALK_MANAGER"]), HospitalityGroupController_1.default.getHospitalityGroup);
routes.post('/congregation/:congregation_id/hospitalityGroup', (0, permissions_1.is)(['ADMIN_CONGREGATION', "TALK_MANAGER"]), HospitalityGroupController_1.default.create);
routes.patch('/hospitalityGroup/:hospitalityGroup_id', (0, permissions_1.is)(['ADMIN_CONGREGATION', "TALK_MANAGER"]), HospitalityGroupController_1.default.update);
routes.patch('/congregation/:congregation_id/groups/reorder', (0, permissions_1.is)(['ADMIN_CONGREGATION', "TALK_MANAGER"]), HospitalityGroupController_1.default.reorderGroups);
routes.patch('/congregation/:congregation_id/hospitalityGroups/reorder', (0, permissions_1.is)(['ADMIN_CONGREGATION', "TALK_MANAGER"]), HospitalityGroupController_1.default.reorderGroups);
routes.post('/congregation/:congregation_id/hospitalityGroups/sync-field-groups', (0, permissions_1.is)(['ADMIN_CONGREGATION', "TALK_MANAGER"]), HospitalityGroupController_1.default.toggleUseFieldGroups);
routes.delete('/hospitalityGroup/:hospitalityGroup_id', (0, permissions_1.is)(['ADMIN_CONGREGATION', "TALK_MANAGER"]), HospitalityGroupController_1.default.delete);
/* === Categorias === */
routes.post('/category', (0, permissions_1.is)(['ADMIN']), CategoryController_1.default.create);
routes.put('/category/:category_id', (0, permissions_1.is)(['ADMIN']), CategoryController_1.default.update);
/* === Limpeza configurações === */
routes.post("/cleaning/schedule-config/congregation/:congregation_id", (0, permissions_1.is)(['ADMIN_CONGREGATION', 'CLEANING_MANAGER']), CleaningScheduleConfigController_1.default.create);
routes.get("/cleaning/schedule-config/congregation/:congregation_id", (0, permissions_1.is)(['ADMIN_CONGREGATION', 'CLEANING_MANAGER']), CleaningScheduleConfigController_1.default.getByCongregation);
routes.patch("/cleaning/schedule-config/:config_id", (0, permissions_1.is)(['ADMIN_CONGREGATION', 'CLEANING_MANAGER']), CleaningScheduleConfigController_1.default.update);
routes.get("/cleaning/schedule-config/:config_id", (0, permissions_1.is)(['ADMIN_CONGREGATION', 'CLEANING_MANAGER']), CleaningScheduleConfigController_1.default.getOne);
routes.delete("/cleaning/schedule-config/:config_id", (0, permissions_1.is)(['ADMIN_CONGREGATION', 'CLEANING_MANAGER']), CleaningScheduleConfigController_1.default.delete);
/* === Grupos de Limpeza === */
routes.post("/cleaning/groups/congregation/:congregation_id", (0, permissions_1.is)(['ADMIN_CONGREGATION', 'CLEANING_MANAGER']), CleaningGroupController_1.default.create);
routes.get("/cleaning/groups/congregation/:congregation_id", (0, permissions_1.is)(['ADMIN_CONGREGATION', 'CLEANING_MANAGER']), CleaningGroupController_1.default.getGroups);
routes.patch("/cleaning/groups/congregation/:congregation_id/reorder", (0, permissions_1.is)(['ADMIN_CONGREGATION', 'CLEANING_MANAGER']), CleaningGroupController_1.default.reorderGroups);
routes.post("/cleaning/groups/congregation/:congregation_id/sync-field-groups", (0, permissions_1.is)(['ADMIN_CONGREGATION', 'CLEANING_MANAGER']), CleaningGroupController_1.default.toggleUseFieldGroups);
routes.get("/cleaning/groups/:group_id", (0, permissions_1.is)(['ADMIN_CONGREGATION', 'CLEANING_MANAGER']), CleaningGroupController_1.default.getGroup);
routes.patch("/cleaning/groups/:group_id", (0, permissions_1.is)(['ADMIN_CONGREGATION', 'CLEANING_MANAGER']), CleaningGroupController_1.default.update);
routes.delete("/cleaning/groups/:group_id", (0, permissions_1.is)(['ADMIN_CONGREGATION', 'CLEANING_MANAGER']), CleaningGroupController_1.default.delete);
routes.delete("/cleaning/groups/:groupId", (0, permissions_1.is)(['ADMIN_CONGREGATION', 'CLEANING_MANAGER']), CleaningGroupController_1.default.delete);
/* === Exceções de Limpeza === */
routes.post("/cleaning-exception/congregation/:congregation_id", (0, permissions_1.is)(['ADMIN_CONGREGATION', 'CLEANING_MANAGER']), CleaningExceptionController_1.default.create);
routes.get("/cleaning-exception/congregation/:congregation_id", (0, permissions_1.is)(['ADMIN_CONGREGATION', 'CLEANING_MANAGER']), CleaningExceptionController_1.default.getByCongregation);
routes.get("/cleaning-exception/:group_id", (0, permissions_1.is)(['ADMIN_CONGREGATION', 'CLEANING_MANAGER']), CleaningExceptionController_1.default.getOne);
routes.patch("/cleaning-exception/:group_id", (0, permissions_1.is)(['ADMIN_CONGREGATION', 'CLEANING_MANAGER']), CleaningExceptionController_1.default.update);
routes.delete("/cleaning-exception/:groupId", (0, permissions_1.is)(['ADMIN_CONGREGATION', 'CLEANING_MANAGER']), CleaningExceptionController_1.default.delete);
/* === Gerar programação de limpeza === */
routes.post("/cleaning/generate-schedule/congregation/:congregation_id", (0, permissions_1.is)(['ADMIN_CONGREGATION', 'CLEANING_MANAGER']), CleaningScheduleController_1.default.generate);
routes.get("/cleaning/schedule/congregation/:congregation_id", CleaningScheduleController_1.default.getFutureSchedules);
routes.patch("/cleaning/schedule/:id", (0, permissions_1.is)(['ADMIN_CONGREGATION', 'CLEANING_MANAGER']), CleaningScheduleController_1.default.updateGroup);
routes.delete("/cleaning/schedule/:id", (0, permissions_1.is)(['ADMIN_CONGREGATION', 'CLEANING_MANAGER']), CleaningScheduleController_1.default.delete);
/* === Indisponibilidades de Grupos de Limpeza === */
routes.post("/cleaning/group-unavailabilities/congregation/:congregation_id", (0, permissions_1.is)(['ADMIN_CONGREGATION', 'CLEANING_MANAGER']), CleaningGroupUnavailabilityController_1.default.create);
routes.get("/cleaning/group-unavailabilities/congregation/:congregation_id", (0, permissions_1.is)(['ADMIN_CONGREGATION', 'CLEANING_MANAGER']), CleaningGroupUnavailabilityController_1.default.getByCongregation);
routes.delete("/cleaning/group-unavailabilities/:id", (0, permissions_1.is)(['ADMIN_CONGREGATION', 'CLEANING_MANAGER']), CleaningGroupUnavailabilityController_1.default.delete);
/* === Famílias === */
routes.post("/families/congregation/:congregation_id", (0, permissions_1.is)(['ADMIN_CONGREGATION', 'PUBLISHER_MANAGER']), FamilyController_1.default.create);
routes.get("/families/congregation/:congregation_id", (0, permissions_1.is)(['ADMIN_CONGREGATION', 'PUBLISHER_MANAGER']), FamilyController_1.default.getFamilies);
routes.get("/families/:family_id", (0, permissions_1.is)(['ADMIN_CONGREGATION', 'PUBLISHER_MANAGER']), FamilyController_1.default.getFamily);
routes.patch("/families/:family_id", (0, permissions_1.is)(['ADMIN_CONGREGATION', 'PUBLISHER_MANAGER']), FamilyController_1.default.update);
routes.delete("/families/:family_id", (0, permissions_1.is)(['ADMIN_CONGREGATION', 'PUBLISHER_MANAGER']), FamilyController_1.default.delete);
/* === Documentos === */
routes.post('/new-document', (0, permissions_1.is)(['ADMIN_CONGREGATION', 'DOCUMENTS_MANAGER']), multer_1.uploadFile.single('file'), DocumentController_1.default.create);
routes.get('/documents-congregation/:congregation_id', DocumentController_1.default.filter);
routes.delete('/document/:document_id', (0, permissions_1.is)(['ADMIN_CONGREGATION', 'DOCUMENTS_MANAGER']), DocumentController_1.default.delete);
/* === Perfis === */
routes.post('/profile/:user_id', multer_1.uploadFile.single('avatar'), ProfileController_1.default.create);
routes.put('/profile/:profile_id', multer_1.uploadFile.single('avatar'), ProfileController_1.default.update);
routes.delete('/profile/:id', ProfileController_1.default.delete);
/* === Territórios === */
routes.get('/territories/:congregation_id', (0, permissions_1.is)(['ADMIN_CONGREGATION', 'TERRITORIES_MANAGER', 'TERRITORIES_VIEWER']), TerritoryController_1.default.getTerritories);
routes.get('/territory/:territory_id', (0, permissions_1.is)(['ADMIN_CONGREGATION', 'TERRITORIES_MANAGER', 'TERRITORIES_VIEWER']), TerritoryController_1.default.getTerritory);
routes.post('/territory/:congregation_id', (0, permissions_1.is)(['ADMIN_CONGREGATION', 'TERRITORIES_MANAGER']), multer_1.uploadFile.single('territory_image'), TerritoryController_1.default.create);
routes.put('/territory/:territory_id', (0, permissions_1.is)(['ADMIN_CONGREGATION', 'TERRITORIES_MANAGER']), multer_1.uploadFile.single('territory_image'), TerritoryController_1.default.update);
routes.delete('/territory/:territory_id', (0, permissions_1.is)(['ADMIN_CONGREGATION', 'TERRITORIES_MANAGER']), TerritoryController_1.default.delete);
/* === Histórico de territórios === */
routes.get('/territoriesHistory/:congregation_id', TerritoryHistoryController_1.default.getTerritoriesHistory);
routes.get('/territoryHistory/:territory_id', (0, permissions_1.is)(['ADMIN_CONGREGATION', 'TERRITORIES_MANAGER']), TerritoryHistoryController_1.default.getTerritoryHistory);
routes.post('/territoryHistory/:territory_id', (0, permissions_1.is)(['ADMIN_CONGREGATION', 'TERRITORIES_MANAGER']), TerritoryHistoryController_1.default.create);
routes.put('/territoryHistory/:territoryHistory_id', (0, permissions_1.is)(['ADMIN_CONGREGATION', 'TERRITORIES_MANAGER']), TerritoryHistoryController_1.default.update);
routes.delete('/territoryHistory/:territoryHistory_id', (0, permissions_1.is)(['ADMIN_CONGREGATION', 'TERRITORIES_MANAGER']), TerritoryHistoryController_1.default.delete);
/* === Funções e permissões === */
routes.post('/role', (0, permissions_1.is)(['ADMIN']), RoleController_1.default.create);
routes.get('/roles', (0, permissions_1.is)(['ADMIN', 'ADMIN_CONGREGATION']), RoleController_1.default.getRoles);
routes.get('/role/:role_id', (0, permissions_1.is)(['ADMIN']), RoleController_1.default.getRole);
routes.delete('/role/:role_id', (0, permissions_1.is)(['ADMIN']), RoleController_1.default.delete);
routes.put('/role/:role_id', (0, permissions_1.is)(['ADMIN']), RoleController_1.default.update);
routes.post('/permission', (0, permissions_1.is)(['ADMIN']), PermissionController_1.default.create);
routes.put('/permission/:permission_id', (0, permissions_1.is)(['ADMIN']), PermissionController_1.default.update);
routes.delete('/permission/:permission_id', (0, permissions_1.is)(['ADMIN']), PermissionController_1.default.delete);
routes.get('/permission', (0, permissions_1.is)(['ADMIN']), PermissionController_1.default.getPermissions);
routes.get('/permission/:permission_id', (0, permissions_1.is)(['ADMIN']), PermissionController_1.default.getPermission);
/* === Anúncios === */
routes.post('/notice/:congregation_id', (0, permissions_1.is)(['ADMIN_CONGREGATION', 'NOTICES_MANAGER']), NoticeController_1.default.create);
routes.get('/notice/:notice_id', (0, permissions_1.is)(['ADMIN_CONGREGATION', 'NOTICES_MANAGER']), NoticeController_1.default.getNotice);
routes.delete('/notice/:notice_id', (0, permissions_1.is)(['ADMIN_CONGREGATION', 'NOTICES_MANAGER']), NoticeController_1.default.delete);
routes.put('/notice/:notice_id', (0, permissions_1.is)(['ADMIN_CONGREGATION', 'NOTICES_MANAGER']), NoticeController_1.default.update);
/* === Relatórios === */
routes.put('/report', (0, permissions_1.is)(['ADMIN_CONGREGATION', 'REPORTS_MANAGER']), ReportController_1.default.updatePrivilege);
routes.post('/reportManually', (0, permissions_1.is)(['ADMIN_CONGREGATION', 'REPORTS_MANAGER']), ReportController_1.default.createReportManually);
routes.delete('/report/:report_id', (0, permissions_1.is)(['ADMIN_CONGREGATION', 'REPORTS_MANAGER']), ReportController_1.default.deleteReport);
routes.post('/report/totals/:congregation_id', (0, permissions_1.is)(['ADMIN_CONGREGATION', 'REPORTS_MANAGER']), TotalsReportsController_1.default.create);
routes.get('/report/totals/:congregation_id', (0, permissions_1.is)(['ADMIN_CONGREGATION', 'REPORTS_MANAGER']), TotalsReportsController_1.default.get);
routes.post('/report', ReportController_1.default.create);
routes.get('/report/status/:congregation_number', ReportController_1.default.getReportStatus);
routes.get('/reports/:congregationId', (0, permissions_1.is)(['ADMIN_CONGREGATION', 'REPORTS_MANAGER', 'REPORTS_VIEWER']), ReportController_1.default.getReports);
routes.get('/myReports', (0, permissions_1.requirePublisher)(), ReportController_1.default.getMyReports);
/* === Diário de Campo / Meu Ministério (Pessoal do Publicador) === */
const dailyMinistryController = new DailyMinistryController_1.DailyMinistryController();
routes.get('/daily-ministry/activities', (0, permissions_1.requirePublisher)(), dailyMinistryController.getMonthActivities);
routes.post('/daily-ministry/activities', (0, permissions_1.requirePublisher)(), dailyMinistryController.createActivity);
routes.put('/daily-ministry/activities/:activity_id', (0, permissions_1.requirePublisher)(), dailyMinistryController.updateActivity);
routes.delete('/daily-ministry/activities/:activity_id', (0, permissions_1.requirePublisher)(), dailyMinistryController.deleteActivity);
routes.get('/daily-ministry/students', (0, permissions_1.requirePublisher)(), dailyMinistryController.getStudents);
routes.post('/daily-ministry/students', (0, permissions_1.requirePublisher)(), dailyMinistryController.createStudent);
routes.put('/daily-ministry/students/:student_id', (0, permissions_1.requirePublisher)(), dailyMinistryController.updateStudent);
routes.delete('/daily-ministry/students/:student_id', (0, permissions_1.requirePublisher)(), dailyMinistryController.deleteStudent);
routes.post('/daily-ministry/submit-report', (0, permissions_1.requirePublisher)(), dailyMinistryController.submitMonthReport);
/* === Grupos === */
routes.post('/group/:group_id/add-publishers', (0, permissions_1.is)(['ADMIN_CONGREGATION', 'GROUPS_MANAGER']), GroupController_1.default.addPublishersGroup);
routes.delete('/group/:group_id/remove-publishers', (0, permissions_1.is)(['ADMIN_CONGREGATION', 'GROUPS_MANAGER']), GroupController_1.default.removePublishersGroup);
routes.delete('/group/:group_id', (0, permissions_1.is)(['ADMIN_CONGREGATION', 'GROUPS_MANAGER']), GroupController_1.default.delete);
routes.post('/group', (0, permissions_1.is)(['ADMIN_CONGREGATION', 'GROUPS_MANAGER']), GroupController_1.default.create);
routes.get('/groups/:congregation_id', (0, permissions_1.is)(['ADMIN_CONGREGATION', 'GROUPS_MANAGER', 'GROUPS_VIEWER']), GroupController_1.default.getGroups);
routes.patch('/groups/:congregation_id/reorder', (0, permissions_1.is)(['ADMIN_CONGREGATION', 'GROUPS_MANAGER']), GroupController_1.default.reorderGroups);
routes.put('/group/:group_id/change-groupOverseer', (0, permissions_1.is)(['ADMIN_CONGREGATION', 'GROUPS_MANAGER']), GroupController_1.default.updateGroupOverseer);
/* === Assistência nas reuniões === */
routes.post('/assistance/:congregation_id', (0, permissions_1.is)(['ADMIN_CONGREGATION', 'ASSISTANCE_MANAGER']), MeetingAssistanceController_1.default.create);
routes.get('/assistance/:congregation_id', (0, permissions_1.is)(['ADMIN_CONGREGATION', 'ASSISTANCE_MANAGER', 'ASSISTANCE_VIEWER']), MeetingAssistanceController_1.default.getAssistance);
/* === Discursos === */
routes.post('/talk', (0, permissions_1.is)(['ADMIN']), TalkController_1.default.create);
routes.post('/talks', (0, permissions_1.is)(['ADMIN']), TalkController_1.default.importFromData);
routes.patch('/talk/:talk_id', (0, permissions_1.is)(['ADMIN']), TalkController_1.default.update);
routes.delete('/talk/:talk_id', (0, permissions_1.is)(['ADMIN']), TalkController_1.default.delete);
routes.get('/talk/:talk_id', (0, permissions_1.is)(['ADMIN', 'ADMIN_CONGREGATION', 'TALK_MANAGER']), TalkController_1.default.getTalk);
routes.get('/talks', (0, permissions_1.is)(['ADMIN', 'ADMIN_CONGREGATION', 'TALK_MANAGER']), TalkController_1.default.getTalks);
/* === Programação de fim de semana === */
routes.get('/congregation/:congregation_id/weekendSchedules', (0, permissions_1.is)(['ADMIN_CONGREGATION', 'TALK_MANAGER']), WeekendScheduleController_1.default.getSchedules);
routes.get('/weekendSchedule/:weekendSchedule_id', (0, permissions_1.is)(['ADMIN_CONGREGATION', 'TALK_MANAGER']), WeekendScheduleController_1.default.getSchedule);
routes.post('/congregation/:congregation_id/weekendSchedule', (0, permissions_1.is)(['ADMIN_CONGREGATION', 'TALK_MANAGER']), WeekendScheduleController_1.default.create);
routes.patch('/weekendSchedule', (0, permissions_1.is)(['ADMIN_CONGREGATION', 'TALK_MANAGER']), WeekendScheduleController_1.default.update);
routes.delete('/weekendSchedule/:weekendSchedule_id', (0, permissions_1.is)(['ADMIN_CONGREGATION', 'TALK_MANAGER']), WeekendScheduleController_1.default.delete);
/* === Hospitalidade === */
routes.post("/congregation/:congregation_id/hospitality/weekends", (0, permissions_1.is)(["ADMIN_CONGREGATION", "TALK_MANAGER"]), HospitalityController_1.default.createOrUpdateBatch);
routes.patch("/assignment/:assignment_id/status", (0, permissions_1.is)(["ADMIN_CONGREGATION", "TALK_MANAGER"]), HospitalityController_1.default.updateAssignmentStatus);
routes.delete("/assignment/:assignment_id", (0, permissions_1.is)(["ADMIN_CONGREGATION", "TALK_MANAGER"]), HospitalityController_1.default.deleteAssignment);
routes.delete("/weekend/:weekend_id", (0, permissions_1.is)(["ADMIN_CONGREGATION", "TALK_MANAGER"]), HospitalityController_1.default.deleteWeekend);
/* === Discursos externos === */
routes.post('/congregation/:congregation_id/externalTalks', (0, permissions_1.is)(['ADMIN_CONGREGATION', "TALK_MANAGER"]), ExternalTalkController_1.default.create);
routes.get('/congregation/:congregation_id/externalTalks/', (0, permissions_1.is)(['ADMIN_CONGREGATION', "TALK_MANAGER"]), ExternalTalkController_1.default.getExternalTalks);
routes.get('/congregation/:congregation_id/externalTalks/period', (0, permissions_1.is)(['ADMIN_CONGREGATION', "TALK_MANAGER"]), ExternalTalkController_1.default.getExternalTalksByPeriod);
routes.patch('/externalTalk/:externalTalk_id', (0, permissions_1.is)(['ADMIN_CONGREGATION', "TALK_MANAGER"]), ExternalTalkController_1.default.update);
routes.patch('/externalTalk/:externalTalk_id/status', (0, permissions_1.is)(['ADMIN_CONGREGATION', "TALK_MANAGER"]), ExternalTalkController_1.default.updateStatus);
routes.delete('/externalTalk/:externalTalk_id', (0, permissions_1.is)(['ADMIN_CONGREGATION', "TALK_MANAGER"]), ExternalTalkController_1.default.delete);
/* === Oradores === */
routes.get('/speakers', (0, permissions_1.is)(['ADMIN_CONGREGATION', "TALK_MANAGER"]), SpeakerController_1.default.getSpeakers);
routes.get('/my-congregation/speakers', (0, permissions_1.is)(['ADMIN_CONGREGATION', "TALK_MANAGER"]), SpeakerController_1.default.getPublishersSpeaker);
routes.get('/speaker/:speaker_id', (0, permissions_1.is)(['ADMIN_CONGREGATION', "TALK_MANAGER"]), SpeakerController_1.default.getSpeaker);
routes.post('/speaker', (0, permissions_1.is)(['ADMIN_CONGREGATION', "TALK_MANAGER"]), SpeakerController_1.default.create);
routes.patch('/speaker/:speaker_id', (0, permissions_1.is)(['ADMIN_CONGREGATION', "TALK_MANAGER"]), SpeakerController_1.default.update);
routes.delete('/speaker/:speaker_id', (0, permissions_1.is)(['ADMIN_CONGREGATION', "TALK_MANAGER"]), SpeakerController_1.default.delete);
/* === Compartilhamento de Oradores entre Congregações === */
routes.post('/speakers/share/generate', (0, permissions_1.is)(['ADMIN_CONGREGATION', "TALK_MANAGER"]), SpeakerShareController_1.default.generateToken);
routes.get('/speakers/share/preview/:token', (0, permissions_1.is)(['ADMIN_CONGREGATION', "TALK_MANAGER"]), SpeakerShareController_1.default.previewByToken);
routes.post('/speakers/share/import', (0, permissions_1.is)(['ADMIN_CONGREGATION', "TALK_MANAGER"]), SpeakerShareController_1.default.importByToken);
/* === Field Service Templates === */
routes.post("/field-service/templates/congregation/:congregation_id", (0, permissions_1.is)(["ADMIN_CONGREGATION", "FIELD_SERVICE_MANAGER"]), FieldServiceTemplateController_1.default.create);
routes.get("/field-service/templates/congregation/:congregation_id", (0, permissions_1.is)(["ADMIN_CONGREGATION", "FIELD_SERVICE_MANAGER"]), FieldServiceTemplateController_1.default.getByCongregation);
routes.get("/field-service/templates/:template_id", (0, permissions_1.is)(["ADMIN_CONGREGATION", "FIELD_SERVICE_MANAGER"]), FieldServiceTemplateController_1.default.getOne);
routes.patch("/field-service/templates/:template_id", (0, permissions_1.is)(["ADMIN_CONGREGATION", "FIELD_SERVICE_MANAGER"]), FieldServiceTemplateController_1.default.update);
routes.delete("/field-service/templates/:template_id", (0, permissions_1.is)(["ADMIN_CONGREGATION", "FIELD_SERVICE_MANAGER"]), FieldServiceTemplateController_1.default.delete);
routes.post("/field-service/templates/:template_id/location-overrides", (0, permissions_1.is)(["ADMIN_CONGREGATION", "FIELD_SERVICE_MANAGER"]), FieldServiceTemplateLocationOverrideController_1.default.upsert);
/* === Field Service Schedules === */
routes.post("/field-service/templates/:template_id/schedules", (0, permissions_1.is)(["ADMIN_CONGREGATION", "FIELD_SERVICE_MANAGER"]), FieldServiceScheduleController_1.default.create);
routes.post("/field-service/templates/:template_id/generate-schedules", (0, permissions_1.is)(["ADMIN_CONGREGATION", "FIELD_SERVICE_MANAGER"]), FieldServiceScheduleController_1.default.generateByPeriod);
routes.get("/field-service/templates/:template_id/schedules", (0, permissions_1.is)(["ADMIN_CONGREGATION", "FIELD_SERVICE_MANAGER"]), FieldServiceScheduleController_1.default.getByTemplate);
routes.get("/field-service/schedules/congregation/:congregation_id", (0, permissions_1.is)(["ADMIN_CONGREGATION", "FIELD_SERVICE_MANAGER"]), FieldServiceScheduleController_1.default.getByCongregation);
routes.get("/field-service/schedules/pdf/congregation/:congregation_id", (0, permissions_1.is)(["ADMIN_CONGREGATION", "FIELD_SERVICE_MANAGER"]), FieldServiceScheduleController_1.default.pdf);
routes.get("/field-service/schedules/:schedule_id", (0, permissions_1.is)(["ADMIN_CONGREGATION", "FIELD_SERVICE_MANAGER"]), FieldServiceScheduleController_1.default.getOne);
routes.patch("/field-service/schedules/:schedule_id", (0, permissions_1.is)(["ADMIN_CONGREGATION", "FIELD_SERVICE_MANAGER"]), FieldServiceScheduleController_1.default.update);
routes.delete("/field-service/schedules/:schedule_id", (0, permissions_1.is)(["ADMIN_CONGREGATION", "FIELD_SERVICE_MANAGER"]), FieldServiceScheduleController_1.default.delete);
/* === Field Service Exceptions === */
routes.post("/field-service/exceptions/congregation/:congregation_id", (0, permissions_1.is)(["ADMIN_CONGREGATION", "FIELD_SERVICE_MANAGER"]), FieldServiceExceptionController_1.default.create);
routes.get("/field-service/exceptions/congregation/:congregation_id", (0, permissions_1.is)(["ADMIN_CONGREGATION", "FIELD_SERVICE_MANAGER"]), FieldServiceExceptionController_1.default.getByCongregation);
routes.get("/field-service/exceptions/:exception_id", (0, permissions_1.is)(["ADMIN_CONGREGATION", "FIELD_SERVICE_MANAGER"]), FieldServiceExceptionController_1.default.getOne);
routes.patch("/field-service/exceptions/:exception_id", (0, permissions_1.is)(["ADMIN_CONGREGATION", "FIELD_SERVICE_MANAGER"]), FieldServiceExceptionController_1.default.update);
routes.delete("/field-service/exceptions/:exception_id", (0, permissions_1.is)(["ADMIN_CONGREGATION", "FIELD_SERVICE_MANAGER"]), FieldServiceExceptionController_1.default.delete);
/* === Public Witness Arrangements === */
routes.post("/public-witness/arrangements/congregation/:congregation_id", (0, permissions_1.is)(["ADMIN_CONGREGATION", "PUBLIC_WITNESS_MANAGER"]), PublicWitnessArrangementController_1.default.create);
routes.get("/public-witness/arrangements/congregation/:congregation_id", (0, permissions_1.is)(["ADMIN_CONGREGATION", "PUBLIC_WITNESS_MANAGER"]), PublicWitnessArrangementController_1.default.getByCongregation);
routes.get("/public-witness/arrangements/:arrangement_id", (0, permissions_1.is)(["ADMIN_CONGREGATION", "PUBLIC_WITNESS_MANAGER"]), PublicWitnessArrangementController_1.default.getOne);
routes.patch("/public-witness/arrangements/:arrangement_id", (0, permissions_1.is)(["ADMIN_CONGREGATION", "PUBLIC_WITNESS_MANAGER"]), PublicWitnessArrangementController_1.default.update);
routes.patch("/public-witness/arrangements/:arrangement_id/publishers", (0, permissions_1.is)(["ADMIN_CONGREGATION", "PUBLIC_WITNESS_MANAGER"]), PublicWitnessArrangementController_1.default.updateArrangementPublishers);
routes.patch("/public-witness/arrangements/:arrangement_id/slot-preferences", (0, permissions_1.is)(["ADMIN_CONGREGATION", "PUBLIC_WITNESS_MANAGER"]), PublicWitnessArrangementController_1.default.updateSlotPreferences);
routes.delete("/public-witness/arrangements/:arrangement_id", (0, permissions_1.is)(["ADMIN_CONGREGATION", "PUBLIC_WITNESS_MANAGER"]), PublicWitnessArrangementController_1.default.delete);
/* === Public Witness Schedules === */
routes.post("/public-witness/arrangements/:arrangement_id/schedules", (0, permissions_1.is)(["ADMIN_CONGREGATION", "PUBLIC_WITNESS_MANAGER"]), PublicWitnessScheduleController_1.default.createMultiple);
routes.post("/public-witness/arrangements/:arrangement_id/generate-schedules", (0, permissions_1.is)(["ADMIN_CONGREGATION", "PUBLIC_WITNESS_MANAGER"]), PublicWitnessScheduleController_1.default.generate);
routes.get("/public-witness/arrangements/:arrangement_id/schedules", (0, permissions_1.is)(["ADMIN_CONGREGATION", "PUBLIC_WITNESS_MANAGER"]), PublicWitnessScheduleController_1.default.getByDateRange);
routes.get("/public-witness/schedules/pdf/congregation/:congregation_id", (0, permissions_1.is)(["ADMIN_CONGREGATION", "PUBLIC_WITNESS_MANAGER"]), PublicWitnessScheduleController_1.default.getPdfByCongregation);
routes.get("/public-witness/schedules/congregation/:congregation_id/history", (0, permissions_1.is)(["ADMIN_CONGREGATION", "PUBLIC_WITNESS_MANAGER"]), PublicWitnessScheduleController_1.default.getAssignmentsHistory);
/* === Termos de uso (administração) === */
routes.post("/terms", (0, permissions_1.is)(['ADMIN']), TermsOfUseController_1.default.create);
routes.get("/terms", (0, permissions_1.is)(['ADMIN']), TermsOfUseController_1.default.list);
routes.delete("/terms/:term_id", (0, permissions_1.is)(['ADMIN']), TermsOfUseController_1.default.delete);
/* === Consentimentos LGPD (administração) === */
routes.get("/consent/congregation/:congregation_id", (0, permissions_1.is)(['ADMIN_CONGREGATION']), DataProcessingAgreement_1.default.getByCongregation);
/* === Formulários === */
routes.get('/form-data', (0, permissions_1.is)(['ADMIN_CONGREGATION', 'PUBLISHERS_MANAGER', 'TALK_MANAGER']), FormDataController_1.default.getFormData);
/* === Eventos Especiais === */
routes.get('/congregation/:congregation_id/special-events', (0, permissions_1.is)(['ADMIN', 'ADMIN_CONGREGATION', 'MIDWEEK_MANAGER', 'TALK_MANAGER', 'CLEANING_MANAGER', 'FIELD_SERVICE_MANAGER', 'PUBLIC_WITNESS_MANAGER', 'VIEWER']), SpecialEventController_1.default.list);
routes.post('/congregation/:congregation_id/special-events', (0, permissions_1.is)(['ADMIN', 'ADMIN_CONGREGATION', 'MIDWEEK_MANAGER', 'TALK_MANAGER', 'CLEANING_MANAGER', 'FIELD_SERVICE_MANAGER', 'PUBLIC_WITNESS_MANAGER']), SpecialEventController_1.default.create);
routes.put('/special-events/:id', (0, permissions_1.is)(['ADMIN', 'ADMIN_CONGREGATION', 'MIDWEEK_MANAGER', 'TALK_MANAGER', 'CLEANING_MANAGER', 'FIELD_SERVICE_MANAGER', 'PUBLIC_WITNESS_MANAGER']), SpecialEventController_1.default.update);
routes.delete('/special-events/:id', (0, permissions_1.is)(['ADMIN', 'ADMIN_CONGREGATION', 'MIDWEEK_MANAGER', 'TALK_MANAGER', 'CLEANING_MANAGER', 'FIELD_SERVICE_MANAGER', 'PUBLIC_WITNESS_MANAGER']), SpecialEventController_1.default.delete);
/* === Lembretes e Responsáveis de Programações === */
routes.get("/schedule-reminders/config/congregation/:congregation_id", (0, permissions_1.is)(['ADMIN', 'ADMIN_CONGREGATION', 'MIDWEEK_MANAGER', 'TALK_MANAGER', 'CLEANING_MANAGER', 'FIELD_SERVICE_MANAGER', 'PUBLIC_WITNESS_MANAGER']), scheduleReminderController.getConfig);
routes.put("/schedule-reminders/config/congregation/:congregation_id", (0, permissions_1.is)(['ADMIN', 'ADMIN_CONGREGATION']), scheduleReminderController.updateConfig);
routes.get("/schedule-reminders/responsibles/congregation/:congregation_id", (0, permissions_1.is)(['ADMIN', 'ADMIN_CONGREGATION']), scheduleReminderController.getResponsibles);
routes.post("/schedule-reminders/responsibles/congregation/:congregation_id", (0, permissions_1.is)(['ADMIN', 'ADMIN_CONGREGATION']), scheduleReminderController.updateResponsibles);
routes.get("/schedule-reminders/alerts/congregation/:congregation_id", (0, permissions_1.is)(['ADMIN', 'ADMIN_CONGREGATION', 'MIDWEEK_MANAGER', 'TALK_MANAGER', 'CLEANING_MANAGER', 'FIELD_SERVICE_MANAGER', 'PUBLIC_WITNESS_MANAGER', 'VIEWER']), scheduleReminderController.getAlerts);
/* === Cron Jobs === */
routes.get('/deleteExpiredNotices', gitHubCronAuth_1.verifyGitHubCron, CronJobController_1.default.deleteExpiredNotices);
routes.delete('/cron/clean-old-territoryHistory', gitHubCronAuth_1.verifyGitHubCron, CronJobController_1.default.cleanTerritoryHistory);
routes.delete('/cron/clean-old-schedules', gitHubCronAuth_1.verifyGitHubCron, CronJobController_1.default.cleanOldData);
routes.delete("/cron/clean-field-service-overrides", gitHubCronAuth_1.verifyGitHubCron, CronJobController_1.default.cleanOldFieldService);
routes.delete("/cron/clean-publisher-reminders", gitHubCronAuth_1.verifyGitHubCron, CronJobController_1.default.cleanOldPublisherReminders);
routes.get('/cron/daily-notifications', gitHubCronAuth_1.verifyGitHubCron, CronJobController_1.default.dispatchDailyNotifications);
routes.post('/cron/daily-notifications', gitHubCronAuth_1.verifyGitHubCron, CronJobController_1.default.dispatchDailyNotifications);
routes.get('/cron/schedule-reminders', gitHubCronAuth_1.verifyGitHubCron, CronJobController_1.default.dispatchScheduleReminders);
routes.post('/cron/schedule-reminders', gitHubCronAuth_1.verifyGitHubCron, CronJobController_1.default.dispatchScheduleReminders);
routes.get('/reportsCleanUp', permissions_1.verifyCronSecret, CronJobController_1.default.reportsCleanUp);
routes.get('/backup', permissions_1.verifyCronSecret, CronJobController_1.default.backup);
routes.get("/usage", (0, permissions_1.is)(["ADMIN"]), VercelUsageController_1.default.getUsage);
/* =========================================================
    REUNIÃO DE MEIO DE SEMANA (MIDWEEK SCHEDULE ASSISTANT)
========================================================= */
// Importação do XML da Apostila
routes.post("/midweek/import-xml", (0, permissions_1.is)(["ADMIN", "ADMIN_CONGREGATION", "MIDWEEK_MANAGER"]), multer_1.uploadXml.single("file"), midweekController.importXml.bind(midweekController));
// Programação do Mês e Detalhes da Semana
routes.get("/midweek/schedules/congregation/:congregation_id", (0, permissions_1.is)(["ADMIN", "ADMIN_CONGREGATION", "MIDWEEK_MANAGER", "MIDWEEK_VIEWER"]), midweekController.getMonthSchedules.bind(midweekController));
routes.get("/midweek/schedules/:schedule_id/congregation/:congregation_id", (0, permissions_1.is)(["ADMIN", "ADMIN_CONGREGATION", "MIDWEEK_MANAGER", "MIDWEEK_VIEWER"]), midweekController.getScheduleById.bind(midweekController));
routes.patch("/midweek/schedules/:schedule_id/congregation/:congregation_id", (0, permissions_1.is)(["ADMIN", "ADMIN_CONGREGATION", "MIDWEEK_MANAGER"]), midweekController.updateSchedule.bind(midweekController));
// Partes da Reunião
routes.patch("/midweek/parts/:part_id/congregation/:congregation_id", (0, permissions_1.is)(["ADMIN", "ADMIN_CONGREGATION", "MIDWEEK_MANAGER"]), midweekController.updatePart.bind(midweekController));
routes.post("/midweek/schedules/:schedule_id/parts/congregation/:congregation_id", (0, permissions_1.is)(["ADMIN", "ADMIN_CONGREGATION", "MIDWEEK_MANAGER"]), midweekController.createCustomPart.bind(midweekController));
routes.post("/midweek/schedules/:schedule_id/custom-part/congregation/:congregation_id", (0, permissions_1.is)(["ADMIN", "ADMIN_CONGREGATION", "MIDWEEK_MANAGER"]), midweekController.createCustomPart.bind(midweekController));
routes.delete("/midweek/parts/:part_id/congregation/:congregation_id", (0, permissions_1.is)(["ADMIN", "ADMIN_CONGREGATION", "MIDWEEK_MANAGER"]), midweekController.deletePart.bind(midweekController));
routes.post("/midweek/schedules/:schedule_id/rooms/:room/duplicate/congregation/:congregation_id", (0, permissions_1.is)(["ADMIN", "ADMIN_CONGREGATION", "MIDWEEK_MANAGER"]), midweekController.duplicateStudentPartsForRoom.bind(midweekController));
routes.post("/midweek/schedules/:schedule_id/duplicate-room/congregation/:congregation_id", (0, permissions_1.is)(["ADMIN", "ADMIN_CONGREGATION", "MIDWEEK_MANAGER"]), midweekController.duplicateStudentPartsForRoom.bind(midweekController));
// Sugestões de Publicadores (Histórico e Regras)
routes.get("/midweek/parts/:part_id/suggestions/congregation/:congregation_id", (0, permissions_1.is)(["ADMIN", "ADMIN_CONGREGATION", "MIDWEEK_MANAGER"]), midweekController.getSuggestionsForPart.bind(midweekController));
routes.get("/midweek/schedules/:schedule_id/role-suggestions/congregation/:congregation_id", (0, permissions_1.is)(["ADMIN", "ADMIN_CONGREGATION", "MIDWEEK_MANAGER"]), midweekController.getSuggestionsForRole.bind(midweekController));
// Atribuição Automática Inteligente
routes.post("/midweek/schedules/:schedule_id/auto-assign/congregation/:congregation_id", (0, permissions_1.is)(["ADMIN", "ADMIN_CONGREGATION", "MIDWEEK_MANAGER"]), midweekController.autoAssignSchedule.bind(midweekController));
routes.post("/midweek/schedules/month-auto-assign/congregation/:congregation_id", (0, permissions_1.is)(["ADMIN", "ADMIN_CONGREGATION", "MIDWEEK_MANAGER"]), midweekController.autoAssignMonth.bind(midweekController));
// Qualificações de Publicadores
routes.get("/midweek/publishers/:publisher_id/qualification", (0, permissions_1.is)(["ADMIN", "ADMIN_CONGREGATION", "MIDWEEK_MANAGER"]), midweekController.getPublisherQualification.bind(midweekController));
routes.patch("/midweek/publishers/:publisher_id/qualification", (0, permissions_1.is)(["ADMIN", "ADMIN_CONGREGATION", "MIDWEEK_MANAGER"]), midweekController.updatePublisherQualification.bind(midweekController));
routes.put("/midweek/publishers/:publisher_id/qualification", (0, permissions_1.is)(["ADMIN", "ADMIN_CONGREGATION", "MIDWEEK_MANAGER"]), midweekController.updatePublisherQualification.bind(midweekController));
// Ausências e Indisponibilidades
routes.get("/midweek/unavailabilities/congregation/:congregation_id", (0, permissions_1.is)(["ADMIN", "ADMIN_CONGREGATION", "MIDWEEK_MANAGER", "PUBLISHERS_MANAGER", "PUBLIC_WITNESS_MANAGER", "FIELD_SERVICE_MANAGER", "TALK_MANAGER"]), midweekController.getUnavailabilities.bind(midweekController));
routes.post("/midweek/unavailabilities", (0, permissions_1.is)(["ADMIN", "ADMIN_CONGREGATION", "MIDWEEK_MANAGER", "PUBLISHERS_MANAGER", "PUBLIC_WITNESS_MANAGER", "FIELD_SERVICE_MANAGER", "TALK_MANAGER"]), midweekController.createUnavailability.bind(midweekController));
routes.delete("/midweek/unavailabilities/:unavailability_id", (0, permissions_1.is)(["ADMIN", "ADMIN_CONGREGATION", "MIDWEEK_MANAGER", "PUBLISHERS_MANAGER", "PUBLIC_WITNESS_MANAGER", "FIELD_SERVICE_MANAGER", "TALK_MANAGER"]), midweekController.deleteUnavailability.bind(midweekController));
// Partes Mecânicas (Meeting Duties)
routes.get("/congregations/:congregation_id/mechanical-config", (0, permissions_1.is)(["ADMIN", "ADMIN_CONGREGATION"]), mechanicalController.getConfig.bind(mechanicalController));
routes.put("/congregations/:congregation_id/mechanical-config", (0, permissions_1.is)(["ADMIN", "ADMIN_CONGREGATION"]), mechanicalController.saveConfig.bind(mechanicalController));
routes.get("/congregations/:congregation_id/mechanical-schedules", (0, permissions_1.is)(["ADMIN", "ADMIN_CONGREGATION", "PUBLISHERS_VIEWER", "PUBLISHERS_MANAGER"]), mechanicalController.getMonthSchedules.bind(mechanicalController));
routes.post("/congregations/:congregation_id/mechanical-schedules/generate", (0, permissions_1.is)(["ADMIN", "ADMIN_CONGREGATION"]), mechanicalController.autoAssignMonth.bind(mechanicalController));
routes.post("/congregations/:congregation_id/mechanical-schedules/toggle-week", (0, permissions_1.is)(["ADMIN", "ADMIN_CONGREGATION"]), mechanicalController.toggleWeekMeeting.bind(mechanicalController));
routes.put("/mechanical-assignments/:assignment_id", (0, permissions_1.is)(["ADMIN", "ADMIN_CONGREGATION"]), mechanicalController.updateAssignment.bind(mechanicalController));
routes.get("/congregations/:congregation_id/mechanical-suggestions", (0, permissions_1.is)(["ADMIN", "ADMIN_CONGREGATION"]), mechanicalController.getSuggestions.bind(mechanicalController));
routes.get("/congregations/:congregation_id/mechanical-qualifications", (0, permissions_1.is)(["ADMIN", "ADMIN_CONGREGATION"]), mechanicalController.getQualifications.bind(mechanicalController));
routes.post("/congregations/:congregation_id/mechanical-qualifications/toggle", (0, permissions_1.is)(["ADMIN", "ADMIN_CONGREGATION"]), mechanicalController.toggleQualification.bind(mechanicalController));
exports.default = routes;
