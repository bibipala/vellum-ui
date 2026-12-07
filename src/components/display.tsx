/**
 * 展示组件：
 * 提示条、描述列表、标签页、分隔线、时间线、骨架。
 * 全部为原生标记与 CSS Modules（零 antd 依赖），外观与动效由令牌统一定义。
 * 树（Tree）与分页（Pagination）在 treePagination.tsx。
 */
import { ChevronDown, CircleAlert, CircleCheck, Info, TriangleAlert, X } from 'lucide-react'
import type { CSSProperties, KeyboardEvent, ReactNode, RefObject } from 'react'
import { useCallback, useEffect, useId, useRef, useState } from 'react'
import { useT } from '../i18n/index.ts'
import type { ControlSize } from './basic.tsx'
import styles from './display.module.css'
import type { IconComponent } from './glyph.tsx'
import { Glyph } from './glyph.tsx'
import { AnyIcon } from './Icon.tsx'
import type { IconName } from './iconNames.ts'
import { useIsoLayoutEffect } from './internal.ts'
import loadingCss from './loading.module.css'
import { useExitTransition } from './useExitTransition.ts'

/**
 * 组件库内部：树（Tree、TreeSelect）的展开图标。与其他地方一样的线性箭头（antd 默认是实心小三角），收起时由 antd
 * 转 -90° 指向右侧。外面套一层 span：antd 给图标加类名，本库的 Icon 不接受类名。不从入口导出。
 */
export const treeSwitcherIcon = (
  <span>
    <Glyph icon={ChevronDown} size={14} />
  </span>
)

// —— Alert ——

/** Alert 自有的属性。 */
interface AlertOwnProps {
  /**
   * Meaning of the alert: `info` for neutral information, `success`, `warning` for limits and risks, `danger` for
   * errors.
   * @zh 提示的语义：`info` 一般信息，`success` 成功，`warning` 限制与风险，`danger` 错误。
   * @default 'info'
   */
  readonly tone?: 'info' | 'success' | 'warning' | 'danger'
  /**
   * Main text of the alert.
   * @zh 提示的主要文字。
   */
  readonly title: ReactNode
  /**
   * Additional text below the title.
   * @zh 标题下方的补充说明。
   */
  readonly description?: ReactNode
  /**
   * Shows the icon of the tone before the text.
   * @zh 在文字前显示语义对应的图标。
   */
  readonly showIcon?: boolean
  /**
   * Optional action shown on the right of the alert, such as a Button or LinkButton.
   * @zh 显示在提示条右侧的操作，如 Button 或 LinkButton。
   */
  readonly action?: ReactNode
  /**
   * Shows a close button; the alert disappears when it is clicked.
   * @zh 显示关闭按钮，点击后提示条消失。
   */
  readonly closable?: boolean
  /**
   * Called when the close button is clicked.
   * @zh 点击关闭按钮时调用。
   */
  readonly onClose?: () => void
  /**
   * Test id, rendered as `data-testid`.
   * @zh 测试定位，输出为 `data-testid`。
   */
  readonly testId?: string
}

/**
 * Props of Alert.
 * @zh Alert 属性。
 */
export interface AlertProps extends AlertOwnProps {}

const ALERT_ICON: Record<NonNullable<AlertOwnProps['tone']>, IconComponent> = {
  info: Info,
  success: CircleCheck,
  warning: TriangleAlert,
  danger: CircleAlert,
}

/**
 * An alert for persistent information on a page or in an area that needs the user's attention (warnings,
 * limits, next steps); `tone` sets the meaning. For brief feedback on the result of an action, use useMessage
 * instead.
 * @zh 提示条：页面或区域内需要用户注意的持续性信息（警告、限制、后续步骤），以 `tone` 区分语义。
 * 操作结果的短暂反馈用 useMessage，不用它。
 * @category Feedback
 * @usage Reminders that a feature is not configured, secrets shown only once, notes in a danger zone
 * @usageZh 功能未配置的提醒、只显示一次的密钥、危险区域的说明
 */
