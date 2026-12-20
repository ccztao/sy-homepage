import { HolidayUtil, Solar } from "lunar-javascript";
import { iconSvg } from "./icons";
import {
    DEFAULT_MODULE_SIZES,
    HOME_MODULES,
    MODULE_SIZES,
    parseModuleSize,
    type ModuleId,
    type ModuleSize,
} from "./modules";
import {
    escapeHtml,
    formatDateLine,
    formatNumber,
    formatWordCount,
    greetingKey,
    highlightMatch,
    joinMeta,
    relativeTime,
} from "./format";
import type { T } from "./i18n";
import { SEARCH_TARGETS, searchTargetById, type SearchTarget } from "./searchTargets";
import { cityLabel, weatherCodeInfo } from "./weather";
import {
    SEARCH_PAGE_SIZE,
    type DailyNote,
    type HeatDay,
    type HomeData,
    type HomePort,
    type HomeSettings,
    type HomeCheckin,
    type HomeDocTask,
    type HomeTask,
    type NotebookInfo,
    type PageMode,
    type RecentDoc,
    type Reminder,
    type WeatherInfo,
} from "./types";
import type { SearchHit } from "./types";

const NOTEBOOK_COLORS = [
    "#8fa8d6",
    "#93bfa6",
    "#d0a878",
    "#b59cd6",
    "#86b9c9",
    "#d39aa5",
    "#a9b36f",
    "#8e9bb3",
    "#c6a3c9",
    "#c4a36b",
];

interface Refs {
    date: HTMLElement;
    greeting: HTMLElement;
    stats: HTMLElement;
    search: HTMLElement;
    input: HTMLInputElement;
    targetBtn: HTMLButtonElement;
    targetIcon: HTMLElement;
    targetPanel: HTMLElement;
    panel: HTMLElement;
    clear: HTMLButtonElement;
    kbd: HTMLElement;
    recent: HTMLElement;
    recentCount: HTMLElement;
    notebooks: HTMLElement;
    notebooksCount: HTMLElement;
    main: HTMLElement;
    custom: HTMLElement;
    error: HTMLElement;
    footer: HTMLElement;
}

function emojiFromHex(value: string): string {
    const raw = String(value || "").trim();
    if (!raw) return "";
    const code = Number.parseInt(raw, 16);
    if (!Number.isFinite(code) || code < 0x1f000 || code > 0x10ffff) return "";
    try {
        return String.fromCodePoint(code);
    } catch {
        return "";
    }
}

function isMacLike(): boolean {
    return /Mac|iPhone|iPad|iPod/.test(navigator.platform || navigator.userAgent);
}

export class HomeView {
    private refs!: Refs;
    private data: HomeData | null = null;
    private loadToken = 0;
    private searchToken = 0;
    private searchTotal = 0;
    private searchPage = 1;
    private searchQuery = "";
    private searchTimer: number | null = null;
    private refreshAfterOpen: number | null = null;
    private clockTimer: number | null = null;
    private refreshTimer: number | null = null;
    private hits: SearchHit[] = [];
    private favoritePending = new Set<string>();
    private target: SearchTarget;
    private targetPanelOpen = false;
    private dragModule: string | null = null;
    private calendarCursor = new Date(new Date().getFullYear(), new Date().getMonth(), 1);
    private dailyNotePending = new Set<string>();
    private taskPending = new Set<string>();
    private weather: WeatherInfo | null = null;
    private weatherLoading = false;
    private weatherError = false;
    private checkinPending = new Set<string>();
    private activeIndex = -1;
    private panelOpen = false;
    private readyAnimated = false;
    private destroyed = false;

    constructor(
        private root: HTMLElement,
        private port: HomePort,
        private settings: HomeSettings,
        private t: T,
        private zh: boolean
    ) {
        this.target = searchTargetById(settings.searchTarget);
    }

    mount(): void {
        this.destroyed = false;
        this.root.classList.add("syh-host");
        this.root.innerHTML = this.shell();
        this.refs = {
            date: this.pick('[data-role="date"]'),
            greeting: this.pick('[data-role="greeting"]'),
            stats: this.pick('[data-role="stats"]'),
            search: this.pick('[data-role="search"]'),
            input: this.pick<HTMLInputElement>('[data-role="input"]'),
            targetBtn: this.pick<HTMLButtonElement>('[data-act="target"]'),
            targetIcon: this.pick('[data-role="target-icon"]'),
            targetPanel: this.pick('[data-role="target-panel"]'),
            panel: this.pick('[data-role="panel"]'),
            clear: this.pick<HTMLButtonElement>('[data-act="clear"]'),
            kbd: this.pick('[data-role="kbd"]'),
            recent: this.pick('[data-role="recent"]'),
            recentCount: this.pick('[data-role="recent-count"]'),
            notebooks: this.pick('[data-role="notebooks"]'),
            notebooksCount: this.pick('[data-role="notebooks-count"]'),
            main: this.pick('[data-role="main"]'),
            custom: this.pick('[data-role="custom"]'),
            error: this.pick('[data-role="error"]'),
            footer: this.pick('[data-role="footer"]'),
        };

        this.refs.kbd.textContent = isMacLike() ? "⌘ K" : "Ctrl K";
        this.updateTargetUI();
        this.bindStatic();
        this.bindSearch();
        this.bindCustom();
        this.applyModeUI();
        document.addEventListener("mousedown", this.onDocumentMousedown, true);
        document.addEventListener("keydown", this.onDocumentKeydown, true);

        this.renderClock();
        this.renderSkeleton();
        void this.load(true);

        this.clockTimer = window.setInterval(() => this.renderClock(), 30_000);
        this.refreshTimer = window.setInterval(() => {
            if (!this.destroyed && !document.hidden && this.isVisible()) void this.load(false);
        }, 90_000);
    }

    destroy(): void {
        this.destroyed = true;
        this.loadToken++;
        this.searchToken++;
        document.removeEventListener("mousedown", this.onDocumentMousedown, true);
        document.removeEventListener("keydown", this.onDocumentKeydown, true);
        if (this.searchTimer !== null) window.clearTimeout(this.searchTimer);
        if (this.refreshAfterOpen !== null) window.clearTimeout(this.refreshAfterOpen);
        if (this.clockTimer !== null) window.clearInterval(this.clockTimer);
        if (this.refreshTimer !== null) window.clearInterval(this.refreshTimer);
        this.searchTimer = null;
        this.refreshAfterOpen = null;
        this.clockTimer = null;
        this.refreshTimer = null;
        this.root.innerHTML = "";
        this.root.classList.remove("syh-host");
    }

    updateSettings(settings: HomeSettings): void {
        const modeChanged = settings.pageMode !== this.settings.pageMode;
        const modulesChanged =
            (settings.customModules || []).join("|") !== (this.settings.customModules || []).join("|");
        const sizesChanged =
            JSON.stringify(settings.customSizes || {}) !== JSON.stringify(this.settings.customSizes || {});
        const weatherChanged =
            JSON.stringify(settings.weatherCity || null) !== JSON.stringify(this.settings.weatherCity || null);
        const washChanged = settings.showWash !== this.settings.showWash;
        this.settings = settings;
        if (washChanged) {
            this.root.querySelector(".syh-page")?.classList.toggle("syh-page--plain", !settings.showWash);
        }
        this.renderClock();
        const target = searchTargetById(settings.searchTarget);
        if (target.id !== this.target.id) this.applyTarget(target, false);
        if (modeChanged || modulesChanged || sizesChanged) this.applyModeUI();
        if (weatherChanged) void this.loadWeather(true);
    }

    getData(): HomeData | null {
        return this.data;
    }

    refresh(): void {
        void this.load(false);
    }

    private pick<T extends HTMLElement = HTMLElement>(selector: string): T {
        const element = this.root.querySelector<T>(selector);
        if (!element) throw new Error(`homepage: missing element ${selector}`);
        return element;
    }

