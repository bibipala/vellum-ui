/**
 * DataTable 的纯逻辑：列状态与显示顺序、在分组内移动、保存格式（忽略已经不存在的列、新增的列按默认显示）、
 * 排序的循环与本地稳定排序、列宽的范围与固定列的偏移。
 */
import { describe, expect, it } from 'vitest'
import {
  type ColumnState,
  canMove,
  clampWidth,
  type DataTableColumnState,
  DEFAULT_COLUMN_WIDTH,
  EMPTY_COLUMN_STATE,
  FLEX_MIN_WIDTH,
  fromPublicColumnState,
  isHidden,
  layoutColumns,
  type ModelColumn,
  moveColumn,
  nextSort,
  orderedColumns,
  parseStoredState,
  resolveOrder,
  serializeState,
  sortRows,
  toPublicColumnState,
  visibleColumns,
} from '../src/components/data-table/model.ts'

const cols: ModelColumn[] = [
  { key: 'name', hideable: false, width: 240 },
  { key: 'owner' },
  { key: 'status', defaultHidden: true },
  { key: 'size', width: 96, minWidth: 64, maxWidth: 200 },
  { key: 'actions', pin: 'end', width: 120 },
]
const keys = (list: readonly ModelColumn[]) => list.map((c) => c.key)
const state = (s: Partial<ColumnState>): ColumnState => ({ ...EMPTY_COLUMN_STATE, ...s })

describe('列的顺序', () => {
  it('没有保存的顺序时按列定义；固定到结尾的列排在最后', () => {
    expect(keys(orderedColumns(cols, EMPTY_COLUMN_STATE))).toEqual([
      'name',
      'owner',
      'status',
      'size',
      'actions',
    ])
    const pinned = state({ pin: { size: 'start', actions: null } })
    expect(keys(orderedColumns(cols, pinned))).toEqual([
      'size',
      'name',
      'owner',
      'status',
      'actions',
    ])
  })

  it('保存的顺序：丢掉已经不存在的列与重复项；新增的列放在列定义中它前面那一列之后', () => {
    const defaults = ['a', 'b', 'c', 'd']
    expect(resolveOrder(defaults, ['d', 'gone', 'c', 'a', 'b', 'a'])).toEqual(['d', 'c', 'a', 'b'])
    // b、d 是新增的：b 跟在 a 后面，d 跟在 c 后面
    expect(resolveOrder(defaults, ['c', 'a'])).toEqual(['c', 'd', 'a', 'b'])
    // 第一列是新增的：放在最前
    expect(resolveOrder(defaults, ['b', 'c', 'd'])).toEqual(['a', 'b', 'c', 'd'])
    expect(resolveOrder(defaults, [])).toEqual(defaults)
  })

  it('在同一个固定分组内上移 / 下移；分组的边上不能再移', () => {
    const moved = moveColumn(cols, EMPTY_COLUMN_STATE, 'owner', -1)
    expect(moved && keys(orderedColumns(cols, moved))).toEqual([
      'owner',
      'name',
      'status',
      'size',
      'actions',
    ])
    // size 是普通列中的最后一个，下面是固定到结尾的 actions：不能下移
    expect(canMove(cols, EMPTY_COLUMN_STATE, 'size', 1)).toBe(false)
    expect(canMove(cols, EMPTY_COLUMN_STATE, 'actions', -1)).toBe(false)
    expect(canMove(cols, EMPTY_COLUMN_STATE, 'name', -1)).toBe(false)
    // 固定到开头的分组内部
    const two = state({ pin: { name: 'start', size: 'start' } })
    expect(keys(orderedColumns(cols, two)).slice(0, 2)).toEqual(['name', 'size'])
    const swapped = moveColumn(cols, two, 'size', -1)
    expect(swapped && keys(orderedColumns(cols, swapped)).slice(0, 2)).toEqual(['size', 'name'])
    // 分组内的最后一列（下面是普通列 owner）不能下移，第一列不能上移
    expect(canMove(cols, two, 'name', 1)).toBe(true)
    expect(canMove(cols, two, 'size', 1)).toBe(false)
    expect(canMove(cols, two, 'name', -1)).toBe(false)
  })
})

