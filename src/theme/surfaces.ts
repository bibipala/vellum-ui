/**
 * 表面角色（组件库内部，不从入口导出）：把组件画出的表面分成几类，供外观皮肤（如玻璃材质）只靠 CSS 变量改写。
 *
 * 页面与弹层：
 * - canvas：页面画布（AppShell 根元素、global.css 的 body、`Box surface="canvas"`）；
 * - card：放在画布上的卡片（Panel、SplitView 的卡片两栏、ChartContainer、`Box surface="surface" | "elevated"`、
 *   PromptInput 的输入卡片）；
 * - floating：浮在内容上的小弹层（Popover、Popconfirm、Dropdown 与 ContextMenu 的菜单、消息条、MessageList 的浮起胶囊，
 *   以及 antd 渲染的选择器、日期、级联、颜色选择面板）；
 * - dialog：对话框级的大面板（Modal、Drawer、窄布局中浮起的 AppShell 侧栏）。
 *
 * 控件：
 * - control：中性填充的按钮（Button 默认变体的中性色调、IconButton `variant="soft"` 的中性色调）；
 * - prominent：实色按钮（Button `variant="primary"`、IconButton `variant="accent"`、antd 的实色按钮），底色保持色调本身；
 * - field：填充式输入（antd 渲染的 Input、InputNumber、Select 类、DatePicker 类与颜色选择的触发块）；
 * - track：轨道（Segmented、按钮式 Radio.Group、Switch）；
 * - thumb：压在文字下面的选中块（Segmented 的滑块、选中的 Radio.Button、Nav 的滑动选中块），深色模式下保持深色；
 * - knob：始终明亮的圆点手柄（Switch 的圆点、antd Slider 的手柄）。
 *
 * 组件的 CSS Modules 不在级联层里、类名经过哈希，皮肤无法用自己的选择器覆盖它们，只能设置组件 CSS 读取的变量。
 * 每个表面元素带 `data-vl-surface="<角色>"`，它绘制表面的声明读取角色变量，未设置时回退到原来的取值（默认外观不变）：
 *
 *   --vl-surface-<角色>-bg             → background（控件类角色也可能是 background-color，只接受颜色）
 *   --vl-surface-<角色>-hover-bg       → 悬停（control、field），按钮打开了菜单时同悬停
 *   --vl-surface-<角色>-active-bg      → 按下（control）
 *   --vl-surface-<角色>-focus-bg       → 聚焦、打开（field）
 *   --vl-surface-<角色>-shadow         → box-shadow（canvas 没有）
 *   --vl-surface-<角色>-active-shadow  → 按下时的 box-shadow（prominent）
 *   --vl-surface-<角色>-backdrop       → backdrop-filter，回退 none（canvas 没有）
 *
 * 运动的变量（皮肤让选中块、圆点和按钮动得像液体；未设置时与默认动效完全相同）：
 *
 *   --vl-surface-thumb-lead-duration   → 滑动选中块领先边的过渡时长，回退 --vl-motion-duration-spring
 *   --vl-surface-thumb-lead-ease       → 领先边的缓动，回退 --vl-motion-ease-spring
 *   --vl-surface-thumb-trail-duration  → 跟随边的过渡时长，回退 --vl-motion-duration-spring
 *   --vl-surface-thumb-trail-ease      → 跟随边的缓动，回退 --vl-motion-ease-spring
 *   --vl-surface-knob-press-stretch    → Switch 按下时圆点向轨道中间加宽的长度（width 与 transform 的 calc），回退 0px
 *   --vl-surface-<角色>-press-scale    → 按下时的 scale（control、prominent 的按钮），回退 none
 *
 * 滑动选中块（Segmented 的滑块、Nav 的滑动选中块）沿滑动方向的两条边分别过渡：脚本在元素上写 `data-vl-direction`
 * （`forward` 朝坐标变大的方向），向前时终边领先、起边跟随，向后相反；交叉方向保持默认弹簧。时长与缓动经组件的
 * 局部变量写进 transition。lead / trail 未设置时两条边同用默认弹簧，与原来的整体平移加尺寸过渡相同。皮肤设置的时长要
 * 由 `--vl-motion-duration-*` 派生（如 `calc(var(--vl-motion-duration-spring) * 0.7)`），“减少动态效果”时才会归零。
 * 选中的 Radio.Button 与 antd Slider 的手柄不移动，也不读取运动的变量；antd 渲染的元素都不读取运动的变量。
 *
 * 各角色有哪些变量见 SURFACE_KINDS。禁用、错误与警告状态保持各自的颜色，不读取变量；禁用与加载中的控件按下时不动。
 *
 * 这些变量默认不定义（不在令牌与 compile.ts 中），由皮肤设置。antd 渲染的元素加不上属性，base.css 对它们的选择器
 * 读取同样的变量（ANTD_SURFACE_SELECTORS，测试检查两处一致）。
 */