    private shell(): string {
        const t = this.t;
        return `<div class="syh-page${this.settings.showWash ? "" : " syh-page--plain"}">
  <div class="syh-wash" aria-hidden="true"></div>
  <div class="syh-shell">
    <header class="syh-hero">
      <div class="syh-hero__intro">
        <p class="syh-date" data-role="date"></p>
        <h1 class="syh-greeting" data-role="greeting"></h1>
      </div>
      <div class="syh-hero__side">
        <div class="syh-stats" data-role="stats"></div>
        <button type="button" class="syh-iconbtn" data-act="settings" title="${escapeHtml(
            t("openHomeSettings")
        )}" aria-label="${escapeHtml(t("openHomeSettings"))}">${iconSvg("iconSyhSettings")}</button>
      </div>
    </header>

    <div class="syh-toolbar">
      <button type="button" class="syh-native" data-act="native-search" title="${escapeHtml(
          `${t("nativeSearchTitle")}${isMacLike() ? " ⌘P" : " Ctrl+P"}`
      )}">
        ${iconSvg("iconSyhSearch")}
        <span>${escapeHtml(t("nativeSearch"))}</span>
        <kbd class="syh-native__kbd">${isMacLike() ? "⌘ P" : "Ctrl P"}</kbd>
      </button>
      <div class="syh-modes" role="group" aria-label="${escapeHtml(t("pageModeTitle"))}">
        <button type="button" class="syh-mode${this.settings.pageMode === "classic" ? " is-active" : ""}" data-mode="classic"
          aria-pressed="${this.settings.pageMode === "classic"}">${escapeHtml(t("modeClassic"))}</button>
        <button type="button" class="syh-mode${this.settings.pageMode === "custom" ? " is-active" : ""}" data-mode="custom"
          aria-pressed="${this.settings.pageMode === "custom"}">${escapeHtml(t("modeCustom"))}</button>
      </div>
      <button type="button" class="syh-primary" data-act="new">${iconSvg("iconSyhPlus")}<span>${escapeHtml(
            t("newDoc")
        )}</span></button>
    </div>

    <div class="syh-legacy" data-role="legacy" hidden>
      <div class="syh-search" data-role="search">
        <div class="syh-search__field">
          <button type="button" class="syh-target" data-act="target" aria-haspopup="listbox" aria-expanded="false"
            title="${escapeHtml(`${t("searchTargetTitle")} · ${this.targetName()}`)}"
            aria-label="${escapeHtml(`${t("searchTargetTitle")} · ${this.targetName()}`)}">
            <span data-role="target-icon">${this.targetTile(this.target)}</span>
            <span class="syh-target__caret">${iconSvg("iconSyhChevron")}</span>
          </button>
          <input class="syh-search__input" data-role="input" type="text" autocomplete="off" spellcheck="false"
            placeholder="${escapeHtml(this.placeholder())}" aria-label="${escapeHtml(this.placeholder())}" />
          <button type="button" class="syh-search__clear" data-act="clear" title="${escapeHtml(
              t("searchClear")
          )}" aria-label="${escapeHtml(t("searchClear"))}" hidden>${iconSvg("iconSyhClose")}</button>
          <kbd class="syh-kbd" data-role="kbd"></kbd>
        </div>
        <div class="syh-target-panel" data-role="target-panel" role="listbox" aria-label="${escapeHtml(
            t("searchTargetTitle")
        )}" hidden></div>
        <div class="syh-panel" data-role="panel" hidden></div>
      </div>
    </div>

    <div class="syh-main" data-role="main">
      <section class="syh-card syh-recent" aria-labelledby="syh-recent-title">
        <div class="syh-card__head">
          <h2 class="syh-card__title" id="syh-recent-title">${escapeHtml(t("recentTitle"))}</h2>
          <span class="syh-card__count" data-role="recent-count"></span>
        </div>
        <div class="syh-list" data-role="recent"></div>
      </section>
      <section class="syh-card syh-notebooks" aria-labelledby="syh-notebooks-title">
        <div class="syh-card__head">
          <h2 class="syh-card__title" id="syh-notebooks-title">${escapeHtml(t("notebooksTitle"))}</h2>
          <span class="syh-card__count" data-role="notebooks-count"></span>
        </div>
        <div class="syh-list" data-role="notebooks"></div>
      </section>
    </div>

    <div class="syh-custom" data-role="custom" hidden></div>

    <div class="syh-error" data-role="error" hidden>
      <span class="syh-error__text">${escapeHtml(t("loadError"))}</span>
      <button type="button" class="syh-textbtn" data-act="retry">${iconSvg("iconSyhRefresh")}<span>${escapeHtml(
            t("retry")
        )}</span></button>
    </div>

    <footer class="syh-footer">
      <span>${escapeHtml(t("footerPrivacy"))}</span>
      <span data-role="footer"></span>
    </footer>
  </div>
</div>`;
    }

    private bindStatic(): void {
        this.root.querySelector('[data-act="settings"]')?.addEventListener("click", () => this.port.openSettings());
        this.root.querySelector('[data-act="new"]')?.addEventListener("click", () => this.port.newDoc());
        this.root.querySelector('[data-act="native-search"]')?.addEventListener("click", () => {
            this.port.openNativeSearch(this.refs.input.value.trim());
        });
        this.root.querySelector('[data-act="retry"]')?.addEventListener("click", () => void this.load(true));
        this.refs.clear.addEventListener("click", () => this.clearSearch());
    }

    private bindSearch(): void {
        const input = this.refs.input;
        input.addEventListener("input", () => {
            this.updateClear();
            this.scheduleSearch();
        });
        input.addEventListener("focus", () => {
            this.closeTargetPanel();
            if (input.value.trim() && !this.panelOpen) this.scheduleSearch(0);
        });
        input.addEventListener("keydown", event => this.onSearchKeydown(event));
        this.refs.targetBtn.addEventListener("click", () => this.toggleTargetPanel());
        this.refs.targetPanel.addEventListener("click", event => {
            const option = (event.target as Element).closest<HTMLElement>("[data-target]");
            if (option?.dataset.target) this.selectTarget(searchTargetById(option.dataset.target));
        });
        this.refs.panel.addEventListener("click", event => {
            const target = event.target as Element;
            if (target.closest('[data-act="web"]')) {
                this.runWebSearch();
                return;
            }
            const pageButton = target.closest<HTMLElement>("[data-page]");
            if (pageButton) {
                event.preventDefault();
                this.goToPage(this.searchPage + (pageButton.dataset.page === "next" ? 1 : -1));
                return;
            }
            const hitElement = target.closest<HTMLElement>("[data-index]");
            if (hitElement) {
                const index = Number(hitElement.dataset.index);
                this.openHit(index);
            }
        });
        this.refs.recent.addEventListener("click", event => {
            const target = event.target as Element;
            const star = target.closest<HTMLElement>("[data-star]");
            if (star?.dataset.star) {
                event.preventDefault();
                event.stopPropagation();
                const favorite = star.getAttribute("aria-pressed") !== "true";
                void this.toggleFavorite(star.dataset.star, favorite);
                return;
            }
            const doc = target.closest<HTMLElement>("[data-doc]");
            if (doc?.dataset.doc) this.openDoc(doc.dataset.doc);
        });
        this.refs.recent.addEventListener("keydown", event => {
            const target = event.target as HTMLElement;
            if (target.closest("[data-star]")) return;
            const card = target.closest<HTMLElement>("[data-doc]");
            if (!card) return;
            if (event.key === "Enter" || event.key === " ") {
                event.preventDefault();
                this.openDoc(card.dataset.doc || "");
            }
        });
        this.refs.notebooks.addEventListener("click", event => {
            const notebook = (event.target as Element).closest<HTMLElement>("[data-notebook]");
            if (notebook?.dataset.notebook) this.port.revealNotebook(notebook.dataset.notebook);
        });
    }

    private onDocumentMousedown = (event: MouseEvent): void => {
        const target = event.target as Node;
        if (this.targetPanelOpen && !this.refs.targetPanel.contains(target) && !this.refs.targetBtn.contains(target)) {
            this.closeTargetPanel();
        }
        if (!this.panelOpen) return;
        if (!this.refs.search.contains(target)) this.closePanel();
    };

    private onDocumentKeydown = (event: KeyboardEvent): void => {
        if (!this.isVisible()) return;
        if (this.targetPanelOpen && event.key === "Escape") {
            event.preventDefault();
            this.closeTargetPanel();
            return;
        }
    };

    private isVisible(): boolean {
        return !this.destroyed && this.root.isConnected && this.root.getClientRects().length > 0;
    }

    private renderClock(): void {
        const now = new Date();
        this.refs.date.textContent = formatDateLine(now, this.settings.lunar, this.zh, this.t);
        this.refs.greeting.textContent = this.t(greetingKey(now));
    }

    private renderSkeleton(): void {
        this.refs.error.hidden = true;
        this.refs.main.hidden = this.settings.pageMode === "custom";
        this.refs.stats.innerHTML = [
            this.stat("—", this.t("statDocs")),
            this.stat("—", this.t("statWords")),
            this.stat("—", this.t("statNotebooks")),
        ].join("");
        this.refs.recentCount.textContent = "";
        this.refs.notebooksCount.textContent = "";
        this.refs.recent.classList.remove("is-sparse");
        this.refs.notebooks.classList.remove("is-sparse");
        this.refs.recent.innerHTML = Array.from(
            { length: 10 },
            () => `<div class="syh-skelrow">
  <span class="syh-skel syh-skel--icon"></span>
  <span class="syh-skelrow__body"><span class="syh-skel syh-skel--title"></span><span class="syh-skel syh-skel--meta"></span></span>
  <span class="syh-skel syh-skel--time"></span>
</div>`
        ).join("");
        this.refs.notebooks.innerHTML = Array.from(
            { length: 10 },
            () => `<div class="syh-skelrow syh-skelrow--notebook">
  <span class="syh-skel syh-skel--dot"></span>
  <span class="syh-skel syh-skel--name"></span>
  <span class="syh-skel syh-skel--count"></span>
</div>`
        ).join("");
    }

