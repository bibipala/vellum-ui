/**
 * 原生提示气泡：Tooltip、DisabledReasonTooltip、TooltipSuppressedContext 与内部共用的 FloatingTooltip
 * （DataTable 截断提示复用，不依赖 antd）。
 * 拆成独立模块避免与 basic.tsx 形成循环依赖，由 overlays.tsx 统一导出公开 API。
 */
import type { FocusEvent, MouseEvent, ReactElement, ReactNode, Ref, RefObject } from 'react'
import {
  cloneElement,
  createContext,
  Fragment,
  isValidElement,
  useCallback,
  useContext,
  useEffect,
  useId,
  useRef,
  useState,
} from 'react'
import { createPortal } from 'react-dom'
import {
  useOverlayContainer,
  useOverlayPresence,
  useOverlayZIndex,
  usePortalScopeProps,
} from './overlayStack.ts'
import styles from './overlays.module.css'
import type { Placement, VirtualRect } from './position.ts'
import { useFloatingPosition } from './position.ts'
import { useComposedRefs } from './refs.ts'
import { useReducedMotion } from './useReducedMotion.ts'

/** 弹层打开时只抑制触发区域的提示；门户内容重新启用提示，弹层内的说明仍可使用。组件库内部使用，不从入口导出。 */
export const TooltipSuppressedContext = createContext(false)

/** Tooltip 自有的属性。 */
interface TooltipOwnProps {
  /**
   * Text of the tooltip. Without it, no tooltip is shown.
   * @zh 提示的文字。没有时不显示提示。
   */
  readonly title?: ReactNode
  /**
   * Position of the tooltip relative to the trigger.
   * @zh 提示相对触发元素的位置。
   * @default 'top'
   */
  readonly placement?:
    | 'top'
    | 'topLeft'
    | 'topRight'
    | 'bottom'
    | 'bottomLeft'
    | 'bottomRight'
    | 'left'
    | 'right'
  /**
   * Delay before the tooltip appears on hover, in seconds.
   * @zh 悬停后提示出现前的延迟，单位为秒。
   * @default 0.5
   */
  readonly mouseEnterDelay?: number
  /**
   * What shows the tooltip: `hover`, `focus` (any focus, including from a click) or `click`. Keyboard focus shows
   * a hover tooltip as well.
   * @zh 显示提示的方式：`hover` 悬停、`focus` 聚焦（包括点击得到的焦点）、`click` 点击。悬停提示在键盘聚焦时同样显示。
   * @default 'hover'
   */
  readonly trigger?: 'hover' | 'focus' | 'click' | readonly ('hover' | 'focus' | 'click')[]
  /**
   * Whether the tooltip is open (controlled).
   * @zh 提示气泡是否显示（受控）。
   */
  readonly open?: boolean
  /**
   * Whether the tooltip is open at first (uncontrolled).
   * @zh 提示气泡最初是否显示（非受控）。
   * @default false
   */
  readonly defaultOpen?: boolean
  /**
   * Called when the tooltip opens or closes.
   * @zh 提示气泡打开或关闭时调用。
   */
  readonly onOpenChange?: (open: boolean) => void
  /**
   * Test id, rendered as `data-testid` on the tooltip popup.
   * @zh 测试定位，输出为提示气泡弹层的 `data-testid`。
   */
  readonly testId?: string
  /**
   * The trigger: one element that accepts events and a ref.
   * @zh 触发元素：一个能接收事件与 ref 的元素。
   */
  readonly children?: ReactNode
}

/**
 * Props of Tooltip.
 * @zh Tooltip 属性。
 */
export interface TooltipProps extends TooltipOwnProps {}

/** 提示「热」的时长：一个提示关闭后这段时间内悬停另一个，立即出现（连续悬停时立即切换）。 */
const TOOLTIP_WARM_MS = 300
/** 指针离开触发元素后短暂保留提示（ms），允许指针移到提示本身上（WCAG 1.4.13 Hoverable）。 */
const TOOLTIP_LEAVE_MS = 100

/** 提示的全局状态：当前打开的提示，与最近一次关闭的时间。 */
const tooltipState: { current: { close: () => void } | null; closedAt: number } = {
  current: null,
  closedAt: Number.NEGATIVE_INFINITY,
}

const tooltipWarm = () =>
  tooltipState.current !== null || Date.now() - tooltipState.closedAt < TOOLTIP_WARM_MS

/** 从节点或组件句柄中取出 DOM 元素。 */
export function toDomElement(node: unknown): Element | null {
  if (node instanceof Element) return node
  if (node && typeof node === 'object') {
    const rec = node as { nativeElement?: unknown; input?: unknown }
    if (rec.nativeElement instanceof Element) return rec.nativeElement
    if (rec.input instanceof Element) return rec.input
  }
  return null
}

