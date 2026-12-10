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
 * - thumb：轨道里压在文字下面的选中块（Segmented 的滑块、选中的 Radio.Button），深色模式下保持深色；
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
 * 各角色有哪些变量见 SURFACE_KINDS。禁用、错误与警告状态保持各自的颜色，不读取变量。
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

/** 每个角色有哪些变量：画布只有底色；实色按钮的底色是色调本身，没有 bg。 */
export const SURFACE_KINDS: Readonly<Record<SurfaceRole, readonly SurfaceKind[]>> = {
  canvas: ['bg'],
  card: ['bg', 'shadow', 'backdrop'],
  floating: ['bg', 'shadow', 'backdrop'],
  dialog: ['bg', 'shadow', 'backdrop'],
  control: ['bg', 'hover-bg', 'active-bg', 'shadow', 'backdrop'],
  prominent: ['shadow', 'active-shadow', 'backdrop'],
  field: ['bg', 'hover-bg', 'focus-bg', 'shadow', 'backdrop'],
  track: ['bg', 'shadow', 'backdrop'],
  thumb: ['bg', 'shadow', 'backdrop'],
  knob: ['bg', 'shadow', 'backdrop'],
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
