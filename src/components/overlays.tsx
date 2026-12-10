/**
 * 原生弹层组件：对话框（Modal）、抽屉（Drawer）、下拉菜单（Dropdown）、提示气泡（Tooltip）、
 * 气泡确认（Popconfirm）、气泡卡片（Popover）。
 * 零 antd 依赖；所有弹层共用定位引擎（position.ts）、可打断进出场状态机与动态层级栈（overlayStack.ts）。
 * 弹层用实色表面与浮起阴影，不加描边。
 */
import { CircleAlert, X } from 'lucide-react'
import type { FocusEvent, JSX, KeyboardEvent, MouseEvent, ReactNode, Ref, RefObject } from 'react'
import {
  cloneElement,
  Fragment,
  isValidElement,
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
} from 'react'
import { createPortal } from 'react-dom'
import { enUS, useT } from '../i18n/index.ts'
import { Button } from './basic.tsx'
import { FocusScope } from './FocusScope.tsx'
import { FieldLabelContext } from './fieldLabel.ts'
import { FOCUS_CANDIDATE, isTabbable } from './focus.ts'
import type { IconComponent } from './glyph.tsx'
import { Glyph } from './glyph.tsx'
import { AnyIcon } from './Icon.tsx'
import type { IconName } from './iconNames.ts'
import { reportError } from './internal.ts'
import { Kbd } from './Kbd.tsx'
import {
  ParentFloatingContext,
  recentPointerClick,
  useDialogLayer,
  useFloatingTree,
  useOverlayContainer,
  useOverlayPresence,
  useOverlayZIndex,
  usePortalScopeProps,
  useTrackPointerClick,
} from './overlayStack.ts'
import styles from './overlays.module.css'
import type { Placement, VirtualRect } from './position.ts'
import { useFloatingPosition } from './position.ts'
import { useComposedRefs } from './refs.ts'
import type { TooltipProps } from './tooltip.tsx'
import {
  DisabledReasonTooltip,
  FloatingTooltip,
  joinAriaIds,
  Tooltip,
  TooltipSuppressedContext,
  toDomElement,
} from './tooltip.tsx'
import { useReducedMotion } from './useReducedMotion.ts'

export type { TooltipProps }
export { DisabledReasonTooltip, FloatingTooltip, Tooltip, TooltipSuppressedContext }

/** Modal / Popconfirm 确认按钮的默认文字（英文沿用 "OK"，其他语言沿用 `confirm.ok`）。 */
function defaultOkText(t: ReturnType<typeof useT>): string {
  const confirmOk = t('confirm.ok')
  return confirmOk === enUS['confirm.ok'] ? 'OK' : confirmOk
}

function popupTooltips(content: ReactNode): ReactNode {
  if (content == null || typeof content === 'boolean' || content === '') return content
  return (
    <TooltipSuppressedContext.Provider value={false}>{content}</TooltipSuppressedContext.Provider>
  )
}

function popupBody(content: ReactNode): ReactNode {
  if (content == null || typeof content === 'boolean' || content === '') return content
  return (
    <FieldLabelContext.Provider value={null}>
      <TooltipSuppressedContext.Provider value={false}>{content}</TooltipSuppressedContext.Provider>
    </FieldLabelContext.Provider>
  )
}

const HOVER_POPOVER_DELAY_MS = 100

/** 关闭弹层时聚焦回触发元素（触发元素仍在文档中且非 body 时）。 */
function focusTriggerNow(trigger: unknown): void {
  if (
    (trigger instanceof HTMLElement || trigger instanceof SVGElement) &&
    trigger !== document.body &&
    trigger.isConnected
  ) {
    trigger.focus({ preventScroll: true })
  }
}

/**
 * 组件库内部（ContextMenu 与 ColorPicker 也用它，不从入口导出）：弹层关闭后把焦点还给触发元素：只在焦点仍在弹层中、
 * 或已经丢失（落到 body 上）时才还；在页面别处点击关闭时，焦点留在被点击的元素上。放到下一帧再判断：按 Enter
 * 选择菜单项时，同一次按键的后续事件会落到当前焦点上，立即把焦点移到触发按钮会让它被「按下」而重新打开；
 * 在别处点击时，鼠标按下后焦点才移到被点击的元素上。
 */
export function returnFocusLater(trigger: unknown, inPopup: (el: Element) => boolean): () => void {
  if (
    !(trigger instanceof HTMLElement || trigger instanceof SVGElement) ||
    trigger === document.body
  )
    return () => {}
  const frame = requestAnimationFrame(() => {
    const active = document.activeElement
    if (!trigger.isConnected) return
    if (!active || active === document.body || inPopup(active))
      trigger.focus({ preventScroll: true })
  })
  return () => cancelAnimationFrame(frame)
}

/** 触发元素的 aria-describedby 指向的气泡（供仍封装 antd 的 ColorPicker 使用）。 */
function describedPopup(trigger: Element): HTMLElement | null {
  for (const id of (trigger.getAttribute('aria-describedby') ?? '').split(/\s+/)) {
    const el = id ? document.getElementById(id) : null
    if (el?.getAttribute('role') === 'tooltip') return el
  }
  return null
}

/**
 * 组件库内部（供仍封装 antd 的 ColorPicker 使用，不从入口导出）：点击打开的弹层的焦点管理。
 */
export function usePopupFocus(open: boolean, moveFocus: boolean, popupSelector: string) {
  const opener = useRef<Element | null>(null)
  const popupRef = useRef<HTMLElement | null>(null)
  const wasOpen = useRef(false)
  const cancelReturn = useRef<(() => void) | null>(null)
  const opts = useRef({ moveFocus, popupSelector })
  opts.current = { moveFocus, popupSelector }

  const captured =
    open && !wasOpen.current && typeof document !== 'undefined' ? document.activeElement : null
  const capturedRef = useRef<Element | null>(null)
  if (captured !== null) capturedRef.current = captured

  useEffect(() => {
    if (open) {
      cancelReturn.current?.()
      cancelReturn.current = null
      if (wasOpen.current) return
      wasOpen.current = true
      const trigger = capturedRef.current ?? document.activeElement
      capturedRef.current = null
      opener.current = trigger
      const frame = requestAnimationFrame(() => {
        const { moveFocus: shouldMove, popupSelector: selector } = opts.current
        const byAria = trigger && trigger !== document.body ? describedPopup(trigger) : null
        const byFocus = document.activeElement?.closest<HTMLElement>(selector) ?? null
        popupRef.current = byAria ?? byFocus
        if (!shouldMove || !byAria) return
        const target = [...byAria.querySelectorAll<HTMLElement>(FOCUS_CANDIDATE)].find(isTabbable)
        if (target) target.focus()
        else {
          if (!byAria.hasAttribute('tabindex')) byAria.tabIndex = -1
          byAria.focus({ preventScroll: true })
        }
      })
      return () => cancelAnimationFrame(frame)
    }
    capturedRef.current = null
    if (!wasOpen.current) return
    wasOpen.current = false
    const trigger = opener.current
    const el = popupRef.current
    const selector = opts.current.popupSelector
    opener.current = null
    popupRef.current = null
    cancelReturn.current = returnFocusLater(trigger, (active) =>
      el ? el.contains(active) : active.closest(selector) !== null,
    )
  }, [open])

  useEffect(
    () => () => {
      if (!wasOpen.current) return
      wasOpen.current = false
      const trigger = opener.current
      const el = popupRef.current
      const selector = opts.current.popupSelector
      opener.current = null
      popupRef.current = null
      cancelReturn.current = returnFocusLater(trigger, (active) =>
        el ? el.contains(active) : active.closest(selector) !== null,
      )
    },
    [],
  )
}

// —— Modal ——