/** 合并空格分隔的 ARIA id 列表，避免覆盖已有的 `aria-describedby`。 */
export function joinAriaIds(
  existing: string | undefined,
  added: string | undefined,
): string | undefined {
  if (!added) return existing
  if (!existing) return added
  const parts = existing.split(/\s+/).filter(Boolean)
  if (parts.includes(added)) return existing
  return `${existing} ${added}`
}

type TriggerProps = {
  ref?: Ref<unknown>
  onMouseEnter?: (e: MouseEvent<HTMLElement>) => void
  onMouseLeave?: (e: MouseEvent<HTMLElement>) => void
  onFocus?: (e: FocusEvent<HTMLElement>) => void
  onBlur?: (e: FocusEvent<HTMLElement>) => void
  onClick?: (e: MouseEvent<HTMLElement>) => void
  'aria-describedby'?: string
}

/** 组件库内部：受控原生提示浮层（供 Tooltip 与 DataTable 截断提示共用）。不从入口导出。 */
export function FloatingTooltip(props: {
  readonly open: boolean
  readonly title: ReactNode
  readonly anchorEl?: Element | null
  readonly virtualRect?: VirtualRect | null
  readonly placement?: Placement
  readonly id?: string
  readonly testId?: string
  readonly nonInteractive?: boolean
  readonly onMouseEnter?: () => void
  readonly onMouseLeave?: () => void
  readonly popupRef?: RefObject<HTMLDivElement | null>
}) {
  const {
    open,
    title,
    anchorEl = null,
    virtualRect = null,
    placement = 'top',
    id,
    testId,
    nonInteractive,
    onMouseEnter,
    onMouseLeave,
    popupRef: externalPopupRef,
  } = props
  const reducedMotion = useReducedMotion()
  const container = useOverlayContainer()
  const scopeProps = usePortalScopeProps()
  const innerRef = useRef<HTMLDivElement | null>(null)
  const targetRef = externalPopupRef ?? innerRef
  const updatePositionRef = useRef<() => void>(() => {})
  const { mounted, isOpen, isLeaving } = useOverlayPresence(open, targetRef, reducedMotion, {
    beforeEnter: () => updatePositionRef.current(),
  })
  const updatePosition = useFloatingPosition({
    active: mounted && !isLeaving,
    anchorEl,
    virtualRect,
    floatingRef: targetRef,
    placement,
    offset: 6,
    padding: 8,
  })
  updatePositionRef.current = updatePosition
  const zOffset = useOverlayZIndex(mounted)

  // 离场期间保留上一次文字，避免淡出瞬间变空
  const lastTitle = useRef(title)
  if (open) lastTitle.current = title

  if (!mounted || !container) return null
  return createPortal(
    <div
      ref={targetRef}
      id={id}
      role="tooltip"
      className={styles.tooltip}
      style={{ zIndex: `calc(var(--vl-z-overlay) + ${zOffset})` }}
      data-vl-floating="tooltip"
      data-open={isOpen ? '' : undefined}
      data-leaving={isLeaving ? '' : undefined}
      data-non-interactive={nonInteractive ? '' : undefined}
      data-testid={testId}
      onMouseEnter={nonInteractive ? undefined : onMouseEnter}
      onMouseLeave={nonInteractive ? undefined : onMouseLeave}
      {...scopeProps}
    >
      {open ? title : lastTitle.current}
    </div>,
    container,
  )
}

/**
 * Tooltip: a short explanation shown on hover or focus. By default it appears after 500 ms, so it does not flash
 * when the pointer passes over. Icon buttons have a tooltip of their own and need no Tooltip around them. Use it
 * to show the full text only when the text is actually truncated.
 *
 * **Interaction**: appears after hovering for 500 ms; hovering another one while a tooltip is open or has just
 * closed (within 300 ms) switches to it immediately. Appears immediately on keyboard focus and disappears on blur
 * or `Esc`; focus from a mouse click does not show it immediately. While a Dropdown or Popover on the same
 * trigger is open, its tooltip stays hidden so that it does not cover the popup's actions.
 * @zh 提示气泡：悬停或聚焦时显示简短说明，默认延迟 500ms 出现，避免划过时闪烁。
 * 图标按钮自带提示，不必再包 Tooltip。只有文字真的被截断时才用它显示完整内容。
 *
 * **交互**：悬停 500ms 后出现；一个提示刚打开或刚关闭时（300ms 内）悬停另一个，立即切换过去；
 * 键盘聚焦时立即出现，失焦或 `Esc` 时消失；鼠标点击得到的焦点不会让提示立即出现。同一触发元素的 Dropdown 或
 * Popover 打开期间，提示保持隐藏，不遮挡弹层中的操作。
 * @category Basic
 * @usage Explaining why something is disabled, the meaning of icons or abbreviations, the full text of truncated labels
 * @usageZh 解释禁用原因、补充图标或缩写的含义、显示被截断的完整文字
 */