    private stat(value: string, label: string): string {
        return `<div class="syh-stat"><b>${escapeHtml(value)}</b><span>${escapeHtml(label)}</span></div>`;
    }

    private async load(initial: boolean): Promise<void> {
        const token = ++this.loadToken;
        if (initial) this.renderSkeleton();
        try {
            const data = await this.port.load();
            if (this.destroyed || token !== this.loadToken) return;
            this.data = data;
            this.renderData();
            void this.loadWeather(false);
        } catch (error) {
            if (this.destroyed || token !== this.loadToken) return;
            console.warn("[sy-homepage] failed to load home data", error);
            if (initial || !this.data) this.renderError();
        }
    }

    private renderData(): void {
        if (!this.data) return;
        const data = this.data;
        const words = formatWordCount(data.stats.words);
        this.refs.stats.innerHTML = [
            this.stat(formatNumber(data.stats.docs), this.t("statDocs")),
            this.stat(words.value, this.t(words.unit === "wan" ? "statWordsWan" : "statWords")),
            this.stat(formatNumber(data.stats.notebooks), this.t("statNotebooks")),
        ].join("");

        this.refs.error.hidden = true;
        this.refs.main.hidden = false;
        this.refs.recentCount.textContent = formatNumber(data.recent.length);
        this.refs.notebooksCount.textContent = formatNumber(data.notebooks.length);
        this.renderRecent(data.recent);
        this.renderNotebooks(data.notebooks);
        this.applyModeUI();

        const time = new Intl.DateTimeFormat(this.zh ? "zh-CN" : "en-US", {
            hour: "2-digit",
            minute: "2-digit",
            hour12: false,
        }).format(new Date(data.updatedAt));
        this.refs.footer.textContent = this.t("footerUpdated", time);

        if (!this.readyAnimated) {
            this.readyAnimated = true;
            this.root.classList.add("is-ready");
        }
    }

    private renderRecent(items: RecentDoc[]): void {
        this.refs.recent.classList.toggle("is-sparse", items.length < 6);
        if (!items.length) {
            this.refs.recent.innerHTML = `<div class="syh-empty">
  <div class="syh-empty__title">${escapeHtml(this.t("recentEmpty"))}</div>
  <div class="syh-empty__hint">${escapeHtml(this.t("recentEmptyHint"))}</div>
</div>`;
            return;
        }
        this.refs.recent.innerHTML = items.map(item => this.docCard(item)).join("");
    }

    private docCard(item: RecentDoc): string {
        const emoji = emojiFromHex(item.icon);
        const iconHtml = emoji
            ? `<span class="syh-doc__emoji">${escapeHtml(emoji)}</span>`
            : iconSvg("iconSyhDoc");
        const title = item.title || this.t("newDocPlaceholder");
        const time = relativeTime(item.modifiedAt, this.t, this.zh);
        const starTitle = item.bookmarked ? this.t("unfavorite") : this.t("favorite");
        return `<div class="syh-doc${item.bookmarked ? " is-pinned" : ""}" data-doc="${escapeHtml(
            item.id
        )}" role="button" tabindex="0" title="${escapeHtml(title)}">
  <span class="syh-doc__icon">${iconHtml}</span>
  <span class="syh-doc__body">
    <span class="syh-doc__title">${escapeHtml(title)}</span>
    <span class="syh-doc__meta">${escapeHtml(joinMeta(item.notebookName, item.parentPath))}</span>
  </span>
  <span class="syh-doc__side">
    <button type="button" class="syh-doc__star${
        item.bookmarked ? " is-on" : ""
    }" data-star="${escapeHtml(item.id)}" title="${escapeHtml(
        starTitle
    )}" aria-label="${escapeHtml(starTitle)}" aria-pressed="${item.bookmarked}">${iconSvg(
        "iconSyhStar"
    )}</button>
    <span class="syh-doc__time">${escapeHtml(time)}</span>
  </span>
</div>`;
    }

    private renderNotebooks(items: NotebookInfo[]): void {
        this.refs.notebooks.classList.toggle("is-sparse", items.length < 6);
        if (!items.length) {
            this.refs.notebooks.innerHTML = `<div class="syh-empty">
  <div class="syh-empty__title">${escapeHtml(this.t("notebooksEmpty"))}</div>
</div>`;
            return;
        }
        this.refs.notebooks.innerHTML = items.map((item, index) => this.notebookRow(item, index)).join("");
    }

    private notebookRow(item: NotebookInfo, index: number): string {
        const color = NOTEBOOK_COLORS[index % NOTEBOOK_COLORS.length];
        return `<button type="button" class="syh-nb" data-notebook="${escapeHtml(
            item.id
        )}" title="${escapeHtml(this.t("revealNotebook"))}">
  <span class="syh-nb__dot" style="--syh-dot:${color}"></span>
  <span class="syh-nb__name">${escapeHtml(item.name)}</span>
  <span class="syh-nb__count">${formatNumber(item.docCount)}</span>
  ${iconSvg("iconSyhChevron", "syh-nb__arrow")}
</button>`;
    }

    private bindCustom(): void {
        this.refs.custom.addEventListener("click", this.onCustomClick);
        this.refs.custom.addEventListener("keydown", this.onCustomKeydown);
        this.refs.custom.addEventListener("dragstart", this.onCustomDragStart);
        this.refs.custom.addEventListener("dragover", this.onCustomDragOver);
        this.refs.custom.addEventListener("dragleave", this.onCustomDragLeave);
        this.refs.custom.addEventListener("drop", this.onCustomDrop);
        this.refs.custom.addEventListener("dragend", this.onCustomDragEnd);
        this.refs.custom.addEventListener("change", this.onCustomChange);
        this.root.querySelectorAll<HTMLElement>("[data-mode]").forEach(button => {
            button.addEventListener("click", () => {
                const mode = button.dataset.mode as PageMode | undefined;
                if (mode === "classic" || mode === "custom") this.port.setPageMode(mode);
            });
        });
    }

    private applyModeUI(): void {
        if (!this.refs) return;
        const custom = this.settings.pageMode === "custom";
        this.root.classList.toggle("is-custom-mode", custom);
        this.refs.main.hidden = custom;
        this.refs.custom.hidden = !custom;
        this.root.querySelectorAll<HTMLElement>("[data-mode]").forEach(button => {
            const active = button.dataset.mode === this.settings.pageMode;
            button.classList.toggle("is-active", active);
            button.setAttribute("aria-pressed", String(active));
        });
        if (custom) this.renderCustom();
    }

    private onCustomClick = (event: MouseEvent): void => {
        const target = event.target as Element;
        const cal = target.closest<HTMLElement>("[data-cal]");
        if (cal) {
            const delta = Number(cal.dataset.cal);
            if (delta) {
                this.calendarCursor = new Date(
                    this.calendarCursor.getFullYear(),
                    this.calendarCursor.getMonth() + delta,
                    1
                );
                this.renderCustom();
            }
            return;
        }
        if (target.closest('[data-act="custom-settings"]')) {
            this.port.openSettings();
            return;
        }
        if (target.closest('[data-act="tasks-refresh"]')) {
            void this.refreshTasks();
            return;
        }
        if (target.closest('[data-act="weather-refresh"]')) {
            void this.loadWeather(true);
            return;
        }
        if (target.closest('[data-act="checkin-refresh"]')) {
            void this.load(false);
            return;
        }
        if (target.closest('[data-act="doctask-refresh"]')) {
            void this.load(false);
            return;
        }
        const docTask = target.closest<HTMLElement>("[data-doctask]");
        if (docTask?.dataset.doctask) {
            event.preventDefault();
            event.stopPropagation();
            this.port.openDoc(docTask.dataset.doctask);
            return;
        }
        const checkin = target.closest<HTMLElement>("[data-checkin]");
        if (checkin?.dataset.checkin) {
            event.preventDefault();
            event.stopPropagation();
            void this.toggleCheckin(checkin.dataset.checkin);
            return;
        }
        const taskCheck = target.closest<HTMLElement>("[data-task]");
        if (taskCheck?.dataset.task) {
            event.preventDefault();
            event.stopPropagation();
            void this.completeTask(taskCheck.dataset.task);
            return;
        }
        const day = target.closest<HTMLElement>("[data-date]");
        if (day?.dataset.date) {
            const note = day.dataset.note;
            if (note) this.openDoc(note);
            else void this.ensureDailyNote(day.dataset.date);
            return;
        }
        const star = target.closest<HTMLElement>("[data-star]");
        if (star?.dataset.star) {
            event.preventDefault();
            event.stopPropagation();
            const favorite = star.getAttribute("aria-pressed") !== "true";
            void this.toggleFavorite(star.dataset.star, favorite);
            return;
        }
        const note = target.closest<HTMLElement>("[data-note]");
        if (note?.dataset.note) {
            this.openDoc(note.dataset.note);
            return;
        }
        const notebook = target.closest<HTMLElement>("[data-notebook]");
        if (notebook?.dataset.notebook) {
            this.port.revealNotebook(notebook.dataset.notebook);
            return;
        }
        const doc = target.closest<HTMLElement>("[data-doc]");
        if (doc?.dataset.doc) this.openDoc(doc.dataset.doc);
    };

