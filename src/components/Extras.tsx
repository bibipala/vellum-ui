/**
 * 业务界面常用的小组件：图标按钮、状态胶囊、头像。聊天、文件、成员、看板等界面共用，
 * 保证工具栏、状态、头像在整个应用中观感一致。
 */
import { LoaderCircle } from 'lucide-react'
import type {
  AnchorHTMLAttributes,
  ButtonHTMLAttributes,
  CSSProperties,
  MouseEvent,
  ReactElement,
  ReactNode,
  Ref,
} from 'react'
import { useId, useState } from 'react'
import { useT } from '../i18n/index.ts'
import type { SurfaceRole } from '../theme/surfaces.ts'
import { AVATAR_TONE_COUNT } from '../tokens/semantic.ts'
import styles from './extras.module.css'
import type { IconComponent } from './glyph.tsx'
import { Glyph } from './glyph.tsx'
import { AnyIcon } from './Icon.tsx'
import type { IconName } from './iconNames.ts'
import { withInjected } from './internal.ts'
import type { StatusDotProps } from './items.tsx'
import { StatusDot } from './items.tsx'
import loadingCss from './loading.module.css'
import { DisabledReasonTooltip, Tooltip } from './overlays.tsx'

/**
 * Props of IconButton.
 * @zh IconButton 属性。
 */
export interface IconButtonProps
  extends Omit<
    ButtonHTMLAttributes<HTMLButtonElement>,
    'children' | 'type' | 'className' | 'style' | 'color'
  > {
  /**
   * Icon: a name, or an icon component such as Lucide's `Plus`.
   * @zh 图标：图标名，或 Lucide 的 `Plus` 这样的图标组件。
   */
  readonly icon: IconName | IconComponent
  /**
   * Text label, used as the tooltip and the accessible name (required: an icon button must be understandable).
   * @zh 文字说明：作为提示与读屏名称（必填，图标按钮必须可理解）。
   */
  readonly label: string
  /**
   * `accent`: solid accent color (such as Send); `ghost`: transparent background (default); `soft`: neutral
   * fill.
   * @zh `accent`：强调色实心（如发送）；`ghost`：透明底（默认）；`soft`：中性填充底。
   * @default 'ghost'
   */
  readonly variant?: 'ghost' | 'soft' | 'accent'
  /**
   * Semantic tone: `neutral` (default) or `danger` for destructive icon actions such as deleting.
   * @zh 语义色调：`neutral` 中性（默认），`danger` 用于删除等危险图标操作。
   * @default 'neutral'
   */
  readonly tone?: 'neutral' | 'danger'
  /**
   * Size: `sm` inside list items, `md` in toolbars, `lg` for the primary action next to an input (such as Send).
   * @zh 尺寸：sm 用于列表行内，md 用于工具栏，lg 用于输入框旁的主操作（如发送）。
   * @default 'md'
   */
  readonly size?: 'sm' | 'md' | 'lg'
  /**
   * Shows a loading indicator in place of the icon and ignores clicks.
   * @zh 用加载指示替换图标并忽略点击。
   * @default false
   */
  readonly loading?: boolean
  /**
   * Turns the button into a link to this address (rendered as `<a>`).
   * @zh 把按钮变成指向这个地址的链接（输出为 `<a>`）。
   */
  readonly href?: string
  /**
   * Where the link opens, such as `_blank`; only with `href`.
   * @zh 链接在哪里打开，如 `_blank`；只在有 `href` 时有效。
   */
  readonly target?: string
  /**
   * Downloads the linked file instead of opening it; a string sets the file name. Only with `href`.
   * @zh 下载链接指向的文件而不是打开它；是字符串时作为文件名。只在有 `href` 时有效。
   */
  readonly download?: boolean | string
  /**
   * Relationship of the linked page, such as `nofollow`; only with `href`. With `target="_blank"` and no `rel`,
   * the button sets `noopener noreferrer`, so the opened page cannot reach this one through `window.opener`.
   * @zh 链接页面与当前页面的关系，如 `nofollow`；只在有 `href` 时有效。`target="_blank"` 且没有给 `rel` 时，按钮设为
   * `noopener noreferrer`，打开的页面不能通过 `window.opener` 访问当前页面。
   */
  readonly rel?: string
  /**
   * Whether to show the tooltip on hover; shown by default.
   * @zh 是否显示悬停提示，默认显示。
   * @default true
   */
  readonly tooltip?: boolean
  /**
   * Pressed state (for toggle buttons).
   * @zh 按下态（切换按钮）。
   */
  readonly active?: boolean
  /**
   * Disabled reason: while `disabled`, hover or keyboard focus shows "label: reason", such as "You don't have
   * permission to download". With a reason, the button can still be focused with `Tab` (`aria-disabled`), screen
   * readers read the reason through `aria-describedby`, and clicks and `Enter` have no effect; the reason is
   * shown even with `tooltip={false}`.
   * @zh 禁用原因：`disabled` 时悬停或键盘聚焦显示「说明：原因」，如「没有下载权限」。
   * 提供后按钮仍可用 Tab 聚焦（`aria-disabled`），读屏通过 `aria-describedby` 读出原因，点击与回车不生效；
   * 即使 `tooltip={false}` 也会显示原因。
   */
  readonly disabledReason?: string
  /**
   * The rendered `<button>` (or `<a>` with `href`).
   * @zh 渲染出的 `<button>`（有 `href` 时是 `<a>`）。
   */
  readonly ref?: Ref<HTMLButtonElement | HTMLAnchorElement>
}

