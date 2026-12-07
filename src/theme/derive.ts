/**
 * 派生颜色（组件库内部，不从入口导出）：由一种明暗模式的语义颜色算出的状态色、状态层、填充、光环、遮罩与链接色，
 * 唯一的一份取值。compile.ts 把它们写成 CSS 变量（formatOklch），antd.ts 把它们转成 antd 主题的十六进制（toHex）或
 * 引用对应的 CSS 变量；两处都不再自己计算颜色。
 */
import type { Oklch } from '../tokens/oklch.ts'
import { contrastRatio, oklch } from '../tokens/oklch.ts'
import type { ColorMode, SemanticColors } from '../tokens/semantic.ts'

/** 内部使用：由基础色派生的交互状态色。 */
export interface StateColors {
  readonly base: Oklch
  readonly hover: Oklch
  readonly active: Oklch
  readonly disabled: Oklch
  readonly subtle: Oklch
}

const clamp = (v: number, min: number, max: number) =>
  Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : v === Number.POSITIVE_INFINITY ? max : min

/** 组件库内部：由基础色派生悬停、按下、禁用与浅底色，不从入口导出。 */
export function deriveStates(base: Oklch, mode: ColorMode): StateColors {
  const dir = mode === 'light' ? 1 : -1
  const l = clamp(base.l, 0, 1)
  const c = clamp(base.c, 0, 0.4)
  const h = Number.isFinite(base.h) ? base.h : 0
  const alpha = base.alpha === undefined ? undefined : clamp(base.alpha, 0, 1)
  const shift = (dl: number, cScale = 1): Oklch =>
    oklch(clamp(l + dl, 0, 1), clamp(c * cScale, 0, 0.4), h, alpha)
  return {
    base,
    hover: shift(0.06 * dir),
    active: shift(-0.08 * dir),
    disabled: oklch(l, clamp(c * 0.3, 0, 0.4), h, 0.45),
    subtle: oklch(mode === 'light' ? 0.95 : 0.3, clamp(c * 0.25, 0, 0.4), h),
  }
}

/**
 * 有浅底（`-subtle`）的颜色：强调色与状态色。悬停、按下不派生单独的颜色，组件用共用的状态层（data-vl-state）。
 */
export const SUBTLE_COLORS = [
  'accent',
  'danger',
  'warning',
  'success',
  'info',
] as const satisfies readonly (keyof SemanticColors)[]

/** 另有作为文字使用的颜色（`-text`）的状态色。 */
export const STATUS_COLORS = ['danger', 'warning', 'success', 'info'] as const

export type SubtleColor = (typeof SUBTLE_COLORS)[number]
export type StatusColor = (typeof STATUS_COLORS)[number]

