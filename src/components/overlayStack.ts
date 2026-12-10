/**
 * 原生弹层基础设施（组件库内部使用，不从入口导出）：
 * - 门户挂载容器上下文（FilePreview 等全屏查看器让子弹层留在自身之内，不被遮盖）；
 * - 可打断的进出场状态机（unmounted / entering / open / leaving，配合 useExitTransition）；
 * - 动态堆叠层级（新打开的弹层总是高于当前已打开的弹层，全部关闭后自动归零，不超过 --vl-z-viewer）；
 * - 对话框栈（仅最顶层对话框响应 Esc，引用计数锁定页面滚动）；
 * - 嵌套浮层归属树（点击或 Esc 操作子浮层时不误关父级气泡卡片）；
 * - 最近指针点击坐标（对话框从点击位置长出）；
 * - 嵌套 ThemeProvider 门户作用域属性继承。
 */
import type { RefObject } from 'react'
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { useThemeScope } from '../theme/context.ts'
import { useIsoLayoutEffect } from './internal.ts'
import { useExitTransition } from './useExitTransition.ts'

// —— 门户容器 ——

/** 浮层门户挂载容器；未提供时挂载到 `document.body`。 */
export const OverlayContainerContext = createContext<(() => HTMLElement | null) | null>(null)

export function useOverlayContainer(): HTMLElement | null {
  const get = useContext(OverlayContainerContext)
  if (typeof document === 'undefined') return null
  return get?.() ?? document.body
}

/** 嵌套 ThemeProvider 的门户作用域属性（根 ThemeProvider 或未嵌套时为空对象）。 */
export function usePortalScopeProps(): Record<string, string | undefined> {
  const scope = useThemeScope()
  return useMemo(
    () =>
      scope
        ? {
            'data-vl-scope': scope.scopeId,
            'data-vl-theme': scope.themeId,
            'data-vl-mode': scope.mode,
            'data-vl-reduced-motion': String(scope.reducedMotion),
            'data-vl-skin': scope.skinId,
          }
        : {},
    [scope],
  )
}

// —— 进出场状态机 ——

export type PresencePhase = 'unmounted' | 'entering' | 'open' | 'leaving'

/**
 * 可打断的弹层进出场状态机：
 * - `open: false -> true`：先以 `entering` 挂载（初始隐藏态），`useIsoLayoutEffect` 中先执行 `beforeEnter`
 *   （定位、计算变换原点），强制提交起始样式后同步切到 `open` 触发真实 CSS 过渡；
 * - 进场中途关闭：`open -> leaving`，浏览器从当前计算样式平滑折返；
 * - 离场中途重开：`leaving -> open`，不重置起始样式，从当前位置折返；
 * - 离场结束后由 `useExitTransition` 切回 `unmounted` 卸载节点并触发 `onExited`；
 * - 「减少动态效果」时跳过过渡，立即挂载/卸载。
 */
export function useOverlayPresence(
  open: boolean,
  targetRef: RefObject<HTMLElement | null>,
  reducedMotion: boolean,
  options?: {
    readonly beforeEnter?: () => void
    readonly onExited?: () => void
  },
) {
  const [phase, setPhase] = useState<PresencePhase>(() =>
    open ? (reducedMotion ? 'open' : 'entering') : 'unmounted',
  )
  const beforeEnterRef = useRef(options?.beforeEnter)
  beforeEnterRef.current = options?.beforeEnter
  const onExitedRef = useRef(options?.onExited)
  onExitedRef.current = options?.onExited

  if (open) {
    if (phase === 'unmounted') setPhase(reducedMotion ? 'open' : 'entering')
    else if (phase === 'leaving') setPhase('open')
  } else if (phase === 'open' || phase === 'entering') {
    setPhase(reducedMotion ? 'unmounted' : 'leaving')
  }

  useIsoLayoutEffect(() => {
    if (phase !== 'entering') return
    const el = targetRef.current
    if (!el) return
    beforeEnterRef.current?.()
    // 强制提交起始帧样式（opacity: 0 / 初始 transform），使随后的 data-open 切换必定启动 CSS 过渡
    void el.offsetWidth
    const cs = getComputedStyle(el)
    void cs.opacity
    void cs.transform
    setPhase('open')
  }, [phase, targetRef])

  useExitTransition(targetRef, phase === 'leaving', () => {
    setPhase((current) => (current === 'leaving' ? 'unmounted' : current))
  })

  const wasMounted = useRef(phase !== 'unmounted')
  useEffect(() => {
    const mounted = phase !== 'unmounted'
    if (wasMounted.current && !mounted) onExitedRef.current?.()
    wasMounted.current = mounted
  }, [phase])

  return {
    phase,
    mounted: phase !== 'unmounted',
    isOpen: phase === 'open',
    isLeaving: phase === 'leaving',
  }
}