export function Tooltip(input: TooltipProps) {
  const {
    title,
    placement = 'top',
    mouseEnterDelay = 0.5,
    trigger = 'hover',
    open: openProp,
    defaultOpen = false,
    onOpenChange,
    testId,
    children,
  } = input
  const suppressed = useContext(TooltipSuppressedContext)
  const suppressedRef = useRef(suppressed)
  suppressedRef.current = suppressed
  const tooltipId = useId()
  const [innerOpen, setInnerOpen] = useState(defaultOpen)
  const open = openProp ?? innerOpen
  const openRef = useRef(open)
  openRef.current = open
  const [triggerEl, setTriggerEl] = useState<Element | null>(null)
  const triggerElRef = useRef<Element | null>(null)
  const popupElRef = useRef<HTMLDivElement | null>(null)
  const enterTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const leaveTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)

  const triggers = typeof trigger === 'string' ? [trigger] : trigger
  const hasHover = triggers.includes('hover')
  const hasFocus = triggers.includes('focus')
  const hasClick = triggers.includes('click')
  const noTitle = title === undefined || title === null || title === false || title === ''
  const effectiveOpen = open && !suppressed && !noTitle

  const clearEnter = useCallback(() => {
    if (enterTimer.current !== undefined) {
      clearTimeout(enterTimer.current)
      enterTimer.current = undefined
    }
  }, [])
  const clearLeave = useCallback(() => {
    if (leaveTimer.current !== undefined) {
      clearTimeout(leaveTimer.current)
      leaveTimer.current = undefined
    }
  }, [])
  const clearTimers = useCallback(() => {
    clearEnter()
    clearLeave()
  }, [clearEnter, clearLeave])

  const setOpenState = useCallback(
    (next: boolean) => {
      if (openRef.current === next) return
      if (openProp === undefined) setInnerOpen(next)
      onOpenChange?.(next)
    },
    [openProp, onOpenChange],
  )

  const closeNow = useCallback(() => {
    clearTimers()
    setOpenState(false)
  }, [clearTimers, setOpenState])

  // 全局热切换：打开新提示时上一个立即让位；被弹层抑制而关闭时不记为「热」
  useEffect(() => {
    if (!effectiveOpen) return
    const me = { close: closeNow }
    if (tooltipState.current && tooltipState.current !== me) tooltipState.current.close()
    tooltipState.current = me
    return () => {
      if (tooltipState.current === me) tooltipState.current = null
      if (!suppressedRef.current) tooltipState.closedAt = Date.now()
    }
  }, [effectiveOpen, closeNow])

  useEffect(() => {
    if (suppressed || noTitle) closeNow()
  }, [suppressed, noTitle, closeNow])

  useEffect(() => clearTimers, [clearTimers])

  // Esc 关闭提示（WCAG 1.4.13 Dismissible）；点击触发时点击外部关闭
  useEffect(() => {
    if (!effectiveOpen) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeNow()
    }
    window.addEventListener('keydown', onKeyDown)
    let onPointerDown: ((e: PointerEvent) => void) | undefined
    if (hasClick) {
      onPointerDown = (e: PointerEvent) => {
        const target = e.target as Node | null
        if (!target) return
        if (triggerElRef.current?.contains(target) || popupElRef.current?.contains(target)) return
        closeNow()
      }
      document.addEventListener('pointerdown', onPointerDown, true)
    }
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      if (onPointerDown) document.removeEventListener('pointerdown', onPointerDown, true)
    }
  }, [effectiveOpen, hasClick, closeNow])

  const setTriggerNode = useCallback((node: unknown) => {
    const dom = toDomElement(node)
    triggerElRef.current = dom
    setTriggerEl((prev) => (prev === dom ? prev : dom))
  }, [])

  const captureFromEvent = (target: EventTarget | null) => {
    if (!triggerElRef.current && target instanceof Element) {
      triggerElRef.current = target
      setTriggerEl(target)
    }
  }

  const scheduleLeave = useCallback(() => {
    clearEnter()
    clearLeave()
    leaveTimer.current = setTimeout(() => {
      leaveTimer.current = undefined
      setOpenState(false)
    }, TOOLTIP_LEAVE_MS)
  }, [clearEnter, clearLeave, setOpenState])

  const handleMouseEnter = (e: MouseEvent<HTMLElement>) => {
    captureFromEvent(e.currentTarget)
    if (!hasHover || suppressed || noTitle) return
    clearLeave()
    if (open) return
    const delayMs = mouseEnterDelay * 1000
    if (tooltipWarm() || delayMs <= 0) {
      clearEnter()
      setOpenState(true)
    } else {
      clearEnter()
      enterTimer.current = setTimeout(() => {
        enterTimer.current = undefined
        if (!suppressedRef.current) setOpenState(true)
      }, delayMs)
    }
  }

  const handleMouseLeave = () => {
    if (!hasHover) return
    clearEnter()
    if (open) scheduleLeave()
  }

  const handleFocus = (e: FocusEvent<HTMLElement>) => {
    captureFromEvent(e.currentTarget)
    if (suppressed || noTitle) return
    if (hasFocus) {
      clearTimers()
      setOpenState(true)
    } else if (hasHover && e.currentTarget.matches(':focus-visible')) {
      // 键盘焦点立即显示；鼠标点击得到的焦点仍按悬停延迟
      clearTimers()
      setOpenState(true)
    }
  }

  const handleBlur = () => {
    if (hasFocus || hasHover) closeNow()
  }

  const handleClick = (e: MouseEvent<HTMLElement>) => {
    captureFromEvent(e.currentTarget)
    if (!hasClick || suppressed || noTitle) return
    clearTimers()
    setOpenState(!openRef.current)
  }

  const canAttach = isValidElement<TriggerProps>(children) && children.type !== Fragment
  const childRef = canAttach ? children.props.ref : undefined
  const composedRef = useComposedRefs(setTriggerNode, childRef)

  let triggerNode: ReactNode
  if (canAttach) {
    const own = children.props
    triggerNode = cloneElement(children, {
      ref: composedRef,
      'aria-describedby': joinAriaIds(
        own['aria-describedby'],
        effectiveOpen ? tooltipId : undefined,
      ),
      onMouseEnter: (e: MouseEvent<HTMLElement>) => {
        own.onMouseEnter?.(e)
        handleMouseEnter(e)
      },
      onMouseLeave: (e: MouseEvent<HTMLElement>) => {
        own.onMouseLeave?.(e)
        handleMouseLeave()
      },
      onFocus: (e: FocusEvent<HTMLElement>) => {
        own.onFocus?.(e)
        handleFocus(e)
      },
      onBlur: (e: FocusEvent<HTMLElement>) => {
        own.onBlur?.(e)
        handleBlur()
      },
      ...(hasClick
        ? {
            onClick: (e: MouseEvent<HTMLElement>) => {
              own.onClick?.(e)
              handleClick(e)
            },
          }
        : {}),
    })
  } else if (children !== undefined && children !== null && typeof children !== 'boolean') {
    triggerNode = (
      // biome-ignore lint/a11y/noStaticElementInteractions: 纯文本或非元素触发内容的包裹元素
      // biome-ignore lint/a11y/useKeyWithClickEvents: 仅用于包裹非元素触发内容
      <span
        ref={setTriggerNode}
        className={styles.triggerSpan}
        aria-describedby={effectiveOpen ? tooltipId : undefined}
        onMouseEnter={handleMouseEnter}
        onMouseLeave={handleMouseLeave}
        onFocus={handleFocus}
        onBlur={handleBlur}
        onClick={hasClick ? handleClick : undefined}
      >
        {children}
      </span>
    )
  } else {
    triggerNode = children
  }

  return (
    <>
      {triggerNode}
      <FloatingTooltip
        open={effectiveOpen}
        title={title}
        anchorEl={triggerEl}
        placement={placement}
        id={tooltipId}
        testId={testId}
        popupRef={popupElRef}
        onMouseEnter={hasHover ? clearLeave : undefined}
        onMouseLeave={hasHover ? scheduleLeave : undefined}
      />
    </>
  )
}