export function Alert(props: AlertProps) {
  const { tone = 'info', title, description, showIcon, action, closable, onClose, testId } = props
  const t = useT()
  const ref = useRef<HTMLDivElement>(null)
  const [phase, setPhase] = useState<'open' | 'leaving' | 'closed'>('open')
  const leaving = phase === 'leaving'
  useExitTransition(ref, leaving, () => setPhase('closed'))

  const hasDescription =
    description !== undefined && description !== null && description !== false && description !== ''
  const hasAction = action !== undefined && action !== null && typeof action !== 'boolean'
  const role = tone === 'danger' || tone === 'warning' ? 'alert' : 'status'

  const handleClose = () => {
    if (phase !== 'open') return
    onClose?.()
    setPhase('leaving')
  }

  return (
    <>
      {phase !== 'closed' && (
        <div
          ref={ref}
          role={role}
          className={styles.alert}
          data-vl-alert=""
          data-tone={tone}
          data-has-description={hasDescription ? '' : undefined}
          data-leaving={leaving ? '' : undefined}
          data-testid={testId}
          inert={leaving || undefined}
        >
          {showIcon && (
            <span className={styles.alertIcon}>
              <Glyph icon={ALERT_ICON[tone]} size={hasDescription ? 18 : 16} />
            </span>
          )}
          <div className={styles.alertBody}>
            <div className={styles.alertTitle}>{title}</div>
            {hasDescription && <div className={styles.alertDescription}>{description}</div>}
          </div>
          {hasAction && <div className={styles.alertAction}>{action}</div>}
          {closable && (
            <button
              type="button"
              className={styles.alertClose}
              data-vl-state=""
              aria-label={t('filePreview.close')}
              disabled={leaving}
              onClick={handleClose}
            >
              <Glyph icon={X} size={14} />
            </button>
          )}
        </div>
      )}
    </>
  )
}

// —— Descriptions ——

/**
 * A field in the `items` of Descriptions.
 * @zh Descriptions 的 `items` 中的一个字段。
 */
export interface DescriptionsItem {
  /**
   * Unique key; the position in the list by default.
   * @zh 唯一键，默认取在列表中的位置。
   */
  readonly key?: string
  /**
   * Name of the field.
   * @zh 字段名称。
   */
  readonly label: ReactNode
  /**
   * Value of the field.
   * @zh 字段的值。
   */
  readonly children?: ReactNode
  /**
   * Number of columns this field spans.
   * @zh 这个字段跨越的列数。
   */
  readonly span?: number
}

/** Descriptions 自有的属性。 */
interface DescriptionsOwnProps {
  /**
   * The fields: `label` and the value in `children`. To show a field conditionally, leave it out of the array.
   * @zh 各个字段：名称 `label` 与值 `children`。按条件显示的字段，不满足条件时不放进数组。
   */
  readonly items: readonly DescriptionsItem[]
  /**
   * Number of columns of equal width. By default it follows the width of the window: 1 below 576 px, 2 from
   * 576 px, 3 from 768 px and 4 from 1920 px. When the last row is not full, its last field takes the remaining
   * columns.
   * @zh 列数，各列等宽。默认随窗口宽度变化：576px 以下 1 列，576px 起 2 列，768px 起 3 列，1920px 起 4 列。最后一行
   * 排不满时，其中最后一个字段占满余下的列。
   */
  readonly column?: number
  /**
   * Size: `sm` in drawers and panels, where the fields are close together.
   * @zh 尺寸：`sm` 用于抽屉与面板中，字段排得更紧凑。
   * @default 'lg'
   */
  readonly size?: ControlSize
  /**
   * Test id, rendered as `data-testid`.
   * @zh 测试定位，输出为 `data-testid`。
   */
  readonly testId?: string
}

/**
 * Props of Descriptions.
 * @zh Descriptions 属性。
 */
export interface DescriptionsProps extends DescriptionsOwnProps {}

/**
 * A description list that shows groups of read-only "label: value" fields aligned in columns. Provide the fields
 * with `items`.
 *
 * It renders a native description list (`dl`): screen readers announce each name with its value.
 * @zh 描述列表：成组展示只读的「名称：值」字段，按列对齐。用 `items` 给出字段。
 *
 * 渲染为原生的描述列表（`dl`）：读屏逐个读出名称与对应的值。
 * @category Data
 * @usage Basic information on detail pages and in drawers, metadata of an API
 * @usageZh 详情页与抽屉中的基本信息、接口的元数据
 */
