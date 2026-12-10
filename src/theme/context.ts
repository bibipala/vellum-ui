/**
 * 主题的上下文与读取用的 hook。只依赖 React 与类型：读取主题的组件（图表、看图）经由这里不会带上 antd、dayjs
 * 与语言包的初始化代码，那些设置留在 ThemeProvider 中。
 *
 * 按内容分成几个上下文，组件只订阅自己用到的部分：
 * - 编译出的 CSS 变量：图表在主题、明暗变化后重新读取配色；
 * - 看图背景：FilePreview 与 Lightbox 的背景档位及切换函数；
 * - 减少动态效果：应用内开关的状态（支持嵌套 ThemeProvider）；
 * - 其余部分：解析后的主题、明暗偏好，以及设置函数。
 * 设置函数在 ThemeProvider 挂载期间身份不变，各上下文的值只在自己的内容变化时换新：只切换看图背景时，读取 CSS 变量
 * 的组件不重新渲染。公开的 useTheme 把它们合成 ThemeContextValue。
 */
import { createContext, useContext, useMemo } from 'react'
import type { ColorModePreference } from '../themes/index.ts'
import type { ViewerStage } from '../tokens/viewer-stage.ts'
import type { CssVars, Theme } from './compile.ts'
import type { SkinDefinition } from './skin.ts'

/**
 * The current theme and its setters, returned by useTheme.
 * @zh useTheme 返回的当前主题及其设置函数。
 */
export interface ThemeContextValue {
  /**
   * The current theme, resolved for the current color mode.
   * @zh 当前的主题，已按当前的明暗模式解析。
   */
  readonly theme: Theme
  /**
   * The color mode in effect, `light` or `dark` (`system` resolved from the setting of the operating system).
   * @zh 实际生效的明暗模式，`light` 或 `dark`（`system` 已按操作系统的设置解析）。
   */
  readonly mode: Theme['mode']
  /**
   * The color mode preference of the user: `light`, `dark` or `system`.
   * @zh 用户的明暗偏好：`light`、`dark` 或 `system`。
   */
  readonly colorMode: ColorModePreference
  /**
   * The current viewer background of FilePreview and Lightbox.
   * @zh FilePreview 与 Lightbox 当前的看图背景。
   */
  readonly viewerStage: ViewerStage
  /**
   * The CSS variables compiled for the current theme.
   * @zh 按当前主题编译出的 CSS 变量。
   */
  readonly cssVars: CssVars
  /**
   * Changes the color mode preference and calls `onColorModeChange`. With a controlled `colorMode`, the change
   * takes effect when the new value is passed back.
   * @zh 修改明暗偏好并调用 `onColorModeChange`。`colorMode` 受控时，新的值传回后才生效。
   */
  readonly setColorMode: (mode: ColorModePreference) => void
  /**
   * Changes the viewer background of FilePreview and Lightbox. The choice is not stored: it lasts while
   * ThemeProvider is mounted.
   * @zh 修改 FilePreview 与 Lightbox 的看图背景。不会保存：只在 ThemeProvider 挂载期间有效。
   */
  readonly setViewerStage: (stage: ViewerStage) => void
}

/** 主题中 CSS 变量、看图背景以外的部分。不从入口导出。 */
export interface ThemeBase {
  readonly theme: Theme
  readonly colorMode: ColorModePreference
  /** 生效的皮肤（嵌套的 ThemeProvider 默认继承），没有时为 null。 */
  readonly skin: SkinDefinition | null
  /**
   * 本实例及外层各实例的皮肤设置过的令牌名（不含 `--vl-` 前缀）。嵌套实例把其中自己没有编译出的令牌重置为
   * `initial`：表面令牌默认不编译，否则关闭或更换皮肤的局部作用域（及其弹层）会继承外层皮肤的取值。
   */
  readonly skinTokenNames: ReadonlySet<string>
  readonly setColorMode: (mode: ColorModePreference) => void
}

/** 看图背景的档位与切换函数。不从入口导出。 */
export interface ViewerStageState {
  readonly stage: ViewerStage
  readonly setStage: (stage: ViewerStage) => void
}

/** 嵌套 ThemeProvider 的作用域信息：供门户弹层继承局部主题变量与减少动态效果设置。不从入口导出。 */
export interface ThemeScope {
  readonly scopeId: string
  readonly themeId: string
  readonly mode: Theme['mode']
  readonly reducedMotion: boolean
  /** 生效皮肤的 ID；关闭皮肤时为 `none`（皮肤 CSS 的作用域下边界）。 */
  readonly skinId: string
}