/**
 * 组件库内部：给禁用的按钮包上「禁用原因」提示（Button、IconButton 的 `disabledReason`），不从入口导出。
 * 悬停（500ms 后）或键盘聚焦时显示。原因另外渲染在一个隐藏元素里，由按钮的 `aria-describedby` 引用（id 由调用方传入），
 * 读屏随时能读到；气泡里的文字对读屏隐藏，避免气泡打开时读两遍。
 */
export function DisabledReasonTooltip(props: {
  /**
   * 隐藏说明元素的 id，与按钮的 `aria-describedby` 一致。
   * 省略时由调用方自己把隐藏说明渲染在触发元素内部，避免向父容器多出一个兄弟节点。
   */
  readonly id?: string
  /** 禁用原因。 */
  readonly reason: string
  /** 气泡中显示的文字，默认就是原因。 */
  readonly tip?: ReactNode
  /** 按钮（必须能接收鼠标与焦点事件，即不能是原生 disabled）。 */
  readonly children: ReactElement
}) {
  const tooltip = (
    <Tooltip
      title={<span aria-hidden="true">{props.tip ?? props.reason}</span>}
      trigger={['hover', 'focus']}
    >
      {props.children}
    </Tooltip>
  )
  if (props.id === undefined) return tooltip
  return (
    <>
      {tooltip}
      <span id={props.id} hidden>
        {props.reason}
      </span>
    </>
  )
}
