/**
 * 消息条：从底部居中滑入，最多叠 3 条（新的在下）；默认 4 秒、带「撤销」的 6 秒，悬停或键盘焦点
 * 在消息条上时暂停计时；同一个 key 原地更新。计时与叠放的规则在 messageStore.ts（与 React 无关），这里只做界面。
 *
 * App 完全原生实现消息条与危险确认对话框容器（ConfirmDialogContext），不依赖 antd 的 App 或 Modal.useModal()。
 */
import { CircleAlert, CircleCheck, CircleX, Info, LoaderCircle } from 'lucide-react'
import type { ReactNode, RefObject } from 'react'
import {
  createContext,
  isValidElement,
  useCallback,
  useContext,
  useEffect,
  useId,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react'
import { createPortal } from 'react-dom'
import { useT } from '../i18n/index.ts'
import { antdCssVarClass, ThemeBaseContext } from '../theme/context.ts'
import { Button } from './basic.tsx'
import type { ConfirmDangerRequest, ConfirmDialogOpen } from './confirmContext.ts'
import { ConfirmDialogContext } from './confirmContext.ts'
import feedbackCss from './feedback.module.css'
import type { GlyphTone, IconComponent } from './glyph.tsx'
import { Glyph } from './glyph.tsx'
import type { InputRef } from './input.tsx'
import { Input } from './input.tsx'
import { useIsoLayoutEffect } from './internal.ts'
import loadingCss from './loading.module.css'
import styles from './message.module.css'
import type { MessageEntry, MessageKind, MessageStore } from './messageStore.ts'
import { createMessageApi, createMessageStore, MESSAGE_DEFAULTS } from './messageStore.ts'
import overlayCss from './overlays.module.css'
import { ModalDialog } from './overlays.tsx'
import { useExitTransition } from './useExitTransition.ts'
import hidden from './visually-hidden.module.css'

/**
 * Global settings of messages.
 * @zh 消息条的全局设置。
 */
export interface MessageConfig {
  /**
   * Maximum number of messages shown at the same time; beyond that, the oldest one leaves first.
   * @zh 最多同时显示几条；超出时最早的一条先离开。
   * @default 3
   */
  readonly maxCount?: number
  /**
   * Default number of seconds a message is shown (messages with "Undo" have their own default of 6 seconds).
   * @zh 普通消息的默认显示秒数（带「撤销」的消息条另有默认值 6 秒）。
   * @default 4
   */
  readonly duration?: number
}

/** App 自有的属性。 */
interface AppOwnProps {
  /**
   * The application.
   * @zh 应用的内容。
   */
  readonly children?: ReactNode
  /**
   * Global settings of messages. Only applies to the outermost App: nested Apps use the messages of the outer one.
   * @zh 消息条的全局设置。只在最外层的 App 上生效：嵌套的 App 沿用外层的消息条。
   */
  readonly message?: MessageConfig
}

/**
 * Props of App.
 * @zh App 属性。
 */
export interface AppProps extends AppOwnProps {}

/**
 * A message as an object, for the methods of `MessageApi` (`success`, `error` and so on): the content plus a
 * duration, a key or a close callback.
 * @zh 对象形式的消息条参数，用于 `MessageApi` 的方法（`success`、`error` 等）：内容，以及时长、键或关闭回调。
 */
export interface MessageOptions {
  /**
   * Content of the message: a short text, such as "Project saved".
   * @zh 消息内容：简短的文字，如「项目已保存」。
   */
  readonly content: ReactNode
  /**
   * Seconds the message is shown; `0` keeps it until it is closed; a negative value is not a duration and the
   * default is used. The timer pauses while the pointer or keyboard
   * focus is on a message. Takes precedence over the second argument of the method; the default is the `duration`
   * of App's `message` setting (4 seconds).
   * @zh 显示的秒数；`0` 表示不自动关闭，直到被关闭；负数不是合法的时长，按默认时长。鼠标悬停或键盘焦点在消息条上时暂停计时。优先于方法的第二个
   * 参数；默认取 App 的 `message` 设置中的 `duration`（4 秒）。
   */
  readonly duration?: number
  /**
   * Unique key: showing a message with the key of a message that is still shown updates that message in place (its
   * content, type and timer), such as turning "Saving" into "Saved". Also used by `destroy(key)`.
   * @zh 唯一键：用仍在显示的消息条的键再显示一条时，原地更新那一条（内容、类型与计时），如把「保存中」更新为
   * 「已保存」。`destroy(key)` 也用它。
   */
  readonly key?: string | number
  /**
   * Called once when the message closes: when its time is up, when it is closed by the returned function or
   * `destroy`, or when it is pushed out by newer messages. Not called when the message is updated through its `key`
   * (the new options replace it), nor when App unmounts.
   * @zh 消息条关闭时调用一次：时间到、被返回的关闭函数或 `destroy` 关闭、被更新的消息挤出时。通过 `key` 原地更新时
   * 不调用（由新的参数替换），App 卸载时也不调用。
   */
  readonly onClose?: () => void
}

/**
 * Options of `MessageApi.undoable`: a message with an "Undo" button.
 * @zh `MessageApi.undoable` 的参数：带「撤销」按钮的消息条。
 */
export interface UndoableMessageOptions {
  /**
   * Content of the message: what was just done, such as "Moved 3 files to the trash".
   * @zh 消息内容：说明刚才做了什么，如「已将 3 个文件移到回收站」。
   */
  readonly content: ReactNode
  /**
   * Called when "Undo" is clicked (only once, even on a double click); the message closes at the same time. Revert
   * the action here.
   * @zh 点击「撤销」时调用（只调用一次，连点也一样），消息条同时关闭。在这里撤回刚才的操作。
   */
  readonly onUndo: () => void
  /**
   * Seconds the message is shown; `0` keeps it until it is closed; a negative value is not a duration and the
   * default is used. The timer pauses while the pointer or keyboard
   * focus is on a message.
   * @zh 显示的秒数；`0` 表示不自动关闭。鼠标悬停或键盘焦点在消息条上时暂停计时。
   * @default 6
   */
  readonly duration?: number
}

/**
 * Closes the message it was returned for (returned by the methods of `MessageApi`). Calling it after the message
 * has closed does nothing, unless a new message with the same `key` is shown by then: it closes that one.
 * @zh 关闭对应的那一条消息（由 `MessageApi` 的方法返回）。消息已经关闭后再调用不起作用；但如果此时又显示了同一个
 * `key` 的消息，会关闭那一条。
 */
export type CloseMessage = () => void

/**
 * Shows a message of one type. The first argument is the content (`message.success('Saved')`) or a
 * `MessageOptions` object (`{ content, key, duration, onClose }`); the optional second argument is the number of
 * seconds it is shown. Returns a function that closes the message.
 * @zh 显示一种类型的消息条。第一个参数是内容（`message.success('已保存')`）或 `MessageOptions` 对象
 * （`{ content, key, duration, onClose }`）；可选的第二个参数是显示的秒数。返回关闭这条消息的函数。
 */
export type ShowMessage = (content: ReactNode | MessageOptions, duration?: number) => CloseMessage

/**
 * The messages API returned by useMessage: one method per type of message, plus `undoable` and `destroy`.
 * @zh useMessage 返回的消息条接口：每种类型一个方法，另有 `undoable` 与 `destroy`。
 */
export interface MessageApi {
  /**
   * Shows a success message, such as "Saved".
   * @zh 显示成功消息，如「已保存」。
   */
  readonly success: ShowMessage
  /**
   * Shows an error message. Write a readable text for the user rather than the raw exception. Screen readers announce
   * it immediately.
   * @zh 显示失败消息。内容写成用户能看懂的文字，不要显示原始异常。读屏立即播报。
   */
  readonly error: ShowMessage
  /**
   * Shows a neutral information message.
   * @zh 显示一般信息。
   */
  readonly info: ShowMessage
  /**
   * Shows a warning message.
   * @zh 显示警告消息。
   */
  readonly warning: ShowMessage
  /**
   * Shows a message for work in progress, with a spinning icon. Pass `{ content, key, duration: 0 }` so that it
   * stays, then show the result with the same `key` to replace it.
   * @zh 显示进行中的消息，图标转动。传 `{ content, key, duration: 0 }` 使它不自动关闭，完成后用同一个 `key` 显示结果，
   * 替换它。
   */
  readonly loading: ShowMessage
  /**
   * Shows the result of a reversible action (moving, archiving, deleting to the trash) with an "Undo" button and a
   * success icon, for 6 seconds by default; the timer pauses on hover. Clicking "Undo" closes the message and calls
   * `onUndo`. Returns a function that closes the message. For irreversible actions, ask first with
   * useConfirmDanger instead.
   * @zh 显示可恢复操作（移动、归档、删除到回收站）的结果，带「撤销」按钮与成功图标，默认显示 6 秒，悬停时暂停计时。
   * 点击「撤销」关闭消息条并调用 `onUndo`。返回关闭这条消息的函数。不可恢复的操作不要用它，改用 useConfirmDanger
   * 先确认。
   */
  readonly undoable: (options: UndoableMessageOptions) => CloseMessage
  /**
   * Closes the message with the given `key`, or all messages when no key is passed.
   * @zh 关闭指定 `key` 的消息；不传时关闭全部。
   */
  readonly destroy: (key?: string | number) => void
}

const MessageApiContext = createContext<MessageApi | null>(null)

const KIND_ICON: Record<MessageKind, { readonly icon: IconComponent; readonly tone: GlyphTone }> = {
  success: { icon: CircleCheck, tone: 'success' },
  error: { icon: CircleX, tone: 'danger' },
  warning: { icon: CircleAlert, tone: 'warning' },
  info: { icon: Info, tone: 'accent' },
  loading: { icon: LoaderCircle, tone: 'accent' },
}

/**
 * 一条消息。组件库内部使用（测试中直接渲染以检查结构），不从入口导出。
 * error 用 role="alert" 让读屏立即播报，其余用 role="status" 礼貌播报。
 * 离开时等自己的离场过渡真正结束（「减少动态效果」时立即）再通知状态机移除，时长只在样式里。
 */
export function MessageItem(props: {
  readonly entry: MessageEntry<ReactNode>
  readonly store?: MessageStore<ReactNode>
}) {
  const t = useT()
  const { entry, store } = props
  const icon = KIND_ICON[entry.kind]
  const reason = `item-${entry.id}`
  const ref = useRef<HTMLDivElement>(null)
  useExitTransition(ref, entry.leaving, () => store?.exited(entry.id))
  // 开始离开或卸载时立即解除这一条登记的暂停：离场中元素 pointer-events: none 不会触发 mouseleave，按钮禁用也不会触发 blur
  useEffect(() => {
    if (!entry.leaving) return
    store?.resume(`hover:${reason}`)
    store?.resume(`focus:${reason}`)
  }, [entry.leaving, store, reason])
  useEffect(
    () => () => {
      store?.resume(`hover:${reason}`)
      store?.resume(`focus:${reason}`)
    },
    [store, reason],
  )
  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: 元素的角色是 status / alert（按类型取值，静态检查看不出）；悬停与焦点只用于暂停计时，不是交互
    <div
      ref={ref}
      className={styles.message}
      data-vl-surface="floating"
      data-id={entry.id}
      data-kind={entry.kind}
      data-leaving={entry.leaving || undefined}
      role={entry.kind === 'error' ? 'alert' : 'status'}
      aria-live={entry.kind === 'error' ? undefined : 'polite'}
      onMouseEnter={() => {
        if (!entry.leaving) store?.pause(`hover:${reason}`)
      }}
      onMouseLeave={() => store?.resume(`hover:${reason}`)}
      onFocus={() => {
        if (!entry.leaving) store?.pause(`focus:${reason}`)
      }}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) store?.resume(`focus:${reason}`)
      }}
    >
      <span
        className={entry.kind === 'loading' ? `${styles.icon} ${loadingCss.spin}` : styles.icon}
        data-spin={entry.kind === 'loading' || undefined}
      >
        <Glyph icon={icon.icon} tone={icon.tone} />
      </span>
      <span className={styles.content}>{entry.content}</span>
      {entry.undo && (
        <button
          type="button"
          className={styles.undo}
          data-vl-state=""
          disabled={entry.leaving}
          tabIndex={entry.leaving ? -1 : undefined}
          onClick={entry.undo}
        >
          {t('message.undo')}
        </button>
      )}
    </div>
  )
}