/** Modal 自有的属性。 */
interface ModalOwnProps {
  /**
   * Whether the dialog is shown. The dialog does not close by itself: set `open` to false in `onOk` (after the
   * action has succeeded) and in `onCancel`. Keep the Modal rendered and switch `open`: a Modal that is rendered only
   * while it is open (`{show && <Modal open />}`) disappears at once when it closes, without its closing animation.
   * @zh 是否显示对话框。对话框不会自己关闭：在 `onOk`（操作成功后）与 `onCancel` 中把 `open` 设为 false。保持
   * Modal 一直渲染、切换 `open`：只在打开时才渲染的对话框（`{show && <Modal open />}`）关闭时会立即消失，没有关闭的
   * 动画。
   */
  readonly open?: boolean
  /**
   * Title in the header. `null` removes the header; give the dialog an `aria-label` then.
   * @zh 头部的标题。`null` 去掉头部，这时请给对话框设置 `aria-label`。
   */
  readonly title?: ReactNode
  /**
   * Content of the dialog, laid out with Stack / Section. It is unmounted after the dialog has closed. State
   * owned outside the dialog survives. If `Form.useForm()` lives outside Modal, clear it with `form.resetFields()`
   * while Form is still mounted, for example on cancellation or successful submission before closing.
   * @zh 对话框的内容，用 Stack / Section 排版。关闭后内容随之卸载，但外部持有的状态保留。如果 `Form.useForm()`
   * 在 Modal 外创建，在 Form 仍挂载时调用 `form.resetFields()`，例如取消或提交成功后、关闭之前。
   */
  readonly children?: ReactNode
  /**
   * Called when the OK button is clicked.
   * @zh 点击确认按钮时调用。
   */
  readonly onOk?: () => void
  /**
   * Called when the user dismisses the dialog: the Cancel button, the close button, `Esc`, or a click outside the
   * dialog (see `maskClosable`).
   * @zh 用户放弃对话框时调用：「取消」按钮、关闭按钮、`Esc`，或者点击对话框外（见 `maskClosable`）。
   */
  readonly onCancel?: () => void
  /**
   * Called with `false` when the user dismisses the dialog (alongside `onCancel`).
   * @zh 用户关闭对话框时调用，参数为 `false`（与 `onCancel` 同时触发）。
   */
  readonly onOpenChange?: (open: boolean) => void
  /**
   * Text of the OK button; the built-in text ("OK") by default.
   * @zh 确认按钮的文字，默认为内置文本（「确定」）。
   */
  readonly okText?: ReactNode
  /**
   * Text of the Cancel button; the built-in text ("Cancel") by default.
   * @zh 取消按钮的文字，默认为内置文本（「取消」）。
   */
  readonly cancelText?: string
  /**
   * Disables the OK button, for example until the required fields are filled in.
   * @zh 禁用确认按钮，例如在必填项填写完整之前。
   */
  readonly okDisabled?: boolean
  /**
   * Shows a loading indicator on the OK button and ignores clicks on it, while the action is running.
   * @zh 操作进行中：确认按钮显示加载指示并忽略点击。
   */
  readonly okLoading?: boolean
  /**
   * Semantic color of the OK button: `danger` for destructive actions such as removing or departing.
   * @zh 确认按钮的语义色：`danger` 用于移除、离职办理等危险操作。
   */
  readonly okTone?: 'danger'
  /**
   * Test hook of the OK button, rendered as its `data-testid`.
   * @zh 确认按钮的测试定位，输出为它的 `data-testid`。
   */
  readonly okTestId?: string
  /**
   * Replaces the buttons at the bottom (Cancel and OK); `null` removes the footer.
   * @zh 替换底部的按钮（取消、确认）；`null` 去掉底部。
   */
  readonly footer?: ReactNode
  /**
   * Shows the close button in the corner of the header.
   * @zh 在头部角上显示关闭按钮。
   * @default true
   */
  readonly closable?: boolean
  /**
   * Clicking outside the dialog dismisses it (calls `onCancel`). Turn it off when the content must not be lost by
   * accident, such as a secret that is shown only once.
   * @zh 点击对话框外放弃对话框（调用 `onCancel`）。内容不能被误关丢失时关掉它，如只显示一次的密钥。
   * @default true
   */
  readonly maskClosable?: boolean
  /**
   * Width of the dialog: a number in pixels or a CSS length such as `'min(420px, 92vw)'`.
   * @zh 对话框的宽度：像素数，或者 CSS 长度，如 `'min(420px, 92vw)'`。
   * @default 520
   */
  readonly width?: number | string
  /**
   * Flush content: removes the padding of the dialog, so the content lays itself out and follows the rounded
   * corners (such as the search field and result list of a command palette). Usually combined with
   * `title={null}`, `footer={null}` and `closable={false}`.
   * @zh 内容贴边：去掉对话框的内边距，内容自己排版并贴合圆角（如命令面板的搜索框与结果列表）。
   * 通常同时设置 `title={null}`、`footer={null}`、`closable={false}`。
   */
  readonly flush?: boolean
  /**
   * Accessible name of the dialog; needed when there is no `title`.
   * @zh 对话框的读屏名称；没有 `title` 时需要提供。
   */
  readonly 'aria-label'?: string
  /**
   * Test hook, rendered as `data-testid` on the dialog.
   * @zh 测试定位，输出为对话框的 `data-testid`。
   */
  readonly testId?: string
}

/**
 * Props of Modal.
 * @zh Modal 属性。
 */
export interface ModalProps extends ModalOwnProps {}

/** 组件库内部：Modal 与 ConfirmDialogHost 共用的原生对话框核心（不从入口导出）。 */
export interface ModalDialogProps extends ModalProps {
  readonly dialogKind?: 'modal' | 'confirm'
  readonly onExited?: () => void
}

export function ModalDialog(props: ModalDialogProps): JSX.Element {
  const {
    open = false,
    title,
    children,
    onOk,
    onCancel,
    onOpenChange,
    okText,
    cancelText,
    okDisabled,
    okLoading,
    okTone,
    okTestId,
    footer,
    closable = true,
    maskClosable = true,
    width = 520,
    flush = false,
    'aria-label': ariaLabel,
    testId,
    dialogKind = 'modal',
    onExited,
  } = props
  useTrackPointerClick()
  const t = useT()
  const titleId = useId()
  const reducedMotion = useReducedMotion()
  const scopeProps = usePortalScopeProps()
  const panelRef = useRef<HTMLDivElement | null>(null)
  const maskPointerDownRef = useRef(false)
  const clickOriginRef = useRef<{ readonly x: number; readonly y: number } | null>(null)
  const wasOpenRef = useRef(false)
  if (open && !wasOpenRef.current) {
    clickOriginRef.current = recentPointerClick()
  }
  wasOpenRef.current = open

  const handleCancel = useCallback(() => {
    onCancel?.()
    onOpenChange?.(false)
  }, [onCancel, onOpenChange])

  const applyOrigin = useCallback(() => {
    const panel = panelRef.current
    if (!panel) return
    const click = clickOriginRef.current
    if (click) {
      const r = panel.getBoundingClientRect()
      if (r.width > 0 && r.height > 0) {
        panel.style.transformOrigin = `${Math.round(click.x - r.left)}px ${Math.round(click.y - r.top)}px`
        return
      }
    }
    panel.style.transformOrigin = '50% 50%'
  }, [])

  const { mounted, isOpen, isLeaving } = useOverlayPresence(open, panelRef, reducedMotion, {
    beforeEnter: applyOrigin,
    onExited,
  })
  const zOffset = useOverlayZIndex(mounted)

  useDialogLayer({
    active: open,
    onEscape: handleCancel,
    panelRef,
  })

  const hasTitle = title !== undefined && title !== null && title !== false
  const panelWidth = typeof width === 'number' ? `${width}px` : width

  return (
    <>
      {mounted &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className={styles.modalRoot}
            style={{ zIndex: `calc(var(--vl-z-overlay) + ${zOffset})` }}
            data-vl-dialog={dialogKind}
            data-open={isOpen ? '' : undefined}
            data-leaving={isLeaving ? '' : undefined}
            {...scopeProps}
          >
            <div
              className={styles.modalMask}
              data-vl-dialog-mask={dialogKind}
              data-open={isOpen ? '' : undefined}
              data-leaving={isLeaving ? '' : undefined}
              aria-hidden="true"
            />
            {/* biome-ignore lint/a11y/noStaticElementInteractions: 点击对话框外遮罩关闭；键盘由 Esc 负责 */}
            {/* biome-ignore lint/a11y/useKeyWithClickEvents: 键盘关闭由对话框栈的 Esc 监听处理 */}
            <div
              className={styles.modalWrap}
              data-leaving={isLeaving ? '' : undefined}
              onMouseDown={(e) => {
                maskPointerDownRef.current = e.target === e.currentTarget
              }}
              onClick={(e) => {
                if (maskClosable && maskPointerDownRef.current && e.target === e.currentTarget) {
                  handleCancel()
                }
                maskPointerDownRef.current = false
              }}
            >
              <div
                ref={panelRef}
                role="dialog"
                aria-modal="true"
                aria-label={ariaLabel}
                aria-labelledby={ariaLabel === undefined && hasTitle ? titleId : undefined}
                tabIndex={-1}
                inert={isLeaving || undefined}
                className={flush ? `${styles.modalPanel} ${styles.flush}` : styles.modalPanel}
                style={{ width: panelWidth }}
                data-vl-dialog-panel={dialogKind}
                data-vl-surface="dialog"
                data-open={isOpen ? '' : undefined}
                data-leaving={isLeaving ? '' : undefined}
                data-testid={testId}
              >
                {(hasTitle || closable) && (
                  <div className={hasTitle ? styles.modalHeader : styles.modalHeaderBare}>
                    {hasTitle && (
                      <div id={titleId} className={styles.modalTitle}>
                        {title}
                      </div>
                    )}
                    {closable && (
                      <button
                        type="button"
                        className={styles.closeButton}
                        data-vl-state=""
                        aria-label={t('filePreview.close')}
                        onClick={handleCancel}
                      >
                        <Glyph icon={X} size={18} />
                      </button>
                    )}
                  </div>
                )}
                <div className={flush ? styles.modalBodyFlush : styles.modalBody}>
                  <FieldLabelContext.Provider value={null}>{children}</FieldLabelContext.Provider>
                </div>
                {footer !== null && (
                  <div className={styles.modalFooter}>
                    {footer === undefined ? (
                      <>
                        <Button onClick={handleCancel}>{cancelText ?? t('confirm.cancel')}</Button>
                        <Button
                          variant="primary"
                          tone={okTone}
                          disabled={okDisabled}
                          loading={okLoading}
                          data-testid={okTestId}
                          onClick={() => onOk?.()}
                        >
                          {okText ?? defaultOkText(t)}
                        </Button>
                      </>
                    ) : (
                      footer
                    )}
                  </div>
                )}
                <FocusScope active={open} restoreFocus />
              </div>
            </div>
          </div>,
          document.body,
        )}
    </>
  )
}

/**
 * Dialog for a short task that needs the user's full attention (create, edit, confirm). Lay out the content with
 * Stack / Section. Confirm irreversible actions with useConfirmDanger; reversible actions run directly and offer
 * undo instead of asking for confirmation.
 *
 * **Interaction**: when it opens, focus moves into the dialog and `Tab` / `Shift+Tab` cycle inside it; `Esc`
 * closes it, and focus returns to the element that was focused before opening. The content is unmounted after
 * closing.
 * @zh 对话框：需要用户专注完成的短任务（新建、编辑、确认）。内容用 Stack / Section 排版。
 * 不可恢复操作的确认用 useConfirmDanger；可恢复的操作直接执行并提供撤销，不弹确认。
 *
 * **交互**：打开后焦点进入对话框，`Tab` / `Shift+Tab` 在对话框内循环；`Esc` 关闭，关闭后焦点回到打开前的元素。
 * 关闭后内容随之卸载。
 * @category Feedback
 * @usage Create and edit forms, confirmations, command palettes
 * @usageZh 新建与编辑表单、二次确认、命令面板
 */
