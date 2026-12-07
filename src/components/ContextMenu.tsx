/**
 * 右键菜单：包住任意内容，右键、`Shift+F10` 或菜单键在指针处（键盘打开时在聚焦元素处）弹出菜单。
 *
 * 直接复用原生浮层菜单（FloatingMenu）与虚拟坐标锚点（pointRect），不再额外创建 body 上的隐藏锚点元素或重挂 Dropdown。
 * 焦点：打开时记下当前焦点，关闭后（Esc、执行菜单项）还回去；在页面别处点击关闭时焦点留在被点击的元素上。
 */
import type { KeyboardEvent, MouseEvent, ReactNode } from 'react'
import { useCallback, useEffect, useRef, useState } from 'react'
import styles from './context-menu.module.css'
import type { IconComponent } from './glyph.tsx'
import type { IconName } from './iconNames.ts'
import { isTypingTarget } from './keys.ts'
import type { BaseProps } from './layout.tsx'
import { FloatingMenu, returnFocusLater } from './overlays.tsx'
import type { VirtualRect } from './position.ts'
import { pointRect } from './position.ts'

/**
 * An action in a ContextMenu.
 * @zh ContextMenu 的一个菜单项。
 */
export interface ContextMenuAction {
  /** Unique key, passed to `onSelect`. @zh 唯一键，传给 `onSelect`。 */
  readonly key: string
  /** Text of the item. @zh 菜单项文字。 */
  readonly label: ReactNode
  /**
   * Icon before the text: a name, or an icon component such as Lucide's `Copy`.
   * @zh 文字前的图标：图标名，或 Lucide 的 `Copy` 这样的图标组件。
   */
  readonly icon?: IconName | IconComponent
  /** Destructive action, shown in the danger color. @zh 危险操作，用危险色显示。 */
  readonly danger?: boolean
  /** Disabled: shown but cannot be chosen. @zh 禁用：显示但不能选择。 */
  readonly disabled?: boolean
  /**
   * Shortcut hint shown at the end of the item with Kbd, such as `'mod+c'`. Only a hint: register the shortcut
   * itself with useHotkeys.
   * @zh 显示在菜单项末尾的快捷键提示（用 Kbd 显示），如 `'mod+c'`。只是提示：快捷键本身用 useHotkeys 注册。
   */
  readonly shortcut?: string | readonly string[]
  /** Called when the item is chosen. @zh 选择该项时调用。 */
  readonly onClick?: () => void
}

/**
 * A divider between groups of ContextMenu items.
 * @zh ContextMenu 菜单项之间的分隔线。
 */
