/**
 * Texts of the site itself, in both languages. The texts of the documentation come from the package (Markdown and
 * `components.json`); the notes under the props tables repeat the wording of the generated pages.
 */
import type { DocLanguage } from 'vellum-ui'

/** 类型按入口分组（按第一次出现的顺序），名称不带类型参数；与生成的页面（scripts/docs.ts 的 typeImports）相同。 */
type TypeImports = readonly (readonly [string, readonly string[]])[]

export function typeImports(
  types: readonly { readonly name: string; readonly entry: string }[],
): TypeImports {
  const groups = new Map<string, string[]>()
  for (const t of types) {
    const names = groups.get(t.entry) ?? []
    names.push(t.name.replace(/<.*$/, ''))
    groups.set(t.entry, names)
  }
  return [...groups]
}

/** 英文的并列：`A`、`A and B`、`A, B and C`。 */
const listEn = (names: readonly string[]) =>
  names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names.at(-1)}` : (names[0] ?? '')

const en = {
  siteName: 'vellum-ui',
  tagline: 'React components with design tokens, a runtime theme and interaction guidelines',
  navigation: 'Documentation',
  overview: 'Overview',
  guides: 'Guides',
  recipes: 'Recipes',
  recipesBasic: 'Recipes: basic',
  recipesAdvanced: 'Recipes: advanced',
  recipesScenario: 'Recipes: scenarios',
  components: 'Components',
  api: 'API reference',
  tokens: 'Design tokens',
  search: 'Search',
  searchPlaceholder: 'Search components, guides and the API',
  searchEmpty: 'No pages match',
  language: 'Language',
  languageShort: 'EN',
  appearance: 'Appearance',
  skinDefault: 'Default material',
  skinLiquidGlass: 'Liquid glass',
  skipToContent: 'Skip to content',
  openNav: 'Open navigation',
  onThisPage: 'On this page',
  backToTop: 'Back to top',
  viewMarkdown: 'View Markdown',
  viewOnGitHub: 'View on GitHub',
  linkToSection: (title: string) => `Link to ${title}`,
  pager: 'Previous and next pages',
  previous: 'Previous',
  next: 'Next',
  docs: 'Docs',
  light: 'Light',
  dark: 'Dark',
  system: 'System',
  repository: 'GitHub',
  markdownSource: 'Markdown',
  // Home hero
  getStarted: 'Get started',
  browseRecipes: 'Browse recipes',
  heroComponents: (n: number) => `${n} components`,
  heroGuidesDesc: 'Layout, API conventions, custom styles and spring motion',
  heroRecipesDesc: (n: number) => `${n} complete pages to copy and adapt`,
  heroTokensDesc: 'OKLCH colors, typography, spacing, radii and motion',
  copyInstall: 'Copy install command',
  // Component pages
  category: 'Category',
  commonUses: 'Common uses:',
  import: 'Import',
  signature: 'Signature',
  props: 'Props',
  options: 'Options',
  modes: 'Modes',
  modesIntro: (name: string) =>
    `The props of ${name} depend on how it is used. The props in the table above apply to every mode; the props below differ between the modes, and TypeScript checks the combination you pass.`,
  types: 'Types',
  typesIntro: (groups: TypeImports) =>
    groups.length === 1
      ? `Types of this library used above. Import them with \`import type { … } from '${groups[0]?.[0]}'\`.`
      : `Types of this library used above. Import ${groups
          .map(([entry, names]) => `${listEn(names)} with \`import type { … } from '${entry}'\``)
          .join(', and ')}.`,
  values: 'Values',
  valuesOn: (n: number): readonly [string, string] => [`${n} values, listed on the `, ' page.'],
  colName: 'Prop',
  colOption: 'Option',
  colField: 'Field',
  colType: 'Type',
  colDescription: 'Description',
  colDefault: 'Default',
  colRequired: 'Required',
  yes: 'Yes',
  no: 'No',
  noOwnProps: 'No props of its own.',
  noProps: 'No props.',
  base: 'Also accepts `testId` (rendered as `data-testid`), `aria-label`, `role` and `id`, like all primitives.',
  native: (n: string) =>
    `Also accepts the attributes of the native element (\`${n}\`), such as \`disabled\` and \`onClick\`.`,
  noStyle:
    'Does not accept `style` or `className`: appearance is adjusted only through the semantic props above and the theme.',
  demoFrame:
    '`DemoFrame` is only a fixed-height container of the examples; in a page, put the component in `Page fill` or `Panel fill`.',
  showCode: 'Show code',
  hideCode: 'Hide code',
  copyCode: 'Copy code',
  copied: 'Copied',
  copyFailed: "Couldn't copy",
  noExamples: 'No examples.',
  exampleFailed: 'The example cannot be shown',
  exampleFailedHint:
    'An error occurred while rendering it; the details are in the browser console.',
  loadFailed: 'Failed to load',
  loadFailedHint: 'The page could not be downloaded. Check the connection and try again.',
  exampleMissing: 'This example is missing from the examples file.',
  livePreview: 'Live preview',
  // Not found
  notFound: 'Page not found',
  notFoundHint: 'There is no page at this address. Look for it in the navigation or search.',
  backHome: 'Go to the overview',
}

