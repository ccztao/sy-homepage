import { Dialog } from "siyuan";
import type HomepagePlugin from "../index";
import { fetchNotebooks } from "./api";
import { HOME_MODULES } from "./modules";
import { escapeHtml } from "./format";
import type { HomeSettings } from "./types";

export class SettingsDialog {
    private dialog: Dialog | null = null;

    constructor(private plugin: HomepagePlugin) {}

    open(): void {
        this.dialog?.destroy();
        const t = this.plugin.t;
        const settings = this.plugin.settings;
        const row = (key: keyof HomeSettings, title: string, description: string, checked: boolean): string =>
            `<label class="syh-setting">
  <span class="syh-setting__copy">
    <span class="syh-setting__title">${escapeHtml(title)}</span>
    <span class="syh-setting__desc">${escapeHtml(description)}</span>
  </span>
  <input type="checkbox" class="b3-switch" data-key="${key}"${checked ? " checked" : ""} />
</label>`;

        const content = `<div class="b3-dialog__content syh-dialog syh-settings">
  ${row("autoOpen", t("settingAutoOpen"), t("settingAutoOpenDesc"), settings.autoOpen)}
  ${row("topBar", t("settingTopBar"), t("settingTopBarDesc"), settings.topBar)}
  ${row("lunar", t("settingLunar"), t("settingLunarDesc"), settings.lunar)}
  <div class="syh-setting-block">
    <div class="syh-setting__title">${escapeHtml(t("settingExcludeNotebooks"))}</div>
    <div class="syh-setting__desc">${escapeHtml(t("settingExcludeNotebooksDesc"))}</div>
    <div class="syh-notebook-picks" data-role="notebook-picks"><span class="syh-setting__desc">${escapeHtml(
        t("loadingNotebooks")
    )}</span></div>
  </div>
  <div class="syh-setting-block">
    <div class="syh-setting__title">${escapeHtml(t("customModulesTitle"))}</div>
    <div class="syh-setting__desc">${escapeHtml(t("customModulesDesc"))}</div>
    <div class="syh-module-picks">
      ${HOME_MODULES.map(module => `<label class="syh-pick">
  <input type="checkbox" data-module="${module.id}"${
      settings.customModules.includes(module.id) ? " checked" : ""
  } />
  <span class="syh-pick__name">${escapeHtml(t(module.labelKey))}</span>
</label>`).join("")}
    </div>
  </div>
  <div class="b3-dialog__action">
    <span class="syh-settings__version">${escapeHtml(this.plugin.t("pluginName"))} ${escapeHtml(this.plugin.version)}</span>
    <button type="button" class="b3-button b3-button--text" data-act="close">${escapeHtml(t("done"))}</button>
  </div>
</div>`;

        const dialog = new Dialog({
            title: t("settingsTitle"),
            width: window.innerWidth <= 720 ? "92vw" : "min(560px, calc(100vw - 48px))",
            height: window.innerHeight <= 720 ? "86vh" : "min(78vh, 720px)",
            content,
            destroyCallback: () => {
                if (this.dialog === dialog) this.dialog = null;
            },
        });
        this.dialog = dialog;
        const element = dialog.element;
        element.querySelectorAll<HTMLInputElement>("[data-key]").forEach(input => {
            input.addEventListener("change", () => {
                const key = input.dataset.key as keyof HomeSettings;
                if (!key) return;
                this.plugin.updateSetting(key, input.checked);
            });
        });
        element.querySelector('[data-act="close"]')?.addEventListener("click", () => dialog.destroy());
        element.querySelectorAll<HTMLInputElement>("input[data-module]").forEach(input => {
            input.addEventListener("change", () => {
                const checked = Array.from(
                    element.querySelectorAll<HTMLInputElement>("input[data-module]:checked")
                ).map(item => item.dataset.module || "");
                const current = this.plugin.settings.customModules || [];
                const ordered = current
                    .filter(id => checked.includes(id))
                    .concat(checked.filter(id => !current.includes(id)));
                this.plugin.updateSetting("customModules", ordered);
            });
        });

        const picks = element.querySelector<HTMLElement>('[data-role="notebook-picks"]');
        if (!picks) return;
        void fetchNotebooks()
            .then(notebooks => {
                if (!picks.isConnected) return;
                if (!notebooks.length) {
                    picks.innerHTML = `<span class="syh-setting__desc">${escapeHtml(t("noNotebooks"))}</span>`;
                    return;
                }
                const excluded = new Set(this.plugin.settings.excludedNotebooks);
                picks.innerHTML = notebooks
                    .map(
                        item => `<label class="syh-pick">
  <input type="checkbox" data-notebook value="${escapeHtml(item.id)}"${excluded.has(item.id) ? " checked" : ""} />
  <span class="syh-pick__name">${escapeHtml(item.name)}</span>
</label>`
                    )
                    .join("");
                picks.querySelectorAll<HTMLInputElement>("input[data-notebook]").forEach(input => {
                    input.addEventListener("change", () => {
                        const selected = Array.from(
                            picks.querySelectorAll<HTMLInputElement>("input[data-notebook]:checked")
                        ).map(item => item.value);
                        this.plugin.updateSetting("excludedNotebooks", selected);
                    });
                });
            })
            .catch(error => {
                console.warn("[sy-homepage] failed to load notebooks for settings", error);
                if (picks.isConnected) {
                    picks.innerHTML = `<span class="syh-setting__desc">${escapeHtml(
                        t("notebooksLoadFailed")
                    )}</span>`;
                }
            });
    }
}