// —— 动态堆叠 z-index ——

const MAX_Z_OFFSET = 95
const activeZOffsets = new Set<number>()

function nextZOffset(): number {
  let max = 0
  for (const n of activeZOffsets) if (n > max) max = n
  return Math.min(MAX_Z_OFFSET, max + 1)
}

/**
 * 为已挂载的弹层分配递增的 z-index 偏移（加在 `--vl-z-overlay` 上）：
 * 后打开的弹层（如抽屉里的危险确认、对话框里的下拉菜单）总是盖在先打开的之上；卸载后自动释放。
 */
export function useOverlayZIndex(mounted: boolean): number {
  const offsetRef = useRef<number | null>(null)
  if (mounted && offsetRef.current === null) {
    const next = nextZOffset()
    offsetRef.current = next
    activeZOffsets.add(next)
  } else if (!mounted && offsetRef.current !== null) {
    activeZOffsets.delete(offsetRef.current)
    offsetRef.current = null
  }
  const offset = offsetRef.current ?? 1
  useEffect(() => {
    if (!mounted) return
    activeZOffsets.add(offset)
    return () => {
      activeZOffsets.delete(offset)
    }
  }, [mounted, offset])
  return offset
}

// —— 对话框栈与页面滚动锁 ——

interface DialogEntry {
  readonly id: symbol
  readonly onEscape: () => void
  readonly getPanel: () => HTMLElement | null
}

const dialogStack: DialogEntry[] = []

const ACTIVE_ANTD_POPUP =
  '.ant-select-dropdown:not(.ant-select-dropdown-hidden), .ant-picker-dropdown:not(.ant-picker-dropdown-hidden), .ant-cascader-dropdown:not(.ant-cascader-dropdown-hidden), .ant-popover:not(.ant-popover-hidden)'

const OPEN_TRIGGER_IN_DIALOG =
  '[data-vl-popup-open], [aria-expanded="true"], .ant-select-open, .ant-picker-focused, .ant-color-picker-trigger-active'

function dialogOwnsOpenPopup(panel: HTMLElement | null, target: EventTarget | null): boolean {
  const el =
    target instanceof Element ? target : target instanceof Node ? target.parentElement : null
  if (el?.closest('[data-vl-viewer-stage]')) return true
  if (el?.closest('[data-vl-floating]:not([data-leaving])')) return true
  if (el?.closest(ACTIVE_ANTD_POPUP)) return true
  if (!panel) return false
  // 对话框内的触发器正开着子弹层时，由子弹层先处理 Esc
  const openTrigger = panel.querySelector(OPEN_TRIGGER_IN_DIALOG)
  if (openTrigger) {
    const popupVisible =
      document.querySelector(
        '[data-vl-floating]:not([data-vl-floating="tooltip"]):not([data-leaving])',
      ) !== null || document.querySelector(ACTIVE_ANTD_POPUP) !== null
    if (popupVisible) return true
  }
  return false
}

function onDialogKeyDown(e: KeyboardEvent) {
  if (e.key !== 'Escape' || e.defaultPrevented || e.isComposing || e.keyCode === 229) return
  const top = dialogStack.at(-1)
  if (!top) return
  if (dialogOwnsOpenPopup(top.getPanel(), e.target)) return
  e.preventDefault()
  top.onEscape()
}

let scrollLockCount = 0
let savedBodyOverflow = ''

function acquireScrollLock() {
  if (typeof document === 'undefined') return
  if (scrollLockCount === 0) {
    savedBodyOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
  }
  scrollLockCount += 1
}

function releaseScrollLock() {
  if (typeof document === 'undefined' || scrollLockCount === 0) return
  scrollLockCount -= 1
  if (scrollLockCount === 0) {
    document.body.style.overflow = savedBodyOverflow
  }
}

/**
 * 登记一个打开中的对话框（Modal、Drawer）：
 * - 只有最顶层对话框响应 Esc；
 * - 打开期间引用计数锁定 `document.body` 滚动。
 */
