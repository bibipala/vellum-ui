/**
 * 浮层定位引擎（组件库内部使用，不从入口导出）：零外部依赖，支持 12 个方位、虚拟坐标点（ContextMenu）
 * 与 DOM 触发元素、主轴自动翻转、交叉轴视口夹紧、RTL 镜像，以及指向触发元素的 `transform-origin`。
 */
import type { RefObject } from 'react'
import { useCallback, useEffect, useRef } from 'react'
import { useIsoLayoutEffect } from './internal.ts'

/** 浮层支持的 12 个方位。 */
export type Placement =
  | 'top'
  | 'topLeft'
  | 'topRight'
  | 'bottom'
  | 'bottomLeft'
  | 'bottomRight'
  | 'left'
  | 'leftTop'
  | 'leftBottom'
  | 'right'
  | 'rightTop'
  | 'rightBottom'

/** 视口坐标系下的锚点矩形（DOM 元素或虚拟坐标点）。 */
export interface VirtualRect {
  readonly left: number
  readonly top: number
  readonly right: number
  readonly bottom: number
  readonly width: number
  readonly height: number
}

/** 浮层定位计算结果。 */
export interface FloatingPosition {
  readonly left: number
  readonly top: number
  readonly placement: Placement
  readonly transformOrigin: string
}

export interface ComputePositionOptions {
  readonly placement?: Placement
  readonly offset?: number
  readonly padding?: number
  readonly rtl?: boolean
  readonly viewport?: { readonly width: number; readonly height: number }
}

type Side = 'top' | 'bottom' | 'left' | 'right'
type Align = 'start' | 'center' | 'end'

const clamp = (value: number, min: number, max: number) => Math.min(Math.max(value, min), max)

/** 从方位字符串拆出物理侧边与对齐方式（RTL 下水平方向镜像）。 */
function parsePlacement(placement: Placement, rtl: boolean): { side: Side; align: Align } {
  let side: Side
  let align: Align = 'center'
  if (placement.startsWith('top')) {
    side = 'top'
    if (placement === 'topLeft') align = 'start'
    else if (placement === 'topRight') align = 'end'
  } else if (placement.startsWith('bottom')) {
    side = 'bottom'
    if (placement === 'bottomLeft') align = 'start'
    else if (placement === 'bottomRight') align = 'end'
  } else if (placement.startsWith('left')) {
    side = 'left'
    if (placement === 'leftTop') align = 'start'
    else if (placement === 'leftBottom') align = 'end'
  } else {
    side = 'right'
    if (placement === 'rightTop') align = 'start'
    else if (placement === 'rightBottom') align = 'end'
  }
  if (rtl) {
    if (side === 'left') side = 'right'
    else if (side === 'right') side = 'left'
    else if (align === 'start') align = 'end'
    else if (align === 'end') align = 'start'
  }
  return { side, align }
}

function formatPlacement(side: Side, align: Align, rtl: boolean): Placement {
  let outSide = side
  let outAlign = align
  if (rtl) {
    if (outSide === 'left') outSide = 'right'
    else if (outSide === 'right') outSide = 'left'
    else if (outAlign === 'start') outAlign = 'end'
    else if (outAlign === 'end') outAlign = 'start'
  }
  if (outAlign === 'center') return outSide
  if (outSide === 'top' || outSide === 'bottom') {
    return `${outSide}${outAlign === 'start' ? 'Left' : 'Right'}` as Placement
  }
  return `${outSide}${outAlign === 'start' ? 'Top' : 'Bottom'}` as Placement
}