export function Modal(props: ModalProps): JSX.Element {
  return <ModalDialog {...props} />
}

// —— Drawer ——

/** Drawer 自有的属性。 */
interface DrawerOwnProps {
  /**
   * Whether the drawer is shown. Set it to false in `onClose`. Keep the Drawer rendered and switch `open`: a Drawer
   * that is rendered only while it is open (`{show && <Drawer open />}`) disappears at once when it closes, without
   * its closing animation.
   * @zh 是否显示抽屉。在 `onClose` 中把它设为 false。保持 Drawer 一直渲染、切换 `open`：只在打开时才渲染的抽屉
   * （`{show && <Drawer open />}`）关闭时会立即消失，没有收起的动画。
   */
  readonly open?: boolean
  /**
   * Title in the header.
   * @zh 头部的标题。
   */
  readonly title?: ReactNode
  /**
   * Content of the drawer. It is unmounted after the drawer has closed (when the closing animation ends), so a form
   * in it starts afresh the next time the drawer opens. State owned outside the drawer survives.
   * @zh 抽屉的内容。抽屉关闭后（收起的动画结束时）内容随之卸载，其中的表单下次打开时重新开始；外部持有的状态保留。
   */
  readonly children?: ReactNode
  /**
   * Actions at the bottom, such as Cancel and Save, laid out with Inline (`justify="end"`). The footer stays
   * visible while the content scrolls.
   * @zh 底部的操作，如「取消」「保存」，用 Inline（`justify="end"`）排列。内容滚动时底部保持可见。
   */
  readonly footer?: ReactNode
  /**
   * Called when the user closes the drawer: the close button, `Esc` or a click outside the drawer (see
   * `maskClosable`).
   * @zh 用户关闭抽屉时调用：关闭按钮、`Esc` 或者点击抽屉外（见 `maskClosable`）。
   */
  readonly onClose?: () => void
  /**
   * Called with `false` when the user closes the drawer (alongside `onClose`).
   * @zh 用户关闭抽屉时调用，参数为 `false`（与 `onClose` 同时触发）。
   */
  readonly onOpenChange?: (open: boolean) => void
  /**
   * Side of the screen the drawer slides in from: `right` (default) or `left`.
   * @zh 抽屉滑出的方向：`right` 右侧（默认）或 `left` 左侧。
   * @default 'right'
   */
  readonly placement?: 'right' | 'left'
  /**
   * Shows the close button in the header.
   * @zh 在头部显示关闭按钮。
   * @default true
   */
  readonly closable?: boolean
  /**
   * Clicking outside the drawer closes it. Turn it off when the content must not be lost by accident.
   * @zh 点击抽屉外关闭抽屉。内容不能被误关丢失时关掉它。
   * @default true
   */
  readonly maskClosable?: boolean
  /**
   * Width of the drawer: a number in pixels or a CSS length.
   * @zh 抽屉的宽度：像素数，或者 CSS 长度。
   * @default 378
   */
  readonly width?: number | string
  /**
   * Accessible name of the drawer; needed when there is no `title`.
   * @zh 抽屉的读屏名称；没有 `title` 时需要提供。
   */
  readonly 'aria-label'?: string
  /**
   * Test hook, rendered as `data-testid` on the drawer.
   * @zh 测试定位，输出为抽屉的 `data-testid`。
   */
  readonly testId?: string
}

/**
 * Props of Drawer.
 * @zh Drawer 属性。
 */
export interface DrawerProps extends DrawerOwnProps {}

/**
 * Drawer that slides in from the right (or `left` with `placement="left"`), for viewing details or editing longer
 * content without leaving the current page.
 *
 * **Interaction**: when it opens, focus moves into the drawer and `Tab` / `Shift+Tab` cycle inside it; `Esc`
 * closes it, and focus returns to the element that was focused before opening.
 * @zh 抽屉：从右侧（设置 `placement="left"` 时从左侧）滑出，在不离开当前页面的情况下查看详情或编辑较长的内容。
 *
 * **交互**：打开后焦点进入抽屉，`Tab` / `Shift+Tab` 在抽屉内循环；`Esc` 关闭，关闭后焦点回到打开前的元素。
 * @category Feedback
 * @usage Details and editing that keep the context of a list, such as member details, permission settings or conversation settings
 * @usageZh 成员详情、权限设置、会话设置等需要保留列表上下文的详情与编辑
 */
export function Drawer(props: DrawerProps): JSX.Element {
  const {
    open = false,
    title,
    children,
    footer,
    onClose,
    onOpenChange,
    placement = 'right',
    closable = true,
    maskClosable = true,
    width = 378,
    'aria-label': ariaLabel,
    testId,
  } = props
  const t = useT()
  const titleId = useId()
  const reducedMotion = useReducedMotion()
  const scopeProps = usePortalScopeProps()
  const panelRef = useRef<HTMLDivElement | null>(null)
  const { mounted, isOpen, isLeaving } = useOverlayPresence(open, panelRef, reducedMotion)
  const zOffset = useOverlayZIndex(mounted)

  const handleClose = useCallback(() => {
    onClose?.()
    onOpenChange?.(false)
  }, [onClose, onOpenChange])

  useDialogLayer({
    active: open,
    onEscape: handleClose,
    panelRef,
  })

  const hasTitle = title !== undefined && title !== null && title !== false
  const hasFooter = footer !== undefined && footer !== null && footer !== false
  const panelWidth = typeof width === 'number' ? `${width}px` : width

  return (
    <>
      {mounted &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className={styles.drawerRoot}
            style={{ zIndex: `calc(var(--vl-z-overlay) + ${zOffset})` }}
            data-vl-dialog="drawer"
            data-open={isOpen ? '' : undefined}
            data-leaving={isLeaving ? '' : undefined}
            {...scopeProps}
          >
            {/* biome-ignore lint/a11y/noStaticElementInteractions: 点击遮罩关闭抽屉，键盘关闭由 Esc 负责 */}
            {/* biome-ignore lint/a11y/useKeyWithClickEvents: 键盘关闭由对话框栈的 Esc 监听处理 */}
            <div
              className={styles.drawerMask}
              data-vl-dialog-mask="drawer"
              data-open={isOpen ? '' : undefined}
              data-leaving={isLeaving ? '' : undefined}
              onClick={maskClosable ? handleClose : undefined}
            />
            <div
              ref={panelRef}
              role="dialog"
              aria-modal="true"
              aria-label={ariaLabel}
              aria-labelledby={ariaLabel === undefined && hasTitle ? titleId : undefined}
              tabIndex={-1}
              inert={isLeaving || undefined}
              className={styles.drawerPanel}
              style={{ width: panelWidth }}
              data-vl-dialog-panel="drawer"
              data-vl-surface="dialog"
              data-placement={placement}
              data-open={isOpen ? '' : undefined}
              data-leaving={isLeaving ? '' : undefined}
              data-testid={testId}
            >
              {(hasTitle || closable) && (
                <div className={styles.drawerHeader}>
                  <div id={titleId} className={styles.drawerTitle}>
                    {hasTitle ? title : null}
                  </div>
                  {closable && (
                    <button
                      type="button"
                      className={styles.closeButton}
                      data-vl-state=""
                      aria-label={t('filePreview.close')}
                      onClick={handleClose}
                    >
                      <Glyph icon={X} size={18} />
                    </button>
                  )}
                </div>
              )}
              <div className={styles.drawerBody}>
                <FieldLabelContext.Provider value={null}>{children}</FieldLabelContext.Provider>
              </div>
              {hasFooter && <div className={styles.drawerFooter}>{footer}</div>}
              <FocusScope active={open} restoreFocus />
            </div>
          </div>,
          document.body,
        )}
    </>
  )
}

// —— Dropdown & FloatingMenu ——

/**
 * An action in a Dropdown menu.
 * @zh Dropdown 菜单中的一个操作。
 */
export interface DropdownMenuAction {
  /**
   * Unique key, passed to the `onClick` of the menu.
   * @zh 唯一键，传给菜单的 `onClick`。
   */
  readonly key: string
  /**
   * Text of the item.
   * @zh 菜单项文字。
   */
  readonly label: ReactNode
  /**
   * Icon before the text: a name, or an icon component such as Lucide's `Copy`.
   * @zh 文字前的图标：图标名，或 Lucide 的 `Copy` 这样的图标组件。
   */
  readonly icon?: IconName | IconComponent
  /**
   * Destructive action, shown in the danger color.
   * @zh 危险操作，用危险色显示。
   */
  readonly danger?: boolean
  /**
   * Disabled: shown but cannot be chosen.
   * @zh 禁用：显示但不能选择。
   */
  readonly disabled?: boolean
  /**
   * Shortcut hint shown at the end of the item with Kbd, such as `'mod+c'`. Only a hint: register the shortcut
   * itself with useHotkeys.
   * @zh 显示在菜单项末尾的快捷键提示（用 Kbd 显示），如 `'mod+c'`。只是提示：快捷键本身用 useHotkeys 注册。
   */
  readonly shortcut?: string | readonly string[]
  /**
   * Called when this item is chosen.
   * @zh 选择这一项时调用。
   */
  readonly onClick?: () => void
}

/**
 * A divider between groups of Dropdown menu items.
 * @zh Dropdown 菜单项之间的分隔线。
 */