const cssMs = (name: string) => {
  const v = getComputedStyle(document.documentElement).getPropertyValue(name).trim()
  const n = Number.parseFloat(v)
  return Number.isFinite(n) ? (v.endsWith('ms') ? n : n * 1000) : 0
}

/** 提取纯文本用于常驻播报区，避免重复渲染交互元素或 id。 */
function textOf(node: ReactNode): string {
  if (typeof node === 'string' || typeof node === 'number') return String(node)
  if (Array.isArray(node)) return node.map(textOf).join('')
  if (isValidElement<{ readonly children?: ReactNode }>(node)) return textOf(node.props.children)
  return ''
}

/**
 * 叠放的消息有增减时，其余消息平滑移到新位置（FLIP），不是瞬间跳过去。
 * 列表贴底排列，所以用「到列表底部的距离」比较位置；时长与曲线取令牌，「减少动态效果」时为 0，不做位移。
 */
function useFlip(list: RefObject<HTMLDivElement | null>, items: readonly unknown[]) {
  const last = useRef(new Map<string, number>())
  useIsoLayoutEffect(() => {
    void items
    const el = list.current
    if (!el) return
    const next = new Map<string, number>()
    const height = el.offsetHeight
    // 沿弹簧移到新位置；位移是叠加的（composite: add），移动途中又有增减时从当前位置继续，不会跳
    const duration = cssMs('--vl-motion-duration-spring')
    const easing = getComputedStyle(document.documentElement)
      .getPropertyValue('--vl-motion-ease-spring')
      .trim()
    for (const child of Array.from(el.children)) {
      if (!(child instanceof HTMLElement) || !child.dataset.id) continue
      const fromBottom = height - child.offsetTop
      const prev = last.current.get(child.dataset.id)
      next.set(child.dataset.id, fromBottom)
      if (prev === undefined || prev === fromBottom || duration <= 0) continue
      if (typeof child.animate !== 'function') continue
      try {
        child.animate(
          [{ transform: `translateY(${fromBottom - prev}px)` }, { transform: 'translateY(0)' }],
          { duration, easing: easing || 'ease-out', composite: 'add' },
        )
      } catch {
        // 旧引擎不支持 linear() 缓动或 composite: 'add' 时降级为直接到位
      }
    }
    last.current = next
  }, [items, list])
}