export function Descriptions({ items, column, size, testId }: DescriptionsProps) {
  const fixed =
    column !== undefined && Number.isFinite(column) && column >= 1 ? Math.floor(column) : undefined
  // 指定了列数时按每项 span 累计当前行已占列数；最后一项未指定 span 且行未排满时自动占满余下的列
  const spans: (number | undefined)[] = []
  if (fixed !== undefined) {
    let used = 0
    for (let i = 0; i < items.length; i++) {
      const raw = items[i]?.span
      const explicit =
        raw !== undefined && Number.isFinite(raw) && raw >= 1
          ? Math.min(fixed, Math.floor(raw))
          : undefined
      if (explicit !== undefined) {
        if (used + explicit > fixed) used = 0
        used = (used + explicit) % fixed
        spans.push(explicit > 1 ? explicit : undefined)
      } else if (i === items.length - 1) {
        const remaining = fixed - used
        spans.push(remaining > 1 ? remaining : undefined)
      } else {
        used = (used + 1) % fixed
        spans.push(undefined)
      }
    }
  } else {
    for (const item of items) {
      const raw = item.span
      const explicit =
        raw !== undefined && Number.isFinite(raw) && raw >= 1 ? Math.floor(raw) : undefined
      spans.push(explicit !== undefined && explicit > 1 ? explicit : undefined)
    }
  }
  return (
    <dl
      className={styles.descriptions}
      data-size={size}
      data-responsive={fixed === undefined ? '' : undefined}
      data-testid={testId}
      style={
        fixed === undefined ? undefined : ({ '--descriptions-columns': fixed } as CSSProperties)
      }
    >
      {items.map((item, index) => {
        const span = spans[index]
        return (
          <div
            key={item.key ?? index}
            className={styles.field}
            style={span !== undefined ? { gridColumn: `span ${span}` } : undefined}
          >
            <dt className={styles.label}>{item.label}</dt>
            <dd className={styles.value}>{item.children}</dd>
          </div>
        )
      })}
    </dl>
  )
}

// —— Tabs ——

/**
 * A tab of Tabs.
 * @zh Tabs 的一个标签。
 */
export interface TabsItem {
  /**
   * Unique key, passed to `onChange`.
   * @zh 唯一键，传给 `onChange`。
   */
  readonly key: string
  /**
   * Text of the tab.
   * @zh 标签的文字。
   */
  readonly label: ReactNode
  /**
   * Icon before the label: a name, or an icon component such as Lucide's `Settings`.
   * @zh 标签文字前的图标：图标名，或 Lucide 的 `Settings` 这样的图标组件。
   */
  readonly icon?: IconName | IconComponent
  /**
   * Disabled: shown but cannot be selected or focused with the arrow keys.
   * @zh 禁用：显示但不能选择，方向键也会跳过它。
   */
  readonly disabled?: boolean
  /**
   * Content shown while the tab is selected.
   * @zh 选中这个标签时显示的内容。
   */
  readonly children?: ReactNode
}

/** Tabs 自有的属性。 */
interface TabsOwnProps {
  /**
   * The tabs: `key`, `label`, optional `icon`, `disabled`, and the content in `children`.
   * @zh 各个标签：`key`、`label`、可选的 `icon` 与 `disabled`，以及内容 `children`。
   */
  readonly items: readonly TabsItem[]
  /**
   * Key of the selected tab (controlled): the tabs show it, and switching only calls `onChange`, so update it there.
   * Use it when the selected tab lives elsewhere, such as in the URL. The name pairs with `defaultActiveKey`.
   * @zh 选中的标签的 key（受控）：标签页显示它，切换时只调用 `onChange`，要在那里更新它。选中的标签保存在别处（如
   * URL 中）时使用。名称与 `defaultActiveKey` 成对。
   */
  readonly activeKey?: string
  /**
   * Key of the tab selected at first (uncontrolled); the first enabled tab by default.
   * @zh 最初选中的标签的 key（非受控），默认为第一个未禁用的标签。
   */
  readonly defaultActiveKey?: string
  /**
   * Called with the key of the newly selected tab.
   * @zh 切换标签时调用，参数是新选中的标签的 key。
   */
  readonly onChange?: (key: string) => void
  /**
   * Extra content shown at the end of the tab bar, such as an action button.
   * @zh 显示在标签栏末尾的附加内容，如操作按钮。
   */
  readonly extra?: ReactNode
  /**
   * Unmounts a tab panel after it finishes leaving instead of keeping it hidden in the DOM. By default (`false`),
   * visited panels stay mounted and hidden so their internal state is preserved when switching back.
   * @zh 离开动画结束后卸载隐藏的标签面板，而不是保留在 DOM 中。默认（`false`）保留已访问面板的挂载状态以便切回时保留内部状态。
   * @default false
   */
  readonly destroyOnHidden?: boolean
  /**
   * Test id, rendered as `data-testid`.
   * @zh 测试定位，输出为 `data-testid`。
   */
  readonly testId?: string
}