export interface DropdownMenuDivider {
  /**
   * Marks the item as a divider.
   * @zh 表示这一项是分隔线。
   */
  readonly type: 'divider'
  /**
   * Unique key; the position in the list by default.
   * @zh 唯一键，默认取在列表中的位置。
   */
  readonly key?: string
}

/**
 * An item of a Dropdown menu: an action or a divider.
 * @zh Dropdown 菜单项：操作或分隔线。
 */
export type DropdownMenuItem = DropdownMenuAction | DropdownMenuDivider

/**
 * The menu of a Dropdown.
 * @zh Dropdown 的菜单。
 */
export interface DropdownMenu {
  /**
   * Menu items: actions and dividers (`{ type: 'divider' }`).
   * @zh 菜单项：操作与分隔线（`{ type: 'divider' }`）。
   */
  readonly items: readonly DropdownMenuItem[]
  /**
   * Called with the key of the chosen item; the menu closes afterwards.
   * @zh 选择菜单项时调用，参数中是该项的 key；之后菜单关闭。
   */
  readonly onClick?: (info: { readonly key: string }) => void
  /**
   * Called with the key of the chosen item (consistent with ContextMenu); the menu closes afterwards.
   * @zh 选择菜单项时调用，参数是该项的 key（与 ContextMenu 一致）；之后菜单关闭。
   */
  readonly onSelect?: (key: string) => void
  /**
   * Keys of the items shown as selected, such as the current option of a settings menu.
   * @zh 显示为选中的菜单项的 key，如设置菜单的当前选项。
   */
  readonly selectedKeys?: readonly string[]
}

/** Dropdown 自有的属性。 */
interface DropdownOwnProps {
  /**
   * The menu: `items`, `onClick` / `onSelect` and `selectedKeys`.
   * @zh 菜单：`items`、`onClick` / `onSelect` 与 `selectedKeys`。
   */
  readonly menu: DropdownMenu
  /**
   * What opens the menu: `click`, `hover` or `contextMenu` (right click).
   * @zh 打开菜单的方式：`click` 点击、`hover` 悬停、`contextMenu` 右键。
   * @default ['hover']
   */
  readonly trigger?: readonly ('click' | 'hover' | 'contextMenu')[]
  /**
   * Position of the menu relative to the trigger.
   * @zh 菜单相对触发元素的位置。
   * @default 'bottomLeft'
   */
  readonly placement?: 'bottomLeft' | 'bottom' | 'bottomRight' | 'topLeft' | 'top' | 'topRight'
  /**
   * Whether the menu is open (controlled).
   * @zh 菜单是否打开（受控）。
   */
  readonly open?: boolean
  /**
   * Whether the menu is open at first (uncontrolled).
   * @zh 菜单最初是否打开（非受控）。
   * @default false
   */
  readonly defaultOpen?: boolean
  /**
   * Called when the menu opens or closes.
   * @zh 菜单打开或关闭时调用。
   */
  readonly onOpenChange?: (open: boolean) => void
  /**
   * Test id, rendered as `data-testid` on the menu popup.
   * @zh 测试定位，输出为菜单弹层的 `data-testid`。
   */
  readonly testId?: string
  /**
   * The trigger: one element that accepts events and a ref, usually a Button or an IconButton.
   * @zh 触发元素：一个能接收事件与 ref 的元素，通常是 Button 或 IconButton。
   */
  readonly children?: ReactNode
}

/**
 * Props of Dropdown.
 * @zh Dropdown 属性。
 */
export interface DropdownProps extends DropdownOwnProps {}

const isMenuDivider = (item: DropdownMenuItem): item is DropdownMenuDivider =>
  'type' in item && item.type === 'divider'

/** 组件库内部：Dropdown 与 ContextMenu 共用的原生浮层菜单（不从入口导出）。 */
export interface FloatingMenuProps {
  readonly kind: 'dropdown' | 'context-menu'
  readonly open: boolean
  readonly items: readonly DropdownMenuItem[]
  readonly selectedKeys?: readonly string[]
  readonly anchorEl?: Element | null
  readonly virtualRect?: VirtualRect | null
  readonly placement?: Placement
  readonly offset?: number
  readonly padding?: number
  readonly id?: string
  readonly testId?: string
  readonly autoFocus?: boolean
  readonly resetActiveOnOpen?: boolean
  readonly triggerElRef?: RefObject<Element | null>
  readonly popupRef?: RefObject<HTMLDivElement | null>
  readonly onSelect: (key: string, viaKeyboard: boolean) => void
  readonly onClose: (reason: 'escape' | 'outside' | 'tab') => void
  readonly onMouseEnter?: () => void
  readonly onMouseLeave?: () => void
}

export function FloatingMenu(props: FloatingMenuProps) {
  const {
    kind,
    open,
    items,
    selectedKeys,
    anchorEl = null,
    virtualRect = null,
    placement = 'bottomLeft',
    offset = 6,
    padding = 8,
    id,
    testId,
    autoFocus = false,
    resetActiveOnOpen = false,
    triggerElRef,
    popupRef: externalPopupRef,
    onSelect,
    onClose,
    onMouseEnter,
    onMouseLeave,
  } = props
  const reducedMotion = useReducedMotion()
  const container = useOverlayContainer()
  const scopeProps = usePortalScopeProps()
  const innerRef = useRef<HTMLDivElement | null>(null)
  const targetRef = externalPopupRef ?? innerRef
  const itemEls = useRef(new Map<string, HTMLDivElement>())
  const lastActiveKeyRef = useRef<string | null>(null)
  const [activeKey, setActiveKey] = useState<string | null>(null)

  const enabledKeys = items
    .filter((i): i is DropdownMenuAction => !isMenuDivider(i) && !i.disabled)
    .map((i) => i.key)
  const enabledKeysRef = useRef(enabledKeys)
  enabledKeysRef.current = enabledKeys

  const updatePositionRef = useRef<() => void>(() => {})
  const { mounted, isOpen, isLeaving } = useOverlayPresence(open, targetRef, reducedMotion, {
    beforeEnter: () => updatePositionRef.current(),
  })
  const updatePosition = useFloatingPosition({
    active: mounted && !isLeaving,
    anchorEl,
    virtualRect,
    floatingRef: targetRef,
    placement,
    offset,
    padding,
  })
  updatePositionRef.current = updatePosition
  const zOffset = useOverlayZIndex(mounted)
  const tree = useFloatingTree(targetRef, open, mounted)

  // 离场期间保留上一次菜单项，避免淡出瞬间变空
  const snapshotRef = useRef({ items, selectedKeys })
  if (open) snapshotRef.current = { items, selectedKeys }
  const shownItems = open ? items : snapshotRef.current.items
  const shownSelected = open ? selectedKeys : snapshotRef.current.selectedKeys

  // 打开时确定初始焦点项，并在点击/右键打开时移入焦点
  const wasOpen = useRef(false)
  useEffect(() => {
    if (!open) {
      wasOpen.current = false
      return
    }
    const keys = enabledKeysRef.current
    const initial =
      (!resetActiveOnOpen && lastActiveKeyRef.current && keys.includes(lastActiveKeyRef.current)
        ? lastActiveKeyRef.current
        : undefined) ??
      selectedKeys?.find((k) => keys.includes(k)) ??
      keys[0] ??
      null
    setActiveKey(initial)
    if (initial !== null) lastActiveKeyRef.current = initial
    const newlyOpened = !wasOpen.current
    wasOpen.current = true
    if (!autoFocus || !newlyOpened) return
    const frame = requestAnimationFrame(() => {
      if (initial !== null) {
        const itemEl = itemEls.current.get(initial)
        if (itemEl) {
          itemEl.focus({ preventScroll: true })
          return
        }
      }
      targetRef.current?.focus({ preventScroll: true })
    })
    return () => cancelAnimationFrame(frame)
  }, [open, autoFocus, resetActiveOnOpen, selectedKeys, targetRef])

  // 打开期间监听 Esc 与外部点击
  const onCloseRef = useRef(onClose)
  onCloseRef.current = onClose
  useEffect(() => {
    if (!open) return
    const onKeyDown = (e: globalThis.KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented || e.isComposing || e.keyCode === 229) return
      if (tree.hasOpenChild()) return
      e.preventDefault()
      e.stopPropagation()
      onCloseRef.current('escape')
    }
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Node | null
      if (!target) return
      if (tree.containsTarget(target)) return
      if (triggerElRef?.current?.contains(target)) return
      onCloseRef.current('outside')
    }
    window.addEventListener('keydown', onKeyDown)
    document.addEventListener('pointerdown', onPointerDown, true)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      document.removeEventListener('pointerdown', onPointerDown, true)
    }
  }, [open, tree, triggerElRef])

  const moveFocus = (nextKey: string | undefined) => {
    if (nextKey === undefined) return
    setActiveKey(nextKey)
    lastActiveKeyRef.current = nextKey
    itemEls.current.get(nextKey)?.focus({ preventScroll: true })
  }

  const handleMenuKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.nativeEvent.isComposing) return
    const keys = enabledKeysRef.current
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      e.stopPropagation()
      if (keys.length === 0) return
      const idx = activeKey !== null ? keys.indexOf(activeKey) : -1
      moveFocus(keys[(idx + 1) % keys.length])
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      e.stopPropagation()
      if (keys.length === 0) return
      const idx = activeKey !== null ? keys.indexOf(activeKey) : 0
      moveFocus(keys[(idx - 1 + keys.length) % keys.length])
    } else if (e.key === 'Home') {
      e.preventDefault()
      e.stopPropagation()
      moveFocus(keys[0])
    } else if (e.key === 'End') {
      e.preventDefault()
      e.stopPropagation()
      moveFocus(keys.at(-1))
    } else if (e.key === 'Enter' || e.key === ' ') {
      if (activeKey === null || !keys.includes(activeKey)) return
      e.preventDefault()
      e.stopPropagation()
      onSelect(activeKey, true)
    } else if (e.key === 'Escape') {
      if (tree.hasOpenChild()) return
      e.preventDefault()
      e.stopPropagation()
      onClose('escape')
    } else if (e.key === 'Tab') {
      onClose('tab')
    }
  }

  if (!mounted || !container) return null

  const selectedSet = shownSelected ? new Set(shownSelected) : null
  const currentActive =
    activeKey !== null && enabledKeys.includes(activeKey) ? activeKey : (enabledKeys[0] ?? null)

  return createPortal(
    <ParentFloatingContext.Provider value={tree.registry}>
      <div
        ref={targetRef}
        id={id}
        role="menu"
        tabIndex={-1}
        inert={isLeaving || undefined}
        className={styles.menuPopup}
        style={{ zIndex: `calc(var(--vl-z-overlay) + ${zOffset})` }}
        data-vl-floating={kind}
        data-vl-surface="floating"
        data-open={isOpen ? '' : undefined}
        data-leaving={isLeaving ? '' : undefined}
        data-testid={testId}
        onKeyDown={handleMenuKeyDown}
        onMouseEnter={onMouseEnter}
        onMouseLeave={onMouseLeave}
        {...scopeProps}
      >
        {shownItems.map((item, i) => {
          if (isMenuDivider(item)) {
            return <hr key={item.key ?? `divider-${i}`} className={styles.menuDivider} />
          }
          const isSelected = Boolean(selectedSet?.has(item.key))
          const isFocused = !item.disabled && item.key === currentActive
          return (
            // biome-ignore lint/a11y/useKeyWithClickEvents: 键盘导航由父级 role="menu" 统一处理（Arrow/Home/End/Enter/Space）
            <div
              key={item.key}
              ref={(node) => {
                if (node) itemEls.current.set(item.key, node)
                else itemEls.current.delete(item.key)
              }}
              role="menuitem"
              tabIndex={isFocused ? 0 : -1}
              aria-disabled={item.disabled || undefined}
              data-selected={isSelected || undefined}
              data-danger={item.danger || undefined}
              data-disabled={item.disabled || undefined}
              data-vl-state={item.disabled ? undefined : ''}
              className={item.danger ? `${styles.menuItem} ${styles.danger}` : styles.menuItem}
              onMouseEnter={() => {
                if (item.disabled) return
                setActiveKey(item.key)
                lastActiveKeyRef.current = item.key
              }}
              onClick={(e) => {
                e.stopPropagation()
                if (item.disabled) return
                onSelect(item.key, false)
              }}
            >
              {item.icon && (
                <span className={styles.menuItemIcon}>
                  <AnyIcon icon={item.icon} />
                </span>
              )}
              <span className={styles.menuItemLabel} data-vl-menu-label="">
                {popupTooltips(item.label)}
              </span>
              {item.shortcut && (
                <span className={styles.menuItemShortcut}>
                  <Kbd keys={item.shortcut} />
                </span>
              )}
            </div>
          )
        })}
      </div>
    </ParentFloatingContext.Provider>,
    container,
  )
}

