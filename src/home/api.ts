import { fetchSyncPost } from "siyuan";
import { Lunar, Solar } from "lunar-javascript";
import { parentPath } from "./format";
import type { DailyNote, HeatDay, HomeCheckin, HomeData, HomeDocTask, HomeStats, HomeTask, NotebookInfo, RecentDoc, Reminder, SearchHit, SearchResult } from "./types";
import { isCheckinDone } from "./checkin";

interface RawNotebook {
    id: string;
    name: string;
    icon?: string;
    closed?: boolean;
}

interface BlockRow {
    id: string;
    content?: string;
    box?: string;
    hpath?: string;
    ial?: string;
}

interface SearchBlock {
    id?: string;
    rootID?: string;
    type?: string;
    content?: string;
    box?: string;
    hPath?: string;
    ial?: { title?: string };
}

interface SearchResponse {
    blocks?: SearchBlock[];
    matchedRootCount?: number;
}

interface FavoriteRow {
    doc_id: string;
    content?: string;
    box?: string;
    hpath?: string;
    updated?: string;
    ial?: string;
}

interface ModifiedRow {
    id: string;
    content?: string;
    box?: string;
    hpath?: string;
    updated?: string;
    ial?: string;
}

const FAVORITE_ATTR = "custom-sy-homepage-fav";
const CHECKIN_PATH = "/data/storage/petal/sy-task-manage/checkins.json";

function dateKey(date: Date): string {
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

async function api<T>(url: string, payload: Record<string, unknown> = {}): Promise<T> {
    const response: any = await fetchSyncPost(url, payload);
    if (!response || response.code !== 0) {
        throw new Error(response?.msg || `Request failed: ${url}`);
    }
    return response.data as T;
}

async function sql<T = BlockRow>(stmt: string): Promise<T[]> {
    const rows = await api<unknown>("/api/query/sql", { stmt });
    return Array.isArray(rows) ? (rows as T[]) : [];
}

function sqlString(value: string): string {
    return `'${value.replace(/'/g, "''")}'`;
}

function docIcon(ial: string | undefined): string {
    if (!ial) return "";
    const match = /(?:^|\s)icon="([^"]+)"/.exec(ial);
    return match ? match[1] : "";
}

/** blocks.updated is YYYYMMDDHHmmss in workspace local time. */
function parseUpdated(value: string | undefined): number {
    if (!value || value.length < 14) return 0;
    const year = Number(value.slice(0, 4));
    const month = Number(value.slice(4, 6)) - 1;
    const day = Number(value.slice(6, 8));
    const hour = Number(value.slice(8, 10));
    const minute = Number(value.slice(10, 12));
    const second = Number(value.slice(12, 14));
    const date = new Date(year, month, day, hour, minute, second);
    return Number.isNaN(date.getTime()) ? 0 : Math.floor(date.getTime() / 1000);
}

export interface DocTaskOptions {
    notebooks?: string[];
    hideManaged?: boolean;
    onlyTodo?: boolean;
    limit?: number;
}

export interface HomeLoadOptions {
    modules?: string[];
    pageMode?: "classic" | "custom";
}

interface DocTaskRow {
    id: string;
    content?: string;
    markdown?: string;
    root_id?: string;
    box?: string;
    hpath?: string;
    updated?: string;
}

