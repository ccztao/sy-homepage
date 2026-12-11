export type ModuleId =
    | "recent"
    | "favorites"
    | "notebooks"
    | "heatmap"
    | "calendar"
    | "almanac"
    | "tasks"
    | "reminders"
    | "weather"
    | "checkin"
    | "doctask";

export interface HomeModule {
    id: ModuleId;
    labelKey: string;
    sourceKey?: string;
}

export const HOME_MODULES: HomeModule[] = [
    { id: "recent", labelKey: "moduleRecent" },
    { id: "favorites", labelKey: "moduleFavorites" },
    { id: "notebooks", labelKey: "moduleNotebooks" },
    { id: "heatmap", labelKey: "moduleHeatmap" },
    { id: "calendar", labelKey: "moduleCalendar" },
    { id: "almanac", labelKey: "moduleAlmanac" },
    { id: "tasks", labelKey: "moduleTasks", sourceKey: "moduleTasksSource" },
    { id: "reminders", labelKey: "moduleReminders", sourceKey: "moduleRemindersSource" },
    { id: "weather", labelKey: "moduleWeather", sourceKey: "moduleWeatherSource" },
    { id: "checkin", labelKey: "moduleCheckin", sourceKey: "moduleCheckinSource" },
    { id: "doctask", labelKey: "moduleDocTasks", sourceKey: "moduleDocTasksSource" },
];

export const DEFAULT_MODULES: ModuleId[] = HOME_MODULES.map(module => module.id);

/** Document tasks are opt-in, so they are not part of the default custom dashboard. */
export const DEFAULT_CUSTOM_MODULES: ModuleId[] = DEFAULT_MODULES.filter(id => id !== "doctask");

export type ModuleSize = "1x1" | "1x2" | "2x1" | "2x2" | "1x3" | "3x1" | "2x3" | "3x2";

export const MODULE_SIZES: ModuleSize[] = ["1x1", "1x2", "1x3", "2x1", "2x2", "2x3", "3x1", "3x2"];

export const DEFAULT_MODULE_SIZES: Record<ModuleId, ModuleSize> = {
    recent: "2x2",
    favorites: "1x1",
    notebooks: "1x2",
    heatmap: "2x1",
    calendar: "2x2",
    almanac: "1x1",
    tasks: "2x2",
    reminders: "2x1",
    weather: "2x1",
    checkin: "2x2",
    doctask: "2x1",
};

export function parseModuleSize(value: unknown): ModuleSize {
    return MODULE_SIZES.includes(value as ModuleSize) ? (value as ModuleSize) : "1x1";
}
