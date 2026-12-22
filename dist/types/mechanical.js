"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.MechanicalRoleLabels = exports.MechanicalRole = exports.MechanicalMeetingType = void 0;
var MechanicalMeetingType;
(function (MechanicalMeetingType) {
    MechanicalMeetingType["MIDWEEK"] = "MIDWEEK";
    MechanicalMeetingType["WEEKEND"] = "WEEKEND";
})(MechanicalMeetingType = exports.MechanicalMeetingType || (exports.MechanicalMeetingType = {}));
var MechanicalRole;
(function (MechanicalRole) {
    MechanicalRole["ATTENDANT"] = "ATTENDANT";
    MechanicalRole["SOUND"] = "SOUND";
    MechanicalRole["MEDIA"] = "MEDIA";
    MechanicalRole["SOUND_AND_MEDIA"] = "SOUND_AND_MEDIA";
    MechanicalRole["ROVING_MIC"] = "ROVING_MIC";
    MechanicalRole["STAGE_MIC"] = "STAGE_MIC";
    MechanicalRole["OPEN_HALL"] = "OPEN_HALL";
    MechanicalRole["CLOSE_HALL"] = "CLOSE_HALL";
    MechanicalRole["OPEN_AND_CLOSE_HALL"] = "OPEN_AND_CLOSE_HALL";
})(MechanicalRole = exports.MechanicalRole || (exports.MechanicalRole = {}));
exports.MechanicalRoleLabels = {
    [MechanicalRole.ATTENDANT]: "Indicador",
    [MechanicalRole.SOUND]: "Som",
    [MechanicalRole.MEDIA]: "Mídias",
    [MechanicalRole.SOUND_AND_MEDIA]: "Som e Mídias",
    [MechanicalRole.ROVING_MIC]: "Microfone Volante",
    [MechanicalRole.STAGE_MIC]: "Pedestal",
    [MechanicalRole.OPEN_HALL]: "Abrir o Salão",
    [MechanicalRole.CLOSE_HALL]: "Fechar o Salão",
    [MechanicalRole.OPEN_AND_CLOSE_HALL]: "Abrir e Fechar o Salão"
};
