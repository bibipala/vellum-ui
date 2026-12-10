/**
 * 消息列表：虚拟化（只渲染可见的消息，DOM 节点数与消息数量无关，行高可变），贴底滚动。
 *
 * 贴底由 TanStack Virtual 的「以末端为锚」完成（`anchorTo: 'end'`）：位于末端时，新消息与正在增长的最后一条消息
 * 都让视图保持在末端；顶部插入更早的消息时按可见的那一条保持位置，不跳动。本组件在此之上加「用户意图」：
 * 滚轮、触摸、键盘向上，或拖动滚动条时立即暂停贴底（把末端阈值设为 -1，虚拟化库就不再跟随），显示「回到最新」；
 * 滚回末端时恢复。滚动停下后视图不在末端（如焦点移到上方的消息、页内查找），同样暂停。
 *
 * 读屏：列表不是实时区域（虚拟化时向上滚动会挂载旧消息，实时区域会把它们当作新内容读出来）。生成中列表带
 * `aria-busy`，回复完成时由一个礼貌的状态区读一次这条回复（文字由 getAnnouncement 从数据给出），不逐字播报。
 */
import { useVirtualizer } from '@tanstack/react-virtual'
import { ArrowDown, LoaderCircle } from 'lucide-react'
import type {
  FocusEvent,
  KeyboardEvent,
  PointerEvent,
  ReactNode,
  Ref,
  RefObject,
  TouchEvent,
  WheelEvent,
} from 'react'
import {
  memo,
  useCallback,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  useState,
} from 'react'
import { useT } from '../../i18n/index.ts'
import { Glyph } from '../glyph.tsx'
import type { BaseProps } from '../layout.tsx'
import loadingCss from '../loading.module.css'
import { useExitTransition } from '../useExitTransition.ts'
import type { ItemKey } from '../virtual.ts'
import { useItemKey, useRetainedFocus, useRetainedRange } from '../virtual.ts'
import hidden from '../visually-hidden.module.css'
import styles from './message-list.module.css'

/** 离末端多近算「在末端」（像素）：在这个范围内，新内容让视图跟到末端，用户滚回这里恢复贴底。 */
const END_THRESHOLD = 24
/** 平滑滚到底部时的兜底清除时长（毫秒），兼容不支持 scrollend 的旧版 WebKitGTK。 */
const SMOOTH_FALLBACK_MS = 1200

/** 离末端的距离（像素）：直接从滚动元素读取，与虚拟化库写入的总高度一致。 */
function distanceFromEndOf(el: HTMLElement | null): number {
  return el ? Math.max(el.scrollHeight - el.clientHeight - el.scrollTop, 0) : 0
}

/** 事件目标是否在消息内部某个还能向上滚动的容器（如长代码块）里。 */
function canNestedScrollUp(target: EventTarget | null, boundary: HTMLElement | null): boolean {
  let node = target instanceof Element ? target : null
  while (node && node !== boundary) {
    if (node.scrollTop > 0 && node.scrollHeight > node.clientHeight) {
      const overflowY = getComputedStyle(node).overflowY
      if (overflowY === 'auto' || overflowY === 'scroll' || overflowY === 'overlay') return true
    }
    node = node.parentElement
  }
  return false
}

/**
 * Controls the scrolling of a MessageList through `ref`.
 * @zh 通过 ref 控制 MessageList 的滚动。
 */
export interface MessageListHandle {
  /**
   * Scrolls to the end and follows new content again, for example after sending a message. `smooth` animates the
   * scroll (it jumps when motion is reduced).
   * @zh 滚动到末端并恢复贴底，如发送消息之后。`smooth` 为平滑滚动（减少动态效果时直接跳到末端）。
   */
  scrollToEnd(options?: { readonly smooth?: boolean }): void
  /**
   * Scrolls to a message; following pauses unless it ends at the end.
   * @zh 滚动到某条消息；不在末端时暂停贴底。
   */
  scrollToIndex(index: number, align?: 'start' | 'center' | 'end'): void
  /**
   * Whether the view is at the end (within 24 px).
   * @zh 视图是否在末端（24px 以内）。
   */
  isAtEnd(): boolean
}