function MessageHost(props: { readonly store: MessageStore<ReactNode> }) {
  const t = useT()
  const { store } = props
  const items = useSyncExternalStore(store.subscribe, store.getSnapshot, store.getSnapshot)
  const list = useRef<HTMLDivElement>(null)
  useFlip(list, items)
  const polite = items
    .filter((m) => !m.leaving && m.kind !== 'error')
    .map((m) => ({ id: m.id, text: textOf(m.content) }))
    .filter((m) => m.text !== '')
  const assertive = items
    .filter((m) => !m.leaving && m.kind === 'error')
    .map((m) => ({ id: m.id, text: textOf(m.content) }))
    .filter((m) => m.text !== '')
  return createPortal(
    // 带名称的 section 即 region 地标（读屏可以按地标跳到这里）；常驻 live region 确保读屏提前注册播报区
    <section aria-label={t('message.region')} className={styles.region}>
      <div className={hidden.hidden} aria-live="polite" aria-atomic="true">
        {polite.map((m) => (
          <span key={m.id}>{m.text}</span>
        ))}
      </div>
      <div className={hidden.hidden} aria-live="assertive" aria-atomic="true">
        {assertive.map((m) => (
          <span key={m.id}>{m.text}</span>
        ))}
      </div>
      <div ref={list} className={styles.list}>
        {items.map((m) => (
          <MessageItem key={m.id} entry={m} store={store} />
        ))}
      </div>
    </section>,
    document.body,
  )
}