/** 由一种明暗模式的语义颜色派生的全部颜色，见 deriveColors。 */
export interface DerivedColors {
  /** 强调色与状态色的浅底（deriveStates 的 subtle）：CSS 变量 `color-<色>-subtle` */
  readonly subtle: Readonly<Record<SubtleColor, Oklch>>
  /** 状态色作为文字使用时的颜色：在表面、画布与该状态的浅底上都达到 WCAG AA。CSS 变量 `color-<色>-text` */
  readonly text: Readonly<Record<StatusColor, Oklch>>
  /** 状态层的透明度：悬停、按下（CSS 变量 `state-*-opacity`，data-vl-state 的状态层用它叠加内容色） */
  readonly stateOpacity: { readonly hover: number; readonly press: number }
  /** 状态层的颜色：正文色按上面的透明度叠加（`color-fill-hover`、`color-fill-active`，antd 的 fill 与菜单、选项悬停） */
  readonly fillHover: Oklch
  readonly fillActive: Oklch
  /** 选中：强调色浅底，配 accent-text 文字（`color-fill-selected`，antd 的选中项底色） */
  readonly fillSelected: Oklch
  /** 最浅一档的中性填充（只有 antd 的 colorFillQuaternary 用） */
  readonly fillFaint: Oklch
  /** 次要按钮的半透明中性底色，见 controlFill；对应 CSS 变量 `color-fill-control*` */
  readonly controlFill: {
    readonly rest: Oklch
    readonly hover: Oklch
    readonly active: Oklch
    readonly disabled: Oklch
  }
  /** 输入类控件的底色，见 fieldFill；disabled 只有 antd 的 colorBgContainerDisabled 用 */
  readonly fieldFill: { readonly rest: Oklch; readonly hover: Oklch; readonly disabled: Oklch }
  /** 输入类控件聚焦时的底色：浅色为表面色、深色为浮层色（`color-fill-field-active`） */
  readonly fieldActive: Oklch
  /** 描边式控件悬停时的描边色，见 borderStrongHover */
  readonly borderStrongHover: Oklch
  /** 滚动条滑块：静止与悬停 */
  readonly scrollbar: { readonly rest: Oklch; readonly hover: Oklch }
  /** 键盘焦点环（实色强调色）与输入框聚焦时外圈的半透明光环 */
  readonly focusRing: Oklch
  readonly focusHalo: Oklch
  /**
   * 错误、警告状态的输入框聚焦时的光环：填充式（base.css）与描边式（antd.ts）共用同一份取值
   * （`color-status-halo-danger`、`color-status-halo-warning`）。
   */
  readonly statusHalo: { readonly danger: Oklch; readonly warning: Oklch }
  /** 文字链接（LinkButton、Markdown 与 antd 的链接）的悬停与按下：浅色模式加深、深色模式提亮，都是「更醒目」 */
  readonly accentTextHover: Oklch
  readonly accentTextActive: Oklch
  /** 危险色调的文字链接的悬停 */
  readonly dangerTextHover: Oklch
  /** 主按钮等强调色实心底的悬停与按下（由 deriveStates 统一派生） */
  readonly primaryHover: Oklch
  readonly primaryActive: Oklch
  /** 对话框与抽屉的遮罩：带一点正文色色相的半透明暗色，比 antd 默认的 45% 纯黑轻，页面仍然可辨（`color-mask`） */
  readonly mask: Oklch
  /** 提示气泡的底色：两种模式下都是深底浅字，和页面内容明显区分（`color-tooltip-bg` 与 Slider 内部 Tooltip 共用） */
  readonly tooltipBg: Oklch
  /** 第四级文字（只有 antd 的 colorTextQuaternary 用） */
  readonly textQuaternary: Oklch
  /** 开关轨道悬停时的颜色（未选中的轨道是 fillStrong；只有 antd 的 Switch 用） */
  readonly switchTrackHover: Oklch
  /** 滑块轨道与选中段悬停时的颜色（`color-slider-rail-hover`、`color-slider-track-hover`） */
  readonly sliderRailHover: Oklch
  readonly sliderTrackHover: Oklch
}

const clampL = (l: number) => Math.min(1, Math.max(0, l))
const withAlpha = (c: Oklch, alpha: number): Oklch => ({ ...c, alpha })
/** 只调亮度，彩度、色相与透明度不变 */
const shiftL = (c: Oklch, dl: number): Oklch => ({ ...c, l: clampL(c.l + dl) })

/**
 * 次要按钮（中性填充的 Button、soft 的 IconButton）的底色，静止、悬停、按下三档：正文色的半透明叠加。叠在画布、卡片
 * 与浮层上都比底色深（浅色模式）或亮（深色模式）一档；实色的中性填充在深色的浮层上（对话框、抽屉，L 0.235）与按钮
 * 底色（L 0.245）几乎没有差别，按钮像是没有底色。
 */
function controlFill(
  textPrimary: Oklch,
  mode: ColorMode,
  state: 'rest' | 'hover' | 'active',
): Oklch {
  const alpha =
    mode === 'dark'
      ? { rest: 0.08, hover: 0.12, active: 0.16 }
      : { rest: 0.065, hover: 0.095, active: 0.125 }
  return withAlpha(textPrimary, alpha[state])
}

/**
 * 输入类控件（输入框、选择器、日期）的底色，静止与悬停两档：正文色的半透明叠加，比次要按钮的底色（controlFill）浅
 * 一档。输入框不描边，是表面上的一道「凹槽」（另有一层极淡的内阴影，见 base.css），与凸起的按钮区分。
 */
function fieldFill(textPrimary: Oklch, mode: ColorMode, state: 'rest' | 'hover'): Oklch {
  const alpha = mode === 'dark' ? { rest: 0.06, hover: 0.09 } : { rest: 0.04, hover: 0.065 }
  return withAlpha(textPrimary, alpha[state])
}

/**
 * 作为文字使用的状态色：沿亮度方向调整，直到在表面、画布与该状态的浅底色上都达到 WCAG AA（4.5:1）。
 * 浅色主题中黄、绿等高亮度状态色直接当文字太浅，这里自动加深；深色主题反之提亮。
 */
