import { type Ref, type RefCallback, useCallback, useEffect, useMemo, useRef } from 'react'
import { useIsoLayoutEffect } from './internal.ts'

/** 合并引用：React 19 的回调清理函数优先；没有清理函数的回调与对象引用在卸载时置空。 */
export function composeRefs<T>(...refs: (Ref<T> | undefined)[]): RefCallback<T> {
  return (value) => {
    const cleanups = refs.map((ref) => {
      if (typeof ref === 'function') return ref(value)
      if (ref) ref.current = value
      return undefined
    })
    if (value === null) return
    return () => {
      refs.forEach((ref, i) => {
        const cleanup = cleanups[i]
        if (typeof cleanup === 'function') cleanup()
        else if (typeof ref === 'function') ref(null)
        else if (ref) ref.current = null
      })
    }
  }
}

/**
 * 稳定地合并两个引用：只有一个时原样返回，两个都在时按引用身份 memo 化，
 * 避免父组件每次重渲染都重建回调引用导致 React 反复卸载并重挂载 ref。
 */
export function useComposedRefs<T>(
  a: Ref<T> | undefined,
  b: Ref<T> | undefined,
): Ref<T> | undefined {
  return useMemo(() => {
    if (!a) return b
    if (!b) return a
    if (a === b) return a
    return composeRefs(a, b)
  }, [a, b])
}

function applyRef<T>(ref: Ref<T> | undefined, value: T): (() => void) | undefined {
  if (typeof ref === 'function') {
    const cleanup = ref(value)
    return typeof cleanup === 'function' ? cleanup : undefined
  }
  if (ref) ref.current = value
  return undefined
}

/** Checkbox、Radio 的内部句柄只用于取出原生 input，不把依赖的句柄暴露给使用方；内部 input 重建时同步更新外部 ref。 */
export function useInputRef(ref: Ref<HTMLInputElement> | undefined) {
  const inputRef = useRef<HTMLInputElement | null>(null)
  const outerRef = useRef(ref)
  const cleanupRef = useRef<(() => void) | undefined>(undefined)

  const detach = useCallback((target: Ref<HTMLInputElement> | undefined) => {
    if (cleanupRef.current) {
      const fn = cleanupRef.current
      cleanupRef.current = undefined
      fn()
    } else if (target) {
      if (typeof target === 'function') target(null)
      else target.current = null
    }
  }, [])

  const attach = useCallback(
    (target: Ref<HTMLInputElement> | undefined, node: HTMLInputElement) => {
      if (!target) return
      cleanupRef.current = applyRef(target, node)
    },
    [],
  )

  useIsoLayoutEffect(() => {
    const prev = outerRef.current
    if (prev === ref) return
    if (inputRef.current) {
      detach(prev)
      attach(ref, inputRef.current)
    }
    outerRef.current = ref
  }, [ref, detach, attach])

  useEffect(
    () => () => {
      if (!inputRef.current) return
      detach(outerRef.current)
      inputRef.current = null
    },
    [detach],
  )

  // 不让 antd 合并使用方的回调引用：它会丢弃 React 19 的清理函数，还可能保留更换前的回调。
  return useCallback(
    (value: { input: HTMLInputElement | null } | null) => {
      const next = value?.input ?? null
      if (next === inputRef.current) return
      if (inputRef.current) detach(outerRef.current)
      inputRef.current = next
      if (next) attach(outerRef.current, next)
      if (!next) return
      return () => {
        if (!inputRef.current) return
        detach(outerRef.current)
        inputRef.current = null
      }
    },
    [detach, attach],
  )
}
