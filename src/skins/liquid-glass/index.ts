/**
 * 液态玻璃皮肤：浮层与对话框是带折射的玻璃（Chromium），卡片是毛玻璃，画布是跟随强调色的柔和极光渐变，让玻璃
 * 有东西可以折射。其他引擎（WebKit、Firefox）没有折射，浮层与对话框退回毛玻璃；系统开启“减少透明度”时全部表面
 * 不透明。
 *
 * 材质分层参照液态玻璃的原则：玻璃属于浮在内容之上的功能层（菜单、气泡卡片、消息条、对话框、抽屉），内容层的卡片
 * 不做折射，只用半透明的毛玻璃与画布区分。边缘的高光用内阴影（不是描边）：顶边一道亮线、四周一圈很淡的光。
 */
import type { SkinDefinition } from '../../theme/skin.ts'
import { surfaceSelector } from '../../theme/surfaces.ts'
import { GLASS_ATTR, REFRACTION_VAR, startRefraction } from './refraction.ts'

const ID = 'liquid-glass'

/** 浅色的阴影与高光。 */
const lightShadow = (drop: string) =>
  [
    'inset 0 1px 0 oklch(100% 0 0 / 0.85)',
    'inset 0 0 0 1px oklch(100% 0 0 / 0.42)',
    'inset 0 -1px 1px oklch(100% 0 0 / 0.22)',
    drop,
  ].join(', ')

/** 深色的阴影与高光：高光更淡，投影更深。 */
const darkShadow = (drop: string) =>
  [
    'inset 0 1px 0 oklch(100% 0 0 / 0.14)',
    'inset 0 0 0 1px oklch(100% 0 0 / 0.055)',
    'inset 0 -1px 1px oklch(100% 0 0 / 0.05)',
    drop,
  ].join(', ')

/** 极光画布：三团跟随强调色色相（及其两侧 ±70°）的柔光，铺在原来的画布色上。 */
const aurora = (lightness: number, chroma: number, alpha: number) =>
  [
    `radial-gradient(56rem 40rem at 10% -10%, oklch(from var(--vl-color-accent) ${lightness} ${chroma} h / ${alpha}), transparent 72%)`,
    `radial-gradient(48rem 36rem at 100% 0%, oklch(from var(--vl-color-accent) ${lightness} ${chroma} calc(h + 70) / ${alpha * 0.8}), transparent 70%)`,
    `radial-gradient(60rem 44rem at 55% 110%, oklch(from var(--vl-color-accent) ${lightness} ${chroma * 0.9} calc(h - 70) / ${alpha * 0.85}), transparent 72%)`,
    'var(--vl-color-bg-canvas)',
  ].join(', ')

const floating = surfaceSelector('floating')
const dialog = surfaceSelector('dialog')
const glass = `[${GLASS_ATTR}]`

/** 带折射的表面：根据作用域，表面可能是作用域的后代，也可能是作用域根自身（嵌套 ThemeProvider 的弹层）。 */
const refracting = (selector: string) => `:is(${selector})${glass}, :scope:is(${selector})${glass}`

/** 控件的半透明底色与背景滤镜：减少透明度时重置为 initial，控件回到默认的不透明外观（高光阴影保留）。 */
const CONTROL_TRANSLUCENCY = [
  'control-bg',
  'control-hover-bg',
  'control-active-bg',
  'control-backdrop',
  'field-bg',
  'field-hover-bg',
  'field-focus-bg',
  'field-backdrop',
  'track-bg',
  'track-backdrop',
  'thumb-bg',
  'thumb-backdrop',
  'knob-bg',
  'knob-backdrop',
]

/** 轨道里的选中块与开关圆点：高光更亮，投影小而贴近，不溢出轨道太多。 */
const lightThumbShadow = [
  'inset 0 1px 0 oklch(100% 0 0 / 1)',
  'inset 0 0 0 1px oklch(100% 0 0 / 0.55)',
  '0 1px 2px oklch(20% 0.01 263 / 0.12)',
  '0 2px 6px -2px oklch(20% 0.01 263 / 0.16)',
].join(', ')

const css = `
@media (prefers-reduced-transparency: no-preference) {
  ${refracting(floating)} {
    --vl-surface-floating-bg: var(--vl-glass-floating-tint);
    --vl-surface-floating-backdrop: var(${REFRACTION_VAR}) saturate(180%) brightness(1.04);
  }
  ${refracting(dialog)} {
    --vl-surface-dialog-bg: var(--vl-glass-dialog-tint);
    --vl-surface-dialog-backdrop: var(${REFRACTION_VAR}) saturate(180%) brightness(1.04);
  }
}
@media (prefers-reduced-transparency: reduce) {
  :scope {
    --vl-surface-canvas-bg: var(--vl-color-bg-canvas);
    --vl-surface-card-bg: var(--vl-color-bg-surface);
    --vl-surface-card-backdrop: none;
    --vl-surface-floating-bg: var(--vl-color-bg-elevated);
    --vl-surface-floating-backdrop: none;
    --vl-surface-dialog-bg: var(--vl-color-bg-elevated);
    --vl-surface-dialog-backdrop: none;
${CONTROL_TRANSLUCENCY.map((name) => `    --vl-surface-${name}: initial;`).join('\n')}
  }
}
`