function readable(color: Oklch, backgrounds: Oklch[], mode: ColorMode): Oklch {
  const step = mode === 'light' ? -0.01 : 0.01
  let c = color
  for (let i = 0; i < 60; i++) {
    if (Math.min(...backgrounds.map((b) => contrastRatio(c, b))) >= 4.6) return c
    c = { ...c, l: clampL(c.l + step) }
  }
  return c
}

/**
 * 派生一种明暗模式的全部颜色（见 DerivedColors）。`colors` 是该模式的语义颜色。纯函数，返回新对象。
 */
export function deriveColors(colors: SemanticColors, mode: ColorMode): DerivedColors {
  const dark = mode === 'dark'
  const ink = colors.textPrimary
  const subtle = Object.fromEntries(
    SUBTLE_COLORS.map((key) => [key, deriveStates(colors[key], mode).subtle]),
  ) as Record<SubtleColor, Oklch>
  const text = Object.fromEntries(
    STATUS_COLORS.map((key) => [
      key,
      readable(colors[key], [colors.bgSurface, colors.bgCanvas, subtle[key]], mode),
    ]),
  ) as Record<StatusColor, Oklch>
  const stateOpacity = { hover: dark ? 0.08 : 0.06, press: dark ? 0.12 : 0.1 }
  // 文字链接的悬停步长：浅色模式加深、深色模式提亮；按下是它的 1.6 倍
  const linkStep = dark ? 0.06 : -0.07
  const accentFillStates = deriveStates(colors.accentFill, mode)
  // 半透明描边按透明度 ×1.8 加深；接近不透明的自定义描边改为沿亮度方向增强对比
  const borderStrongAlpha = colors.borderStrong.alpha ?? 1
  const borderStrongHover =
    borderStrongAlpha >= 0.99
      ? shiftL(colors.borderStrong, dark ? 0.08 : -0.08)
      : withAlpha(colors.borderStrong, Math.min(1, borderStrongAlpha * 1.8))
  return {
    subtle,
    text,
    stateOpacity,
    fillHover: withAlpha(ink, stateOpacity.hover),
    fillActive: withAlpha(ink, stateOpacity.press),
    fillSelected: withAlpha(colors.accent, dark ? 0.18 : 0.1),
    fillFaint: withAlpha(ink, dark ? 0.04 : 0.03),
    controlFill: {
      rest: controlFill(ink, mode, 'rest'),
      hover: controlFill(ink, mode, 'hover'),
      active: controlFill(ink, mode, 'active'),
      // 禁用：比静止时更浅的底色，配禁用文字色
      disabled: withAlpha(ink, dark ? 0.05 : 0.04),
    },
    fieldFill: {
      rest: fieldFill(ink, mode, 'rest'),
      hover: fieldFill(ink, mode, 'hover'),
      // 禁用：比静止时明显更浅（静止 4% / 深色 6%）。两者只差一点时，空的禁用输入框与可用的看不出区别
      disabled: withAlpha(ink, dark ? 0.03 : 0.02),
    },
    fieldActive: dark ? colors.bgElevated : colors.bgSurface,
    borderStrongHover,
    // 比分隔线明显得多，横向滚动条一眼可见；悬停时加深
    scrollbar: {
      rest: withAlpha(ink, dark ? 0.3 : 0.26),
      hover: withAlpha(ink, dark ? 0.48 : 0.44),
    },
    focusRing: colors.accent,
    focusHalo: withAlpha(colors.accent, dark ? 0.26 : 0.16),
    statusHalo: { danger: withAlpha(colors.danger, 0.2), warning: withAlpha(colors.warning, 0.22) },
    accentTextHover: shiftL(colors.accentText, linkStep),
    accentTextActive: shiftL(colors.accentText, linkStep * 1.6),
    dangerTextHover: shiftL(text.danger, linkStep),
    primaryHover: accentFillStates.hover,
    primaryActive: accentFillStates.active,
    mask: dark ? oklch(0.1, 0.01, ink.h, 0.6) : oklch(0.2, 0.02, ink.h, 0.32),
    tooltipBg: dark ? oklch(0.32, 0.01, ink.h) : oklch(0.24, 0.012, ink.h),
    textQuaternary: withAlpha(colors.textTertiary, 0.7),
    switchTrackHover: shiftL(colors.fillStrong, dark ? 0.05 : -0.05),
    sliderRailHover: shiftL(colors.fillStrong, dark ? 0.03 : -0.025),
    sliderTrackHover: shiftL(colors.accent, dark ? 0.04 : -0.04),
  }
}