type PopupTriggerChildProps = {
  ref?: Ref<unknown>
  onClick?: (e: MouseEvent<HTMLElement>) => void
  onMouseEnter?: (e: MouseEvent<HTMLElement>) => void
  onMouseLeave?: (e: MouseEvent<HTMLElement>) => void
  onFocus?: (e: FocusEvent<HTMLElement>) => void
  onBlur?: (e: FocusEvent<HTMLElement>) => void
  onKeyDown?: (e: KeyboardEvent<HTMLElement>) => void
  onContextMenu?: (e: MouseEvent<HTMLElement>) => void
  'aria-expanded'?: boolean
  'aria-haspopup'?: string
  'aria-controls'?: string
  'aria-describedby'?: string
  'data-vl-popup-open'?: string
}

/**
 * Dropdown menu: a list of actions (`menu.items`) that opens when the trigger is clicked or hovered. The trigger is
 * usually an IconButton or a Button.
 *
 * **Interaction**: a menu opened by click (or right click) moves focus into the menu; `↑` / `↓` move between items,
 * `Enter` runs one and `Esc` closes the menu. After closing, focus returns to the trigger (when the menu is closed
 * by clicking elsewhere on the page, focus stays on the clicked element). Menus opened on hover do not move focus.
 * @zh 下拉菜单：点击或悬停触发元素后弹出一组操作（`menu.items`）。触发元素通常是 IconButton 或 Button。
 *
 * **交互**：点击（或右键）触发的菜单打开后焦点进入菜单，`↑` / `↓` 在菜单项之间移动，`Enter` 执行；
 * `Esc` 关闭；关闭后焦点回到触发元素（在页面别处点击关闭时，焦点留在被点击的元素上）。悬停触发的菜单不移动焦点。
 * @category Basic
 * @usage "More" actions in a row, account menus, theme switching, several options for creating something
 * @usageZh 行内「更多」操作、账户菜单、主题切换、新建的多个选项
 */
export function Dropdown(props: DropdownProps): JSX.Element {
  const {
    menu,
    trigger = ['hover'],
    placement = 'bottomLeft',
    open: openProp,
    defaultOpen = false,
    onOpenChange,
    testId,
    children,
  } = props
  const menuId = useId()
  const [innerOpen, setInnerOpen] = useState(defaultOpen)
  const open = openProp ?? innerOpen
  const [triggerEl, setTriggerEl] = useState<Element | null>(null)
  const triggerElRef = useRef<Element | null>(null)
  const popupElRef = useRef<HTMLDivElement | null>(null)
  const hoverTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const closeReasonRef = useRef<'escape' | 'select' | 'outside' | 'tab' | 'controlled'>(
    'controlled',
  )
  const wasOpenRef = useRef(open)

  const hasClick = trigger.includes('click')
  const hasHover = trigger.includes('hover')
  const hasContext = trigger.includes('contextMenu')
  const autoFocus = !hasHover

  const clearHoverTimer = useCallback(() => {
    if (hoverTimer.current !== undefined) {
      clearTimeout(hoverTimer.current)
      hoverTimer.current = undefined
    }
  }, [])
  useEffect(() => clearHoverTimer, [clearHoverTimer])

  const setOpenState = useCallback(
    (
      next: boolean,
      reason: 'escape' | 'select' | 'outside' | 'tab' | 'controlled' = 'controlled',
    ) => {
      clearHoverTimer()
      if (!next) closeReasonRef.current = reason
      if (openProp === undefined) setInnerOpen(next)
      onOpenChange?.(next)
    },
    [clearHoverTimer, openProp, onOpenChange],
  )

  // 受控关闭或卸载时恢复焦点；点击外部关闭时不抢焦点；键盘/选择关闭由对应处理同步恢复
  useEffect(() => {
    const prev = wasOpenRef.current
    wasOpenRef.current = open
    if (prev && !open) {
      const reason = closeReasonRef.current
      closeReasonRef.current = 'controlled'
      if (reason === 'outside' || reason === 'tab' || reason === 'escape' || reason === 'select')
        return
      const el = popupElRef.current
      return returnFocusLater(triggerElRef.current, (active) => Boolean(el?.contains(active)))
    }
  }, [open])

  useEffect(
    () => () => {
      if (!wasOpenRef.current) return
      const el = popupElRef.current
      returnFocusLater(triggerElRef.current, (active) => Boolean(el?.contains(active)))
    },
    [],
  )

  const setTriggerNode = useCallback((node: unknown) => {
    const dom = toDomElement(node)
    triggerElRef.current = dom
    setTriggerEl((prev) => (prev === dom ? prev : dom))
  }, [])

  const captureFromEvent = (target: EventTarget | null) => {
    if (!triggerElRef.current && target instanceof Element) {
      triggerElRef.current = target
      setTriggerEl(target)
    }
  }

  const scheduleHoverClose = useCallback(() => {
    clearHoverTimer()
    hoverTimer.current = setTimeout(() => {
      hoverTimer.current = undefined
      setOpenState(false, 'controlled')
    }, HOVER_POPOVER_DELAY_MS)
  }, [clearHoverTimer, setOpenState])

  const canAttach = isValidElement<PopupTriggerChildProps>(children) && children.type !== Fragment
  const childRef = canAttach ? children.props.ref : undefined
  const composedRef = useComposedRefs(setTriggerNode, childRef)

  const handleClick = (e: MouseEvent<HTMLElement>) => {
    captureFromEvent(e.currentTarget)
    if (!hasClick || e.defaultPrevented) return
    setOpenState(!open, 'controlled')
  }

  const handleContextMenu = (e: MouseEvent<HTMLElement>) => {
    captureFromEvent(e.currentTarget)
    if (!hasContext || e.defaultPrevented) return
    e.preventDefault()
    setOpenState(true)
  }

  const handleMouseEnter = (e: MouseEvent<HTMLElement>) => {
    captureFromEvent(e.currentTarget)
    if (!hasHover) return
    clearHoverTimer()
    if (!open) setOpenState(true)
  }

  const handleMouseLeave = () => {
    if (!hasHover || !open) return
    scheduleHoverClose()
  }

  const handleTriggerKeyDown = (e: KeyboardEvent<HTMLElement>) => {
    captureFromEvent(e.currentTarget)
    if (!hasClick || e.defaultPrevented || open) return
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setOpenState(true)
    }
  }

  let triggerNode: ReactNode = children
  if (canAttach) {
    const own = children.props
    triggerNode = cloneElement(children, {
      ref: composedRef,
      'aria-haspopup': own['aria-haspopup'] ?? 'menu',
      'aria-expanded': own['aria-expanded'] ?? open,
      'aria-controls': open ? menuId : own['aria-controls'],
      'data-vl-popup-open': open ? '' : own['data-vl-popup-open'],
      onClick: (e: MouseEvent<HTMLElement>) => {
        own.onClick?.(e)
        handleClick(e)
      },
      onContextMenu: (e: MouseEvent<HTMLElement>) => {
        own.onContextMenu?.(e)
        handleContextMenu(e)
      },
      onMouseEnter: (e: MouseEvent<HTMLElement>) => {
        own.onMouseEnter?.(e)
        handleMouseEnter(e)
      },
      onMouseLeave: (e: MouseEvent<HTMLElement>) => {
        own.onMouseLeave?.(e)
        handleMouseLeave()
      },
      onKeyDown: (e: KeyboardEvent<HTMLElement>) => {
        own.onKeyDown?.(e)
        handleTriggerKeyDown(e)
      },
    })
  } else if (children !== undefined && children !== null && typeof children !== 'boolean') {
    triggerNode = (
      // biome-ignore lint/a11y/noStaticElementInteractions: 非单元素触发内容的包裹元素
      <span
        ref={setTriggerNode}
        className={styles.triggerSpan}
        data-vl-popup-open={open ? '' : undefined}
        onClick={handleClick}
        onContextMenu={handleContextMenu}
        onMouseEnter={handleMouseEnter}
        onMouseLeave={handleMouseLeave}
        onKeyDown={handleTriggerKeyDown}
      >
        {children}
      </span>
    )
  }

  return (
    <TooltipSuppressedContext.Provider value={open}>
      {triggerNode}
      <FloatingMenu
        kind="dropdown"
        open={open}
        items={menu.items}
        selectedKeys={menu.selectedKeys}
        anchorEl={triggerEl}
        placement={placement}
        id={menuId}
        testId={testId}
        autoFocus={autoFocus}
        triggerElRef={triggerElRef}
        popupRef={popupElRef}
        onMouseEnter={hasHover ? clearHoverTimer : undefined}
        onMouseLeave={hasHover ? scheduleHoverClose : undefined}
        onSelect={(key) => {
          const item = menu.items.find(
            (x): x is DropdownMenuAction => !isMenuDivider(x) && x.key === key,
          )
          item?.onClick?.()
          menu.onClick?.({ key })
          menu.onSelect?.(key)
          setOpenState(false, 'select')
          if (autoFocus) focusTriggerNow(triggerElRef.current)
        }}
        onClose={(reason) => {
          setOpenState(false, reason)
          if (reason === 'escape' && autoFocus) {
            const active = document.activeElement
            if (
              !active ||
              active === document.body ||
              popupElRef.current?.contains(active) ||
              active === triggerElRef.current
            ) {
              focusTriggerNow(triggerElRef.current)
            }
          }
        }}
      />
    </TooltipSuppressedContext.Provider>
  )
}