async function loadDocTasks(options: DocTaskOptions = {}): Promise<HomeDocTask[]> {
    const selected = (options.notebooks || []).filter(
        id => typeof id === "string" && /^[\w-]+$/.test(id)
    );
    const boxClause = selected.length
        ? ` AND box IN (${selected.map(sqlString).join(",")})`
        : "";
    const stateClause =
        options.onlyTodo === false
            ? " AND markdown LIKE '- [%]%'"
            : " AND markdown LIKE '- [ ]%'";
    const limit = Math.max(1, Math.min(200, Math.floor(Number(options.limit) || 50)));
    const [rows, managedTasks, notebooks] = await Promise.all([
        sql<DocTaskRow>(
            "SELECT id, content, markdown, root_id, box, hpath, updated FROM blocks " +
                `WHERE type = 'i' AND subtype = 't'${stateClause}${boxClause} ` +
                `AND length(trim(content)) > 0 ORDER BY updated DESC LIMIT ${limit}`
        ),
        options.hideManaged === false
            ? Promise.resolve<TaskRecord[]>([])
            : readPluginJson<TaskRecord[]>("/data/storage/petal/sy-task-manage/tasks.json"),
        fetchNotebooks(),
    ]);
    const managed = new Set(
        (managedTasks || []).map(task => task.blockId).filter((id): id is string => Boolean(id))
    );
    const notebookNames = new Map(notebooks.map(item => [item.id, item.name]));
    return rows
        .filter(row => row && row.id && !managed.has(row.id))
        .map(row => {
            const markdown = (row.markdown || "").trim();
            const text =
                (row.content || "").replace(/\s+/g, " ").trim() ||
                markdown.replace(/^- \[[ xX]\]\s*/, "").trim();
            const path = (row.hpath || "").replace(/^\/+/, "");
            const docTitle = path.split("/").filter(Boolean).pop() || path || row.root_id || "";
            return {
                id: row.id,
                text,
                docId: row.root_id || "",
                docTitle,
                notebookId: row.box || "",
                notebookName: notebookNames.get(row.box || "") || "",
                hpath: path,
                updated: parseUpdated(row.updated),
                completed: /^- \[[xX]\]/.test(markdown),
            };
        })
        .filter(row => row.text && row.docId);
}

