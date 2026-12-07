/**
 * 列表与信息展示组件：列表行、计数徽标、状态圆点、设置行。
 * 统一列表行、计数徽标与设置行的写法。成员卡片等依赖具体业务数据的组件不在本库。
 */
import type { MouseEvent, ReactNode } from 'react'
import { useId, useMemo } from 'react'
import type { MessageKey } from '../i18n/index.ts'
import { useT } from '../i18n/index.ts'
import { FieldLabelContext } from './fieldLabel.ts'
import styles from './items.module.css'
import type { BaseProps } from './layout.tsx'

const base = (p: BaseProps) => ({
  'data-testid': p.testId,
  'aria-label': p['aria-label'],
  id: p.id,
})

/**
 * Props of ListItem.
 * @zh ListItem 属性。
 */
export interface ListItemProps extends BaseProps {
  /**
   * Main text.
   * @zh 主文字。
   */
  readonly title: ReactNode
  /**
   * Description on the second line (truncated to one line).
   * @zh 第二行说明（单行省略）。
   */
  readonly description?: ReactNode
  /**
   * Left side: an avatar, icon or thumbnail.
   * @zh 左侧：头像、图标或缩略图。
   */
  readonly leading?: ReactNode
  /**
   * Faint information at the top right: time, count, status.
   * @zh 右上角的弱信息：时间、数量、状态。
   */
  readonly meta?: ReactNode
  /**
   * Actions on the right (IconButton and the like).
   * @zh 右侧操作（IconButton 等）。
   */
  readonly actions?: ReactNode
  /**
   * Shows the actions only on hover or keyboard focus, keeping the list calm.
   * @zh 操作只在悬停或键盘聚焦时显示，保持列表安静。
   */
  readonly actionsOnHover?: boolean
  /**
   * Selected state (the item currently open in a split view). With `onClick`, screen readers announce it as a
   * pressed button (`aria-pressed`).
   * @zh 选中态（主从分栏中当前打开的一项）。有 `onClick` 时，读屏把它读作按下的按钮（`aria-pressed`）。
   */
  readonly selected?: boolean
  /**
   * The current item, such as the page being shown in a list of links or the open conversation: it looks selected
   * and is announced as current (`aria-current`, `page` for a link with `href`).
   * @zh 当前项，如链接列表中正在显示的页面、正在打开的会话：外观为选中态，读屏读作当前项（`aria-current`，有 `href`
   * 的链接为 `page`）。
   */
  readonly current?: boolean
  /**
   * Turns the whole row into a link to this address (`<a>`): it can be opened in a new tab and its address copied.
   * Focused with `Tab` and followed with `Enter`. With `onClick` as well, `onClick` runs first; call
   * `event.preventDefault()` there for client-side routing.
   * @zh 把整行变成指向这个地址的链接（`<a>`）：可以在新标签页打开、复制地址。用 Tab 聚焦，Enter 打开。同时提供
   * `onClick` 时先调用它；客户端路由在其中调用 `event.preventDefault()`。
   */
  readonly href?: string
  /**
   * Click on the whole row; when provided (without `href`), the body is a button that can be focused with `Tab`
   * and triggered with `Enter` or `Space`.
   * @zh 点击整行；提供后（且没有 `href`）主体是一个按钮，可用 Tab 聚焦、Enter 或空格触发。
   */
  readonly onClick?: (event: MouseEvent<HTMLElement>) => void
  /**
   * Compact row height, for dense lists such as files and tree-like entries.
   * @zh 紧凑行高，适合文件、树状条目等密集列表。
   * @default false
   */
  readonly dense?: boolean
}

/**
 * A list item with an avatar or icon on the left, a title and description in the middle, and time and actions on
 * the right; it fills on hover, highlights when selected and works with the keyboard.
 *
 * **Interaction**: with `onClick` or `href`, the whole row is clickable, and hover and press add the shared state
 * layer (press darkens immediately and recovers 120 ms after release); the body is a button (a link with `href`),
 * `Tab` focus shows the focus ring around the whole row, and `Enter` (and `Space` for a button) triggers it;
 * `selected` and `current` use a subtle accent background;
 * `actionsOnHover` actions appear on hover or when keyboard focus enters the row, and pressing an inline action
 * does not darken the whole row. Without `onClick` and `href`, it is a display-only row without hover effects.
 * @zh 列表行：左侧头像或图标，中间标题与说明，右侧时间与操作；悬停填充、选中高亮、键盘可操作。
 *
 * **交互**：提供 `onClick` 或 `href` 时整行可点击，悬停与按下叠加统一状态层（按下立即变深，松开 120ms 恢复）；
 * 主体是一个按钮（有 `href` 时是链接），`Tab` 聚焦时整行显示焦点环，`Enter`（按钮还有 `Space`）触发；
 * `selected` 与 `current` 为强调色浅底；`actionsOnHover` 的操作在悬停或键盘焦点进入该行时出现，按下行内操作时整行不跟着变深。
 * 不提供 `onClick` 与 `href` 时只是展示行，没有悬停效果。
 * @category Basic
 * @usage Conversation lists, member lists, file list rows, search results, access records
 * @usageZh 会话列表、成员列表、文件列表行、搜索结果、授权记录
 */