const preventClick = (e: MouseEvent) => e.preventDefault()
const joinIds = (...ids: (string | undefined)[]) => ids.filter(Boolean).join(' ') || undefined

/** 带 disabledReason 改用 aria-disabled 时，屏蔽调用方的交互事件，但保留悬停与焦点事件供提示气泡使用。 */
const BLOCKED_HANDLERS = {
  onClick: preventClick,
  onDoubleClick: undefined,
  onAuxClick: undefined,
  onMouseDown: undefined,
  onMouseUp: undefined,
  onPointerDown: undefined,
  onPointerUp: undefined,
  onKeyDown: undefined,
  onKeyUp: undefined,
  onTouchStart: undefined,
  onTouchEnd: undefined,
} as const

/**
 * 图标按钮的表面角色（见 src/theme/surfaces.ts）：中性色调的 soft 是 control，accent（两种色调）是 prominent；
 * ghost 与危险色调的 soft 不是表面。
 */
function iconButtonSurface(
  variant: IconButtonProps['variant'],
  tone: IconButtonProps['tone'],
): SurfaceRole | undefined {
  if (variant === 'accent') return 'prominent'
  if (variant === 'soft' && tone !== 'danger') return 'control'
  return undefined
}

/**
 * A square icon button with a transparent background, a tooltip and an accessible name.
 *
 * **Interaction**: hover and press add the shared state layer (press darkens immediately and recovers 120 ms
 * after release, without scaling); `Tab` focus shows the focus ring, and `Enter` / `Space` trigger the button;
 * `active` is the pressed state of a toggle button (subtle accent background); when `loading`, the icon is replaced
 * with a spinner and clicks are ignored; when disabled, the opacity is lowered and there is no state layer, and
 * with `disabledReason` the reason is shown on hover or focus.
 * @zh 图标按钮：方形、透明底，带提示与读屏名称。
 *
 * **交互**：悬停与按下叠加统一状态层（按下立即变深，松开 120ms 恢复，不缩放）；`Tab` 聚焦显示焦点环，
 * `Enter` / `Space` 触发；`active` 为切换按钮的按下态（强调色浅底）；`loading` 时图标换为加载指示并忽略点击；
 * 禁用时降低透明度、没有状态层，提供 `disabledReason` 时悬停或聚焦显示原因。
 * @category Basic
 * @usage Secondary actions in toolbars and list items (refresh, more, download, close); accent style for Send
 * @usageZh 工具栏与列表行里的次要操作（刷新、更多、下载、关闭）；强调样式用于发送等主操作
 */