/**
 * Props of Tabs.
 * @zh Tabs 属性。
 */
export interface TabsProps extends TabsOwnProps {}

interface TabPanelEntry {
  readonly key: string
  readonly leaving: boolean
  readonly hidden: boolean
  readonly animateIn: boolean
}

function TabPanelView(props: {
  readonly id: string
  readonly labelledBy: string
  readonly leaving: boolean
  readonly hidden: boolean
  readonly animateIn: boolean
  readonly children: ReactNode
  readonly onExited: () => void
}) {
  const { id, labelledBy, leaving, hidden, animateIn, children, onExited } = props
  const panelRef = useRef<HTMLDivElement>(null)
  useExitTransition(panelRef, leaving, onExited)
  const hasContent = children !== undefined && children !== null && children !== false
  return (
    <div
      ref={panelRef}
      id={id}
      role="tabpanel"
      aria-labelledby={labelledBy}
      aria-hidden={leaving || undefined}
      hidden={hidden || undefined}
      inert={leaving || undefined}
      className={styles.tabPanel}
      data-entering={animateIn && !leaving && !hidden ? '' : undefined}
      data-leaving={leaving ? '' : undefined}
      data-empty={hasContent ? undefined : ''}
    >
      {children}
    </div>
  )
}

/**
 * 标签页选中下划线：量出当前标签相对标签栏的位置与宽度，写入滑块。切换时沿弹簧滑动；首次就位与容器尺寸或标签结构变化时
 * 立即跟上（不过渡），避免页面缩放时拖影。
 */
function useTabsIndicator(
  listRef: RefObject<HTMLDivElement | null>,
  indicatorRef: RefObject<HTMLSpanElement | null>,
  selectedKey: string,
  items: readonly TabsItem[],
) {
  const place = useCallback(
    (animate: boolean) => {
      const list = listRef.current
      const el = indicatorRef.current
      if (!list || !el) return
      const current = list.querySelector<HTMLElement>('[role="tab"][aria-selected="true"]')
      if (!current) {
        delete list.dataset.indicator
        return
      }
      const box = current.getBoundingClientRect()
      const area = list.getBoundingClientRect()
      const x = box.left - area.left + list.scrollLeft
      const instant = !animate || list.dataset.indicator === undefined
      if (instant) el.style.transition = 'none'
      el.style.transform = `translateX(${x}px)`
      el.style.width = `${box.width}px`
      if (instant) {
        // 让「不过渡」的位置先生效，再恢复过渡
        void el.offsetWidth
        el.style.transition = ''
      }
      list.dataset.indicator = ''
    },
    [listRef, indicatorRef],
  )

  useIsoLayoutEffect(() => {
    void selectedKey
    place(true)
  }, [place, selectedKey])

  const structure = items.map((item) => item.key).join('\0')
  useIsoLayoutEffect(() => {
    void structure
    place(false)
  }, [place, structure])

  useEffect(() => {
    const list = listRef.current
    if (!list || typeof ResizeObserver !== 'function') return
    let width = list.offsetWidth
    const observer = new ResizeObserver(() => {
      const next = list.offsetWidth
      if (next === width) return
      width = next
      place(false)
    })
    observer.observe(list)
    return () => observer.disconnect()
  }, [listRef, place])
}

/**
 * Tabs switch between several groups of sibling content in the same area, with the selection underline sliding
 * between tabs. Provide the tabs with `items`. The selected tab is uncontrolled (`defaultActiveKey`) or controlled
 * (`activeKey` with `onChange(key)`).
 *
 * **Interaction**: the selection underline slides between tabs along the spring, and the new content fades in
 * while the previous content fades out; the selected tab only changes color, it is not bolded, and the tab widths
 * stay the same; `Tab` moves focus to the current tab, `←` / `→` move focus between enabled tabs (skipping
 * `disabled` tabs), and `Enter` / `Space` switch to the focused tab.
 * @zh 标签页：在同一区域内切换几组平级内容，选中下划线在标签之间滑动。标签用 `items` 给出。选中的标签可以是非受控的
 * （`defaultActiveKey`），也可以是受控的（`activeKey` 配合 `onChange(key)`）。
 *
 * **交互**：选中下划线沿弹簧在标签之间滑动，新内容淡入、旧内容淡出；选中项只变色、不加粗，标签宽度不变；`Tab`
 * 聚焦到当前标签，`←` / `→` 在未禁用的标签之间移动焦点（跳过 `disabled` 项），`Enter` / `Space` 切换。
 * @category Basic
 * @usage Groups on a detail page (Overview / Related records), categories of a settings page
 * @usageZh 详情页的分组（基本信息 / 关联记录）、设置页的分类
 */