export function ListItem(props: ListItemProps) {
  const body = (
    <>
      {props.leading && <span className={styles.leading}>{props.leading}</span>}
      <span className={styles.main}>
        <span className={styles.titleRow}>
          <span className={styles.title}>{props.title}</span>
          {props.meta && <span className={styles.meta}>{props.meta}</span>}
        </span>
        {props.description && <span className={styles.description}>{props.description}</span>}
      </span>
    </>
  )
  const interactive = Boolean(props.href || props.onClick)
  const rootProps = base({
    testId: props.testId,
    id: props.id,
    'aria-label': !interactive || props.role ? props['aria-label'] : undefined,
  })
  return (
    <div
      {...rootProps}
      role={props.role}
      className={styles.item}
      data-dense={props.dense || undefined}
      data-selected={props.selected || props.current || undefined}
      data-interactive={interactive || undefined}
      data-vl-state={interactive ? '' : undefined}
      data-hover-actions={props.actionsOnHover || undefined}
    >
      {/* 可点击时主体是一个真正的链接或按钮；操作按钮与它并列，避免交互元素嵌套 */}
      {props.href ? (
        <a
          href={props.href}
          className={styles.hit}
          aria-label={props['aria-label']}
          aria-current={props.current ? 'page' : undefined}
          onClick={props.onClick}
        >
          {body}
        </a>
      ) : props.onClick ? (
        <button
          type="button"
          className={styles.hit}
          aria-label={props['aria-label']}
          aria-pressed={props.selected}
          aria-current={props.current || undefined}
          onClick={props.onClick}
        >
          {body}
        </button>
      ) : (
        <span className={styles.hit} aria-current={props.current || undefined}>
          {body}
        </span>
      )}
      {props.actions && <span className={styles.actions}>{props.actions}</span>}
    </div>
  )
}

/**
 * Props of CountBadge.
 * @zh CountBadge 属性。
 */
export interface CountBadgeProps extends BaseProps {
  /**
   * The count; nothing is shown when it is 0.
   * @zh 数量；为 0 时不显示。
   */
  readonly count: number
  /**
   * Tone: `accent` for unread items and to-dos that need attention; `neutral` for plain counts (members, child
   * items).
   * @zh 色调：accent 用于需要处理的未读与待办；neutral 用于普通计数（成员数、子项数）。
   * @default 'neutral'
   */
  readonly tone?: 'neutral' | 'accent'
  /**
   * Counts above this value are shown as "max+".
   * @zh 超过该值显示为「上限+」。
   * @default 99
   */
  readonly max?: number
}

/**
 * A count badge: a pill with tabular numbers. Use the accent color for unread items and to-dos, and the neutral
 * color for plain counts.
 * @zh 计数徽标：等宽数字的胶囊。未读、待办用强调色，普通计数用中性色。
 * @category Basic
 * @usage Unread counts of conversations, to-do counts, team sizes, number of entries in a group
 * @usageZh 会话未读数、待办数、团队人数、分组条目数
 */
export function CountBadge(props: CountBadgeProps) {
  if (props.count <= 0) return null
  const max = props.max ?? 99
  return (
    <span {...base(props)} className={styles.badge} data-tone={props.tone ?? 'neutral'}>
      {props.count > max ? `${max}+` : props.count}
    </span>
  )
}

/**
 * Props of StatusDot.
 * @zh StatusDot 属性。
 */
export interface StatusDotProps extends BaseProps {
  /**
   * Tone: `success` for normal, `warning` for attention, `danger` for errors, `info` for informational states,
   * `neutral` for inactive, `accent` for reminders. The caller maps business meanings (online, running, disabled,
   * and so on) to tones and describes them with `aria-label`.
   * @zh 色调：success 正常、warning 注意、danger 异常、info 信息、neutral 未激活、accent 提醒。
   * 业务含义（在线、运行中、已停用……）由调用方映射到色调，并通过 `aria-label` 说明。
   */
  readonly tone: 'success' | 'warning' | 'danger' | 'info' | 'neutral' | 'accent'
}

