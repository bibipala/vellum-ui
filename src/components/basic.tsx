/**
 * 基础组件：原生实现的 Button 与 Heading。
 * 外观与动效由 ThemeProvider 注入的令牌控制；支持 `disabledReason`、加载保持宽度与表单整表禁用。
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
import { useId } from 'react'
import type { SurfaceRole } from '../theme/surfaces.ts'
import styles from './basic.module.css'
import { useFormDisabled } from './formContext.ts'
import type { IconComponent } from './glyph.tsx'
import { Glyph } from './glyph.tsx'
import { AnyIcon } from './Icon.tsx'
import type { IconName } from './iconNames.ts'
import type { NativeProps } from './internal.ts'
import { withInjected } from './internal.ts'
import loadingCss from './loading.module.css'
import { DisabledReasonTooltip } from './tooltip.tsx'

const cx = (...names: (string | undefined | false)[]) => names.filter(Boolean).join(' ')
const joinIds = (...ids: (string | undefined)[]) => ids.filter(Boolean).join(' ') || undefined

/**
 * Size of a control: `sm` inside table rows and toolbars, `md` by default, `lg` for prominent forms such as the
 * sign-in page.
 * @zh 控件尺寸：`sm` 用于表格行内与工具栏，`md` 为默认，`lg` 用于醒目的表单（如登录页）。
 */
export type ControlSize = 'sm' | 'md' | 'lg'

/** Button 自有的属性；其余是原生 button 元素的属性。 */
interface ButtonOwnProps {
  /**
   * Appearance: `primary` for the main action (solid accent color, at most one per area), `default` for
   * secondary actions (neutral fill), `dashed` for adding something to a list, `text` for a neutral text button
   * (a background appears on hover). For accent-colored text links, use LinkButton.
   * @zh 外观：`primary` 主操作（强调色实心，每个区域最多一个），`default` 次要操作（中性填充），`dashed`
   * 向列表添加内容，`text` 中性文字按钮（悬停出现底色）。强调色的文字链接用 LinkButton。
   * @default 'default'
   */
  readonly variant?: 'primary' | 'default' | 'dashed' | 'text'
  /**
   * Semantic color: `danger` for destructive actions such as deleting; combine it with any `variant`.
   * @zh 语义色：`danger` 用于删除等危险操作，可以与任意 `variant` 组合。
   */
  readonly tone?: 'danger'
  /**
   * Size: `sm` in table rows and toolbars, `lg` for prominent forms.
   * @zh 尺寸：`sm` 用于表格行内与工具栏，`lg` 用于醒目的表单。
   * @default 'md'
   */
  readonly size?: ControlSize
  /**
   * Icon before the text: a name, or an icon component such as Lucide's `Plus` (like IconButton, LinkButton and
   * menu items); its size follows `size`. For a button with only an icon, use IconButton.
   * @zh 文字前的图标：图标名，或 Lucide 的 `Plus` 这样的图标组件（与 IconButton、LinkButton、菜单项一致），大小随
   * `size`。只有图标的按钮用 IconButton。
   */
  readonly icon?: IconName | IconComponent
  /**
   * Shows a loading indicator and ignores clicks; the width stays the same.
   * @zh 显示加载指示并忽略点击，宽度不变。
   */
  readonly loading?: boolean
  /**
   * Stretches the button to the width of its container.
   * @zh 占满容器的宽度。
   */
  readonly block?: boolean
  /**
   * Native button type: `submit` submits the enclosing form, `reset` resets it. The default is `button`, which
   * does neither (unlike a bare `<button>`).
   * @zh 原生按钮类型：`submit` 提交所在的表单，`reset` 重置表单。默认 `button`，两者都不做（与裸 `<button>` 不同）。
   * @default 'button'
   */
  readonly type?: 'button' | 'submit' | 'reset'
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
   * Disabled reason: an explanation shown on hover or keyboard focus while `disabled`, such as "You don't have
   * permission to delete" or "Select a file first". With a reason, the button can still be focused with `Tab`
   * (`aria-disabled`) and screen readers read the reason through `aria-describedby`; clicks, `Enter`, form
   * submission (`type="submit"`) and link navigation have no effect.
   * @zh 禁用原因：`disabled` 时悬停或键盘聚焦显示的说明，如「没有删除权限」「请先选择文件」。
   * 提供后按钮仍可用 Tab 聚焦（`aria-disabled`），读屏通过 `aria-describedby` 读出原因；
   * 点击、回车、表单提交（`type="submit"`）与链接跳转都不会生效。
   */
  readonly disabledReason?: string
  /**
   * Button text.
   * @zh 按钮文字。
   */
  readonly children?: ReactNode
  /**
   * The rendered `<button>` (or `<a>` with `href`).
   * @zh 渲染出的 `<button>`（有 `href` 时是 `<a>`）。
   */
  readonly ref?: Ref<HTMLButtonElement | HTMLAnchorElement>
}