export function Tabs({
  items,
  activeKey,
  defaultActiveKey,
  onChange,
  extra,
  destroyOnHidden = false,
  testId,
}: TabsProps) {
  const baseId = useId()
  const listRef = useRef<HTMLDivElement>(null)
  const indicatorRef = useRef<HTMLSpanElement>(null)
  const firstEnabled = items.find((item) => !item.disabled)
  const [innerKey, setInnerKey] = useState(
    () => defaultActiveKey ?? firstEnabled?.key ?? items[0]?.key ?? '',
  )

  const selectedKey =
    activeKey !== undefined
      ? activeKey
      : items.some((item) => item.key === innerKey && !item.disabled)
        ? innerKey
        : (firstEnabled?.key ?? items[0]?.key ?? '')

  const firstEnabledIndex = items.findIndex((item) => !item.disabled)
  const hasSelectedEnabledTab = items.some((item) => item.key === selectedKey && !item.disabled)

  const [panels, setPanels] = useState<readonly TabPanelEntry[]>(() =>
    selectedKey ? [{ key: selectedKey, leaving: false, hidden: false, animateIn: false }] : [],
  )

  const activePanel = panels.find((panel) => !panel.leaving && !panel.hidden)
  if ((activePanel?.key ?? '') !== selectedKey) {
    const next: TabPanelEntry[] = []
    let reused = false
    for (const panel of panels) {
      if (panel.key === selectedKey) {
        next.push({ key: panel.key, leaving: false, hidden: false, animateIn: true })
        reused = true
      } else if (panel.hidden) {
        if (!destroyOnHidden) next.push(panel)
      } else {
        next.push({ key: panel.key, leaving: true, hidden: false, animateIn: panel.animateIn })
      }
    }
    if (!reused && selectedKey) {
      next.push({ key: selectedKey, leaving: false, hidden: false, animateIn: true })
    }
    setPanels(next)
  } else if (destroyOnHidden && panels.some((panel) => panel.hidden)) {
    setPanels(panels.filter((panel) => !panel.hidden))
  }

  useTabsIndicator(listRef, indicatorRef, selectedKey, items)

  const select = (item: TabsItem) => {
    if (item.disabled || item.key === selectedKey) return
    if (activeKey === undefined) setInnerKey(item.key)
    onChange?.(item.key)
  }

  const onTabListKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return
    const list = listRef.current
    if (!list) return
    const tabs = [...list.querySelectorAll<HTMLButtonElement>('[role="tab"]:not(:disabled)')]
    if (tabs.length === 0) return
    const at = tabs.indexOf(document.activeElement as HTMLButtonElement)
    if (at < 0) return
    const rtl = getComputedStyle(list).direction === 'rtl'
    let next = at
    if (event.key === 'Home') next = 0
    else if (event.key === 'End') next = tabs.length - 1
    else {
      const forward = event.key === 'ArrowRight' ? (rtl ? -1 : 1) : rtl ? 1 : -1
      next = (at + forward + tabs.length) % tabs.length
    }
    event.preventDefault()
    tabs[next]?.focus()
  }

  const destroyRef = useRef(destroyOnHidden)
  destroyRef.current = destroyOnHidden

  const finishLeaving = useCallback((key: string) => {
    setPanels((prev) => {
      if (destroyRef.current) return prev.filter((panel) => !(panel.key === key && panel.leaving))
      return prev.map((panel) =>
        panel.key === key && panel.leaving
          ? { key: panel.key, leaving: false, hidden: true, animateIn: false }
          : panel,
      )
    })
  }, [])

  const itemByKey = new Map(items.map((item, index) => [item.key, { item, index }]))
  const hasExtra = extra !== undefined && extra !== null && typeof extra !== 'boolean'

  return (
    <div className={styles.tabs} data-vl-tabs="" data-testid={testId}>
      <div className={styles.tabBar}>
        <div ref={listRef} role="tablist" className={styles.tabList} onKeyDown={onTabListKeyDown}>
          {items.map((item, index) => {
            const selected = item.key === selectedKey
            const tabbable =
              !item.disabled &&
              (selected || (!hasSelectedEnabledTab && index === firstEnabledIndex))
            return (
              <button
                key={item.key}
                id={`${baseId}-tab-${index}`}
                type="button"
                role="tab"
                disabled={item.disabled || undefined}
                aria-selected={selected}
                aria-controls={`${baseId}-panel-${index}`}
                tabIndex={tabbable ? 0 : -1}
                className={styles.tab}
                data-vl-tabs-tab=""
                onClick={() => select(item)}
              >
                {item.icon && (
                  <span className={styles.tabIcon}>
                    <AnyIcon icon={item.icon} size={14} />
                  </span>
                )}
                {item.label}
              </button>
            )
          })}
          <span
            ref={indicatorRef}
            className={styles.tabsIndicator}
            data-vl-tabs-indicator=""
            aria-hidden="true"
          />
        </div>
        {hasExtra && <div className={styles.tabExtra}>{extra}</div>}
      </div>
      <div className={styles.tabPanels}>
        {panels.map((entry) => {
          const found = itemByKey.get(entry.key)
          if (!found) return null
          return (
            <TabPanelView
              key={entry.key}
              id={`${baseId}-panel-${found.index}`}
              labelledBy={`${baseId}-tab-${found.index}`}
              leaving={entry.leaving}
              hidden={entry.hidden}
              animateIn={entry.animateIn}
              onExited={() => finishLeaving(entry.key)}
            >
              {found.item.children}
            </TabPanelView>
          )
        })}
      </div>
    </div>
  )
}

