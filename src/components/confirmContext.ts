/**
 * App 为危险确认（useConfirmDanger）提供的原生对话框上下文（组件库内部使用，不从入口导出）。
 * 最外层 App 渲染原生 ConfirmDialogHost，嵌套 App 沿用外层上下文，调用方的语言表随请求传入。
 */
import type { ReactNode } from 'react'
import { createContext } from 'react'

/** 一次危险确认请求（包含在调用方语言环境下已解析好的文案）。 */
export interface ConfirmDangerRequest {
  readonly title: string
  readonly description: ReactNode
  readonly confirmText?: string
  readonly okText: string
  readonly cancelText: string
  readonly promptLabel: string
}

export type ConfirmDialogOpen = (request: ConfirmDangerRequest) => Promise<boolean>

export const ConfirmDialogContext = createContext<ConfirmDialogOpen | null>(null)