const STATUS_DOT_MESSAGE: Record<StatusDotProps['tone'], MessageKey> = {
  success: 'statusDot.success',
  warning: 'statusDot.warning',
  danger: 'statusDot.danger',
  info: 'statusDot.info',
  neutral: 'statusDot.neutral',
  accent: 'statusDot.accent',
}

/**
 * A status dot that shows a status with a semantic color. The accessible name comes from `aria-label`, or the
 * default name of the tone when omitted; combine it with Text when visible text is needed.
 * @zh 状态圆点：用语义色表示一个状态。读屏名称取 `aria-label`，不传时用色调的默认名称；
 * 需要可见文字时与 Text 组合。
 * @category Basic
 * @usage Online status, status of a service or connection, the status badge at the corner of an avatar
 * @usageZh 在线状态、服务或连接的运行状态、头像右下角的状态角标
 */
export function StatusDot(props: StatusDotProps) {
  const t = useT()
  return (
    <span
      {...base(props)}
      role="img"
      aria-label={props['aria-label'] ?? t(STATUS_DOT_MESSAGE[props.tone])}
      className={styles.statusDot}
      data-tone={props.tone}
    />
  )
}

/**
 * Props of SettingRow.
 * @zh SettingRow 属性。
 */
export interface SettingRowProps extends BaseProps {
  /**
   * Name of the setting.
   * @zh 设置项名称。
   */
  readonly title: ReactNode
  /**
   * Description: what the setting affects and what the values mean.
   * @zh 说明：影响范围、取值含义。
   */
  readonly description?: ReactNode
  /**
   * Control on the right: Switch, Select, InputNumber, Button and the like. The form controls of the library
   * placed here take `title` as their accessible name and `description` as their accessible description, so they
   * need no `aria-label` of their own. A control's own `aria-label` or `aria-labelledby` is kept, buttons keep
   * their own text, and a control in a Form.Item with its own `label` and `name` keeps that label as its name.
   * @zh 右侧控件：Switch、Select、InputNumber、Button 等。放在这里的组件库表单控件以 `title` 为读屏名称、
   * 以 `description` 为读屏说明，不需要自己的 `aria-label`。控件自己的 `aria-label` 或 `aria-labelledby` 保持不变，
   * 按钮的名称仍是它自己的文字；放在有 `label` 与 `name` 的 Form.Item 中的控件，名称仍是表单项的标签。
   */
  readonly control?: ReactNode
  /**
   * Additional content below the control (such as expanded sub-settings).
   * @zh 控件下方的附加内容（如展开的子设置）。
   */
  readonly children?: ReactNode
}

/**
 * A setting row with a name and description on the left and a control on the right. Put several rows in a Panel
 * or Section to build a settings page.
 *
 * The row labels its control: Switch, Checkbox (without text of its own), Segmented, Input and its variants,
 * InputNumber, Select, TreeSelect, Cascader, AutoComplete, DatePicker, TimePicker, Slider and ColorPicker placed in
 * `control` are announced with the title as their name and the description as their description.
 *
 * **Interaction**: the row itself is not clickable and has no hover effect; states and keyboard interaction come
 * from the control on the right (`Tab` moves focus directly to the control).
 * @zh 设置行：左侧名称与说明，右侧控件。多行放在 Panel 或 Section 中，组成设置页。
 *
 * 设置行为控件命名：放在 `control` 中的 Switch、Checkbox（没有自己的文字时）、Segmented、Input 及其变体、
 * InputNumber、Select、TreeSelect、Cascader、AutoComplete、DatePicker、TimePicker、Slider 与 ColorPicker，
 * 读屏以标题为名称、以说明为说明。
 *
 * **交互**：设置行本身不可点击、没有悬停效果；状态与键盘操作由右侧控件提供（`Tab` 直接聚焦到控件）。
 * @category Basic
 * @usage Application settings, conversation settings, personal preferences, on/off options
 * @usageZh 应用设置、会话设置、个人偏好、开关类选项
 */
export function SettingRow(props: SettingRowProps) {
  const id = useId()
  const titleId = `${id}-title`
  const descId = props.description ? `${id}-description` : undefined
  const fieldLabel = useMemo(
    () => ({ labelledBy: titleId, describedBy: descId }),
    [titleId, descId],
  )
  return (
    <div {...base(props)} role={props.role} className={styles.setting}>
      <div className={styles.settingMain}>
        <div className={styles.settingText}>
          <div id={titleId} className={styles.title}>
            {props.title}
          </div>
          {props.description && (
            <div id={descId} className={styles.settingDesc}>
              {props.description}
            </div>
          )}
        </div>
        {props.control && (
          <div className={styles.settingControl}>
            <FieldLabelContext.Provider value={fieldLabel}>
              {props.control}
            </FieldLabelContext.Provider>
          </div>
        )}
      </div>
      {props.children}
    </div>
  )
}