// —— Popconfirm ——

/**
 * Position of a popover or popconfirm relative to its trigger.
 * @zh 气泡卡片或气泡确认相对触发元素的位置。
 */
export type PopoverPlacement =
  | 'top'
  | 'topLeft'
  | 'topRight'
  | 'bottom'
  | 'bottomLeft'
  | 'bottomRight'
  | 'left'
  | 'right'

/** Popconfirm 自有的属性。 */
interface PopconfirmOwnProps {
  /**
   * The question, such as "Remove this member?".
   * @zh 要确认的问题，如「移除这位成员？」。
   */
  readonly title: ReactNode
  /**
   * Explanation below the question: what will happen.
   * @zh 问题下方的说明：会发生什么。
   */
  readonly description?: ReactNode
  /**
   * Text of the confirm button; the built-in text ("OK") by default.
   * @zh 确认按钮的文字，默认为内置文本（「确定」）。
   */
  readonly okText?: ReactNode
  /**
   * Text of the Cancel button; the built-in text ("Cancel") by default.
   * @zh 取消按钮的文字，默认为内置文本（「取消」）。
   */
  readonly cancelText?: string
  /**
   * Semantic color of the confirm button: `danger` for destructive actions.
   * @zh 确认按钮的语义色：`danger` 用于危险操作。
   */
  readonly okTone?: 'danger'
  /**
   * Position of the popup relative to the trigger.
   * @zh 气泡相对触发元素的位置。
   * @default 'top'
   */
  readonly placement?: PopoverPlacement
  /**
   * Whether the confirmation popup is open (controlled).
   * @zh 气泡确认是否打开（受控）。
   */
  readonly open?: boolean
  /**
   * Whether the confirmation popup is open at first (uncontrolled).
   * @zh 气泡确认最初是否打开（非受控）。
   * @default false
   */
  readonly defaultOpen?: boolean
  /**
   * Called when the confirmation popup opens or closes.
   * @zh 气泡确认打开或关闭时调用。
   */
  readonly onOpenChange?: (open: boolean) => void
  /**
   * Disables the confirmation popup: clicking the trigger does not open it.
   * @zh 禁用：点击触发元素时不弹出确认气泡。
   * @default false
   */
  readonly disabled?: boolean
  /**
   * Called when the user confirms. When it returns a promise, the confirm button shows a loading indicator and the
   * popup stays open until the promise settles.
   * @zh 用户确认时调用。返回 Promise 时，确认按钮显示加载指示，气泡在 Promise 完成后才关闭。
   */
  readonly onConfirm?: () => void
  /**
   * Called when the user cancels with the Cancel button.
   * @zh 用户点击「取消」时调用。
   */
  readonly onCancel?: () => void
  /**
   * Test id, rendered as `data-testid` on the popup.
   * @zh 测试定位，输出为弹层的 `data-testid`。
   */
  readonly testId?: string
  /**
   * The trigger: one element that accepts events and a ref, usually a Button or a LinkButton.
   * @zh 触发元素：一个能接收事件与 ref 的元素，通常是 Button 或 LinkButton。
   */
  readonly children?: ReactNode
}

/**
 * Props of Popconfirm.
 * @zh Popconfirm 属性。
 */
export interface PopconfirmProps extends PopconfirmOwnProps {}

/**
 * Popconfirm: a lightweight confirmation that pops up next to its trigger, for actions with a small impact that
 * still need confirming (such as removing one access grant). Irreversible actions such as deleting an object or
 * clearing data use useConfirmDanger.
 *
 * **Interaction**: when it opens, focus moves to "Cancel" (pressing `Enter` does not confirm by accident); `Tab`
 * moves between "Cancel" and "Confirm", and `Enter` / `Space` trigger them; `Esc` closes it. After confirming,
 * cancelling or closing with `Esc`, focus returns to the trigger.
 * @zh 气泡确认：在触发元素旁弹出的轻量确认，用于影响范围小、但仍需确认的操作（如移除一条授权）。
 * 删除对象、清除数据等不可恢复的操作用 useConfirmDanger。
 *
 * **交互**：打开后焦点移到「取消」上（回车不会误确认），`Tab` 在「取消」「确认」之间移动，`Enter` / `Space` 触发；
 * `Esc` 关闭；确认、取消或 `Esc` 关闭后焦点回到触发元素。
 * @category Feedback
 * @usage Removing a member, revoking access, deleting a draft row
 * @usageZh 移除成员、撤销授权、删除草稿行
 */
