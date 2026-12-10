/**
 * 液态玻璃皮肤。
 *
 * 在 Chromium 中，浮在内容之上的表面是通透的折射玻璃：浮层、对话框、中性按钮、输入框、选中块（含 Nav 的滑动选中块）
 * 与开关圆点。它们几乎不模糊、底色很淡，背后的内容清楚可见，边缘把玻璃外侧的内容折射进来，沿形状有随光照方向变化
 * 的高光（见 refraction.ts）。卡片与轨道是半透明的层，不加背景滤镜：Chromium 中带背景滤镜的元素会挡住它里面的玻璃
 * 看到页面（背景根），卡片里的按钮、轨道里的选中块要透过它们折射页面。画布保持默认的干净底色（使用方可以用
 * `surface-canvas-bg` 换成自己的背景）。主按钮保持实心色（文字对比度）。
 *
 * 其他引擎（WebKit、Firefox）没有折射：这些表面退回毛玻璃（令牌里的取值），卡片与轨道同样不加背景滤镜。系统开启
 * “减少透明度”时，所有表面的底色与背景滤镜回到默认外观，只保留高光阴影。
 */
import type { SkinDefinition } from '../../theme/skin.ts'
import type { SurfaceRole } from '../../theme/surfaces.ts'
import { SURFACE_KINDS, surfaceSelector } from '../../theme/surfaces.ts'
import {
  BLUR_VAR,
  GLASS_ATTR,
  REFRACTING_ROLES,
  REFRACTION_VAR,
  startRefraction,
} from './refraction.ts'

const ID = 'liquid-glass'

/**
 * 阴影只有柔和的投影，不加白色的内描边或顶边亮线：玻璃的边缘由折射与随形状的高光（refraction.ts）表现，一圈均匀
 * 的白边会让它看起来像描了边的塑料。
 */
const softShadow = (...layers: string[]) => layers.join(', ')

/** 轨道里的选中块与开关圆点：投影小而贴近。 */
const lightThumbShadow = softShadow(
  '0 1px 2px oklch(20% 0.01 263 / 0.12)',
  '0 3px 8px -3px oklch(20% 0.01 263 / 0.18)',
)

/** 折射玻璃的各个底色状态对应的令牌名：`glass-<角色>-tint`、`glass-<角色>-hover-tint` 等。 */
const tintToken = (role: SurfaceRole, kind: string) =>
  `--vl-glass-${role}-${kind === 'bg' ? 'tint' : kind.replace(/-bg$/, '-tint')}`

/** 选中某个角色的表面：表面可能在作用域之内，也可能是作用域根自身（嵌套 ThemeProvider 的弹层）。 */
const scoped = (role: SurfaceRole, suffix = '') => {
  const s = surfaceSelector(role)
  return `:is(${s})${suffix}, :scope:is(${s})${suffix}`
}

/** 折射玻璃：底色的各个状态换成通透的取值，背景滤镜接入折射。 */
const refractionRules = REFRACTING_ROLES.map((role) => {
  const tints = SURFACE_KINDS[role]
    .filter((kind) => kind.endsWith('bg'))
    .map((kind) => `--vl-surface-${role}-${kind}: var(${tintToken(role, kind)});`)
    .join(' ')
  return `${scoped(role, `[${GLASS_ATTR}]`)} { ${tints} --vl-surface-${role}-backdrop: var(${REFRACTION_VAR}) var(--vl-glass-boost); }`
}).join('\n  ')

/** 运行时生成滤镜时读取的模糊程度：不论是否已经接入折射都要先有（运行时第一次生成滤镜时就读取）。 */
const blurRules = REFRACTING_ROLES.map(
  (role) => `${scoped(role)} { ${BLUR_VAR}: var(--vl-glass-${role}-blur, 0); }`,
).join('\n')

/** 减少透明度：全部表面的底色与背景滤镜重置为 initial（回到默认外观），高光阴影保留。 */
const opaqueRules = (Object.keys(SURFACE_KINDS) as SurfaceRole[])
  .flatMap((role) =>
    SURFACE_KINDS[role]
      .filter((kind) => kind.endsWith('bg') || kind === 'backdrop')
      .map((kind) => `--vl-surface-${role}-${kind}: initial;`),
  )
  .join(' ')