export function IconButton({
  icon,
  label,
  variant = 'ghost',
  tone = 'neutral',
  size = 'md',
  loading = false,
  href,
  target,
  download,
  rel,
  tooltip = true,
  active,
  disabled,
  disabledReason,
  onClick,
  ref,
  tabIndex,
  'aria-describedby': ariaDescribedBy,
  ...rest
}: IconButtonProps) {
  const t = useT()
  const reasonId = useId()
  // 原生 disabled 的按钮不能聚焦、也收不到鼠标事件，提示无从显示；有原因时改用 aria-disabled 并拦截点击
  const blocked = Boolean(disabled && disabledReason)
  const iconSize = size === 'lg' ? 18 : size === 'sm' ? 14 : 16
  const className = withInjected(styles.iconButton, rest)
  const dataAttrs = {
    'data-variant': variant,
    'data-tone': tone,
    'data-vl-surface': iconButtonSurface(variant, tone),
    'data-size': size,
    'data-loading': loading ? '' : undefined,
    'data-vl-state': loading ? undefined : '',
  }
  const content = (
    <>
      {loading ? (
        <span
          className={loadingCss.spin}
          data-vl-loading-icon=""
          data-vl-spin=""
          aria-hidden="true"
        >
          <Glyph icon={LoaderCircle} size={iconSize} />
        </span>
      ) : (
        <AnyIcon icon={icon} size={iconSize} />
      )}
      {blocked && (
        <span id={reasonId} hidden>
          {disabledReason}
        </span>
      )}
    </>
  )

  let element: ReactElement
  if (href !== undefined) {
    const anchorRest = rest as AnchorHTMLAttributes<HTMLAnchorElement>
    const resolvedRel = rel ?? (target === '_blank' ? 'noopener noreferrer' : undefined)
    if (disabled) {
      element = (
        <a
          {...anchorRest}
          ref={ref as Ref<HTMLAnchorElement>}
          role="link"
          tabIndex={blocked ? (tabIndex ?? 0) : undefined}
          aria-label={label}
          aria-disabled="true"
          aria-busy={loading || undefined}
          aria-describedby={blocked ? joinIds(ariaDescribedBy, reasonId) : ariaDescribedBy}
          {...BLOCKED_HANDLERS}
          {...dataAttrs}
          className={className}
        >
          {content}
        </a>
      )
    } else {
      element = (
        <a
          {...anchorRest}
          ref={ref as Ref<HTMLAnchorElement>}
          href={href}
          target={target}
          download={download}
          rel={resolvedRel}
          tabIndex={tabIndex}
          aria-label={label}
          aria-busy={loading || undefined}
          aria-describedby={ariaDescribedBy}
          onClick={
            loading ? preventClick : (onClick as AnchorHTMLAttributes<HTMLAnchorElement>['onClick'])
          }
          {...dataAttrs}
          className={className}
        >
          {content}
        </a>
      )
    }
  } else {
    element = (
      <button
        ref={ref as Ref<HTMLButtonElement>}
        type="button"
        aria-label={label}
        aria-pressed={active}
        {...rest}
        tabIndex={tabIndex}
        disabled={blocked ? undefined : disabled}
        aria-disabled={blocked || undefined}
        aria-busy={loading || undefined}
        aria-describedby={blocked ? joinIds(ariaDescribedBy, reasonId) : ariaDescribedBy}
        {...(blocked ? BLOCKED_HANDLERS : { onClick: loading ? preventClick : onClick })}
        {...dataAttrs}
        className={className}
      >
        {content}
      </button>
    )
  }

  if (blocked)
    return (
      <DisabledReasonTooltip
        reason={disabledReason ?? ''}
        tip={t('iconButton.disabledTooltip', { label, reason: disabledReason ?? '' })}
      >
        {element}
      </DisabledReasonTooltip>
    )
  return tooltip ? <Tooltip title={label}>{element}</Tooltip> : element
}

/**
 * Props of LinkButton.
 * @zh LinkButton 属性。
 */