export function Popconfirm(props: PopconfirmProps): JSX.Element {
  const {
    title,
    description,
    okText,
    cancelText,
    okTone,
    placement = 'top',
    open: openProp,
    defaultOpen = false,
    onOpenChange,
    disabled = false,
    onConfirm,
    onCancel,
    testId,
    children,
  } = props
  const t = useT()
  const popupId = useId()
  const reducedMotion = useReducedMotion()
  const container = useOverlayContainer()
  const scopeProps = usePortalScopeProps()
  const [innerOpen, setInnerOpen] = useState(defaultOpen)
  const open = disabled ? false : (openProp ?? innerOpen)
  const [confirming, setConfirming] = useState(false)
  const [triggerEl, setTriggerEl] = useState<Element | null>(null)
  const triggerElRef = useRef<Element | null>(null)
  const popupRef = useRef<HTMLDivElement | null>(null)
  const cancelBtnRef = useRef<HTMLButtonElement | HTMLAnchorElement | null>(null)
  const aliveRef = useRef(true)
  const confirmingRef = useRef(false)
  confirmingRef.current = confirming

  const setOpenState = useCallback(
    (next: boolean) => {
      if (openProp === undefined) setInnerOpen(next)
      onOpenChange?.(next)
    },
    [openProp, onOpenChange],
  )

  useEffect(() => {
    aliveRef.current = true
    return () => {
      aliveRef.current = false
      const el = popupRef.current
      if (el) returnFocusLater(triggerElRef.current, (active) => el.contains(active))
    }
  }, [])

  const updatePositionRef = useRef<() => void>(() => {})
  const { mounted, isOpen, isLeaving } = useOverlayPresence(open, popupRef, reducedMotion, {
    beforeEnter: () => updatePositionRef.current(),
  })
  const updatePosition = useFloatingPosition({
    active: mounted && !isLeaving,
    anchorEl: triggerEl,
    floatingRef: popupRef,
    placement,
    offset: 8,
    padding: 8,
  })
  updatePositionRef.current = updatePosition
  const zOffset = useOverlayZIndex(mounted)
  const tree = useFloatingTree(popupRef, open, mounted)

  // 打开后把焦点移到「取消」按钮上（回车不会误确认）
  useEffect(() => {
    if (!open) return
    const frame = requestAnimationFrame(() => {
      const btn = cancelBtnRef.current ?? popupRef.current?.querySelector<HTMLElement>('button')
      btn?.focus({ preventScroll: true })
    })
    return () => cancelAnimationFrame(frame)
  }, [open])

  // Esc 与外部点击关闭（确认异步进行期间不关闭）
  useEffect(() => {
    if (!open) return
    const onKeyDown = (e: globalThis.KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented || e.isComposing || e.keyCode === 229) return
      if (confirmingRef.current || tree.hasOpenChild()) return
      e.preventDefault()
      e.stopPropagation()
      setOpenState(false)
      focusTriggerNow(triggerElRef.current)
    }
    const onPointerDown = (e: PointerEvent) => {
      if (confirmingRef.current) return
      const target = e.target as Node | null
      if (!target) return
      if (tree.containsTarget(target)) return
      if (triggerElRef.current?.contains(target)) return
      setOpenState(false)
    }
    window.addEventListener('keydown', onKeyDown)
    document.addEventListener('pointerdown', onPointerDown, true)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      document.removeEventListener('pointerdown', onPointerDown, true)
    }
  }, [open, tree, setOpenState])

  const setTriggerNode = useCallback((node: unknown) => {
    const dom = toDomElement(node)
    triggerElRef.current = dom
    setTriggerEl((prev) => (prev === dom ? prev : dom))
  }, [])

  const handleTriggerClick = (e: MouseEvent<HTMLElement>) => {
    if (!triggerElRef.current && e.currentTarget instanceof Element) {
      triggerElRef.current = e.currentTarget
      setTriggerEl(e.currentTarget)
    }
    if (disabled || e.defaultPrevented || confirmingRef.current) return
    setOpenState(!open)
  }

  const handleCancel = () => {
    if (confirmingRef.current) return
    onCancel?.()
    setOpenState(false)
    focusTriggerNow(triggerElRef.current)
  }

  const handleConfirm = () => {
    if (confirmingRef.current) return
    const ret = onConfirm?.() as unknown
    if (ret && typeof (ret as PromiseLike<unknown>).then === 'function') {
      setConfirming(true)
      Promise.resolve(ret).then(
        () => {
          if (!aliveRef.current) return
          setConfirming(false)
          setOpenState(false)
          focusTriggerNow(triggerElRef.current)
        },
        (err) => {
          if (aliveRef.current) setConfirming(false)
          reportError(err)
        },
      )
    } else {
      setOpenState(false)
      focusTriggerNow(triggerElRef.current)
    }
  }

  const canAttach = isValidElement<PopupTriggerChildProps>(children) && children.type !== Fragment
  const childRef = canAttach ? children.props.ref : undefined
  const composedRef = useComposedRefs(setTriggerNode, childRef)

  let triggerNode: ReactNode = children
  if (canAttach) {
    const own = children.props
    triggerNode = cloneElement(children, {
      ref: composedRef,
      'aria-expanded': own['aria-expanded'] ?? open,
      'aria-controls': open ? popupId : own['aria-controls'],
      'aria-describedby': joinAriaIds(own['aria-describedby'], open ? popupId : undefined),
      'data-vl-popup-open': open ? '' : own['data-vl-popup-open'],
      onClick: (e: MouseEvent<HTMLElement>) => {
        own.onClick?.(e)
        handleTriggerClick(e)
      },
    })
  } else if (children !== undefined && children !== null && typeof children !== 'boolean') {
    triggerNode = (
      // biome-ignore lint/a11y/noStaticElementInteractions: 非单元素触发内容的包裹元素
      // biome-ignore lint/a11y/useKeyWithClickEvents: 仅用于包裹非元素触发内容
      <span
        ref={setTriggerNode}
        className={styles.triggerSpan}
        data-vl-popup-open={open ? '' : undefined}
        onClick={handleTriggerClick}
      >
        {children}
      </span>
    )
  }

  return (
    <TooltipSuppressedContext.Provider value={open}>
      {triggerNode}
      {mounted &&
        container &&
        createPortal(
          <ParentFloatingContext.Provider value={tree.registry}>
            <div
              ref={popupRef}
              id={popupId}
              role="tooltip"
              inert={isLeaving || undefined}
              className={styles.popover}
              style={{ zIndex: `calc(var(--vl-z-overlay) + ${zOffset})` }}
              data-vl-floating="popconfirm"
              data-vl-surface="floating"
              data-open={isOpen ? '' : undefined}
              data-leaving={isLeaving ? '' : undefined}
              data-testid={testId}
              {...scopeProps}
            >
              <div className={styles.popconfirmMessage}>
                <span className={styles.popconfirmIcon}>
                  <Glyph
                    icon={CircleAlert}
                    tone={okTone === 'danger' ? 'danger' : 'warning'}
                    size={16}
                  />
                </span>
                <div className={styles.popconfirmText}>
                  <div className={styles.popconfirmTitle}>{popupTooltips(title)}</div>
                  {description !== undefined && description !== null && description !== false && (
                    <div className={styles.popconfirmDescription}>{popupTooltips(description)}</div>
                  )}
                </div>
              </div>
              <div className={styles.popconfirmButtons}>
                <Button ref={cancelBtnRef} size="sm" disabled={confirming} onClick={handleCancel}>
                  {cancelText ?? t('confirm.cancel')}
                </Button>
                <Button
                  size="sm"
                  variant="primary"
                  tone={okTone}
                  loading={confirming}
                  onClick={handleConfirm}
                >
                  {okText ?? defaultOkText(t)}
                </Button>
              </div>
            </div>
          </ParentFloatingContext.Provider>,
          container,
        )}
    </TooltipSuppressedContext.Provider>
  )
}

// —— Popover ——

/** Popover 自有的属性。 */
interface PopoverOwnProps {
  /**
   * Title of the card.
   * @zh 卡片的标题。
   */
  readonly title?: ReactNode
  /**
   * Content of the card.
   * @zh 卡片的内容。
   */
  readonly content?: ReactNode
  /**
   * What opens the card: `hover`, `focus` or `click`. Use `click` for content that can be operated (a form,
   * buttons), and `['hover', 'focus']` for details that keyboard users should see too.
   * @zh 打开卡片的方式：`hover` 悬停、`focus` 聚焦、`click` 点击。内容可以操作（表单、按钮）时用 `click`；
   * 键盘用户也要能看到的详情用 `['hover', 'focus']`。
   * @default 'hover'
   */
  readonly trigger?: 'hover' | 'focus' | 'click' | readonly ('hover' | 'focus' | 'click')[]
  /**
   * Position of the card relative to the trigger.
   * @zh 卡片相对触发元素的位置。
   * @default 'top'
   */
  readonly placement?: PopoverPlacement
  /**
   * Whether the card is open (controlled).
   * @zh 卡片是否打开（受控）。
   */
  readonly open?: boolean
  /**
   * Whether the card is open at first (uncontrolled).
   * @zh 卡片最初是否打开（非受控）。
   * @default false
   */
  readonly defaultOpen?: boolean
  /**
   * Called when the card opens or closes.
   * @zh 卡片打开或关闭时调用。
   */
  readonly onOpenChange?: (open: boolean) => void
  /**
   * The trigger: one element that accepts events and a ref.
   * @zh 触发元素：一个能接收事件与 ref 的元素。
   */
  readonly children?: ReactNode
}

/**
 * Props of Popover.
 * @zh Popover 属性。
 */
export interface PopoverProps extends PopoverOwnProps {}

/**
 * Popover: a floating card next to its trigger with a title and richer content than a tooltip, such as details of
 * a person, a short form or a few actions. For a list of actions use Dropdown; for a confirmation use Popconfirm.
 *
 * **Interaction**: it fades in from the side of the trigger. Opened by click (`trigger="click"`), focus moves to
 * the first focusable element inside it, or to the card itself; `Esc` or clicking the trigger closes it, and focus
 * returns to the trigger (when it is closed by clicking elsewhere on the page, focus stays on the clicked element).
 * Popovers opened on hover or focus do not move focus.
 * @zh 气泡卡片：在触发元素旁浮出的卡片，带标题，内容比提示气泡丰富，如人员详情、简短的表单、几个操作。
 * 一组操作用 Dropdown，二次确认用 Popconfirm。
 *
 * **交互**：从触发元素一侧淡入。点击打开（`trigger="click"`）时焦点移到其中第一个可聚焦的元素上（没有就移到卡片本身）；
 * `Esc` 或再次点击触发元素关闭，焦点回到触发元素（在页面别处点击关闭时，焦点留在被点击的元素上）。悬停、聚焦打开的
 * 气泡卡片不移动焦点。
 * @category Feedback
 * @usage Details of a person or a file on hover, a short form next to a button, filters
 * @usageZh 悬停显示人员或文件的详情、按钮旁的简短表单、筛选条件
 */