/**
 * Root component of the application: provides the context for messages (useMessage) and danger confirmations
 * (useConfirmDanger), so that they use the current theme. Place it inside ThemeProvider at the outermost level and
 * wrap the application only once; a nested App uses the messages and confirmation dialogs of the outer one, so
 * there are never two stacks. Its root element is a `div` that gives the application the body text of the theme
 * (font, size, line height and text color), also without `global.css`; your own styles take precedence over it.
 * Messages are rendered at the bottom center of `document.body`, at most 3 at a time; they disappear after 4
 * seconds by default, and the timer pauses while the pointer is over them.
 * @zh 应用根组件：为消息条（useMessage）与危险确认（useConfirmDanger）提供上下文，使它们继承当前主题。
 * 放在 ThemeProvider 之内、应用最外层，整个应用只包一次；嵌套的 App 沿用外层的消息条与确认对话框，不会出现两组。
 * 它的根元素是一个 `div`，为应用设置主题的正文样式（字体、字号、行高与文字颜色），不导入 `global.css` 时也一样；
 * 你自己的样式优先于它。消息条渲染到 `document.body` 底部居中，最多同时显示 3 条，默认 4 秒后消失，鼠标悬停时暂停计时。
 * @category Feedback
 * @usage Root component of the application; wrap standalone pages or tests that need messages or confirmations
 * @usageZh 应用的根组件；独立页面或测试中需要消息条、确认框时包一层
 */