/** MessageList 两种用法共有的属性。 */
interface MessageListCommonProps<T> extends Pick<BaseProps, 'testId'> {
  /**
   * The messages, oldest first.
   * @zh 消息，最早的在前。
   */
  readonly items: readonly T[]
  /**
   * Stable key of a message (such as its ID); keeps the position when earlier messages are inserted.
   * @zh 消息的稳定键（如消息 ID）；在前面插入更早的消息时据此保持位置。
   */
  readonly getKey: (item: T, index: number) => string
  /**
   * Renders a message, usually a Message. A message is rendered again when the item, its index or this function
   * changes: an inline function updates every visible message on each render, a stable function (`useCallback`)
   * must change when other data it reads changes.
   * @zh 渲染一条消息，通常是 Message。消息本身、它的位置或这个函数变化时重新渲染：内联函数在每次渲染时更新所有可见的消息；
   * 稳定的函数（`useCallback`）在它读取的其他数据变化时也要随之变化。
   */
  readonly renderItem: (item: T, index: number) => ReactNode
  /**
   * Estimated height of a message in pixels, used until it is measured.
   * @zh 消息的估计高度（像素），测量之前使用。
   * @default 120
   */
  readonly estimateSize?: number
  /**
   * Number of messages rendered outside the visible area on each side (overscan).
   * @zh 可视区域两侧额外渲染的消息数。
   * @default 4
   */
  readonly overscan?: number
  /**
   * Called while the person scrolls near the top (within half the visible height), to load earlier messages.
   * Insert them at the start of `items`; the visible messages stay in place. Leave it out when there is nothing
   * more to load.
   * @zh 向上滚动到顶部附近（可见高度的一半以内）时调用，用于加载更早的消息。把它们插到 `items` 的开头，可见的消息位置不变。
   * 没有更早的消息时不要传。
   */
  readonly onReachStart?: () => void
  /**
   * Shows "Loading earlier messages" at the top and stops calling `onReachStart` while true.
   * @zh 为 true 时在顶部显示「正在加载更早的消息」，并且不再调用 `onReachStart`。
   */
  readonly loadingStart?: boolean
  /**
   * Shown when there are no messages, such as a welcome text with PromptSuggestions.
   * @zh 没有消息时显示，如欢迎语与 PromptSuggestions。
   */
  readonly empty?: ReactNode
  /**
   * Accessible name of the list; "Conversation" by default.
   * @zh 列表的读屏名称，默认「对话」。
   */
  readonly 'aria-label'?: string
  /**
   * Handle to scroll to the end, scroll to an index, or check whether the list is at the end.
   * @zh 用于滚动到末端、滚动到指定项或检查是否在末端的句柄。
   */
  readonly ref?: Ref<MessageListHandle>
}

/**
 * Finished messages (default)
 * A list without a reply being generated, such as a history. Nothing is announced to screen readers.
 * @zh 已完成的消息（默认）
 * 没有正在生成的回复的列表，如历史记录。不向读屏播报。
 */
interface MessageListStaticProps<T> extends MessageListCommonProps<T> {
  /**
   * Set while the last message is being generated: the list is marked `aria-busy`, and when it turns off, screen
   * readers hear `getAnnouncement` of the last message once (instead of every piece as it arrives).
   * @zh 最后一条消息生成中时设置：列表标记为 `aria-busy`；变回 false 时读屏读一次 `getAnnouncement` 给出的最后一条消息
   * （而不是逐段播报）。
   */
  readonly streaming?: false
  /**
   * With `streaming`: the text that screen readers hear when the reply is finished.
   * @zh 与 `streaming` 一起使用：回复完成时读屏读出的文字。
   */
  readonly getAnnouncement?: undefined
}

/**
 * Streamed replies: `streaming`
 * The last message can be generated while it is shown. Screen readers are not interrupted by every piece: the list is
 * `aria-busy` while `streaming`, and when it turns off they hear the text that `getAnnouncement` returns for the
 * last message, once. The text comes from the data, so the finished reply is announced even when it is scrolled out
 * of view and not rendered, and two identical replies in a row are both announced.
 * @zh 流式回复：`streaming`
 * 最后一条消息可以一边显示一边生成。读屏不会被每一段打断：`streaming` 时列表为 `aria-busy`，变回 false 时读一次
 * `getAnnouncement` 为最后一条消息返回的文字。文字来自数据，所以回复滚出视野、没有渲染时也会播报，连续两条相同的回复
 * 也都会播报。
 */