export interface LinkButtonProps
  extends Omit<
    ButtonHTMLAttributes<HTMLButtonElement>,
    'children' | 'type' | 'className' | 'style' | 'color'
  > {
  /**
   * Button text.
   * @zh 按钮文字。
   */
  readonly children: ReactNode
  /**
   * Tone: `accent` (default); `danger` for destructive inline actions such as removing an item or revoking
   * access.
   * @zh 色调：`accent` 强调色（默认）；`danger` 用于移除、撤销授权等危险的行内操作。
   * @default 'accent'
   */
  readonly tone?: 'accent' | 'danger'
  /**
   * Icon before the text: a name, or an icon component such as Lucide's `Plus`.
   * @zh 文字前的图标：图标名，或 Lucide 的 `Plus` 这样的图标组件。
   */
  readonly icon?: IconName | IconComponent
  /**
   * Turns the button into a link to this address (rendered as `<a>`).
   * @zh 把按钮变成指向这个地址的链接（输出为 `<a>`）。
   */
  readonly href?: string
  /**
   * Where the link opens, such as `_blank`; only with `href`.
   * @zh 链接在哪里打开，如 `_blank`；只在有 `href` 时有效。
   */
  readonly target?: string
  /**
   * Downloads the linked file instead of opening it; a string sets the file name. Only with `href`.
   * @zh 下载链接指向的文件而不是打开它；是字符串时作为文件名。只在有 `href` 时有效。
   */
  readonly download?: boolean | string
  /**
   * Relationship of the linked page, such as `nofollow`; only with `href`. With `target="_blank"` and no `rel`,
   * the link sets `noopener noreferrer`, so the opened page cannot reach this one through `window.opener`.
   * @zh 链接页面与当前页面的关系，如 `nofollow`；只在有 `href` 时有效。`target="_blank"` 且没有给 `rel` 时，链接设为
   * `noopener noreferrer`，打开的页面不能通过 `window.opener` 访问当前页面。
   */
  readonly rel?: string
  /**
   * Disabled reason: an explanation shown on hover or keyboard focus while `disabled` (as on Button). With a
   * reason, the button can still be focused with `Tab` (`aria-disabled`), screen readers read the reason through
   * `aria-describedby`, and clicks and `Enter` have no effect.
   * @zh 禁用原因：`disabled` 时悬停或键盘聚焦显示的说明（与 Button 相同）。提供后按钮仍可用 Tab 聚焦
   * （`aria-disabled`），读屏通过 `aria-describedby` 读出原因，点击与回车不生效。
   */
  readonly disabledReason?: string
  /**
   * The rendered `<button>` (or `<a>` with `href`).
   * @zh 渲染出的 `<button>`（有 `href` 时是 `<a>`）。
   */
  readonly ref?: Ref<HTMLButtonElement | HTMLAnchorElement>
}

/**
 * A text link button: accent-colored text without background or underline, with the font size of its context.
 * Use it for actions in table rows (edit, archive), clickable names in lists and "View" on cards.
 *
 * Compared with Button: `variant="text"` on Button is a neutral text button (a background appears on hover) that
 * suits toolbars; LinkButton is accent-colored text for actions that appear next to body text or table content.
 * Button has no link variant; all accent-colored text actions use LinkButton.
 *
 * **Interaction**: the text darkens on hover and darkens further immediately on press (recovering 120 ms after
 * release), without scaling or a background; the click area extends 4 px beyond the text on every side; `Tab`
 * focus shows the focus ring, and `Enter` / `Space` trigger the button; when disabled, the opacity is lowered,
 * and with `disabledReason` the reason is shown on hover or focus.
 * @zh 文字链接按钮：强调色文字、无底色、无下划线，字号跟随所在位置。用于表格行内操作（编辑、归档）、
 * 列表中可点击的名称、卡片上的「查看」。
 *
 * 与 Button 的区别：Button 的 `variant="text"` 是中性色的文字按钮（悬停出现底色），适合工具栏；
 * LinkButton 是强调色文字，适合与正文、表格内容并排出现的操作。Button 不提供链接外观，
 * 强调色的文字操作统一用 LinkButton。
 *
 * **交互**：悬停文字加深、按下立即再加深（松开 120ms 恢复），不缩放、不出现底色；点击区域比文字四周各大 4px；
 * `Tab` 聚焦显示焦点环，`Enter` / `Space` 触发；禁用时降低透明度，提供 `disabledReason` 时悬停或聚焦显示原因。
 * @category Basic
 * @usage Edit, archive and remove in table rows; clickable names in lists; "View" and "Pin" on cards
 * @usageZh 表格行内的编辑、归档、移除；列表中可点击的名称；卡片上的「查看」「置顶」
 */