// —— Divider ——

/** Divider 自有的属性。 */
interface DividerOwnProps {
  /**
   * Direction of the line: `horizontal` (default) between blocks, `vertical` between inline actions or items.
   * @zh 分隔线的方向：`horizontal` 水平分隔区块（默认），`vertical` 垂直分隔行内操作或条目。
   * @default 'horizontal'
   */
  readonly orientation?: 'horizontal' | 'vertical'
  /**
   * Text in the middle of the line, such as a date in a message list (only with `orientation="horizontal"`).
   * @zh 线中间的文字，如消息列表中的日期（仅在 `orientation="horizontal"` 时显示）。
   */
  readonly children?: ReactNode
  /**
   * Shows the text in the regular body style instead of as a heading.
   * @zh 文字用普通正文样式，而不是标题样式。
   */
  readonly plain?: boolean
  /**
   * Test id, rendered as `data-testid`.
   * @zh 测试定位，输出为 `data-testid`。
   */
  readonly testId?: string
}

/**
 * Props of Divider.
 * @zh Divider 属性。
 */
export interface DividerProps extends DividerOwnProps {}

/**
 * A divider that separates content at the same level, horizontally (optionally with text, such as date separators
 * in a message list) or vertically between inline items. Prefer spacing and backgrounds to express hierarchy; use a
 * divider only when a line is really needed.
 * @zh 分隔线：分隔同一层级中的内容，可水平（可带文字，如消息列表的日期分隔）或垂直分隔行内项。
 * 层次优先用间距与底色区分，只有确实需要一条线时才用它。
 * @category Primitives
 * @usage Date separators in message lists, groups in menus and lists, inline toolbar separators
 * @usageZh 消息列表的日期分隔、菜单与列表中的分组、工具栏的行内分隔
 */
export function Divider({ orientation = 'horizontal', children, plain, testId }: DividerProps) {
  const textId = useId()
  if (orientation === 'vertical') {
    return (
      // biome-ignore lint/a11y/useSemanticElements: 行内垂直分隔线用于 Inline / 工具栏等短语上下文，hr 是块级元素不能嵌套其中
      <span
        role="separator"
        aria-orientation="vertical"
        className={styles.divider}
        data-orientation="vertical"
        data-testid={testId}
      />
    )
  }
  if (
    children === undefined ||
    children === null ||
    typeof children === 'boolean' ||
    children === ''
  )
    return <hr className={styles.divider} data-testid={testId} />
  // 带文字：分隔线的子元素对读屏是表现性的（不会读出），文字作为分隔线的名称
  return (
    // biome-ignore lint/a11y/useSemanticElements: hr 不能有子元素，带文字的分隔线只能是 role="separator" 的元素
    <div
      role="separator"
      aria-labelledby={textId}
      className={styles.divider}
      data-text=""
      data-plain={plain ? '' : undefined}
      data-testid={testId}
    >
      <span id={textId} className={styles.dividerText}>
        {children}
      </span>
    </div>
  )
}

