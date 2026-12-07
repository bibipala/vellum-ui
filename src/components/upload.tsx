/**
 * 上传：选择文件（Upload）与拖放区（Upload.Dropzone）。纯原生实现（隐藏的文件输入框、拖放、原生 XHR /
 * customRequest、独立 AbortController 取消与状态管理），列表采用块级行布局（填充式外观、Lucide 图标、
 * 失败重试、移除后焦点不丢、合法的 HTML 嵌套）。
 *
 * 安全（ADR 0020「影响」中的安全要求）：组件自己不发请求。没有 `action` 也没有 `customRequest` 时只把文件放进列表（不上传），
 * 由使用方在提交时处理。`accept` 与 `maxSize` 在加入列表与发起请求之前由本组件校验（点选与拖入都校验）。
 */
import {
  CircleAlert,
  FileImage,
  LoaderCircle,
  Paperclip,
  RefreshCw,
  Upload as UploadIcon,
  X,
} from 'lucide-react'
import type { ChangeEvent, DragEvent, JSX, KeyboardEvent, MouseEvent, ReactNode } from 'react'
import { cloneElement, Fragment, isValidElement, useEffect, useRef, useState } from 'react'
import { useT } from '../i18n/index.ts'
import { Button } from './basic.tsx'
import { IconButton } from './Extras.tsx'
import { useFieldLabel } from './fieldLabel.ts'
import { fileRejectReason, formatSize } from './fileRules.ts'
import { useFormDisabled } from './formContext.ts'
import { Glyph } from './glyph.tsx'
import { reportError, useIsoLayoutEffect } from './internal.ts'
import loadingCss from './loading.module.css'
import { Progress } from './Progress.tsx'
import { Text } from './Text.tsx'
import styles from './upload.module.css'

/**
 * State of a file in the list: `uploading`, `done`, `error`, or `removed` (only in the `onChange` call that removes
 * it). A file chosen without a request has no status.
 * @zh 列表中文件的状态：上传中（`uploading`）、完成（`done`）、失败（`error`），或已移除（`removed`，只出现在移除它的那次
 * `onChange` 中）。不发请求时选择的文件没有状态。
 */
export type UploadFileStatus = 'uploading' | 'done' | 'error' | 'removed'

/**
 * A file in the list of Upload.
 * @zh Upload 列表中的一个文件。
 */
export interface UploadFile {
  /**
   * Unique id of the file in the list.
   * @zh 文件在列表中的唯一编号。
   */
  readonly uid: string
  /**
   * File name.
   * @zh 文件名。
   */
  readonly name: string
  /**
   * Size in bytes.
   * @zh 大小（字节）。
   */
  readonly size?: number
  /**
   * MIME type.
   * @zh MIME 类型。
   */
  readonly type?: string
  /**
   * State of the file.
   * @zh 文件的状态。
   */
  readonly status?: UploadFileStatus
  /**
   * Upload progress, 0–100.
   * @zh 上传进度，0–100。
   */
  readonly percent?: number
  /**
   * What the request reported with `onSuccess`, such as the id from the server.
   * @zh 请求通过 `onSuccess` 汇报的内容，如服务端返回的编号。
   */
  readonly response?: unknown
  /**
   * The error reported with `onError`.
   * @zh 通过 `onError` 汇报的错误。
   */
  readonly error?: unknown
  /**
   * The chosen file (not present for files of `defaultFileList`).
   * @zh 选择的文件（`defaultFileList` 中的文件没有）。
   */
  readonly originFileObj?: File
  /**
   * Address of the uploaded file: the name in the list becomes a link that opens it in a new tab.
   * @zh 已上传文件的地址：列表中的文件名变成在新标签页打开它的链接。
   */
  readonly url?: string
}

/**
 * What `onChange` receives: the file that changed and the whole list after the change.
 * @zh `onChange` 收到的内容：变化的文件，以及变化后的完整列表。
 */
export interface UploadChangeInfo {
  /**
   * The file that changed.
   * @zh 变化的文件。
   */
  readonly file: UploadFile
  /**
   * The whole list after the change.
   * @zh 变化后的完整列表。
   */
  readonly fileList: UploadFile[]
}

/**
 * What `customRequest` receives: the file and the callbacks that report progress and the result.
 * @zh `customRequest` 收到的内容：文件，以及汇报进度与结果的回调。
 */
export interface UploadRequestOptions {
  /**
   * The file to send.
   * @zh 要发送的文件。
   */
  readonly file: File
  /**
   * Reports the progress, 0–100.
   * @zh 汇报进度，0–100。
   */
  readonly onProgress: (percent: number) => void
  /**
   * Reports success, with what the server returned; the file becomes `done`.
   * @zh 汇报成功，参数是服务端返回的内容；文件变为完成。
   */
  readonly onSuccess: (response?: unknown) => void
  /**
   * Reports failure; the file shows "Upload failed" and "Retry".
   * @zh 汇报失败；文件显示「上传失败」与「重试」。
   */
  readonly onError: (error: Error) => void
}