/** 根据锚点矩形与浮层自身尺寸（未缩放的 offsetWidth/Height）计算视口内坐标与缩放原点。 */
export function computePosition(
  anchor: VirtualRect,
  floating: { readonly width: number; readonly height: number },
  options: ComputePositionOptions = {},
): FloatingPosition {
  const {
    placement = 'bottomLeft',
    offset = 6,
    padding = 8,
    rtl = false,
    viewport = {
      width: typeof window !== 'undefined' ? window.innerWidth : 1024,
      height: typeof window !== 'undefined' ? window.innerHeight : 768,
    },
  } = options
  const { width: fw, height: fh } = floating
  const { width: vw, height: vh } = viewport
  const parsed = parsePlacement(placement, rtl)
  let side = parsed.side
  const align = parsed.align

  let left = 0
  let top = 0
  let rawCross = 0

  if (side === 'top' || side === 'bottom') {
    const bottomTop = anchor.bottom + offset
    const topTop = anchor.top - offset - fh
    const bottomOverflow = bottomTop + fh - (vh - padding)
    const topOverflow = padding - topTop
    if (side === 'bottom' && bottomOverflow > 0 && topOverflow < bottomOverflow) {
      side = 'top'
    } else if (side === 'top' && topOverflow > 0 && bottomOverflow < topOverflow) {
      side = 'bottom'
    }
    top = side === 'bottom' ? bottomTop : topTop
    top = clamp(top, padding, Math.max(padding, vh - padding - fh))

    if (align === 'start') rawCross = anchor.left
    else if (align === 'end') rawCross = anchor.right - fw
    else rawCross = anchor.left + (anchor.width - fw) / 2
    left = clamp(rawCross, padding, Math.max(padding, vw - padding - fw))
  } else {
    const rightLeft = anchor.right + offset
    const leftLeft = anchor.left - offset - fw
    const rightOverflow = rightLeft + fw - (vw - padding)
    const leftOverflow = padding - leftLeft
    if (side === 'right' && rightOverflow > 0 && leftOverflow < rightOverflow) {
      side = 'left'
    } else if (side === 'left' && leftOverflow > 0 && rightOverflow < leftOverflow) {
      side = 'right'
    }
    left = side === 'right' ? rightLeft : leftLeft
    left = clamp(left, padding, Math.max(padding, vw - padding - fw))

    if (align === 'start') rawCross = anchor.top
    else if (align === 'end') rawCross = anchor.bottom - fh
    else rawCross = anchor.top + (anchor.height - fh) / 2
    top = clamp(rawCross, padding, Math.max(padding, vh - padding - fh))
  }

  let originX: string
  let originY: string
  if (side === 'top' || side === 'bottom') {
    originY = side === 'bottom' ? '0px' : '100%'
    if (align === 'start') {
      originX =
        Math.abs(left - rawCross) < 0.5 || anchor.left <= left
          ? '0px'
          : `${Math.round(clamp(anchor.left - left, 0, fw))}px`
    } else if (align === 'end') {
      originX =
        Math.abs(left - rawCross) < 0.5 || anchor.right >= left + fw
          ? '100%'
          : `${Math.round(clamp(anchor.right - left, 0, fw))}px`
    } else {
      originX =
        Math.abs(left - rawCross) < 0.5
          ? '50%'
          : `${Math.round(clamp(anchor.left + anchor.width / 2 - left, 0, fw))}px`
    }
  } else {
    originX = side === 'right' ? '0px' : '100%'
    if (align === 'start') {
      originY =
        Math.abs(top - rawCross) < 0.5 || anchor.top <= top
          ? '0px'
          : `${Math.round(clamp(anchor.top - top, 0, fh))}px`
    } else if (align === 'end') {
      originY =
        Math.abs(top - rawCross) < 0.5 || anchor.bottom >= top + fh
          ? '100%'
          : `${Math.round(clamp(anchor.bottom - top, 0, fh))}px`
    } else {
      originY =
        Math.abs(top - rawCross) < 0.5
          ? '50%'
          : `${Math.round(clamp(anchor.top + anchor.height / 2 - top, 0, fh))}px`
    }
  }

  return {
    left: Math.round(left),
    top: Math.round(top),
    placement: formatPlacement(side, align, rtl),
    transformOrigin: `${originX} ${originY}`,
  }
}

