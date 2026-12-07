/**
 * 表单内部的共享上下文：整表禁用状态、字段出错记录（按字段订阅，只重渲染对应 Form.Item）与 antd 字段引用工厂。
 * 组件库内部使用，不从入口导出。
 */
import { createContext, useCallback, useContext, useSyncExternalStore } from 'react'

/** 表单是否处于整表禁用态；自研与不消费 antd DisabledContext 的控件（如 Upload、Segmented、ColorPicker）通过 useFormDisabled 读取。 */
export const FormDisabledContext = createContext(false)

/** 读取最近的 Form 是否处于禁用态。 */
export function useFormDisabled(): boolean {
  return useContext(FormDisabledContext)
}

/** 字段名或嵌套路径，与 Form 的 FieldName 结构一致。 */
export type FormFieldPath = string | number | readonly (string | number)[]

/** 把单个字段名或嵌套路径统一转为数组路径。 */
export function toFieldPath(name: FormFieldPath): (string | number)[] {
  return typeof name === 'string' || typeof name === 'number' ? [name] : [...name]
}

/** 序列化字段路径为唯一键，避免 `['a_b']` 与 `['a', 'b']` 冲突。 */
export function fieldKey(name: FormFieldPath): string {
  return JSON.stringify(toFieldPath(name))
}

/** 单个表单的出错字段记录：按字段键订阅，状态变化时只通知受影响的 Form.Item。 */
export interface FormErroredStore {
  has(key: string): boolean
  mark(key: string): void
  clear(names?: readonly FormFieldPath[]): void
  subscribe(key: string, listener: () => void): () => void
}

/** 创建每个 Form 独立的出错字段存储。 */
export function createFormErroredStore(): FormErroredStore {
  const errored = new Set<string>()
  const listeners = new Map<string, Set<() => void>>()
  const notifyKey = (key: string) => {
    const set = listeners.get(key)
    if (!set) return
    for (const fn of set) fn()
  }
  return {
    has: (key) => errored.has(key),
    mark: (key) => {
      if (errored.has(key)) return
      errored.add(key)
      notifyKey(key)
    },
    clear: (names) => {
      if (errored.size === 0) return
      if (names === undefined) {
        const prev = [...errored]
        errored.clear()
        for (const key of prev) notifyKey(key)
        return
      }
      for (const name of names) {
        const key = fieldKey(name)
        if (errored.delete(key)) notifyKey(key)
      }
    },
    subscribe: (key, listener) => {
      let set = listeners.get(key)
      if (!set) {
        set = new Set()
        listeners.set(key, set)
      }
      set.add(listener)
      return () => {
        set.delete(listener)
        if (set.size === 0) listeners.delete(key)
      }
    },
  }
}

/** 当前 Form 的出错字段存储。 */
export const FormErroredContext = createContext<FormErroredStore | null>(null)

const noop = () => {}
const returnFalse = () => false

/** 订阅指定字段键是否曾经校验出错。`key` 为 null 或不在 Form 内时恒返回 false。 */
export function useFieldErrored(key: string | null): boolean {
  const store = useContext(FormErroredContext)
  const subscribe = useCallback(
    (listener: () => void) => (store && key !== null ? store.subscribe(key, listener) : noop),
    [store, key],
  )
  const getSnapshot = useCallback(
    () => (store && key !== null ? store.has(key) : false),
    [store, key],
  )
  return useSyncExternalStore(subscribe, getSnapshot, returnFalse)
}

/** antd 内部用于记录字段实例（供 scrollToField / scrollToFirstError 聚焦）的回调工厂。 */
export type FormItemRefFactory = (name: (string | number)[]) => (node: unknown) => void

/** 当前 Form 对应的原始 itemRef 工厂：由 Form.Item 用 React 19 兼容的 useComposedRefs 合并，避免 @rc-component/util 丢失 ref 清理函数。 */
export const FormItemRefContext = createContext<FormItemRefFactory | undefined>(undefined)