export interface ContextMenuDivider {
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
 * An item of a ContextMenu: an action or a divider.
 * @zh ContextMenu 的菜单项：操作或分隔线。
 */
export type ContextMenuItem = ContextMenuAction | ContextMenuDivider

/**
 * Props of ContextMenu.
 * @zh ContextMenu 属性。
 */
export interface ContextMenuProps extends Pick<BaseProps, 'testId'> {
  /**
   * Menu items: actions (`key`, `label`, `icon`, `danger`, `disabled`, `shortcut`, `onClick`) and dividers
   * (`{ type: 'divider' }`). With no items, the browser's own menu is shown.
   * @zh 菜单项：操作（`key`、`label`、`icon`、`danger`、`disabled`、`shortcut`、`onClick`）与分隔线
   * （`{ type: 'divider' }`）。没有菜单项时显示浏览器自己的菜单。
   */
  readonly items: readonly ContextMenuItem[]
  /**
   * The content that has the menu: a list row, a file, an image, a message. For keyboard users, the content (or
   * an element inside it) must be focusable.
   * @zh 带菜单的内容：列表行、文件、图片、消息。键盘用户要能打开菜单，内容（或其中的元素）必须可以聚焦。
   */
  readonly children: ReactNode
  /**
   * Keys of the items shown as selected, such as the current view mode.
   * @zh 显示为选中的菜单项的 key，如当前视图模式。
   */
  readonly selectedKeys?: readonly string[]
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
   * Called with the key of the chosen item, after its `onClick`.
   * @zh 选择菜单项后调用（在该项的 `onClick` 之后），参数是菜单项的 key。
   */
  readonly onSelect?: (key: string) => void
  /**
   * Called when the menu opens or closes.
   * @zh 菜单打开或关闭时调用。
   */
  readonly onOpenChange?: (open: boolean) => void
  /**
   * Disables the menu: right click shows the browser's own menu.
   * @zh 禁用：右键时显示浏览器自己的菜单。
   */
  readonly disabled?: boolean
}

const isDivider = (item: ContextMenuItem): item is ContextMenuDivider =>
  'type' in item && item.type === 'divider'

/** 键盘打开菜单的按键：`Shift+F10` 与菜单键（ContextMenu）。 */
const isMenuKey = (e: KeyboardEvent) =>
  e.key === 'ContextMenu' ||
  (e.key === 'F10' && e.shiftKey && !e.ctrlKey && !e.altKey && !e.metaKey)

/**
 * 键盘打开后，浏览器可能紧接着再发一次 contextmenu（如 Windows 上菜单键在松开时才发），这段时间内的 contextmenu
 * 只拦下、不再移动菜单。
 */
const KEYBOARD_ECHO_MS = 500

/** 模块级打开序号与当前打开的右键菜单：右键另一个目标打开新菜单时，先关掉旧菜单且旧菜单不抢回焦点。 */
let openGeneration = 0
let activeMenu: { readonly close: () => void } | null = null

/**
 * A context menu: wraps any content and opens a menu of actions on right click, `Shift+F10` or the menu key, at
 * the pointer or next to the focused element. The menu is the Dropdown menu of the library.
 *
 * **Interaction**: right click opens the menu at the pointer; `Shift+F10` or the menu key opens it below the
 * focused element. Focus moves into the menu: `↑` / `↓` move between items (skipping disabled items and
 * dividers), `Enter` runs one and `Esc` closes the menu; after closing, focus returns to the element that was
 * focused before. Clicking elsewhere closes it and leaves focus on the clicked element. Inside text fields the
 * browser's own menu (copy, paste) is kept. Shortcut hints are shown with Kbd.
 * @zh 右键菜单：包住任意内容，右键、`Shift+F10` 或菜单键时在指针处或聚焦元素旁弹出操作菜单。菜单就是组件库的 Dropdown 菜单。
 *
 * **交互**：右键在指针处打开；`Shift+F10` 或菜单键在聚焦元素下方打开。焦点进入菜单：`↑` / `↓` 在菜单项之间移动
 * （跳过禁用项与分隔线），`Enter` 执行，`Esc` 关闭；关闭后焦点回到打开前的元素。在别处点击时关闭，焦点留在被点击的元素上。
 * 在文字输入框中保留浏览器自己的菜单（复制、粘贴）。快捷键提示用 Kbd 显示。
 * @category Basic
 * @usage Actions on list rows, files, images and messages, in the habits of desktop applications
 * @usageZh 列表行、文件、图片、消息上的操作，符合桌面应用习惯
 */
export function ContextMenu(props: ContextMenuProps) {
  const {
    items,
    selectedKeys,
    open: openProp,
    defaultOpen = false,
    onSelect,
    onOpenChange,
    disabled,
  } = props
  const [innerOpen, setInnerOpen] = useState(defaultOpen)
  const [anchor, setAnchor] = useState<VirtualRect | null>(null)
  const [fallbackAnchor, setFallbackAnchor] = useState<Element | null>(null)
  const isControlled = openProp !== undefined
  const active = !disabled && items.some((i) => !isDivider(i))
  const open = active && (isControlled ? openProp : innerOpen)
  const openRef = useRef(open)
  openRef.current = open
  const openedGen = useRef(0)
  const opener = useRef<Element | null>(null)
  const popupRef = useRef<HTMLDivElement | null>(null)
  const keyboardAt = useRef(Number.NEGATIVE_INFINITY)
  const selfHandleRef = useRef<{ readonly close: () => void } | null>(null)

  const setAreaNode = useCallback((node: HTMLDivElement | null) => {
    const child = node?.firstElementChild ?? null
    setFallbackAnchor((prev) => (prev === child ? prev : child))
  }, [])

  const close = useCallback(
    (reason: 'escape' | 'select' | 'outside' | 'tab' | 'other' = 'other') => {
      if (!openRef.current) return
      if (!isControlled) openRef.current = false
      if (activeMenu === selfHandleRef.current) activeMenu = null
      const gen = openedGen.current
      const prev = opener.current
      opener.current = null
      if (!isControlled) setInnerOpen(false)
      onOpenChange?.(false)
      if (reason === 'outside' || reason === 'tab') return
      if (openGeneration !== gen || !(prev instanceof HTMLElement) || prev === document.body) return
      if (reason === 'escape' || reason === 'select') {
        if (prev.isConnected) prev.focus({ preventScroll: true })
        return
      }
      const el = popupRef.current
      returnFocusLater(prev, (current) =>
        Boolean(el?.contains(current) || current.closest('[data-vl-floating="context-menu"]')),
      )
    },
    [isControlled, onOpenChange],
  )

  selfHandleRef.current = { close: () => close('outside') }

  const show = useCallback(
    (x: number, y: number) => {
      openGeneration += 1
      openedGen.current = openGeneration
      if (activeMenu && activeMenu !== selfHandleRef.current) activeMenu.close()
      activeMenu = selfHandleRef.current
      // 菜单开着时在别处再次右键：焦点可能还在旧菜单里，仍然记住最初的元素
      const focused = document.activeElement
      if (!focused?.closest('[data-vl-floating="context-menu"]')) opener.current = focused
      setAnchor(pointRect(x, y))
      const wasOpen = openRef.current
      if (!isControlled) {
        openRef.current = true
        setInnerOpen(true)
      }
      if (!wasOpen) onOpenChange?.(true)
    },
    [isControlled, onOpenChange],
  )

  // 卸载时或受控关闭时清理模块级引用
  useEffect(() => {
    if (!open && activeMenu === selfHandleRef.current) activeMenu = null
  }, [open])

  useEffect(
    () => () => {
      if (activeMenu === selfHandleRef.current) activeMenu = null
    },
    [],
  )

  // 禁用或有效菜单项清空时自动关闭已打开的非受控菜单
  useEffect(() => {
    if (!active && !isControlled && innerOpen) {
      setInnerOpen(false)
      onOpenChange?.(false)
    }
  }, [active, isControlled, innerOpen, onOpenChange])

  // 页面滚动或窗口失焦时关闭菜单（菜单内部自身滚动不关闭）
  useEffect(() => {
    if (!open) return
    const onScroll = (e: Event) => {
      const target = e.target
      if (target instanceof Element && target.closest('[data-vl-floating="context-menu"]')) return
      close('other')
    }
    const onWindowBlur = () => close('other')
    window.addEventListener('scroll', onScroll, true)
    window.addEventListener('blur', onWindowBlur)
    return () => {
      window.removeEventListener('scroll', onScroll, true)
      window.removeEventListener('blur', onWindowBlur)
    }
  }, [open, close])

  const clampAnchor = (x: number, y: number) =>
    [
      Math.min(Math.max(0, x), window.innerWidth),
      Math.min(Math.max(0, y), window.innerHeight),
    ] as const

  const onContextMenu = (e: MouseEvent<HTMLDivElement>) => {
    // 门户中的合成事件沿 React 树冒泡到此：只处理实际位于触发区域 DOM 子树内的事件
    if (!(e.target instanceof Node) || !e.currentTarget.contains(e.target)) return
    if (!active || isTypingTarget(e.target)) return
    e.preventDefault()
    // 嵌套的右键菜单：最里面的处理，外层不再打开
    e.stopPropagation()
    if (Date.now() - keyboardAt.current < KEYBOARD_ECHO_MS) return
    // 键盘触发的 contextmenu 在有些浏览器中坐标为 (0, 0)：改用目标元素的位置
    if (e.clientX === 0 && e.clientY === 0 && e.target instanceof Element) {
      const r = e.target.getBoundingClientRect()
      show(...clampAnchor(r.left, r.bottom))
    } else show(e.clientX, e.clientY)
  }

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (!(e.target instanceof Node) || !e.currentTarget.contains(e.target)) return
    if (!active || !isMenuKey(e) || isTypingTarget(e.target)) return
    e.preventDefault()
    e.stopPropagation()
    keyboardAt.current = Date.now()
    const target = e.target instanceof Element ? e.target : e.currentTarget
    const r = target.getBoundingClientRect()
    show(...clampAnchor(r.left, r.bottom))
  }

  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: 只是转发内容上的右键与 Shift+F10，可聚焦、可操作的是其中的内容
    <div
      ref={setAreaNode}
      className={styles.area}
      data-testid={props.testId}
      onContextMenu={onContextMenu}
      onKeyDown={onKeyDown}
    >
      {props.children}
      <FloatingMenu
        kind="context-menu"
        open={open}
        items={items}
        selectedKeys={selectedKeys}
        anchorEl={anchor ? null : fallbackAnchor}
        virtualRect={anchor}
        placement="bottomLeft"
        offset={0}
        padding={4}
        autoFocus
        resetActiveOnOpen
        popupRef={popupRef}
        onSelect={(key) => {
          const item = items.find((x): x is ContextMenuAction => !isDivider(x) && x.key === key)
          close('select')
          item?.onClick?.()
          onSelect?.(key)
        }}
        onClose={(reason) => close(reason)}
      />
    </div>
  )
}