const css = `
${blurRules}
@media (prefers-reduced-transparency: no-preference) {
  ${refractionRules}
}
@media (prefers-reduced-transparency: reduce) {
  :scope { ${opaqueRules} }
}
`

/**
 * The liquid glass skin. In Chromium, the surfaces that float above the content are clear glass that refracts what
 * is behind it: menus, popovers, Select / DatePicker dropdowns, messages, dialogs, drawers, neutral buttons, inputs,
 * selection thumbs (including the sliding indicator of Nav) and switch knobs. They are barely blurred and lightly
 * tinted, bend the content beyond their edges into their rim, and carry a highlight that follows their shape and
 * the light, without an outline. Cards and the tracks of Segmented, radio buttons and Switch are translucent
 * layers, primary buttons keep their solid color, and the canvas stays clean (set `surface-canvas-bg` for a
 * backdrop of your own). Corners are larger (`radius-lg` 16 px, `radius-xl` 20 px, `radius-2xl` 28 px).
 *
 * The refraction needs Chromium (Chrome, Edge, WebView2, Electron): other engines, such as WebKitGTK and Safari,
 * do not render SVG filters in `backdrop-filter`, so there the glass falls back to frosted glass. With "reduce
 * transparency" turned on in the operating system, the surfaces return to their default backgrounds.
 * @zh 液态玻璃皮肤。在 Chromium 中，浮在内容之上的表面是通透的折射玻璃：菜单、气泡卡片、Select 与 DatePicker 的
 * 下拉面板、消息条、对话框、抽屉、中性按钮、输入框、选中块（包括 Nav 的滑动选中块）与开关圆点。它们几乎不模糊、
 * 底色很淡，把边缘之外的内容折射进玻璃的边沿，并带着随形状与光照变化的高光，没有描边。卡片以及 Segmented、按钮式
 * 单选、Switch 的轨道是半透明的层，主按钮保持实心色，画布保持干净（要用自己的背景时设置 `surface-canvas-bg`）。
 * 圆角更大（`radius-lg` 16px、`radius-xl` 20px、`radius-2xl` 28px）。
 *
 * 折射需要 Chromium（Chrome、Edge、WebView2、Electron）：WebKitGTK、Safari 等其他引擎不渲染 `backdrop-filter` 中的
 * SVG 滤镜，玻璃在那里退回毛玻璃。操作系统开启“减少透明度”时，表面回到默认的底色。
 * @group Theme
 */