/**
 * Props of Button.
 * @zh Button 属性。
 */
export interface ButtonProps
  extends ButtonOwnProps,
    // 原生的 color 属性早已废弃，而 antd 的 color 是另一种写法（预设色），不接收
    Omit<NativeProps<ButtonHTMLAttributes<HTMLButtonElement>, ButtonOwnProps>, 'color'> {}

const preventClick = (e: MouseEvent) => e.preventDefault()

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
 * Buttons trigger an action. Use `variant="primary"` for the primary action (at most one per area), add
 * `tone="danger"` for destructive actions, and use the default style for secondary actions. For accent-colored
 * text actions in table rows, on cards and next to body text, use LinkButton.
 *
 * **Interaction**: hover and press change the color according to the theme tokens (press takes effect
 * immediately and recovers 120 ms after release, without scaling); `Tab` focus shows the focus ring, and
 * `Enter` / `Space` trigger the button. While `loading`, the width stays the same and clicks are ignored: a button
 * with an icon replaces the icon with the loading indicator, a button without an icon keeps its text in place but
 * hidden, with the loading indicator centered. While `disabled`, it does not respond; with `disabledReason`, the
 * reason is shown on hover or focus.
 * @zh 按钮。主操作用 `variant="primary"`（每个区域最多一个），危险操作加 `tone="danger"`，次要操作用默认样式。
 * 表格行内、卡片上与正文并排的强调色文字操作用 LinkButton。
 *
 * **交互**：悬停、按下按主题令牌变色（按下立即生效，松开 120ms 恢复，不缩放）；`Tab` 聚焦显示焦点环，
 * `Enter` / `Space` 触发。`loading` 时宽度不变、忽略点击：有图标的把图标换成加载指示，没有图标的文字保持占位但隐藏，
 * 加载指示居中。`disabled` 时不响应，提供 `disabledReason` 时悬停或聚焦显示原因。
 * @category Basic
 * @usage Primary action of a page header, form submission, confirming a dialog
 * @usageZh 页面头的主操作、表单提交、弹窗确认
 */
export function Button(props: ButtonProps) {
  const { icon, ...rest } = props
  return (
    <ButtonBase
      {...rest}
      icon={icon && <AnyIcon icon={icon} size={buttonIconSize(props.size)} />}
      iconSize={icon ? buttonIconSize(props.size) : undefined}
    />
  )
}

/**
 * 按钮的表面角色（见 src/theme/surfaces.ts）：中性填充的默认按钮是 control，主按钮（两种色调）是 prominent；危险色调的
 * 默认按钮、虚线与文字按钮不是表面。
 */
function buttonSurface(
  variant: ButtonProps['variant'],
  tone: ButtonProps['tone'],
): SurfaceRole | undefined {
  if (variant === 'primary') return 'prominent'
  if (variant === 'default' && tone !== 'danger') return 'control'
  return undefined
}