    private onCustomKeydown = (event: KeyboardEvent): void => {
        if (event.key !== "Enter" && event.key !== " ") return;
        const target = event.target as HTMLElement;
        if (target.closest("[data-star]")) return;
        const card = target.closest<HTMLElement>("[data-doc], [data-note]");
        if (!card || card.tagName === "BUTTON") return;
        event.preventDefault();
        this.openDoc(card.dataset.doc || card.dataset.note || "");
    };

    private onCustomDragStart = (event: DragEvent): void => {
        const target = event.target as Element;
        const grip = target.closest<HTMLElement>("[data-drag]");
        if (!grip?.dataset.drag) return;
        this.dragModule = grip.dataset.drag;
        grip.closest<HTMLElement>(".syh-module")?.classList.add("is-dragging");
        if (event.dataTransfer) {
            event.dataTransfer.effectAllowed = "move";
            event.dataTransfer.setData("text/plain", this.dragModule);
        }
    };

    private onCustomDragOver = (event: DragEvent): void => {
        if (!this.dragModule) return;
        const card = (event.target as Element).closest<HTMLElement>(".syh-module");
        if (!card || card.dataset.module === this.dragModule) return;
        event.preventDefault();
        if (event.dataTransfer) event.dataTransfer.dropEffect = "move";
        this.refs.custom.querySelectorAll<HTMLElement>(".syh-module.is-drop").forEach(item => {
            item.classList.remove("is-drop");
        });
        card.classList.add("is-drop");
    };

    private onCustomDragLeave = (event: DragEvent): void => {
        const card = (event.target as Element).closest<HTMLElement>(".syh-module");
        if (card && !card.contains(event.relatedTarget as Node)) card.classList.remove("is-drop");
    };

    private onCustomDrop = (event: DragEvent): void => {
        event.preventDefault();
        const card = (event.target as Element).closest<HTMLElement>(".syh-module");
        const targetId = card?.dataset.module;
        if (!this.dragModule || !targetId || this.dragModule === targetId) {
            this.clearCustomDrag();
            return;
        }
        const order = this.settings.customModules?.length
            ? [...this.settings.customModules]
            : HOME_MODULES.map(module => module.id);
        const from = order.indexOf(this.dragModule);
        const to = order.indexOf(targetId);
        if (from >= 0 && to >= 0) {
            const [moved] = order.splice(from, 1);
            order.splice(to, 0, moved);
            this.port.setCustomModules(order);
        }
        this.clearCustomDrag();
    };

    private onCustomDragEnd = (): void => {
        this.clearCustomDrag();
    };

    private clearCustomDrag(): void {
        this.dragModule = null;
        this.refs.custom
            .querySelectorAll<HTMLElement>(".syh-module.is-dragging, .syh-module.is-drop")
            .forEach(item => {
                item.classList.remove("is-dragging");
                item.classList.remove("is-drop");
            });
    }

    private onCustomChange = (event: Event): void => {
        const select = (event.target as Element).closest<HTMLSelectElement>("select[data-size]");
        if (!select?.dataset.size) return;
        this.port.setModuleSize(select.dataset.size, select.value);
    };

    private emptyState(title: string, hint = ""): string {
        return `<div class="syh-empty">
  <div class="syh-empty__title">${escapeHtml(title)}</div>
  ${hint ? `<div class="syh-empty__hint">${escapeHtml(hint)}</div>` : ""}
</div>`;
    }

    private moduleSize(id: ModuleId): ModuleSize {
        return parseModuleSize(this.settings.customSizes?.[id] ?? DEFAULT_MODULE_SIZES[id]);
    }

    private moduleCard(id: ModuleId, title: string, count: string, body: string, extra = ""): string {
        const size = this.moduleSize(id);
        const [cols, rows] = size.split("x").map(Number);
        const grip = `<span class="syh-module__grip" draggable="true" data-drag="${id}" title="${escapeHtml(
            this.t("moduleDrag")
        )}">${iconSvg("iconSyhGrip")}</span>`;
        const sizeSelect = `<select class="syh-module__size" data-size="${id}" title="${escapeHtml(
            this.t("moduleSize")
        )}" aria-label="${escapeHtml(this.t("moduleSize"))}">${MODULE_SIZES.map(
            item =>
                `<option value="${item}"${item === size ? " selected" : ""}>${item.replace("x", "×")}</option>`
        ).join("")}</select>`;
        return `<section class="syh-card syh-module syh-module--${id}" data-module="${id}"
  style="grid-column: span ${cols}; grid-row: span ${rows};">
  <div class="syh-card__head">
    ${grip}
    <h2 class="syh-card__title">${escapeHtml(title)}</h2>
    ${extra}
    <span class="syh-card__count">${escapeHtml(count)}</span>
    ${sizeSelect}
  </div>
  <div class="syh-module__body">${body}</div>
</section>`;
    }

