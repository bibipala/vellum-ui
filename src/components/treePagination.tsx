/**
 * 树与分页组件（仍以 antd 作为内部实现）：从 display.tsx 拆出，使原生展示组件不引入 antd。
 * 对外的属性与数据类型由本库声明（ADR 0021），外观由令牌统一定义。
 */
import type { TreeDataNode as AntTreeDataNode } from 'antd'
import { Pagination as AntPagination, Tree as AntTree } from 'antd'
import type { ReactNode } from 'react'
import { useMemo } from 'react'
import type { ControlSize } from './basic.tsx'
import { treeSwitcherIcon } from './display.tsx'
import { toAntSize } from './internal.ts'

// —— Tree ——

/**
 * A node of a Tree.
 * @zh 树节点。
 */
export interface TreeDataNode {
  /**
   * Unique key of the node in the whole tree.
   * @zh 节点在整棵树中的唯一键。
   */
  readonly key: string
  /**
   * Content of the node.
   * @zh 节点的内容。
   */
  readonly title: ReactNode
  /**
   * Child nodes.
   * @zh 子节点。
   */
  readonly children?: readonly TreeDataNode[]
  /**
   * Disabled: shown but cannot be selected, checked or dragged.
   * @zh 禁用：显示但不能选择、勾选或拖动。
   */
  readonly disabled?: boolean
}

/**
 * What happened when a node was dropped onto another node in a draggable Tree.
 * @zh 可拖动的 Tree 中，一个节点被放到另一个节点上时的情况。
 */
export interface TreeDropInfo<T extends TreeDataNode = TreeDataNode> {
  /**
   * The dragged node.
   * @zh 被拖动的节点。
   */
  readonly node: T
  /**
   * The node it was dropped on.
   * @zh 放到的目标节点。
   */
  readonly target: T
  /**
   * Where it was dropped: `inside` the target (as a child), or in the gap `before` / `after` it (as a sibling).
   * @zh 放到的位置：`inside` 目标之内（成为子节点），或者目标之前 `before`、之后 `after` 的缝隙中（成为同级）。
   */
  readonly position: 'before' | 'inside' | 'after'
}

/** Tree 自有的属性。 */
interface TreeOwnProps<T extends TreeDataNode> {
  /**
   * The nodes: `key`, `title`, `children` and `disabled`. Nodes may carry other fields; callbacks such as `onDrop`
   * receive the original objects.
   * @zh 节点：`key`、`title`、`children` 与 `disabled`。节点上可以带其他字段，`onDrop` 等回调收到的是原来的对象。
   */
  readonly items: readonly T[]
  /**
   * Expands all nodes at first.
   * @zh 最初展开全部节点。
   */
  readonly defaultExpandAll?: boolean
  /**
   * Keys of the nodes expanded at first (uncontrolled).
   * @zh 最初展开的节点的 key（非受控）。
   */
  readonly defaultExpandedKeys?: readonly string[]
  /**
   * Keys of the expanded nodes (controlled).
   * @zh 展开的节点的 key（受控）。
   */
  readonly expandedKeys?: readonly string[]
  /**
   * Called with the keys of the expanded nodes when a node is expanded or collapsed.
   * @zh 展开或收起节点时调用，参数是展开的节点的 key。
   */
  readonly onExpand?: (keys: string[]) => void
  /**
   * Keys of the selected nodes (controlled).
   * @zh 选中的节点的 key（受控）。
   */
  readonly selectedKeys?: readonly string[]
  /**
   * Keys of the nodes selected at first (uncontrolled).
   * @zh 最初选中的节点的 key（非受控）。
   */
  readonly defaultSelectedKeys?: readonly string[]
  /**
   * Called with the keys of the selected nodes when a node is selected or unselected.
   * @zh 选择或取消选择节点时调用，参数是选中的节点的 key。
   */
  readonly onSelect?: (keys: string[]) => void
  /**
   * Shows a checkbox before each node, for checking several nodes (such as a permission tree).
   * @zh 每个节点前显示复选框，用于勾选多个节点（如权限树）。
   */
  readonly checkable?: boolean
  /**
   * Keys of the checked nodes (controlled); only with `checkable`.
   * @zh 勾选的节点的 key（受控）；只在 `checkable` 时有效。
   */
  readonly checkedKeys?: readonly string[]
  /**
   * Keys of the nodes checked at first (uncontrolled); only with `checkable`.
   * @zh 最初勾选的节点的 key（非受控）；只在 `checkable` 时有效。
   */
  readonly defaultCheckedKeys?: readonly string[]
  /**
   * Called with the keys of the checked nodes when a checkbox changes.
   * @zh 勾选变化时调用，参数是勾选的节点的 key。
   */
  readonly onCheck?: (keys: string[]) => void
  /**
   * Nodes fill the width of the tree, so the whole row can be clicked.
   * @zh 节点占满树的宽度，整行都可以点击。
   */
  readonly blockNode?: boolean
  /**
   * Nodes can be dragged to another place in the tree; handle the result in `onDrop`.
   * @zh 节点可以拖到树中的其他位置，在 `onDrop` 中处理结果。
   */
  readonly draggable?: boolean
  /**
   * Called when a dragged node is dropped. The tree does not move the node itself: update `items`.
   * @zh 拖动的节点放下时调用。树不会自己移动节点：请更新 `items`。
   */
  readonly onDrop?: (info: TreeDropInfo<T>) => void
  /**
   * Test hook, rendered as `data-testid` on the tree.
   * @zh 测试定位，输出为树的 `data-testid`。
   */
  readonly testId?: string
}