export function useDialogLayer(options: {
  readonly active: boolean
  readonly onEscape: () => void
  readonly panelRef: RefObject<HTMLElement | null>
  readonly lockScroll?: boolean
}) {
  const { active, onEscape, panelRef, lockScroll = true } = options
  const onEscapeRef = useRef(onEscape)
  onEscapeRef.current = onEscape

  useEffect(() => {
    if (!active) return
    const entry: DialogEntry = {
      id: Symbol('dialog'),
      onEscape: () => onEscapeRef.current(),
      getPanel: () => panelRef.current,
    }
    dialogStack.push(entry)
    if (dialogStack.length === 1) window.addEventListener('keydown', onDialogKeyDown)
    if (lockScroll) acquireScrollLock()
    return () => {
      const idx = dialogStack.findIndex((item) => item.id === entry.id)
      if (idx >= 0) dialogStack.splice(idx, 1)
      if (dialogStack.length === 0) window.removeEventListener('keydown', onDialogKeyDown)
      if (lockScroll) releaseScrollLock()
    }
  }, [active, lockScroll, panelRef])
}

// —— 嵌套浮层归属树 ——

interface ParentFloatingRegistry {
  readonly register: (el: HTMLElement) => () => void
  readonly registerOpen: (id: symbol) => () => void
}

export const ParentFloatingContext = createContext<ParentFloatingRegistry | null>(null)

/**
 * 跟踪当前浮层内部嵌套打开的子浮层：
 * - 点击落在任意子浮层内不算「外部点击」；
 * - 存在打开的子浮层时不抢先响应 Esc。
 */
export function useFloatingTree(
  popupRef: RefObject<HTMLElement | null>,
  open: boolean,
  mounted = open,
) {
  const parent = useContext(ParentFloatingContext)
  const childElements = useRef(new Set<HTMLElement>())
  const openChildren = useRef(new Set<symbol>())

  useEffect(() => {
    if (!open || !parent) return
    const id = Symbol('child-floating')
    return parent.registerOpen(id)
  }, [open, parent])

  useIsoLayoutEffect(() => {
    if (!mounted || !parent) return
    const el = popupRef.current
    if (!el) return
    return parent.register(el)
  }, [mounted, parent, popupRef])

  const registry = useMemo<ParentFloatingRegistry>(
    () => ({
      register: (el: HTMLElement) => {
        childElements.current.add(el)
        const unregParent = parent?.register(el)
        return () => {
          childElements.current.delete(el)
          unregParent?.()
        }
      },
      registerOpen: (id: symbol) => {
        openChildren.current.add(id)
        const unregParent = parent?.registerOpen(id)
        return () => {
          openChildren.current.delete(id)
          unregParent?.()
        }
      },
    }),
    [parent],
  )

  const containsTarget = useCallback(
    (target: EventTarget | null) => {
      if (!(target instanceof Node)) return false
      if (popupRef.current?.contains(target)) return true
      for (const child of childElements.current) {
        if (child.contains(target)) return true
      }
      return false
    },
    [popupRef],
  )

  const hasOpenChild = useCallback(() => openChildren.current.size > 0, [])

  return { registry, containsTarget, hasOpenChild }
}

// —— 最近指针点击位置（对话框从点击处长出） ——

const lastClick: { x: number; y: number; time: number } = { x: 0, y: 0, time: 0 }
let clickSubscribers = 0

function recordPointerDown(e: PointerEvent) {
  lastClick.x = e.clientX
  lastClick.y = e.clientY
  lastClick.time = performance.now()
}

export function useTrackPointerClick() {
  useEffect(() => {
    if (clickSubscribers === 0 && typeof document !== 'undefined') {
      document.addEventListener('pointerdown', recordPointerDown, true)
    }
    clickSubscribers += 1
    return () => {
      clickSubscribers -= 1
      if (clickSubscribers === 0 && typeof document !== 'undefined') {
        document.removeEventListener('pointerdown', recordPointerDown, true)
      }
    }
  }, [])
}

/** 250ms 内的最近一次指针按下坐标（键盘或程序打开时返回 null）。 */
export function recentPointerClick(): { readonly x: number; readonly y: number } | null {
  if (lastClick.time > 0 && performance.now() - lastClick.time < 250) {
    return { x: lastClick.x, y: lastClick.y }
  }
  return null
}