    private renderCustom(): void {
        if (!this.data || !this.refs) return;
        const data = this.data;
        const orderedIds = this.settings.customModules?.length
            ? this.settings.customModules
            : HOME_MODULES.map(module => module.id);
        const modules = orderedIds
            .map(id => HOME_MODULES.find(module => module.id === id))
            .filter((module): module is (typeof HOME_MODULES)[number] => Boolean(module));
        const selected = new Set<string>(modules.map(module => module.id));
        if (!modules.length) {
            this.refs.custom.innerHTML = `<div class="syh-empty syh-custom-empty">
  <div class="syh-empty__title">${escapeHtml(this.t("customEmpty"))}</div>
  <div class="syh-empty__hint">${escapeHtml(this.t("customModulesDesc"))}</div>
  <button type="button" class="syh-textbtn" data-act="custom-settings">${iconSvg(
      "iconSyhSettings"
  )}<span>${escapeHtml(this.t("customEmptyAction"))}</span></button>
</div>`;
            return;
        }

        const favorites = data.recent.filter(item => item.bookmarked);
        const recentItems = selected.has("favorites")
            ? data.recent.filter(item => !item.bookmarked)
            : data.recent;
        const cards: string[] = [];
        for (const module of modules) {
            switch (module.id) {
                case "recent":
                    cards.push(
                        this.moduleCard(
                            "recent",
                            this.t(module.labelKey),
                            formatNumber(recentItems.length),
                            recentItems.length
                                ? `<div class="syh-list syh-list--vscroll">${recentItems
                                      .map(item => this.docCard(item))
                                      .join("")}</div>`
                                : this.emptyState(this.t("recentEmpty"), this.t("recentEmptyHint"))
                        )
                    );
                    break;
                case "favorites":
                    cards.push(
                        this.moduleCard(
                            "favorites",
                            this.t(module.labelKey),
                            formatNumber(favorites.length),
                            favorites.length
                                ? `<div class="syh-list syh-list--vscroll">${favorites
                                      .map(item => this.docCard(item))
                                      .join("")}</div>`
                                : this.emptyState(this.t("favoritesEmpty"), this.t("favoritesEmptyHint"))
                        )
                    );
                    break;
                case "notebooks":
                    cards.push(
                        this.moduleCard(
                            "notebooks",
                            this.t(module.labelKey),
                            formatNumber(data.notebooks.length),
                            data.notebooks.length
                                ? `<div class="syh-list syh-list--single syh-list--nbsingle">${data.notebooks
                                      .map((item, index) => this.notebookRow(item, index))
                                      .join("")}</div>`
                                : this.emptyState(this.t("notebooksEmpty"))
                        )
                    );
                    break;
                case "heatmap": {
                    const total = data.heatmap.reduce((sum, day) => sum + day.count, 0);
                    cards.push(
                        this.moduleCard(
                            "heatmap",
                            this.t(module.labelKey),
                            formatNumber(total),
                            this.heatmapBody(data.heatmap)
                        )
                    );
                    break;
                }
                case "calendar": {
                    const monthLabel = new Intl.DateTimeFormat(this.zh ? "zh-CN" : "en-US", {
                        year: "numeric",
                        month: "long",
                    }).format(this.calendarCursor);
                    const extra = `<div class="syh-cal__nav">
  <button type="button" class="syh-cal__navbtn syh-cal__navbtn--prev" data-cal="-1" title="${escapeHtml(
      this.t("calendarPrev")
  )}" aria-label="${escapeHtml(this.t("calendarPrev"))}">${iconSvg("iconSyhChevron")}</button>
  <span class="syh-cal__month">${escapeHtml(monthLabel)}</span>
  <button type="button" class="syh-cal__navbtn" data-cal="1" title="${escapeHtml(
      this.t("calendarNext")
  )}" aria-label="${escapeHtml(this.t("calendarNext"))}">${iconSvg("iconSyhChevron")}</button>
</div>`;
                    cards.push(
                        this.moduleCard(
                            "calendar",
                            this.t(module.labelKey),
                            "",
                            this.calendarBody(data.dailyNotes),
                            extra
                        )
                    );
                    break;
                }
                case "almanac":
                    cards.push(
                        this.moduleCard("almanac", this.t(module.labelKey), "", this.almanacBody())
                    );
                    break;
                case "doctask": {
                    const refresh = `<button type="button" class="syh-card__action" data-act="doctask-refresh" title="${escapeHtml(this.t("docTaskRefresh"))}" aria-label="${escapeHtml(this.t("docTaskRefresh"))}">${iconSvg("iconSyhRefresh")}</button>`;
                    cards.push(
                        this.moduleCard(
                            "doctask",
                            this.t(module.labelKey),
                            formatNumber(data.docTasks.length),
                            this.docTaskBody(data.docTasks),
                            refresh
                        )
                    );
                    break;
                }
                case "checkin": {
                    const refresh = `<button type="button" class="syh-card__action" data-act="checkin-refresh" title="${escapeHtml(this.t("checkinRefresh"))}" aria-label="${escapeHtml(this.t("checkinRefresh"))}">${iconSvg("iconSyhRefresh")}</button>`;
                    cards.push(
                        this.moduleCard(
                            "checkin",
                            this.t(module.labelKey),
                            formatNumber(data.checkins.length),
                            this.checkinBody(data.checkins),
                            refresh
                        )
                    );
                    break;
                }
                case "weather": {
                    const refresh = `<button type="button" class="syh-card__action syh-weather-refresh" data-act="weather-refresh" title="${escapeHtml(this.t("weatherRefresh"))}" aria-label="${escapeHtml(this.t("weatherRefresh"))}">${iconSvg("iconSyhRefresh")}</button>`;
                    cards.push(
                        this.moduleCard(
                            "weather",
                            this.t(module.labelKey),
                            "",
                            this.weatherBody(),
                            refresh
                        )
                    );
                    break;
                }
                case "tasks": {
                    const refresh = `<button type="button" class="syh-card__action syh-task-refresh" data-act="tasks-refresh" title="${escapeHtml(this.t("tasksRefresh"))}" aria-label="${escapeHtml(this.t("tasksRefresh"))}">${iconSvg("iconSyhRefresh")}</button>`;
                    cards.push(
                        this.moduleCard(
                            "tasks",
                            this.t(module.labelKey),
                            formatNumber(data.tasks.length),
                            data.tasks.length
                                ? this.tasksBody(data.tasks)
                                : this.emptyState(this.t("tasksEmpty")),
                            refresh
                        )
                    );
                    break;
                }
                case "reminders":
                    cards.push(
                        this.moduleCard(
                            "reminders",
                            this.t(module.labelKey),
                            formatNumber(data.reminders.length),
                            data.reminders.length
                                ? this.remindersBody(data.reminders)
                                : this.emptyState(this.t("remindersEmpty"))
                        )
                    );
                    break;
            }
        }
        this.refs.custom.innerHTML = `<div class="syh-bento">${cards.join("")}</div>`;
    }