/** 构造点状虚拟锚点矩形（用于右键菜单等坐标触发场景）。 */
export function pointRect(x: number, y: number): VirtualRect {
  return { left: x, top: y, right: x, bottom: y, width: 0, height: 0 }
}

export interface UseFloatingPositionOptions {
  /** 是否挂载且需要定位（包含进场与打开阶段；离场阶段保持最后位置不再跳动）。 */
  readonly active: boolean
  /** 触发元素（优先使用 `virtualRect` 时可省略）。 */
  readonly anchorEl: Element | null
  /** 虚拟锚点矩形（右键菜单或截断提示）。 */
  readonly virtualRect?: VirtualRect | null
  /** 浮层 DOM 引用。 */
  readonly floatingRef: RefObject<HTMLElement | null>
  /** 目标方位。 */
  readonly placement?: Placement
  /** 与锚点的间隙（px）。 */
  readonly offset?: number
  /** 距视口边缘的最小留白（px）。 */
  readonly padding?: number
}

/**
 * 同步计算并将定位写入浮层元素样式（`left`、`top`、`transformOrigin`、`data-placement`），
 * 并在滚动、视口缩放及锚点/浮层尺寸变化时用 rAF 合并刷新。
 * 返回 `update` 函数，供进场过渡强制回流前确保坐标已就位。
 */
export function useFloatingPosition(options: UseFloatingPositionOptions): () => void {
  const { active, anchorEl, virtualRect, floatingRef, placement, offset, padding } = options
  const latest = useRef({ anchorEl, virtualRect, placement, offset, padding })
  latest.current = { anchorEl, virtualRect, placement, offset, padding }

  const update = useCallback(() => {
    const el = floatingRef.current
    if (!el) return
    const {
      anchorEl: anchor,
      virtualRect: vRect,
      placement: place,
      offset: gap,
      padding: pad,
    } = latest.current
    const rect: VirtualRect | null = vRect ?? (anchor ? anchor.getBoundingClientRect() : null)
    if (!rect) return
    // 读取未受 CSS transform: scale(...) 影响的真实布局宽高
    const width = el.offsetWidth
    const height = el.offsetHeight
    const rtl = getComputedStyle(anchor ?? el).direction === 'rtl'
    const pos = computePosition(
      rect,
      { width, height },
      { placement: place, offset: gap, padding: pad, rtl },
    )
    // 如果浮层处在非视口定位块内（极少数含 transform 祖先），扣除其偏移
    let adjustX = 0
    let adjustY = 0
    const offsetParent = el.offsetParent
    if (
      offsetParent instanceof HTMLElement &&
      offsetParent !== document.body &&
      offsetParent !== document.documentElement &&
      getComputedStyle(el).position === 'fixed'
    ) {
      const pr = offsetParent.getBoundingClientRect()
      adjustX = pr.left
      adjustY = pr.top
    }
    el.style.left = `${pos.left - adjustX}px`
    el.style.top = `${pos.top - adjustY}px`
    el.style.transformOrigin = pos.transformOrigin
    el.dataset.placement = pos.placement
  }, [floatingRef])

  useIsoLayoutEffect(() => {
    if (!active) return
    update()
  }, [active, anchorEl, virtualRect, placement, offset, padding, update])

  useEffect(() => {
    if (!active) return
    let raf = 0
    const schedule = () => {
      if (raf !== 0) return
      raf = requestAnimationFrame(() => {
        raf = 0
        update()
      })
    }
    window.addEventListener('resize', schedule)
    window.addEventListener('scroll', schedule, true)
    let ro: ResizeObserver | undefined
    if (typeof ResizeObserver === 'function') {
      ro = new ResizeObserver(schedule)
      if (anchorEl) ro.observe(anchorEl)
      if (floatingRef.current) ro.observe(floatingRef.current)
    }
    return () => {
      if (raf !== 0) cancelAnimationFrame(raf)
      window.removeEventListener('resize', schedule)
      window.removeEventListener('scroll', schedule, true)
      ro?.disconnect()
    }
  }, [active, anchorEl, floatingRef, update])

  return update
}
