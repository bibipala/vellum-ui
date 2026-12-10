# vellum-ui

**English** | [简体中文](README.zh-CN.md)

A React component library with design tokens, runtime themes and consistent interaction patterns. Built on
[Ant Design](https://ant.design/) with an independent public API.

[Documentation](https://bibipala.github.io/vellum-ui/) · [Component reference](docs/en-US/README.md) ·
[Contributing](CONTRIBUTING.md) · [Changelog](CHANGELOG.md)

Versions are based on semantic versioning; breaking changes are listed in the [changelog](CHANGELOG.md), with upgrade steps in the [migration guide](MIGRATION.md).

## Features

- **Design tokens in three layers**: primitive → semantic → component. Every token is emitted as
  a CSS custom property with the `--vl-` prefix; components only reference semantic tokens.
- **Runtime theme engine**: light / dark / follow-the-system, accent color and "reduce motion",
  all switchable at runtime without a reload. State colors
  (hover, active, subtle backgrounds) are derived in OKLCH, and text contrast is checked against
  WCAG AA.
- **Components**: application layouts, forms, navigation, data tables, charts, AI conversations, streaming
  content and media viewers. See the [component reference](docs/en-US/README.md) for the complete catalog.
- **Interaction guidelines built in**: one state layer for hover and press, a consistent keyboard
  focus ring, delayed loading indicators that do not flash, and motion durations from tokens.
- **Languages**: English (default) and Simplified Chinese built in, or your own text table. The
  language of the wrapped Ant Design components follows along.
- **Bilingual documentation**: every component has a page with examples and props in English and
  Simplified Chinese, generated from the TSDoc; Storybook and the machine-readable
  `components.json` carry both languages.
- **No page-level resets by default**: the required stylesheet leaves `body`, headings and scrollbars alone;
  page-level styles are optional. Its Ant Design selectors also affect Ant Design controls used directly on the same page.
- **Independent public API**: vellum-ui declares its own props, values and callbacks without exposing Ant Design
  types. Semantic props (`size`, `tone`, `variant`) and themes control appearance; components do not accept
  `style` or `className`. Dates and times use ISO strings.

## Installation

Install from npm:

```sh
pnpm add vellum-ui react react-dom
pnpm add echarts # only for the charts (vellum-ui/charts)
pnpm add @ant-design/x-markdown # only for the AI components (vellum-ui/ai)
```

The package has four entry points; each component page shows which one to import from:

| Entry | Contents | Also install |
| --- | --- | --- |
| `vellum-ui` | All other components and hooks, ThemeProvider, the tokens and the theme functions | — |
| `vellum-ui/charts` | LineChart, AreaChart, BarChart, PieChart, DonutChart, ScatterChart, Heatmap, ChartContainer and their types | `echarts` |
| `vellum-ui/ai` | MessageList, Message, MessageActions, PromptInput, PromptSuggestions, Reasoning, ToolCalls, Sources, Citation, StreamingText, Markdown, useStream, readSSE, readTextStream and their types | `@ant-design/x-markdown` |
| `vellum-ui/skins` | Skins such as `liquidGlassSkin`, passed to ThemeProvider's `skin` (no extra stylesheet) | — |

An application that imports only from `vellum-ui` installs neither ECharts nor the Markdown parser. Statistic,
Sparkline and SegmentedBar draw without ECharts and are in `vellum-ui`. The entries share one copy of the
core (the theme, the texts and the components that charts and AI use), so charts and AI components follow the
`ThemeProvider` imported from `vellum-ui`.

To use a local build, create a tarball in a standalone checkout and install it in your application:

```sh
# In a standalone vellum-ui checkout (Node.js 24+, pnpm 12)
pnpm install --frozen-lockfile
pnpm pack --pack-destination release

# In your application; replace the path with the generated tarball
pnpm add /path/to/vellum-ui-<version>.tgz react react-dom
```

`pnpm pack` runs the build automatically.

- `react` and `react-dom` (19+) are peer dependencies. ECharts (`echarts`), the Markdown parser of Ant Design
  X (`@ant-design/x-markdown`), and the variable fonts (`@fontsource-variable/inter`,
  `@fontsource-variable/jetbrains-mono`) are optional peer dependencies: install `echarts` for
  `vellum-ui/charts`, `@ant-design/x-markdown` for `vellum-ui/ai`, and the font packages only if you import
  `vellum-ui/fonts.css`; your bundler resolves chart/AI peers for the whole entry, even if you do not render a
  chart or a Markdown. Ant Design, dayjs, the icon set (`lucide-react`) and `@tanstack/react-virtual` are regular
  dependencies. None of them is bundled into the package, so your application keeps a single copy of each. ECharts
  and the Markdown renderer are loaded with `import()` the first time a chart or a Markdown renders, so your
  bundler puts them in separate chunks.
- The package contains ES modules (one file per source module, so unused components are
  tree-shaken), TypeScript declarations and plain CSS files. Use a bundler that handles CSS imports
  (Vite, webpack, Rspack, Next.js, …).

## Usage

```tsx
import 'vellum-ui/styles.css' // required, once: the styles of the components
import 'vellum-ui/fonts.css' // optional: Inter and JetBrains Mono
import 'vellum-ui/global.css' // optional: page-level styles, see below
import { App, Button, Stack, ThemeProvider } from 'vellum-ui'
// import { LineChart } from 'vellum-ui/charts' // charts: also install echarts
// import { MessageList } from 'vellum-ui/ai' // AI components: also install @ant-design/x-markdown

export function Root() {
  return (
    <ThemeProvider defaultColorMode="system" locale="en-US">
      <App>
        <Stack>
          <Button variant="primary">Save</Button>
        </Stack>
      </App>
    </ThemeProvider>
  )
}
```

Wrap the application once in `ThemeProvider`, and in `App` if you use `useMessage` or
`useConfirmDanger`. `App` is the library's component; name the root component of your application
differently (`Root` above), or import it under another name (`import { App as VellumApp } from 'vellum-ui'`). `ThemeProvider` writes the compiled tokens to a `<style>` element and sets
`data-vl-theme`, `data-vl-mode` and `data-vl-reduced-motion` on the document
root.

### ThemeProvider props

| Prop | Description |
| --- | --- |
| `theme` | Theme definition, default `defaultTheme`. Build your own with `extendTheme`. |
| `colorMode` / `defaultColorMode` / `onColorModeChange` | `'light'`, `'dark'` or `'system'` (controlled or uncontrolled). |
| `locale` | `'en-US'` (default), `'zh-CN'`, or a custom text table (missing keys fall back to English). |
| `messages` | Override individual texts on top of `locale`. |
| `reducedMotion` | In-app "reduce motion" switch; the system setting always applies. |
| `defaultViewerStage` | Default background of images in `FilePreview` and `Lightbox`: `'mid'`, `'dark'` or `'black'`. |

`useTheme()` reads and changes the current mode and viewer background at runtime.

### Languages

```tsx
<ThemeProvider locale="zh-CN">…</ThemeProvider>

// A language that is not built in: provide the texts you have, the rest stays English.
<ThemeProvider locale={{ 'spin.loading': 'Chargement', 'error.retry': 'Réessayer' }}>…</ThemeProvider>
```

The built-in tables are exported as `enUS` and `zhCN`; the keys are listed by the `MessageKey`
type. Switching `locale` also switches the locale of the wrapped Ant Design components.

To show part of a page in another language (for example a documentation preview), wrap it in
`LocaleProvider`. It switches the built-in texts and the locale of the wrapped Ant Design components
inside it, and keeps the theme and mode of the surrounding `ThemeProvider`:

```tsx
<LocaleProvider locale="en-US">{preview}</LocaleProvider>
```

### Styles

| Stylesheet | Import | Contents |
| --- | --- | --- |
| `vellum-ui/styles.css` | required, once (or the three below) | The styles of all components (compiled CSS Modules) and the base styles: state layer (`[data-vl-state]`), focus rings of the components, Ant Design appearance rules, tabular numbers, "reduce motion" variables. The `.ant-*` selectors can also affect Ant Design controls used directly on the same page. |
| `vellum-ui/core.css` | instead of `styles.css`, once | The styles of the components of `vellum-ui` and the base styles. |
| `vellum-ui/charts.css` | after `core.css`, with `vellum-ui/charts` | The styles of the charts only. |
| `vellum-ui/ai.css` | after `core.css`, with `vellum-ui/ai` | The styles of the AI components only. |
| `vellum-ui/global.css` | optional | `:root` color scheme and font rendering, `body`, `h1`–`h4`, `::selection`, thin scrollbars, a focus ring for every focusable element on the page, and a page transition for the element with `view-transition-name: vl-main`. |
| `vellum-ui/fonts.css` | optional | Inter and JetBrains Mono (see [Fonts](#fonts)). |

- The JavaScript modules do not import CSS. Import `styles.css` yourself, before your own styles,
  so that your rules win on equal specificity. `styles.css` is `core.css`, `charts.css` and `ai.css` in this
  order: import either `styles.css` or `core.css` followed by the stylesheets of the entries you use, not both
  (see [The library's stylesheets](docs/en-US/guides/custom-styles.md#the-librarys-stylesheets)). Server rendering
  and unit tests therefore need no CSS handling, but they do need a bundler or a test runner that resolves modules
  like a bundler (Vite, Vitest, webpack, Next.js): some dependencies (`@ant-design/x-markdown`, used by
  `vellum-ui/ai`) import files without extensions, which plain Node ESM does not resolve.
- The CSS files are listed in `sideEffects` of `package.json`, so bundlers keep these side-effect
  imports; the JavaScript is free of side effects.
- Import `global.css` when the whole page is built with vellum-ui; leave it out when the
  components live inside an existing page whose styles you want to keep.
- To let your own elements rise in like Page, use a transition with a starting point in `@starting-style`
  (see [Entrance motion](docs/en-US/guides/custom-styles.md#entrance-motion)); 2.0 removed the `vl-rise`
  keyframes.

## Theming

A theme provides two sets of semantic colors (light and dark) and the non-color scale. Start
from the built-in theme and override what you need:

```ts
import { defaultTheme, extendTheme, oklch } from 'vellum-ui'

export const brandTheme = extendTheme(defaultTheme, {
  id: 'brand',
  nameKey: 'theme.brand', // looked up in the text table
  // both modes
  colors: { accent: oklch(0.55, 0.17, 150), accentFill: oklch(0.55, 0.17, 150) },
  // dark mode only
  dark: { accent: oklch(0.7, 0.15, 150) },
  // compiled tokens, without the --vl- prefix
  tokens: { 'radius-lg': '10px' },
})
```

- Colors are defined in OKLCH; hover, active, disabled and subtle variants are derived
  automatically for both modes.
- `tokens` overrides compiled tokens directly. Component tokens (control heights, page widths and
  other shared component sizes) are not affected by overrides.
- **Viewer background** (`viewer-*` tokens): `FilePreview`, `Lightbox` and the caption overlay of `ImageGrid`
  use a neutral, chroma-free background by default, independent of the accent color and of
  light / dark mode, because a tinted background changes how colors in images are perceived.
  The defaults are exported as `viewerStageTokens`; a theme may override them through `tokens`
  (an application can decide to forbid that in its own wrapper).
- `compileTheme`, `resolveTheme`, `toCssText` and `cssVar` are available for tooling and tests.
  ThemeProvider configures the Ant Design components inside it from the same theme; the Ant Design theme config
  is not part of the public API.

## Components

See the [component overview](docs/en-US/README.md) ([简体中文](docs/zh-CN/README.md)). The documentation is in
English and in Simplified Chinese, and it ships with the package (`node_modules/vellum-ui/docs/`), so it always
matches the installed version:

- **Guides** (`docs/en-US/guides/`): how to build pages, the API conventions (with the Ant Design habits that do not
  apply here), and when and how to write CSS of your own.
- **Component pages**: the import, complete examples that can be copied as they are, the props (grouped by mode
  where they differ, such as single and multiple selection), static members such as `Form.Item`, and the types the
  props use.
- **Page recipes** (`docs/en-US/recipes/`): complete pages to copy and adapt, in three levels. Basic ones show one
  page and one way of building it (sign-in, getting started, notifications, list, detail, master-detail, settings,
  form dialog, dashboard); advanced ones combine several (an application frame with navigation and a command
  palette, a media library with overlays, a list with bulk actions, a chat); scenarios are whole products from
  different fields with a look of their own, built with a CSS Module on the design tokens (a workspace home, a
  kanban board, a storefront product page, an operations console, a week calendar, a documentation article and a
  mobile wallet).
- **API reference** (`docs/en-US/api/`): ThemeProvider, the theme and color functions, localization, shortcuts,
  streaming and utilities; and the **design tokens** (`docs/en-US/tokens.md`).

Pages, data and Storybook stories are generated from the TSDoc and the examples; how to write them is described in
[CONTRIBUTING.md](CONTRIBUTING.md).

### For AI coding agents

[`llms.txt`](llms.txt) is the entry point for coding agents: the rules for code that uses the library, and an index
of every guide, recipe, component page and API page, with paths relative to the package. In a project that uses
vellum-ui, add a line like this to the instructions of your agent (`AGENTS.md`, `CLAUDE.md`, …):

```md
The UI is built with vellum-ui. Before writing UI code, read `node_modules/vellum-ui/llms.txt` and follow its rules;
look up each component in the pages it links to.
```

Examples live in `vellum-ui/examples/*.examples.tsx`; they are TypeScript sources that import from
`vellum-ui`, so rendering them needs a bundler that compiles `.tsx` (for example Vite). The data in
the examples is English; texts that come from the library itself follow `locale`.

### Documentation data

The same documentation is available in machine-readable form as `vellum-ui/docs/components.json`,
for rendering it inside your own application. Its type is exported as `ComponentDocsJson`:

```ts
import json from 'vellum-ui/docs/components.json' with { type: 'json' }
import type { ComponentDocsJson, DocLanguage } from 'vellum-ui'

const docs: ComponentDocsJson = json
const lang: DocLanguage = 'en' // or 'zh'
for (const c of docs) console.log(c.name, c.category[lang], c.summary[lang])
```

- The file is an array of `ComponentDoc`, ordered by category and then by name.
- Every text field is a `DocText`, `{ "en": "…", "zh": "…" }`: `category`, `summary`, `usage`, the
  `description` of each prop, and the `title`, `description` and `section` of each example. The `en`
  values of `category` (`Primitives`, `Basic`, `Data`, `Charts`, `AI`, `Feedback`, `Patterns`, `Media`) and `section`
  (`Basic usage`, `Variants`, `States`, `Advanced`) also serve as identifiers.
- The other fields are not translated: `name` and `entry` (`'vellum-ui'`, `'vellum-ui/charts'` or
  `'vellum-ui/ai'`); for props `name`, `type`, `default` (source code or `null`) and `required`;
  for examples `name` (the exported function) and `code`; and `base` and `native`, which say which
  props the component accepts besides its own (the props shared by all primitives, the attributes of
  a native element). Every own prop of a component is listed in `props`.
- When the props of a component are a union, `props` has the props shared by all modes and `modes` lists the
  others per mode (`title`, `description`, `props`). `members` has the static members (`Form.Item` with its props,
  `Form.useForm` with its `signature`), `types` the types of the library the props refer to (with `entry`, `fields`,
  the `definition` of a type alias, and `values` when a type alias resolves to a union of literals such as
  `IconName`), and `signature` is the signature of a hook (`null` for components). The types are
  exported: `ComponentModeDoc`, `ComponentMemberDoc`, `ComponentTypeDoc`.

```jsonc
{
  "name": "Button",
  "entry": "vellum-ui",
  "category": { "en": "Basic", "zh": "基础" },
  "summary": { "en": "Buttons trigger an action. …", "zh": "按钮。…" },
  "usage": { "en": "Primary action of a page header, …", "zh": "页面头的主操作、…" },
  "signature": null,
  "props": [{ "name": "variant", "type": "…", "description": { "en": "…", "zh": "…" }, "default": "'default'", "required": false }],
  "modes": [],
  "base": false,
  "native": "ButtonHTMLAttributes",
  "members": [],
  "types": [],
  "examples": [{ "name": "Basic", "title": { "en": "Basic usage", "zh": "基本用法" }, "description": { "en": "…", "zh": "…" }, "section": { "en": "Basic usage", "zh": "基本用法" }, "code": "export function Basic() { … }" }]
}
```

## Development

Use Node.js 24 or later and the pnpm version specified by `packageManager`. In a standalone checkout, run
`pnpm install --frozen-lockfile` before the commands below.

```sh
pnpm storybook        # component playground on http://127.0.0.1:3620 (toolbar: mode, language)
pnpm docs:gen         # regenerate docs/ (en-US, zh-CN, components.json), stories/generated/ and site/generated/
pnpm docs:check       # check that the documentation is complete and up to date (also part of pnpm test)
pnpm test             # all tests: the node, docs and browser projects (see below)
pnpm typecheck
pnpm build            # build the package into dist/
pnpm pack             # build a tarball with the published file layout
pnpm api:update       # regenerate the API reports (etc/vellum-ui*.api.md) after an intended API change
pnpm check            # lint, typecheck, test (including the docs project) and api:check
```

**API reports:** `etc/vellum-ui.api.md`, `etc/vellum-ui-charts.api.md`, `etc/vellum-ui-ai.api.md` and
`etc/vellum-ui-skins.api.md` (API Extractor) record the public API of each entry, so that changes show up in reviews
and are listed in the changelog. `pnpm api:check` fails when any report is out of date, or when it imports
a type from antd, `@ant-design/*`, `rc-*`, `@rc-component/*` or dayjs: the public API is declared by the library
itself.

### Documentation site

The documentation is also a website, built with vellum-ui itself (`site/`): every component page with live examples,
the guides, recipes, API reference and tokens, in English and Simplified Chinese, with search (`Mod+K`) and light / dark
mode.

```sh
pnpm site:dev         # http://127.0.0.1:3621
pnpm site:build       # into site/dist/ (static files; links use the hash, such as #/en/components/Select)
pnpm site:preview     # serves site/dist/ on http://127.0.0.1:3622
pnpm visual:shoot <dir>        # screenshots of site/dist/ for visual changes (CONTRIBUTING.md)
pnpm visual:diff <dir> <dir>   # compares two sets of screenshots pixel by pixel
```

`site:build` also copies `llms.txt`, `README.md`, `MIGRATION.md` and `docs/` into `site/dist/` at the same paths as in
the package, so the links of `llms.txt` work on the site. The workflow `.github/workflows/pages.yml` builds the site
and publishes it to GitHub Pages on every push to `main` (Pages source: "GitHub Actions"). It only runs while the
repository is public. The published site is available at <https://bibipala.github.io/vellum-ui/>.

### Tests

`vitest.config.ts` defines three [projects](https://vitest.dev/guide/projects), and `pnpm test` runs
all of them:

| Project | Files | Runs in |
| --- | --- | --- |
| `node` | `test/**/*.test.ts(x)` | Node: tokens, guards, generator fixtures and package checks, server-rendered markup, state machines |
| `docs` | `test/docs.test.ts` | Node: generates the documentation once and checks that it is complete in both languages, that every example compiles when copied, that links and anchors resolve, and that the generated files are up to date |
| `browser` | `test/browser/**/*.browser.test.tsx` | Headless Chromium through Playwright: keyboard, focus, hover, overlays, motion and timing |

```sh
pnpm test:node                 # the node and docs projects, in one run
pnpm test:browser              # only the browser tests
pnpm docs:check                # only the docs project
CHROMIUM_PATH=/path/to/chrome pnpm test:browser
pnpm test:perf                 # performance budgets (see below), not part of pnpm test
```

- **Performance budgets:** the tests in `test/browser/perf/` measure wall-clock time (long tasks,
  frame intervals), for example no task longer than 50 ms while about 10 KB of Markdown streams
  in. Wall-clock time is only reliable when no other tests compete for the CPU, so
  `vitest.perf.config.ts` runs them on their own, one file at a time (`pnpm test:perf`). Run them
  after changing performance-sensitive code such as streaming rendering or the message list.

- **Browser:** set `CHROMIUM_PATH` to a Chromium-based browser. Linux defaults to `/usr/bin/chromium`; Windows
  and macOS require an explicit path, such as `C:\Program Files\Google\Chrome\Application\chrome.exe` or
  `/Applications/Google Chrome.app/Contents/MacOS/Google Chrome`. CI installs Playwright Chromium and sets this
  path automatically.
- Components render inside `ThemeProvider` and `App` with the library's styles loaded
  (`test/browser/render.tsx`), so state layers, focus rings and transitions are the real ones.
  `global.css` is not loaded: components must not depend on it.
- Timing (tooltip delay, message durations, delayed loading indicators) uses fake timers for
  `setTimeout` and `Date` only; animations and `requestAnimationFrame` stay real. While a
  `userEvent` command runs, Vitest advances fake timers by its real duration, so timing assertions
  measure from a point taken before or after the interaction (`clock()` in `render.tsx`), and
  "appears immediately" is checked right after `settle()` rather than with `expect.poll` (which
  advances fake timers on every retry).
- New or changed interactive behavior needs a browser test: keyboard, focus, hover, overlays
  opening and closing, motion.

Each component has examples in `examples/<Component>.examples.tsx`; documentation and Storybook
stories are generated from the examples and the TSDoc of the component and its props, in English and
Chinese (see [CONTRIBUTING.md](CONTRIBUTING.md)). The generator only writes inside this package.

**Storybook:** the language in the toolbar (English by default) switches the texts of the components
and the title and description shown above each example. Story names in the sidebar are the English
titles.

**Sources during development, build output when published.** In a workspace the package is used
from source: `exports` in `package.json` points to `src/`, and tools that consume it (type checker,
test runner, Storybook, the application's bundler) need no build step. There, each component and
`ThemeProvider` import their own CSS, so `vellum-ui/styles.css` and the stylesheets per entry resolve to an
empty placeholder.
`pnpm pack` and `pnpm publish` replace `exports`, `main` and `types` with the values in
`publishConfig`, which point to `dist/`:

| Path | Contents |
| --- | --- |
| `dist/index.js`, `dist/charts.js`, `dist/ai.js`, `dist/skins.js`, `dist/**/*.js` | ES modules, one per source module (Vite library mode, one build with the four entries, which share the modules); dependencies and peer dependencies stay external |
| `dist/index.d.ts`, `dist/charts.d.ts`, `dist/ai.d.ts`, `dist/skins.d.ts`, `dist/**/*.d.ts` | Type declarations (`tsc`) |
| `dist/styles.css`, `dist/core.css`, `dist/charts.css`, `dist/ai.css` | Compiled CSS Modules and base styles: all of them, and per entry |
| `dist/global.css`, `dist/fonts.css` | The optional stylesheets, copied as they are |

The published files are `dist/`, `docs/` (all documentation in both languages), `examples/`, `llms.txt`,
`README.md`, `README.zh-CN.md`, `CONTRIBUTING.md`, `MIGRATION.md`, `LICENSE` and `CHANGELOG.md` (the `files`
field). When you add an entry point, add it to both `exports` and
`publishConfig.exports`; `test/package.test.ts` checks that they match. A JavaScript entry also goes into `ENTRIES`
of `scripts/build.ts` and `scripts/docs/model.ts`, `API_ENTRIES` of `scripts/api-report.ts` (one API report per entry) and
`PACKED_ENTRIES` of `scripts/release.ts`.

## Fonts

`vellum-ui/fonts.css` loads [Inter](https://rsms.me/inter/) and
[JetBrains Mono](https://www.jetbrains.com/lp/mono/) from the `@fontsource-variable/*`
dependencies through `@import`; your bundler copies the font files into your build, so they work
offline. Both fonts are licensed under the SIL Open Font License 1.1 (see the `LICENSE` file in
each `@fontsource-variable/*` package). CJK text uses the
system fonts of each platform.

## License

[MIT](LICENSE)