    private dayKey(date: Date): string {
        return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(
            date.getDate()
        ).padStart(2, "0")}`;
    }

    private heatmapBody(days: HeatDay[]): string {
        const counts = new Map(days.map(day => [day.date, day.count]));
        const max = Math.max(1, ...days.map(day => day.count));
        const today = new Date();
        const end = new Date(today.getFullYear(), today.getMonth(), today.getDate());
        const start = new Date(end);
        start.setDate(start.getDate() - 51 * 7 - ((end.getDay() + 6) % 7));
        const cells: string[] = [];
        const months: string[] = [];
        let lastMonth = -1;
        for (let week = 0; week < 52; week++) {
            const weekStart = new Date(start);
            weekStart.setDate(start.getDate() + week * 7);
            const month = weekStart.getMonth();
            months.push(month !== lastMonth ? String(month + 1) : "");
            lastMonth = month;
            for (let day = 0; day < 7; day++) {
                const date = new Date(weekStart);
                date.setDate(weekStart.getDate() + day);
                const key = this.dayKey(date);
                const count = counts.get(key.replace(/-/g, "").slice(0, 8))
                    ?? counts.get(key)
                    ?? 0;
                const future = date > end;
                const level = !count ? 0 : Math.min(4, 1 + Math.floor((count / max) * 3.999));
                cells.push(`<span class="syh-heat__cell level-${level}${future ? " is-future" : ""}${
                    key === this.dayKey(end) ? " is-today" : ""
                }" title="${escapeHtml(`${key} · ${count} 篇`)}"></span>`);
            }
        }
        return `<div class="syh-heat">
  <div class="syh-heat__months">${months.map(month => `<span>${month}</span>`).join("")}</div>
  <div class="syh-heat__grid">${cells.join("")}</div>
</div>`;
    }

    private calendarBody(notes: DailyNote[]): string {
        const cursor = this.calendarCursor;
        const year = cursor.getFullYear();
        const month = cursor.getMonth();
        const first = new Date(year, month, 1);
        const offset = (first.getDay() + 6) % 7;
        const total = new Date(year, month + 1, 0).getDate();
        const noteMap = new Map(notes.map(note => [note.date, note]));
        const today = this.dayKey(new Date());
        const weekdays = this.zh ? ["一", "二", "三", "四", "五", "六", "日"] : ["M", "T", "W", "T", "F", "S", "S"];
        const blanks = Array.from({ length: offset }, () => '<span class="syh-cal__day is-blank"></span>');
        const days = Array.from({ length: total }, (_, index) => {
            const day = index + 1;
            const key = `${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
            const date = new Date(year, month, day);
            const solar = Solar.fromYmd(year, month + 1, day);
            const lunar = solar.getLunar();
            const holiday = HolidayUtil.getHoliday(year, month + 1, day);
            const festivals = [
                ...(lunar.getFestivals() || []),
                ...(solar.getFestivals() || []),
            ].filter(Boolean) as string[];
            const jieqi = lunar.getJieQi();
            const lunarText =
                holiday?.getName() ||
                festivals[0] ||
                jieqi ||
                (lunar.getDay() === 1 ? `${lunar.getMonthInChinese()}月` : lunar.getDayInChinese());
            const note = noteMap.get(key);
            const weekend = date.getDay() === 0 || date.getDay() === 6;
            const classes = [
                "syh-cal__day",
                key === today ? "is-today" : "",
                note ? "has-note" : "",
                holiday && !holiday.isWork() ? "is-holiday" : "",
                festivals.length || jieqi ? "is-festival" : "",
                weekend ? "is-weekend" : "",
            ]
                .filter(Boolean)
                .join(" ");
            const title = `${key} · ${lunarText}${note ? ` · ${this.t("calendarNote")}` : ""}`;
            return `<button type="button" class="${classes}" data-date="${key}"${
                note ? ` data-note="${escapeHtml(note.id)}"` : ""
            } title="${escapeHtml(title)}">
  <span class="syh-cal__num">${day}</span>
  <span class="syh-cal__lunar">${escapeHtml(lunarText)}</span>
  ${note ? `<span class="syh-cal__dot"></span>` : ""}
</button>`;
        });
        return `<div class="syh-cal">
  <div class="syh-cal__week">${weekdays.map(day => `<span>${day}</span>`).join("")}</div>
  <div class="syh-cal__grid">${blanks.join("")}${days.join("")}</div>
</div>`;
    }

    private async ensureDailyNote(date: string): Promise<void> {
        if (this.dailyNotePending.has(date)) return;
        this.dailyNotePending.add(date);
        try {
            const id = await this.port.ensureDailyNote(date);
            if (this.data && !this.data.dailyNotes.some(note => note.date === date)) {
                this.data.dailyNotes.push({ id, date, title: date });
            }
            this.renderCustom();
            this.openDoc(id);
        } catch (error) {
            console.warn("[sy-homepage] failed to create daily note", error);
        } finally {
            this.dailyNotePending.delete(date);
        }
    }

    private async completeTask(id: string): Promise<void> {
        if (this.taskPending.has(id)) return;
        this.taskPending.add(id);
        try {
            await this.port.setTaskDone(id, true);
            if (this.data) this.data.tasks = this.data.tasks.filter(task => task.id !== id);
            this.renderCustom();
            void this.load(false);
        } catch (error) {
            console.warn("[sy-homepage] failed to complete task", error);
        } finally {
            this.taskPending.delete(id);
        }
    }

    private async refreshTasks(): Promise<void> {
        await this.load(false);
    }

    private async loadWeather(force = false): Promise<void> {
        if (!this.settings.weatherCity) {
            this.weather = null;
            this.weatherLoading = false;
            this.weatherError = false;
            this.renderCustom();
            return;
        }
        this.weatherLoading = true;
        this.weatherError = false;
        this.renderCustom();
        try {
            const weather = await this.port.loadWeather(force);
            if (this.destroyed) return;
            this.weather = weather;
            this.weatherError = !weather;
        } catch (error) {
            console.warn("[sy-homepage] failed to load weather", error);
            if (this.destroyed) return;
            this.weather = null;
            this.weatherError = true;
        } finally {
            this.weatherLoading = false;
            if (!this.destroyed) this.renderCustom();
        }
    }

    private docTaskBody(tasks: HomeDocTask[]): string {
        if (!tasks.length) {
            return `<div class="syh-empty syh-doctask-empty">
  <div class="syh-empty__title">${escapeHtml(this.t("docTasksEmpty"))}</div>
  <div class="syh-empty__hint">${escapeHtml(this.t("docTasksEmptyHint"))}</div>
</div>`;
        }
        return `<div class="syh-doctask">${tasks
            .map(
                task => `<button type="button" class="syh-doctask__row" data-doctask="${escapeHtml(
                    task.docId
                )}" title="${escapeHtml(this.t("docTaskOpen"))}">
  <span class="syh-doctask__box${task.completed ? " is-done" : ""}"></span>
  <span class="syh-doctask__text">${escapeHtml(task.text)}</span>
  <span class="syh-doctask__meta">${escapeHtml(
                    [task.notebookName, task.docTitle].filter(Boolean).join(" · ")
                )}</span>
</button>`
            )
            .join("")}</div>`;
    }

    private checkinBody(checkins: HomeCheckin[]): string {
        if (!checkins.length) {
            return `<div class="syh-empty syh-checkin-empty">
  <div class="syh-empty__title">${escapeHtml(this.t("checkinEmpty"))}</div>
  <div class="syh-empty__hint">${escapeHtml(this.t("checkinEmptyHint"))}</div>
</div>`;
        }
        return `<div class="syh-checkin">${checkins
            .map(item => {
                const partial = item.count > 0 && !item.success;
                return `<div class="syh-checkin__row">
  <button type="button" class="syh-checkin__check${item.success ? " is-on" : ""}${
                    partial ? " is-partial" : ""
                }" data-checkin="${escapeHtml(item.id)}" style="--checkin-color:${escapeHtml(
                    item.color
                )}" aria-pressed="${item.success}" title="${escapeHtml(
                    this.t(item.success ? "checkinUndo" : "checkinToggle")
                )}"></button>
  <span class="syh-checkin__title">${escapeHtml(item.title)}</span>
  <span class="syh-checkin__count">${formatNumber(item.count)}/${formatNumber(item.target)}${escapeHtml(
                    item.unit
                )}</span>
</div>`;
            })
            .join("")}</div>`;
    }

    private async toggleCheckin(id: string): Promise<void> {
        if (this.checkinPending.has(id)) return;
        this.checkinPending.add(id);
        try {
            const now = new Date();
            const date = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(
                now.getDate()
            ).padStart(2, "0")}`;
            await this.port.toggleCheckin(id, date);
            await this.load(false);
        } catch (error) {
            console.warn("[sy-homepage] failed to toggle check-in", error);
        } finally {
            this.checkinPending.delete(id);
        }
    }

    private weatherBody(): string {
        if (!this.settings.weatherCity) {
            return `<div class="syh-empty syh-weather-empty">
  <div class="syh-empty__title">${escapeHtml(this.t("weatherSetCity"))}</div>
  <div class="syh-empty__hint">${escapeHtml(this.t("weatherSetCityHint"))}</div>
  <button type="button" class="b3-button b3-button--text" data-act="custom-settings">${escapeHtml(
      this.t("weatherSetCityAction")
  )}</button>
</div>`;
        }
        if (!this.weather) {
            return `<div class="syh-empty syh-weather-empty">
  <div class="syh-empty__title">${escapeHtml(
      this.weatherError ? this.t("weatherError") : this.t("weatherLoading")
  )}</div>
  ${this.weatherError ? `<div class="syh-empty__hint">${escapeHtml(this.t("weatherErrorHint"))}</div>` : ""}
</div>`;
        }
        const info = this.weather;
        const code = weatherCodeInfo(info.code);
        const time = new Intl.DateTimeFormat(this.zh ? "zh-CN" : "en-US", {
            hour: "2-digit",
            minute: "2-digit",
            hour12: false,
        }).format(new Date(info.updatedAt));
        return `<div class="syh-weather">
  <div class="syh-weather__main">
    <span class="syh-weather__icon">${iconSvg(code.icon)}</span>
    <span class="syh-weather__reading">
      <span class="syh-weather__temp">${Math.round(info.temperature)}°</span>
      <span class="syh-weather__condition">${escapeHtml(this.t(code.labelKey))}</span>
    </span>
  </div>
  <div class="syh-weather__details">
    <span>${escapeHtml(this.t("weatherHigh"))} ${Math.round(info.high)}°</span>
    <span>${escapeHtml(this.t("weatherLow"))} ${Math.round(info.low)}°</span>
    <span>${escapeHtml(this.t("weatherFeels"))} ${Math.round(info.apparent)}°</span>
    <span>${escapeHtml(this.t("weatherHumidity"))} ${Math.round(info.humidity)}%</span>
    <span>${escapeHtml(this.t("weatherWind"))} ${Math.round(info.wind)} km/h</span>
  </div>
  <div class="syh-weather__foot">
    <span class="syh-weather__city">${escapeHtml(cityLabel(info.city))}</span>
    <span class="syh-weather__updated">${escapeHtml(this.t("weatherUpdated", time))}</span>
  </div>
  <div class="syh-weather__source"><a href="https://open-meteo.com/" target="_blank" rel="noreferrer">${escapeHtml(
      this.t("weatherAttribution")
  )}</a></div>
</div>`;
    }

    private almanacBody(): string {
        const solar = Solar.fromDate(new Date());
        const lunar = solar.getLunar();
        const yi = (lunar.getDayYi() || []).slice(0, 4);
        const ji = (lunar.getDayJi() || []).slice(0, 4);
        const festivals = [
            ...(lunar.getFestivals() || []),
            ...(lunar.getOtherFestivals() || []),
        ].filter(Boolean);
        const jieqi = lunar.getJieQi();
        const solarText = `${solar.getYear()}-${String(solar.getMonth()).padStart(2, "0")}-${String(
            solar.getDay()
        ).padStart(2, "0")}`;
        return `<div class="syh-almanac">
  <div class="syh-almanac__head">
    <div class="syh-almanac__day"><b>${escapeHtml(lunar.getDayInChinese())}</b><span>${escapeHtml(
            lunar.getMonthInChinese()
        )}月</span></div>
    <div class="syh-almanac__meta">
      <span>${escapeHtml(lunar.getYearInGanZhi())}年 · ${escapeHtml(lunar.getYearShengXiao())}</span>
      <span>${escapeHtml(lunar.getMonthInGanZhi())}月 · ${escapeHtml(lunar.getDayInGanZhi())}日</span>
      <span>${escapeHtml(solarText)}</span>
    </div>
  </div>
  ${festivals.length || jieqi ? `<div class="syh-almanac__festival">${escapeHtml(
      [...festivals, jieqi].filter(Boolean).join(" · ")
  )}</div>` : ""}
  <div class="syh-almanac__line"><span class="syh-almanac__tag syh-almanac__tag--yi">${escapeHtml(
      this.t("almanacYi")
  )}</span><span>${escapeHtml(yi.join(" "))}</span></div>
  <div class="syh-almanac__line"><span class="syh-almanac__tag syh-almanac__tag--ji">${escapeHtml(
      this.t("almanacJi")
  )}</span><span>${escapeHtml(ji.join(" "))}</span></div>
</div>`;
    }

    private tasksBody(tasks: HomeTask[]): string {
        return `<div class="syh-task-list">${tasks
            .map(task => {
                const meta = [task.projectName, task.date ? task.date.slice(5) : ""]
                    .filter(Boolean)
                    .join(" · ");
                const target = task.docId || task.projectDocId;
                return `<div class="syh-task">
  <button type="button" class="syh-task__check" data-task="${escapeHtml(
      task.id
  )}" aria-checked="false" title="${escapeHtml(this.t("taskComplete"))}"></button>
  <button type="button" class="syh-task__open"${
      target ? ` data-doc="${escapeHtml(target)}"` : " disabled"
  } title="${escapeHtml(this.t("taskOpen"))}">
    <span class="syh-task__body">
      <span class="syh-task__title">${escapeHtml(task.title)}</span>
      ${meta ? `<span class="syh-task__meta">${escapeHtml(meta)}</span>` : ""}
    </span>
    ${target ? iconSvg("iconSyhChevron", "syh-task__arrow") : ""}
  </button>