// 只由 ThemeProvider 提供；ThemeProvider 之外都是 null
export const ThemeBaseContext = createContext<ThemeBase | null>(null)
export const CssVarsContext = createContext<CssVars | null>(null)
export const ViewerStageContext = createContext<ViewerStageState | null>(null)
export const ReducedMotionContext = createContext<boolean | null>(null)
export const ThemeScopeContext = createContext<ThemeScope | null>(null)

/** 对字符串做 FNV-1a 32 位哈希并输出为短 base-36 指纹，保证同 id 的不同自定义主题不共用 antd CSS 变量类名。 */
function hashThemeFingerprint(input: string): string {
  let h = 0x811c9dc5
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i)
    h = Math.imul(h, 0x01000193)
  }
  return (h >>> 0).toString(36)
}

const cssVarClassCache = new WeakMap<object, string>()

/**
 * antd 的 CSS 变量（`--vl-ant-*`）所在的类名，即 ThemeProvider 交给 antd 的 `cssVar.key`（theme/antd.ts）。antd 组件的
 * 根元素都带着它；App 的根元素也带上它，应用中不属于 antd 组件的元素（如 antd 全局样式中的链接）同样取到这些变量，
 * 与原来的 antd App 相同。对 `theme.id` 做安全字符清洗，并在携带颜色、标尺或令牌覆盖时附加确定性指纹，防止共用
 * 同一个 `id`（如 `default`）的两个自定义主题互相覆盖样式。组件库内部使用，不从入口导出。
 */
export function antdCssVarClass(
  theme: Pick<Theme, 'id' | 'mode'> & Partial<Pick<Theme, 'colors' | 'scale' | 'tokenOverrides'>>,
): string {
  const cached = cssVarClassCache.get(theme)
  if (cached !== undefined) return cached
  const safeId = theme.id.replace(/[^a-zA-Z0-9_-]/g, '-') || 'theme'
  const base = `vl-${safeId}-${theme.mode}`
  const hasPayload =
    theme.colors !== undefined || theme.scale !== undefined || theme.tokenOverrides !== undefined
  const result = hasPayload
    ? `${base}-${hashThemeFingerprint(
        JSON.stringify({
          colors: theme.colors,
          scale: theme.scale,
          tokenOverrides: theme.tokenOverrides,
        }),
      )}`
    : base
  cssVarClassCache.set(theme, result)
  return result
}

/**
 * 组件库内部：编译出的 CSS 变量，ThemeProvider 之外为 null（不抛错，组件在服务端渲染与单元测试中也能使用）。不从入口
 * 导出。
 */
export function useCssVars(): CssVars | null {
  return useContext(CssVarsContext)
}

/** 组件库内部：看图背景的档位与切换函数，ThemeProvider 之外为 null。不从入口导出。 */
export function useViewerStage(): ViewerStageState | null {
  return useContext(ViewerStageContext)
}

/** 组件库内部：ThemeProvider 提供的应用内「减少动态效果」设置，ThemeProvider 之外为 null。不从入口导出。 */
export function useReducedMotionContext(): boolean | null {
  return useContext(ReducedMotionContext)
}

/** 组件库内部：嵌套 ThemeProvider 的作用域信息；位于根 ThemeProvider 下或外部时为 null。不从入口导出。 */
export function useThemeScope(): ThemeScope | null {
  return useContext(ThemeScopeContext)
}

/**
 * Hook that reads and changes the current theme. Returns a ThemeContextValue: the resolved `theme`, the color mode
 * in effect (`mode`) and the preference (`colorMode`), `viewerStage`, the compiled `cssVars`, and the setters
 * `setColorMode` and `setViewerStage`. Must be used inside ThemeProvider; throws otherwise. Use it for theme and
 * color mode switchers.
 * @zh 读取与切换当前主题的 hook。返回 ThemeContextValue：解析后的 `theme`、实际生效的明暗模式 `mode` 与偏好
 * `colorMode`、`viewerStage`、编译出的 `cssVars`，以及设置函数 `setColorMode`、`setViewerStage`。必须在
 * ThemeProvider 之内使用，否则抛出错误。用于主题与明暗模式的切换控件。
 * @group Theme
 */
export function useTheme(): ThemeContextValue {
  const base = useContext(ThemeBaseContext)
  const cssVars = useContext(CssVarsContext)
  const viewer = useContext(ViewerStageContext)
  // 合成的对象只在其中某个上下文变化时换新
  const value = useMemo<ThemeContextValue | null>(
    () =>
      base === null || cssVars === null || viewer === null
        ? null
        : {
            theme: base.theme,
            mode: base.theme.mode,
            colorMode: base.colorMode,
            viewerStage: viewer.stage,
            cssVars,
            setColorMode: base.setColorMode,
            setViewerStage: viewer.setStage,
          },
    [base, cssVars, viewer],
  )
  if (!value) throw new Error('useTheme must be used inside <ThemeProvider>')
  return value
}