/** 按钮中图标的大小，与 IconButton 的同档尺寸一致。 */
const buttonIconSize = (size: ControlSize | undefined) =>
  size === 'lg' ? 18 : size === 'sm' ? 14 : 16

/**
 * 组件库内部的按钮：图标可以是任意元素（CopyButton 要给图标上色）。`iconSize` 是图标的像素大小，加载指示与它一样大。
 * 不从入口导出：公开的 Button 只接受图标名。
 */
export function ButtonBase(
  props: Omit<ButtonProps, 'icon'> & { icon?: ReactNode; iconSize?: number | undefined },
) {
  const {
    variant = 'default',
    tone,
    size = 'md',
    type = 'button',
    loading,
    block,
    href,
    target,
    download,
    rel,
    disabled,
    disabledReason,
    icon,
    iconSize,
    children,
    ref,
    tabIndex,
    onClick,
    'aria-describedby': ariaDescribedBy,
    ...rest
  } = props
  const formDisabled = useFormDisabled()
  const reasonId = useId()
  const isDisabled = disabled ?? (formDisabled || undefined)
  const blocked = Boolean(isDisabled && disabledReason)
  const hasIcon = icon !== undefined && icon !== null && icon !== false
  const hasChildren = children !== undefined && children !== null && children !== false
  const spinnerSize = iconSize ?? buttonIconSize(size)
  const injectedStyle = (rest as { style?: CSSProperties }).style
  const className = withInjected(styles.button, rest)

  const content = (
    <>
      {hasIcon &&
        (loading ? (
          <span className={styles.icon} data-vl-loading-icon="" aria-hidden="true">
            <span className={loadingCss.spin} data-vl-spin="">
              <Glyph icon={LoaderCircle} size={spinnerSize} />
            </span>
          </span>
        ) : (
          <span className={styles.icon}>{icon}</span>
        ))}
      {hasChildren && <span className={styles.label}>{children}</span>}
      {loading && !hasIcon && (
        <span className={styles.loadingOverlay} data-vl-loading-icon="" aria-hidden="true">
          <span className={loadingCss.spin} data-vl-spin="">
            <Glyph icon={LoaderCircle} size={spinnerSize} />
          </span>
        </span>
      )}
      {blocked && (
        <span id={reasonId} hidden>
          {disabledReason}
        </span>
      )}
    </>
  )

  const dataAttrs = {
    'data-variant': variant,
    'data-tone': tone,
    'data-vl-surface': buttonSurface(variant, tone),
    'data-size': size,
    'data-block': block ? '' : undefined,
    'data-loading': loading ? '' : undefined,
    'data-text-only': !hasIcon ? '' : undefined,
  }

  let element: ReactElement
  if (href !== undefined) {
    const anchorRest = rest as AnchorHTMLAttributes<HTMLAnchorElement>
    const resolvedRel = rel ?? (target === '_blank' ? 'noopener noreferrer' : undefined)
    if (isDisabled) {
      element = (
        <a
          {...anchorRest}
          ref={ref as Ref<HTMLAnchorElement>}
          role="link"
          tabIndex={blocked ? (tabIndex ?? 0) : undefined}
          aria-disabled="true"
          aria-describedby={blocked ? joinIds(ariaDescribedBy, reasonId) : ariaDescribedBy}
          {...BLOCKED_HANDLERS}
          {...dataAttrs}
          className={className}
          style={injectedStyle}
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
          aria-busy={loading || undefined}
          aria-describedby={ariaDescribedBy}
          onClick={
            loading ? preventClick : (onClick as AnchorHTMLAttributes<HTMLAnchorElement>['onClick'])
          }
          {...dataAttrs}
          className={className}
          style={injectedStyle}
        >
          {content}
        </a>
      )
    }
  } else if (blocked) {
    // 原生 disabled 的按钮不能聚焦、也收不到鼠标事件，原因无从显示：改用 aria-disabled 并拦截点击。
    // preventDefault 同时阻止表单提交（含输入框里按回车的隐式提交）
    element = (
      <button
        {...rest}
        ref={ref as Ref<HTMLButtonElement>}
        type={type}
        disabled={undefined}
        tabIndex={tabIndex}
        aria-disabled="true"
        aria-busy={loading || undefined}
        aria-describedby={joinIds(ariaDescribedBy, reasonId)}
        {...BLOCKED_HANDLERS}
        {...dataAttrs}
        className={className}
        style={injectedStyle}
      >
        {content}
      </button>
    )
  } else {
    element = (
      <button
        {...rest}
        ref={ref as Ref<HTMLButtonElement>}
        type={type}
        disabled={isDisabled}
        tabIndex={tabIndex}
        aria-busy={loading || undefined}
        aria-describedby={ariaDescribedBy}
        onClick={loading ? preventClick : onClick}
        {...dataAttrs}
        className={className}
        style={injectedStyle}
      >
        {content}
      </button>
    )
  }

  if (!blocked) return element
  return <DisabledReasonTooltip reason={disabledReason ?? ''}>{element}</DisabledReasonTooltip>
}

