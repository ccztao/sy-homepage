import type { T } from "./i18n";

const LUNAR_DAYS = [
    "",
    "初一",
    "初二",
    "初三",
    "初四",
    "初五",
    "初六",
    "初七",
    "初八",
    "初九",
    "初十",
    "十一",
    "十二",
    "十三",
    "十四",
    "十五",
    "十六",
    "十七",
    "十八",
    "十九",
    "二十",
    "廿一",
    "廿二",
    "廿三",
    "廿四",
    "廿五",
    "廿六",
    "廿七",
    "廿八",
    "廿九",
    "三十",
];

export function escapeHtml(value: string): string {
    return value
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#39;");
}

export function escapeRegExp(value: string): string {
    return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Escapes the title, then wraps query matches in <mark>. */
export function highlightMatch(text: string, keyword: string): string {
    const safe = escapeHtml(text);
    const query = keyword.trim();
    if (!query) return safe;
    const pattern = new RegExp(`(${escapeRegExp(escapeHtml(query))})`, "gi");
    return safe.replace(pattern, "<mark>$1</mark>");
}

export function greetingKey(date: Date): string {
    const hour = date.getHours();
    if (hour < 5) return "greetingLateNight";
    if (hour < 8) return "greetingMorning";
    if (hour < 11) return "greetingForenoon";
    if (hour < 13) return "greetingNoon";
    if (hour < 18) return "greetingAfternoon";
    return "greetingEvening";
}

function lunarDate(date: Date, zh: boolean): string {
    try {
        const formatter = new Intl.DateTimeFormat(zh ? "zh-CN-u-ca-chinese" : "en-US-u-ca-chinese", {
            month: "long",
            day: "numeric",
        });
        const parts = formatter.formatToParts(date);
        const month = parts.find(part => part.type === "month")?.value || "";
        const day = Number(parts.find(part => part.type === "day")?.value || 0);
        if (!month || !day) return "";
        if (!zh) return `${month} ${day}`;
        return month + (LUNAR_DAYS[day] || String(day));
    } catch {
        return "";
    }
}

/** "2026 年 11 月 28 日 · 星期六 · 农历十月二十" / "Saturday, November 28, 2026 · Lunar Tenth Month 20" */
export function formatDateLine(date: Date, showLunar: boolean, zh: boolean, t: T): string {
    let dateText: string;
    let weekday: string;
    if (zh) {
        dateText = `${date.getFullYear()} 年 ${date.getMonth() + 1} 月 ${date.getDate()} 日`;
        weekday = new Intl.DateTimeFormat("zh-CN", { weekday: "long" }).format(date);
    } else {
        dateText = new Intl.DateTimeFormat("en-US", { year: "numeric", month: "long", day: "numeric" }).format(date);
        weekday = new Intl.DateTimeFormat("en-US", { weekday: "long" }).format(date);
    }
    let line = zh ? `${dateText} · ${weekday}` : `${weekday}, ${dateText}`;
    if (showLunar) {
        const lunar = lunarDate(date, zh);
        if (lunar) line += zh ? ` · ${t("lunar")}${lunar}` : ` · ${t("lunar")} ${lunar}`;
    }
    return line;
}

function pad2(value: number): string {
    return value < 10 ? `0${value}` : String(value);
}

/** Timestamps are unix seconds. */
export function relativeTime(seconds: number, t: T, zh: boolean, now = Date.now()): string {
    const timestamp = Number(seconds) * 1000;
    if (!timestamp) return "";
    const diff = Math.max(0, now - timestamp);
    const minutes = Math.floor(diff / 60_000);
    if (minutes < 1) return t("timeJustNow");
    if (minutes < 60) return t("timeMinutesAgo", minutes);
    const hours = Math.floor(minutes / 60);
    if (hours < 24) return t("timeHoursAgo", hours);

    const nowDate = new Date(now);
    const date = new Date(timestamp);
    const startOfToday = new Date(nowDate.getFullYear(), nowDate.getMonth(), nowDate.getDate()).getTime();
    const startOfDay = new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
    const days = Math.max(1, Math.round((startOfToday - startOfDay) / 86_400_000));
    if (days === 1) return t("timeYesterday");
    if (days < 7) return t("timeDaysAgo", days);

    if (date.getFullYear() !== nowDate.getFullYear()) {
        return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
    }
    if (zh) return `${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
    return new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric" }).format(date);
}

export function formatWordCount(words: number): { value: string; unit: "plain" | "wan" } {
    const count = Number.isFinite(words) ? Math.max(0, Math.round(words)) : 0;
    if (count >= 10_000) {
        const value = (count / 10_000).toFixed(1).replace(/\.0$/, "");
        return { value, unit: "wan" };
    }
    return { value: count.toLocaleString("zh-CN"), unit: "plain" };
}

export function formatNumber(value: number): string {
    return (Number.isFinite(value) ? Math.max(0, Math.round(value)) : 0).toLocaleString("zh-CN");
}

/** "/工作项目/详图/C11" -> "工作项目 / 详图" */
export function parentPath(hpath: string): string {
    const segments = String(hpath || "")
        .split("/")
        .map(part => part.trim())
        .filter(Boolean);
    segments.pop();
    return segments.join(" / ");
}

export function joinMeta(...parts: Array<string | undefined | null>): string {
    return parts.filter(Boolean).join(" · ");
}
