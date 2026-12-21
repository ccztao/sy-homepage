import { Dialog, Plugin, expandDocTree, openTab, platformUtils, showMessage } from "siyuan";
import "./styles.scss";
import { createDocument, ensureDailyNote, loadHomeData, searchDocuments, setDocumentFavorite, setTaskDone, toggleCheckin } from "./home/api";
import { loadWeather } from "./home/weather";
import { isCheckinDone } from "./home/checkin";
import { SYH_ICONS } from "./home/icons";
import { createT, isChineseLocale, type T } from "./home/i18n";
import { NewDocDialog } from "./home/newDoc";
import { SettingsDialog } from "./home/settings";
import { DEFAULT_MODULES, DEFAULT_MODULE_SIZES, HOME_MODULES, parseModuleSize, DEFAULT_CUSTOM_MODULES } from "./home/modules";
import { DEFAULT_SETTINGS, type HomePort, type HomeSettings, type PageMode } from "./home/types";
import { HomeView } from "./home/view";

const TAB_TYPE = "home";
const SETTINGS_FILE = "settings.json";

export default class HomepagePlugin extends Plugin {
    readonly version = "0.2.11";
    t!: T;
    settings: HomeSettings = { ...DEFAULT_SETTINGS };

    private views = new Set<HomeView>();
    private mobileDialog: Dialog | null = null;
    private autoOpenTimer: number | null = null;
    private topBarAdded = false;

    async onload(): Promise<void> {
        this.t = createT(this.i18n);
        this.addIcons(SYH_ICONS);
        await this.loadSettings();
        this.registerHomeTab();
        this.registerCommands();
        if (this.settings.topBar) this.addTopBarEntry();
    }

    onLayoutReady(): void {
        if (!this.settings.autoOpen || this.isMobile()) return;
        if (this.hasOpenHomeTab()) return;
        this.autoOpenTimer = window.setTimeout(() => {
            this.autoOpenTimer = null;
            if (!this.hasOpenHomeTab()) this.openHome();
        }, 900);
    }

    onunload(): void {
        if (this.autoOpenTimer !== null) window.clearTimeout(this.autoOpenTimer);
        this.autoOpenTimer = null;
        if (this.mobileDialog) {
            this.mobileDialog.destroy();
            this.mobileDialog = null;
        }
        for (const view of this.views) view.destroy();
        this.views.clear();
        if (this.topBarAdded) {
            try {
                this.removeTopBar(this.topBarId());
            } catch {
                /* the host already removed it */
            }
            this.topBarAdded = false;
        }
    }

    openHome(): void {
        if (this.focusHomeTab()) return;
        if (this.isMobile()) {
            this.openMobileHome();
            return;
        }
        void openTab({
            app: this.app,
            custom: {
                id: this.name + TAB_TYPE,
                icon: "iconSyhHome",
                title: this.t("pluginName"),
                data: {},
            },
        });
    }

    openSettings(): void {
        new SettingsDialog(this).open();
    }

    updateSetting<K extends keyof HomeSettings>(key: K, value: HomeSettings[K]): void {
        this.settings = { ...this.settings, [key]: value };
        for (const view of this.views) view.updateSettings(this.settings);
        if (key === "topBar") this.syncTopBar();
        if (key === "excludedNotebooks" || key.startsWith("docTask")) this.refreshViews();
        void this.saveData(SETTINGS_FILE, this.settings).catch(error =>
            console.warn("[sy-homepage] failed to save settings", error)
        );
    }

    refreshViews(): void {
        for (const view of this.views) view.refresh();
    }

    private registerHomeTab(): void {
        const plugin = this;
        this.addTab({
            type: TAB_TYPE,
            init: tab => {
                const view = new HomeView(tab.element as HTMLElement, this.buildPort(), this.settings, this.t, this.isZh());
                (tab as any).__syhHomeView = view;
                this.views.add(view);
                view.mount();
            },
            destroy: function (this: any) {
                const view: HomeView | undefined = this.__syhHomeView;
                if (!view) return;
                plugin.views.delete(view);
                view.destroy();
                this.__syhHomeView = undefined;
            } as any,
        });
    }

