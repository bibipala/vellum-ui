/**
 * 输入框（AI 对话）：原生自动增高文本框（零 antd 依赖）、按需加载附件预览（FilePreview）、附件、拖放、
 * 粘贴文件、发送与停止都由本组件实现。
 *
 * - 发送：`Enter` 发送、`Shift+Enter` 换行；输入法组字时 `Enter` 只是确认文字；内容为空（只有空白且没有附件）时不能发送。
 * - 生成中：发送按钮原位变为「停止」（同一个按钮，宽度不变），`Esc` 也能停止。
 * - 附件（ADR 0020「影响」中的安全要求）：组件自己不上传、不读取文件内容，只看名称、类型与大小；`onSubmit` 把文字与附件交给使用方。
 *   粘贴只在粘贴事件中取文件（粘贴的内容有文字时按文字处理），不读取剪贴板。
 */
import { FileImage, FileText, Paperclip, Upload as UploadIcon, X } from 'lucide-react'
import type {
  ChangeEvent,
  ClipboardEvent,
  DragEvent,
  KeyboardEvent,
  MouseEvent,
  ReactNode,
  Ref,
} from 'react'
import {
  useCallback,
  useEffect,
  useId,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from 'react'
import { useT } from '../../i18n/index.ts'
import { IconButton } from '../Extras.tsx'
import type { FilePreviewItem, FilePreviewProps } from '../file-preview/FilePreview.tsx'
import { fileRejectReason, formatSize } from '../fileRules.ts'
import { Glyph } from '../glyph.tsx'
import { useIsoLayoutEffect } from '../internal.ts'
import type { BaseProps } from '../layout.tsx'
import { lazy, useLazy } from '../lazy.ts'
import { DisabledReasonTooltip } from '../overlays.tsx'
import styles from './prompt-input.module.css'

/**
 * Why a file was not attached: `type` does not match `accept`, `size` exceeds `maxSize`, `count` would exceed
 * `maxFiles`.
 * @zh 文件没有加入附件的原因：`type` 不符合 `accept`，`size` 超过 `maxSize`，`count` 会超过 `maxFiles`。
 */
export type PromptInputRejectReason = 'type' | 'size' | 'count'

/**
 * What PromptInput submits: the text (without leading and trailing whitespace) and the attached files.
 * @zh PromptInput 提交的内容：文字（去掉首尾空白）与附件。
 */
export interface PromptInputSubmit {
  /**
   * The text without leading and trailing whitespace; may be empty when only files are attached.
   * @zh 去掉首尾空白的文字；只有附件时可以为空。
   */
  readonly text: string
  /**
   * The attached files, in the order they were added. The component has not read or uploaded them.
   * @zh 附件，按加入的顺序。组件没有读取或上传它们。
   */
  readonly files: readonly File[]
}

/**
 * Controls a PromptInput through `ref`.
 * @zh 通过 ref 控制 PromptInput。
 */
export interface PromptInputHandle {
  /**
   * Moves keyboard focus to the text field.
   * @zh 把键盘焦点移到文本框。
   */
  focus(): void
  /**
   * Removes focus from the text field.
   * @zh 让文本框失去焦点。
   */
  blur(): void
}

/**
 * Props of PromptInput.
 * @zh PromptInput 属性。
 */
export interface PromptInputProps extends Pick<BaseProps, 'testId'> {
  /**
   * The text (controlled). Clear it yourself in `onSubmit`.
   * @zh 文字（受控）。需要在 `onSubmit` 中自己清空。
   */
  readonly value?: string
  /**
   * Initial text (uncontrolled); the text is cleared after each submission.
   * @zh 初始文字（非受控）；每次提交后自动清空。
   */
  readonly defaultValue?: string
  /**
   * Called when the text changes.
   * @zh 文字变化时调用。
   */
  readonly onChange?: (value: string) => void
  /**
   * Called with the text and the files when `Enter` or the send button is pressed. Not called while
   * `generating`, while disabled, or when there is neither text nor a file.
   * @zh 按 `Enter` 或发送按钮时，以文字与附件调用。`generating`、禁用时，或既没有文字也没有附件时不调用。
   */
  readonly onSubmit?: (message: PromptInputSubmit) => void
  /**
   * A reply is being generated: the send button turns into "Stop generating" (`onStop`, also on `Esc`) and
   * `Enter` does not submit. Typing is still possible.
   * @zh 正在生成回复：发送按钮变为「停止生成」（`onStop`，`Esc` 也可以），`Enter` 不提交。仍然可以输入。
   * @default false
   */
  readonly generating?: boolean
  /**
   * Called when the stop button or `Esc` is pressed while `generating`.
   * @zh `generating` 时按下停止按钮或 `Esc` 时调用。
   */
  readonly onStop?: () => void
  /**
   * Placeholder; "Type a message" by default.
   * @zh 占位文字，默认「输入消息」。
   */
  readonly placeholder?: string
  /**
   * Accessible name of the text field; "Message" by default.
   * @zh 文本框的读屏名称，默认「消息」。
   */
  readonly 'aria-label'?: string
  /**
   * Disables typing, attaching and sending.
   * @zh 禁止输入、添加附件与发送。
   */
  readonly disabled?: boolean
  /**
   * Disabled reason, shown on hover or keyboard focus while `disabled` (as on Button). With a reason, the text field
   * can still be focused (`aria-disabled`, read-only) and screen readers read the reason.
   * @zh 禁用原因：`disabled` 时悬停或键盘聚焦显示（与 Button 相同）。提供后文本框仍可聚焦（`aria-disabled`、只读），读屏读出原因。
   */
  readonly disabledReason?: string
  /**
   * Maximum number of visible lines; longer text scrolls inside the field.
   * @zh 最多显示的行数，更长的文字在框内滚动。
   * @default 8
   */
  readonly maxRows?: number
  /**
   * Allows attaching files: the attach button, dropping files on the field and pasting files.
   * @zh 允许添加附件：附件按钮、把文件拖到输入框上、粘贴文件。
   * @default false
   */
  readonly allowFiles?: boolean
  /**
   * The attached files (controlled).
   * @zh 附件（受控）。
   */
  readonly files?: readonly File[]
  /**
   * Initial files (uncontrolled); the files are cleared after each submission.
   * @zh 初始附件（非受控）；每次提交后自动清空。
   */
  readonly defaultFiles?: readonly File[]
  /**
   * Called when files are added or removed.
   * @zh 附件增加或移除时调用。
   */
  readonly onFilesChange?: (files: readonly File[]) => void
  /**
   * Accepted file types: comma-separated extensions and MIME types, such as `".pdf,image/*"` (as on Upload).
   * Every type is accepted by default.
   * @zh 接受的文件类型：逗号分隔的扩展名与 MIME 类型，如 `".pdf,image/*"`（与 Upload 相同）。默认接受所有类型。
   */
  readonly accept?: string
  /**
   * Maximum size of one file in bytes. No limit by default; the server must check it as well.
   * @zh 单个文件的最大字节数。默认不限制；服务端同样要校验。
   */
  readonly maxSize?: number
  /**
   * Maximum number of attached files.
   * @zh 附件的最多个数。
   */
  readonly maxFiles?: number
  /**
   * Called for each file that was not attached, with the reason.
   * @zh 每个没有加入附件的文件都会以原因调用。
   */
  readonly onReject?: (file: File, reason: PromptInputRejectReason) => void
  /**
   * Your own controls in the bottom bar, before the send button, such as a model picker.
   * @zh 底栏中发送按钮之前的自定义控件，如模型选择。
   */
  readonly actions?: ReactNode
  /**
   * Handle to focus or blur the text field imperatively.
   * @zh 用于以命令式聚焦或失焦文本框的句柄。
   */
  readonly ref?: Ref<PromptInputHandle>
}

/** 拖动的内容里是否有文件（拖动页面上的文字、链接时不提示投放）。 */
const hasFiles = (e: DragEvent) => [...(e.dataTransfer?.types ?? [])].includes('Files')

/**
 * 文件管理器复制文件时，剪贴板除了 File 本身，常把文件名或 `file://` URI 放进 `text/plain`；
 * 这种情况应按附件粘贴，而从表格或富文本复制的内容仍按文字粘贴。
 */
function isFileReferenceText(plain: string, files: FileList): boolean {
  const lines = plain
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
  if (lines.length === 0 || lines.length !== files.length) return false
  const names = new Set(Array.from(files, (file) => file.name))
  return lines.every((line) => {
    if (names.has(line) || /^file:\/\//i.test(line)) return true
    const base = line.split(/[\\/]/).pop()
    if (!base) return false
    if (names.has(base)) return true
    try {
      return names.has(decodeURIComponent(base))
    } catch {
      return false
    }
  })
}

/** WebKitGTK / Safari 在 compositionend 后紧随到达的确认 Enter 的忽略窗口（毫秒）。 */
const COMPOSITION_ENTER_GUARD_MS = 50

/** 附件卡片的稳定键：同一个 File 对象始终得到同一个键。 */
const fileKeys = new WeakMap<File, string>()
let nextFileKey = 0
function keyOf(file: File): string {
  let key = fileKeys.get(file)
  if (!key) {
    key = `f${nextFileKey++}`
    fileKeys.set(file, key)
  }
  return key
}

/** 文件预览组件：只在第一次点击附件卡片预览时按需加载，不增加对话页首屏体积。 */
const lazyFilePreview = lazy(() =>
  import('../file-preview/FilePreview.tsx').then((m) => m.FilePreview),
)

/** Markdown 渲染组件：只在预览 Markdown 附件时按需加载。 */
const lazyMarkdown = lazy(() => import('./Markdown.tsx').then((m) => m.Markdown))

function LazyMarkdown(props: { readonly content: string }) {
  const { value: LoadedMarkdown } = useLazy(lazyMarkdown, 'the Markdown component')
  if (!LoadedMarkdown) return <div>{props.content}</div>
  return <LoadedMarkdown content={props.content} />
}

/** 附件中的 Markdown 文件在预览中按需渲染（FilePreview 在核心入口，自己不引用 Markdown）。 */
const renderMarkdown = (text: string) => <LazyMarkdown content={text} />

function LazyFilePreviewHost(props: FilePreviewProps) {
  const { value: LoadedFilePreview } = useLazy(lazyFilePreview, 'the file preview')
  if (!LoadedFilePreview) return null
  return <LoadedFilePreview {...props} />
}

/**
 * The text field of a chat: it grows with its text, sends with `Enter` and turns its send button into a stop
 * button while a reply is generated. Files can be attached with the attach button, by dropping or by pasting
 * (`allowFiles`); they are shown as removable cards and handed to `onSubmit` with the text. The component never
 * uploads the files; clicking a card opens the file in FilePreview, which reads it only on this device.
 *
 * **Interaction**: the field is a borderless surface card that floats on the page; on focus it shows the accent border and the
 * focus halo, like Input. It grows up to `maxRows` lines, then scrolls. `Enter` sends, `Shift+Enter` adds a line break, and `Enter`
 * only confirms the text while an input method is composing. Sending is not possible while the text is blank and no
 * file is attached. While `generating`, the send button turns into "Stop generating" in place (same size, focus
 * kept), and `Esc` stops as well. Files dragged over the field show an accent drop area; rejected files are
 * reported with `onReject`; removing a card moves focus to the next card or back to the field. With
 * `disabledReason`, hovering or focusing the field shows the reason.
 * @zh 对话的输入框：随文字增高，`Enter` 发送，生成回复时发送按钮变为停止按钮。允许附件时（`allowFiles`）可以用附件按钮、拖入或粘贴
 * 添加文件，文件显示为可移除的卡片，与文字一起交给 `onSubmit`。组件从不上传文件；点击卡片在 FilePreview 中打开文件，只在本机读取。
 *
 * **交互**：不描边、浮在页面上的表面色卡片；聚焦时显示强调色细边与光环，与 Input 一致。最多增高到 `maxRows` 行，之后在框内滚动。`Enter` 发送，
 * `Shift+Enter` 换行，输入法组字时 `Enter` 只确认文字。文字为空白且没有附件时不能发送。`generating` 时发送按钮原位变为「停止生成」
 * （大小不变、焦点保留），`Esc` 也能停止。文件拖到输入框上时显示强调色的投放区；被拒绝的文件通过 `onReject` 告知；移除卡片后焦点
 * 移到下一张卡片或回到文本框。提供 `disabledReason` 时，悬停或聚焦输入框显示原因。
 * @category AI
 * @usage The message field of an AI chat, prompts with attachments, any field that sends with Enter
 * @usageZh AI 对话的输入框、带附件的提示输入、按 Enter 发送的输入框
 */
export function PromptInput(props: PromptInputProps) {
  const t = useT()
  const { generating = false, maxRows = 8, ref } = props
  const [innerValue, setInnerValue] = useState(props.defaultValue ?? '')
  const text = props.value ?? innerValue
  const [innerFiles, setInnerFiles] = useState<readonly File[]>(props.defaultFiles ?? [])
  const files = props.files ?? innerFiles
  // 拖放、粘贴可能在一次渲染之间连续加入文件：总是在最新的列表上追加
  const latestFiles = useRef(files)
  latestFiles.current = files
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const actionRef = useRef<HTMLButtonElement>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const filesRef = useRef<HTMLUListElement>(null)
  const composing = useRef(false)
  const compositionEndAt = useRef(0)
  const [over, setOver] = useState(false)
  const depth = useRef(0)
  const focusAfterRemove = useRef<number | null>(null)
  const reasonId = useId()
  // 点击附件卡片在 FilePreview 中打开：记录当前预览文件的稳定键，避免移除/提交后残留序号导致再次添加文件时自发弹出；
  // 仅在首次打开预览后挂载懒加载宿主，之后保持挂载以完整播放关闭动画
  const [previewRequested, setPreviewRequested] = useState(false)
  const [previewKey, setPreviewKey] = useState<string | null>(null)
  const previewItems = useMemo(
    () =>
      files.map(
        (file): FilePreviewItem => ({
          id: keyOf(file),
          name: file.name,
          file,
          type: file.type,
          size: file.size,
        }),
      ),
    [files],
  )
  const previewIndex =
    previewKey === null ? -1 : previewItems.findIndex((item) => item.id === previewKey)
  if (previewKey !== null && previewIndex === -1) setPreviewKey(null)

  const disabled = Boolean(props.disabled)
  // 有禁用原因时文本框仍可聚焦（只读 + aria-disabled），原因通过提示与 aria-describedby 给出
  const blocked = disabled && Boolean(props.disabledReason)
  const canSubmit = !disabled && !generating && (text.trim() !== '' || files.length > 0)
  const actionDisabled = generating ? !props.onStop || disabled : !canSubmit

  const focusInput = () => textareaRef.current?.focus()
  useImperativeHandle(
    ref,
    () => ({
      focus: () => textareaRef.current?.focus(),
      blur: () => textareaRef.current?.blur(),
    }),
    [],
  )

  const resize = useCallback(() => {
    const el = textareaRef.current
    if (!el) return
    const computed = getComputedStyle(el)
    const lineHeight = Number.parseFloat(computed.lineHeight)
    const fontSize = Number.parseFloat(computed.fontSize)
    const singleLine = Number.isFinite(lineHeight)
      ? lineHeight
      : Number.isFinite(fontSize)
        ? fontSize * 1.55
        : 24
    const padY =
      (Number.parseFloat(computed.paddingTop) || 0) +
      (Number.parseFloat(computed.paddingBottom) || 0)
    const borderY =
      (Number.parseFloat(computed.borderTopWidth) || 0) +
      (Number.parseFloat(computed.borderBottomWidth) || 0)
    const rowsLimit = Math.max(1, Math.floor(maxRows))
    const minHeight = Math.ceil(singleLine + padY + borderY)
    const maxHeight = Math.ceil(singleLine * rowsLimit + padY + borderY)
    const prevScrollTop = el.scrollTop
    el.style.height = 'auto'
    const contentHeight = el.scrollHeight + borderY
    const nextHeight = Math.max(minHeight, Math.min(contentHeight, maxHeight))
    el.style.height = `${nextHeight}px`
    const overflows = contentHeight > maxHeight + 1
    el.style.overflowY = overflows ? 'auto' : 'hidden'
    if (overflows && prevScrollTop > 0) el.scrollTop = prevScrollTop
  }, [maxRows])

  useIsoLayoutEffect(() => {
    void text
    resize()
  }, [resize, text])

  useEffect(() => {
    const el = textareaRef.current
    if (!el || typeof ResizeObserver !== 'function') return
    let width = el.offsetWidth
    const observer = new ResizeObserver(() => {
      const next = el.offsetWidth
      if (next === width) return
      width = next
      resize()
    })
    observer.observe(el)
    return () => observer.disconnect()
  }, [resize])

  const setText = (value: string) => {
    if (props.value === undefined) setInnerValue(value)
    props.onChange?.(value)
  }
  const setFiles = (next: readonly File[]) => {
    latestFiles.current = next
    if (props.files === undefined) setInnerFiles(next)
    props.onFilesChange?.(next)
  }

  const addFiles = (list: Iterable<File>) => {
    if (!props.allowFiles || disabled) return
    const current = latestFiles.current
    const accepted: File[] = []
    for (const file of list) {
      const reason: PromptInputRejectReason | null =
        fileRejectReason(file, { accept: props.accept, maxSize: props.maxSize }) ??
        (props.maxFiles !== undefined && current.length + accepted.length >= props.maxFiles
          ? 'count'
          : null)
      if (reason) props.onReject?.(file, reason)
      else accepted.push(file)
    }
    if (accepted.length) setFiles([...current, ...accepted])
  }

  const removeFile = (file: File, index: number) => {
    focusAfterRemove.current = index
    if (previewKey === keyOf(file)) setPreviewKey(null)
    setFiles(latestFiles.current.filter((f) => f !== file))
  }

  // 移除附件后焦点移到同一位置的下一张卡片（没有就上一张，都没有了就回到文本框），不丢到 body 上
  useIsoLayoutEffect(() => {
    void files
    const index = focusAfterRemove.current
    if (index === null) return
    focusAfterRemove.current = null
    const buttons = filesRef.current?.querySelectorAll<HTMLElement>('[data-vl-remove]') ?? []
    const target = buttons[Math.min(index, buttons.length - 1)]
    if (target) target.focus()
    else textareaRef.current?.focus()
  }, [files])

  // 停止按钮变回发送按钮时可能是禁用的（文字已清空）：焦点不能留在禁用的按钮上，回到文本框
  useIsoLayoutEffect(() => {
    const button = actionRef.current
    if (actionDisabled && button && document.activeElement === button) textareaRef.current?.focus()
  }, [actionDisabled])

  useEffect(() => {
    if (!disabled) return
    composing.current = false
    compositionEndAt.current = 0
  }, [disabled])

  const submit = () => {
    const currentFiles = latestFiles.current
    if (disabled || generating || (text.trim() === '' && currentFiles.length === 0)) return
    props.onSubmit?.({ text: text.trim(), files: currentFiles })
    if (props.value === undefined && text !== '') setText('')
    if (props.files === undefined && currentFiles.length > 0) setFiles([])
    setPreviewKey(null)
    focusInput()
  }

  const stop = () => {
    if (disabled || !generating || !props.onStop) return
    props.onStop()
  }

  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    const native = e.nativeEvent
    const justEndedComposition =
      compositionEndAt.current > 0 &&
      performance.now() - compositionEndAt.current < COMPOSITION_ENTER_GUARD_MS
    // 输入法组字中：Enter 是确认文字、Esc 是取消组字（Safari / WebKitGTK 中确认组字的 Enter 可能在 compositionend 之后到达）
    const ime = composing.current || native.isComposing || native.keyCode === 229
    if (e.key === 'Escape') {
      if (ime || disabled || !generating || !props.onStop) return
      // 停止生成，不再交给外层（如对话框的 Esc 关闭）
      e.preventDefault()
      e.stopPropagation()
      stop()
      return
    }
    if (e.key === 'Enter' && (ime || justEndedComposition)) {
      compositionEndAt.current = 0
      return
    }
    // Shift+Enter 换行（文本框的默认行为）；带 Ctrl、Meta、Alt 的 Enter 不发送
    if (e.key !== 'Enter' || e.shiftKey || e.ctrlKey || e.metaKey || e.altKey) return
    e.preventDefault()
    submit()
  }

  // 粘贴文件时加入附件；同时带有富文本或非文件名/URI 的文字（如从表格复制）时交给文本框粘贴文字
  const onPaste = (e: ClipboardEvent<HTMLTextAreaElement>) => {
    if (!props.allowFiles || disabled) return
    const pasted = e.clipboardData.files
    if (pasted.length === 0) return
    const html = e.clipboardData.getData('text/html')
    const plain = e.clipboardData.getData('text/plain')
    if (html || (plain && !isFileReferenceText(plain, pasted))) return
    e.preventDefault()
    addFiles(pasted)
  }

  // 按下文本框四周的内边距时聚焦文本框（不让焦点留在别处或离开文本框）
  const onContentMouseDown = (e: MouseEvent<HTMLDivElement>) => {
    if (e.target === textareaRef.current) return
    e.preventDefault()
    focusInput()
  }

  const onFileInput = (e: ChangeEvent<HTMLInputElement>) => {
    addFiles(e.target.files ?? [])
    // 清空：再次选择同一个文件也会触发 change
    e.target.value = ''
  }

  const acceptsDrop = Boolean(props.allowFiles && !disabled)
  const resetDrag = () => {
    depth.current = 0
    setOver(false)
  }

  useEffect(() => {
    if (acceptsDrop) return
    depth.current = 0
    setOver(false)
  }, [acceptsDrop])

  useEffect(() => {
    if (!over) return
    const clear = () => {
      depth.current = 0
      setOver(false)
    }
    window.addEventListener('dragend', clear)
    window.addEventListener('drop', clear)
    return () => {
      window.removeEventListener('dragend', clear)
      window.removeEventListener('drop', clear)
    }
  }, [over])

  const header =
    files.length > 0 ? (
      <ul ref={filesRef} className={styles.files} aria-label={t('promptInput.attachments')}>
        {files.map((file, index) => (
          <li key={keyOf(file)} className={styles.file}>
            {/* 卡片本身是按钮：在 FilePreview 中打开（只在本地读取，不上传） */}
            <button
              type="button"
              className={styles.fileOpen}
              data-vl-state=""
              data-vl-preview-id={keyOf(file)}
              disabled={disabled}
              onClick={() => {
                if (!disabled) {
                  setPreviewRequested(true)
                  setPreviewKey(keyOf(file))
                }
              }}
            >
              <Glyph icon={file.type.startsWith('image/') ? FileImage : FileText} tone="tertiary" />
              <span className={styles.fileText}>
                <span className={styles.fileName} title={file.name}>
                  {file.name}
                </span>
                <span className={styles.fileSize}>{formatSize(file.size)}</span>
              </span>
            </button>
            <IconButton
              icon={X}
              size="sm"
              label={t('promptInput.remove', { name: file.name })}
              disabled={disabled}
              data-vl-remove=""
              onClick={() => removeFile(file, index)}
            />
          </li>
        ))}
      </ul>
    ) : null

  const footer = (
    <div className={styles.bar}>
      {props.allowFiles && (
        <>
          <IconButton
            icon={Paperclip}
            label={t('promptInput.attach')}
            disabled={disabled}
            onClick={() => fileInputRef.current?.click()}
          />
          <input
            ref={fileInputRef}
            type="file"
            className={styles.fileInput}
            accept={props.accept}
            multiple={props.maxFiles !== 1}
            onChange={onFileInput}
          />
        </>
      )}
      {props.actions}
      <span className={styles.spacer} />
      {/* 发送与停止是同一个按钮：生成开始、结束时宽度与焦点都不变 */}
      <IconButton
        ref={actionRef}
        icon={generating ? 'stop' : 'arrow-up'}
        variant="accent"
        label={generating ? t('promptInput.stop') : t('promptInput.send')}
        disabled={actionDisabled}
        onClick={generating ? stop : submit}
      />
    </div>
  )

  const root = (
    // biome-ignore lint/a11y/noStaticElementInteractions: 只监听拖放（投放文件）与输入法组字的冒泡事件，交互元素是其中的文本框与按钮
    <div
      className={styles.root}
      data-disabled={disabled || undefined}
      data-drag-over={over || undefined}
      data-testid={props.testId}
      onCompositionStart={() => {
        composing.current = true
        compositionEndAt.current = 0
      }}
      onCompositionEnd={() => {
        composing.current = false
        compositionEndAt.current = performance.now()
      }}
      onDragEnter={(e) => {
        if (!acceptsDrop || !hasFiles(e)) return
        depth.current++
        setOver(true)
      }}
      onDragOver={(e) => {
        if (!acceptsDrop || !hasFiles(e)) return
        e.preventDefault()
        e.dataTransfer.dropEffect = 'copy'
      }}
      onDragLeave={() => {
        if (depth.current === 0) return
        depth.current--
        if (depth.current === 0) setOver(false)
      }}
      onDrop={(e) => {
        if (!acceptsDrop || !hasFiles(e)) return
        e.preventDefault()
        resetDrag()
        addFiles(e.dataTransfer.files)
      }}
    >
      <div className={styles.box} data-vl-surface="card">
        {header}
        {/* biome-ignore lint/a11y/noStaticElementInteractions: 只把按下内边距转为聚焦其中的文本框，键盘直接聚焦文本框 */}
        <div className={styles.content} onMouseDown={onContentMouseDown}>
          <textarea
            ref={textareaRef}
            rows={1}
            className={styles.input}
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder={props.placeholder ?? t('promptInput.placeholder')}
            disabled={disabled && !blocked}
            aria-label={props['aria-label'] ?? t('promptInput.label')}
            aria-disabled={blocked || undefined}
            aria-describedby={blocked ? reasonId : undefined}
            readOnly={blocked}
            onKeyDown={onKeyDown}
            onPaste={onPaste}
            onBlur={() => {
              composing.current = false
              compositionEndAt.current = 0
            }}
          />
        </div>
        <div className={styles.footer}>{footer}</div>
      </div>
      {over && (
        <div className={styles.dropHint} aria-hidden="true">
          <Glyph icon={UploadIcon} />
          {t('promptInput.drop')}
        </div>
      )}
      {previewRequested && (
        <LazyFilePreviewHost
          open={previewIndex >= 0}
          items={previewItems}
          index={Math.max(previewIndex, 0)}
          onIndexChange={(nextIndex) => setPreviewKey(previewItems[nextIndex]?.id ?? null)}
          onClose={() => setPreviewKey(null)}
          renderMarkdown={renderMarkdown}
        />
      )}
    </div>
  )

  if (!blocked) return root
  return (
    <DisabledReasonTooltip id={reasonId} reason={props.disabledReason ?? ''}>
      {root}
    </DisabledReasonTooltip>
  )
}