describe('显示与隐藏', () => {
  it('defaultHidden 默认隐藏；hideable: false 的列始终显示，即使保存的数据说隐藏', () => {
    expect(isHidden(cols[2] as ModelColumn, EMPTY_COLUMN_STATE)).toBe(true)
    expect(isHidden(cols[2] as ModelColumn, state({ hidden: { status: false } }))).toBe(false)
    expect(isHidden(cols[0] as ModelColumn, state({ hidden: { name: true } }))).toBe(false)
    expect(isHidden(cols[1] as ModelColumn, state({ hidden: { owner: true } }))).toBe(true)
  })
  it('所有列都处于隐藏状态（如全部 defaultHidden 或旧存储偏移）时至少保留一列可见', () => {
    const allDefaultHidden: ModelColumn[] = [
      { key: 'a', defaultHidden: true },
      { key: 'b', defaultHidden: true },
    ]
    expect(keys(visibleColumns(allDefaultHidden, EMPTY_COLUMN_STATE))).toEqual(['a'])
    expect(
      keys(visibleColumns([{ key: 'a' }, { key: 'b' }], state({ hidden: { a: true, b: true } }))),
    ).toEqual(['a'])
    expect(visibleColumns([], EMPTY_COLUMN_STATE)).toEqual([])
  })
})

describe('保存到本机的格式', () => {
  it('来回转换；保留暂不存在的已存列偏好；没有调整时为 null', () => {
    expect(serializeState(cols, EMPTY_COLUMN_STATE)).toBeNull()
    const s = state({
      order: ['owner', 'name', 'status', 'size', 'actions', 'gone'],
      hidden: { owner: true, gone: true },
      pin: { size: 'start', actions: null },
      width: { name: 300, gone: 99 },
    })
    const raw = serializeState(cols, s)
    expect(raw).not.toBeNull()
    const back = parseStoredState(raw)
    expect(back).toEqual({
      order: ['owner', 'name', 'status', 'size', 'actions', 'gone'],
      hidden: { owner: true, gone: true },
      pin: { size: 'start', actions: null },
      width: { name: 300, gone: 99 },
    })
  })

  it('格式不对、版本不同时视为没有保存；单个字段不合法时只丢掉那个字段', () => {
    expect(parseStoredState(null)).toBeNull()
    expect(parseStoredState('not json')).toBeNull()
    expect(parseStoredState('[1,2]')).toBeNull()
    expect(parseStoredState(JSON.stringify({ v: 99, order: ['a'] }))).toBeNull()
    expect(
      parseStoredState(
        JSON.stringify({
          v: 1,
          order: ['a', 3, 'b'],
          hidden: { a: 'yes', b: true },
          pin: { a: 'left', b: 'end', c: null },
          width: { a: -5, b: 'wide', c: 180, d: null },
        }),
      ),
    ).toEqual({
      order: ['a', 'b'],
      hidden: { b: true },
      pin: { b: 'end', c: null },
      width: { c: 180 },
    })
    expect(parseStoredState(JSON.stringify({ v: 1 }))).toEqual(EMPTY_COLUMN_STATE)
  })

  it('原型同名列的设置能够序列化并恢复为自有属性', () => {
    const key = '__proto__'
    const saved = state({
      hidden: { [key]: true },
      pin: { [key]: 'end' },
      width: { [key]: 180 },
    })
    const restored = parseStoredState(serializeState([{ key }], saved)) as ColumnState
    for (const field of ['hidden', 'pin', 'width'] as const)
      expect(Object.hasOwn(restored[field], key)).toBe(true)
    expect(restored).toEqual(saved)
  })

  it('保存的数据中已经不存在的列被忽略，新增的列按默认显示', () => {
    const stored = parseStoredState(
      JSON.stringify({
        v: 1,
        order: ['size', 'removed', 'name'],
        hidden: { removed: false, size: true },
        pin: {},
        width: { removed: 400 },
      }),
    ) as ColumnState
    const shown = orderedColumns(cols, stored).filter((c) => !isHidden(c, stored))
    // owner、status、actions 是新增的：owner 跟在 name 后面，status 默认隐藏，actions 固定在结尾
    expect(keys(shown)).toEqual(['name', 'owner', 'actions'])
    expect(layoutColumns(shown, stored).columns.map((c) => c.width)).toEqual([240, null, 120])
  })
})