interface MessageListStreamingProps<T> extends MessageListCommonProps<T> {
  /**
   * Set while the last message is being generated: the list is marked `aria-busy`, and when it turns off, screen
   * readers hear `getAnnouncement` of the last message once (instead of every piece as it arrives).
   * @zh 最后一条消息生成中时设置：列表标记为 `aria-busy`；变回 false 时读屏读一次 `getAnnouncement` 给出的最后一条消息
   * （而不是逐段播报）。
   */
  readonly streaming?: boolean
  /**
   * The text that screen readers hear once when the reply is finished (`streaming` turns off), for the last
   * message: usually its text, or a short note for a reply that failed or was stopped. For a reply in Markdown, give
   * the text without the markup when you have it, since screen readers may read the markup characters. Return
   * `undefined` to announce nothing.
   * @zh 回复完成（`streaming` 变回 false）时读屏读一次的文字，参数是最后一条消息：通常是它的文字，失败或被停止的回复给一句
   * 简短的说明。Markdown 格式的回复，有不带标记的文字时用它，否则读屏可能读出标记符号。返回 `undefined` 时不播报。
   */
  readonly getAnnouncement: (item: T) => string | undefined
}

/**
 * Props of MessageList: finished messages by default; with `streaming`, a reply that is being generated, announced
 * once to screen readers with `getAnnouncement` when it is finished.
 * @zh MessageList 属性：默认是已完成的消息；`streaming` 时最后一条回复正在生成，完成时用 `getAnnouncement` 向读屏播报一次。
 */
export type MessageListProps<T> = MessageListStaticProps<T> | MessageListStreamingProps<T>

/** 完成播报：每次完成都是一个新的播报（序号不同），文字与上一次相同时也会重新读出。 */
interface Announcement {
  readonly id: number
  readonly text: string
}

/** 「减少动态效果」：系统设置或应用内开关（ThemeProvider 把动效时长令牌设为 0）。 */
function prefersReducedMotion(el: Element): boolean {
  const base = getComputedStyle(el).getPropertyValue('--vl-motion-duration-base').trim()
  if (base === '0ms' || base === '0s' || base === '0') return true
  return typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches
}

/** 按键是否在可编辑元素中（其中的方向键移动光标，不滚动列表）。 */
function isEditable(target: EventTarget): boolean {
  if (!(target instanceof HTMLElement)) return false
  return (
    target.isContentEditable ||
    target.tagName === 'INPUT' ||
    target.tagName === 'TEXTAREA' ||
    target.tagName === 'SELECT'
  )
}

/**
 * 一行的内容。滚动引起的重新渲染（可见范围变化）中，使用方的属性没有变（同一个 renderItem、同一条消息），已经在屏幕上的
 * 消息不必重新渲染，只挂载新进入的消息；流式输出时使用方重新渲染，renderItem 是新的函数，各行照常更新。
 */
const RowContent = memo(function RowContent<T>(props: {
  readonly item: T
  readonly index: number
  readonly render: (item: T, index: number) => ReactNode
}) {
  return props.render(props.item, props.index)
}) as <T>(props: {
  readonly item: T
  readonly index: number
  readonly render: (item: T, index: number) => ReactNode
}) => ReactNode

/**
 * 浮起的胶囊（「回到最新」、加载更早的消息）是否挂载：显示时挂载，沿弹簧浮起（起点见样式的 @starting-style）；隐藏后
 * 保留到 `ref` 元素的离场过渡结束再卸载（「减少动态效果」时立即卸载）。淡出途中再显示，从当前的状态折返。
 */
function usePresence(show: boolean, ref: RefObject<HTMLElement | null>): boolean {
  const [mounted, setMounted] = useState(show)
  if (show && !mounted) setMounted(true)
  useExitTransition(ref, mounted && !show, () => setMounted(false))
  return mounted
}