    private buildPort(): HomePort {
        return {
            load: () =>
                loadHomeData(10, this.settings.excludedNotebooks, {
                    notebooks: this.settings.docTaskNotebooks,
                    hideManaged: this.settings.docTaskHideManaged && Boolean(findTaskManagerPlugin()),
                    onlyTodo: this.settings.docTaskOnlyTodo,
                    limit: this.settings.docTaskLimit,
                }, {
                    modules: this.settings.customModules,
                    pageMode: this.settings.pageMode,
                }),
            search: (keyword, notebooks, page) => searchDocuments(keyword, notebooks, page),
            openDoc: id => {
                void openTab({ app: this.app, doc: { id } }).catch(error => {
                    console.warn("[sy-homepage] failed to open document", error);
                    showMessage(this.t("openDocFailed"), 3000, "error");
                });
            },
            revealNotebook: id => this.revealNotebook(id),
            toggleFavorite: async (id, favorite) => {
                try {
                    await setDocumentFavorite(id, favorite);
                } catch (error) {
                    console.warn("[sy-homepage] failed to update favorite", error);
                    showMessage(this.t("favoriteFailed"), 3000, "error");
                    throw error;
                }
            },
            setPageMode: mode => this.updateSetting("pageMode", mode),
            setCustomModules: ids => this.updateSetting("customModules", ids),
            setModuleSize: (id, size) =>
                this.updateSetting("customSizes", {
                    ...this.settings.customSizes,
                    [id]: parseModuleSize(size),
                }),
            ensureDailyNote: async date => {
                try {
                    return await ensureDailyNote(date);
                } catch (error) {
                    console.warn("[sy-homepage] failed to create daily note", error);
                    showMessage(this.t("dailyNoteFailed"), 3000, "error");
                    throw error;
                }
            },
            setTaskDone: async (id, done) => {
                try {
                    const store = findTaskManagerPlugin()?.store;
                    const task =
                        store &&
                        (typeof store.getTask === "function"
                            ? store.getTask(id)
                            : store.tasks?.find((item: any) => item?.id === id));
                    if (store && task && typeof store.updateTask === "function") {
                        store.updateTask(id, {
                            status: done ? "done" : "todo",
                            completedAt: done ? Date.now() : null,
                        });
                        if (typeof store.flush === "function") await store.flush();
                        return;
                    }
                    await setTaskDone(id, done);
                } catch (error) {
                    console.warn("[sy-homepage] failed to update task", error);
                    showMessage(this.t("taskDoneFailed"), 3000, "error");
                    throw error;
                }
            },
            toggleCheckin: async (id, date) => {
                const plugin = findTaskManagerPlugin();
                const store = plugin?.store;
                if (store && typeof store.getCheckin === "function") {
                    const checkin = store.getCheckin(id);
                    const current = checkin?.records?.[date];
                    const target = Math.max(1, Number(current?.target) || Number(checkin?.target) || 1);
                    const done = Boolean(current) && isCheckinDone(current?.count, target);
                    if (plugin && typeof plugin.setCheckinChecked === "function") {
                        await plugin.setCheckinChecked(id, date, !done);
                        return;
                    }
                    if (typeof store.toggleCheckin === "function") {
                        if (done && typeof store.clearCheckin === "function") store.clearCheckin(id, date);
                        else store.toggleCheckin(id, date);
                        if (typeof store.flush === "function") await store.flush();
                        return;
                    }
                }
                await toggleCheckin(id, date);
            },
            loadWeather: force => loadWeather(this.settings.weatherCity, force),
            setSearchTarget: id => this.updateSetting("searchTarget", id),
            openWebSearch: url => this.openWebSearch(url),
            openNativeSearch: query => this.openNativeSearch(query),
            newDoc: () => this.openNewDocDialog(),
            openSettings: () => this.openSettings(),
        };
    }

    private registerCommands(): void {
        this.addCommand({
            langKey: "openHome",
            hotkey: "",
            callback: () => this.openHome(),
        });
        this.addCommand({
            langKey: "openHomeSettings",
            hotkey: "",
            callback: () => this.openSettings(),
        });
    }