describe('排序', () => {
  it('点击表头：其他列 → 升序 → 降序 → 不排序', () => {
    expect(nextSort(null, 'a')).toEqual({ key: 'a', direction: 'asc' })
    expect(nextSort({ key: 'a', direction: 'asc' }, 'a')).toEqual({ key: 'a', direction: 'desc' })
    expect(nextSort({ key: 'a', direction: 'desc' }, 'a')).toBeNull()
    expect(nextSort({ key: 'a', direction: 'desc' }, 'b')).toEqual({ key: 'b', direction: 'asc' })
  })

  it('本地排序是稳定的（降序时相等的行也保持原来的先后）；没有比较函数时不排序', () => {
    const rows = [
      { id: 1, g: 'b' },
      { id: 2, g: 'a' },
      { id: 3, g: 'b' },
      { id: 4, g: 'a' },
    ]
    const byG = (a: (typeof rows)[number], b: (typeof rows)[number]) => a.g.localeCompare(b.g)
    const ids = (r: readonly (typeof rows)[number][]) => r.map((x) => x.id)
    expect(ids(sortRows(rows, { key: 'g', direction: 'asc' }, () => byG))).toEqual([2, 4, 1, 3])
    expect(ids(sortRows(rows, { key: 'g', direction: 'desc' }, () => byG))).toEqual([1, 3, 2, 4])
    expect(sortRows(rows, { key: 'g', direction: 'asc' }, () => undefined)).toBe(rows)
    expect(sortRows(rows, null, () => byG)).toBe(rows)
  })
})

describe('布局', () => {
  it.each(['constructor', 'toString', '__proto__', 'valueOf'])(
    '列键 %s 与 Object 原型同名时仍使用定义的列宽与保存的列宽',
    (key) => {
      const column = { key, width: 100, pin: 'start' as const }
      const defaults = layoutColumns([column], EMPTY_COLUMN_STATE)
      expect(defaults.columns[0]?.width).toBe(100)
      expect(defaults.fixedWidth).toBe(100)
      expect(defaults.columns[0]?.offset).toBe(0)
      expect(layoutColumns([{ key }], EMPTY_COLUMN_STATE).columns[0]?.width).toBeNull()
      expect(layoutColumns([column], state({ width: { [key]: 180 } })).columns[0]?.width).toBe(180)
    },
  )

  it('列宽限制在最小与最大宽度之间', () => {
    const size = cols[3] as ModelColumn
    expect(clampWidth(size, 10)).toBe(64)
    expect(clampWidth(size, 500)).toBe(200)
    expect(clampWidth(size, 120.4)).toBe(120)
  })

  it('固定列定宽、带偏移，交界处的列标为 edge；弹性列计入最小宽度', () => {
    const s = state({ pin: { name: 'start', owner: 'start' }, width: { size: 150 } })
    const visible = orderedColumns(cols, s).filter((c) => !isHidden(c, s))
    const { columns, fixedWidth, flexMinWidth, hasFlex } = layoutColumns(visible, s)
    expect(columns.map((c) => [c.column.key, c.pin, c.width, c.offset, c.edge] as const)).toEqual([
      ['name', 'start', 240, 0, null],
      // 没有 width 的列被固定时用默认宽度
      ['owner', 'start', DEFAULT_COLUMN_WIDTH, 240, 'start'],
      ['size', null, 150, null, null],
      ['actions', 'end', 120, 0, 'end'],
    ])
    expect(fixedWidth).toBe(240 + DEFAULT_COLUMN_WIDTH + 150 + 120)
    expect(flexMinWidth).toBe(0)
    expect(hasFlex).toBe(false)
    const plain = layoutColumns(
      orderedColumns(cols, EMPTY_COLUMN_STATE).filter((c) => !isHidden(c, EMPTY_COLUMN_STATE)),
      EMPTY_COLUMN_STATE,
    )
    expect(plain.hasFlex).toBe(true)
    expect(plain.flexMinWidth).toBe(FLEX_MIN_WIDTH)
  })
})