// —— Timeline ——

/**
 * An event of a Timeline.
 * @zh Timeline 的一个事件。
 */
export interface TimelineItem {
  /**
   * Unique key; the position in the list by default.
   * @zh 唯一键，默认取在列表中的位置。
   */
  readonly key?: string
  /**
   * Content of the event.
   * @zh 事件的内容。
   */
  readonly content: ReactNode
  /**
   * Color of the dot by meaning: `neutral` for past or ended events, `accent` for the default, `success`,
   * `warning`, `danger` and `info` for statuses.
   * @zh 圆点按语义着色：`neutral` 用于已经过去或结束的事件，`accent` 为默认，`success`、`warning`、`danger`、`info`
   * 表示状态。
   * @default 'accent'
   */
  readonly tone?: 'neutral' | 'accent' | 'info' | 'success' | 'warning' | 'danger'
}

/** Timeline 自有的属性。 */
interface TimelineOwnProps {
  /**
   * The events, in chronological order.
   * @zh 各个事件，按时间顺序排列。
   */
  readonly items: readonly TimelineItem[]
  /**
   * Test id, rendered as `data-testid`.
   * @zh 测试定位，输出为 `data-testid`。
   */
  readonly testId?: string
}

/**
 * Props of Timeline.
 * @zh Timeline 属性。
 */
export interface TimelineProps extends TimelineOwnProps {}

/**
 * A timeline that shows events in chronological order. Provide the events with `items`; `tone` can distinguish
 * statuses.
 * @zh 时间线：按时间顺序展示事件，事件用 `items` 给出，可用 `tone` 区分状态。
 * @category Data
 * @usage Status change history, activity history, task progress
 * @usageZh 状态变更记录、操作历史、任务进度
 */
export function Timeline({ items, testId }: TimelineProps) {
  return (
    <ol className={styles.timeline} data-testid={testId}>
      {items.map((item, index) => (
        <li key={item.key ?? index} className={styles.event} data-tone={item.tone ?? 'accent'}>
          <div className={styles.eventContent}>{item.content}</div>
        </li>
      ))}
    </ol>
  )
}

// —— Skeleton ——

/** Skeleton 自有的属性。 */
interface SkeletonOwnProps {
  /**
   * Animates the placeholder with a shimmer.
   * @zh 占位带闪烁动画。
   */
  readonly active?: boolean
  /**
   * Shows a round placeholder for an avatar before the text.
   * @zh 在文字前显示头像的圆形占位。
   */
  readonly avatar?: boolean
  /**
   * Placeholder of a title line; `false` hides it, the object form sets its width (a number in pixels or a CSS
   * length such as `'50%'`).
   * @zh 标题行的占位：`false` 不显示，对象形式设置它的宽度（像素数或 CSS 长度，如 `'50%'`）。
   * @default true
   */
  readonly title?: boolean | { readonly width?: number | string }
  /**
   * Placeholder of the paragraph; `false` hides it, the object form sets the number of `rows` and their `width`
   * (one value for the last row, or one per row).
   * @zh 段落的占位：`false` 不显示，对象形式设置行数 `rows` 与宽度 `width`（一个值表示最后一行，或者每行一个值）。
   * @default true
   */
  readonly paragraph?:
    | boolean
    | {
        readonly rows?: number
        readonly width?: number | string | readonly (number | string)[]
      }
  /**
   * Shows the placeholder while true and `children` afterwards. Without `children`, the placeholder is always
   * shown.
   * @zh 为 true 时显示占位，之后显示 `children`。没有 `children` 时始终显示占位。
   * @default true
   */
  readonly loading?: boolean
  /**
   * Content shown once loading has finished (when `loading` is false).
   * @zh 加载完成后显示的内容（`loading` 为 false 时显示）。
   */
  readonly children?: ReactNode
  /**
   * Shows the placeholder immediately, without the 200 ms delayed appearance. Only use it when the skeleton is
   * controlled by useDelayedPending and mounted only while that is true, so the delay is not applied twice.
   * @zh 立即显示，不做 200ms 的延迟出现。只在骨架由 useDelayedPending 控制、在它为 true 时才挂载的场景使用，避免重复延迟。
   */
  readonly immediate?: boolean
  /**
   * Test id, rendered as `data-testid`.
   * @zh 测试定位，输出为 `data-testid`。
   */
  readonly testId?: string
}