export async function loadHomeData(
    limit = 10,
    excludedNotebooks: string[] = [],
    docTaskOptions: DocTaskOptions = {},
    loadOptions: HomeLoadOptions = {}
): Promise<HomeData> {
    const excludedClause = excludedNotebooks.length
        ? ` AND box NOT IN (${excludedNotebooks.map(sqlString).join(",")})`
        : "";
    const selectedModules = loadOptions.modules || [];
    const customMode = loadOptions.pageMode !== "classic";
    const need = (id: string) => customMode && (selectedModules.length === 0 || selectedModules.includes(id));
    const [notebookResult, counts, statsRows, favoriteRows, modifiedRows, heatRows, dailyRows, tasks, reminders, checkins, docTasks] = await Promise.all([
        api<{ notebooks?: RawNotebook[] }>("/api/notebook/lsNotebooks"),
        sql("SELECT box, COUNT(*) AS c FROM blocks WHERE type = 'd' GROUP BY box"),
        sql(
            "SELECT (SELECT COUNT(*) FROM blocks WHERE type = 'd') AS docs, " +
                "(SELECT SUM(length) FROM blocks WHERE type IN ('p', 'h', 'l', 'i', 't')) AS words"
        ),
        sql<FavoriteRow>(
            `SELECT b.id AS doc_id, b.content, b.box, b.hpath, b.updated, b.ial ` +
                `FROM attributes a JOIN blocks b ON b.id = a.block_id ` +
                `WHERE a.name = ${sqlString(FAVORITE_ATTR)} AND a.value != '' AND b.type = 'd' ` +
                `ORDER BY CAST(a.value AS INTEGER) DESC`
        ).catch(error => {
            console.warn("[sy-homepage] failed to read favorites", error);
            return [] as FavoriteRow[];
        }),
        sql<ModifiedRow>(
            `SELECT id, content, box, hpath, updated, ial FROM blocks ` +
                `WHERE type = 'd' AND content != ''${excludedClause} ORDER BY updated DESC LIMIT 60`
        ),
        need("heatmap")
            ? sql<{ day: string; c: number }>(
                  `SELECT substr(updated, 1, 8) AS day, COUNT(*) AS c FROM blocks ` +
                      `WHERE type = 'd'${excludedClause} GROUP BY day`
              )
            : Promise.resolve([] as { day: string; c: number }[]),
        need("calendar")
            ? sql<{ id: string; content: string }>(
                  `SELECT id, content FROM blocks WHERE type = 'd' AND content GLOB '????-??-??'`
              )
            : Promise.resolve([] as { id: string; content: string }[]),
        need("tasks") ? loadTasks() : Promise.resolve([] as HomeTask[]),
        need("reminders") ? loadReminders() : Promise.resolve([] as Reminder[]),
        need("checkin") ? loadCheckins() : Promise.resolve([] as HomeCheckin[]),
        need("doctask") ? loadDocTasks(docTaskOptions) : Promise.resolve([] as HomeDocTask[]),
    ]);

    const rawNotebooks = (notebookResult?.notebooks || []).filter(item => item && item.id && !item.closed);
    const countMap = new Map<string, number>();
    for (const row of counts) {
        if (row.box) countMap.set(String(row.box), Number((row as any).c) || 0);
    }

    const notebooks: NotebookInfo[] = rawNotebooks.map(item => ({
        id: item.id,
        name: item.name || "",
        icon: item.icon || "",
        docCount: countMap.get(item.id) || 0,
    }));
    const notebookMap = new Map(notebooks.map(item => [item.id, item]));
    const excluded = new Set(excludedNotebooks);

    const favoriteMap = new Map<string, FavoriteRow>();
    for (const row of favoriteRows) {
        if (!row.doc_id || favoriteMap.has(row.doc_id)) continue;
        if (!row.box || excluded.has(row.box) || !notebookMap.has(row.box)) continue;
        favoriteMap.set(row.doc_id, row);
    }
    const favoriteIds = new Set(favoriteMap.keys());

    const modifiedDocs: RecentDoc[] = [];
    for (const row of modifiedRows) {
        if (!row.id || !row.box || !row.content) continue;
        if (excluded.has(row.box)) continue;
        const notebook = notebookMap.get(row.box);
        if (!notebook) continue;
        const parent = parentPath(row.hpath || "");
        modifiedDocs.push({
            id: row.id,
            title: row.content,
            icon: docIcon(row.ial),
            notebookId: notebook.id,
            notebookName: notebook.name,
            parentPath: parent,
            modifiedAt: parseUpdated(row.updated),
            bookmarked: favoriteIds.has(row.id),
            fromRecent: true,
        });
    }

    const modifiedById = new Map(modifiedDocs.map(item => [item.id, item]));
    const favorites: RecentDoc[] = [];
    for (const row of favoriteMap.values()) {
        const existing = modifiedById.get(row.doc_id);
        if (existing) {
            favorites.push(existing);
            continue;
        }
        const notebook = notebookMap.get(row.box || "");
        if (!notebook) continue;
        const parent = parentPath(row.hpath || "");
        favorites.push({
            id: row.doc_id,
            title: row.content || parent.split(" / ").pop() || "",
            icon: docIcon(row.ial),
            notebookId: notebook.id,
            notebookName: notebook.name,
            parentPath: parent,
            modifiedAt: parseUpdated(row.updated),
            bookmarked: true,
            fromRecent: false,
        });
    }
    const modifiedOnly = modifiedDocs.filter(item => !item.bookmarked);
    const merged = [...favorites, ...modifiedOnly].slice(0, limit);

    const statRow: any = statsRows[0] || {};
    const stats: HomeStats = {
        docs: Number(statRow.docs) || 0,
        words: Number(statRow.words) || 0,
        notebooks: notebooks.length,
    };

    const heatmap: HeatDay[] = heatRows
        .map(row => ({ date: String(row.day || ""), count: Number(row.c) || 0 }))
        .filter(row => /^\d{8}$/.test(row.date));
    const dailyNotes: DailyNote[] = dailyRows
        .filter(row => /^\d{4}-\d{2}-\d{2}$/.test(String(row.content || "")))
        .map(row => ({ id: row.id, date: String(row.content), title: String(row.content) }));

    return {
        stats,
        recent: merged,
        notebooks,
        heatmap,
        tasks,
        reminders,
        checkins,
        docTasks,
        dailyNotes,
        updatedAt: Date.now(),
    };
}

