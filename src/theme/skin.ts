/**
 * 皮肤：叠加在主题之上的材质层（如液态玻璃）。主题管颜色与尺寸，皮肤管表面的材质、高光与圆角，两者可以自由组合。
 *
 * 皮肤只通过核心的扩展点生效：
 * - 令牌：并入解析后主题的令牌覆盖（两种明暗模式各自叠加），包括表面角色令牌 `--vl-surface-<角色>-*`
 *   （组件样式读取它们，未设置时回退到默认外观，见 theme/surfaces.ts）；
 * - CSS：注入级联层 `vellum-skin`，排在 `vellum` 之后；组件样式模块不在级联层里，皮肤改不了组件的声明，只能设置
 *   自定义属性或给组件没有声明的属性赋值；
 * - 运行时：`setup` 在第一个使用该皮肤的 ThemeProvider 挂载后调用，最后一个卸载时调用它返回的清理函数。
 * 同一个 `id` 的皮肤共用一份 CSS 与运行时（按 `id` 引用计数）。
 */
import type { Theme } from './compile.ts'

/**
 * A skin: a material layer on top of the theme, such as `liquidGlassSkin` from `vellum-ui/skins`. The theme decides
 * colors and sizes; the skin decides the material of the surfaces (translucency, highlights, backdrop filters) and
 * may adjust radii. Pass it to ThemeProvider's `skin`. A skin works through the extension points of the library:
 * tokens (including the surface tokens `--vl-surface-<role>-bg`, `-shadow` and `-backdrop`, which the components
 * read and which are unset by default), CSS in the cascade layer `vellum-skin`, and an optional runtime. See the
 * skins guide for writing your own.
 * @zh 皮肤：叠加在主题之上的材质层，如 `vellum-ui/skins` 中的 `liquidGlassSkin`。主题决定颜色与尺寸；皮肤决定表面的
 * 材质（半透明、高光、背景滤镜），也可以调整圆角。传给 ThemeProvider 的 `skin`。皮肤通过组件库的扩展点生效：令牌
 * （包括表面令牌 `--vl-surface-<角色>-bg`、`-shadow`、`-backdrop`，组件读取它们，默认不设置）、级联层
 * `vellum-skin` 中的 CSS，以及可选的运行时。自己编写皮肤见皮肤指南。
 * @group Theme
 */
export interface SkinDefinition {
  /**
   * Skin ID, such as `liquid-glass`; written to `data-vl-skin` on `<html>` (on the scope wrapper and overlays of a
   * nested ThemeProvider). Skins with the same ID share their CSS and runtime.
   * @zh 皮肤 ID，如 `liquid-glass`；写到 `<html>` 的 `data-vl-skin` 上（嵌套的 ThemeProvider 写到局部作用域容器与
   * 弹层上）。同一 ID 的皮肤共用 CSS 与运行时。
   */
  readonly id: string
  /**
   * Tokens for both color modes, by name without the `--vl-` prefix (such as `surface-floating-bg` or
   * `radius-lg`). They are applied on top of the theme, including its own `tokens`; component tokens are not
   * affected.
   * @zh 两种明暗模式共用的令牌，键是不含 `--vl-` 前缀的名称（如 `surface-floating-bg`、`radius-lg`）。叠加在主题之上，
   * 包括主题自己的 `tokens`；组件令牌不受影响。
   */
  readonly tokens?: Readonly<Record<string, string>>
  /**
   * Tokens for light mode only; applied after `tokens`.
   * @zh 只用于浅色模式的令牌；在 `tokens` 之后叠加。
   */
  readonly light?: Readonly<Record<string, string>>
  /**
   * Tokens for dark mode only; applied after `tokens`.
   * @zh 只用于深色模式的令牌；在 `tokens` 之后叠加。
   */
  readonly dark?: Readonly<Record<string, string>>
  /**
   * CSS injected while the skin is in use, inside the cascade layer `vellum-skin` (after the library's layers,
   * before your unlayered CSS) and scoped with `@scope` to the elements inside the one that carries
   * `data-vl-skin="<id>"` (`<html>` for the root ThemeProvider), stopping at nested ThemeProviders with another
   * skin or none. Selectors match descendants of that element; use `:scope` for the element itself, such as an
   * overlay of a nested ThemeProvider. The rules cannot override the declarations of the components, whose styles
   * are not layered: they set custom properties (such as surface tokens on `[data-vl-surface]` elements) or
   * properties the components do not declare. The ID `none` is reserved.
   * @zh 皮肤使用期间注入的 CSS，放在级联层 `vellum-skin` 中（在组件库的各层之后、你不在层里的样式之前），并用
   * `@scope` 限定在带 `data-vl-skin="<ID>"` 的元素之内（根 ThemeProvider 为 `<html>`），到换成其他皮肤或关闭皮肤的
   * 嵌套 ThemeProvider 为止。选择器匹配该元素的后代；该元素自身（如嵌套 ThemeProvider 的弹层）用 `:scope` 选中。
   * 组件样式不在级联层里，这些规则改不了组件的声明：只能设置自定义属性（如在 `[data-vl-surface]` 元素上设置表面
   * 令牌），或组件没有声明的属性。ID `none` 是保留的。
   */
  readonly css?: string
  /**
   * Runtime of the skin, in the browser only: called after the first ThemeProvider that uses the skin mounts; the
   * function it returns is called after the last one unmounts. Use it for effects that CSS cannot express, such as
   * generating SVG filters for each surface.
   * @zh 皮肤的运行时，只在浏览器中运行：第一个使用该皮肤的 ThemeProvider 挂载后调用，它返回的函数在最后一个卸载后调用。
   * 用于 CSS 表达不了的效果，如为每个表面生成 SVG 滤镜。
   */
  readonly setup?: () => (() => void) | undefined
}