/** 表面角色。 */
export type SurfaceRole =
  | 'canvas'
  | 'card'
  | 'floating'
  | 'dialog'
  | 'control'
  | 'prominent'
  | 'field'
  | 'track'
  | 'thumb'
  | 'knob'

/** 全部表面角色。 */
export const SURFACE_ROLES: readonly SurfaceRole[] = [
  'canvas',
  'card',
  'floating',
  'dialog',
  'control',
  'prominent',
  'field',
  'track',
  'thumb',
  'knob',
]

/** 角色变量的种类：`--vl-surface-<角色>-<种类>`。 */
export type SurfaceKind =
  | 'bg'
  | 'hover-bg'
  | 'active-bg'
  | 'focus-bg'
  | 'shadow'
  | 'active-shadow'
  | 'backdrop'
  | 'lead-duration'
  | 'lead-ease'
  | 'trail-duration'
  | 'trail-ease'
  | 'press-stretch'
  | 'press-scale'

/**
 * 每个角色有哪些变量：画布只有底色；实色按钮的底色是色调本身，没有 bg。运动的变量：按钮按下时的缩放，选中块的领先边与
 * 跟随边，圆点按下时的加宽。
 */
export const SURFACE_KINDS: Readonly<Record<SurfaceRole, readonly SurfaceKind[]>> = {
  canvas: ['bg'],
  card: ['bg', 'shadow', 'backdrop'],
  floating: ['bg', 'shadow', 'backdrop'],
  dialog: ['bg', 'shadow', 'backdrop'],
  control: ['bg', 'hover-bg', 'active-bg', 'shadow', 'backdrop', 'press-scale'],
  prominent: ['shadow', 'active-shadow', 'backdrop', 'press-scale'],
  field: ['bg', 'hover-bg', 'focus-bg', 'shadow', 'backdrop'],
  track: ['bg', 'shadow', 'backdrop'],
  thumb: ['bg', 'shadow', 'backdrop', 'lead-duration', 'lead-ease', 'trail-duration', 'trail-ease'],
  knob: ['bg', 'shadow', 'backdrop', 'press-stretch'],
}

/** 填充式输入中不读取 field 变量的状态：错误、警告与禁用保持 antd 的颜色。 */
const FIELD_EXCLUDED =
  ':not([class*="-status-error"], [class*="-status-warning"], [class*="-disabled"])'

/**
 * Elements rendered by antd that cannot carry data-vl-surface; base.css reads the same role tokens for them. Each
 * selector matches exactly the elements whose look the tokens control (states that keep their own colors, such as
 * disabled or error fields, are excluded), and base.css writes the state rules as the selector plus a suffix
 * (`:hover`, `::after`, …).
 */
export const ANTD_SURFACE_SELECTORS: Readonly<Record<SurfaceRole, readonly string[]>> = {
  canvas: [],
  card: [],
  floating: [
    '.ant-select-dropdown',
    '.ant-picker-dropdown .ant-picker-panel-container',
    '.ant-popover .ant-popover-container',
    '.ant-cascader-dropdown',
  ],
  dialog: [],
  control: [],
  prominent: ['.ant-btn-variant-solid:not(:disabled, .ant-btn-disabled)'],
  field: [
    `.ant-input-filled${FIELD_EXCLUDED}`,
    `.ant-input-number-filled${FIELD_EXCLUDED}`,
    `.ant-select-filled${FIELD_EXCLUDED}`,
    `.ant-picker-filled${FIELD_EXCLUDED}`,
    '.ant-color-picker-trigger:not(.ant-color-picker-trigger-disabled)',
  ],
  track: [],
  thumb: [],
  knob: [
    '.ant-slider:not(.ant-slider-disabled) .ant-slider-handle:not(.ant-slider-handle-disabled)',
  ],
}

/** CSS selector list matching every element of a role (the attribute selector plus the antd selectors), or of every role when omitted. */
export function surfaceSelector(role?: SurfaceRole): string {
  if (role === undefined) return SURFACE_ROLES.map(surfaceSelector).join(', ')
  return [`[data-vl-surface="${role}"]`, ...ANTD_SURFACE_SELECTORS[role]].join(', ')
}
