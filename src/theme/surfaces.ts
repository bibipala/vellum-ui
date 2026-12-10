/**
 * 表面角色（组件库内部，不从入口导出）：把组件画出的表面分成四类，供以后的外观皮肤（如玻璃材质）只靠 CSS 变量改写。
 *
 * - canvas：页面画布（AppShell 根元素、global.css 的 body、`Box surface="canvas"`）；
 * - card：放在画布上的卡片（Panel、SplitView 的卡片两栏、ChartContainer、`Box surface="surface" | "elevated"`、
 *   PromptInput 的输入卡片）；
 * - floating：浮在内容上的小弹层（Popover、Popconfirm、Dropdown 与 ContextMenu 的菜单、消息条、MessageList 的浮起胶囊，
 *   以及 antd 渲染的选择器、日期、级联、颜色选择面板）；
 * - dialog：对话框级的大面板（Modal、Drawer、窄布局中浮起的 AppShell 侧栏）。
 *
 * 组件的 CSS Modules 不在级联层里、类名经过哈希，皮肤无法用自己的选择器覆盖它们，只能设置组件 CSS 读取的变量。
 * 每个表面元素带 `data-vl-surface="<角色>"`，它绘制表面的声明读取角色变量，未设置时回退到原来的取值（默认外观不变）：
 *
 *   --vl-surface-<角色>-bg        → background
 *   --vl-surface-<角色>-shadow    → box-shadow（canvas 没有）
 *   --vl-surface-<角色>-backdrop  → backdrop-filter，回退 none（canvas 没有）
 *
 * 这些变量默认不定义（不在令牌与 compile.ts 中），由皮肤设置。antd 渲染的弹层加不上属性，base.css 对它们的选择器
 * 读取同样的变量（ANTD_SURFACE_SELECTORS，测试检查两处一致）。
 */

/** 表面角色。 */
export type SurfaceRole = 'canvas' | 'card' | 'floating' | 'dialog'

/** 全部表面角色。 */
export const SURFACE_ROLES: readonly SurfaceRole[] = ['canvas', 'card', 'floating', 'dialog']

/** Surfaces rendered by antd that cannot carry data-vl-surface; base.css reads the same role tokens for them. */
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
}

/** CSS selector list matching every element of a role (the attribute selector plus the antd selectors), or of every role when omitted. */
export function surfaceSelector(role?: SurfaceRole): string {
  if (role === undefined) return SURFACE_ROLES.map(surfaceSelector).join(', ')
  return [`[data-vl-surface="${role}"]`, ...ANTD_SURFACE_SELECTORS[role]].join(', ')
}
