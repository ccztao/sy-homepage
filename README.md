# Minimal Home

A quiet, restrained home page for SiYuan with two modes: **Minimal** and **Custom**. Search is no longer reimplemented — it opens SiYuan's native global search.

![Minimal mode](preview.png)

## What's new (0.2.11)

- **Check-in log** — homepage check-ins now prefer Task Manager 0.3.22+'s `setCheckinChecked`, writing/removing the check-in log block when you check in or undo; older versions fall back automatically.
- **Engineering** — added check-in target tests (`npm test`) and a Release script (`npm run release`).
- **Fixes** — check-in completion now compares count with target; task completion goes through Task Manager's store to avoid overwriting unsaved changes.
- **Performance** — module data loads lazily; Document tasks no longer scans documents when disabled.
- **Other** — empty document tasks are filtered; the preview build is fixed; Open-Meteo attribution is shown.
- **More sizes** — custom modules now support 1×3, 3×1, 2×3 and 3×2 in addition to the existing sizes.
- **Soft background** — a new Show soft background setting lets you hide the faint theme-color wash at the top of the page.
- **Settings polish** — the Document tasks section now uses a card with nested rows, and all settings titles share the same 13px size.
- **Document tasks** — a new opt-in read-only module reads task list blocks from documents; choose all or selected notebooks and hide tasks already in Task Manager. Independent of Task Manager.
- **Check-ins** — the new Today's Check-ins module reads Task Manager check-ins, shows today's progress and target, and syncs check-in/undo back immediately.
- **Weather fix** — weather and city search now go through the SiYuan kernel proxy, avoiding renderer network limits.
- **Task sync** — checking a task updates locally first, then notifies Task Manager; the header now has a manual refresh.
- **UI** — custom modules support 1×1 / 1×2 / 2×1 / 2×2 sizes; the settings dialog adapts to small screens.

## Two modes

- **Minimal** — recent notes, favorites and notebooks, on one screen.
- **Custom** — compose your own dashboard from modules. Switch at the top of the page.

![Custom mode](screenshots/custom-mode.png)

## Custom modules

| Module | Content |
| --- | --- |
| Recently modified | The last 10 edited documents with notebook, path and time. |
| Favorites | Starred documents, shown separately. |
| Notebooks | Every notebook and its document count; click to reveal it. |
| Activity heatmap | Note edits over the last 52 weeks. |
| Calendar | Month view with Gregorian and lunar dates, solar terms and festivals/holidays; days with a daily note show a dot and open it, while blank days create that day's daily note; switch months. |
| Almanac | Lunar date, ganzhi, auspicious/inauspicious activities and solar terms (bundled lunar-javascript). |
| Tasks | Open tasks from Task Manager `sy-task-manage`; checking updates the homepage immediately, notifies Task Manager to reload, and writes back to `tasks.json`; the header has a manual refresh; click to open the linked or project document. |
| Anniversaries / Birthdays | Read-only anniversaries and birthdays from Mankeep `siyuan-mankeep`; 30-day window. |
| Check-ins | Reads today's check-ins from Task Manager, shows progress and target; checking in or undoing syncs back immediately; the log block requires Task Manager 0.3.22+; header refresh. |
| Document tasks | Opt-in, read-only task list blocks from documents; scope to all or selected notebooks, show only open tasks, and hide Task Manager duplicates by blockId; click to open the document. Independent of Task Manager. |
| Weather | Set a city manually to load live Open-Meteo weather: temperature, condition, high/low, feels-like, humidity and wind; 30-minute cache and a header refresh. |

Choose modules in **Settings → Custom mode modules**, pick a city in **Settings → Weather city**, and switch modes at the top of the page. Custom mode uses a fixed four-column bento grid: drag cards to reorder, and use the control at the top-right of each card to switch between 1×1, 1×2, 1×3, 2×1, 2×2, 2×3, 3×1 and 3×2. Order and sizes are saved. Recent notes and favorites are laid out in a single vertical column and scroll vertically; Custom mode uses a wider container to reduce side whitespace, while Minimal mode keeps its compact width.

### Weather