/**
 * Props of Tree.
 * @zh Tree 属性。
 */
export interface TreeProps<T extends TreeDataNode = TreeDataNode> extends TreeOwnProps<T> {}

/** 本库的节点换成 antd 的节点（只带列出的字段），同时按 key 记下原来的节点，回调中还给调用方。 */
function toAntNodes<T extends TreeDataNode>(nodes: readonly T[], byKey: Map<string, T>) {
  const walk = (list: readonly TreeDataNode[]): AntTreeDataNode[] =>
    list.map((n) => {
      byKey.set(n.key, n as T)
      return {
        key: n.key,
        title: n.title,
        disabled: n.disabled,
        children: n.children ? walk(n.children) : undefined,
      }
    })
  return walk(nodes)
}

const keyList = (keys: readonly (string | number | bigint)[]) => keys.map(String)

/**
 * 给出了的 key 列表（复制为 antd 要的可变数组）。没给出的不能以 undefined 传下去：rc-tree 按「属性是否存在」判断
 * 受控，`expandedKeys={undefined}` 会让树再也展开不了。
 */
function keyProps(props: Readonly<Record<string, readonly string[] | undefined>>) {
  const out: Record<string, string[]> = {}
  for (const [name, keys] of Object.entries(props)) if (keys) out[name] = [...keys]
  return out
}

/**
 * A tree that shows hierarchical data, with expanding, selecting, checking and drag-to-reorder. Arrow keys move
 * between nodes (WAI-ARIA).
 * @zh 树：展示层级数据，支持展开、选择、勾选与拖动排序。方向键在节点间移动（WAI-ARIA）。
 * @category Data
 * @usage Team hierarchies, folder trees, permission trees
 * @usageZh 团队层级、文件夹树、权限树
 */
export function Tree<T extends TreeDataNode = TreeDataNode>(props: TreeProps<T>) {
  const { items, onExpand, onSelect, onCheck, onDrop, draggable, testId } = props
  const [antData, byKey] = useMemo(() => {
    const map = new Map<string, T>()
    return [toAntNodes(items, map), map] as const
  }, [items])
  return (
    <AntTree
      treeData={antData}
      {...keyProps({
        expandedKeys: props.expandedKeys,
        defaultExpandedKeys: props.defaultExpandedKeys,
        selectedKeys: props.selectedKeys,
        defaultSelectedKeys: props.defaultSelectedKeys,
        checkedKeys: props.checkedKeys,
        defaultCheckedKeys: props.defaultCheckedKeys,
      })}
      defaultExpandAll={props.defaultExpandAll}
      switcherIcon={treeSwitcherIcon}
      checkable={props.checkable}
      blockNode={props.blockNode}
      // 不显示 antd 的拖动手柄图标（不是本库的图标），整个节点都可以拖动
      draggable={draggable ? { icon: false } : false}
      onExpand={onExpand && ((keys) => onExpand(keyList(keys)))}
      onSelect={onSelect && ((keys) => onSelect(keyList(keys)))}
      onCheck={
        onCheck &&
        ((checked) => onCheck(keyList(Array.isArray(checked) ? checked : checked.checked)))
      }
      onDrop={
        onDrop &&
        ((info) => {
          const node = byKey.get(String(info.dragNode.key))
          const target = byKey.get(String(info.node.key))
          if (!node || !target) return
          // antd 的 dropPosition 是放下位置在同级中的序号，减去目标自己的序号得到 -1（之前）、0、1（之后）
          const offset = info.dropPosition - Number(info.node.pos.split('-').at(-1))
          const position = !info.dropToGap ? 'inside' : offset < 0 ? 'before' : 'after'
          onDrop({ node, target, position })
        })
      }
      {...(testId === undefined ? {} : { 'data-testid': testId })}
    />
  )
}

