import { Dialog } from "siyuan";
import type HomepagePlugin from "../index";
import { fetchNotebooks } from "./api";
import { cityLabel, searchCities } from "./weather";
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

        const weatherCity = settings.weatherCity;
        const cityBlock = `<div class="syh-setting-block">
  <div class="syh-setting__title">${escapeHtml(t("weatherCityTitle"))}</div>
  <div class="syh-setting__desc">${escapeHtml(t("weatherCityDesc"))}</div>
  <div class="syh-city-row">
    <span class="syh-city-current" data-role="weather-city-current">${escapeHtml(
        weatherCity ? cityLabel(weatherCity) : t("weatherNoCity")
    )}</span>
    <button type="button" class="b3-button b3-button--text" data-act="weather-city-clear">${escapeHtml(
        t("weatherClearCity")
    )}</button>
  </div>
  <div class="syh-city-search">
    <input class="b3-text-field" data-role="weather-city-input" placeholder="${escapeHtml(
        t("weatherSearchPlaceholder")
    )}" />
    <button type="button" class="b3-button b3-button--outline" data-act="weather-city-search">${escapeHtml(
        t("weatherSearch")
    )}</button>
  </div>
  <div class="syh-city-results" data-role="weather-city-results"></div>
</div>`;
        const content = `<div class="b3-dialog__content syh-dialog syh-settings">
  <style>
.syh-doctask-settings {
    margin: 12px 0;
    padding: 12px 14px;
    border: 1px solid var(--syh-hairline, rgba(127,127,127,.18));
    border-radius: 10px;
    background: var(--syh-soft, rgba(127,127,127,.06));
}
.syh-doctask-settings > .syh-setting__title {
    font-size: 13px;
    font-weight: 600;
}
.syh-doctask-settings .syh-setting-group {
    margin-top: 8px;
    padding-left: 10px;
    border-top: 1px solid var(--syh-hairline, rgba(127,127,127,.18));
    border-left: 2px solid var(--syh-hairline, rgba(127,127,127,.18));
}
.syh-doctask-settings .syh-setting-group .syh-setting {
    padding: 8px 0;
    border-bottom: 0;
}
.syh-doctask-settings .syh-setting__title {
    font-size: 13px;
    font-weight: 500;
}
.syh-doctask-settings .syh-setting__desc {
    font-size: 10.5px;
}
.syh-doctask-settings .syh-setting__subtitle {
    margin: 14px 0 6px;
    color: var(--syh-faint, rgba(127,127,127,.75));
    font-size: 10px;
    font-weight: 600;
    letter-spacing: 0.08em;
    text-transform: uppercase;
}
.syh-doctask-settings .syh-notebook-picks {
    margin-top: 4px;
}
</style>
  ${row("autoOpen", t("settingAutoOpen"), t("settingAutoOpenDesc"), settings.autoOpen)}
  ${row("topBar", t("settingTopBar"), t("settingTopBarDesc"), settings.topBar)}
  ${row("lunar", t("settingLunar"), t("settingLunarDesc"), settings.lunar)}
  ${row("showWash", t("settingWash"), t("settingWashDesc"), settings.showWash)}
  ${cityBlock}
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
  <span class="syh-pick__name">${escapeHtml(t(module.labelKey))}</span>${
      module.sourceKey ? `<span class="syh-pick__source">${escapeHtml(t(module.sourceKey))}</span>` : ""
  }
</label>`).join("")}
    </div>
  </div>
  <div class="syh-setting-block syh-doctask-settings">
    <div class="syh-setting__title">${escapeHtml(t("settingDocTasks"))}</div>
    <div class="syh-setting__desc">${escapeHtml(t("settingDocTasksDesc"))}</div>
    <div class="syh-setting-group">
      ${row("docTaskHideManaged", t("settingDocTaskHideManaged"), t("settingDocTaskHideManagedDesc"), settings.docTaskHideManaged)}
      ${row("docTaskOnlyTodo", t("settingDocTaskOnlyTodo"), t("settingDocTaskOnlyTodoDesc"), settings.docTaskOnlyTodo)}
    </div>
    <div class="syh-setting__subtitle">${escapeHtml(t("settingDocTaskScope"))}</div>
    <select class="b3-select" data-role="doctask-scope">
      <option value="all"${settings.docTaskNotebooks.length === 0 ? " selected" : ""}>${escapeHtml(t("settingDocTaskScopeAll"))}</option>
      <option value="selected"${settings.docTaskNotebooks.length > 0 ? " selected" : ""}>${escapeHtml(t("settingDocTaskScopeSelected"))}</option>
    </select>
    <div class="syh-notebook-picks" data-role="doctask-notebook-picks"${settings.docTaskNotebooks.length === 0 ? " hidden" : ""}></div>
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

        const cityInput = element.querySelector<HTMLInputElement>('[data-role="weather-city-input"]');
        const cityResults = element.querySelector<HTMLElement>('[data-role="weather-city-results"]');
        const cityCurrent = element.querySelector<HTMLElement>('[data-role="weather-city-current"]');
        const runCitySearch = () => {
            const keyword = cityInput?.value.trim() || "";
            if (!keyword || !cityResults) return;
            cityResults.innerHTML = `<span class="syh-setting__desc">${escapeHtml(t("weatherLoading"))}</span>`;
            void searchCities(keyword, this.plugin.isZh() ? "zh" : "en")
                .then(cities => {
                    if (!cityResults) return;
                    if (!cities.length) {
                        cityResults.innerHTML = `<span class="syh-setting__desc">${escapeHtml(
                            t("weatherNoResults")
                        )}</span>`;
                        return;
                    }
                    cityResults.innerHTML = cities
                        .map(
                            (city, index) => `<button type="button" class="syh-city-result" data-city-index="${index}">
  <span class="syh-city-result__name">${escapeHtml(cityLabel(city))}</span>
  <span class="syh-city-result__sub">${escapeHtml(
      [city.admin1, city.country].filter(Boolean).join(" · ")
  )}</span>
</button>`
                        )
                        .join("");
                    cityResults.querySelectorAll<HTMLButtonElement>("[data-city-index]").forEach(button => {
                        button.addEventListener("click", () => {
                            const city = cities[Number(button.dataset.cityIndex)];
                            if (!city) return;
                            this.plugin.updateSetting("weatherCity", city);
                            if (cityCurrent) cityCurrent.textContent = cityLabel(city);
                            if (cityResults) cityResults.innerHTML = "";
                            if (cityInput) cityInput.value = "";
                        });
                    });
                })
                .catch(error => {
                    console.warn("[sy-homepage] failed to search cities", error);
                    if (cityResults) {
                        cityResults.innerHTML = `<span class="syh-setting__desc">${escapeHtml(
                            t("weatherSearchFailed")
                        )}</span>`;
                    }
                });
        };
        element.querySelector('[data-act="weather-city-search"]')?.addEventListener("click", runCitySearch);
        cityInput?.addEventListener("keydown", event => {
            if (event.key === "Enter" && !event.isComposing) {
                event.preventDefault();
                runCitySearch();
            }
        });
        element.querySelector('[data-act="weather-city-clear"]')?.addEventListener("click", () => {
            this.plugin.updateSetting("weatherCity", null);
            if (cityCurrent) cityCurrent.textContent = t("weatherNoCity");
            if (cityResults) cityResults.innerHTML = "";
            if (cityInput) cityInput.value = "";
        });

        const picks = element.querySelector<HTMLElement>('[data-role="notebook-picks"]');
        const docPicks = element.querySelector<HTMLElement>('[data-role="doctask-notebook-picks"]');
        const docScope = element.querySelector<HTMLSelectElement>('[data-role="doctask-scope"]');
        if (!picks && !docPicks) return;

        const renderExcludedPicks = (notebooks: Awaited<ReturnType<typeof fetchNotebooks>>) => {
            if (!picks) return;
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
        };

        const renderDocPicks = (notebooks: Awaited<ReturnType<typeof fetchNotebooks>>) => {
            if (!docPicks) return;
            if (!docPicks.isConnected) return;
            if (!notebooks.length) {
                docPicks.innerHTML = `<span class="syh-setting__desc">${escapeHtml(t("noNotebooks"))}</span>`;
                return;
            }
            const selected = new Set(this.plugin.settings.docTaskNotebooks);
            docPicks.innerHTML = notebooks
                .map(
                    item => `<label class="syh-pick">
  <input type="checkbox" data-doctask-notebook value="${escapeHtml(item.id)}"${selected.has(item.id) ? " checked" : ""} />
  <span class="syh-pick__name">${escapeHtml(item.name)}</span>
</label>`
                )
                .join("");
            docPicks.querySelectorAll<HTMLInputElement>("input[data-doctask-notebook]").forEach(input => {
                input.addEventListener("change", () => {
                    const selectedIds = Array.from(
                        docPicks.querySelectorAll<HTMLInputElement>("input[data-doctask-notebook]:checked")
                    ).map(item => item.value);
                    this.plugin.updateSetting("docTaskNotebooks", selectedIds);
                });
            });
        };

        docScope?.addEventListener("change", () => {
            if (!docPicks) return;
            if (docScope.value === "all") {
                this.plugin.updateSetting("docTaskNotebooks", []);
                docPicks.hidden = true;
            } else {
                docPicks.hidden = false;
            }
        });

        void fetchNotebooks()
            .then(notebooks => {
                renderExcludedPicks(notebooks);
                renderDocPicks(notebooks);
            })
            .catch(error => {
                console.warn("[sy-homepage] failed to load notebooks for settings", error);
                if (picks?.isConnected) {
                    picks.innerHTML = `<span class="syh-setting__desc">${escapeHtml(
                        t("notebooksLoadFailed")
                    )}</span>`;
                }
                if (docPicks?.isConnected) {
                    docPicks.innerHTML = `<span class="syh-setting__desc">${escapeHtml(
                        t("notebooksLoadFailed")
                    )}</span>`;
                }
            });
    }
}