/**
 * Why a file was rejected: `type` does not match `accept`, `size` exceeds `maxSize`.
 * @zh 文件被拒绝的原因：`type` 不符合 `accept`，`size` 超过 `maxSize`。
 */
export type UploadRejectReason = 'type' | 'size'

/**
 * Props of Upload.
 * @zh Upload 属性。
 */
export interface UploadProps {
  /**
   * Accepted file types: comma-separated extensions and MIME types, such as `".pdf,image/png,image/*"`. Checked
   * for chosen and dropped files; rejected files are not added to the list and `onReject` is called. By default
   * every type is accepted.
   * @zh 接受的文件类型：逗号分隔的扩展名与 MIME 类型，如 `".pdf,image/png,image/*"`。点选与拖入的文件都会校验，
   * 不符合的不加入列表，并调用 `onReject`。默认接受所有类型。
   */
  readonly accept?: string
  /**
   * Maximum size of one file in bytes, such as `10 * 1024 * 1024` for 10 MB. Larger files are not added to the list
   * and `onReject` is called. There is no limit by default; the server must check the size as well.
   * @zh 单个文件的最大字节数，如 10 MB 写作 `10 * 1024 * 1024`。超过的文件不加入列表，并调用 `onReject`。
   * 默认不限制；服务端同样要校验大小。
   */
  readonly maxSize?: number
  /**
   * Called for each file rejected by `accept` (`reason` is `type`) or `maxSize` (`size`), for example to show a
   * message.
   * @zh 文件因 `accept`（`reason` 为 `type`）或 `maxSize`（`size`）被拒绝时调用，可用来显示消息条。
   */
  readonly onReject?: (file: File, reason: UploadRejectReason) => void
  /**
   * Sends a file: report the progress and the result with the callbacks in `options`. Return an object with
   * `abort()` to let "Remove" cancel the request. Without `customRequest` and `action`, files are only added to the
   * list.
   * @zh 发送一个文件：用 `options` 中的回调汇报进度与结果。返回带 `abort()` 的对象时，「移除」可以取消请求。
   * 没有 `customRequest` 也没有 `action` 时，文件只加入列表。
   */
  readonly customRequest?: (options: UploadRequestOptions) => { abort(): void } | undefined
  /**
   * Address that receives each file as a `multipart/form-data` POST, when `customRequest` is not given.
   * @zh 没有 `customRequest` 时，接收文件的地址：每个文件以 `multipart/form-data` POST 发送。
   */
  readonly action?: string
  /**
   * Name of the file field in the POST to `action`.
   * @zh 向 `action` POST 时文件字段的名字。
   * @default 'file'
   */
  readonly name?: string
  /**
   * Allows choosing several files at once.
   * @zh 可以一次选择多个文件。
   */
  readonly multiple?: boolean
  /**
   * Largest number of files in the list; with `1`, a new file replaces the old one.
   * @zh 列表中最多的文件数；为 `1` 时新文件替换旧文件。
   */
  readonly maxCount?: number
  /**
   * Disables choosing and removing files.
   * @zh 禁止选择与移除文件。
   */
  readonly disabled?: boolean
  /**
   * The files in the list (controlled).
   * @zh 列表中的文件（受控）。
   */
  readonly fileList?: readonly UploadFile[]
  /**
   * Initial files (uncontrolled), such as attachments already saved.
   * @zh 初始的文件（非受控），如已保存的附件。
   */
  readonly defaultFileList?: readonly UploadFile[]
  /**
   * Called when files are added, change state or are removed.
   * @zh 文件加入、状态变化或被移除时调用。
   */
  readonly onChange?: (info: UploadChangeInfo) => void
  /**
   * Called before a file is removed; return `false` (or a promise of it) to keep it.
   * @zh 移除文件之前调用；返回 `false`（或解析为它的 Promise）则保留。
   */
  readonly onRemove?: (file: UploadFile) => boolean | undefined | Promise<boolean | undefined>
  /**
   * Called when the name of a file in the list is clicked, such as to preview it.
   * @zh 点击列表中的文件名时调用，如用于预览。
   */
  readonly onPreview?: (file: UploadFile) => void
  /**
   * Shows the file list below the trigger: name, size or progress, "Retry" for failed files and "Remove".
   * @zh 在触发元素下方显示文件列表：文件名、大小或进度，失败的文件有「重试」，以及「移除」。
   * @default true
   */
  readonly showUploadList?: boolean
  /**
   * The trigger, usually a Button. Pressing it opens the file dialog; focus stays on it.
   * @zh 触发元素，通常是一个 Button。按下后打开选择文件的对话框，焦点留在它上面。
   */
  readonly children?: ReactNode
  /**
   * Test id, rendered as `data-testid` on the hidden file input, where tests set the files to upload (such as
   * Playwright's `setInputFiles`).
   * @zh 测试定位，输出为隐藏的文件输入框的 `data-testid`：测试在这里设置要上传的文件（如 Playwright 的 `setInputFiles`）。
   */
  readonly testId?: string
}

