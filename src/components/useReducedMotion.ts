/**
 * 「减少动态效果」是否打开（组件库内部使用，不从入口导出）：系统设置（prefers-reduced-motion）或 ThemeProvider 的
 * `reducedMotion`（通过 ReducedMotionContext 传递，支持嵌套 ThemeProvider）。服务端为 false，任一设置变化时立即更新。
 *
 * CSS 中的动效由令牌归零处理（base.css）；这个 hook 用于由脚本驱动的动效（打字机），以及从令牌读取时长、需要在
 * 设置变化时重新读取的地方（图表）。
 */
import { useSyncExternalStore } from 'react'
import { useReducedMotionContext } from '../theme/context.ts'

const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)'

// 模块级共享的 matchMedia 订阅：多个组件同时挂载时只注册一个 MediaQueryList 监听器，最后一个卸载时移除
const listeners = new Set<() => void>()
let activeMql: MediaQueryList | null = null

const handleMediaChange = () => {
  for (const listener of listeners) listener()
}

function subscribeSystemReducedMotion(onChange: () => void): () => void {
  listeners.add(onChange)
  if (listeners.size === 1 && typeof matchMedia === 'function') {
    activeMql = matchMedia(REDUCED_MOTION_QUERY)
    activeMql.addEventListener('change', handleMediaChange)
  }
  return () => {
    listeners.delete(onChange)
    if (listeners.size === 0 && activeMql) {
      activeMql.removeEventListener('change', handleMediaChange)
      activeMql = null
    }
  }
}

function getSystemReducedMotion(): boolean {
  if (activeMql) return activeMql.matches
  return typeof matchMedia === 'function' ? matchMedia(REDUCED_MOTION_QUERY).matches : false
}

function getServerSnapshot(): boolean {
  return false
}

/** 「减少动态效果」是否打开（系统设置或应用内开关）。 */
export function useReducedMotion(): boolean {
  const systemReduced = useSyncExternalStore(
    subscribeSystemReducedMotion,
    getSystemReducedMotion,
    getServerSnapshot,
  )
  const inAppReduced = useReducedMotionContext()
  if (inAppReduced !== null) return systemReduced || inAppReduced
  // ThemeProvider 之外（如独立测试或外部手动设置根属性）：回退读取文档根上的标记
  const fallback =
    typeof document !== 'undefined' && document.documentElement.dataset.vlReducedMotion === 'true'
  return systemReduced || fallback
}
