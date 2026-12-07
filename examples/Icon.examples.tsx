import { Icon, Inline } from 'vellum-ui'

/**
 * Basic usage
 * Referenced by name with `icon`; the color follows the text color or a semantic `tone`.
 * @zh 基本用法
 * 用 `icon` 按名称引用；颜色默认继承文字颜色，也可指定语义 `tone`。
 */
export function Basic() {
  return (
    <Inline gap={3}>
      <Icon icon="folder" />
      <Icon icon="messages" />
      <Icon icon="users" size={20} />
      <Icon icon="info" tone="info" label="Info" />
      <Icon icon="alert" tone="warning" label="Warning" />
    </Inline>
  )
}