export function LinkButton({
  children,
  tone = 'accent',
  icon,
  href,
  target,
  download,
  rel,
  disabled,
  disabledReason,
  onClick,
  ref,
  tabIndex,
  'aria-describedby': ariaDescribedBy,
  ...rest
}: LinkButtonProps) {
  const reasonId = useId()
  const blocked = Boolean(disabled && disabledReason)
  const className = withInjected(styles.linkButton, rest)
  const content = (
    <>
      {icon && <AnyIcon icon={icon} size={14} />}
      {children}
      {blocked && (
        <span id={reasonId} hidden>
          {disabledReason}
        </span>
      )}
    </>
  )

  let element: ReactElement
  if (href !== undefined) {
    const anchorRest = rest as AnchorHTMLAttributes<HTMLAnchorElement>
    const resolvedRel = rel ?? (target === '_blank' ? 'noopener noreferrer' : undefined)
    if (disabled) {
      element = (
        <a
          {...anchorRest}
          ref={ref as Ref<HTMLAnchorElement>}
          role="link"
          tabIndex={blocked ? (tabIndex ?? 0) : undefined}
          aria-disabled="true"
          aria-describedby={blocked ? joinIds(ariaDescribedBy, reasonId) : ariaDescribedBy}
          {...BLOCKED_HANDLERS}
          className={className}
          data-tone={tone}
        >
          {content}
        </a>
      )
    } else {
      element = (
        <a
          {...anchorRest}
          ref={ref as Ref<HTMLAnchorElement>}
          href={href}
          target={target}
          download={download}
          rel={resolvedRel}
          tabIndex={tabIndex}
          aria-describedby={ariaDescribedBy}
          onClick={onClick as AnchorHTMLAttributes<HTMLAnchorElement>['onClick']}
          className={className}
          data-tone={tone}
        >
          {content}
        </a>
      )
    }
  } else {
    element = (
      <button
        ref={ref as Ref<HTMLButtonElement>}
        type="button"
        {...rest}
        tabIndex={tabIndex}
        disabled={blocked ? undefined : disabled}
        aria-disabled={blocked || undefined}
        aria-describedby={blocked ? joinIds(ariaDescribedBy, reasonId) : ariaDescribedBy}
        {...(blocked ? BLOCKED_HANDLERS : { onClick })}
        className={className}
        data-tone={tone}
      >
        {content}
      </button>
    )
  }

  if (!blocked) return element
  return <DisabledReasonTooltip reason={disabledReason ?? ''}>{element}</DisabledReasonTooltip>
}

/** 状态胶囊的色调。 */
export type PillTone = 'neutral' | 'accent' | 'success' | 'warning' | 'danger' | 'info'

/**
 * Props of Pill.
 * @zh Pill 属性。
 */
export interface PillProps {
  /**
   * Tone: `neutral`, `accent`, or the semantic states `success` / `warning` / `danger` / `info`.
   * @zh 色调：neutral 中性、accent 强调、success / warning / danger / info 语义状态。
   * @default 'neutral'
   */
  readonly tone?: PillTone
  /**
   * Leading dot (indicates a status).
   * @zh 前置圆点（表示状态）。
   */
  readonly dot?: boolean
  /**
   * Leading icon: a name, or an icon component such as Lucide's `Plus`.
   * @zh 前置图标：图标名，或 Lucide 的 `Plus` 这样的图标组件。
   */
  readonly icon?: IconName | IconComponent
  /**
   * Text of the pill.
   * @zh 胶囊文字。
   */
  readonly children?: ReactNode
  /**
   * Tooltip shown on hover.
   * @zh 悬停提示。
   */
  readonly title?: string
  /**
   * Test id, rendered as `data-testid` (like the other components).
   * @zh 测试定位，输出为 `data-testid`（与其他组件一致）。
   */
  readonly testId?: string
}

/**
 * A status pill: a subtle background with text in the same hue, optionally with a status dot. Use it for all
 * statuses and markers in the application instead of mixing in Tag.
 * @zh 状态胶囊：低饱和底色 + 同色文字，可带状态圆点。应用中的状态与标记统一用它，不必混用 Tag。
 * @category Basic
 * @usage Statuses such as In progress / Archived, markers such as "Owner" or "Connected", tags
 * @usageZh 进行中 / 已归档等状态、「负责人」「已连接」等标记、标签
 */
export function Pill({ tone = 'neutral', dot, icon, children, testId, ...rest }: PillProps) {
  return (
    <span
      {...rest}
      className={withInjected(styles.pill, rest)}
      data-tone={tone}
      data-testid={testId}
    >
      {dot && <span className={styles.dot} aria-hidden="true" />}
      {icon && <AnyIcon icon={icon} size={12} />}
      {children}
    </span>
  )
}

/**
 * Props of Avatar.
 * @zh Avatar 属性。
 */
