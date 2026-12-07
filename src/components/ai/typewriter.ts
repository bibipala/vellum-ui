/**
 * 打字机：把不断变长的文字按片段到达的节奏匀速放出，而不是一块一块地出现。
 *
 * - 节奏模型（createPacer）与 React 无关：每到一个片段，把「还没放出的部分」平均分摊到预计的下一个片段到达之前
 *   （片段间隔的指数移动平均，限制在 50–500ms），两个片段之间速度不变；速度不低于每秒 30 个字。
 * - useTypewriter 用 requestAnimationFrame 推进，每帧最多更新一次；放出的永远是原文的前缀，并且不切开一个字
 *   （按字素簇对齐：emoji、国旗、带附加符号的字母不会只显示一半）。
 * - 挂载时已有的文字立即显示（如重新打开的历史回复），只有之后到达的部分逐字放出；不是在原文后面追加
 *   （整段被替换）时立即显示新的全文；`active` 为 false（流结束、减少动态效果）时直接显示全文。
 * 组件库内部使用（StreamingText），不从入口导出。
 */
import { useEffect, useRef, useState } from 'react'

const DEFAULT_INTERVAL_MS = 100
const MIN_HORIZON_MS = 50
const MAX_HORIZON_MS = 500
/** 片段间隔的指数移动平均中，新间隔的权重。 */
const EWMA_ALPHA = 0.3
/** 最低速度：每毫秒的字数（每秒 30 个字）。 */
const MIN_RATE = 30 / 1000

const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v))

/** 打字机的节奏模型。时间单位为毫秒（performance.now() 的值）。 */
export interface Pacer {
  /** 已经放出的字数（UTF-16 码元，未按字素对齐）。 */
  readonly shown: number
  /** 文字的总长度。 */
  readonly target: number
  /** 当前速度（每毫秒的字数）。 */
  readonly rate: number
  /** 文字变长到 `length`（在时刻 `now` 收到一个片段）。 */
  arrive(length: number, now: number): void
  /** 推进到时刻 `now`，返回已经放出的字数。 */
  advance(now: number): number
  /** 把已放出长度向前对齐到字素簇边界，避免多码元 emoji 之后停顿或下段突增。 */
  sync(shown: number): void
  /** 立即全部放出（流结束、文字被替换），并忘掉之前的节奏。 */
  reset(length: number): void
}

/** 创建节奏模型；`initialLength` 是一开始就显示的字数。 */
export function createPacer(initialLength: number): Pacer {
  let shown = initialLength
  let target = initialLength
  let rate = 0
  let interval = DEFAULT_INTERVAL_MS
  let lastArrival: number | null = null
  let lastTick = 0
  return {
    get shown() {
      return Math.floor(shown)
    },
    get target() {
      return target
    },
    get rate() {
      return rate
    },
    arrive(length, now) {
      if (length <= target) {
        target = length
        shown = Math.min(shown, length)
        return
      }
      if (lastArrival !== null) {
        const gap = clamp(now - lastArrival, 16, 2000)
        interval = clamp(
          (1 - EWMA_ALPHA) * interval + EWMA_ALPHA * gap,
          MIN_HORIZON_MS,
          MAX_HORIZON_MS,
        )
      }
      // 之前已经放完、处于空闲：从现在开始计时（不把空闲的时间算进去）
      if (shown >= target) lastTick = now
      lastArrival = now
      target = length
      rate = Math.max(MIN_RATE, (target - shown) / interval)
    },
    advance(now) {
      const dt = Math.max(0, now - lastTick)
      lastTick = now
      if (shown < target) shown = Math.min(target, shown + rate * dt)
      return Math.floor(shown)
    },
    sync(length) {
      const aligned = clamp(length, 0, target)
      if (aligned > shown) shown = aligned
    },
    reset(length) {
      shown = length
      target = length
      rate = 0
      interval = DEFAULT_INTERVAL_MS
      lastArrival = null
    },
  }
}

let segmenter: Intl.Segmenter | null | undefined

/** 字素簇最长按这个窗口查找（一般的 emoji 序列远短于它）。 */
const CLUSTER_WINDOW = 32
const COMBINING_MARK = /^\p{M}$/u
const isHighSurrogate = (code: number) => code >= 0xd800 && code <= 0xdbff
const isLowSurrogate = (code: number) => code >= 0xdc00 && code <= 0xdfff
const isRegionalIndicator = (cp: number) => cp >= 0x1f1e6 && cp <= 0x1f1ff

/** 可能附着在相邻码位上的扩展/连接字符（ZWJ、变体选择符、肤色修饰、标签、组合记号）。 */
function isGraphemeContinuation(cp: number): boolean {
  if (cp === 0x200d || cp === 0x200c) return true
  if (cp >= 0x0300 && cp <= 0x036f) return true
  if (cp >= 0xfe00 && cp <= 0xfe0f) return true
  if (cp >= 0x1f3fb && cp <= 0x1f3ff) return true
  if (cp >= 0xe0020 && cp <= 0xe007f) return true
  if (cp >= 0xe0100 && cp <= 0xe01ef) return true
  if (cp < 0x0300) return false
  return COMBINING_MARK.test(String.fromCodePoint(cp))
}

function prevCodePointStart(text: string, index: number): number {
  const i = index - 1
  if (i > 0 && isLowSurrogate(text.charCodeAt(i)) && isHighSurrogate(text.charCodeAt(i - 1)))
    return i - 1
  return i
}