The Weather module uses [Open-Meteo](https://open-meteo.com/): no API key and no device geolocation. You search and save the city manually; requests only send the city coordinates, results are cached for 30 minutes, and the refresh button bypasses the cache. Without a city the module shows a setup hint; network or request failures show an error. Weather data by Open-Meteo.com (CC BY 4.0).

## Works well with

Minimal Home works on its own. For the best Custom mode, pair it with:

- **[Task Manager](https://github.com/ccztao/sy-task-manage)** — tasks, projects, kanban, calendar, Gantt and reminders. The Tasks module reads open tasks, writes completion back, and opens the linked or project document.
- **[Mankeep Contacts](https://github.com/ccztao/siyuan-mankeep)** — contacts, relationships, birthdays, anniversaries and interactions. The Anniversaries / Birthdays module reads them and shows the next 30 days.

Both are available from **Settings → Marketplace**. They are optional; without them, the corresponding modules stay empty.

## Search

- The plugin no longer has its own quick search, web search or result cards.
- Click **Search in SiYuan (⌘P)** in the toolbar to open the native global search; full-text search, filters and saved queries all remain available.
- For web search, use the browser as usual; the plugin no longer keeps a separate search entry.

## Other

- **Favorites on top** — star a note card; favorites are stored in document attributes and sync with the workspace.
- **Notebook filter** — exclude chosen notebooks (such as plugin-generated contact notes) from recent notes, favorites and the heatmap.
- **New note** — title plus notebook picker.
- **Theme aware** — built entirely on SiYuan theme variables.
- **Local only** — reads local kernel APIs, plugin storage and native databases; no network requests.
- **Fixed cells** — Custom mode uses a consistent row height and 1×1 / 1×2 / 2×1 / 2×2 sizes, so cards line up; recent notes and favorites are vertical, and content scrolls inside a card when needed.

## Usage

Install **Minimal Home** from **Settings → Marketplace**, then:

- Click the Minimal Home icon in the top bar, or run “Open Minimal Home” from the command palette.
- Minimal Home opens on startup by default; turn that off in the gear menu or “Minimal Home settings”.

## Settings

| Option | Description |
| --- | --- |
| Open Minimal Home on startup | Open the Minimal Home tab after launch; an existing tab is reused |
| Show Minimal Home in the top bar | When off, open Minimal Home from the command palette |
| Show lunar date | Display the Chinese lunar date next to the date |
| Exclude from recent modifications | Checked notebooks are hidden from recent notes, favorites and the heatmap |
| Custom mode modules | Choose modules; drag to reorder and set sizes on the page |

## Keyboard

| Key | Action |
| --- | --- |
| `⌘ P` / `Ctrl P` | Open SiYuan's native global search |

## Tasks / anniversaries data

- Tasks are read from `data/storage/petal/sy-task-manage/tasks.json` and `projects.json`; only `status = todo` items are shown. Checking a task writes back `status` / `completedAt` / `updatedAt` to `tasks.json`, and clicking opens the linked or project document. Empty if Task Manager is not installed.
- Document tasks read unfinished task list blocks (`type = i`, `subtype = t`) from `blocks`; the module is read-only and opens the document on click. Scope by notebook, and deduplicate against Task Manager by `blockId` when it is installed. Off by default and independent of Task Manager.
- Check-ins are read from `data/storage/petal/sy-task-manage/checkins.json`; today's progress for unarchived check-ins is shown. Checking in or undoing prefers Task Manager 0.3.22+'s `setCheckinChecked`, which also writes/removes the log block and refreshes its UI; older versions fall back to the in-memory store, and when it is not running to writing `checkins.json`.
- Anniversaries are read from `data/storage/petal/siyuan-mankeep/anniversaries.json`; birthdays are read from Mankeep's native attribute view (`avId` and birthday fields in `settings.json`); 30-day window, read-only. Empty if Mankeep is not installed.
- Clicking a blank calendar day creates a `YYYY-MM-DD` daily note using the most recent daily note's notebook and path pattern; an existing daily note is opened directly.

## Releasing

1. Push the source with GitHub Desktop.
2. Set `GITHUB_TOKEN` (repo scope) and run:

```bash
GITHUB_TOKEN=... npm run release
```

The script builds and packages, verifies remote `main`, creates the `vX.Y.Z` release and uploads `release/package.zip`.

## License

MIT, see [LICENSE](LICENSE).

## Credits

- Line icons adapted from [Feather Icons](https://feathericons.com) (MIT).
- Almanac and lunar birthdays use [lunar-javascript](https://github.com/6tail/lunar-javascript) (MIT).
