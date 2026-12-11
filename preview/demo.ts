import { HomeView } from "../src/home/view";
import { SYH_ICONS } from "../src/home/icons";
import { createT } from "../src/home/i18n";
import zh from "../public/i18n/zh_CN.json";
import type { HomeData, HomePort, SearchHit, WeatherInfo } from "../src/home/types";

const now = Date.now();
const minutes = (value: number) => Math.floor((now - value * 60_000) / 1000);
const dayKey = (date: Date): string =>
    `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
const heatmap = Array.from({ length: 364 }, (_, index) => {
    const date = new Date();
    date.setDate(date.getDate() - index);
    return { date: dayKey(date).replace(/-/g, ""), count: [0, 0, 1, 0, 2, 0, 0, 3, 0, 1][index % 10] };
});
const dailyNotes = [4, 11, 17, 23, 28].map((day, index) => {
    const date = new Date();
    date.setDate(day);
    const key = dayKey(date);
    return { id: `daily-${index}`, date: key, title: key };
});
const customNow = new Date();

const data: HomeData = {
    stats: { docs: 128, words: 126400, notebooks: 6 },
    notebooks: [
        { id: "1", name: "工作", icon: "", docCount: 24 },
        { id: "2", name: "学习", icon: "", docCount: 18 },
        { id: "3", name: "阅读", icon: "", docCount: 12 },
        { id: "4", name: "生活", icon: "", docCount: 9 },
        { id: "5", name: "灵感", icon: "", docCount: 7 },
        { id: "6", name: "归档", icon: "", docCount: 58 },
    ],
    recent: [
        {
            id: "d1",
            title: "项目计划",
            icon: "",
            notebookId: "1",
            notebookName: "工作",
            parentPath: "项目",
            modifiedAt: minutes(3),
            bookmarked: true,
            fromRecent: true,
        },
        {
            id: "d2",
            title: "设计规范笔记",
            icon: "",
            notebookId: "1",
            notebookName: "工作",
            parentPath: "规范",
            modifiedAt: minutes(48),
            bookmarked: true,
            fromRecent: true,
        },
        {
            id: "d3",
            title: "阅读笔记：设计中的设计",
            icon: "1f4d8",
            notebookId: "3",
            notebookName: "阅读",
            parentPath: "设计",
            modifiedAt: minutes(150),
            bookmarked: false,
            fromRecent: true,
        },
        {
            id: "d4",
            title: "十一月复盘",
            icon: "",
            notebookId: "4",
            notebookName: "生活",
            parentPath: "复盘",
            modifiedAt: minutes(60 * 26),
            bookmarked: false,
            fromRecent: true,
        },
        {
            id: "d5",
            title: "英语学习计划",
            icon: "",
            notebookId: "2",
            notebookName: "学习",
            parentPath: "英语",
            modifiedAt: minutes(60 * 24 * 2.2),
            bookmarked: false,
            fromRecent: true,
        },
        {
            id: "d6",
            title: "周会记录",
            icon: "",
            notebookId: "1",
            notebookName: "工作",
            parentPath: "会议",
            modifiedAt: minutes(60 * 24 * 4),
            bookmarked: false,
            fromRecent: true,
        },
        {
            id: "d7",
            title: "灵感板",
            icon: "1f3a8",
            notebookId: "5",
            notebookName: "灵感",
            parentPath: "视觉",
            modifiedAt: minutes(60 * 24 * 6),
            bookmarked: false,
            fromRecent: true,
        },
        {
            id: "d8",
            title: "城市观察",
            icon: "",
            notebookId: "4",
            notebookName: "生活",
            parentPath: "观察",
            modifiedAt: minutes(60 * 24 * 12),
            bookmarked: false,
            fromRecent: true,
        },
        {
            id: "d9",
            title: "材料清单",
            icon: "",
            notebookId: "1",
            notebookName: "工作",
            parentPath: "项目",
            modifiedAt: minutes(60 * 24 * 15),
            bookmarked: false,
            fromRecent: true,
        },
        {
            id: "d10",
            title: "旅行计划",
            icon: "1f5fa",
            notebookId: "4",
            notebookName: "生活",
            parentPath: "旅行",
            modifiedAt: minutes(60 * 24 * 19),
            bookmarked: false,
            fromRecent: true,
        },
    ],
    heatmap,
    tasks: [
        { id: "t1", title: "整理项目资料", status: "todo", date: "2026-11-22", projectName: "工作", projectDocId: "d1" },
        { id: "t2", title: "准备周会", status: "todo", date: "2026-11-27", projectName: "工作" },
        { id: "t3", title: "阅读清单", status: "todo", projectName: "阅读" },
    ],
    docTasks: [
        { id: "dt1", text: "整理项目资料", docId: "d1", docTitle: "项目计划", notebookId: "1", notebookName: "工作", hpath: "工作/项目计划", updated: Date.now(), completed: false },
        { id: "dt2", text: "确认设计规范", docId: "d2", docTitle: "设计规范笔记", notebookId: "1", notebookName: "工作", hpath: "工作/设计规范", updated: Date.now(), completed: false },
        { id: "dt3", text: "读完《设计中的设计》第三章", docId: "d3", docTitle: "阅读笔记", notebookId: "2", notebookName: "阅读", hpath: "阅读/阅读笔记", updated: Date.now(), completed: true },
    ],
    checkins: [
        { id: "c1", title: "读书", color: "#7c5cf3", target: 3, unit: "次", count: 2, success: false },
        { id: "c2", title: "跑步", color: "#20b084", target: 1, unit: "次", count: 1, success: true },
        { id: "c3", title: "冥想", color: "#e08a45", target: 1, unit: "次", count: 0, success: false },
    ],
    reminders: [
        {
            id: "r1",
            kind: "birthday",
            name: "家人",
            title: "生日",
            date: dayKey(new Date(customNow.getTime() + 86_400_000)),
            days: 1,
            years: 35,
        },
        {
            id: "r2",
            kind: "anniversary",
            name: "朋友",
            title: "纪念日",
            date: dayKey(new Date(customNow.getTime() + 8 * 86_400_000)),
            days: 8,
            years: 2,
        },
    ],
    dailyNotes,
    updatedAt: now,
};

const titleHits: SearchHit[] = [
    { id: "d1", title: "建筑设计防火规范-GB50016-2014", icon: "", notebookId: "6", notebookName: "建筑", parentPath: "规范" },
    { id: "d2", title: "建筑室外灯光", icon: "", notebookId: "6", notebookName: "建筑", parentPath: "规范" },
    { id: "d3", title: "建筑防火通用规范 GB55037-2022", icon: "", notebookId: "6", notebookName: "建筑", parentPath: "规范" },
    { id: "d4", title: "建筑做法", icon: "", notebookId: "6", notebookName: "建筑", parentPath: "知识总结" },
    { id: "d5", title: "办公建筑设计标准 JGJ/T67-2019", icon: "", notebookId: "6", notebookName: "建筑", parentPath: "规范" },
    { id: "d6", title: "建筑与市政工程无障碍通用规范 GB55019-2021", icon: "", notebookId: "6", notebookName: "建筑", parentPath: "规范" },
    { id: "d7", title: "民用建筑通用规范 GB55031-2022", icon: "", notebookId: "6", notebookName: "建筑", parentPath: "规范" },
    { id: "d8", title: "建筑专业负责人", icon: "", notebookId: "6", notebookName: "建筑", parentPath: "其他相关" },
    { id: "d9", title: "建筑构造节点", icon: "", notebookId: "6", notebookName: "建筑", parentPath: "构造" },
    { id: "d10", title: "建筑防水做法", icon: "", notebookId: "6", notebookName: "建筑", parentPath: "构造" },
    { id: "d11", title: "建筑节能设计标准", icon: "", notebookId: "6", notebookName: "建筑", parentPath: "规范" },
    { id: "d12", title: "建筑材料清单", icon: "", notebookId: "6", notebookName: "建筑", parentPath: "材料" },
];

const demoWeather: WeatherInfo = {
    city: {
        name: "杭州",
        admin1: "浙江",
        country: "中国",
        latitude: 30.29365,
        longitude: 120.16142,
        timezone: "Asia/Shanghai",
    },
    temperature: 18,
    apparent: 17,
    humidity: 62,
    wind: 8,
    code: 1,
    isDay: true,
    high: 23,
    low: 12,
    updatedAt: Date.now(),
};

const port: HomePort = {
    load: async () => {
        await new Promise(resolve => setTimeout(resolve, 120));
        return data;
    },
    search: async (keyword, _notebooks, page = 1) => {
        await new Promise(resolve => setTimeout(resolve, 80));
        const all = titleHits.filter(hit => hit.title.includes(keyword));
        const start = (page - 1) * 8;
        return { hits: all.slice(start, start + 8), total: all.length };
    },
    openDoc: id => console.log("open doc", id),
    revealNotebook: id => console.log("reveal notebook", id),
    toggleFavorite: async (id, favorite) => console.log("favorite", id, favorite),
    setSearchTarget: id => console.log("search target", id),
    openWebSearch: url => console.log("web search", url),
    openNativeSearch: query => console.log("native search", query),
    setPageMode: mode => console.log("page mode", mode),
    setCustomModules: ids => console.log("custom modules", ids),
    setModuleSize: (id, size) => console.log("module size", id, size),
    ensureDailyNote: async date => {
        console.log("ensure daily note", date);
        return "d1";
    },
    setTaskDone: async (id, done) => console.log("task done", id, done),
    toggleCheckin: async (id, date) => console.log("check-in", id, date),
    loadWeather: async () => demoWeather,
    newDoc: () => console.log("new doc"),
    openSettings: () => console.log("settings"),
};

document.body.insertAdjacentHTML(
    "afterbegin",
    `<svg xmlns="http://www.w3.org/2000/svg" style="position:absolute;width:0;height:0;overflow:hidden">${SYH_ICONS}</svg>`
);

const t = createT(zh as Record<string, unknown>);
const host = document.getElementById("app") as HTMLElement;
const mode = new URLSearchParams(location.search).get("mode") === "custom" ? "custom" : "classic";
const view = new HomeView(
    host,
    port,
    {
        autoOpen: true,
        topBar: true,
        lunar: true,
        excludedNotebooks: [],
        searchTarget: "local",
        pageMode: mode,
        customModules: [
            "recent",
            "favorites",
            "weather",
            "checkin",
            "notebooks",
            "heatmap",
            "calendar",
            "almanac",
            "tasks",
            "reminders",
            "doctask",
        ],
        showWash: true,
        weatherCity: demoWeather.city,
        customSizes: {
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
        },
    },
    t,
    true
);
view.mount();

const params = new URLSearchParams(location.search);
const query = params.get("search");
if (query) {
    window.setTimeout(() => {
        const input = host.querySelector<HTMLInputElement>('[data-role="input"]');
        if (!input) return;
        input.value = query;
        input.dispatchEvent(new Event("input", { bubbles: true }));
    }, 500);
}