/**
 * A virtualized list of messages that stays at the latest message: only the visible messages are rendered (the
 * number of DOM nodes does not depend on the number of messages, and heights can vary), and new messages or a
 * reply that is still growing keep the view at the end. The height comes from the parent.
 *
 * **Interaction**: it opens at the end. Scrolling up (wheel, touch, keyboard or the scroll bar) pauses following
 * and shows "Back to latest" at the bottom center, with the number of new messages; pressing it scrolls smoothly to
 * the end (it jumps when motion is reduced) and follows again, and so does scrolling back to the end. Earlier
 * messages inserted at the start (`onReachStart`) do not move the visible ones. The list can be focused with `Tab`
 * and scrolled with the arrow keys, `Page Up` / `Page Down` and `Home` / `End`. Screen readers are not interrupted
 * by every piece of a reply: the list is `aria-busy` while `streaming`, and the finished reply is announced once,
 * with the text that `getAnnouncement` returns for it.
 * @zh 虚拟化的消息列表，停留在最新的消息上：只渲染可见的消息（DOM 节点数与消息数量无关，高度可以不同），新消息与仍在增长
 * 的回复都让视图保持在末端。高度由父元素决定。
 *
 * **交互**：打开时就在末端。向上滚动（滚轮、触摸、键盘、滚动条）会暂停贴底，并在底部居中显示「回到最新」与新消息数；按下后
 * 平滑滚到末端（减少动态效果时直接跳过去）并恢复贴底，自己滚回末端也会恢复。在开头插入更早的消息（`onReachStart`）时，
 * 可见的消息不会移动。列表可以用 `Tab` 聚焦，用方向键、`Page Up` / `Page Down`、`Home` / `End` 滚动。读屏不会被回复的
 * 每一段打断：`streaming` 时列表为 `aria-busy`，回复完成后读一次 `getAnnouncement` 为它返回的文字。
 * @category AI
 * @usage AI chat conversations, long chat histories with earlier messages loaded on scroll
 * @usageZh AI 对话、向上滚动加载更早消息的长聊天记录
 */
