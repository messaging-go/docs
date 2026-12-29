# messaging-go docs

Documentation for the [messaging-go](https://github.com/messaging-go) ecosystem, built with [Docusaurus](https://docusaurus.io/).

## Local development

You need Node.js 20 or newer.

```bash
npm ci
npm start
```

This serves every language on one port, so the language menu works while you edit. To start faster with a single language, name it. The other languages in the menu are then not available:

```bash
npm start -- --locale ne
```

To check the production build:

```bash
npm run build
npm run serve
```

The build fails on broken links, so run it before you open a pull request.

## Deployment

Every push to `main` builds the site and deploys it to <https://messaging-go.github.io/docs/>. You can also run the `deploy-docs` workflow by hand from the Actions tab. See `.github/workflows/deploy-docs.yaml`.

## Adding a page

Create a Markdown file in `docs/` and choose its place in the sidebar with `sidebar_position`:

```md
---
sidebar_position: 3
---

# Page title
```

Categories are folders. Their order is the `position` in `_category_.json`. Decimals such as `2.5` work in both places, so you can insert something without renumbering the rest.

Give headings an explicit ID, such as `## Usage {#usage}`. Links to a heading then work in every language.

## Translations

| What | Where |
| --- | --- |
| Pages | `i18n/<locale>/docusaurus-plugin-content-docs/current/` |
| Category names | `i18n/<locale>/docusaurus-plugin-content-docs/current.json` |
| Navbar and footer | `i18n/<locale>/docusaurus-theme-classic/` |
| Home page and buttons | `i18n/<locale>/code.json` |

To translate a page, copy it from `docs/` to the same path under `current/` and translate the text. Leave code and heading IDs as they are. A page without a translation is shown in English.

Don't set `sidebar_position` in a translated page. The order always comes from the English page.

After you add a category or change text in a component or in the config, add the new strings to the translation files:

```bash
npm run write-translations -- --locale zh-Hans
npm run write-translations -- --locale ne
```

To add a language, add it to `i18n` in `docusaurus.config.js`, run the command above for it, and translate the files.