interface TaskRecord {
    id: string;
    title?: string;
    status?: string;
    startDate?: string | null;
    endDate?: string | null;
    startTime?: string | null;
    endTime?: string | null;
    projectId?: string | null;
    priority?: string;
    docId?: string | null;
    blockId?: string | null;
}

interface ProjectRecord {
    id: string;
    name?: string;
    docId?: string;
}

async function readPluginJson<T>(path: string): Promise<T | null> {
    try {
        const raw: any = await fetchSyncPost("/api/file/getFile", { path });
        if (typeof raw === "string") return JSON.parse(raw) as T;
        if (raw && typeof raw === "object" && "code" in raw && "data" in raw) return raw.data as T;
        return raw as T;
    } catch (error) {
        console.warn("[sy-homepage] failed to read plugin storage", path, error);
        return null;
    }
}

async function writePluginFile(path: string, data: unknown, fileName: string): Promise<void> {
    const form = new FormData();
    form.append("path", path);
    form.append("file", new File([JSON.stringify(data)], fileName, { type: "application/json" }));
    const response = await fetch("/api/file/putFile", {
        method: "POST",
        body: form,
        credentials: "same-origin",
    });
    const result: any = await response.json();
    if (!response.ok || result?.code !== 0) {
        throw new Error(result?.msg || `write failed: ${response.status}`);
    }
}

export async function ensureDailyNote(date: string): Promise<string> {
    const clean = date.trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(clean)) throw new Error("invalid date");
    const existing = await sql(
        `SELECT id FROM blocks WHERE type = 'd' AND content = ${sqlString(clean)} LIMIT 1`
    );
    if (existing[0]?.id) return String(existing[0].id);

    const latest = await sql(
        `SELECT box, hpath FROM blocks WHERE type = 'd' AND content GLOB '????-??-??' ` +
            `ORDER BY updated DESC LIMIT 1`
    );
    let notebook = latest[0]?.box ? String(latest[0].box) : "";
    let base = "daily note";
    if (latest[0]?.hpath) {
        const first = String(latest[0].hpath).split("/").filter(Boolean)[0];
        if (first) base = first;
    }
    if (!notebook) {
        const result = await api<{ notebooks?: RawNotebook[] }>("/api/notebook/lsNotebooks");
        const notebooks = (result?.notebooks || []).filter(item => item && item.id && !item.closed);
        notebook = notebooks.find(item => item.name === "日记")?.id || notebooks[0]?.id || "";
    }
    if (!notebook) throw new Error("no notebook for daily note");
    const [year, month] = clean.split("-");
    const id = await api<string>("/api/filetree/createDocWithMd", {
        notebook,
        path: `/${base}/${year}/${month}/${clean}`,
        markdown: "",
    });
    if (typeof id !== "string" || !id) throw new Error("createDocWithMd returned no id");
    return id;
}

export async function setTaskDone(id: string, done: boolean): Promise<void> {
    const path = "/data/storage/petal/sy-task-manage/tasks.json";
    const tasks = await readPluginJson<TaskRecord[]>(path);
    if (!Array.isArray(tasks)) throw new Error("tasks.json is not available");
    const task = tasks.find(item => item.id === id);
    if (!task) throw new Error("task not found");
    task.status = done ? "done" : "todo";
    (task as any).completedAt = done ? Date.now() : null;
    (task as any).updatedAt = Date.now();
    await writePluginFile(path, tasks, "tasks.json");
}

