# vellum-ui

[English](README.md) | **简体中文**

提供设计令牌、运行时主题与一致交互模式的 React 组件库，基于 [Ant Design](https://ant.design/) 构建，采用独立的公共 API。

[文档站](https://bibipala.github.io/vellum-ui/) · [组件参考](docs/zh-CN/README.md) ·
[贡献指南](CONTRIBUTING.md#简体中文) · [变更记录](CHANGELOG.md)

版本号以语义化版本为基础；破坏性改动列在[更新日志](CHANGELOG.md)中，升级步骤见[迁移指南](MIGRATION.md#升级到-30)。

## 特性

- **三层设计令牌**：原始 → 语义 → 组件。每个令牌都输出为 `--vl-` 前缀的 CSS 变量；组件只引用语义令牌。
- **运行时主题引擎**：浅色 / 深色 / 跟随系统、强调色、「减少动态效果」，都可以在运行时切换，无需
  刷新。状态色（悬停、按下、浅底）在 OKLCH 色彩空间派生，并按 WCAG AA 校验文字对比度。
- **组件**：应用布局、表单、导航、数据表格、图表、AI 对话、流式内容与媒体查看器。完整清单见[组件参考](docs/zh-CN/README.md)。
- **内置交互规范**：悬停与按下使用统一的状态层，键盘焦点环一致，加载指示延迟出现、不闪，动效时长来自令牌。
- **语言**：内置英文（默认）与简体中文，也可以传入自己的文本表。封装的 Ant Design 组件的语言随之切换。
- **双语文档**：每个组件都有英文与简体中文的文档页（示例与属性表），从 TSDoc 生成；Storybook 与机器可读的
  `components.json` 同时包含两种语言。
- **默认不重置页面样式**：必需的样式不改写 `body`、标题与滚动条；页面级样式可选。其中的 Ant Design 选择器也会影响同页直接使用的 Ant Design 控件。
- **独立的公共 API**：vellum-ui 自行声明属性、值与回调，不暴露 Ant Design 类型。通过语义属性（`size`、`tone`、
  `variant`）与主题控制外观，组件不接收 `style` 或 `className`；日期与时间使用 ISO 字符串。

## 安装

从 npm 安装：

```sh
pnpm add vellum-ui react react-dom
pnpm add echarts # 只在使用图表（vellum-ui/charts）时
pnpm add @ant-design/x-markdown # 只在使用 AI 组件（vellum-ui/ai）时
```

包有四个入口；每个组件页写明从哪个入口导入：

| 入口 | 内容 | 另需安装 |
| --- | --- | --- |
| `vellum-ui` | 其余全部组件与 hook、ThemeProvider、令牌与主题函数 | — |
| `vellum-ui/charts` | LineChart、AreaChart、BarChart、PieChart、DonutChart、ScatterChart、Heatmap、ChartContainer 及其类型 | `echarts` |
| `vellum-ui/ai` | MessageList、Message、MessageActions、PromptInput、PromptSuggestions、Reasoning、ToolCalls、Sources、Citation、StreamingText、Markdown、useStream、readSSE、readTextStream 及其类型 | `@ant-design/x-markdown` |
| `vellum-ui/skins` | 皮肤，如 `liquidGlassSkin`，传给 ThemeProvider 的 `skin`（没有另外的样式表） | — |

只从 `vellum-ui` 导入的应用既不安装 ECharts，也不安装 Markdown 解析器。Statistic、Sparkline 与 SegmentedBar 不用
ECharts 绘制，在 `vellum-ui` 中。各入口共用一份核心（主题、文本，以及图表与 AI 用到的组件），所以图表与 AI 组件
跟随从 `vellum-ui` 导入的 `ThemeProvider`。

使用本地构建时，在独立检出中生成 tarball，再安装到应用：

```sh
# 在 vellum-ui 独立检出中（Node.js 24+、pnpm 12）
pnpm install --frozen-lockfile
pnpm pack --pack-destination release

# 在应用中，将路径替换为生成的 tarball
pnpm add /path/to/vellum-ui-<version>.tgz react react-dom
```

`pnpm pack` 会自动构建。

- `react` 与 `react-dom`（19+）是 peer 依赖。ECharts（`echarts`）、Ant Design X 的 Markdown 解析器
  （`@ant-design/x-markdown`）以及两套可变字体（`@fontsource-variable/inter`、`@fontsource-variable/jetbrains-mono`）
  是可选的 peer 依赖：使用 `vellum-ui/charts` 时安装 `echarts`，使用 `vellum-ui/ai` 时安装 `@ant-design/x-markdown`，
  导入 `vellum-ui/fonts.css` 时再安装字体包；即使没有渲染图表或 Markdown，打包器也会为整个入口解析它们。Ant Design、
  dayjs、图标库（`lucide-react`）与 `@tanstack/react-virtual` 是普通依赖。它们都不会打进包内，你的应用中每个依赖只有
  一份。ECharts 与 Markdown 渲染器在第一次渲染图表或 Markdown 时才用 `import()` 加载，你的打包器会把它们放进单独的分块。
- 包内是 ES 模块（每个源码模块一个文件，没有用到的组件可以被 tree-shaking 去掉）、TypeScript 声明和普通 CSS 文件。
  请使用能处理 CSS 导入的打包器（Vite、webpack、Rspack、Next.js 等）。

## 使用

```tsx
import 'vellum-ui/styles.css' // 必需，导入一次：组件的样式
import 'vellum-ui/fonts.css' // 可选：Inter 与 JetBrains Mono
import 'vellum-ui/global.css' // 可选：页面级样式，见下文
import { App, Button, Stack, ThemeProvider } from 'vellum-ui'
// import { LineChart } from 'vellum-ui/charts' // 图表：另需安装 echarts
// import { MessageList } from 'vellum-ui/ai' // AI 组件：另需安装 @ant-design/x-markdown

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

在应用最外层包一次 `ThemeProvider`；用到 `useMessage` 或 `useConfirmDanger` 时再包一层 `App`。`App` 是组件库的组件，
应用自己的根组件请换个名字（如上例的 `Root`），或者换个名字引入（`import { App as VellumApp } from 'vellum-ui'`）。
`ThemeProvider` 将编译后的令牌写入 `<style>` 元素，并在文档根元素上设置 `data-vl-theme`、`data-vl-mode` 与
`data-vl-reduced-motion`。

### ThemeProvider 属性

| 属性 | 说明 |
| --- | --- |
| `theme` | 主题定义，默认 `defaultTheme`。用 `extendTheme` 定制自己的主题。 |
| `colorMode` / `defaultColorMode` / `onColorModeChange` | `'light'`、`'dark'` 或 `'system'`（受控或非受控）。 |
| `locale` | `'en-US'`（默认）、`'zh-CN'`，或自定义的文本表（缺少的键用英文补齐）。 |
| `messages` | 在 `locale` 的基础上覆盖个别文本。 |
| `reducedMotion` | 应用内的「减少动态效果」开关；系统设置始终生效。 |
| `defaultViewerStage` | `FilePreview` 与 `Lightbox` 中图片的默认背景：`'mid'`、`'dark'` 或 `'black'`。 |

`useTheme()` 在运行时读取并切换当前的明暗模式与看图背景。

### 语言

```tsx
<ThemeProvider locale="zh-CN">…</ThemeProvider>

// 没有内置的语言：提供已有的文本，其余保持英文。
<ThemeProvider locale={{ 'spin.loading': 'Chargement', 'error.retry': 'Réessayer' }}>…</ThemeProvider>
```

内置的文本表导出为 `enUS` 与 `zhCN`；全部键见 `MessageKey` 类型。切换 `locale` 时，封装的 Ant Design 组件的语言包一起切换。

要让页面中的一部分以另一种语言显示（例如文档中的预览），用 `LocaleProvider` 包住它。它切换其中的内置文本与封装的
Ant Design 组件的语言包，主题与明暗沿用外层的 `ThemeProvider`：

```tsx
<LocaleProvider locale="en-US">{preview}</LocaleProvider>
```

### 样式

| 样式表 | 导入 | 内容 |
| --- | --- | --- |
| `vellum-ui/styles.css` | 必需，导入一次（或改用下面三个） | 全部组件的样式（编译后的 CSS Modules）与基础样式：状态层（`[data-vl-state]`）、组件的焦点环、Ant Design 外观规则、等宽数字、「减少动态效果」变量。其中的 `.ant-*` 选择器也会影响同页直接使用的 Ant Design 控件。 |
| `vellum-ui/core.css` | 代替 `styles.css`，导入一次 | `vellum-ui` 中组件的样式与基础样式。 |
| `vellum-ui/charts.css` | 使用 `vellum-ui/charts` 时，放在 `core.css` 之后 | 只有图表的样式。 |
| `vellum-ui/ai.css` | 使用 `vellum-ui/ai` 时，放在 `core.css` 之后 | 只有 AI 组件的样式。 |
| `vellum-ui/global.css` | 可选 | `:root` 的配色方案与字体渲染、`body`、`h1`–`h4`、`::selection`、细滚动条、页面上所有可聚焦元素的焦点环，以及 `view-transition-name: vl-main` 元素的页面切换动效。 |
| `vellum-ui/fonts.css` | 可选 | Inter 与 JetBrains Mono（见[字体](#字体)）。 |

- JavaScript 模块不导入 CSS。请自己导入 `styles.css`，并放在你自己的样式之前，同等优先级时你的规则生效。`styles.css`
  就是 `core.css`、`charts.css`、`ai.css` 依次合并的结果：导入 `styles.css`，或导入 `core.css` 再加上用到的入口的样式表，
  不要两者都导入（见[组件库的样式表](docs/zh-CN/guides/custom-styles.md#组件库的样式表)）。因此服务端渲染与单元测试不需要
  处理 CSS，但需要打包器或按打包器方式解析模块的测试工具（Vite、Vitest、webpack、Next.js）：有的依赖（`vellum-ui/ai`
  用到的 `@ant-design/x-markdown`）导入文件时不写扩展名，Node 原生的 ESM 无法解析。
- `package.json` 的 `sideEffects` 列出了这些 CSS 文件，打包器会保留这些只为副作用的导入；JavaScript 没有副作用。
- 整个页面都用 vellum-ui 搭建时导入 `global.css`；组件放在一个已有页面中、需要保留原有样式时不要导入。
- 要让自己的元素像 Page 一样浮起进场，用过渡并在 `@starting-style` 中给出起点（见[进场动画](docs/zh-CN/guides/custom-styles.md#进场动画)）；
  2.0 删除了关键帧 `vl-rise`。

## 主题定制

主题提供两套语义颜色（浅色与深色）以及颜色以外的尺度。从内置主题出发，覆盖需要的部分：

```ts
import { defaultTheme, extendTheme, oklch } from 'vellum-ui'

export const brandTheme = extendTheme(defaultTheme, {
  id: 'brand',
  nameKey: 'theme.brand', // 在文本表中查找
  // 两种模式
  colors: { accent: oklch(0.55, 0.17, 150), accentFill: oklch(0.55, 0.17, 150) },
  // 只用于深色模式
  dark: { accent: oklch(0.7, 0.15, 150) },
  // 编译后的令牌，不带 --vl- 前缀
  tokens: { 'radius-lg': '10px' },
})
```

- 颜色用 OKLCH 定义；悬停、按下、禁用与浅底等变体在两种模式下自动派生。
- `tokens` 直接覆盖编译后的令牌。组件令牌（控件高度、页面宽度等组件共用的尺寸）不受覆盖影响。
- **看图背景**（`viewer-*` 令牌，即看图舞台）：`FilePreview`、`Lightbox` 与 `ImageGrid` 的说明浮层默认使用中性、无彩度的背景，不随
  强调色和明暗模式变化，因为带色调的背景会改变人对图片颜色的感知。默认值导出为 `viewerStageTokens`；主题可以通过
  `tokens` 覆盖它们（应用可以在自己的封装中禁止这样做）。
- `compileTheme`、`resolveTheme`、`toCssText` 与 `cssVar` 供工具与测试使用。ThemeProvider 按同一个主题配置其中的
  Ant Design 组件；Ant Design 的主题配置不属于公共接口。

## 组件

见[组件总览](docs/zh-CN/README.md)（[English](docs/en-US/README.md)）。文档有英文与简体中文两种，随包发布
（`node_modules/vellum-ui/docs/`），因此总是与安装的版本一致：

- **指南**（`docs/zh-CN/guides/`）：怎样搭页面、接口约定（包括这里不适用的 Ant Design 习惯），以及什么时候、怎样
  自己写 CSS。
- **组件页**：引入方式、可以原样复制的完整示例、属性（因用法而异的属性按用法分组，如单选与多选）、`Form.Item`
  等静态成员，以及属性用到的类型。
- **页面配方**（`docs/zh-CN/recipes/`）：可复制后按需调整的完整页面，分三级。入门配方每个只讲一种页面、一种做法（登录、
  快速上手、通知、列表、详情、主从、设置、表单弹窗、仪表盘）；进阶配方把多种做法组合在一起（带导航与命令面板的应用框架、
  带浮层的媒体库、带批量操作的列表、聊天）；场景配方是不同领域的完整产品界面，用基于设计令牌的 CSS Module 做出各自的外观
  （工作台首页、看板、商品详情页、运维监控台、周日历、文档文章页、移动钱包）。
- **API 参考**（`docs/zh-CN/api/`）：ThemeProvider、主题与颜色函数、本地化、快捷键、流式与工具；以及**设计令牌**
  （`docs/zh-CN/tokens.md`）。

页面、数据与 Storybook 故事由 TSDoc 与示例生成，写法见 [CONTRIBUTING.md](CONTRIBUTING.md#简体中文)。

### 给 AI 编程智能体

[`llms.txt`](llms.txt) 是给编程智能体的入口：使用本库时的代码规则，以及全部指南、页面配方、组件页与 API 页的索引，
路径相对于包的根目录（英文）。在使用 vellum-ui 的项目中，把类似下面的一句加进智能体的说明（`AGENTS.md`、
`CLAUDE.md` 等）：

```md
The UI is built with vellum-ui. Before writing UI code, read `node_modules/vellum-ui/llms.txt` and follow its rules;
look up each component in the pages it links to.
```

示例在 `vellum-ui/examples/*.examples.tsx` 中；它们是从 `vellum-ui` 导入组件的 TypeScript 源码，渲染时需要能编译
`.tsx` 的打包器（如 Vite）。示例中的数据是英文；来自组件库自身的文字随 `locale` 切换。

### 文档数据

同一份文档也以机器可读的形式提供：`vellum-ui/docs/components.json`，用于在你自己的应用中展示文档。它的类型导出为
`ComponentDocsJson`：

```ts
import json from 'vellum-ui/docs/components.json' with { type: 'json' }
import type { ComponentDocsJson, DocLanguage } from 'vellum-ui'

const docs: ComponentDocsJson = json
const lang: DocLanguage = 'zh' // 或 'en'
for (const c of docs) console.log(c.name, c.category[lang], c.summary[lang])
```

- 文件是 `ComponentDoc` 数组，先按分类、再按名称排序。
- 每个文字字段都是 `DocText`，即 `{ "en": "…", "zh": "…" }`：`category`、`summary`、`usage`、每个属性的
  `description`，以及每个示例的 `title`、`description`、`section`。`category`（`Primitives`、`Basic`、`Data`、
  `Charts`、`AI`、`Feedback`、`Patterns`、`Media`）与 `section`（`Basic usage`、`Variants`、`States`、`Advanced`）的 `en` 同时作为
  标识。
- 其他字段不翻译：`name` 与 `entry`（`'vellum-ui'`、`'vellum-ui/charts'` 或 `'vellum-ui/ai'`）；属性的 `name`、`type`、`default`（源代码或 `null`）与 `required`；示例的 `name`（导出的
  函数名）与 `code`；以及 `base` 与 `native`，说明组件在自有属性之外还接受哪些属性（所有原语共有的属性、原生元素的
  属性）。组件的每个自有属性都列在 `props` 中。
- 组件的属性是联合类型时，`props` 是各用法共有的属性，其余的按用法列在 `modes` 中（`title`、`description`、
  `props`）。`members` 是静态成员（`Form.Item` 带属性，`Form.useForm` 带 `signature`），`types` 是属性引用的本库类型
  （带 `entry`、`fields`，类型别名带 `definition`，解析为字面量联合的类型别名如 `IconName` 带 `values`），`signature` 是 hook 的签名（组件为 `null`）。这些类型都已导出：
  `ComponentModeDoc`、`ComponentMemberDoc`、`ComponentTypeDoc`。

结构示例见[英文版 README](README.md#documentation-data)。

## 开发

使用 Node.js 24 或更新版本，以及 `packageManager` 指定的 pnpm 版本。在独立检出中先执行
`pnpm install --frozen-lockfile`，再运行以下命令。

```sh
pnpm storybook        # 组件演示，http://127.0.0.1:3620（工具栏：明暗、语言）
pnpm docs:gen         # 重新生成 docs/（en-US、zh-CN、components.json）、stories/generated/ 与 site/generated/
pnpm docs:check       # 检查文档完整、最新（也包含在 pnpm test 中）
pnpm test             # 全部测试：node、docs 与 browser 三组（见下文）
pnpm typecheck
pnpm build            # 构建到 dist/
pnpm pack             # 按发布时的文件结构生成安装包
pnpm api:update       # 有意修改公共接口后，重新生成接口报告（etc/vellum-ui*.api.md）
pnpm check            # lint、typecheck、test（含 docs 项目）与 api:check
```

**接口报告**：`etc/vellum-ui.api.md`、`etc/vellum-ui-charts.api.md`、`etc/vellum-ui-ai.api.md` 与 `etc/vellum-ui-skins.api.md`（API Extractor）分别记录四个入口的公共接口，使接口的变化在审查中可见，并列入更新日志。
任一报告过期，或者其中导入了 antd、`@ant-design/*`、`rc-*`、`@rc-component/*`、dayjs 的类型时，`pnpm api:check` 失败：
公共接口由组件库自己声明。

### 文档站

文档同时是一个网站，用 vellum-ui 自己搭建（`site/`）：每个组件页带实时示例，以及指南、页面配方、API 参考与令牌，
英文与简体中文，带搜索（`Mod+K`）与明暗模式。

```sh
pnpm site:dev         # http://127.0.0.1:3621
pnpm site:build       # 输出到 site/dist/（静态文件；链接用 hash，如 #/zh/components/Select）
pnpm site:preview     # 在 http://127.0.0.1:3622 上提供 site/dist/
pnpm visual:shoot <dir>        # 给 site/dist/ 截图，用于视觉改动（见 CONTRIBUTING.md）
pnpm visual:diff <dir> <dir>   # 逐像素比较两组截图
```

`site:build` 还会把 `llms.txt`、`README.md`、`MIGRATION.md` 与 `docs/` 按包内相同的路径复制到 `site/dist/`，
`llms.txt` 中的链接在站点上同样有效。工作流 `.github/workflows/pages.yml` 在每次推送到 `main` 时构建站点并发布到
GitHub Pages（Pages 的来源选「GitHub Actions」）。工作流仅在公开仓库运行，文档站地址为 <https://bibipala.github.io/vellum-ui/>。

### 测试

`vitest.config.ts` 定义了三组[项目](https://vitest.dev/guide/projects)，`pnpm test` 全部运行：

| 项目 | 文件 | 运行环境 |
| --- | --- | --- |
| `node` | `test/**/*.test.ts(x)` | Node：令牌、守卫、生成器的小测试与包清单检查、服务端渲染的结构、状态机 |
| `docs` | `test/docs.test.ts` | Node：生成一次文档，检查两种语言齐全、每个示例复制后都能编译、链接与锚点有效、生成文件是最新的 |
| `browser` | `test/browser/**/*.browser.test.tsx` | 经 Playwright 运行的无头 Chromium：键盘、焦点、悬停、弹层、动效与时序 |

```sh
pnpm test:node                 # node 与 docs 两组，一次运行
pnpm test:browser              # 只跑浏览器测试
pnpm docs:check                # 只跑 docs 项目
CHROMIUM_PATH=/path/to/chrome pnpm test:browser
pnpm test:perf                 # 性能预算（见下文），不包含在 pnpm test 中
```

- **性能预算**：`test/browser/perf/` 中的测试测量挂钟时间（长任务、帧间隔），例如流式渲染约 10 KB 的 Markdown 时没有
  超过 50ms 的长任务。挂钟时间只有在没有其他测试同时占用 CPU 时才可靠，所以由 `vitest.perf.config.ts` 单独、逐个文件
  运行（`pnpm test:perf`）。改动流式渲染、消息列表等对性能敏感的代码后要运行。

- **浏览器**：用 `CHROMIUM_PATH` 指定 Chromium 内核浏览器。Linux 默认 `/usr/bin/chromium`；Windows 与 macOS
  需显式设置，例如 `C:\Program Files\Google\Chrome\Application\chrome.exe` 或
  `/Applications/Google Chrome.app/Contents/MacOS/Google Chrome`。CI 自动安装 Playwright Chromium 并设置该路径。
- 组件渲染在 `ThemeProvider` 与 `App` 之内，并加载组件库的样式（`test/browser/render.tsx`），状态层、焦点环与过渡都是
  真实效果。不加载 `global.css`：组件不得依赖它。
- 时序（提示的延迟、消息条的时长、延迟出现的加载指示）只对 `setTimeout` 与 `Date` 使用假定时器；动画与
  `requestAnimationFrame` 保持真实。`userEvent` 命令执行期间，Vitest 会按它的真实耗时推进假定时器，所以时序断言从交互
  之前或之后取的时间点算起（`render.tsx` 中的 `clock()`）；「立即出现」在 `settle()` 之后立即检查，而不是用
  `expect.poll`（它每次重试都会推进假定时器）。
- 新增或改变的交互行为需要浏览器测试：键盘、焦点、悬停、弹层的打开与关闭、动效。

每个组件的示例在 `examples/<组件>.examples.tsx` 中；文档与 Storybook 故事由示例以及组件与属性的 TSDoc 生成，英文与
中文两种语言（见 [CONTRIBUTING.md](CONTRIBUTING.md#简体中文)）。生成器只写本包内的文件。

**Storybook**：工具栏中的语言（默认 English）同时切换组件的文字，以及每个示例上方显示的标题与说明。侧栏中的故事名
是英文标题。

**开发时用源码，发布时用构建产物。** 在工作区中直接使用本包的源码：`package.json` 的 `exports` 指向 `src/`，使用它的
工具（类型检查、测试运行器、Storybook、应用的打包器）都不需要先构建。此时每个组件与 `ThemeProvider` 各自导入自己的
CSS，`vellum-ui/styles.css` 与按入口的样式表都解析为一个空的占位文件。`pnpm pack` 与 `pnpm publish` 用 `publishConfig` 中的值替换
`exports`、`main` 与 `types`，指向 `dist/`：

| 路径 | 内容 |
| --- | --- |
| `dist/index.js`、`dist/charts.js`、`dist/ai.js`、`dist/skins.js`、`dist/**/*.js` | ES 模块，每个源码模块一个（Vite 库模式，四个入口一次构建、共用这些模块）；依赖与 peer 依赖不打包 |
| `dist/index.d.ts`、`dist/charts.d.ts`、`dist/ai.d.ts`、`dist/skins.d.ts`、`dist/**/*.d.ts` | 类型声明（`tsc`） |
| `dist/styles.css`、`dist/core.css`、`dist/charts.css`、`dist/ai.css` | 编译后的 CSS Modules 与基础样式：全部的，以及按入口的 |
| `dist/global.css`、`dist/fonts.css` | 可选的样式表，原样复制 |

发布的文件是 `dist/`、`docs/`（两种语言的全部文档）、`examples/`、`llms.txt`、`README.md`、`README.zh-CN.md`、
`CONTRIBUTING.md`、`MIGRATION.md`、`LICENSE` 与 `CHANGELOG.md`（`files` 字段）。新增入口时，`exports` 与 `publishConfig.exports` 都要加上；`test/package.test.ts`
检查两者一致。新增 JavaScript 入口还要加到 `scripts/build.ts` 与 `scripts/docs/model.ts` 的 `ENTRIES`、
`scripts/api-report.ts` 的 `API_ENTRIES`（每个入口一份 API 报告）与 `scripts/release.ts` 的 `PACKED_ENTRIES`。

## 字体

`vellum-ui/fonts.css` 通过 `@import` 从依赖 `@fontsource-variable/*` 加载 [Inter](https://rsms.me/inter/) 与
[JetBrains Mono](https://www.jetbrains.com/lp/mono/)；你的打包器会把字体文件复制进构建产物，离线也能使用。两种字体都
采用 SIL Open Font License 1.1 许可（见各 `@fontsource-variable/*` 包中的 `LICENSE` 文件）。中日韩文字使用各平台的
系统字体。

## 许可证

[MIT](LICENSE)
