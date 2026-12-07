/**
 * 虚拟列表：只渲染视口内的行，行高可变（渲染后测量）。用于聊天消息、长成员列表等。
 */
import { useVirtualizer } from '@tanstack/react-virtual'
import type { FocusEvent, ReactNode, Ref } from 'react'
import { useCallback, useEffect, useImperativeHandle, useLayoutEffect, useRef } from 'react'
import styles from './VirtualList.module.css'
import { useItemKey, useKeyIndex, useRetainedFocus, useRetainedRange } from './virtual.ts'

/**
 * Controls the scrolling of a VirtualList through `ref`.
 * @zh 通过 `ref` 控制 VirtualList 的滚动。
 */
export interface VirtualListHandle {
  /**
   * Scrolls to the row at `index` with the given alignment (`'start'` by default).
   * @zh 滚动到指定下标的行，默认按 `'start'` 对齐。
   */
  scrollToIndex(index: number, align?: 'start' | 'center' | 'end'): void
  /**
   * Scrolls to the end of the list.
   * @zh 滚动到列表底部。
   */
  scrollToEnd(): void
  /**
   * Whether the scroll position is currently at the end (within about 1.5 rows).
   * @zh 当前是否位于底部（容差约一行半）。
   */
  isAtEnd(): boolean
}

/**
 * Props of VirtualList.
 * @zh VirtualList 属性。
 */
export interface VirtualListProps<T> {
  /**
   * The data.
   * @zh 数据。
   */
  readonly items: readonly T[]
  /**
   * Stable key of a row (such as the message ID).
   * @zh 行的稳定键（如消息 ID）。
   */
  readonly getKey: (item: T, index: number) => string
  /**
   * Renders a row.
   * @zh 渲染一行。
   */
  readonly renderItem: (item: T, index: number) => ReactNode
  /**
   * Estimated row height in pixels, 48 by default.
   * @zh 估计行高（像素），默认 48。
   * @default 48
   */
  readonly estimateSize?: number
  /**
   * Number of extra rows rendered outside the visible area (overscan), 6 by default.
   * @zh 可视区域外额外渲染的行数，默认 6。
   * @default 6
   */
  readonly overscan?: number
  /**
   * Called when scrolled near the top (to load earlier data).
   * @zh 滚动到顶部附近时回调（加载更早的数据）。
   */
  readonly onReachStart?: () => void
  /**
   * Called when scrolled near the bottom.
   * @zh 滚动到底部附近时回调。
   */
  readonly onReachEnd?: () => void
  /**
   * Shown when there are no items.
   * @zh 内容为空时显示。
   */
  readonly empty?: ReactNode
  /**
   * Accessible name.
   * @zh 读屏名称。
   */
  readonly 'aria-label'?: string
  /**
   * Test id, rendered as `data-testid` on the scrolling element.
   * @zh 测试定位，输出为滚动元素的 `data-testid`。
   */
  readonly testId?: string
  /**
   * Handle for scrolling to a row or the end of the list.
   * @zh 用于滚动到指定行或列表底部的句柄。
   */
  readonly ref?: Ref<VirtualListHandle>
}

/**
 * Virtualized list with variable row heights: a long list renders only its visible part, and scrolling to the end
 * can load more. The height comes from the parent.
 * @zh 虚拟列表（行高可变）：长列表只渲染可见部分，滚动到底部可加载更多。容器高度由父元素决定。
 * @category Data
 * @usage Message lists, long conversation lists, search results
 * @usageZh 消息列表、长会话列表、搜索结果
 */