interface CheckinRecord {
    id: string;
    title?: string;
    color?: string;
    target?: number;
    unit?: string;
    archived?: boolean;
    sort?: number;
    records?: Record<
        string,
        {
            at?: number;
            count?: number;
            target?: number;
            success?: boolean;
            mood?: number | null;
            events?: Array<{ at?: number; mood?: number | null }>;
            logBlockId?: string | null;
        }
    >;
    updatedAt?: number;
    createdAt?: number;
}

async function loadCheckins(): Promise<HomeCheckin[]> {
    const raw = await readPluginJson<CheckinRecord[]>(CHECKIN_PATH);
    const today = dateKey(new Date());
    return (Array.isArray(raw) ? raw : [])
        .filter(item => item && item.id && item.title && !item.archived)
        .sort((a, b) => (a.sort || 0) - (b.sort || 0))
        .map(item => {
            const record = item.records?.[today];
            const target = Math.max(1, Number(item.target) || Number(record?.target) || 1);
            const count = Math.max(0, Number(record?.count) || 0);
            return {
                id: item.id,
                title: String(item.title),
                color: item.color || "#20b084",
                target,
                unit: item.unit?.trim() || "次",
                count,
                success: isCheckinDone(count, target),
            };
        });
}

export async function toggleCheckin(id: string, date: string): Promise<void> {
    const raw = await readPluginJson<CheckinRecord[]>(CHECKIN_PATH);
    if (!Array.isArray(raw)) throw new Error("checkins.json is not available");
    const item = raw.find(entry => entry.id === id);
    if (!item) throw new Error("check-in not found");
    const records = { ...(item.records || {}) };
    const record = records[date];
    const target = Math.max(1, Number(item.target) || Number(record?.target) || 1);
    const count = Math.max(0, Number(record?.count) || 0);
    const done = Boolean(record) && isCheckinDone(count, target);
    if (done) {
        delete records[date];
    } else {
        const next = count + 1;
        const at = Date.now();
        records[date] = {
            ...(record || {}),
            at,
            count: next,
            target,
            success: isCheckinDone(next, target),
            events: [...(record?.events || []), { at, mood: null }],
        };
    }
    item.records = records;
    item.updatedAt = Date.now();
    await writePluginFile(CHECKIN_PATH, raw, "checkins.json");
}

async function loadTasks(): Promise<HomeTask[]> {
    const [rawTasks, rawProjects] = await Promise.all([
        readPluginJson<TaskRecord[]>("/data/storage/petal/sy-task-manage/tasks.json"),
        readPluginJson<ProjectRecord[]>("/data/storage/petal/sy-task-manage/projects.json"),
    ]);
    const projectMap = new Map((rawProjects || []).map(item => [item.id, item]));
    return (rawTasks || [])
        .filter(item => item && item.status === "todo" && item.title)
        .sort((a, b) => {
            const da = a.startDate || a.endDate || "9999-99-99";
            const db = b.startDate || b.endDate || "9999-99-99";
            return da.localeCompare(db);
        })
        .slice(0, 8)
        .map(item => ({
            id: item.id,
            title: String(item.title),
            status: String(item.status),
            date: item.startDate || item.endDate || undefined,
            projectName: item.projectId ? projectMap.get(item.projectId)?.name || "" : undefined,
            priority: item.priority,
            docId: item.docId || undefined,
            projectDocId: item.projectId ? projectMap.get(item.projectId)?.docId || undefined : undefined,
            blockId: item.blockId || undefined,
        }));
}

interface MankeepSettings {
    avId?: string;
    fieldMap?: Record<string, string>;
    birthdayWindowDays?: number;
}

interface MankeepAnniversary {
    id: string;
    personDocId?: string;
    title?: string;
    date?: string;
    note?: string;
}