export function Popover(props: PopoverProps): JSX.Element {
  const {
    title,
    content,
    trigger = 'hover',
    placement = 'top',
    open: openProp,
    defaultOpen = false,
    onOpenChange,
    children,
  } = props
  const popupId = useId()
  const reducedMotion = useReducedMotion()
  const container = useOverlayContainer()
  const scopeProps = usePortalScopeProps()
  const [innerOpen, setInnerOpen] = useState(defaultOpen)
  const open = openProp ?? innerOpen
  const [triggerEl, setTriggerEl] = useState<Element | null>(null)
  const triggerElRef = useRef<Element | null>(null)
  const popupRef = useRef<HTMLDivElement | null>(null)
  const hoverTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const closeReasonRef = useRef<'escape' | 'outside' | 'controlled'>('controlled')
  const wasOpenRef = useRef(open)

  const triggers = typeof trigger === 'string' ? [trigger] : trigger
  const hasClick = triggers.includes('click')
  const hasHover = triggers.includes('hover')
  const hasFocus = triggers.includes('focus')
  const moveFocus = !hasHover && !hasFocus

  const clearHoverTimer = useCallback(() => {
    if (hoverTimer.current !== undefined) {
      clearTimeout(hoverTimer.current)
      hoverTimer.current = undefined
    }
  }, [])
  useEffect(() => clearHoverTimer, [clearHoverTimer])

  const setOpenState = useCallback(
    (next: boolean, reason: 'escape' | 'outside' | 'controlled' = 'controlled') => {
      clearHoverTimer()
      if (!next) closeReasonRef.current = reason
      if (openProp === undefined) setInnerOpen(next)
      onOpenChange?.(next)
    },
    [clearHoverTimer, openProp, onOpenChange],
  )

  const updatePositionRef = useRef<() => void>(() => {})
  const { mounted, isOpen, isLeaving } = useOverlayPresence(open, popupRef, reducedMotion, {
    beforeEnter: () => updatePositionRef.current(),
  })
  const updatePosition = useFloatingPosition({
    active: mounted && !isLeaving,
    anchorEl: triggerEl,
    floatingRef: popupRef,
    placement,
    offset: 8,
    padding: 8,
  })
  updatePositionRef.current = updatePosition
  const zOffset = useOverlayZIndex(mounted)
  const tree = useFloatingTree(popupRef, open, mounted)

  // 点击打开的气泡卡片：移入焦点到第一个可聚焦元素（没有则移到卡片本身）；关闭后按原因决定是否还焦点
  useEffect(() => {
    const prev = wasOpenRef.current
    wasOpenRef.current = open
    if (open && !prev) {
      if (!moveFocus) return
      const frame = requestAnimationFrame(() => {
        const el = popupRef.current
        if (!el || el.contains(document.activeElement)) return
        const target = [...el.querySelectorAll<HTMLElement>(FOCUS_CANDIDATE)].find(isTabbable)
        if (target) target.focus({ preventScroll: true })
        else el.focus({ preventScroll: true })
      })
      return () => cancelAnimationFrame(frame)
    }
    if (prev && !open) {
      const reason = closeReasonRef.current
      closeReasonRef.current = 'controlled'
      if (!moveFocus || reason === 'outside' || reason === 'escape') return
      const el = popupRef.current
      return returnFocusLater(triggerElRef.current, (active) => Boolean(el?.contains(active)))
    }
  }, [open, moveFocus])

  useEffect(
    () => () => {
      if (!wasOpenRef.current || !moveFocus) return
      const el = popupRef.current
      returnFocusLater(triggerElRef.current, (active) => Boolean(el?.contains(active)))
    },
    [moveFocus],
  )

  // 打开期间监听 Esc 与外部点击（忽略嵌套子浮层内的点击与 Esc）
  useEffect(() => {
    if (!open) return
    const onKeyDown = (e: globalThis.KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented || e.isComposing || e.keyCode === 229) return
      if (tree.hasOpenChild()) return
      e.preventDefault()
      e.stopPropagation()
      setOpenState(false, 'escape')
      if (moveFocus) {
        const active = document.activeElement
        if (
          !active ||
          active === document.body ||
          popupRef.current?.contains(active) ||
          active === triggerElRef.current
        ) {
          focusTriggerNow(triggerElRef.current)
        }
      }
    }
    const onPointerDown = (e: PointerEvent) => {
      if (!hasClick) return
      const target = e.target as Node | null
      if (!target) return
      if (tree.containsTarget(target)) return
      if (triggerElRef.current?.contains(target)) return
      // 保留对仍封装 antd 的子选择器弹层（Select、DatePicker、ColorPicker）的识别
      if (
        target instanceof Element &&
        target.closest(
          '.ant-select-dropdown, .ant-picker-dropdown, .ant-cascader-dropdown, .ant-popover',
        )
      )
        return
      setOpenState(false, 'outside')
    }
    window.addEventListener('keydown', onKeyDown)
    document.addEventListener('pointerdown', onPointerDown, true)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      document.removeEventListener('pointerdown', onPointerDown, true)
    }
  }, [open, hasClick, moveFocus, setOpenState, tree])

  const setTriggerNode = useCallback((node: unknown) => {
    const dom = toDomElement(node)
    triggerElRef.current = dom
    setTriggerEl((prev) => (prev === dom ? prev : dom))
  }, [])

  const captureFromEvent = (target: EventTarget | null) => {
    if (!triggerElRef.current && target instanceof Element) {
      triggerElRef.current = target
      setTriggerEl(target)
    }
  }

  const scheduleHoverOpen = () => {
    clearHoverTimer()
    if (open) return
    hoverTimer.current = setTimeout(() => {
      hoverTimer.current = undefined
      setOpenState(true)
    }, HOVER_POPOVER_DELAY_MS)
  }

  const scheduleHoverClose = () => {
    clearHoverTimer()
    if (!open) return
    hoverTimer.current = setTimeout(() => {
      hoverTimer.current = undefined
      setOpenState(false, 'controlled')
    }, HOVER_POPOVER_DELAY_MS)
  }

  const handleClick = (e: MouseEvent<HTMLElement>) => {
    captureFromEvent(e.currentTarget)
    if (!hasClick || e.defaultPrevented) return
    setOpenState(!open, 'controlled')
  }

  const handleMouseEnter = (e: MouseEvent<HTMLElement>) => {
    captureFromEvent(e.currentTarget)
    if (!hasHover) return
    scheduleHoverOpen()
  }

  const handleMouseLeave = () => {
    if (!hasHover) return
    scheduleHoverClose()
  }

  const handleFocus = (e: FocusEvent<HTMLElement>) => {
    captureFromEvent(e.currentTarget)
    if (!hasFocus) return
    setOpenState(true)
  }

  const handleBlur = (e: FocusEvent<HTMLElement>) => {
    if (!hasFocus) return
    const next = e.relatedTarget as Node | null
    if (next && (triggerElRef.current?.contains(next) || tree.containsTarget(next))) return
    setOpenState(false, 'controlled')
  }

  const canAttach = isValidElement<PopupTriggerChildProps>(children) && children.type !== Fragment
  const childRef = canAttach ? children.props.ref : undefined
  const composedRef = useComposedRefs(setTriggerNode, childRef)

  let triggerNode: ReactNode = children
  if (canAttach) {
    const own = children.props
    triggerNode = cloneElement(children, {
      ref: composedRef,
      'aria-expanded': own['aria-expanded'] ?? (hasClick ? open : undefined),
      'aria-controls': open ? popupId : own['aria-controls'],
      'aria-describedby': joinAriaIds(own['aria-describedby'], open ? popupId : undefined),
      'data-vl-popup-open': open ? '' : own['data-vl-popup-open'],
      onClick: (e: MouseEvent<HTMLElement>) => {
        own.onClick?.(e)
        handleClick(e)
      },
      onMouseEnter: (e: MouseEvent<HTMLElement>) => {
        own.onMouseEnter?.(e)
        handleMouseEnter(e)
      },
      onMouseLeave: (e: MouseEvent<HTMLElement>) => {
        own.onMouseLeave?.(e)
        handleMouseLeave()
      },
      onFocus: (e: FocusEvent<HTMLElement>) => {
        own.onFocus?.(e)
        handleFocus(e)
      },
      onBlur: (e: FocusEvent<HTMLElement>) => {
        own.onBlur?.(e)
        handleBlur(e)
      },
    })
  } else if (children !== undefined && children !== null && typeof children !== 'boolean') {
    triggerNode = (
      // biome-ignore lint/a11y/noStaticElementInteractions: 非单元素触发内容的包裹元素
      // biome-ignore lint/a11y/useKeyWithClickEvents: 仅用于包裹非元素触发内容
      <span
        ref={setTriggerNode}
        className={styles.triggerSpan}
        data-vl-popup-open={open ? '' : undefined}
        onClick={handleClick}
        onMouseEnter={handleMouseEnter}
        onMouseLeave={handleMouseLeave}
        onFocus={handleFocus}
        onBlur={handleBlur}
      >
        {children}
      </span>
    )
  }

  const hasTitle = title !== undefined && title !== null && title !== false
  const hasContent = content !== undefined && content !== null && content !== false

  return (
    <TooltipSuppressedContext.Provider value={open}>
      {triggerNode}
      {mounted &&
        container &&
        createPortal(
          <ParentFloatingContext.Provider value={tree.registry}>
            <div
              ref={popupRef}
              id={popupId}
              role="tooltip"
              tabIndex={moveFocus ? -1 : undefined}
              inert={isLeaving || undefined}
              className={styles.popover}
              style={{ zIndex: `calc(var(--vl-z-overlay) + ${zOffset})` }}
              data-vl-floating="popover"
              data-vl-surface="floating"
              data-open={isOpen ? '' : undefined}
              data-leaving={isLeaving ? '' : undefined}
              onMouseEnter={hasHover ? clearHoverTimer : undefined}
              onMouseLeave={hasHover ? scheduleHoverClose : undefined}
              onBlur={
                hasFocus
                  ? (e) => {
                      const next = e.relatedTarget as Node | null
                      if (
                        next &&
                        (triggerElRef.current?.contains(next) || tree.containsTarget(next))
                      )
                        return
                      setOpenState(false, 'controlled')
                    }
                  : undefined
              }
              {...scopeProps}
            >
              {hasTitle && <div className={styles.popoverTitle}>{popupTooltips(title)}</div>}
              {hasContent && <div className={styles.popoverContent}>{popupBody(content)}</div>}
            </div>
          </ParentFloatingContext.Provider>,
          container,
        )}
    </TooltipSuppressedContext.Provider>
  )
}