export function App(props: AppProps) {
  const outer = useContext(MessageApiContext)
  // 嵌套的 App 沿用外层的消息条与对话框容器，只渲染根元素
  if (outer) return <AppRoot>{props.children}</AppRoot>
  return <RootApp {...props} />
}

/**
 * App 的根元素：主题的正文样式（message.module.css），以及 antd 的 CSS 变量的作用域（与原来的 antd App 相同：antd 的
 * 全局样式，如链接的颜色与过渡，引用这些变量）。
 */
function AppRoot(props: { readonly children?: ReactNode }) {
  const base = useContext(ThemeBaseContext)
  return (
    <div className={base ? `${styles.app} ${antdCssVarClass(base.theme)}` : styles.app}>
      {props.children}
    </div>
  )
}

interface PendingConfirm {
  readonly id: number
  readonly request: ConfirmDangerRequest
  readonly resolve: (ok: boolean) => void
  settled: boolean
}

function ConfirmDialogBody(props: {
  readonly request: ConfirmDangerRequest
  readonly value: string
  readonly onChange: (value: string) => void
  readonly onSubmit: () => void
  readonly inputRef: RefObject<InputRef | null>
}) {
  const id = useId()
  const { request, value, onChange, onSubmit, inputRef } = props
  const expected = request.confirmText
  return (
    <div className={feedbackCss.confirmBody}>
      <div>{request.description}</div>
      {expected && (
        <div className={feedbackCss.confirmInput}>
          <label htmlFor={id}>{request.promptLabel}</label>
          <Input
            ref={inputRef}
            id={id}
            autoFocus
            value={value}
            onChange={(e) => onChange(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.nativeEvent.isComposing && value === expected) {
                e.preventDefault()
                onSubmit()
              }
            }}
            data-testid="confirm-danger-input"
          />
        </div>
      )}
    </div>
  )
}