function startOfDay(date: Date): Date {
    return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

function formatDay(date: Date): string {
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(
        date.getDate()
    ).padStart(2, "0")}`;
}

function nextAnnual(month: number, day: number, today: Date): Date {
    const year = today.getFullYear();
    let date = new Date(year, month, day);
    if (date < today) date = new Date(year + 1, month, day);
    return date;
}

function dayDiff(from: Date, to: Date): number {
    return Math.round((to.getTime() - from.getTime()) / 86_400_000);
}

async function loadReminders(): Promise<Reminder[]> {
    const [settings, anniversaryData] = await Promise.all([
        readPluginJson<MankeepSettings>("/data/storage/petal/siyuan-mankeep/settings.json"),
        readPluginJson<{ anniversaries?: MankeepAnniversary[] }>(
            "/data/storage/petal/siyuan-mankeep/anniversaries.json"
        ),
    ]);
    if (!settings) return [];

    const today = startOfDay(new Date());
    const windowDays = Math.max(1, Math.min(90, Number(settings.birthdayWindowDays) || 30));
    const reminders: Reminder[] = [];
    const personByDoc = new Map<string, { name: string; docId?: string }>();
    const personByRow = new Map<string, { name: string; docId?: string }>();

    if (settings.avId) {
        try {
            const result = await api<{ av: any }>("/api/av/getAttributeView", { id: settings.avId });
            const av = result?.av;
            const keyValues: any[] = av?.keyValues || [];
            const main =
                keyValues.find(item => item.key?.name === "主键") ||
                keyValues.find(item => item.key?.type === "block");
            for (const value of main?.values || []) {
                const row = value.blockID;
                const name = value.block?.content;
                const docId = value.block?.id;
                if (!row || !name) continue;
                personByRow.set(row, { name, docId });
                if (docId) personByDoc.set(docId, { name, docId });
            }
            const birthdayKey = keyValues.find(
                item => item.key?.id === settings.fieldMap?.birthday
            );
            const lunarKey = keyValues.find(
                item => item.key?.id === settings.fieldMap?.lunarBirthday
            );
            const lunarRows = new Set<string>();
            for (const value of lunarKey?.values || []) {
                if (value.checkbox?.checked) lunarRows.add(value.blockID);
            }
            for (const value of birthdayKey?.values || []) {
                const person = personByRow.get(value.blockID);
                const ms = Number(value.date?.content) || 0;
                if (!person || !ms) continue;
                const birth = new Date(ms);
                if (Number.isNaN(birth.getTime())) continue;
                const lunar = lunarRows.has(value.blockID);
                let next: Date | null = null;
                let years = 0;
                if (lunar) {
                    const todayLunarYear = Solar.fromDate(new Date()).getLunar().getYear();
                    for (let year = todayLunarYear; year <= todayLunarYear + 1; year++) {
                        const solar = Lunar.fromYmd(year, birth.getMonth() + 1, birth.getDate()).getSolar();
                        const date = new Date(solar.getYear(), solar.getMonth() - 1, solar.getDay());
                        if (date >= today) {
                            next = date;
                            years = year - birth.getFullYear();
                            break;
                        }
                    }
                } else {
                    next = nextAnnual(birth.getMonth(), birth.getDate(), today);
                    years = next.getFullYear() - birth.getFullYear();
                }
                if (!next) continue;
                const days = dayDiff(today, next);
                if (days < 0 || days > windowDays) continue;
                reminders.push({
                    id: `birthday-${person.docId || value.blockID}`,
                    kind: "birthday",
                    name: person.name,
                    title: "生日",
                    date: formatDay(next),
                    days,
                    years,
                    lunar,
                    docId: person.docId,
                });
            }
        } catch (error) {
            console.warn("[sy-homepage] failed to load Mankeep birthdays", error);
        }
    }

    for (const item of anniversaryData?.anniversaries || []) {
        if (!item.date) continue;
        const original = new Date(item.date);
        if (Number.isNaN(original.getTime())) continue;
        const next = nextAnnual(original.getMonth(), original.getDate(), today);
        const days = dayDiff(today, next);
        if (days < 0 || days > windowDays) continue;
        const person = item.personDocId ? personByDoc.get(item.personDocId) : undefined;
        reminders.push({
            id: `anniversary-${item.id}`,
            kind: "anniversary",
            name: person?.name || "",
            title: item.title || "纪念日",
            date: formatDay(next),
            days,
            years: next.getFullYear() - original.getFullYear(),
            docId: person?.docId || item.personDocId,
        });
    }

    return reminders.sort((a, b) => a.days - b.days || a.name.localeCompare(b.name));
}

export async function fetchNotebooks(): Promise<NotebookInfo[]> {
    const result = await api<{ notebooks?: RawNotebook[] }>("/api/notebook/lsNotebooks");
    return (result?.notebooks || [])
        .filter(item => item && item.id && !item.closed)
        .map(item => ({
            id: item.id,
            name: item.name || "",
            icon: item.icon || "",
            docCount: 0,
        }));
}

export async function setDocumentFavorite(id: string, favorite: boolean): Promise<void> {
    await api("/api/attr/setBlockAttrs", {
        id,
        attrs: {
            [FAVORITE_ATTR]: favorite ? String(Date.now()) : "",
        },
    });
}

export async function searchDocuments(
    keyword: string,
    notebooks: NotebookInfo[],
    page = 1,
    limit = 8
): Promise<SearchResult> {
    const query = keyword.trim();
    if (!query) return { hits: [], total: 0 };

    const data = await api<SearchResponse>("/api/search/fullTextSearchBlock", {
        query,
        page: Math.max(1, page),
        pageSize: limit,
        groupBy: 1,
        method: 0,
    });

    const notebookMap = new Map(notebooks.map(item => [item.id, item]));
    const hits: SearchHit[] = [];
    const seen = new Set<string>();

    for (const block of data.blocks || []) {
        if (block.type !== "NodeDocument") continue;
        const id = block.rootID || block.id;
        if (!id || seen.has(id)) continue;
        const notebook = block.box ? notebookMap.get(block.box) : undefined;
        if (!notebook) continue;
        const rawTitle = block.ial?.title || block.content || "";
        const title = rawTitle.replace(/<[^>]+>/g, "");
        if (!title) continue;
        seen.add(id);
        hits.push({
            id,
            title,
            icon: "",
            notebookId: notebook.id,
            notebookName: notebook.name,
            parentPath: parentPath(block.hPath || ""),
        });
        if (hits.length >= limit) break;
    }

    if (hits.length) {
        try {
            const rows = await sql(
                `SELECT id, ial FROM blocks WHERE type = 'd' AND id IN (${hits
                    .map(item => sqlString(item.id))
                    .join(",")})`
            );
            const icons = new Map<string, string>();
            for (const row of rows) {
                const icon = docIcon(row.ial);
                if (icon) icons.set(row.id, icon);
            }
            for (const hit of hits) {
                hit.icon = icons.get(hit.id) || "";
            }
        } catch (error) {
            console.warn("[sy-homepage] failed to read document icons", error);
        }
    }

    return {
        hits,
        total: Number(data.matchedRootCount) || hits.length,
    };
}

export async function createDocument(notebook: string, title: string, fallbackTitle: string): Promise<string> {
    const cleaned = title
        .replace(/[\\/:*?"<>|]/g, " ")
        .replace(/[\u0000-\u001f\u007f]/g, " ")
        .replace(/\s+/g, " ")
        .trim()
        .slice(0, 100);
    const finalTitle = cleaned || fallbackTitle;
    const id = await api<string>("/api/filetree/createDocWithMd", {
        notebook,
        path: `/${finalTitle}`,
        markdown: "",
    });
    if (typeof id !== "string" || !id) {
        throw new Error("createDocWithMd returned no document id");
    }
    return id;
}
