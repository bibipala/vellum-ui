import { IconButton, Inline } from 'vellum-ui'

/**
 * Basic usage
 * `label` is required: it is the tooltip and the accessible name.
 * @zh 基本用法
 * label 必填：作为悬停提示与读屏名称。
 */
export function Basic() {
  return (
    <Inline gap={1}>
      <IconButton icon="refresh" label="Refresh" />
      <IconButton icon="download" label="Download" />
      <IconButton icon="more" label="More" />
    </Inline>
  )
}

/**
 * Variants, tone and links
 * `soft` suits places that need a visible boundary; `accent` is for main actions such as sending; `tone="danger"`
 * marks destructive actions; `href` renders a link.
 * @zh 变体、色调与链接
 * `soft` 用于需要边界感的位置；`accent` 用于发送等主操作；`tone="danger"` 标示危险操作；`href` 渲染为链接。
 * @section Variants
 */
export function Variants() {
  return (
    <Inline gap={2}>
      <IconButton icon="grid" label="Grid view" variant="soft" active />
      <IconButton icon="list" label="List view" variant="soft" />
      <IconButton icon="send" label="Send" variant="accent" size="lg" />
      <IconButton icon="trash" label="Delete" tone="danger" variant="soft" />
      <IconButton icon="external-link" label="Open documentation" href="#docs" />
      <IconButton icon="close" label="Remove" size="sm" />
    </Inline>
  )
}

/**
 * Loading and disabled reason
 * `loading` replaces the icon with a spinner and ignores clicks. When disabled because of permissions or unmet
 * conditions, explain why with `disabledReason`: hover or keyboard focus shows "label: reason".
 * @zh 加载与禁用原因
 * `loading` 将图标替换为加载指示并忽略点击。因权限或条件不满足而禁用时，用 `disabledReason` 说明原因：悬停或键盘聚焦时显示「说明：原因」。
 * @section States
 */
export function DisabledReason() {
  return (
    <Inline gap={1}>
      <IconButton icon="refresh" label="Syncing" loading />
      <IconButton
        icon="download"
        label="Download"
        disabled
        disabledReason="You do not have permission to download"
      />
      <IconButton icon="trash" label="Delete" disabled />
    </Inline>
  )
}