    private async loadSettings(): Promise<void> {
        try {
            const raw: any = await this.loadData(SETTINGS_FILE);
            if (raw && typeof raw === "object") {
                this.settings = {
                    autoOpen: typeof raw.autoOpen === "boolean" ? raw.autoOpen : DEFAULT_SETTINGS.autoOpen,
                    topBar: typeof raw.topBar === "boolean" ? raw.topBar : DEFAULT_SETTINGS.topBar,
                    lunar: typeof raw.lunar === "boolean" ? raw.lunar : DEFAULT_SETTINGS.lunar,
                    excludedNotebooks: Array.isArray(raw.excludedNotebooks)
                        ? raw.excludedNotebooks.filter((id: unknown): id is string => typeof id === "string")
                        : [],
                    searchTarget: typeof raw.searchTarget === "string" ? raw.searchTarget : "local",
                    pageMode: raw.pageMode === "custom" ? "custom" : "classic",
                    customModules: Array.isArray(raw.customModules)
                        ? raw.customModules.filter((id: unknown): id is string => typeof id === "string")
                        : [...DEFAULT_CUSTOM_MODULES],
                    customSizes: Object.fromEntries(
                        HOME_MODULES.map(module => [
                            module.id,
                            raw.customSizes && typeof raw.customSizes === "object"
                                ? parseModuleSize(raw.customSizes[module.id])
                                : DEFAULT_MODULE_SIZES[module.id],
                        ])
                    ),
                    docTaskNotebooks: Array.isArray(raw.docTaskNotebooks)
                        ? raw.docTaskNotebooks.filter((id: unknown): id is string => typeof id === "string")
                        : [],
                    docTaskHideManaged:
                        typeof raw.docTaskHideManaged === "boolean"
                            ? raw.docTaskHideManaged
                            : DEFAULT_SETTINGS.docTaskHideManaged,
                    docTaskOnlyTodo:
                        typeof raw.docTaskOnlyTodo === "boolean"
                            ? raw.docTaskOnlyTodo
                            : DEFAULT_SETTINGS.docTaskOnlyTodo,
                    docTaskLimit: Number.isFinite(Number(raw.docTaskLimit))
                        ? Math.max(1, Math.min(200, Math.floor(Number(raw.docTaskLimit))))
                        : DEFAULT_SETTINGS.docTaskLimit,
                    showWash:
                        typeof raw.showWash === "boolean" ? raw.showWash : DEFAULT_SETTINGS.showWash,
                    weatherCity:
                        raw.weatherCity &&
                        typeof raw.weatherCity === "object" &&
                        typeof raw.weatherCity.name === "string" &&
                        Number.isFinite(Number(raw.weatherCity.latitude)) &&
                        Number.isFinite(Number(raw.weatherCity.longitude))
                            ? {
                                  name: String(raw.weatherCity.name),
                                  latitude: Number(raw.weatherCity.latitude),
                                  longitude: Number(raw.weatherCity.longitude),
                                  timezone:
                                      typeof raw.weatherCity.timezone === "string"
                                          ? raw.weatherCity.timezone
                                          : undefined,
                                  admin1:
                                      typeof raw.weatherCity.admin1 === "string"
                                          ? raw.weatherCity.admin1
                                          : undefined,
                                  country:
                                      typeof raw.weatherCity.country === "string"
                                          ? raw.weatherCity.country
                                          : undefined,
                              }
                            : null,
                };
            }
        } catch (error) {
            console.warn("[sy-homepage] failed to load settings", error);
        }
    }

    private topBarId(): string {
        return this.name + "-topbar";
    }

    private addTopBarEntry(): void {
        try {
            this.addTopBar({
                id: this.topBarId(),
                icon: "iconSyhHome",
                title: this.t("openHome"),
                position: "right",
                callback: () => this.openHome(),
                contextMenu: menu => {
                    menu.addItem({
                        label: this.t("openHomeSettings"),
                        icon: "iconSettings",
                        click: () => this.openSettings(),
                    });
                },
            });
            this.topBarAdded = true;
        } catch (error) {
            console.warn("[sy-homepage] failed to add top bar entry", error);
        }
    }

    private syncTopBar(): void {
        if (this.settings.topBar) {
            if (!this.topBarAdded) this.addTopBarEntry();
        } else if (this.topBarAdded) {
            try {
                this.removeTopBar(this.topBarId());
            } catch (error) {
                console.warn("[sy-homepage] failed to remove top bar entry", error);
            }
            this.topBarAdded = false;
        }
    }

    private hasOpenHomeTab(): boolean {
        return this.homeTabEntries().some(item => item?.tab?.headElement?.isConnected);
    }

    private focusHomeTab(): boolean {
        for (const item of this.homeTabEntries()) {
            const head = item?.tab?.headElement as HTMLElement | undefined;
            if (head?.isConnected) {
                head.click();
                return true;
            }
        }
        return false;
    }

    private homeTabEntries(): any[] {
        try {
            const opened = this.getOpenedTab() as Record<string, any[]>;
            return Array.isArray(opened?.[TAB_TYPE]) ? opened[TAB_TYPE] : [];
        } catch {
            return [];
        }
    }