export function VirtualList<T>(props: VirtualListProps<T>) {
  const { items, getKey, renderItem, estimateSize = 48, overscan = 6, ref } = props
  const scrollRef = useRef<HTMLElement>(null)
  const listRef = useRef<HTMLDivElement>(null)
  // 取键函数只在数据变化时换新：否则滚动引起的每次渲染都要为全部行重新取键、重新计算位置
  const getItemKey = useItemKey(items, getKey)
  const indexOf = useKeyIndex(items, getKey)
  // 焦点所在的行滚出可见与预渲染范围时仍保持挂载，避免焦点落到 body
  const retained = useRetainedFocus(items, getKey, indexOf)
  const rangeExtractor = useRetainedRange(retained.index)
  const virtualizer = useVirtualizer({
    count: items.length,
    getScrollElement: () => scrollRef.current,
    estimateSize: () => estimateSize,
    overscan,
    getItemKey,
    rangeExtractor,
    // 服务端与注水的第一次渲染没有滚动容器：按默认高度输出首屏
    initialRect: { width: 0, height: 480 },
  })

  // 容器宽度变化时行内换行可能改变行高，通知虚拟器重新测量
  useLayoutEffect(() => {
    const el = scrollRef.current
    if (!el || typeof ResizeObserver === 'undefined') return
    let lastWidth = el.clientWidth
    const ro = new ResizeObserver(() => {
      const w = el.clientWidth
      if (w > 0 && w !== lastWidth) {
        lastWidth = w
        virtualizer.measure()
      }
    })
    ro.observe(el)
    return () => ro.disconnect()
  }, [virtualizer])

  // scrollToEnd：未测量的行渲染后高度可能展开，最多补正几帧直到真正贴底；用户主动操作或卸载时取消
  const settleFrame = useRef(0)
  const itemCountRef = useRef(items.length)
  itemCountRef.current = items.length
  const cancelSettle = useCallback(() => {
    if (settleFrame.current) {
      cancelAnimationFrame(settleFrame.current)
      settleFrame.current = 0
    }
  }, [])
  useEffect(() => cancelSettle, [cancelSettle])

  useImperativeHandle(
    ref,
    () => ({
      scrollToIndex: (index, align = 'start') => {
        cancelSettle()
        const count = itemCountRef.current
        if (count === 0 || !Number.isFinite(index)) return
        const target = Math.min(count - 1, Math.max(0, Math.trunc(index)))
        virtualizer.scrollToIndex(target, { align })
      },
      scrollToEnd: () => {
        cancelSettle()
        const count = itemCountRef.current
        if (!count) return
        virtualizer.scrollToIndex(count - 1, { align: 'end' })
        let left = 4
        const settle = () => {
          settleFrame.current = 0
          const el = scrollRef.current
          const total = itemCountRef.current
          if (!el || !total) return
          if (el.scrollHeight - el.scrollTop - el.clientHeight > 1) {
            virtualizer.scrollToIndex(total - 1, { align: 'end' })
            if (--left > 0) settleFrame.current = requestAnimationFrame(settle)
          }
        }
        settleFrame.current = requestAnimationFrame(settle)
      },
      isAtEnd: () => {
        const el = scrollRef.current
        if (!el) return true
        return el.scrollHeight - el.scrollTop - el.clientHeight < estimateSize * 1.5
      },
    }),
    [virtualizer, estimateSize, cancelSettle],
  )

  const reachRef = useRef({ onReachStart: props.onReachStart, onReachEnd: props.onReachEnd })
  reachRef.current = { onReachStart: props.onReachStart, onReachEnd: props.onReachEnd }
  const hasReach = Boolean(props.onReachStart || props.onReachEnd)
  const zone = useRef({ nearStart: true, nearEnd: false, lastTop: 0 })

  // 条目数量变化后同步边界锁存，加载完一页后可再次触发边缘回调
  // biome-ignore lint/correctness/useExhaustiveDependencies: items.length 是同步边界锁存的触发条件
  useEffect(() => {
    const el = scrollRef.current
    if (!el) return
    const scrollable = el.scrollHeight > el.clientHeight + 1
    zone.current = {
      nearStart: el.scrollTop < estimateSize,
      nearEnd: scrollable && el.scrollHeight - el.scrollTop - el.clientHeight < estimateSize,
      lastTop: el.scrollTop,
    }
  }, [items.length, estimateSize])

  useEffect(() => {
    const el = scrollRef.current
    if (!el || !hasReach) return
    const scrollable = el.scrollHeight > el.clientHeight + 1
    zone.current = {
      nearStart: el.scrollTop < estimateSize,
      nearEnd: scrollable && el.scrollHeight - el.scrollTop - el.clientHeight < estimateSize,
      lastTop: el.scrollTop,
    }
    const onScroll = () => {
      const top = el.scrollTop
      const prev = zone.current
      const inStart = top < estimateSize
      const inEnd =
        el.scrollHeight > el.clientHeight + 1 &&
        el.scrollHeight - top - el.clientHeight < estimateSize
      if (inStart && !prev.nearStart && top <= prev.lastTop) reachRef.current.onReachStart?.()
      if (inEnd && !prev.nearEnd && top >= prev.lastTop) reachRef.current.onReachEnd?.()
      prev.nearStart = inStart
      prev.nearEnd = inEnd
      prev.lastTop = top
    }
    el.addEventListener('scroll', onScroll, { passive: true })
    return () => el.removeEventListener('scroll', onScroll)
  }, [hasReach, estimateSize])

  const onFocus = (e: FocusEvent<HTMLElement>) => {
    const list = listRef.current
    if (!list) return
    const raw: EventTarget | null = e.target
    let el: Element | null =
      raw instanceof Element ? raw : raw instanceof Node ? raw.parentElement : null
    while (el && el.parentElement !== list) el = el.parentElement
    retained.enter(el ? Number(el.getAttribute('data-index')) : -1)
  }

  return (
    <section
      ref={scrollRef}
      className={styles.scroller}
      aria-label={props['aria-label']}
      data-testid={props.testId}
      onFocus={onFocus}
      onBlur={retained.onBlur}
      onWheel={cancelSettle}
      onPointerDown={cancelSettle}
      onTouchStart={cancelSettle}
    >
      {items.length === 0 ? (
        (props.empty ?? null)
      ) : (
        // biome-ignore lint/a11y/useSemanticElements: 虚拟列表使用绝对定位行且 WebKit 下无样式 ul 会丢失 list 语义，显式声明 role="list"
        <div
          ref={listRef}
          role="list"
          className={styles.inner}
          style={{ height: virtualizer.getTotalSize() }}
        >
          {virtualizer.getVirtualItems().map((row) => (
            // biome-ignore lint/a11y/useSemanticElements: 与外层 role="list" 配对，配合 aria-setsize / aria-posinset 告知虚拟列表总数与位置
            <div
              key={row.key}
              role="listitem"
              aria-setsize={items.length}
              aria-posinset={row.index + 1}
              data-index={row.index}
              ref={virtualizer.measureElement}
              className={styles.row}
              style={{ transform: `translateY(${row.start}px)` }}
            >
              {renderItem(items[row.index] as T, row.index)}
            </div>
          ))}
        </div>
      )}
    </section>
  )
}