/** 把皮肤的令牌并入已按明暗模式解析的主题：主题的令牌覆盖在前，皮肤的 `tokens` 与当前模式的令牌在后。 */
export function applySkin(theme: Theme, skin: SkinDefinition | null | undefined): Theme {
  if (!skin) return theme
  const modeTokens = theme.mode === 'dark' ? skin.dark : skin.light
  if (skin.tokens === undefined && modeTokens === undefined) return theme
  return { ...theme, tokenOverrides: { ...theme.tokenOverrides, ...skin.tokens, ...modeTokens } }
}

/** 皮肤设置的全部令牌名（`tokens`、`light`、`dark` 的键）。 */
export function skinTokenNames(skin: SkinDefinition | null | undefined): string[] {
  if (!skin) return []
  return [
    ...new Set([
      ...Object.keys(skin.tokens ?? {}),
      ...Object.keys(skin.light ?? {}),
      ...Object.keys(skin.dark ?? {}),
    ]),
  ]
}

/**
 * 嵌套 ThemeProvider 关闭皮肤（`skin={null}`）时写在局部作用域容器与弹层上的 `data-vl-skin` 取值：作为皮肤 CSS
 * 的 `@scope` 下边界，外层皮肤的规则不进入这一部分页面。皮肤的 ID 不能用它。
 */
export const NO_SKIN_ID = 'none'

/**
 * 皮肤的 CSS 套上级联层与作用域：作用于 `data-vl-skin` 为该 ID 的元素之内，到换成其他皮肤（或关闭皮肤）的局部
 * 作用域为止。按规范，作用域根元素自身只有 `:scope` 能选中。
 */
export function wrapSkinCss(skin: SkinDefinition): string {
  const id = JSON.stringify(skin.id)
  return `@layer vellum-skin{@scope ([data-vl-skin=${id}]) to ([data-vl-skin]:not([data-vl-skin=${id}])){${skin.css ?? ''}}}`
}

/** 皮肤 CSS 所在的 `<style>` 的属性名（不用 `data-vl-skin`，避免被皮肤自己的选择器匹配）。 */
const SKIN_STYLE_ATTR = 'data-vl-skin-style'

interface ActiveSkin {
  count: number
  readonly style: HTMLStyleElement | null
}

interface RunningSkin {
  count: number
  readonly cleanup: (() => void) | undefined
}

const activeStyles = new Map<string, ActiveSkin>()
const runningSkins = new Map<string, RunningSkin>()

/**
 * 按 `id` 引用计数地注入皮肤的 CSS（放进级联层 `vellum-skin`），返回释放函数；最后一个使用者释放时移除。
 * 组件库内部使用。
 */
export function acquireSkinStyle(skin: SkinDefinition): () => void {
  const current = activeStyles.get(skin.id)
  if (current) {
    current.count++
  } else {
    let style: HTMLStyleElement | null = null
    if (skin.css) {
      style = document.createElement('style')
      style.setAttribute(SKIN_STYLE_ATTR, skin.id)
      style.textContent = wrapSkinCss(skin)
      document.head.appendChild(style)
    }
    activeStyles.set(skin.id, { count: 1, style })
  }
  let released = false
  return () => {
    if (released) return
    released = true
    const entry = activeStyles.get(skin.id)
    if (!entry) return
    entry.count--
    if (entry.count > 0) return
    entry.style?.remove()
    activeStyles.delete(skin.id)
  }
}

/** 按 `id` 引用计数地启动皮肤的运行时，返回释放函数；最后一个使用者释放时调用运行时的清理函数。组件库内部使用。 */
export function acquireSkinRuntime(skin: SkinDefinition): () => void {
  const current = runningSkins.get(skin.id)
  if (current) current.count++
  else runningSkins.set(skin.id, { count: 1, cleanup: skin.setup?.() ?? undefined })
  let released = false
  return () => {
    if (released) return
    released = true
    const entry = runningSkins.get(skin.id)
    if (!entry) return
    entry.count--
    if (entry.count > 0) return
    runningSkins.delete(skin.id)
    entry.cleanup?.()
  }
}