export function MessageList<T>(props: MessageListProps<T>) {
  const { items, getKey, renderItem, estimateSize = 120, overscan = 4, ref } = props
  const t = useT()
  const scrollRef = useRef<HTMLElement>(null)
  // 贴底：React 状态驱动外观与虚拟化库的阈值；ref 供事件处理中同步读取
  const [following, setFollowing] = useState(true)
  const followingRef = useRef(true)
  const [jump, setJump] = useState({ visible: false, count: 0 })
  const jumpRef = useRef<HTMLButtonElement>(null)
  const jumpMounted = usePresence(jump.visible, jumpRef)
  // 离场中的「回到最新」保持隐藏前的文字（新消息数），淡出时不变短
  const [shownJump, setShownJump] = useState(jump)
  if (jump.visible && shownJump !== jump) setShownJump(jump)
  const loadingRef = useRef<HTMLDivElement>(null)
  const loadingMounted = usePresence(Boolean(props.loadingStart), loadingRef)
  // 暂停时最后一条消息的键：之后追加的消息数显示在「回到最新」上
  const pausedLastKey = useRef<ItemKey | null>(null)
  const dragging = useRef(false)
  // 拖动滚动条时，最后一次滚动是否到了末端
  const dragAtEnd = useRef(false)
  const releaseDragRef = useRef<(() => void) | null>(null)
  const smoothing = useRef(false)
  const smoothTimer = useRef<number | null>(null)
  const wasScrolling = useRef(false)
  const touchY = useRef<number | null>(null)
  // 顶部加载边沿锁存：进入顶部附近只触发一次，滚离顶部或一次加载结束后才重新打开
  const startReached = useRef(false)
  // 上一次滚动位置与上限：用于在 Linux GTK 悬浮滚动条（clientWidth === offsetWidth）下识别用户主动向上滚动
  const prevScroll = useRef({ top: 0, max: 0, ready: false })

  // 取键函数只在消息变化时换新：否则滚动、贴底状态变化引起的每次渲染都要为全部消息重新取键、重新计算位置
  const keyAt = useItemKey(items, getKey)
  // 焦点所在的消息（如其中的操作按钮、引用链接）：滚出可见区域也保持挂载，焦点不丢
  const retained = useRetainedFocus(items, getKey)
  const rangeExtractor = useRetainedRange(retained.index)
  const onRowFocus = (e: FocusEvent<HTMLUListElement>) => {
    // 焦点所在的行是列表的直接子元素（消息内容中也可能有列表项）
    let row = e.target as Element | null
    while (row && row.parentElement !== e.currentTarget) row = row.parentElement
    const index = row?.getAttribute('data-index')
    retained.enter(index == null ? -1 : Number(index))
  }

  const virtualizer = useVirtualizer<HTMLElement, HTMLLIElement>({
    count: items.length,
    getScrollElement: () => scrollRef.current,
    estimateSize: () => estimateSize,
    overscan,
    getItemKey: keyAt,
    rangeExtractor,
    // 以末端为锚：在末端时跟随增长与追加；顶部插入时保持可见内容的位置
    anchorTo: 'end',
    followOnAppend: true,
    // 暂停贴底时阈值为 -1：距离永远不小于它，虚拟化库不再把视图当作在末端
    scrollEndThreshold: following ? END_THRESHOLD : -1,
    // 首次显示就在末端：初始位置取估计的总高度（浏览器会把它限制到实际的最大滚动位置）
    initialOffset: () => items.length * estimateSize,
    // 消息增长、测量时直接改写位置与总高度，不重新渲染整个列表（流式输出时每秒几十次）
    directDomUpdates: true,
    onChange: (instance) => {
      // 滚动停下（150ms 没有新的滚动）：贴底中却不在末端，说明视图被别的方式移走了（焦点、页内查找），暂停
      const scrolling = instance.isScrolling
      if (wasScrolling.current && !scrolling) latestRef.current.settle()
      wasScrolling.current = scrolling
    },
  })

  const distanceFromEnd = () => distanceFromEndOf(scrollRef.current)

  const clearSmoothing = useCallback(() => {
    smoothing.current = false
    if (smoothTimer.current !== null) {
      window.clearTimeout(smoothTimer.current)
      smoothTimer.current = null
    }
  }, [])

  const updateJump = useCallback(() => {
    const visible = !followingRef.current && distanceFromEndOf(scrollRef.current) > END_THRESHOLD
    let count = 0
    if (visible && pausedLastKey.current !== null) {
      for (let i = items.length - 1; i >= 0; i--) {
        if (keyAt(i) === pausedLastKey.current) break
        count++
      }
      if (count === items.length) count = 0 // 暂停时的最后一条已经不在列表中
    }
    setJump((prev) =>
      prev.visible === visible && prev.count === count ? prev : { visible, count },
    )
  }, [items.length, keyAt])

  const pause = () => {
    if (!followingRef.current) return
    followingRef.current = false
    clearSmoothing()
    // 立即生效，不等下一次渲染：正在流式增长时，下一次测量就不能再把视图拉回末端
    virtualizer.options.scrollEndThreshold = -1
    pausedLastKey.current = items.length ? keyAt(items.length - 1) : null
    setFollowing(false)
  }

  const resume = () => {
    if (followingRef.current) return
    followingRef.current = true
    virtualizer.options.scrollEndThreshold = END_THRESHOLD
    pausedLastKey.current = null
    setFollowing(true)
  }

  const settle = () => {
    clearSmoothing()
    if (!followingRef.current || dragging.current) return
    if (distanceFromEnd() > END_THRESHOLD) {
      pause()
      updateJump()
    }
  }

  const scrollToEnd = (smooth: boolean) => {
    const el = scrollRef.current
    resume()
    clearSmoothing()
    const animate =
      smooth && el !== null && distanceFromEnd() > END_THRESHOLD && !prefersReducedMotion(el)
    if (animate) {
      smoothing.current = true
      smoothTimer.current = window.setTimeout(() => {
        smoothTimer.current = null
        latestRef.current.clearSmoothing()
      }, SMOOTH_FALLBACK_MS)
    }
    prevScroll.current.ready = false
    virtualizer.scrollToEnd({ behavior: animate ? 'smooth' : 'auto' })
    updateJump()
  }

  const scrollToIndex = (index: number, align: 'start' | 'center' | 'end' = 'start') => {
    pause()
    prevScroll.current.ready = false
    virtualizer.scrollToIndex(index, { align })
    // 目标本来就在末端时不会触发滚动事件：检查位置并立即恢复贴底
    if (distanceFromEnd() <= END_THRESHOLD) resume()
    updateJump()
  }

  // 滚动：回到末端时恢复贴底；暂停时向上滚到顶部附近，加载更早的消息。
  // 只订阅一次：虚拟化库在它自己的滚动监听中同步重新渲染（flushSync），如果每次渲染都重新订阅，监听会在
  // 同一个事件的派发过程中被移除又加上，这次事件就收不到了
  const onScroll = () => {
    const el = scrollRef.current
    if (!el) return
    const max = Math.max(0, el.scrollHeight - el.clientHeight)
    const distance = Math.max(max - el.scrollTop, 0)
    const prev = prevScroll.current
    if (
      prev.ready &&
      followingRef.current &&
      !smoothing.current &&
      !dragging.current &&
      max >= prev.max - 1 &&
      el.scrollTop < prev.top - 2 &&
      distance > 2
    ) {
      pause()
    }
    prevScroll.current = { top: el.scrollTop, max, ready: true }
    if (smoothing.current && distance <= END_THRESHOLD) clearSmoothing()
    // 拖动滚动条时不恢复（不和拖动抢位置），只记下是否拖到了末端，松开时再决定
    if (dragging.current) dragAtEnd.current = distance <= END_THRESHOLD
    else if (!followingRef.current && distance <= END_THRESHOLD) resume()
    updateJump()
    const nearStart = el.scrollTop < el.clientHeight / 2
    if (!nearStart) {
      startReached.current = false
    } else if (
      props.onReachStart &&
      !props.loadingStart &&
      !followingRef.current &&
      !startReached.current
    ) {
      startReached.current = true
      props.onReachStart()
    }
  }

  const latestRef = useRef({
    onScroll,
    scrollToEnd,
    scrollToIndex,
    updateJump,
    settle,
    clearSmoothing,
  })
  latestRef.current = {
    onScroll,
    scrollToEnd,
    scrollToIndex,
    updateJump,
    settle,
    clearSmoothing,
  }

  useImperativeHandle(
    ref,
    () => ({
      scrollToEnd: (options) => latestRef.current.scrollToEnd(Boolean(options?.smooth)),
      scrollToIndex: (index, align = 'start') => latestRef.current.scrollToIndex(index, align),
      isAtEnd: () => distanceFromEndOf(scrollRef.current) <= END_THRESHOLD,
    }),
    [],
  )

  // 暂停时内容还在增长：「回到最新」的出现与新消息数随之更新
  // biome-ignore lint/correctness/useExhaustiveDependencies: following 变化或消息数变化时刷新「回到最新」状态
  useLayoutEffect(() => {
    if (!followingRef.current) updateJump()
  }, [following, updateJump])

  // 列表从空变为有消息（如挂载之后才加载的历史）：虚拟化库的「追加时跟随」在这种情况下不起作用，这里直接到末端
  const hasItems = items.length > 0
  const hadItems = useRef(hasItems)
  useLayoutEffect(() => {
    if (hasItems && !hadItems.current && followingRef.current) virtualizer.scrollToEnd()
    hadItems.current = hasItems
  }, [hasItems, virtualizer])

  // 加载更早消息结束、开头插入了更早的消息或列表清空后，解除顶部加载锁存
  const firstKey = items.length > 0 ? keyAt(0) : null
  const prevFirstKey = useRef<ItemKey | null>(firstKey)
  const prevLoadingStart = useRef(Boolean(props.loadingStart))
  useEffect(() => {
    const loadingNow = Boolean(props.loadingStart)
    if (
      (!loadingNow && prevLoadingStart.current) ||
      (!loadingNow && firstKey !== prevFirstKey.current) ||
      !hasItems
    )
      startReached.current = false
    prevLoadingStart.current = loadingNow
    prevFirstKey.current = firstKey
  }, [props.loadingStart, firstKey, hasItems])

  useEffect(() => {
    const el = scrollRef.current
    if (!el) return
    const onScrollEvent = () => latestRef.current.onScroll()
    const onScrollEndEvent = () => latestRef.current.clearSmoothing()
    // 捕获阶段：先于虚拟化库自己的监听执行。它在监听中同步渲染、测量新进入的消息，内容可能随之变高；这里读到的是
    // 用户滚动到的位置（如拖到底），恢复贴底也在它处理之前生效
    el.addEventListener('scroll', onScrollEvent, { passive: true, capture: true })
    el.addEventListener('scrollend', onScrollEndEvent, { passive: true })
    return () => {
      el.removeEventListener('scroll', onScrollEvent, { capture: true })
      el.removeEventListener('scrollend', onScrollEndEvent)
      releaseDragRef.current?.()
      latestRef.current.clearSmoothing()
    }
  }, [])

  // —— 用户向上滚动的意图：在滚动事件之前就暂停，流式增长不会和用户抢滚动位置 ——
  // 只要列表能滚动就算：滚轮与触摸由合成线程直接滚动，事件到达时 scrollTop 可能已经是新的位置
  const scrollable = () => {
    const el = scrollRef.current
    return el !== null && el.scrollHeight > el.clientHeight
  }

  const triggerReachStartWhenShort = () => {
    if (props.onReachStart && !props.loadingStart && !startReached.current && items.length > 0) {
      startReached.current = true
      props.onReachStart()
    }
  }

  const onWheel = (e: WheelEvent<HTMLElement>) => {
    if (e.deltaY < 0 && !e.ctrlKey) {
      if (canNestedScrollUp(e.target, scrollRef.current)) return
      if (scrollable()) pause()
      else triggerReachStartWhenShort()
    }
  }
  const onTouchStart = (e: TouchEvent<HTMLElement>) => {
    touchY.current = e.touches[0]?.clientY ?? null
  }
  const onTouchMove = (e: TouchEvent<HTMLElement>) => {
    const y = e.touches[0]?.clientY
    if (y === undefined) return
    if (touchY.current === null) {
      touchY.current = y
      return
    }
    // 手指向下移动，内容向上滚：慢拖时不覆盖锚点，累计超过 2px 即触发
    if (y > touchY.current + 2) {
      touchY.current = y
      if (canNestedScrollUp(e.target, scrollRef.current)) return
      if (scrollable()) pause()
      else triggerReachStartWhenShort()
    } else if (y < touchY.current) {
      touchY.current = y
    }
  }
  const onTouchEnd = () => {
    touchY.current = null
  }
  const onKeyDown = (e: KeyboardEvent<HTMLElement>) => {
    // 已被内部组件处理（如工具栏的 Home / End）或在输入框中：不是滚动列表
    if (e.defaultPrevented || isEditable(e.target) || !scrollable()) return
    const onList = e.target === scrollRef.current
    if (
      e.key === 'ArrowUp' ||
      e.key === 'PageUp' ||
      e.key === 'Home' ||
      (onList && e.key === ' ' && e.shiftKey)
    )
      pause()
  }
  // 拖动滚动条：按下时暂停，松开时如果在末端就恢复。滚动条在元素的内容区之外
  const onPointerDown = (e: PointerEvent<HTMLElement>) => {
    const el = scrollRef.current
    if (!el || e.target !== el || e.button !== 0) return
    const x = e.clientX - el.getBoundingClientRect().left
    if (x >= el.clientLeft && x < el.clientLeft + el.clientWidth) return
    releaseDragRef.current?.()
    dragging.current = true
    dragAtEnd.current = distanceFromEnd() <= END_THRESHOLD
    pause()
    const cleanup = () => {
      window.removeEventListener('pointerup', release)
      window.removeEventListener('pointercancel', release)
      releaseDragRef.current = null
    }
    const release = () => {
      dragging.current = false
      cleanup()
      // 松开时在末端（或只是按了一下没有拖动）：恢复贴底，并跟到测量之后真正的末端
      if (dragAtEnd.current) latestRef.current.scrollToEnd(false)
      else latestRef.current.updateJump()
    }
    releaseDragRef.current = cleanup
    window.addEventListener('pointerup', release)
    window.addEventListener('pointercancel', release)
  }

  // 读屏：回复完成时读一次（不逐字播报）。记录流式期间最后一条消息的身份，切换会话时不误播报新会话的旧消息
  const [announcement, setAnnouncement] = useState<Announcement | null>(null)
  const lastKey = items.length > 0 ? keyAt(items.length - 1) : null
  const wasStreaming = useRef<{ readonly active: boolean; readonly key: ItemKey | null }>({
    active: Boolean(props.streaming),
    key: props.streaming ? lastKey : null,
  })
  useEffect(() => {
    const prev = wasStreaming.current
    const active = Boolean(props.streaming)
    wasStreaming.current = { active, key: active ? lastKey : null }
    if (!prev.active || active) return
    if (prev.key !== null && prev.key !== lastKey) return
    const last = items[items.length - 1]
    const text = last === undefined ? undefined : props.getAnnouncement?.(last)?.trim()
    if (text) setAnnouncement((current) => ({ id: (current?.id ?? 0) + 1, text }))
  }, [props.streaming, lastKey, items, props.getAnnouncement])

  const jumpLabel = t('messageList.latest')
  const rows = virtualizer.getVirtualItems()
  const last = items.length - 1
  return (
    <div className={styles.root} data-testid={props.testId}>
      <section
        ref={scrollRef}
        className={styles.scroller}
        aria-label={props['aria-label'] ?? t('messageList.label')}
        // biome-ignore lint/a11y/noNoninteractiveTabindex: 滚动区要能用键盘聚焦，才能用方向键、翻页键滚动（键盘可达）
        tabIndex={0}
        data-following={following || undefined}
        onWheel={onWheel}
        onTouchStart={onTouchStart}
        onTouchMove={onTouchMove}
        onTouchEnd={onTouchEnd}
        onTouchCancel={onTouchEnd}
        onKeyDown={onKeyDown}
        onPointerDown={onPointerDown}
      >
        {items.length === 0 ? (
          <div className={styles.empty}>{props.empty}</div>
        ) : (
          <ul
            ref={virtualizer.containerRef}
            className={styles.inner}
            aria-busy={props.streaming || undefined}
            onFocus={onRowFocus}
            onBlur={retained.onBlur}
          >
            {rows.map((row) => (
              <li
                key={row.key}
                ref={virtualizer.measureElement}
                data-index={row.index}
                data-last={row.index === last || undefined}
                className={styles.row}
                aria-posinset={row.index + 1}
                aria-setsize={items.length}
              >
                <div className={styles.rowInner}>
                  <RowContent item={items[row.index] as T} index={row.index} render={renderItem} />
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
      {/* 离场中的胶囊不再接收点击、不可聚焦，读屏也不再读到它（inert） */}
      {loadingMounted && (
        <div
          ref={loadingRef}
          className={styles.loadingStart}
          data-vl-surface="floating"
          role="status"
          data-leaving={props.loadingStart ? undefined : ''}
          inert={!props.loadingStart}
        >
          <span className={loadingCss.spin}>
            <Glyph icon={LoaderCircle} size={14} />
          </span>
          {t('messageList.loadingEarlier')}
        </div>
      )}
      {jumpMounted && (
        <button
          ref={jumpRef}
          type="button"
          className={styles.jump}
          data-vl-surface="floating"
          data-vl-state=""
          data-leaving={jump.visible ? undefined : ''}
          inert={!jump.visible}
          onClick={() => {
            scrollToEnd(true)
            // 按钮随即淡出、不可聚焦：焦点留在列表上（而不是落到 body），键盘可以继续滚动
            scrollRef.current?.focus({ preventScroll: true })
          }}
        >
          <Glyph icon={ArrowDown} />
          {jumpLabel}
          {shownJump.count > 0 && (
            <span className={styles.count}>
              {t('messageList.newMessages', { count: shownJump.count })}
            </span>
          )}
        </button>
      )}
      <div className={hidden.hidden} role="status">
        {announcement && <span key={announcement.id}>{announcement.text}</span>}
      </div>
    </div>
  )
}