/**
 * Props of Skeleton.
 * @zh Skeleton 属性。
 */
export interface SkeletonProps extends SkeletonOwnProps {}

const toCssLength = (value: number | string | undefined): string | undefined =>
  typeof value === 'number' ? `${value}px` : value

const isWidthList = (
  value: number | string | readonly (number | string)[] | undefined,
): value is readonly (number | string)[] => Array.isArray(value)

/**
 * A skeleton: a placeholder shaped like the final content while part of the page loads. For the first load of a
 * whole page, use PageSkeleton.
 *
 * **Interaction**: like Loading and PageSkeleton, the placeholder stays invisible after it appears and fades in
 * after 200 ms, so loads that finish quickly do not flash it; with useDelayedPending, a placeholder that has
 * appeared stays for at least 400 ms: `{query.isPending || showSkeleton ? <Skeleton /> : content}`. Not
 * interactive.
 * @zh 骨架：局部内容加载时的占位，形状接近最终内容。整页首次加载用 PageSkeleton。
 *
 * **交互**：与 Loading、PageSkeleton 一样，占位出现后先保持不可见，200ms 后才淡入，很快完成的加载不会闪出骨架；
 * 配合 useDelayedPending 保证占位一旦出现至少显示 400ms：`{query.isPending || showSkeleton ? <Skeleton /> : content}`。
 * 不可交互。
 * @category Feedback
 * @usage Partial loading in message lists, cards and panels
 * @usageZh 消息列表、卡片、面板内部的局部加载
 */
export function Skeleton({
  active,
  avatar,
  title = true,
  paragraph = true,
  loading = true,
  immediate,
  testId,
  children,
}: SkeletonProps) {
  if (!loading) return <>{children}</>

  const showTitle = title !== false
  const titleWidth =
    typeof title === 'object' && title.width !== undefined
      ? toCssLength(title.width)
      : avatar
        ? '50%'
        : '38%'

  const showParagraph = paragraph !== false
  const rowCount =
    typeof paragraph === 'object' && paragraph.rows !== undefined
      ? Math.max(0, Math.floor(paragraph.rows))
      : !avatar && showTitle
        ? 3
        : 2
  const widthSpec = typeof paragraph === 'object' ? paragraph.width : undefined

  const rowWidth = (index: number): string | undefined => {
    if (isWidthList(widthSpec)) return toCssLength(widthSpec[index])
    if (widthSpec !== undefined) {
      return index === rowCount - 1 ? toCssLength(widthSpec) : undefined
    }
    return rowCount > 1 && index === rowCount - 1 ? '61%' : undefined
  }

  const barClass = (own: string | undefined) => (active ? `${own} ${loadingCss.shimmer}` : own)

  return (
    <div
      className={
        immediate
          ? `${styles.skeleton} ${loadingCss.pending} ${loadingCss.immediate}`
          : `${styles.skeleton} ${loadingCss.pending}`
      }
      data-vl-skeleton=""
      data-active={active || undefined}
      data-immediate={immediate || undefined}
      data-testid={testId}
      aria-hidden="true"
    >
      {avatar && (
        <div
          className={barClass(styles.skeletonAvatar)}
          data-vl-skeleton-avatar=""
          data-vl-skeleton-bar=""
        />
      )}
      {(showTitle || (showParagraph && rowCount > 0)) && (
        <div className={styles.skeletonContent}>
          {showTitle && (
            <div
              className={barClass(styles.skeletonTitle)}
              data-vl-skeleton-title=""
              data-vl-skeleton-bar=""
              style={{ width: titleWidth }}
            />
          )}
          {showParagraph && rowCount > 0 && (
            <ul className={styles.skeletonParagraph}>
              {Array.from({ length: rowCount }, (_, index) => {
                const width = rowWidth(index)
                return (
                  <li
                    // biome-ignore lint/suspicious/noArrayIndexKey: 纯占位条没有业务标识，按行序稳定渲染
                    key={index}
                    className={barClass(styles.skeletonRow)}
                    data-vl-skeleton-bar=""
                    style={width ? { width } : undefined}
                  />
                )
              })}
            </ul>
          )}
        </div>
      )}
    </div>
  )
}