</div>`;
            })
            .join("")}</div>`;
    }

    private remindersBody(reminders: Reminder[]): string {
        return `<div class="syh-reminder-list">${reminders
            .map(reminder => {
                const dayLabel =
                    reminder.days === 0 ? this.t("reminderToday") : this.t("reminderDays", reminder.days);
                const meta = [
                    reminder.kind === "birthday"
                        ? reminder.years
                            ? this.t("reminderAge", reminder.years)
                            : this.t("reminderBirthday")
                        : reminder.years
                          ? this.t("reminderYears", reminder.years)
                          : this.t("reminderAnniversary"),
                    reminder.lunar ? this.t("reminderLunar") : "",
                ]
                    .filter(Boolean)
                    .join(" · ");
                const content = `<span class="syh-reminder__date"><b>${escapeHtml(
                    dayLabel
                )}</b><span>${escapeHtml(reminder.date.slice(5))}</span></span>
  <span class="syh-reminder__body">
    <span class="syh-reminder__title">${escapeHtml(
        [reminder.name, reminder.title].filter(Boolean).join(" · ")
    )}</span>
    <span class="syh-reminder__meta">${escapeHtml(meta)}</span>
  </span>`;
                return reminder.docId
                    ? `<button type="button" class="syh-reminder" data-doc="${escapeHtml(
                          reminder.docId
                      )}">${content}</button>`
                    : `<div class="syh-reminder">${content}</div>`;
            })
            .join("")}</div>`;
    }

    private renderError(): void {
        this.refs.main.hidden = true;
        this.refs.custom.hidden = true;
        this.refs.error.hidden = false;
        this.refs.stats.innerHTML = [
            this.stat("—", this.t("statDocs")),
            this.stat("—", this.t("statWords")),
            this.stat("—", this.t("statNotebooks")),
        ].join("");
        this.refs.footer.textContent = "";
    }

    private openDoc(id: string): void {
        if (!id) return;
        this.port.openDoc(id);
        this.queueRefresh();
    }

    private async toggleFavorite(id: string, favorite: boolean): Promise<void> {
        if (!this.data || this.favoritePending.has(id)) return;
        const doc = this.data.recent.find(item => item.id === id);
        if (!doc) return;
        this.favoritePending.add(id);
        const snapshot = this.data.recent.map(item => ({ ...item }));
        doc.bookmarked = favorite;
        if (favorite) {
            this.data.recent = [doc, ...this.data.recent.filter(item => item.id !== id)];
        } else {
            this.data.recent.sort(
                (a, b) => Number(b.bookmarked) - Number(a.bookmarked) || b.modifiedAt - a.modifiedAt
            );
        }
        this.renderRecent(this.data.recent);
        this.renderCustom();

        try {
            await this.port.toggleFavorite(id, favorite);
            this.favoritePending.delete(id);
            if (!favorite && !doc.fromRecent) {
                this.data.recent = this.data.recent.filter(item => item.id !== id);
                this.refs.recentCount.textContent = formatNumber(this.data.recent.length);
                this.renderRecent(this.data.recent);
                this.renderCustom();
            }
        } catch (error) {
            this.favoritePending.delete(id);
            console.warn("[sy-homepage] failed to update favorite", error);
            this.data.recent = snapshot;
            this.renderRecent(this.data.recent);
            this.renderCustom();
        }
    }

    private queueRefresh(): void {
        if (this.refreshAfterOpen !== null) window.clearTimeout(this.refreshAfterOpen);
        this.refreshAfterOpen = window.setTimeout(() => {
            this.refreshAfterOpen = null;
            if (!this.destroyed) void this.load(false);
        }, 1600);
    }

    private targetName(target = this.target): string {
        return this.t(target.labelKey);
    }

    private targetTile(target: SearchTarget, extra = ""): string {
        const cls = `syh-engine${extra ? ` ${extra}` : ""}`;
        if (target.kind === "local") return `<span class="${cls}">${iconSvg("iconSyhSearch")}</span>`;
        return `<span class="${cls}" style="--syh-engine:${target.color}">${escapeHtml(target.glyph || "")}</span>`;
    }

    private placeholder(): string {
        return this.target.kind === "local"
            ? this.t("searchPlaceholder")
            : this.t("searchPlaceholderWeb", this.targetName());
    }

    private updateTargetUI(): void {
        if (!this.refs) return;
        this.refs.targetIcon.innerHTML = this.targetTile(this.target);
        this.refs.input.placeholder = this.placeholder();
        this.refs.input.setAttribute("aria-label", this.placeholder());
        const title = `${this.t("searchTargetTitle")} · ${this.targetName()}`;
        this.refs.targetBtn.title = title;
        this.refs.targetBtn.setAttribute("aria-label", title);
    }

    private applyTarget(target: SearchTarget, persist = true): void {
        this.target = target;
        if (!this.refs) return;
        if (persist) this.port.setSearchTarget(target.id);
        this.updateTargetUI();
        this.closeTargetPanel();
        this.closePanel();
        this.searchToken++;
        this.hits = [];
        this.searchTotal = 0;
        this.searchPage = 1;
        this.activeIndex = -1;
        const query = this.refs.input.value.trim();
        if (!query) return;
        if (target.kind === "web") this.renderWebPanel(query);
        else this.scheduleSearch(0);
    }

    private selectTarget(target: SearchTarget): void {
        this.closeTargetPanel();
        if (target.id !== this.target.id) {
            this.applyTarget(target);
        } else {
            const query = this.refs.input.value.trim();
            if (query) {
                if (this.target.kind === "web") this.renderWebPanel(query);
                else this.scheduleSearch(0);
            }
        }
        this.refs.input.focus();
    }

    private toggleTargetPanel(): void {
        if (this.targetPanelOpen) {
            this.closeTargetPanel();
            return;
        }
        this.closePanel();
        this.renderTargetPanel();
    }

    private renderTargetPanel(): void {
        const option = (target: SearchTarget): string => {
            const selected = target.id === this.target.id;
            return `<button type="button" class="syh-target-option${
                selected ? " is-selected" : ""
            }" data-target="${escapeHtml(target.id)}" role="option" aria-selected="${selected}">
  ${this.targetTile(target)}
  <span class="syh-target-option__name">${escapeHtml(this.targetName(target))}</span>
  ${selected ? `<span class="syh-target-option__check">${iconSvg("iconSyhCheck")}</span>` : ""}
</button>`;
        };
        const locals = SEARCH_TARGETS.filter(item => item.kind === "local").map(option).join("");
        const webs = SEARCH_TARGETS.filter(item => item.kind === "web").map(option).join("");
        this.refs.targetPanel.innerHTML = `${locals}<div class="syh-target-divider"></div><div class="syh-target-group">${escapeHtml(
            this.t("webSearchGroup")
        )}</div>${webs}`;
        this.refs.targetPanel.hidden = false;
        this.targetPanelOpen = true;
        this.refs.targetBtn.setAttribute("aria-expanded", "true");
        this.refs.search.classList.add("is-target-open");
    }

    private closeTargetPanel(): void {
        this.refs.targetPanel.hidden = true;
        this.targetPanelOpen = false;
        this.refs.targetBtn.setAttribute("aria-expanded", "false");
        this.refs.search.classList.remove("is-target-open");
    }

    private renderWebPanel(query: string): void {
        const target = this.target;
        if (target.kind !== "web" || !target.url) return;
        this.hits = [];
        this.searchTotal = 0;
        this.activeIndex = -1;
        this.closeTargetPanel();
        this.refs.panel.innerHTML = `<div class="syh-panel__list">
  <button type="button" class="syh-web" data-act="web">
    ${this.targetTile(target, "syh-engine--lg")}
    <span class="syh-web__body">
      <span class="syh-web__title">${escapeHtml(this.t("webSearchAction", this.targetName()))}</span>
      <span class="syh-web__query">${escapeHtml(query)}</span>
    </span>
  </button>