    private openMobileHome(): void {
        if (this.mobileDialog) return;
        let view: HomeView | null = null;
        const dialog = new Dialog({
            title: this.t("pluginName"),
            width: "94vw",
            content: `<div class="b3-dialog__content syh-mobile-wrap"><div class="syh-mobile"></div></div>`,
            destroyCallback: () => {
                if (this.mobileDialog === dialog) this.mobileDialog = null;
                if (view) {
                    this.views.delete(view);
                    view.destroy();
                    view = null;
                }
            },
        });
        this.mobileDialog = dialog;
        const host = dialog.element.querySelector(".syh-mobile") as HTMLElement | null;
        if (!host) {
            dialog.destroy();
            return;
        }
        view = new HomeView(host, this.buildPort(), this.settings, this.t, this.isZh());
        this.views.add(view);
        view.mount();
    }

    private openNativeSearch(query: string): void {
        const bar = document.querySelector<HTMLElement>("#barSearch");
        if (!bar) {
            showMessage(this.t("nativeSearchFailed"), 3000, "error");
            return;
        }
        bar.click();
        const keyword = query.trim();
        if (!keyword) return;
        let attempts = 0;
        const fill = (): void => {
            const input = document.querySelector<HTMLTextAreaElement>("#searchInput");
            if (!input) {
                if (attempts++ < 12) window.setTimeout(fill, 50);
                return;
            }
            input.value = keyword;
            input.dispatchEvent(
                new InputEvent("input", { bubbles: true, inputType: "insertText", data: keyword })
            );
            input.focus();
            input.selectionStart = input.selectionEnd = keyword.length;
        };
        fill();
    }

    private openWebSearch(url: string): void {
        try {
            const link = document.createElement("a");
            link.href = url;
            link.target = "_blank";
            link.rel = "noopener noreferrer";
            link.style.display = "none";
            document.body.appendChild(link);
            link.click();
            link.remove();
        } catch (error) {
            console.warn("[sy-homepage] failed to open web search", error);
            showMessage(this.t("webSearchFailed"), 3000, "error");
        }
    }

    private openNewDocDialog(): void {
        const data = this.firstData();
        const notebooks = data?.notebooks ?? [];
        if (!notebooks.length) {
            showMessage(this.t("notebooksEmpty"), 3000, "info");
            return;
        }
        new NewDocDialog({
            t: this.t,
            notebooks,
            preferredNotebookId: data?.recent[0]?.notebookId,
            create: (notebook, title) => createDocument(notebook, title, this.t("newDocPlaceholder")),
            open: id => {
                void openTab({ app: this.app, doc: { id } });
                window.setTimeout(() => this.refreshViews(), 1200);
            },
        }).open();
    }

    private firstData() {
        for (const view of this.views) {
            const data = view.getData();
            if (data) return data;
        }
        return null;
    }

    private revealNotebook(notebookId: string): void {
        const expand = (): void => {
            try {
                const result = expandDocTree({ id: notebookId, isSetCurrent: true }) as unknown;
                if (result && typeof (result as Promise<void>).catch === "function") {
                    (result as Promise<void>).catch(() =>
                        showMessage(this.t("notebookOpenFailed"), 3000, "info")
                    );
                }
            } catch (error) {
                console.warn("[sy-homepage] failed to reveal notebook", error);
                showMessage(this.t("notebookOpenFailed"), 3000, "info");
            }
        };
        try {
            const fileTree = document.querySelector<HTMLElement>(".sy__file");
            if (!fileTree || fileTree.getClientRects().length === 0) {
                const dockItem = document.querySelector<HTMLElement>('.dock__item[data-type="file"]');
                dockItem?.click();
                window.setTimeout(expand, 140);
                return;
            }
        } catch (error) {
            console.warn("[sy-homepage] failed to open the file tree dock", error);
        }
        expand();
    }

    private isMobile(): boolean {
        try {
            return platformUtils.isInIOS() || platformUtils.isInAndroid() || window.innerWidth <= 720;
        } catch {
            return window.innerWidth <= 720;
        }
    }

    isZh(): boolean {
        const lang = (window as any).siyuan?.config?.lang || navigator.language;
        return isChineseLocale(lang);
    }
}

function findTaskManagerPlugin(): any {
    try {
        const app = (window as any).siyuan?.ws?.app;
        const plugins = app?.plugins;
        const list: any[] = Array.isArray(plugins)
            ? plugins
            : Array.from(plugins?.values?.() || []);
        return list.find((item: any) => item?.name === "sy-task-manage") || null;
    } catch {
        return null;
    }
}