describe('受控列状态（DataTableColumnState）', () => {
  it('空对象对应默认状态；所有维度来回转换无损', () => {
    expect(fromPublicColumnState(cols, {})).toEqual(EMPTY_COLUMN_STATE)
    expect(toPublicColumnState(cols, EMPTY_COLUMN_STATE)).toEqual({})

    const internal = state({
      order: ['owner', 'name', 'status', 'size', 'actions'],
      hidden: { owner: true },
      pin: { size: 'start' },
      width: { name: 300 },
    })
    const pub = toPublicColumnState(cols, internal)
    expect(pub).toEqual({
      order: ['owner', 'name', 'status', 'size', 'actions'],
      // status 本身 defaultHidden，owner 被用户隐藏：公开状态列出全部隐藏列
      hidden: ['owner', 'status'],
      // actions 本身 pin: 'end'，size 被用户固定到 start：公开状态列出全部固定列
      pins: { size: 'start', actions: 'end' },
      widths: { name: 300 },
    } satisfies DataTableColumnState)
    expect(fromPublicColumnState(cols, pub)).toEqual(internal)
  })

  it('显示 defaultHidden 列与取消默认固定列分别产出空数组与空对象，并能无损还原', () => {
    const shownAll = state({ hidden: { status: false } })
    expect(toPublicColumnState(cols, shownAll)).toEqual({ hidden: [] })
    expect(fromPublicColumnState(cols, { hidden: [] })).toEqual(shownAll)

    const unpinnedAll = state({ pin: { actions: null } })
    expect(toPublicColumnState(cols, unpinnedAll)).toEqual({ pins: {} })
    expect(fromPublicColumnState(cols, { pins: {} })).toEqual(unpinnedAll)
  })

  it('忽略 hideable: false 的隐藏项与非法宽度；顺序恢复默认时省略 order', () => {
    const converted = fromPublicColumnState(cols, {
      hidden: ['name', 'owner'],
      widths: { name: 280, owner: -10, size: Number.NaN },
    })
    expect(converted.hidden).toEqual({ owner: true, status: false })
    expect(converted.width).toEqual({ name: 280 })
    // 顺序等于列定义默认顺序时，toPublicColumnState 省略 order
    const defaultOrdered = state({ order: ['name', 'owner', 'status', 'size', 'actions'] })
    expect(toPublicColumnState(cols, defaultOrdered)).toEqual({})
  })

  it('保留未知列与原型同名列的偏好', () => {
    const key = '__proto__'
    const protoCols: ModelColumn[] = [{ key, width: 120 }, { key: 'owner' }]
    const input: DataTableColumnState = {
      order: ['owner', key, 'gone'],
      hidden: ['gone'],
      pins: JSON.parse('{"__proto__":"start","gone":"end"}') as Record<string, 'start' | 'end'>,
      widths: JSON.parse('{"__proto__":180,"gone":90}') as Record<string, number>,
    }
    const internal = fromPublicColumnState(protoCols, input)
    expect(Object.hasOwn(internal.pin, key)).toBe(true)
    expect(Object.hasOwn(internal.width, key)).toBe(true)
    const back = toPublicColumnState(protoCols, internal)
    expect(back.order).toEqual(['owner', key, 'gone'])
    expect(back.hidden).toEqual(['gone'])
    expect(back.pins && Object.hasOwn(back.pins, key)).toBe(true)
    expect(back.pins?.[key]).toBe('start')
    expect(back.pins?.gone).toBe('end')
    expect(back.widths && Object.hasOwn(back.widths, key)).toBe(true)
    expect(back.widths?.[key]).toBe(180)
    expect(back.widths?.gone).toBe(90)
  })
})