// —— Pagination ——

/** Pagination 自有的属性。 */
interface PaginationOwnProps {
  /**
   * Total number of items.
   * @zh 数据的总条数。
   */
  readonly total: number
  /**
   * Current page, starting at 1 (controlled).
   * @zh 当前页，从 1 开始（受控）。
   */
  readonly current?: number
  /**
   * Page shown at first (uncontrolled).
   * @zh 最初显示的页（非受控）。
   * @default 1
   */
  readonly defaultCurrent?: number
  /**
   * Number of items per page (controlled).
   * @zh 每页的条数（受控）。
   */
  readonly pageSize?: number
  /**
   * Initial number of items per page (uncontrolled).
   * @zh 最初的每页条数（非受控）。
   * @default 10
   */
  readonly defaultPageSize?: number
  /**
   * Page sizes offered in the page size selector, such as `[10, 20, 50, 100]`.
   * @zh 每页条数选择器提供的选项，如 `[10, 20, 50, 100]`。
   */
  readonly pageSizeOptions?: readonly number[]
  /**
   * Called with the new page and page size when the page or the page size changes.
   * @zh 翻页或改变每页条数时调用，参数是新的页码与每页条数。
   */
  readonly onChange?: (page: number, pageSize: number) => void
  /**
   * Shows the page size selector. By default it is shown when `total` is more than 50.
   * @zh 显示每页条数的选择器。默认在 `total` 超过 50 时显示。
   */
  readonly showSizeChanger?: boolean
  /**
   * Hides pagination when there is only one page.
   * @zh 只有一页时隐藏分页器。
   * @default false
   */
  readonly hideOnSinglePage?: boolean
  /**
   * Disables all page buttons and controls.
   * @zh 禁用全部翻页按钮与控件。
   * @default false
   */
  readonly disabled?: boolean
  /**
   * Text before the page numbers, built from the total number of items, such as "128 items".
   * @zh 页码前的文字，由总条数生成，如「共 128 条」。
   */
  readonly showTotal?: (total: number) => ReactNode
  /**
   * Size: `sm` under tables and in panels.
   * @zh 尺寸：`sm` 用于表格下方与面板中。
   * @default 'md'
   */
  readonly size?: ControlSize
  /**
   * Test id, rendered as `data-testid`.
   * @zh 测试定位，输出为 `data-testid`。
   */
  readonly testId?: string
}

/**
 * Props of Pagination.
 * @zh Pagination 属性。
 */
export interface PaginationProps extends PaginationOwnProps {}

/**
 * Pagination moves between pages of data. Under a DataTable, put it in the `footer` of the table. When changing
 * pages, keep the old data until the new data arrives so that the content does not flicker.
 *
 * **Interaction**: the current page has a subtle accent background with accent text and no border; other pages
 * add the state layer on hover and press; `Tab` focuses the page numbers one by one and shows the focus ring, and
 * `Enter` goes to the focused page.
 * @zh 分页：在多页数据之间跳转。用在 DataTable 下方时放进表格的 `footer`。
 * 翻页时保留旧数据直到新数据到达，避免内容闪烁。
 *
 * **交互**：当前页为强调色浅底配强调色文字、不描边；其他页悬停、按下叠加状态层；`Tab` 逐个聚焦页码并显示焦点环，
 * `Enter` 翻页。
 * @category Data
 * @usage Pagination of lists that are not tables, such as card lists and search results
 * @usageZh 卡片列表、搜索结果等非表格列表的分页
 */
export function Pagination(props: PaginationProps) {
  const { showTotal, size, pageSizeOptions, testId, ...rest } = props
  return (
    <AntPagination
      {...rest}
      size={toAntSize(size)}
      pageSizeOptions={pageSizeOptions ? [...pageSizeOptions] : undefined}
      showTotal={showTotal && ((total) => showTotal(total))}
      {...(testId === undefined ? {} : { 'data-testid': testId })}
    />
  )
}