/**
 * 把截断位置向后移到字素簇的边界：不显示半个 emoji、国旗或带附加符号的字母。
 * 没有 Intl.Segmenter 时至少不切开代理对。
 */
export function alignToGrapheme(text: string, length: number): number {
  if (length <= 0) return 0
  if (length >= text.length) return text.length
  if (segmenter === undefined)
    segmenter =
      typeof Intl !== 'undefined' && typeof Intl.Segmenter === 'function'
        ? new Intl.Segmenter(undefined, { granularity: 'grapheme' })
        : null
  if (!segmenter) {
    const code = text.charCodeAt(length - 1)
    return isHighSurrogate(code) ? length + 1 : length
  }
  // 把窗口两端退/进到真正的字素簇边界（跨过代理对、ZWJ、变体选择符、组合记号与连续国旗区域指示符）
  let start = Math.max(0, length - CLUSTER_WINDOW)
  if (
    start > 0 &&
    isLowSurrogate(text.charCodeAt(start)) &&
    isHighSurrogate(text.charCodeAt(start - 1))
  )
    start--
  while (start > 0) {
    const cp = text.codePointAt(start) ?? 0
    const prevIdx = prevCodePointStart(text, start)
    const prevCp = text.codePointAt(prevIdx) ?? 0
    if (
      isGraphemeContinuation(cp) ||
      isRegionalIndicator(cp) ||
      prevCp === 0x200d ||
      (cp === 0x0a && prevCp === 0x0d)
    ) {
      start = prevIdx
    } else {
      break
    }
  }
  let end = Math.min(text.length, length + CLUSTER_WINDOW)
  if (
    end > 0 &&
    end < text.length &&
    isLowSurrogate(text.charCodeAt(end)) &&
    isHighSurrogate(text.charCodeAt(end - 1))
  )
    end++
  while (end < text.length) {
    const cp = text.codePointAt(end) ?? 0
    const prevCp = end > 0 ? (text.codePointAt(prevCodePointStart(text, end)) ?? 0) : 0
    if (
      isGraphemeContinuation(cp) ||
      isRegionalIndicator(cp) ||
      prevCp === 0x200d ||
      (cp === 0x0a && prevCp === 0x0d)
    ) {
      end += cp > 0xffff ? 2 : 1
    } else {
      break
    }
  }
  for (const { index, segment } of segmenter.segment(text.slice(start, end))) {
    const from = start + index
    const to = from + segment.length
    if (from >= length) return from
    if (to >= length) return to
  }
  return end
}

/**
 * 打字机 hook：返回此刻应当显示的文字（`text` 的前缀）。`active` 为 false 时原样返回 `text`。
 * 服务端与第一次渲染返回全文（挂载时已有的文字立即显示），所以注水时两边一致。
 */
export function useTypewriter(text: string, active: boolean): string {
  const [pacer] = useState(() => createPacer(text.length))
  const [state, setState] = useState(() => ({ shown: text.length, text, active }))
  const frame = useRef<number | null>(null)
  const latest = useRef(text)
  const shownRef = useRef(text.length)
  const wasActive = useRef(active)

  // 渲染期间先同步 active 切换与整段替换，避免在 useEffect 运行前闪现一帧空白、回退或半个代理对
  let displayShown = state.shown
  if (!active) {
    if (state.active) setState({ shown: text.length, text, active: false })
  } else {
    const displayed = state.text.slice(0, Math.min(state.shown, state.text.length))
    const replaced = !text.startsWith(displayed)
    if (!state.active || replaced) {
      displayShown = text.length
      setState({ shown: text.length, text, active: true })
    }
  }

  useEffect(() => {
    const previous = latest.current
    latest.current = text
    const stop = () => {
      if (frame.current !== null) cancelAnimationFrame(frame.current)
      frame.current = null
    }
    const showAll = () => {
      stop()
      pacer.reset(text.length)
      shownRef.current = text.length
      setState((s) =>
        s.shown === text.length && s.text === text && s.active === active
          ? s
          : { shown: text.length, text, active },
      )
    }
    if (!active) {
      // 不活动时返回值就是全文，不需要为每个片段多渲染一次：只同步模型，状态等重新活动时再设
      wasActive.current = false
      stop()
      pacer.reset(text.length)
      shownRef.current = text.length
      return
    }
    // 刚打开（如流重新开始、减少动态效果被关闭）、或整段被替换：现有的文字立即显示，之后到达的才逐字放出
    const replaced = !text.startsWith(previous.slice(0, shownRef.current))
    if (!wasActive.current || replaced) {
      wasActive.current = true
      showAll()
      return
    }
    if (text.length === pacer.target) return
    pacer.arrive(text.length, performance.now())
    if (frame.current !== null) return
    const tick = (now: number) => {
      frame.current = null
      const value = latest.current
      const raw = pacer.advance(now)
      const next = alignToGrapheme(value, raw)
      if (next > raw) pacer.sync(next)
      if (next !== shownRef.current) {
        shownRef.current = next
        setState({ shown: next, text: value, active: true })
      }
      if (next < value.length) frame.current = requestAnimationFrame(tick)
    }
    frame.current = requestAnimationFrame(tick)
  }, [text, active, pacer])

  useEffect(
    () => () => {
      if (frame.current !== null) cancelAnimationFrame(frame.current)
      frame.current = null
    },
    [],
  )

  if (!active) return text
  const safeShown = displayShown >= text.length ? text.length : alignToGrapheme(text, displayShown)
  return safeShown >= text.length ? text : text.slice(0, safeShown)
}