/**
 * Props of Upload.Dropzone.
 * @zh Upload.Dropzone 属性。
 */
export interface UploadDropzoneProps extends Omit<UploadProps, 'children'> {
  /**
   * Main text of the drop area; the built-in text by default ("Drag files here, or click to choose").
   * @zh 拖放区的主文字，默认为内置文本（「将文件拖到此处，或点击选择」）。
   */
  readonly title?: ReactNode
  /**
   * Secondary text below the title, such as the accepted types and the size limit.
   * @zh 标题下方的说明，如接受的类型与大小限制。
   */
  readonly hint?: ReactNode
  /**
   * Custom content that replaces the icon, title and hint.
   * @zh 自定义内容，替换默认的图标、标题与说明。
   */
  readonly children?: ReactNode
}

/** 过滤危险协议（如 javascript:、data:、vbscript:）：只允许 http / https / blob 与相对地址。 */
const SAFE_FILE_SCHEMES = new Set(['http', 'https', 'blob'])

function safeFileUrl(raw: string | undefined): string | undefined {
  if (!raw) return undefined
  const href = raw.trim()
  if (!href) return undefined
  let normalized = ''
  for (const ch of href) {
    const code = ch.codePointAt(0) ?? 0
    if (code > 0x20 && code !== 0x7f) normalized += ch
  }
  if (!normalized || normalized.startsWith('//') || normalized.startsWith('\\\\')) return undefined
  const colon = normalized.indexOf(':')
  const boundary = normalized.search(/[/?#\\]/)
  if (colon === -1 || (boundary !== -1 && boundary < colon)) return href
  return SAFE_FILE_SCHEMES.has(normalized.slice(0, colon).toLowerCase()) ? href : undefined
}

let nextFileSeq = 0
function createUid(): string {
  nextFileSeq += 1
  return `vl-upload-${Date.now()}-${nextFileSeq}`
}

/** 按 maxCount 合并列表：maxCount 为 1 时新文件替换旧文件，大于 1 时截断到上限。 */
function applyMaxCount(
  current: readonly UploadFile[],
  added: readonly UploadFile[],
  maxCount: number | undefined,
): UploadFile[] {
  const merged = [...current, ...added]
  if (maxCount === undefined) return merged
  if (maxCount <= 0) return []
  if (maxCount === 1) return merged.slice(-1)
  return merged.slice(0, maxCount)
}

/** 触发元素：拖放区本身或上传触发区域中第一个可聚焦的元素（隐藏的 file input 不可聚焦）。 */
function triggerOf(root: HTMLElement | null): HTMLElement | null {
  const trigger = root?.querySelector<HTMLElement>('[data-vl-upload-trigger]')
  if (!trigger) return null
  if (trigger.matches('[tabindex="0"]:not([aria-disabled="true"])')) return trigger
  return (
    trigger.querySelector<HTMLElement>(
      'button:not([disabled]), a[href], [tabindex="0"]:not([aria-disabled="true"])',
    ) ?? null
  )
}

interface XhrUploadOptions {
  readonly file: File
  readonly action: string
  readonly name?: string
  readonly data?: Readonly<Record<string, string | Blob>>
  readonly headers?: Readonly<Record<string, string>>
  readonly withCredentials?: boolean
  readonly signal: AbortSignal
  readonly onProgress: (percent: number) => void
  readonly onSuccess: (response: unknown) => void
  readonly onError: (error: Error) => void
}

/** 原生 XHR 上传：multipart/form-data POST，支持进度、AbortSignal 取消与状态码校验。 */
function xhrUpload(options: XhrUploadOptions): void {
  const { file, action, name = 'file', data, headers, withCredentials, signal } = options
  if (signal.aborted) return
  const xhr = new XMLHttpRequest()
  const formData = new FormData()
  if (data) {
    for (const [key, value] of Object.entries(data)) formData.append(key, value)
  }
  formData.append(name, file)

  let settled = false
  const finish = (fn: () => void) => {
    if (settled) return
    settled = true
    signal.removeEventListener('abort', onAbort)
    fn()
  }
  const onAbort = () => {
    settled = true
    xhr.abort()
  }
  signal.addEventListener('abort', onAbort, { once: true })

  xhr.upload.addEventListener('progress', (e) => {
    if (settled || !e.lengthComputable || e.total <= 0) return
    options.onProgress(Math.min(100, Math.round((e.loaded / e.total) * 100)))
  })
  xhr.addEventListener('error', () => {
    finish(() => options.onError(new Error(`Upload failed for ${file.name}`)))
  })
  xhr.addEventListener('load', () => {
    finish(() => {
      if (xhr.status >= 200 && xhr.status < 300) {
        let body: unknown = xhr.responseText
        if (typeof body === 'string' && body) {
          try {
            body = JSON.parse(body)
          } catch {
            // Non-JSON response stays as raw text.
          }
        }
        options.onSuccess(body)
      } else {
        options.onError(new Error(`Upload failed with status ${xhr.status}`))
      }
    })
  })

  xhr.open('POST', action, true)
  if (withCredentials) xhr.withCredentials = true
  if (headers) {
    for (const [key, value] of Object.entries(headers)) xhr.setRequestHeader(key, value)
  }
  xhr.send(formData)
}

interface ActiveRequest {
  readonly controller: AbortController
  customAbort?: () => void
  settled: boolean
}

interface TrackedFile {
  readonly file: File
  readonly options: UploadRequestOptions
}

interface ExtraXhrProps {
  readonly data?: Readonly<Record<string, string | Blob>>
  readonly headers?: Readonly<Record<string, string>>
  readonly withCredentials?: boolean
}

function useUpload(props: UploadProps) {
  const {
    accept,
    multiple,
    showUploadList = true,
    customRequest,
    action,
    fileList: controlledList,
    defaultFileList,
    onPreview,
    testId,
  } = props
  const t = useT()
  const formDisabled = useFormDisabled()
  const disabled = props.disabled ?? formDisabled
  const isControlled = controlledList !== undefined
  const [innerList, setInnerList] = useState<readonly UploadFile[]>(defaultFileList ?? [])
  const list = isControlled ? controlledList : innerList

  const propsRef = useRef(props)
  propsRef.current = props
  const disabledRef = useRef(disabled)
  disabledRef.current = disabled
  // 受控列表每次渲染同步；非受控列表在 emit 时同步，保证同一 tick 内多个并发回调互不覆盖
  const latest = useRef<readonly UploadFile[]>(list)
  if (isControlled) latest.current = controlledList

  const inputRef = useRef<HTMLInputElement>(null)
  const rootRef = useRef<HTMLDivElement>(null)
  const listRef = useRef<HTMLUListElement>(null)
  const activeRequests = useRef(new Map<string, ActiveRequest>())
  const filesByUid = useRef(new Map<string, TrackedFile>())
  // 刚加入、等待在提交后的 fileList 中确认再发起请求的文件：兼容受控拒绝与 startTransition / 异步受控更新
  const pendingStarts = useRef(new Map<string, TrackedFile>())
  const removing = useRef(new Set<string>())
  const retained = useRef(new Set(list.map((file) => file.uid)))
  const alive = useRef(true)
  // 移除后把焦点移到同一位置的下一项（没有就上一项，列表空了就回到触发元素），而不是丢到 body 上
  const focusAfterRemove = useRef<{ readonly index: number; readonly uid: string } | null>(null)
  const hasTransport = Boolean(action) || Boolean(customRequest)

  const abortRequest = (uid: string) => {
    const req = activeRequests.current.get(uid)
    if (!req) return
    activeRequests.current.delete(uid)
    if (req.settled) return
    req.settled = true
    req.controller.abort()
    req.customAbort?.()
  }

  const emit = (file: UploadFile, nextList: UploadFile[], isAdd: boolean) => {
    const controlled = propsRef.current.fileList !== undefined
    if (!controlled) {
      latest.current = nextList
      setInnerList(nextList)
    } else if (!isAdd) {
      latest.current = nextList
    }
    propsRef.current.onChange?.({ file, fileList: nextList })
  }

  const patchFile = (uid: string, patch: Partial<UploadFile>): UploadFile | null => {
    const current = latest.current
    const index = current.findIndex((f) => f.uid === uid)
    if (index === -1) return null
    const updated: UploadFile = { ...current[index], ...patch } as UploadFile
    const next = current.slice()
    next[index] = updated
    emit(updated, next, false)
    return updated
  }

  const createEntry = (uid: string, file: File): TrackedFile => {
    const isCurrent = () => {
      const req = activeRequests.current.get(uid)
      return req !== undefined && !req.settled && !req.controller.signal.aborted && alive.current
    }
    const settle = (): ActiveRequest | null => {
      const req = activeRequests.current.get(uid)
      if (!req || req.settled || req.controller.signal.aborted || !alive.current) return null
      req.settled = true
      activeRequests.current.delete(uid)
      return req
    }
    const options: UploadRequestOptions = {
      file,
      onProgress: (percent) => {
        if (!isCurrent()) return
        patchFile(uid, { status: 'uploading', percent })
      },
      onSuccess: (response) => {
        if (!settle()) return
        patchFile(uid, { status: 'done', percent: 100, response, error: undefined })
      },
      onError: (error) => {
        if (!settle()) return
        patchFile(uid, { status: 'error', error })
      },
    }
    return { file, options }
  }

  const startRequest = (uid: string, entry: TrackedFile) => {
    const currentProps = propsRef.current
    const req: ActiveRequest = { controller: new AbortController(), settled: false }
    activeRequests.current.set(uid, req)
    if (currentProps.customRequest) {
      try {
        const handle = currentProps.customRequest(entry.options)
        // customRequest 可以同步报告成功/失败；这时回调已经清掉记录，不再存下已经结束的取消句柄
        if (!req.settled && !req.controller.signal.aborted) {
          req.customAbort = handle?.abort
        }
      } catch (error) {
        entry.options.onError(error instanceof Error ? error : new Error(String(error)))
      }
      return
    }
    if (currentProps.action) {
      const extra = currentProps as UploadProps & ExtraXhrProps
      xhrUpload({
        file: entry.file,
        action: currentProps.action,
        name: currentProps.name,
        data: extra.data,
        headers: extra.headers,
        withCredentials: extra.withCredentials,
        signal: req.controller.signal,
        onProgress: entry.options.onProgress,
        onSuccess: entry.options.onSuccess,
        onError: entry.options.onError,
      })
    }
  }

  const startRequestRef = useRef(startRequest)
  startRequestRef.current = startRequest
  const abortRequestRef = useRef(abortRequest)
  abortRequestRef.current = abortRequest

  useIsoLayoutEffect(() => {
    const current = new Set(list.map((file) => file.uid))
    // 被移除或被 maxCount 替换的文件：立即取消进行中的请求并清理记录
    for (const uid of retained.current) {
      if (current.has(uid)) continue
      abortRequestRef.current(uid)
      pendingStarts.current.delete(uid)
      filesByUid.current.delete(uid)
    }
    // 已确认进入列表的待上传文件：在提交后发起请求（受控拒绝时不会进入 list；startTransition 提交时可靠启动）
    for (const [uid, entry] of [...pendingStarts.current]) {
      if (!current.has(uid)) continue
      pendingStarts.current.delete(uid)
      startRequestRef.current(uid, entry)
    }
    retained.current = current
  }, [list])

  useEffect(() => {
    alive.current = true
    const active = activeRequests.current
    const pending = pendingStarts.current
    return () => {
      alive.current = false
      for (const req of active.values()) {
        if (req.settled) continue
        req.settled = true
        req.controller.abort()
        req.customAbort?.()
      }
      active.clear()
      pending.clear()
    }
  }, [])

  useEffect(() => {
    const pending = focusAfterRemove.current
    if (pending === null) return
    focusAfterRemove.current = null
    if (list.some((f) => f.uid === pending.uid)) return
    const items = listRef.current?.querySelectorAll<HTMLElement>(':scope > li')
    const target = items?.[Math.min(pending.index, items.length - 1)]
    const button = target?.querySelector<HTMLElement>('[data-vl-upload-remove]')
    ;(button ?? triggerOf(rootRef.current))?.focus()
  }, [list])

  const addFiles = (rawFiles: readonly File[]) => {
    const currentProps = propsRef.current
    if (disabledRef.current || rawFiles.length === 0) return
    const incoming = currentProps.multiple ? rawFiles : rawFiles.slice(0, 1)
    const accepted: File[] = []
    for (const file of incoming) {
      const reason = fileRejectReason(file, {
        accept: currentProps.accept,
        maxSize: currentProps.maxSize,
      })
      if (reason) {
        currentProps.onReject?.(file, reason)
        continue
      }
      accepted.push(file)
    }
    if (accepted.length === 0) return
    const transport = Boolean(currentProps.action) || Boolean(currentProps.customRequest)
    const addedItems: UploadFile[] = accepted.map((file) => {
      const uid = createUid()
      return transport
        ? {
            uid,
            name: file.name,
            size: file.size,
            type: file.type,
            status: 'uploading',
            percent: 0,
            originFileObj: file,
          }
        : {
            uid,
            name: file.name,
            size: file.size,
            type: file.type,
            originFileObj: file,
          }
    })
    const nextList = applyMaxCount(latest.current, addedItems, currentProps.maxCount)
    const nextUids = new Set(nextList.map((f) => f.uid))
    const keptAdded = addedItems.filter((item) => nextUids.has(item.uid))
    if (keptAdded.length === 0) return

    if (transport) {
      for (const item of keptAdded) {
        if (!item.originFileObj) continue
        const entry = createEntry(item.uid, item.originFileObj)
        filesByUid.current.set(item.uid, entry)
        pendingStarts.current.set(item.uid, entry)
      }
    }

    if (propsRef.current.fileList === undefined) {
      latest.current = nextList
      setInnerList(nextList)
    }
    for (const item of keptAdded) {
      propsRef.current.onChange?.({ file: item, fileList: nextList })
    }
  }

  const retry = (file: UploadFile) => {
    const currentProps = propsRef.current
    if (disabledRef.current) return
    const entry = filesByUid.current.get(file.uid)
    if (!entry) return
    if (!currentProps.customRequest && !currentProps.action) return
    abortRequest(file.uid)
    const patched = patchFile(file.uid, {
      status: 'uploading',
      percent: 0,
      error: undefined,
    })
    if (!patched) return
    startRequest(file.uid, entry)
  }

  const remove = async (file: UploadFile, index: number) => {
    if (disabledRef.current || removing.current.has(file.uid)) return
    removing.current.add(file.uid)
    try {
      const result = await propsRef.current.onRemove?.(file)
      if (!alive.current || result === false || !latest.current.some((f) => f.uid === file.uid))
        return
      abortRequest(file.uid)
      pendingStarts.current.delete(file.uid)
      filesByUid.current.delete(file.uid)
      focusAfterRemove.current = { index, uid: file.uid }
      const next = latest.current.filter((f) => f.uid !== file.uid)
      emit({ ...file, status: 'removed' }, next, false)
    } catch (error) {
      reportError(error)
    } finally {
      removing.current.delete(file.uid)
    }
  }

  const openDialog = () => {
    if (disabledRef.current) return
    inputRef.current?.click()
  }

  const onInputChange = (e: ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files ? [...e.target.files] : []
    e.target.value = ''
    if (files.length > 0) addFiles(files)
  }

  const input = (
    <input
      ref={inputRef}
      type="file"
      className={styles.input}
      data-testid={testId}
      accept={accept}
      multiple={multiple}
      disabled={disabled}
      tabIndex={-1}
      aria-hidden="true"
      onClick={(e) => e.stopPropagation()}
      onChange={onInputChange}
    />
  )

  const fileList =
    showUploadList && list.length > 0 ? (
      <ul ref={listRef} className={styles.list} aria-label={t('upload.list')}>
        {list.map((file, index) => (
          <li key={file.uid} data-status={file.status ?? 'selected'}>
            <FileRow
              file={file}
              canRetry={
                !disabled &&
                hasTransport &&
                file.status === 'error' &&
                filesByUid.current.has(file.uid)
              }
              canRemove={!disabled}
              onPreview={onPreview}
              onRetry={() => retry(file)}
              onRemove={() => remove(file, index)}
            />
          </li>
        ))}
      </ul>
    ) : null

  return { input, fileList, rootRef, openDialog, addFiles, disabled }
}

function FileRow(props: {
  readonly file: UploadFile
  readonly canRetry: boolean
  readonly canRemove: boolean
  readonly onPreview: ((file: UploadFile) => void) | undefined
  readonly onRetry: () => void
  readonly onRemove: () => void
}) {
  const t = useT()
  const { file } = props
  const status = file.status
  const percent = Math.round(file.percent ?? 0)
  const isImage = file.type?.startsWith('image/')
  const leading =
    status === 'uploading' ? (
      <span className={loadingCss.spin}>
        <Glyph icon={LoaderCircle} tone="accent" />
      </span>
    ) : status === 'error' ? (
      <Glyph icon={CircleAlert} tone="danger" />
    ) : (
      <Glyph icon={isImage ? FileImage : Paperclip} tone="tertiary" />
    )
  const safeUrl = safeFileUrl(file.url)
  // 文件名：有 onPreview 时是按钮；有安全地址时是新窗口打开的链接（不带来源页信息）；否则是文字
  const name = props.onPreview ? (
    <button
      type="button"
      className={styles.name}
      title={file.name}
      onClick={() => props.onPreview?.(file)}
    >
      {file.name}
    </button>
  ) : safeUrl ? (
    <a
      className={styles.name}
      href={safeUrl}
      target="_blank"
      rel="noopener noreferrer"
      title={file.name}
    >
      {file.name}
    </a>
  ) : (
    <span title={file.name}>{file.name}</span>
  )

  return (
    <div className={styles.row}>
      <span className={styles.leading}>{leading}</span>
      <div className={styles.main}>
        <div className={styles.titleRow}>
          <div className={styles.title}>{name}</div>
          {status === 'uploading' && <span className={styles.meta}>{`${percent}%`}</span>}
        </div>
        {status === 'uploading' ? (
          <div className={styles.progress}>
            <Progress percent={percent} size="sm" showValue={false} aria-label={file.name} />
          </div>
        ) : status === 'error' ? (
          <div className={styles.description}>
            <Text tone="danger" size="sm">
              {t('upload.failed')}
            </Text>
          </div>
        ) : file.size !== undefined ? (
          <div className={styles.description}>
            <Text tone="tertiary" size="sm" numeric>
              {formatSize(file.size)}
            </Text>
          </div>
        ) : null}
      </div>
      {(props.canRetry || props.canRemove) && (
        <div className={styles.actions}>
          {props.canRetry && (
            <IconButton
              icon={RefreshCw}
              size="sm"
              label={t('upload.retry')}
              onClick={props.onRetry}
            />
          )}
          {props.canRemove && (
            <IconButton
              icon={X}
              size="sm"
              label={t('upload.remove')}
              data-vl-upload-remove=""
              onClick={props.onRemove}
            />
          )}
        </div>
      )}
    </div>
  )
}

interface TriggerElementProps {
  readonly disabled?: boolean
  readonly onClick?: (e: MouseEvent) => void
  readonly 'aria-describedby'?: string
}

const DISABLEABLE_TAGS = new Set(['button', 'input', 'fieldset', 'select', 'textarea'])

function UploadRoot(props: UploadProps) {
  const { input, fileList, rootRef, openDialog, disabled } = useUpload(props)
  const trigger = props.children
  const isElement = isValidElement<TriggerElementProps>(trigger) && trigger.type !== Fragment
  const injectedDescribedBy = (props as Record<string, unknown>)['aria-describedby']
  const ownDescribedBy =
    (isElement ? trigger.props['aria-describedby'] : undefined) ??
    (typeof injectedDescribedBy === 'string' ? injectedDescribedBy : undefined)
  // 触发按钮保留自身文字为读屏名称，同时继承 SettingRow / Form.Item 的 aria-describedby
  const fieldLabel = useFieldLabel({ 'aria-describedby': ownDescribedBy }, true)

  let triggerNode: ReactNode = null
  if (isElement) {
    const canDisable = typeof trigger.type !== 'string' || DISABLEABLE_TAGS.has(trigger.type)
    const extra: Record<string, unknown> = {
      onClick: (e: MouseEvent) => {
        trigger.props.onClick?.(e)
        if (!e.defaultPrevented && !disabled) openDialog()
      },
    }
    if (
      canDisable &&
      trigger.props.disabled === undefined &&
      (disabled || props.disabled === false)
    ) {
      extra.disabled = disabled
    }
    if (fieldLabel['aria-describedby']) {
      extra['aria-describedby'] = fieldLabel['aria-describedby']
    }
    triggerNode = cloneElement(trigger, extra)
  } else if (typeof trigger === 'string' || typeof trigger === 'number') {
    triggerNode = (
      <Button
        disabled={disabled || undefined}
        aria-describedby={fieldLabel['aria-describedby']}
        onClick={openDialog}
      >
        {trigger}
      </Button>
    )
  } else if (trigger !== undefined && trigger !== null && typeof trigger !== 'boolean') {
    triggerNode = (
      // biome-ignore lint/a11y/noStaticElementInteractions: 自定义非单元素触发内容的兜底包裹
      // biome-ignore lint/a11y/useKeyWithClickEvents: 键盘交互由内部交互元素处理
      <span
        className={styles.trigger}
        data-disabled={disabled || undefined}
        onClick={() => {
          if (!disabled) openDialog()
        }}
      >
        {trigger}
      </span>
    )
  }

  return (
    <div ref={rootRef} className={styles.root}>
      {input}
      {triggerNode !== null && (
        <div className={styles.select} data-vl-upload-trigger="">
          {triggerNode}
        </div>
      )}
      {fileList}
    </div>
  )
}

/** 拖动的内容里是否有文件（拖动页面上的文字、链接时不提示投放）。 */
const hasFiles = (e: DragEvent) => [...(e.dataTransfer?.types ?? [])].includes('Files')

function UploadDropzone({ title, hint, children, ...rest }: UploadDropzoneProps) {
  const t = useT()
  const [over, setOver] = useState(false)
  const { input, fileList, rootRef, openDialog, addFiles, disabled } = useUpload(rest)
  const injectedAria = rest as Record<string, unknown>
  const fieldLabel = useFieldLabel(
    {
      'aria-describedby':
        typeof injectedAria['aria-describedby'] === 'string'
          ? injectedAria['aria-describedby']
          : undefined,
    },
    true,
  )
  // dragenter / dragleave 在经过子元素时成对触发：按层数计数，离开最外层才算拖出（不闪烁）
  const depth = useRef(0)
  useEffect(() => {
    if (disabled) {
      depth.current = 0
      setOver(false)
    }
  }, [disabled])
  const isOver = over && !disabled

  const handleKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (disabled || e.target !== e.currentTarget) return
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault()
      openDialog()
    }
  }

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault()
    depth.current = 0
    setOver(false)
    if (disabled) return
    const files = e.dataTransfer?.files ? [...e.dataTransfer.files] : []
    if (files.length > 0) addFiles(files)
  }

  return (
    <div ref={rootRef} className={styles.root}>
      {input}
      {/* biome-ignore lint/a11y/useSemanticElements: 拖放区可放任意块级子内容，不能用只允许短语内容的 button */}
      <div
        role="button"
        tabIndex={disabled ? -1 : 0}
        aria-disabled={disabled || undefined}
        aria-describedby={fieldLabel['aria-describedby']}
        className={styles.dropzone}
        data-vl-state=""
        data-vl-upload-trigger=""
        data-drag-over={isOver || undefined}
        data-disabled={disabled || undefined}
        onClick={openDialog}
        onKeyDown={handleKeyDown}
        onDragEnter={(e) => {
          if (disabled || !hasFiles(e)) return
          e.preventDefault()
          depth.current++
          setOver(true)
        }}
        onDragOver={(e) => {
          if (disabled || !hasFiles(e)) return
          e.preventDefault()
          if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy'
        }}
        onDragLeave={() => {
          if (depth.current === 0) return
          depth.current--
          if (depth.current === 0) setOver(false)
        }}
        onDrop={handleDrop}
      >
        {children ?? (
          <span className={styles.dropContent}>
            <span className={styles.dropIcon}>
              <Glyph icon={UploadIcon} size={24} />
            </span>
            <Text weight="medium">
              {isOver ? t('upload.dropzone.drop') : (title ?? t('upload.dropzone.title'))}
            </Text>
            {hint && (
              <Text size="sm" tone="tertiary">
                {hint}
              </Text>
            )}
          </span>
        )}
      </div>
      {fileList}
    </div>
  )
}

