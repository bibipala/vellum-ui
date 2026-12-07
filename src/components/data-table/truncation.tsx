/**
 * 截断提示（DataTable 内部）：只有文字真的被截断时，才在悬停（500ms 后）或键盘聚焦时显示完整内容（docs/11 §6.2「文字」）。
 *
 * 整个表格共用一个提示，而不是每个单元格包一个 Tooltip：虚拟滚动时行不断挂载，逐格创建弹层的开销与行数成正比。
 * 截断的元素带 `data-vl-truncate`；指针进入时比较 scrollWidth 与 clientWidth 判断是否真的被截断，再把一个不可见的
 * 定位点移到它上面，提示挂在定位点上。提示刚关闭（300ms 内）时移到另一个截断的元素，立即切换，与 Tooltip 一致。
 * 完整文字本来就在 DOM 中（只是视觉上被截断），读屏照常读到，提示只是视觉增强；所以提示不拦截指针（直接用 antd 的
 * Tooltip 以便给弹层加类名）：它常常盖在相邻的行上，不能挡住对那些行的悬停与点击。
 */

import { Tooltip as AntTooltip, type TooltipRef } from 'antd'
import {
  type FocusEvent,
  type PointerEvent,
  type ReactNode,
  type RefObject,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react'
import hidden from '../visually-hidden.module.css'
import styles from './data-table.module.css'

const SHOW_DELAY = 500
const WARM_MS = 300

const OPEN_POPUP_SELECTOR =
  '.ant-dropdown:not(.ant-dropdown-hidden), .ant-popover:not(.ant-popover-hidden), .ant-popconfirm:not(.ant-popconfirm-hidden)'

const SR_ONLY_SELECTOR = `[data-sr-only], .sr-only, .visually-hidden${hidden.hidden ? `, .${hidden.hidden}` : ''}`

interface Tip {
  readonly text: string
  readonly top: number
  readonly left: number
  readonly width: number
  readonly height: number
  readonly open: boolean
}

const elementOf = (target: EventTarget | null): Element | null =>
  target instanceof Element ? target : target instanceof Node ? target.parentElement : null

/** 是否真的被截断：截断的元素本身，或其中截断自己文字的链接、按钮（见样式中的 `.truncate > :is(a, button)`）。 */
const overflows = (el: Element) => el.scrollWidth > el.clientWidth
const isTruncated = (el: Element) =>
  overflows(el) || [...el.children].some((c) => c.matches('a, button') && overflows(c))

const truncatedIn = (target: EventTarget | null): HTMLElement | null => {
  const el = elementOf(target)
  if (!el) return null
  return (el.closest('[data-vl-truncate]') ??
    el.querySelector('[data-vl-truncate]')) as HTMLElement | null
}

/** 排除仅给读屏的隐藏文字，避免把视觉隐藏说明塞进提示气泡。 */
function visibleText(el: HTMLElement): string {
  if (!el.querySelector(SR_ONLY_SELECTOR)) return el.textContent ?? ''
  const clone = el.cloneNode(true) as HTMLElement
  for (const node of clone.querySelectorAll(SR_ONLY_SELECTOR)) node.remove()
  return clone.textContent ?? ''
}

/** 页面中有打开的下拉菜单、气泡卡片或气泡确认时抑制截断提示，避免盖住弹层操作。 */
function popupActive(target: Element | null): boolean {
  if (typeof document !== 'undefined' && document.querySelector(OPEN_POPUP_SELECTOR) !== null)
    return true
  if (
    target?.closest(
      '.ant-dropdown-open, .ant-popover-open, .ant-popconfirm-open, [aria-expanded="true"]',
    )
  )
    return true
  return false
}

/** 截断提示：返回挂在表格视口上的事件处理与要渲染的提示。 */
export function useTruncationTip(viewport: RefObject<HTMLElement | null>) {
  const [tip, setTip] = useState<Tip | null>(null)
  const tooltipRef = useRef<TooltipRef>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const current = useRef<Element | null>(null)
  const openNow = useRef(false)
  const warmUntil = useRef(0)

  const clear = useCallback(() => {
    if (timer.current !== undefined) clearTimeout(timer.current)
    timer.current = undefined
  }, [])

  const close = useCallback(() => {
    clear()
    current.current = null
    if (openNow.current) warmUntil.current = Date.now() + WARM_MS
    openNow.current = false
    setTip((t) => (t?.open ? { ...t, open: false } : t))
  }, [clear])

  const openTip = useCallback(
    (el: HTMLElement) => {
      const vp = viewport.current
      if (!vp || !el.isConnected || current.current !== el || popupActive(el)) return
      if (!isTruncated(el)) {
        if (openNow.current) close()
        return
      }
      const text = visibleText(el)
      if (!text.trim()) {
        if (openNow.current) close()
        return
      }
      const r = el.getBoundingClientRect()
      const v = vp.getBoundingClientRect()
      // 将定位点夹在非固定列的可见滚动区（以及表头下方）内，避免提示浮在固定列或表头之上
      let clipLeft = v.left
      let clipRight = v.right
      let clipTop = v.top
      const clipBottom = v.bottom
      const cell = el.closest<HTMLElement>('th, td')
      const pinned = cell?.hasAttribute('data-pin') ?? false
      if (!pinned) {
        const rtl = getComputedStyle(vp).direction === 'rtl'
        const startEdge = vp.querySelector<HTMLElement>('thead th[data-edge="start"]')
        if (startEdge) {
          const sr = startEdge.getBoundingClientRect()
          if (rtl) clipRight = Math.min(clipRight, sr.left)
          else clipLeft = Math.max(clipLeft, sr.right)
        }
        const endEdge = vp.querySelector<HTMLElement>('thead th[data-edge="end"]')
        if (endEdge) {
          const er = endEdge.getBoundingClientRect()
          if (rtl) clipLeft = Math.max(clipLeft, er.right)
          else clipRight = Math.min(clipRight, er.left)
        }
        if (cell?.tagName === 'TD') {
          const thead = vp.querySelector<HTMLElement>('thead')
          if (thead) clipTop = Math.max(clipTop, thead.getBoundingClientRect().bottom)
        }
      }
      const left = Math.max(r.left, clipLeft)
      const right = Math.min(r.right, clipRight)
      const top = Math.max(r.top, clipTop)
      const bottom = Math.min(r.bottom, clipBottom)
      if (right <= left || bottom <= top) {
        if (openNow.current) close()
        return
      }
      openNow.current = true
      setTip({
        text,
        top: top - v.top,
        left: left - v.left,
        width: right - left,
        height: bottom - top,
        open: true,
      })
    },
    [close, viewport],
  )

  const show = useCallback(
    (el: HTMLElement, immediate: boolean) => {
      if (current.current === el) return
      clear()
      current.current = el
      if (popupActive(el)) {
        if (openNow.current) close()
        return
      }
      // 悬停非热态时推迟到延迟结束再测 scrollWidth，指针划过表格时不触发布局重排
      if (immediate || openNow.current || Date.now() < warmUntil.current) {
        openTip(el)
      } else {
        timer.current = setTimeout(() => {
          timer.current = undefined
          openTip(el)
        }, SHOW_DELAY)
      }
    },
    [clear, close, openTip],
  )

  // 单一提示实例：锚点移动后同步重新对齐，不必每次悬停都销毁重建弹层
  useLayoutEffect(() => {
    if (tip?.open) tooltipRef.current?.forceAlign()
  }, [tip])

  // Esc 关闭提示；视口或窗口缩放时关闭提示
  const tipOpen = tip?.open ?? false
  useEffect(() => {
    if (!tipOpen) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close()
    }
    window.addEventListener('keydown', onKey)
    window.addEventListener('resize', close)
    const vp = viewport.current
    let ro: ResizeObserver | undefined
    if (vp && typeof ResizeObserver !== 'undefined') {
      let initial = true
      ro = new ResizeObserver(() => {
        if (initial) {
          initial = false
          return
        }
        close()
      })
      ro.observe(vp)
    }
    return () => {
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('resize', close)
      ro?.disconnect()
    }
  }, [tipOpen, close, viewport])

  useEffect(() => clear, [clear])

  const handlers = {
    onPointerOver: (e: PointerEvent<HTMLElement>) => {
      if (e.pointerType === 'touch') return
      const target = elementOf(e.target)
      const el = target?.closest('[data-vl-truncate]') as HTMLElement | null
      if (el && e.currentTarget.contains(el)) show(el, false)
      else if (current.current) close()
    },
    onPointerLeave: close,
    onFocus: (e: FocusEvent<HTMLElement>) => {
      // 只响应键盘焦点：鼠标点击得到的焦点按悬停处理
      const target = elementOf(e.target)
      if (!target?.matches(':focus-visible')) return
      const el = truncatedIn(target)
      if (el && e.currentTarget.contains(el)) show(el, true)
    },
    onBlur: close,
  }

  const node: ReactNode = tip ? (
    <AntTooltip ref={tooltipRef} open={tip.open} title={tip.text} classNames={{ root: styles.tip }}>
      <span
        aria-hidden="true"
        className={styles.tipAnchor}
        style={{ top: tip.top, left: tip.left, width: tip.width, height: tip.height }}
      />
    </AntTooltip>
  ) : null

  return { handlers, node, close }
}