function ConfirmDialogHost(props: {
  readonly active: PendingConfirm | undefined
  readonly open: boolean
  readonly onFinish: (ok: boolean) => void
  readonly onExited: () => void
}) {
  const { active, open, onFinish, onExited } = props
  const activeId = active?.id
  const [typedState, setTypedState] = useState<{
    readonly id: number | undefined
    readonly value: string
  }>({ id: activeId, value: '' })
  const typed = typedState.id === activeId ? typedState.value : ''
  const setTyped = (value: string) => setTypedState({ id: activeId, value })
  const inputRef = useRef<InputRef | null>(null)
  const cancelBtnRef = useRef<HTMLButtonElement | HTMLAnchorElement | null>(null)
  const needText = Boolean(active?.request.confirmText)

  // 按是否需要输入决定初始焦点（输入框或「取消」）
  useEffect(() => {
    if (!open || activeId === undefined) return
    if (needText) inputRef.current?.focus()
    else cancelBtnRef.current?.focus({ preventScroll: true })
  }, [open, activeId, needText])

  if (!active) return null
  const { request } = active
  const matched = !request.confirmText || typed === request.confirmText

  return (
    <ModalDialog
      open={open}
      dialogKind="confirm"
      width={420}
      closable={false}
      maskClosable={false}
      title={
        <span className={overlayCss.confirmHeader}>
          <span className={overlayCss.confirmIcon}>
            <Glyph icon={CircleAlert} tone="danger" size={20} />
          </span>
          <span>{request.title}</span>
        </span>
      }
      onOk={() => {
        if (matched) onFinish(true)
      }}
      onCancel={() => onFinish(false)}
      onExited={onExited}
      footer={
        <>
          <Button ref={cancelBtnRef} onClick={() => onFinish(false)}>
            {request.cancelText}
          </Button>
          <Button
            variant="primary"
            tone="danger"
            disabled={!matched}
            onClick={() => {
              if (matched) onFinish(true)
            }}
          >
            {request.okText}
          </Button>
        </>
      }
    >
      <ConfirmDialogBody
        key={active.id}
        request={request}
        value={typed}
        onChange={setTyped}
        onSubmit={() => {
          if (matched) onFinish(true)
        }}
        inputRef={inputRef}
      />
    </ModalDialog>
  )
}

/** 最外层的 App：创建消息条与原生危险确认对话框的容器。 */
function RootApp(props: AppProps) {
  const { message, children } = props
  // 设置只在创建时读取：消息条的上限与默认时长是全局约定，不随渲染变化
  const [own] = useState(() => {
    const store = createMessageStore<ReactNode>({
      maxCount: message?.maxCount ?? MESSAGE_DEFAULTS.maxCount,
    })
    const api: MessageApi = createMessageApi(store, {
      duration: message?.duration ?? MESSAGE_DEFAULTS.duration,
    })
    return { store, api }
  })
  const nextConfirmId = useRef(0)
  const queueRef = useRef<PendingConfirm[]>([])
  const [queue, setQueue] = useState<readonly PendingConfirm[]>([])
  const [closingId, setClosingId] = useState<number | null>(null)

  const openConfirm = useCallback<ConfirmDialogOpen>((request) => {
    return new Promise<boolean>((resolve) => {
      nextConfirmId.current += 1
      const entry: PendingConfirm = {
        id: nextConfirmId.current,
        request,
        resolve,
        settled: false,
      }
      queueRef.current = [...queueRef.current, entry]
      setQueue(queueRef.current)
    })
  }, [])

  const finishConfirm = useCallback((ok: boolean) => {
    const head = queueRef.current[0]
    if (!head || head.settled) return
    head.settled = true
    head.resolve(ok)
    setClosingId(head.id)
  }, [])

  const handleConfirmExited = useCallback(() => {
    const head = queueRef.current[0]
    if (!head?.settled) return
    queueRef.current = queueRef.current.slice(1)
    setQueue(queueRef.current)
    setClosingId(null)
  }, [])

  // 门户只在客户端挂载后渲染（服务端渲染与测试中没有 document）
  const [mounted, setMounted] = useState(false)
  useEffect(() => {
    setMounted(true)
    return () => {
      own.store.dispose()
      for (const entry of queueRef.current) {
        if (!entry.settled) {
          entry.settled = true
          entry.resolve(false)
        }
      }
      queueRef.current = []
    }
  }, [own])

  const activeConfirm = queue[0]
  return (
    <AppRoot>
      <MessageApiContext.Provider value={own.api}>
        <ConfirmDialogContext.Provider value={openConfirm}>
          {children}
          {mounted && (
            <ConfirmDialogHost
              active={activeConfirm}
              open={Boolean(activeConfirm) && activeConfirm?.id !== closingId}
              onFinish={finishConfirm}
              onExited={handleConfirmExited}
            />
          )}
          {mounted && <MessageHost store={own.store} />}
        </ConfirmDialogContext.Provider>
      </MessageApiContext.Provider>
    </AppRoot>
  )
}

