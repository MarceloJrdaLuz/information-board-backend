import { CleaningScheduleMode } from "../../types/cleaning";

export type ParamsConfigCreate = {
    congregation_id: string;
};

export type BodyConfigCreate = {
    mode: CleaningScheduleMode;
    showGroupMembers?: boolean;
};

export type ParamsConfigUpdate = {
    config_id: string;
};

export type BodyConfigUpdate = {
    mode?: CleaningScheduleMode;
    showGroupMembers?: boolean;
};

export type ParamsGetCongregationConfig = {
    congregation_id: string;
};