/**
 * The liquid glass skin: menus, popovers, messages, dialogs and drawers become glass that refracts the content
 * behind it at its edges, cards become frosted glass, and the canvas becomes a soft aurora gradient that follows the
 * accent color, so that the glass has something to refract. Controls are glass too: neutral buttons are raised
 * glass, inputs and tracks are recessed glass, selection thumbs and switch knobs are brighter glass, and primary
 * buttons keep their solid color with a glass highlight. Corners are larger (`radius-lg` 16 px, `radius-xl` 20 px,
 * `radius-2xl` 28 px).
 *
 * The refraction needs Chromium (Chrome, Edge, WebView2, Electron): other engines, such as WebKitGTK and Safari,
 * do not render SVG filters in `backdrop-filter`, so there the glass falls back to frosted glass. With "reduce
 * transparency" turned on in the operating system, every surface is opaque and controls return to their default
 * fills.
 * @zh 液态玻璃皮肤：菜单、气泡卡片、消息条、对话框与抽屉变成在边缘折射背后内容的玻璃，卡片变成毛玻璃，画布变成
 * 跟随强调色的柔和极光渐变，让玻璃有东西可以折射。控件也是玻璃：中性按钮是浮起的玻璃，输入框与轨道是凹下的玻璃，
 * 选中块与开关圆点是更亮的玻璃，主按钮保持实心色并带玻璃高光。圆角更大（`radius-lg` 16px、`radius-xl` 20px、
 * `radius-2xl` 28px）。
 *
 * 折射需要 Chromium（Chrome、Edge、WebView2、Electron）：WebKitGTK、Safari 等其他引擎不渲染 `backdrop-filter` 中的
 * SVG 滤镜，玻璃在那里退回毛玻璃。操作系统开启“减少透明度”时，所有表面都不透明，控件回到默认的填充色。
 * @group Theme
 */