export interface AvatarProps {
  /**
   * Person's or item's name: the first character is shown, and the whole name determines the tone in a stable
   * way (the same name has the same color everywhere).
   * @zh 姓名或名称：取第一个字符显示，并按整个名称稳定地决定色调（同一名称在各处颜色相同）。
   */
  readonly name: string
  /**
   * Size in pixels: commonly 20 (tables, tags), 28 (sidebars) or 32 (lists).
   * @zh 像素尺寸：常用 20（表格、标签）、28（侧栏）、32（列表）。
   * @default 32
   */
  readonly size?: number
  /**
   * Accent ring, for avatars that need to stand out, such as teams or the current user.
   * @zh 强调色外环：团队、当前用户等需要突出的头像。
   */
  readonly ring?: boolean
  /**
   * Shows an icon instead of text (such as system notifications), on a neutral fill without a tone: a name, or an
   * icon component such as Lucide's `Bell`.
   * @zh 以图标代替文字（如系统通知），底色为中性填充，不取色调：图标名，或 Lucide 的 `Bell` 这样的图标组件。
   */
  readonly icon?: IconName | IconComponent
  /**
   * Image URL for the avatar; falls back to the initial or `icon` if loading fails.
   * @zh 头像图片的 URL；加载失败时自动回退到首字或 `icon`。
   */
  readonly src?: string
  /**
   * Alternative text for the avatar image when `src` is given; omit when the name is already shown next to it.
   * @zh 传入 `src` 时图片的替代文本；名称已显示在旁边时可省略。
   */
  readonly alt?: string
  /**
   * Status badge at the bottom right (a StatusDot tone), such as online status; not shown when omitted.
   * @zh 右下角的状态角标（StatusDot 的色调），如在线状态；不传则不显示。
   */
  readonly status?: StatusDotProps['tone']
  /**
   * Accessible name of the status badge, such as "Online"; the default name of the tone is used when omitted.
   * @zh 状态角标的读屏名称，如「在线」；不传时用色调的默认名称。
   */
  readonly statusLabel?: string
  /**
   * Test id, rendered as `data-testid`.
   * @zh 测试定位，输出为 `data-testid`。
   */
  readonly testId?: string
}

/** 名称 → 色调编号（1–5）。简单的乘法哈希：同一名称在任何页面、任何会话中都得到同一色调。 */
function avatarTone(name: string): number {
  let h = 0
  for (const ch of name.trim()) h = (h * 31 + (ch.codePointAt(0) ?? 0)) >>> 0
  return (h % AVATAR_TONE_COUNT) + 1
}

/**
 * A letter or image avatar showing an image (`src`), an icon (`icon`) or the first character of a name. The name
 * picks one of five tones (blue, green, orange, purple, cyan) in a stable way (light background with dark text,
 * dark background with light text in dark mode), without a border; if `src` fails to load, it falls back cleanly
 * to the icon or initial. It can have an accent ring and a status badge at the bottom right. The avatar itself is
 * hidden from screen readers unless `alt` is given with `src`; the status badge is always announced.
 * @zh 头像：显示图片（`src`）、图标（`icon`）或名称首字。按名称稳定地取蓝、绿、橙、紫、青五种色调之一（浅底深字，
 * 深色模式为暗底浅字），不描边；`src` 加载失败时自动回退为图标或首字。可加强调色外环，可在右下角显示状态角标。
 * 除非传入 `src` 与 `alt`，否则头像本身对读屏隐藏（名称一般已显示在旁边），状态角标始终会被读出。
 * @category Basic
 * @usage Avatars of conversations, teams and projects; `leading` of list items; account menus; online status
 * @usageZh 会话、团队、项目的头像；列表行的 leading；账户菜单；带在线状态的成员头像
 */
export function Avatar({
  name,
  size = 32,
  ring,
  icon,
  src,
  alt,
  status,
  statusLabel,
  testId,
}: AvatarProps) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null)
  const initial = Array.from(name.trim())[0]?.toUpperCase() ?? '?'
  const showImage = Boolean(src && failedSrc !== src)
  return (
    <span
      className={styles.avatar}
      data-ring={ring ? 'true' : undefined}
      data-tone={icon ? undefined : avatarTone(name)}
      data-testid={testId}
      style={{ '--avatar-size': `${size}px` } as CSSProperties}
    >
      <span className={styles.avatarInner} aria-hidden={showImage && alt ? undefined : true}>
        {showImage ? (
          <img
            className={styles.avatarImage}
            src={src}
            alt={alt ?? ''}
            onError={() => setFailedSrc(src ?? null)}
          />
        ) : icon ? (
          <AnyIcon icon={icon} size={Math.round(size * 0.48)} />
        ) : (
          initial
        )}
      </span>
      {status && (
        <span className={styles.avatarStatus}>
          <StatusDot tone={status} aria-label={statusLabel} />
        </span>
      )}
    </span>
  )
}
