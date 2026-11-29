# Development

## Requirements

- Node.js 18+
- npm

## Commands

```bash
npm install
npm run build      # production build into dist/
npm run typecheck
npm run package    # build and create release/package.zip
npm run preview    # build + bundle the standalone preview harness
```

## Local development

1. Copy the contents of `dist/` into `{workspace}/data/plugins/sy-homepage/`.
2. Enable (or re-enable) the plugin in 设置 → 集市 → 已下载.

Reloading SiYuan's UI (设置 → 关于 → 重新加载界面, or `POST /api/ui/reloadUI`) also picks up the new build.

## Preview

`npm run preview` builds `dist/index.css` and bundles `preview/demo.ts` into `preview/demo.js`. Open `preview/index.html` in a browser to see the page with sample data. Add `?theme=dark` for the dark palette and `?search=窗` to open the search panel with a query.

## Releasing

1. Keep `plugin.json` `version` and the Git tag in sync.
2. Run `npm run package`.
3. Upload `release/package.zip` to the GitHub release as `package.zip`.
4. To list in the marketplace, add `ccztao/sy-homepage` to [siyuan-note/bazaar](https://github.com/siyuan-note/bazaar)'s `plugins.txt`.

The package root must contain `plugin.json`, `index.js`, `index.css`, `icon.png`, `preview.png`, `i18n/`, the README files and `LICENSE`.