/**
 * Props of Heading.
 * @zh Heading 属性。
 */
export interface HeadingProps {
  /**
   * Heading level, which sets both the element (`h1` … `h4`) and the size: 1 for the page title (usually rendered
   * by Page, 2xl), 2 for block titles (xl), 3 for subsection titles (lg), 4 for the lowest titles, at body size
   * (md). Section uses the same levels and sizes.
   * @zh 标题级别，同时决定元素（`h1` … `h4`）与字号：1 页面标题（通常由 Page 生成，2xl）、2 区块标题（xl）、
   * 3 小节标题（lg）、4 最低一级的标题，与正文同字号（md）。Section 的级别与字号与此相同。
   * @default 2
   */
  readonly level?: 1 | 2 | 3 | 4
  /**
   * Tone of the heading text: `primary` (default), `secondary` or `tertiary`.
   * @zh 标题文字的色调：`primary` 主要（默认）、`secondary` 次要或 `tertiary` 弱提示。
   * @default 'primary'
   */
  readonly tone?: 'primary' | 'secondary' | 'tertiary'
  /**
   * Truncates overflowing text to a single line with an ellipsis.
   * @zh 超出时单行省略。
   * @default false
   */
  readonly truncate?: boolean
  /**
   * `id` of the rendered heading element.
   * @zh 渲染出的标题元素的 `id`。
   */
  readonly id?: string
  /**
   * Test id, rendered as `data-testid`.
   * @zh 测试定位，输出为 `data-testid`。
   */
  readonly testId?: string
  /**
   * Accessible name, rendered as `aria-label`.
   * @zh 读屏名称，输出为 `aria-label`。
   */
  readonly 'aria-label'?: string
  /**
   * Heading text.
   * @zh 标题文字。
   */
  readonly children?: ReactNode
}

/**
 * A heading whose font, weight and letter spacing come from tokens. Use Page for page titles and Section for
 * group titles; use Heading on its own only in other places.
 * @zh 标题：标题字体、字重与字距取令牌。页面标题用 Page，分组标题用 Section，其余场景才单独用它。
 * @category Basic
 * @usage Titles in dialogs, drawers and custom areas
 * @usageZh 弹窗、抽屉、自定义区域中的标题
 */
export function Heading({
  level = 2,
  tone = 'primary',
  truncate = false,
  id,
  testId,
  'aria-label': ariaLabel,
  children,
}: HeadingProps) {
  const Tag = `h${level}` as const
  return (
    <Tag
      id={id}
      data-testid={testId}
      aria-label={ariaLabel}
      className={cx(styles.heading, styles[`h${level}`])}
      data-tone={tone}
      data-truncate={truncate || undefined}
    >
      {children}
    </Tag>
  )
}