type SiteText = typeof en

const zh: SiteText = {
  siteName: 'vellum-ui',
  tagline: '带设计令牌、运行时主题与交互规范的 React 组件库',
  navigation: '文档',
  overview: '总览',
  guides: '指南',
  recipes: '页面配方',
  recipesBasic: '页面配方：入门',
  recipesAdvanced: '页面配方：进阶',
  recipesScenario: '页面配方：场景',
  components: '组件',
  api: 'API 参考',
  tokens: '设计令牌',
  search: '搜索',
  searchPlaceholder: '搜索组件、指南与 API',
  searchEmpty: '没有匹配的页面',
  language: '语言',
  languageShort: '中文',
  appearance: '外观',
  skinDefault: '默认材质',
  skinLiquidGlass: '液态玻璃',
  skipToContent: '跳到正文',
  openNav: '打开导航',
  onThisPage: '本页目录',
  backToTop: '回到顶部',
  viewMarkdown: '查看 Markdown',
  viewOnGitHub: '在 GitHub 查看',
  linkToSection: (title: string) => `链接到「${title}」`,
  pager: '上一页与下一页',
  previous: '上一页',
  next: '下一页',
  docs: '文档',
  light: '浅色',
  dark: '深色',
  system: '跟随系统',
  repository: 'GitHub',
  markdownSource: 'Markdown',
  getStarted: '开始使用',
  browseRecipes: '浏览页面配方',
  heroComponents: (n: number) => `${n} 个组件`,
  heroGuidesDesc: '页面骨架、接口约定、自定义样式与弹簧动效',
  heroRecipesDesc: (n: number) => `${n} 套完整页面示例，可复制按需调整`,
  heroTokensDesc: 'OKLCH 色彩、排版、间距、圆角与动效令牌',
  copyInstall: '复制安装命令',
  category: '分类',
  commonUses: '常见用途：',
  import: '引入',
  signature: '签名',
  props: '属性',
  options: '选项',
  modes: '用法',
  modesIntro: (name: string) =>
    `${name} 的属性随用法不同。上表中的属性适用于所有用法；下面的属性因用法而异，TypeScript 会检查传入的组合。`,
  types: '类型',
  typesIntro: (groups: TypeImports) =>
    groups.length === 1
      ? `上文用到的本库类型，用 \`import type { … } from '${groups[0]?.[0]}'\` 引入。`
      : `上文用到的本库类型：${groups
          .map(
            ([entry, names]) => `${names.join('、')} 用 \`import type { … } from '${entry}'\` 引入`,
          )
          .join('，')}。`,
  values: '取值',
  valuesOn: (n: number): readonly [string, string] => [`共 ${n} 个取值，列在 `, ' 页中。'],
  colName: '属性',
  colOption: '选项',
  colField: '字段',
  colType: '类型',
  colDescription: '说明',
  colDefault: '默认值',
  colRequired: '必填',
  yes: '是',
  no: '否',
  noOwnProps: '没有自有属性。',
  noProps: '没有属性。',
  base: '另外支持所有原语共有的 `testId`（输出为 `data-testid`）、`aria-label`、`role`、`id`。',
  native: (n: string) => `另外支持原生元素的属性（\`${n}\`），如 \`disabled\`、\`onClick\`。`,
  noStyle: '不接受 `style` 与 `className`：外观只能通过上面的语义参数与主题调整。',
  demoFrame:
    '`DemoFrame` 只是示例中的固定高度容器；在页面中，把组件放进 `Page fill` 或 `Panel fill`。',
  showCode: '显示代码',
  hideCode: '隐藏代码',
  copyCode: '复制代码',
  copied: '已复制',
  copyFailed: '复制失败',
  noExamples: '没有示例。',
  exampleFailed: '示例无法显示',
  exampleFailedHint: '渲染时出错，详细信息见浏览器控制台。',
  loadFailed: '加载失败',
  loadFailedHint: '页面没有下载成功，请检查网络后重试。',
  exampleMissing: '示例文件中没有这个示例。',
  livePreview: '实时预览',
  notFound: '页面不存在',
  notFoundHint: '这个地址没有页面。请在导航中查找，或使用搜索。',
  backHome: '回到总览',
}

export const TEXT: Readonly<Record<DocLanguage, SiteText>> = { en, zh }
