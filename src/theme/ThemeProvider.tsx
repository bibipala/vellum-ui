/**
 * ThemeProvider：把主题编译成 CSS 变量注入文档根（嵌套时注入局部作用域），同时为 antd 提供映射后的 ConfigProvider。
 * 明暗模式（浅色 / 深色 / 跟随系统）、看图背景档位、语言都可在运行时切换，无需刷新。
 */
import { StyleProvider } from '@ant-design/cssinjs'
import { ConfigProvider } from 'antd'
import type { Locale } from 'antd/es/locale/index.js'
import * as antdEnUSModule from 'antd/locale/en_US.js'
import * as antdZhCNModule from 'antd/locale/zh_CN.js'
import type { CSSProperties, ReactNode } from 'react'
import {
  useContext,
  useEffect,
  useId,
  useInsertionEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react'
import '../base.css'
import { BuiltinEmpty } from '../components/BuiltinEmpty.tsx'
import type { LocaleName, Messages } from '../i18n/index.ts'
import { builtinMessages, enUS, MessagesContext } from '../i18n/index.ts'
import type { ColorModePreference, ThemeDefinition } from '../themes/index.ts'
import { defaultTheme } from '../themes/index.ts'
import type { ViewerStage } from '../tokens/viewer-stage.ts'
import { toAntdTheme } from './antd.ts'
import { compileThemeWithDerived, resolveTheme, toCssText } from './compile.ts'
import type { ThemeBase, ThemeScope, ViewerStageState } from './context.ts'
import {
  CssVarsContext,
  ReducedMotionContext,
  ThemeBaseContext,
  ThemeScopeContext,
  ViewerStageContext,
} from './context.ts'
import { deriveColors } from './derive.ts'
import type { SkinDefinition } from './skin.ts'
import {
  acquireSkinRuntime,
  acquireSkinStyle,
  applySkin,
  NO_SKIN_ID,
  skinTokenNames,
} from './skin.ts'

// 读取用的上下文与 hook 在 context.ts（只依赖 React）；这里保留原来的导出
export type { ThemeContextValue } from './context.ts'
export { useTheme } from './context.ts'

/**
 * Props of ThemeProvider.
 * @zh ThemeProvider 属性。
 */
export interface ThemeProviderProps {
  /**
   * The theme, with its light and dark colors: `defaultTheme` by default, or your own created with extendTheme.
   * Changing it at runtime recompiles the CSS variables.
   * @zh 主题，含浅色与深色两套颜色：默认为 `defaultTheme`，或用 extendTheme 生成的自定义主题。运行时更换会重新编译
   * CSS 变量。
   * @default defaultTheme
   */
  readonly theme?: ThemeDefinition
  /**
   * Skin: a material layer on top of the theme, such as `liquidGlassSkin` from `vellum-ui/skins`. Without a skin the
   * components keep their default look. A nested ThemeProvider inherits the skin of its parent; pass `null` to turn
   * it off in that part of the page.
   * @zh 皮肤：叠加在主题之上的材质层，如 `vellum-ui/skins` 中的 `liquidGlassSkin`。不设皮肤时组件保持默认外观。嵌套的
   * ThemeProvider 继承外层的皮肤；传 `null` 在这一部分页面中关闭皮肤。
   */
  readonly skin?: SkinDefinition | null
  /**
   * Color mode preference (controlled): `light`, `dark` or `system`. Use it with `onColorModeChange` when the
   * preference is stored elsewhere, such as in the user settings; without it, the preference is kept inside and
   * starts at `defaultColorMode`.
   * @zh 明暗偏好（受控）：`light`、`dark` 或 `system`。偏好保存在别处（如用户设置）时与 `onColorModeChange` 一起使用；
   * 省略时由内部保存，初值为 `defaultColorMode`。
   */
  readonly colorMode?: ColorModePreference
  /**
   * Initial color mode preference (uncontrolled); `system` follows the operating system.
   * @zh 初始的明暗偏好（非受控）；`system` 跟随操作系统。
   * @default 'light'
   */
  readonly defaultColorMode?: ColorModePreference
  /**
   * Initial viewer background of FilePreview and Lightbox: `mid`, `dark` or `black`. Users can switch it in their
   * toolbar, and code with `useTheme().setViewerStage`.
   * @zh FilePreview 与 Lightbox 看图背景的初始档位：`mid`、`dark` 或 `black`。用户可以在它们的工具栏中切换，代码中用
   * `useTheme().setViewerStage` 切换。
   * @default 'dark'
   */
  readonly defaultViewerStage?: ViewerStage
  /**
   * The in-app "reduce motion" switch: `true` turns off transitions and animations (the motion durations become
   * 0 ms). The setting of the operating system always applies as well. Sets `data-vl-reduced-motion` on `<html>`
   * (or on the scope wrapper when nested).
   * @zh 应用内的「减少动态效果」开关：`true` 时关闭过渡与动画（动效时长变为 0ms）。操作系统的设置同样始终生效。会设置
   * `<html>`（嵌套时为局部作用域容器）的 `data-vl-reduced-motion`。
   * @default false
   */
  readonly reducedMotion?: boolean
  /**
   * Language: the built-in `en-US` or `zh-CN`, or the text table of a custom language (missing keys fall back to
   * en-US). Also switches the locale of the wrapped Ant Design components (English for a custom text table).
   * @zh 语言：内置的 `en-US`、`zh-CN`，或自定义语言的文本表（缺少的键用 en-US 补齐）。同时切换内部 antd 组件的语言包
   * （自定义文本表时为英文）。
   * @default 'en-US'
   */
  readonly locale?: LocaleName | Messages
  /**
   * Overrides or adds individual texts on top of `locale`, such as `{ 'empty.description': 'No projects' }`.
   * @zh 在 `locale` 的基础上覆盖或补充个别文本，如 `{ 'empty.description': '还没有项目' }`。
   */
  readonly messages?: Messages
  /**
   * Called with the new preference when `useTheme().setColorMode` is called; with a controlled `colorMode`, update
   * it here.
   * @zh 调用 `useTheme().setColorMode` 时调用，参数是新的偏好；受控的 `colorMode` 要在这里更新。
   */
  readonly onColorModeChange?: (mode: ColorModePreference) => void
  /**
   * The application.
   * @zh 应用的内容。
   */
  readonly children?: ReactNode
}

// antd 的 locale 是 CJS 模块：TS(nodenext) 与打包器对默认导出的互操作不同，两种形态都兼容
const interop = (m: unknown): Locale => {
  const x = m as { readonly default?: Locale } & Locale
  return x.default ?? x
}

/** 内置语言 → antd 语言包。 */
const PLATFORM_LOCALES: Readonly<Record<LocaleName, Locale>> = {
  'en-US': interop(antdEnUSModule),
  'zh-CN': interop(antdZhCNModule),
}

const STYLE_ELEMENT_ID = 'vl-theme-vars'
const LAYER_ORDER = '@layer vellum-defaults, antd, vellum, vellum-skin;'
const DARK_MODE_QUERY = '(prefers-color-scheme: dark)'
const SCOPE_WRAPPER_STYLE: CSSProperties = { display: 'contents' }
const NO_TOKEN_NAMES: ReadonlySet<string> = new Set()

// antd ConfigProvider 的固定设置。放在模块中而不是每次渲染新建：ConfigProvider 逐项比较这些属性，都没有变化时
// 不换新它的上下文，只切换看图背景等与 antd 无关的状态时，antd 的组件不重新渲染
/** 中文按钮不在两字之间自动插入空格（「删除」而不是「删 除」）。 */
const ANTD_BUTTON = { autoInsertSpace: false } as const
/** 不用 antd 的点击波纹（按钮外扩散的光圈）：按下的反馈只体现在填充色的深浅上，与统一状态层一致。 */
const ANTD_WAVE = { disabled: true } as const
const renderEmpty = () => <BuiltinEmpty />

const noopUnsubscribe = () => {}
const noopSubscribe = () => noopUnsubscribe
const getFalseSnapshot = () => false

function subscribePrefersDark(onChange: () => void): () => void {
  if (typeof matchMedia !== 'function') return noopUnsubscribe
  const mql = matchMedia(DARK_MODE_QUERY)
  mql.addEventListener('change', onChange)
  return () => mql.removeEventListener('change', onChange)
}

function getPrefersDarkSnapshot(): boolean {
  return typeof matchMedia === 'function' ? matchMedia(DARK_MODE_QUERY).matches : false
}

/** 跟随系统明暗：服务端快照固定为 false，避免水合不一致；仅在 colorMode === 'system' 时订阅 matchMedia。 */
function usePrefersDark(enabled: boolean): boolean {
  return useSyncExternalStore(
    enabled ? subscribePrefersDark : noopSubscribe,
    enabled ? getPrefersDarkSnapshot : getFalseSnapshot,
    getFalseSnapshot,
  )
}

/** 过滤值为 undefined 的条目，避免合并时抹掉回退文本。 */
function definedMessages(source: Messages | undefined): Record<string, string> {
  if (!source) return {}
  const out: Record<string, string> = {}
  for (const [k, v] of Object.entries(source)) {
    if (v !== undefined) out[k] = v
  }
  return out
}

function lookupAntdLocale(locale: LocaleName | Messages | undefined): Locale {
  if (typeof locale === 'string' && Object.hasOwn(PLATFORM_LOCALES, locale)) {
    return PLATFORM_LOCALES[locale]
  }
  return PLATFORM_LOCALES['en-US']
}

/** 语言 → 合并后的文本表（en-US 补齐缺少的键，再叠加 `messages`）与对应的 antd 语言包。 */
function useLocaleMessages(
  locale: LocaleName | Messages | undefined,
  overrides: Messages | undefined,
  base: Messages = enUS,
): { messages: Messages; antdLocale: Locale } {
  const antdLocale = lookupAntdLocale(locale)
  const messages = useMemo<Messages>(
    () => ({
      ...enUS,
      ...definedMessages(base),
      ...(locale === undefined
        ? undefined
        : typeof locale === 'string'
          ? Object.hasOwn(builtinMessages, locale)
            ? builtinMessages[locale]
            : undefined
          : definedMessages(locale)),
      ...definedMessages(overrides),
    }),
    [base, locale, overrides],
  )
  return { messages, antdLocale }
}

/**
 * Root component of the design system: wrap the application once, outside App (nested instances scope their CSS
 * variables to their subtree without modifying `<html>`). The root instance compiles the theme into CSS variables
 * (`--vl-*`) in a `<style id="vl-theme-vars">` element in the document head, sets `data-vl-theme`, `data-vl-mode`,
 * `data-vl-reduced-motion` and, with a `skin`, `data-vl-skin` on `<html>`, configures the wrapped Ant Design components from the same theme, and
 * provides the language of the built-in texts. Color mode, viewer background and language can be switched at
 * runtime without reloading; useTheme reads and changes them. The styles of the components still have to be
 * imported once (`vellum-ui/styles.css`).
 *
 * Styles are ordered in four explicit cascade layers (`vellum-defaults`, `antd`, `vellum`, `vellum-skin`): Ant
 * Design's runtime CSS goes into `antd`, Vellum's overrides into `vellum`, the CSS of a skin into `vellum-skin`, and
 * your unlayered CSS takes precedence over all of them regardless of selector specificity or order; see the custom
 * styles guide for using your own layers.
 * @zh 设计系统的根组件：在应用最外层、App 之外包一次（嵌套使用时自动将 CSS 变量限定在子树作用域内，不改写
 * `<html>`）。根实例把主题编译为 CSS 变量（`--vl-*`），写入文档头部的 `<style id="vl-theme-vars">` 元素；在
 * `<html>` 上设置 `data-vl-theme`、`data-vl-mode`、`data-vl-reduced-motion`（设置了 `skin` 时还有 `data-vl-skin`）；用同一个主题配置封装的 Ant Design
 * 组件；并提供内置文本的语言。明暗模式、看图背景与语言都可以在运行时切换，无需刷新；用 useTheme 读取与切换。组件的
 * 样式仍需导入一次（`vellum-ui/styles.css`）。
 *
 * 样式按四个显式级联层排列（`vellum-defaults`、`antd`、`vellum`、`vellum-skin`）：Ant Design 在运行时生成的样式放在
 * `antd` 层，组件库的覆盖放在 `vellum` 层，皮肤的 CSS 放在 `vellum-skin` 层，你不在层里的样式总是优先于它们，与选择器的优先级、先后顺序无关；使用自己的级联层时见
 * 自定义样式指南。
 * @group Theme
 */
export function ThemeProvider(props: ThemeProviderProps) {
  const parentBase = useContext(ThemeBaseContext)
  const parentViewer = useContext(ViewerStageContext)
  const parentReducedMotion = useContext(ReducedMotionContext)
  const parentMessages = useContext(MessagesContext)
  const parentConfig = useContext(ConfigProvider.ConfigContext)
  const isNested = parentBase !== null

  const [innerMode, setInnerMode] = useState<ColorModePreference | undefined>(
    props.defaultColorMode,
  )
  const [viewerStage, setViewerStage] = useState<ViewerStage>(
    props.defaultViewerStage ?? parentViewer?.stage ?? 'dark',
  )
  const colorMode = props.colorMode ?? innerMode ?? (isNested ? parentBase.colorMode : 'light')
  const prefersDark = usePrefersDark(colorMode === 'system')
  const definition = props.theme ?? defaultTheme
  const { onColorModeChange } = props
  const mode = colorMode === 'system' ? (prefersDark ? 'dark' : 'light') : colorMode
  const effectiveReducedMotion = props.reducedMotion ?? parentReducedMotion ?? false
  const skin = props.skin !== undefined ? props.skin : (parentBase?.skin ?? null)
  const skinId = skin?.id
  // 嵌套实例总是写出 data-vl-skin（关闭皮肤时为 none）：它是外层皮肤 CSS 的作用域下边界，挂到 body 的弹层也带着它
  const scopeSkinAttr = skinId ?? NO_SKIN_ID
  const parentSkinTokenNames = parentBase?.skinTokenNames ?? NO_TOKEN_NAMES
  const skinTokenNamesInScope = useMemo<ReadonlySet<string>>(() => {
    const own = skinTokenNames(skin)
    if (own.length === 0) return parentSkinTokenNames
    return new Set([...parentSkinTokenNames, ...own])
  }, [parentSkinTokenNames, skin])

  const rawScopeId = useId()
  const scopeId = rawScopeId.replace(/[^a-zA-Z0-9_-]/g, '') || 'scope'

  const theme = useMemo(
    () => applySkin(resolveTheme(definition, mode), skin),
    [definition, mode, skin],
  )
  const derived = useMemo(() => deriveColors(theme.colors, theme.mode), [theme])
  const cssVars = useMemo(() => compileThemeWithDerived(theme, derived), [theme, derived])
  const antdConfig = useMemo(() => toAntdTheme(theme, derived), [theme, derived])
  const scopedCssText = useMemo(() => {
    if (!isNested) return `${LAYER_ORDER}@layer vellum-defaults{${toCssText(cssVars, ':root')}}`
    // 外层皮肤设置过、本实例没有编译出的令牌重置为 initial（var() 取回退值），不继承外层皮肤的取值
    const vars: Record<string, string> = { ...cssVars }
    for (const name of parentSkinTokenNames) {
      const key = `--vl-${name}`
      if (!(key in vars)) vars[key] = 'initial'
    }
    return `${LAYER_ORDER}@layer vellum-defaults{${toCssText(vars, `[data-vl-scope="${scopeId}"]`)}}`
  }, [cssVars, isNested, scopeId, parentSkinTokenNames])

  const rootStyleRef = useRef<HTMLStyleElement | null>(null)
  const scopeStyleRef = useRef<HTMLStyleElement | null>(null)

  // 根实例：挂载时接管或创建 <style id="vl-theme-vars"> 并记录 html 原有属性，卸载时清理并恢复
  useInsertionEffect(() => {
    if (isNested) return
    const root = document.documentElement
    const prevTheme = root.dataset.vlTheme
    const prevMode = root.dataset.vlMode
    const prevReducedMotion = root.dataset.vlReducedMotion
    const prevSkin = root.dataset.vlSkin
    const existing = document.getElementById(STYLE_ELEMENT_ID) as HTMLStyleElement | null
    const created = existing === null
    const el = existing ?? document.createElement('style')
    if (created) {
      el.id = STYLE_ELEMENT_ID
      document.head.appendChild(el)
    }
    rootStyleRef.current = el
    return () => {
      rootStyleRef.current = null
      if (created) el.remove()
      if (prevTheme === undefined) delete root.dataset.vlTheme
      else root.dataset.vlTheme = prevTheme
      if (prevMode === undefined) delete root.dataset.vlMode
      else root.dataset.vlMode = prevMode
      if (prevReducedMotion === undefined) delete root.dataset.vlReducedMotion
      else root.dataset.vlReducedMotion = prevReducedMotion
      if (prevSkin === undefined) delete root.dataset.vlSkin
      else root.dataset.vlSkin = prevSkin
    }
  }, [isNested])

  useInsertionEffect(() => {
    if (isNested) return
    const el =
      rootStyleRef.current ?? (document.getElementById(STYLE_ELEMENT_ID) as HTMLStyleElement | null)
    if (el) el.textContent = scopedCssText
    const root = document.documentElement
    root.dataset.vlTheme = theme.id
    root.dataset.vlMode = theme.mode
    root.dataset.vlReducedMotion = String(effectiveReducedMotion)
    if (skinId === undefined) delete root.dataset.vlSkin
    else root.dataset.vlSkin = skinId
  }, [isNested, scopedCssText, theme.id, theme.mode, effectiveReducedMotion, skinId])

  // 皮肤的 CSS 与运行时按 ID 引用计数（嵌套实例与根实例共用）：只在 ID 变化时换新，使用方每次渲染传入新的同 ID
  // 对象时不重复注入
  const skinRef = useRef(skin)
  skinRef.current = skin
  // biome-ignore lint/correctness/useExhaustiveDependencies: 皮肤 ID 是触发条件，皮肤对象从 ref 读取
  useInsertionEffect(() => {
    const current = skinRef.current
    return current ? acquireSkinStyle(current) : undefined
  }, [skinId])
  // biome-ignore lint/correctness/useExhaustiveDependencies: 同上
  useEffect(() => {
    const current = skinRef.current
    return current ? acquireSkinRuntime(current) : undefined
  }, [skinId])

  // 嵌套实例：使用独立的 <style data-vl-scope> 与局部容器，不修改 document.documentElement
  useInsertionEffect(() => {
    if (!isNested) return
    const el = document.createElement('style')
    el.dataset.vlScope = scopeId
    document.head.appendChild(el)
    scopeStyleRef.current = el
    return () => {
      scopeStyleRef.current = null
      el.remove()
    }
  }, [isNested, scopeId])

  useInsertionEffect(() => {
    if (!isNested) return
    if (scopeStyleRef.current) scopeStyleRef.current.textContent = scopedCssText
  }, [isNested, scopedCssText])

  // 设置函数在挂载期间身份不变：回调通过 ref 读取最新的一个，使用方每次传入新的回调时不必换新上下文
  const callbacks = useRef({ onColorModeChange })
  callbacks.current = { onColorModeChange }
  const setters = useMemo(
    () => ({
      setColorMode: (m: ColorModePreference) => {
        setInnerMode(m)
        callbacks.current.onColorModeChange?.(m)
      },
    }),
    [],
  )
  // 各部分分别提供：只切换看图背景时，读取 CSS 变量的组件不重新渲染
  const base = useMemo<ThemeBase>(
    () => ({ theme, colorMode, skin, skinTokenNames: skinTokenNamesInScope, ...setters }),
    [theme, colorMode, skin, skinTokenNamesInScope, setters],
  )
  const viewer = useMemo<ViewerStageState>(
    () => ({ stage: viewerStage, setStage: setViewerStage }),
    [viewerStage],
  )
  const scope = useMemo<ThemeScope | null>(
    () =>
      isNested
        ? {
            scopeId,
            themeId: theme.id,
            mode: theme.mode,
            reducedMotion: effectiveReducedMotion,
            skinId: scopeSkinAttr,
          }
        : null,
    [isNested, scopeId, theme.id, theme.mode, effectiveReducedMotion, scopeSkinAttr],
  )

  const inheritLocale = isNested && props.locale === undefined
  const { messages, antdLocale: platformAntdLocale } = useLocaleMessages(
    props.locale,
    props.messages,
    inheritLocale ? parentMessages : undefined,
  )
  const antdLocale = inheritLocale
    ? (parentConfig.locale ?? platformAntdLocale)
    : platformAntdLocale

  const configProvider = (
    <ConfigProvider
      theme={antdConfig}
      locale={antdLocale}
      // 全局的 variant 为 filled：输入类组件是不描边的「凹槽」（底色与内阴影见 theme/antd.ts 的 field 与 base.css），
      // antd 的 Steps、Tag、Timeline、Alert、Pagination 等也读取它，同样是填充式外观
      variant="filled"
      button={ANTD_BUTTON}
      wave={ANTD_WAVE}
      renderEmpty={renderEmpty}
    >
      {isNested ? (
        <div
          data-vl-scope={scopeId}
          data-vl-theme={theme.id}
          data-vl-mode={theme.mode}
          data-vl-reduced-motion={String(effectiveReducedMotion)}
          data-vl-skin={scopeSkinAttr}
          style={SCOPE_WRAPPER_STYLE}
        >
          {props.children}
        </div>
      ) : (
        props.children
      )}
    </ConfigProvider>
  )

  return (
    <ThemeBaseContext.Provider value={base}>
      <CssVarsContext.Provider value={cssVars}>
        <ViewerStageContext.Provider value={viewer}>
          <ReducedMotionContext.Provider value={effectiveReducedMotion}>
            <ThemeScopeContext.Provider value={scope}>
              <MessagesContext.Provider value={messages}>
                {/* 根实例把 antd 运行时样式放进级联层 antd（见 base.css 开头），嵌套实例沿用外层 StyleProvider */}
                {isNested ? configProvider : <StyleProvider layer>{configProvider}</StyleProvider>}
              </MessagesContext.Provider>
            </ThemeScopeContext.Provider>
          </ReducedMotionContext.Provider>
        </ViewerStageContext.Provider>
      </CssVarsContext.Provider>
    </ThemeBaseContext.Provider>
  )
}

/**
 * Props of LocaleProvider.
 * @zh LocaleProvider 属性。
 */
export interface LocaleProviderProps {
  /**
   * Language: the built-in `en-US` or `zh-CN`, or the text table of a custom language (missing keys fall back
   * to en-US).
   * @zh 语言：内置的 `en-US`、`zh-CN`，或自定义语言的文本表（缺少的键用 en-US 补齐）。
   * @default 'en-US'
   */
  readonly locale?: LocaleName | Messages
  /**
   * Overrides or adds individual texts on top of `locale`.
   * @zh 在 `locale` 的基础上覆盖或补充个别文本。
   */
  readonly messages?: Messages
  /**
   * Content shown in this language.
   * @zh 以该语言显示的内容。
   */
  readonly children?: ReactNode
}

/**
 * Switches the language of part of the page: the built-in texts of the components inside it and the locale of
 * the wrapped Ant Design components. Theme and color mode stay those of the surrounding ThemeProvider. Use it to
 * preview components in a language other than the application's, for example in documentation; the language of the
 * application itself is set on ThemeProvider.
 * @zh 切换页面中一部分的语言：其中组件的内置文本与内部 antd 组件的语言包。主题与明暗沿用外层的 ThemeProvider。
 * 用于以不同于应用的语言预览组件，如组件文档；应用本身的语言在 ThemeProvider 上设置。
 * @group Localization
 */
export function LocaleProvider(props: LocaleProviderProps) {
  const parentMessages = useContext(MessagesContext)
  const parentConfig = useContext(ConfigProvider.ConfigContext)
  const inherited = props.locale === undefined
  const { messages, antdLocale: platformAntdLocale } = useLocaleMessages(
    props.locale,
    props.messages,
    inherited ? parentMessages : undefined,
  )
  const antdLocale = inherited ? (parentConfig.locale ?? platformAntdLocale) : platformAntdLocale
  // 嵌套的 ConfigProvider 只覆盖语言包，主题、variant、renderEmpty 等沿用外层 ThemeProvider 中的设置
  return (
    <MessagesContext.Provider value={messages}>
      <ConfigProvider locale={antdLocale}>{props.children}</ConfigProvider>
    </MessagesContext.Provider>
  )
}