</div>
<div class="syh-panel__foot">
  <span class="syh-panel__hint">${escapeHtml(this.t("webSearchHint"))}</span>
  <span class="syh-panel__count">${escapeHtml(this.t("webSearchOpen"))}</span>
</div>`;
        this.openPanel();
    }

    private runWebSearch(): void {
        const query = this.refs.input.value.trim();
        if (!query || this.target.kind !== "web" || !this.target.url) return;
        this.port.openWebSearch(this.target.url(query));
        this.closePanel();
    }

    private updateClear(): void {
        this.refs.clear.hidden = !this.refs.input.value;
    }

    private scheduleSearch(delay = 140): void {
        if (this.searchTimer !== null) window.clearTimeout(this.searchTimer);
        this.searchPage = 1;
        const query = this.refs.input.value.trim();
        if (!query) {
            this.searchToken++;
            this.hits = [];
            this.closePanel();
            return;
        }
        if (this.target.kind === "web") {
            this.renderWebPanel(query);
            return;
        }
        this.searchTimer = window.setTimeout(() => {
            this.searchTimer = null;
            void this.runSearch(query);
        }, delay);
    }

    private async runSearch(query: string, page = this.searchPage): Promise<void> {
        if (this.target.kind !== "local") return;
        const targetPage = query === this.searchQuery ? page : 1;
        this.searchQuery = query;
        this.searchPage = targetPage;
        const token = ++this.searchToken;
        this.openPanel();
        this.activeIndex = -1;
        this.renderPanelStatus(this.t("searching"));
        try {
            const result = await this.port.search(query, this.data?.notebooks ?? [], targetPage);
            if (this.destroyed || token !== this.searchToken) return;
            if (this.refs.input.value.trim() !== query) return;
            this.hits = result.hits;
            this.searchTotal = result.total;
            const pages = Math.max(1, Math.ceil(this.searchTotal / SEARCH_PAGE_SIZE));
            if (this.searchPage > pages) {
                this.searchPage = pages;
                void this.runSearch(query, pages);
                return;
            }
            this.activeIndex = result.hits.length ? 0 : -1;
            this.renderPanelHits(query);
        } catch (error) {
            if (this.destroyed || token !== this.searchToken) return;
            console.warn("[sy-homepage] search failed", error);
            this.hits = [];
            this.searchTotal = 0;
            this.activeIndex = -1;
            this.renderPanelStatus(this.t("searchError"));
        }
    }

    private renderPanelStatus(message: string): void {
        this.refs.panel.innerHTML = `<div class="syh-panel__list"><div class="syh-panel__status">${escapeHtml(
            message
        )}</div></div>`;
        this.openPanel();
    }

    private renderPanelHits(query: string): void {
        if (!this.hits.length) {
            this.refs.panel.innerHTML = `<div class="syh-panel__list"><div class="syh-empty syh-empty--panel">
  <div class="syh-empty__title">${escapeHtml(this.t("searchEmptyTitle"))}</div>
  <div class="syh-empty__hint">${escapeHtml(this.t("searchEmptyHint"))}</div>
</div></div>`;
            this.openPanel();
            return;
        }
        const list = this.hits
            .map((hit, index) => {
                const path = [hit.notebookName, hit.parentPath]
                    .filter(Boolean)
                    .join(" / ")
                    .replace(/ \/ /g, "/");
                const pathLabel = path ? `${path}/` : "";
                const emoji = emojiFromHex(hit.icon);
                const hitIcon = emoji ? `<span class="syh-hit-card__emoji">${escapeHtml(emoji)}</span>` : iconSvg("iconSyhDoc");
                return `<button type="button" class="syh-hit-card${
                    index === this.activeIndex ? " is-active" : ""
                }" data-index="${index}" data-hit="${escapeHtml(hit.id)}">
  <span class="syh-hit-card__top">
    <span class="syh-hit-card__icon">${hitIcon}</span>
    <span class="syh-hit-card__title">${highlightMatch(
        hit.title || this.t("newDocPlaceholder"),
        query
    )}</span>
  </span>
  <span class="syh-hit-card__path">${escapeHtml(pathLabel)}</span>
</button>`;
            })
            .join("");
        this.refs.panel.innerHTML = `<div class="syh-panel__list syh-hit-grid">${list}</div>${this.panelFooter()}`;
        this.openPanel();
    }

    private panelFooter(): string {
        const pages = Math.max(1, Math.ceil(this.searchTotal / SEARCH_PAGE_SIZE));
        const pager =
            pages > 1
                ? `<div class="syh-pager">
  <button type="button" class="syh-pager__btn syh-pager__btn--prev" data-page="prev" title="${escapeHtml(
      this.t("pagePrev")
  )}" aria-label="${escapeHtml(this.t("pagePrev"))}"${this.searchPage <= 1 ? " disabled" : ""}>${iconSvg(
      "iconSyhChevron"
  )}</button>
  <span class="syh-pager__label">${this.searchPage} / ${pages}</span>
  <button type="button" class="syh-pager__btn" data-page="next" title="${escapeHtml(
      this.t("pageNext")
  )}" aria-label="${escapeHtml(this.t("pageNext"))}"${this.searchPage >= pages ? " disabled" : ""}>${iconSvg(
      "iconSyhChevron"
  )}</button>
</div>`
                : "";
        return `<div class="syh-panel__foot">
  <span class="syh-panel__hint">${escapeHtml(this.t("panelHint"))}</span>
  ${pager}
  <span class="syh-panel__count">${escapeHtml(this.t("searchResultCount", this.searchTotal))}</span>
</div>`;
    }

    private goToPage(page: number): void {
        if (this.target.kind !== "local") return;
        const query = this.refs.input.value.trim();
        if (!query) return;
        const pages = Math.max(1, Math.ceil(this.searchTotal / SEARCH_PAGE_SIZE));
        const next = Math.min(pages, Math.max(1, page));
        if (next === this.searchPage) return;
        this.searchPage = next;
        this.activeIndex = -1;
        void this.runSearch(query, next);
        this.refs.input.focus();
    }

    private onSearchKeydown(event: KeyboardEvent): void {
        if (event.key === "ArrowDown" || event.key === "ArrowUp") {
            if (!this.hits.length) return;
            event.preventDefault();
            const direction = event.key === "ArrowDown" ? 1 : -1;
            this.activeIndex = (this.activeIndex + direction + this.hits.length) % this.hits.length;
            this.highlightActiveHit();
            return;
        }
        if (event.key === "Enter") {
            event.preventDefault();
            if (this.target.kind === "web") {
                this.runWebSearch();
                return;
            }
            if (this.hits.length) {
                this.openHit(this.activeIndex >= 0 ? this.activeIndex : 0);
            }
            return;
        }
        if (event.key === "Escape") {
            event.preventDefault();
            if (this.targetPanelOpen) {
                this.closeTargetPanel();
            } else if (this.panelOpen) {
                this.closePanel();
            } else {
                this.refs.input.blur();
            }
        }
    }

    private highlightActiveHit(): void {
        const items = this.refs.panel.querySelectorAll<HTMLElement>(".syh-hit-card");
        items.forEach((item, index) => item.classList.toggle("is-active", index === this.activeIndex));
        items[this.activeIndex]?.scrollIntoView({ block: "nearest" });
    }

    private openHit(index: number): void {
        const hit = this.hits[index];
        if (!hit) return;
        this.port.openDoc(hit.id);
        this.resetSearch();
        this.queueRefresh();
    }

    private clearSearch(): void {
        this.refs.input.value = "";
        this.updateClear();
        this.resetSearch();
        this.refs.input.focus();
    }

    private resetSearch(): void {
        this.searchToken++;
        this.hits = [];
        this.searchTotal = 0;
        this.searchPage = 1;
        this.searchQuery = "";
        this.activeIndex = -1;
        this.refs.input.value = "";
        this.updateClear();
        this.closeTargetPanel();
        this.closePanel();
    }

    private openPanel(): void {
        this.panelOpen = true;
        this.refs.panel.hidden = false;
        this.refs.search.classList.add("is-open");
    }

    private closePanel(): void {
        this.panelOpen = false;
        this.refs.panel.hidden = true;
        this.refs.search.classList.remove("is-open");
    }
}