export const liquidGlassSkin: SkinDefinition = {
  id: ID,
  tokens: {
    'radius-lg': '16px',
    'radius-xl': '20px',
    'radius-2xl': '28px',
    // 折射玻璃的模糊程度（px）：只模糊一点点，背后的内容保持清楚
    'glass-floating-blur': '2.5',
    'glass-dialog-blur': '3.5',
    'glass-control-blur': '0.6',
    'glass-field-blur': '1.2',
    'glass-thumb-blur': '0.6',
    'glass-knob-blur': '0',
    // 卡片与轨道不加背景滤镜（见文件开头）
    'surface-card-backdrop': 'none',
    'surface-track-backdrop': 'none',
    // 液态的运动：选中块滑动时前沿沿轻快的回弹弹簧先到，后沿沿平滑弹簧慢一些跟上，中途拉长、落定时收拢；
    // 开关圆点按下时向轨道中间拉宽；玻璃按钮按下时轻微放大。时长都由弹簧令牌换算，“减少动态效果”时为 0
    'surface-thumb-lead-duration': 'calc(var(--vl-motion-duration-spring-bounce) * 0.8)',
    'surface-thumb-lead-ease': 'var(--vl-motion-ease-spring-bounce)',
    'surface-thumb-trail-duration': 'calc(var(--vl-motion-duration-spring) * 1.4)',
    'surface-thumb-trail-ease': 'var(--vl-motion-ease-spring)',
    'surface-knob-press-stretch': '6px',
    'surface-control-press-scale': '1.04',
    'surface-prominent-press-scale': '1.03',
  },
  light: {
    // 没有折射时（其他引擎）的毛玻璃
    'surface-card-bg': 'oklch(100% 0 0 / 0.5)',
    'surface-card-shadow': softShadow('0 16px 40px -16px oklch(20% 0.01 263 / 0.16)'),
    'surface-floating-bg': 'oklch(100% 0 0 / 0.58)',
    'surface-floating-shadow': softShadow(
      '0 2px 6px oklch(20% 0.01 263 / 0.06), 0 24px 56px -16px oklch(20% 0.01 263 / 0.26)',
    ),
    'surface-floating-backdrop': 'blur(18px) saturate(180%)',
    'surface-dialog-bg': 'oklch(100% 0 0 / 0.64)',
    'surface-dialog-shadow': softShadow(
      '0 4px 12px oklch(20% 0.01 263 / 0.08), 0 40px 80px -24px oklch(20% 0.01 263 / 0.32)',
    ),
    'surface-dialog-backdrop': 'blur(24px) saturate(170%)',
    'color-mask': 'oklch(20% 0.01 263 / 0.14)',
    'surface-control-bg': 'oklch(100% 0 0 / 0.55)',
    'surface-control-hover-bg': 'oklch(100% 0 0 / 0.72)',
    'surface-control-active-bg': 'oklch(100% 0 0 / 0.42)',
    'surface-control-shadow': softShadow(
      '0 1px 2px oklch(20% 0.01 263 / 0.06), 0 4px 12px -4px oklch(20% 0.01 263 / 0.14)',
    ),
    'surface-control-backdrop': 'blur(10px) saturate(180%)',
    'surface-prominent-shadow': softShadow(
      '0 1px 2px oklch(20% 0.01 263 / 0.1)',
      '0 6px 16px -6px oklch(20% 0.01 263 / 0.3)',
    ),
    'surface-prominent-active-shadow': 'inset 0 1px 3px oklch(0% 0 0 / 0.2)',
    'surface-field-bg': 'oklch(100% 0 0 / 0.42)',
    'surface-field-hover-bg': 'oklch(100% 0 0 / 0.58)',
    'surface-field-focus-bg': 'oklch(100% 0 0 / 0.88)',
    'surface-field-shadow': 'inset 0 1px 2px oklch(20% 0.01 263 / 0.08)',
    'surface-field-backdrop': 'blur(10px) saturate(170%)',
    'surface-track-bg': 'oklch(20% 0.01 263 / 0.07)',
    'surface-track-shadow': 'inset 0 1px 2px oklch(20% 0.01 263 / 0.1)',
    'surface-thumb-bg': 'oklch(100% 0 0 / 0.82)',
    'surface-thumb-shadow': lightThumbShadow,
    'surface-thumb-backdrop': 'blur(6px) saturate(180%)',
    'surface-knob-bg': 'oklch(100% 0 0 / 0.94)',
    'surface-knob-shadow': lightThumbShadow,
    // Chromium 中的折射玻璃：很淡的底色，折射之后提高饱和度与亮度
    'glass-boost': 'saturate(130%) brightness(1.03)',
    // 高光强度：浅色背景上白色高光不显眼，可以完整；深色背景上很亮，要弱很多
    'glass-specular': '0.9',
    'glass-floating-tint': 'oklch(100% 0 0 / 0.22)',
    'glass-dialog-tint': 'oklch(100% 0 0 / 0.28)',
    'glass-control-tint': 'oklch(100% 0 0 / 0.16)',
    'glass-control-hover-tint': 'oklch(100% 0 0 / 0.3)',
    'glass-control-active-tint': 'oklch(100% 0 0 / 0.08)',
    'glass-field-tint': 'oklch(100% 0 0 / 0.22)',
    'glass-field-hover-tint': 'oklch(100% 0 0 / 0.34)',
    'glass-field-focus-tint': 'oklch(100% 0 0 / 0.72)',
    'glass-thumb-tint': 'oklch(100% 0 0 / 0.42)',
    'glass-knob-tint': 'oklch(100% 0 0 / 0.86)',
  },
  dark: {
    'surface-card-bg': 'oklch(26% 0.01 263 / 0.5)',
    'surface-card-shadow': softShadow('0 16px 40px -16px oklch(0% 0 0 / 0.5)'),
    'surface-floating-bg': 'oklch(28% 0.01 263 / 0.62)',
    'surface-floating-shadow': softShadow(
      '0 2px 6px oklch(0% 0 0 / 0.3), 0 24px 56px -16px oklch(0% 0 0 / 0.6)',
    ),
    'surface-floating-backdrop': 'blur(18px) saturate(170%)',
    'surface-dialog-bg': 'oklch(26% 0.01 263 / 0.68)',
    'surface-dialog-shadow': softShadow(
      '0 4px 12px oklch(0% 0 0 / 0.3), 0 40px 80px -24px oklch(0% 0 0 / 0.7)',
    ),
    'surface-dialog-backdrop': 'blur(24px) saturate(160%)',
    'color-mask': 'oklch(0% 0 0 / 0.34)',
    'surface-control-bg': 'oklch(100% 0 0 / 0.09)',
    'surface-control-hover-bg': 'oklch(100% 0 0 / 0.14)',
    'surface-control-active-bg': 'oklch(100% 0 0 / 0.06)',
    'surface-control-shadow': softShadow('0 4px 12px -4px oklch(0% 0 0 / 0.5)'),
    'surface-control-backdrop': 'blur(10px) saturate(170%)',
    'surface-prominent-shadow': softShadow('0 6px 16px -6px oklch(0% 0 0 / 0.6)'),
    'surface-prominent-active-shadow': 'inset 0 1px 3px oklch(0% 0 0 / 0.35)',
    'surface-field-bg': 'oklch(100% 0 0 / 0.06)',
    'surface-field-hover-bg': 'oklch(100% 0 0 / 0.09)',
    'surface-field-focus-bg': 'oklch(24% 0.01 263 / 0.88)',
    'surface-field-shadow': 'inset 0 1px 2px oklch(0% 0 0 / 0.3)',
    'surface-field-backdrop': 'blur(10px) saturate(160%)',
    'surface-track-bg': 'oklch(100% 0 0 / 0.08)',
    'surface-track-shadow': 'inset 0 1px 2px oklch(0% 0 0 / 0.35)',
    'surface-thumb-bg': 'oklch(100% 0 0 / 0.16)',
    'surface-thumb-shadow': '0 1px 3px oklch(0% 0 0 / 0.4)',
    'surface-thumb-backdrop': 'blur(6px) saturate(170%)',
    'surface-knob-bg': 'oklch(100% 0 0 / 0.94)',
    'surface-knob-shadow': softShadow(
      '0 1px 2px oklch(0% 0 0 / 0.35)',
      '0 2px 6px -2px oklch(0% 0 0 / 0.4)',
    ),
    'glass-boost': 'saturate(125%) brightness(0.97)',
    'glass-specular': '0.28',
    'glass-floating-tint': 'oklch(24% 0.01 263 / 0.3)',
    'glass-dialog-tint': 'oklch(22% 0.01 263 / 0.36)',
    'glass-control-tint': 'oklch(100% 0 0 / 0.06)',
    'glass-control-hover-tint': 'oklch(100% 0 0 / 0.11)',
    'glass-control-active-tint': 'oklch(100% 0 0 / 0.03)',
    'glass-field-tint': 'oklch(100% 0 0 / 0.04)',
    'glass-field-hover-tint': 'oklch(100% 0 0 / 0.07)',
    'glass-field-focus-tint': 'oklch(22% 0.01 263 / 0.7)',
    'glass-thumb-tint': 'oklch(100% 0 0 / 0.12)',
    'glass-knob-tint': 'oklch(100% 0 0 / 0.9)',
  },
  css,
  setup: () => startRefraction(ID),
}