/**
 * Messages: short notices about the result of an action; choose `success`, `error`, `info`, `warning` or
 * `loading` by meaning, and use `undoable` to offer "Undo" for reversible actions. Must be used inside `<App>`
 * (exported by this package), otherwise it throws.
 *
 * **Interaction**: messages slide in at the bottom center of the screen and stack up to 3, the newest at the
 * bottom; beyond that, the oldest leaves first. They disappear after 4 seconds by default, or 6 seconds with
 * "Undo"; `duration: 0` keeps a message until it is closed. While the pointer or keyboard focus is on a message,
 * all timers pause; the same `key` updates a message in place and restarts its timer, and brings back a message
 * that is leaving from where it is. Messages slide in along the spring (about 240 ms) and leave faster (about
 * 140 ms, `--vl-motion-duration-exit`), and the others glide to their new places; with "reduce motion" on,
 * messages appear and disappear at once. A leaving message no longer takes clicks. The "Undo" button can be
 * focused with `Tab` and triggered with `Enter` / `Space`, and shows the state layer on hover and press. Screen
 * readers announce errors immediately and other messages politely.
 * @zh 消息条：操作结果的短提示，从 `success` / `error` / `info` / `warning` / `loading` 中按语义选择；
 * 可恢复的操作用 `undoable` 提供「撤销」。必须在 `<App>`（由本包导出）之内使用，否则抛出错误。
 *
 * **交互**：从屏幕底部居中滑入，最多叠 3 条，新的在下，超出时最早的一条先离开；默认 4 秒、带「撤销」的 6 秒后消失，
 * `duration: 0` 不自动关闭；鼠标悬停或键盘焦点在消息条上时暂停全部计时；同一个 `key` 原地更新内容并重新计时，
 * 正在离开的消息从当前位置折返。沿弹簧滑入（约 240ms），离开更快（约 140ms，`--vl-motion-duration-exit`），其余消息
 * 平滑移到新位置；「减少动态效果」打开时立即出现、立即消失。正在离开的消息不再接收点击。「撤销」按钮可用 `Tab` 聚焦、
 * `Enter` / `Space` 触发，悬停与按下叠加统一状态层。失败消息读屏立即播报，其余礼貌播报。
 * @category Feedback
 * @usage Results of actions such as saving or deleting; "Undo" for reversible actions (archiving, removing, moving to the trash)
 * @usageZh 保存、删除等操作的结果；可恢复操作（归档、移出、删除到回收站）的「撤销」
 */
export function useMessage(): MessageApi {
  const api = useContext(MessageApiContext)
  if (!api)
    throw new Error(
      'useMessage() must be used inside the <App> of vellum-ui: wrap the root of the application (or a standalone page, test or example) in <App>',
    )
  return api
}