/**
 * Upload and its static members.
 * @zh Upload 及其静态成员。
 */
export interface UploadComponent {
  /**
   * Renders an upload: the trigger (its children, such as a Button) and the file list.
   * @zh 渲染上传：触发元素（子元素，如 Button）与文件列表。
   */
  (props: UploadProps): JSX.Element
  /**
   * A drop area instead of a trigger button: files can be dragged onto it, or chosen by clicking it or pressing
   * `Enter` / `Space`. It shows an icon, `title` and `hint` (or your own `children`), and the text changes to "Drop
   * to add the files" while files are dragged over it. Takes the same props as Upload (requests, `accept`, `maxSize`,
   * the file list); use it for imports and attachment areas where dragging is common.
   * @zh 拖放区，代替触发按钮：可以把文件拖到区域内，或点击、按 `Enter` / `Space` 选择。显示图标、`title` 与 `hint`
   * （或自定义的 `children`），文件拖到上面时文字变为「松开以添加文件」。属性与 Upload 相同（请求、`accept`、
   * `maxSize`、文件列表）；用于导入、附件区等常用拖放的地方。
   */
  readonly Dropzone: (props: UploadDropzoneProps) => JSX.Element
}

/**
 * Chooses files and shows them in a list with their progress. Upload does not send requests by itself: set
 * `customRequest` (your own request with `onProgress` / `onSuccess` / `onError`) or `action` (an address that
 * receives a POST); without either, files are only added to the list, for example to be sent with a form. Use
 * `Upload.Dropzone` for a drop area.
 *
 * By default every file type is accepted and there is no size limit: set `accept` and `maxSize` (also check them
 * on the server), and handle rejected files with `onReject`.
 *
 * **Interaction**: pressing the trigger opens the file dialog and focus stays on the trigger. In the list, failed
 * files show "Upload failed" and a "Retry" button that sends the same request again; "Remove" cancels an upload in
 * progress, and focus moves to the next file (or back to the trigger when the list is empty). The drop area has a
 * filled background with a dashed outline (the outline marks where files can be dropped); while files are dragged
 * over it, it turns to a subtle accent background with an accent outline. It is focusable with `Tab`, and `Enter` /
 * `Space` open the file dialog.
 * @zh 上传：选择文件并在列表中显示进度。组件自己不发请求：设置 `customRequest`（使用方自己的请求，通过 `onProgress` /
 * `onSuccess` / `onError` 汇报）或 `action`（接收 POST 的地址）；两者都没有时只把文件加入列表，例如随表单一起提交。
 * 拖放区用 `Upload.Dropzone`。
 *
 * 默认接受所有类型、不限制大小：请设置 `accept` 与 `maxSize`（服务端也要校验），被拒绝的文件用 `onReject` 处理。
 *
 * **交互**：按下触发元素打开选择文件的对话框，焦点留在触发元素上。列表中上传失败的文件显示「上传失败」与「重试」按钮，
 * 重试用同样的参数重新请求；「移除」会取消进行中的上传，焦点移到下一个文件（列表空了就回到触发元素）。拖放区为填充底与
 * 虚线轮廓（虚线表示可以投放的区域），文件拖到上面时变为强调色浅底与强调色轮廓；可以用 `Tab` 聚焦，`Enter` / 空格
 * 打开选择文件的对话框。
 * @category Basic
 * @usage Attachments of a form, importing a file, uploading images
 * @usageZh 表单附件、导入文件、上传图片
 */
export const Upload: UploadComponent = /* @__PURE__ */ Object.assign(UploadRoot, {
  Dropzone: UploadDropzone,
})
