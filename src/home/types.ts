import { DEFAULT_CUSTOM_MODULES, DEFAULT_MODULE_SIZES, type ModuleSize } from "./modules";
export interface NotebookInfo {
    id: string;
    name: string;
    icon: string;
    docCount: number;
}

export interface RecentDoc {
    id: string;
    title: string;
    icon: string;
    notebookId: string;
    notebookName: string;
    parentPath: string;
    modifiedAt: number;
    bookmarked: boolean;
    fromRecent: boolean;
}

export interface HomeStats {
    docs: number;
    words: number;
    notebooks: number;
}

export type PageMode = "classic" | "custom";

export interface HeatDay {
    date: string;
    count: number;
}

export interface HomeTask {
    id: string;
    title: string;
    status: string;
    date?: string;
    projectName?: string;
    priority?: string;
    docId?: string;
    projectDocId?: string;
    blockId?: string;
}

export interface Reminder {
    id: string;
    kind: "birthday" | "anniversary";
    name: string;
    title: string;
    date: string;
    days: number;
    years?: number;
    lunar?: boolean;
    docId?: string;
}

export interface DailyNote {
    id: string;
    date: string;
    title: string;
}

export interface WeatherCity {
    name: string;
    latitude: number;
    longitude: number;
    timezone?: string;
    admin1?: string;
    country?: string;
}

export interface WeatherInfo {
    city: WeatherCity;
    temperature: number;
    apparent: number;
    humidity: number;
    wind: number;
    code: number;
    isDay: boolean;
    high: number;
    low: number;
    updatedAt: number;
}

export interface HomeCheckin {
    id: string;
    title: string;
    color: string;
    target: number;
    unit: string;
    count: number;
    success: boolean;
}

export interface HomeDocTask {
    id: string;
    text: string;
    docId: string;
    docTitle: string;
    notebookId: string;
    notebookName: string;
    hpath: string;
    updated: number;
    completed: boolean;
}

export interface HomeData {
    stats: HomeStats;
    recent: RecentDoc[];
    notebooks: NotebookInfo[];
    heatmap: HeatDay[];
    tasks: HomeTask[];
    reminders: Reminder[];
    checkins: HomeCheckin[];
    docTasks: HomeDocTask[];
    dailyNotes: DailyNote[];
    updatedAt: number;
}

export interface SearchHit {
    id: string;
    title: string;
    icon: string;
    notebookId: string;
    notebookName: string;
    parentPath: string;
}

export interface SearchResult {
    hits: SearchHit[];
    total: number;
}

export interface HomeSettings {
    autoOpen: boolean;
    topBar: boolean;
    lunar: boolean;
    excludedNotebooks: string[];
    searchTarget: string;
    pageMode: PageMode;
    customModules: string[];
    customSizes: Record<string, ModuleSize>;
    weatherCity: WeatherCity | null;
    docTaskNotebooks: string[];
    docTaskHideManaged: boolean;
    docTaskOnlyTodo: boolean;
    docTaskLimit: number;
    showWash: boolean;
}

export const DEFAULT_SETTINGS: HomeSettings = {
    autoOpen: true,
    topBar: true,
    lunar: true,
    excludedNotebooks: [],
    searchTarget: "local",
    pageMode: "classic",
    customModules: [...DEFAULT_CUSTOM_MODULES],
    customSizes: { ...DEFAULT_MODULE_SIZES },
    weatherCity: null,
    docTaskNotebooks: [],
    docTaskHideManaged: true,
    docTaskOnlyTodo: true,
    docTaskLimit: 50,
    showWash: true,
};

export const SEARCH_PAGE_SIZE = 8;

export interface HomePort {
    load(): Promise<HomeData>;
    search(keyword: string, notebooks: NotebookInfo[], page?: number): Promise<SearchResult>;
    openDoc(id: string): void;
    revealNotebook(id: string): void;
    toggleFavorite(id: string, favorite: boolean): Promise<void>;
    setPageMode(mode: PageMode): void;
    setCustomModules(ids: string[]): void;
    setModuleSize(id: string, size: string): void;
    ensureDailyNote(date: string): Promise<string>;
    setTaskDone(id: string, done: boolean): Promise<void>;
    toggleCheckin(id: string, date: string): Promise<void>;
    notifyTaskManager?: () => void;
    loadWeather(force?: boolean): Promise<WeatherInfo | null>;
    setSearchTarget(id: string): void;
    openWebSearch(url: string): void;
    openNativeSearch(query: string): void;
    newDoc(): void;
    openSettings(): void;
}