export const liquidGlassSkin: SkinDefinition = {
  id: ID,
  tokens: {
    'radius-lg': '16px',
    'radius-xl': '20px',
    'radius-2xl': '28px',
  },
  light: {
    'surface-canvas-bg': aurora(0.86, 0.11, 0.5),
    'surface-card-bg': 'oklch(100% 0 0 / 0.62)',
    'surface-card-shadow': lightShadow('0 16px 40px -16px oklch(20% 0.01 263 / 0.16)'),
    'surface-card-backdrop': 'blur(24px) saturate(170%)',
    'surface-floating-bg': 'oklch(100% 0 0 / 0.55)',
    'surface-floating-shadow': lightShadow(
      '0 2px 6px oklch(20% 0.01 263 / 0.06), 0 24px 56px -16px oklch(20% 0.01 263 / 0.26)',
    ),
    'surface-floating-backdrop': 'blur(20px) saturate(190%)',
    'surface-dialog-bg': 'oklch(100% 0 0 / 0.62)',
    'surface-dialog-shadow': lightShadow(
      '0 4px 12px oklch(20% 0.01 263 / 0.08), 0 40px 80px -24px oklch(20% 0.01 263 / 0.32)',
    ),
    'surface-dialog-backdrop': 'blur(28px) saturate(180%)',
    'color-mask': 'oklch(20% 0.01 263 / 0.16)',
    'glass-floating-tint': 'oklch(100% 0 0 / 0.38)',
    'glass-dialog-tint': 'oklch(100% 0 0 / 0.46)',
    // 控件：中性按钮是浮起的玻璃块，输入框与轨道是凹下的玻璃槽，选中块与开关圆点是更亮、更实的玻璃
    'surface-control-bg': 'oklch(100% 0 0 / 0.55)',
    'surface-control-hover-bg': 'oklch(100% 0 0 / 0.72)',
    'surface-control-active-bg': 'oklch(100% 0 0 / 0.42)',
    'surface-control-shadow': lightShadow(
      '0 1px 2px oklch(20% 0.01 263 / 0.06), 0 4px 12px -4px oklch(20% 0.01 263 / 0.14)',
    ),
    'surface-control-backdrop': 'blur(12px) saturate(180%)',
    'surface-prominent-shadow': [
      'inset 0 1px 0 oklch(100% 0 0 / 0.42)',
      'inset 0 -1px 0 oklch(0% 0 0 / 0.14)',
      'inset 0 0 0 1px oklch(100% 0 0 / 0.12)',
      '0 1px 2px oklch(20% 0.01 263 / 0.1)',
      '0 6px 16px -6px oklch(20% 0.01 263 / 0.3)',
    ].join(', '),
    'surface-prominent-active-shadow':
      'inset 0 1px 3px oklch(0% 0 0 / 0.22), inset 0 0 0 1px oklch(100% 0 0 / 0.08)',
    'surface-field-bg': 'oklch(100% 0 0 / 0.42)',
    'surface-field-hover-bg': 'oklch(100% 0 0 / 0.58)',
    'surface-field-focus-bg': 'oklch(100% 0 0 / 0.88)',
    'surface-field-shadow':
      'inset 0 1px 2px oklch(20% 0.01 263 / 0.07), inset 0 0 0 1px oklch(100% 0 0 / 0.55)',
    'surface-field-backdrop': 'blur(12px) saturate(170%)',
    'surface-track-bg': 'oklch(20% 0.01 263 / 0.08)',
    'surface-track-shadow':
      'inset 0 1px 2px oklch(20% 0.01 263 / 0.1), inset 0 0 0 1px oklch(100% 0 0 / 0.4)',
    'surface-track-backdrop': 'blur(10px) saturate(170%)',
    'surface-thumb-bg': 'oklch(100% 0 0 / 0.82)',
    'surface-thumb-shadow': lightThumbShadow,
    'surface-thumb-backdrop': 'blur(8px) saturate(180%)',
    'surface-knob-bg': 'oklch(100% 0 0 / 0.92)',
    'surface-knob-shadow': lightThumbShadow,
    'surface-knob-backdrop': 'blur(8px) saturate(180%)',
  },
  dark: {
    'surface-canvas-bg': aurora(0.46, 0.13, 0.55),
    'surface-card-bg': 'oklch(26% 0.01 263 / 0.58)',
    'surface-card-shadow': darkShadow('0 16px 40px -16px oklch(0% 0 0 / 0.5)'),
    'surface-card-backdrop': 'blur(24px) saturate(160%)',
    'surface-floating-bg': 'oklch(28% 0.01 263 / 0.6)',
    'surface-floating-shadow': darkShadow(
      '0 2px 6px oklch(0% 0 0 / 0.3), 0 24px 56px -16px oklch(0% 0 0 / 0.6)',
    ),
    'surface-floating-backdrop': 'blur(20px) saturate(180%)',
    'surface-dialog-bg': 'oklch(26% 0.01 263 / 0.66)',
    'surface-dialog-shadow': darkShadow(
      '0 4px 12px oklch(0% 0 0 / 0.3), 0 40px 80px -24px oklch(0% 0 0 / 0.7)',
    ),
    'surface-dialog-backdrop': 'blur(28px) saturate(170%)',
    'color-mask': 'oklch(0% 0 0 / 0.38)',
    'glass-floating-tint': 'oklch(28% 0.01 263 / 0.42)',
    'glass-dialog-tint': 'oklch(26% 0.01 263 / 0.5)',
    'surface-control-bg': 'oklch(100% 0 0 / 0.09)',
    'surface-control-hover-bg': 'oklch(100% 0 0 / 0.14)',
    'surface-control-active-bg': 'oklch(100% 0 0 / 0.06)',
    'surface-control-shadow': darkShadow('0 4px 12px -4px oklch(0% 0 0 / 0.5)'),
    'surface-control-backdrop': 'blur(12px) saturate(170%)',
    'surface-prominent-shadow': [
      'inset 0 1px 0 oklch(100% 0 0 / 0.3)',
      'inset 0 -1px 0 oklch(0% 0 0 / 0.2)',
      '0 6px 16px -6px oklch(0% 0 0 / 0.6)',
    ].join(', '),
    'surface-prominent-active-shadow': 'inset 0 1px 3px oklch(0% 0 0 / 0.35)',
    'surface-field-bg': 'oklch(100% 0 0 / 0.06)',
    'surface-field-hover-bg': 'oklch(100% 0 0 / 0.09)',
    'surface-field-focus-bg': 'oklch(24% 0.01 263 / 0.88)',
    'surface-field-shadow':
      'inset 0 1px 2px oklch(0% 0 0 / 0.3), inset 0 0 0 1px oklch(100% 0 0 / 0.06)',
    'surface-field-backdrop': 'blur(12px) saturate(160%)',
    'surface-track-bg': 'oklch(100% 0 0 / 0.08)',
    'surface-track-shadow':
      'inset 0 1px 2px oklch(0% 0 0 / 0.35), inset 0 0 0 1px oklch(100% 0 0 / 0.05)',
    'surface-track-backdrop': 'blur(10px) saturate(160%)',
    'surface-thumb-bg': 'oklch(100% 0 0 / 0.16)',
    'surface-thumb-shadow':
      'inset 0 1px 0 oklch(100% 0 0 / 0.2), inset 0 0 0 1px oklch(100% 0 0 / 0.07), 0 1px 3px oklch(0% 0 0 / 0.4)',
    'surface-thumb-backdrop': 'blur(8px) saturate(170%)',
    'surface-knob-bg': 'oklch(100% 0 0 / 0.94)',
    'surface-knob-shadow':
      'inset 0 1px 0 oklch(100% 0 0 / 1), 0 1px 2px oklch(0% 0 0 / 0.35), 0 2px 6px -2px oklch(0% 0 0 / 0.4)',
    'surface-knob-backdrop': 'blur(8px) saturate(180%)',
  },
  css,
  setup: () => startRefraction(ID),
}
