/**
 * 选择器：Select 与 TreeSelect。
 * antd 只作为内部实现，对外的属性、选项与值的类型由本库声明（ADR 0021）。
 */
import { Select as AntSelect, TreeSelect as AntTreeSelect } from 'antd'
import type { FocusEvent, JSX, KeyboardEvent, ReactNode, Ref } from 'react'
import { isValidElement, useMemo, useState } from 'react'
import type { ControlSize } from './basic.tsx'
import { treeSwitcherIcon } from './display.tsx'
import { useFieldLabel } from './fieldLabel.ts'
import styles from './inputs.module.css'
import { normalizeSelectionValue, toAntSize, withInjected } from './internal.ts'

// 其余属性在结构上与 antd 兼容，但 antd 要求可变的选项数组、它自己的句柄类型：转成宽松的对象再交给 antd。
// 值与 onChange 不经过这里，按 SelectValue 带类型地交给 antd（见各组件）
type Loose = Record<string, unknown>

/** 递归提取 ReactNode 中的纯文本，供 showSearch 默认筛选在 label 为 JSX 时也能匹配。 */
function extractNodeText(node: ReactNode): string {
  if (typeof node === 'string') return node
  if (typeof node === 'number' || typeof node === 'bigint') return String(node)
  if (node === null || node === undefined || typeof node === 'boolean') return ''
  if (Array.isArray(node)) return node.map(extractNodeText).join('')
  if (isValidElement<{ readonly children?: ReactNode }>(node)) {
    return extractNodeText(node.props.children)
  }
  if (typeof node === 'object' && Symbol.iterator in node) {
    let text = ''
    for (const item of node as Iterable<ReactNode>) text += extractNodeText(item)
    return text
  }
  return ''
}

/**
 * Attributes shared by composite inputs (Select, TreeSelect, Cascader, AutoComplete, ColorPicker, Slider, date and
 * time pickers): the id, accessible names, the test id and focus events.
 * @zh 复合输入组件（Select、TreeSelect、Cascader、AutoComplete、ColorPicker、Slider、日期与时间选择）共有的属性：
 * id、读屏名称、测试定位与焦点事件。
 */
export interface FieldAttributes {
  /**
   * Id of the input element, so that a `<label for>` can point to it (Form.Item sets it).
   * @zh 输入元素的 id，供 `<label for>` 指向（Form.Item 会设置）。
   */
  readonly id?: string
  /**
   * Accessible name, when there is no visible label.
   * @zh 读屏名称，没有可见的标签时提供。
   */
  readonly 'aria-label'?: string
  /**
   * Id of the element that labels the input.
   * @zh 作为标签的元素的 id。
   */
  readonly 'aria-labelledby'?: string
  /**
   * Id of the element that describes the input, such as a hint.
   * @zh 说明这个输入的元素（如提示文字）的 id。
   */
  readonly 'aria-describedby'?: string
  /**
   * Test id, rendered as `data-testid`: on the root element of Select, TreeSelect, Cascader, AutoComplete and
   * ColorPicker, on the input of DatePicker and TimePicker, and on an element that adds no box around Slider or the
   * two inputs of a range picker.
   * @zh 测试定位，输出为 `data-testid`：Select、TreeSelect、Cascader、AutoComplete 与 ColorPicker 输出在根元素上，
   * DatePicker、TimePicker 输出在输入框上，Slider 与范围选择输出在包住控件、不生成盒子的元素上。
   */
  readonly testId?: string
  /**
   * Focuses the input when it mounts.
   * @zh 挂载时聚焦。
   */
  readonly autoFocus?: boolean
  /**
   * Called when the input gets the focus.
   * @zh 获得焦点时调用。
   */
  readonly onFocus?: (event: FocusEvent<HTMLElement>) => void
  /**
   * Called when the input loses the focus.
   * @zh 失去焦点时调用。
   */
  readonly onBlur?: (event: FocusEvent<HTMLElement>) => void
  /**
   * Called on key presses in the input.
   * @zh 在输入框中按键时调用。
   */
  readonly onKeyDown?: (event: KeyboardEvent<HTMLElement>) => void
}

/**
 * Handle of composite pickers (Select, TreeSelect, Cascader, AutoComplete, ColorPicker, Slider, DatePicker,
 * TimePicker): focus and blur.
 * @zh 复合选择器的句柄（Select、TreeSelect、Cascader、AutoComplete、ColorPicker、Slider、DatePicker、TimePicker）：
 * 聚焦与失焦。
 */
export interface SelectRef {
  /**
   * Focuses the input.
   * @zh 聚焦。
   */
  focus(): void
  /**
   * Removes the focus.
   * @zh 移除焦点。
   */
  blur(): void
}

/**
 * Value of an option of Select, TreeSelect and Cascader: a string or a number, such as an ID. The options are
 * matched by their values, and an object would be read as a record of a label and a value, so it is not supported:
 * keep records in your own lookup, keyed by these values.
 * @zh Select、TreeSelect、Cascader 选项的值：字符串或数字，如 ID。选项按值匹配，对象会被当作「文字与值」的记录读取，
 * 所以不支持对象：记录请放在自己的查找表中，用这些值作为键。
 */
export type SelectValue = string | number

/**
 * An option of Select.
 * @zh Select 的一个选项。
 */
export interface SelectOption<V extends SelectValue = string> {
  /**
   * Value of the option.
   * @zh 选项的值。
   */
  readonly value: V
  /**
   * Text of the option, also shown in the field when selected.
   * @zh 选项的文字，选中后也显示在框中。
   */
  readonly label: ReactNode
  /**
   * The option cannot be selected.
   * @zh 选项不可选。
   */
  readonly disabled?: boolean
}

/**
 * A group of options of Select, with a heading.
 * @zh Select 的一组选项，带分组标题。
 */
export interface SelectOptionGroup<V extends SelectValue = string> {
  /**
   * Heading of the group.
   * @zh 分组标题。
   */
  readonly label: ReactNode
  /**
   * Options in the group.
   * @zh 组内的选项。
   */
  readonly options: readonly SelectOption<V>[]
}

/** Select 与 TreeSelect 共有的属性。 */
interface PickerCommonProps extends FieldAttributes {
  /**
   * Text shown while nothing is selected.
   * @zh 没有选择时显示的文字。
   */
  readonly placeholder?: string
  /**
   * Lets the user type to filter the options by their text.
   * @zh 可以输入文字筛选选项。
   */
  readonly showSearch?: boolean
  /**
   * Called with the search text as the user types while `showSearch` is enabled.
   * @zh 开启 `showSearch` 后，用户输入搜索文字时调用。
   */
  readonly onSearch?: (value: string) => void
  /**
   * Maximum number of selected tags shown in `multiple` mode before collapsing the rest into a "+N" summary, or
   * `'responsive'` to fit the field width.
   * @zh 多选时最多显示的标签数，超出部分折叠为「+N」，设为 `'responsive'` 时按框宽自适应。
   */
  readonly maxTagCount?: number | 'responsive'
  /**
   * Content shown in the dropdown when there are no matching options.
   * @zh 没有匹配选项时在下拉列表中显示的内容。
   */
  readonly notFoundContent?: ReactNode
  /**
   * Disables the field.
   * @zh 禁用。
   */
  readonly disabled?: boolean
  /**
   * Shows a loading indicator, such as while the options are fetched.
   * @zh 显示加载指示，如正在获取选项时。
   */
  readonly loading?: boolean
  /**
   * Fills the width of the container. Inside Form.Item the field fills the width already; use it outside forms
   * when the field must be as wide as other inputs.
   * @zh 占满容器宽度。在 Form.Item 中本来就占满宽度；表单以外需要与其他输入框等宽时使用。
   */
  readonly block?: boolean
  /**
   * Size: `sm` in table rows and toolbars, `lg` for prominent forms.
   * @zh 尺寸：`sm` 用于表格行内与工具栏，`lg` 用于醒目的表单。
   * @default 'md'
   */
  readonly size?: ControlSize
  /**
   * Appearance: `filled` (a borderless well in the surface, the default), `outlined` (surface background with a thin
   * border) or `borderless`.
   * @zh 外观：`filled` 填充式（不描边的凹槽，默认），`outlined` 描边式（表面色底配细描边）或 `borderless` 无底色。
   * @default 'filled'
   */
  readonly variant?: 'outlined' | 'filled' | 'borderless'
  /**
   * Validation status, usually set by Form.Item.
   * @zh 校验状态，通常由 Form.Item 设置。
   */
  readonly status?: 'error' | 'warning'
  /**
   * The list of options is open (controlled).
   * @zh 选项列表是否打开（受控）。
   */
  readonly open?: boolean
  /**
   * The list of options is open initially.
   * @zh 选项列表初始是否打开。
   */
  readonly defaultOpen?: boolean
  /**
   * Called when the list of options opens or closes.
   * @zh 选项列表打开或关闭时调用。
   */
  readonly onOpenChange?: (open: boolean) => void
  /**
   * Handle of the field.
   * @zh 选择器的句柄。
   */
  readonly ref?: Ref<SelectRef>
}

/** Select 单选与多选共有的属性。 */
interface SelectCommonProps<V extends SelectValue> extends PickerCommonProps {
  /**
   * The options, optionally in groups.
   * @zh 选项，可以分组。
   */
  readonly options?: readonly (SelectOption<V> | SelectOptionGroup<V>)[]
  /**
   * Filters options by the search text when `showSearch` is enabled: `true` (the default) matches the text extracted
   * from each option's `label` (ignoring case), `false` disables local filtering (for remote search with `onSearch`),
   * or a custom predicate.
   * @zh 开启 `showSearch` 时按搜索文字筛选选项：`true`（默认）匹配从选项 `label` 中提取的文字（不区分大小写），
   * `false` 关闭本地筛选（配合 `onSearch` 做远程搜索），也可以传入自定义筛选函数。
   */
  readonly filterOption?: boolean | ((input: string, option: SelectOption<V>) => boolean)
  /**
   * Called when an option is chosen, even if it was already selected (unlike `onChange`).
   * @zh 选择一个选项时调用，即使它本来就是选中的（与 `onChange` 不同）。
   */
  readonly onSelect?: (value: V) => void
  /**
   * `true`: the list of options is exactly as wide as the field, and long options are cut off with an ellipsis.
   * `false`: the list is at least as wide as the field and grows to fit its options. By default it is `false`, so
   * the options of a narrow field are not cut off, and `true` for more than 100 options, which keeps the list
   * virtualized (a list that grows to fit its options renders every option).
   * @zh `true`：选项列表与框同宽，过长的选项以省略号截断。`false`：列表至少与框同宽、随选项变宽。默认为 `false`，
   * 窄的框中选项也不会被截断；选项超过 100 个时为 `true`，保留虚拟滚动（随选项变宽的列表会渲染全部选项）。
   */
  readonly popupMatchSelectWidth?: boolean
  /**
   * Content before the selection, inside the field, such as an icon.
   * @zh 选中内容前面、框内的内容，如图标。
   */
  readonly prefix?: ReactNode
}

/**
 * Single selection (default)
 * `value` is one value. There is no clear button, so `onChange` always receives the value of an option.
 * @zh 单选（默认）
 * `value` 是一个值。没有清除按钮，`onChange` 收到的总是某个选项的值。
 */
interface SelectSingleProps<V extends SelectValue> extends SelectCommonProps<V> {
  /**
   * Shows a clear button while something is selected; `onChange` then receives `null` when cleared.
   * @zh 有选中内容时显示清除按钮；清除时 `onChange` 收到 `null`。
   */
  readonly allowClear?: false
  /**
   * Allows selecting several options; the value becomes an array.
   * @zh 可以选择多个选项，值变为数组。
   */
  readonly multiple?: false
  /**
   * Value of the selected option (controlled); `null` keeps it empty, and `undefined` makes it uncontrolled.
   * @zh 选中的选项的值（受控）；`null` 保持空选择，`undefined` 为非受控。
   */
  readonly value?: V | null
  /**
   * Initially selected value (uncontrolled).
   * @zh 初始选中的值（非受控）。
   */
  readonly defaultValue?: V | null
  /**
   * Called with the new value.
   * @zh 值变化时调用。
   */
  readonly onChange?: (value: V) => void
}

/**
 * Single selection that can be cleared: `allowClear`
 * `value` is one value; a clear button appears while something is selected, and `onChange` receives `null` when
 * the field is cleared.
 * @zh 可以清除的单选：`allowClear`
 * `value` 是一个值；有选中内容时显示清除按钮，清除时 `onChange` 收到 `null`。
 */
interface SelectClearableProps<V extends SelectValue> extends SelectCommonProps<V> {
  /**
   * Shows a clear button while something is selected; `onChange` then receives `null` when cleared.
   * @zh 有选中内容时显示清除按钮；清除时 `onChange` 收到 `null`。
   */
  readonly allowClear: boolean
  /**
   * Allows selecting several options; the value becomes an array.
   * @zh 可以选择多个选项，值变为数组。
   */
  readonly multiple?: false
  /**
   * Value of the selected option (controlled); `null` keeps it empty, and `undefined` makes it uncontrolled.
   * @zh 选中的选项的值（受控）；`null` 保持空选择，`undefined` 为非受控。
   */
  readonly value?: V | null
  /**
   * Initially selected value (uncontrolled).
   * @zh 初始选中的值（非受控）。
   */
  readonly defaultValue?: V | null
  /**
   * Called with the new value; `null` when cleared.
   * @zh 值变化时调用；清除时为 `null`。
   */
  readonly onChange?: (value: V | null) => void
}

/**
 * Multiple selection: `multiple`
 * `value` is an array; the selected options are shown as tags in the field, and `onChange` receives the array of
 * values in the order they were selected (an empty array when all are removed).
 * @zh 多选：`multiple`
 * `value` 是数组；选中的选项以标签显示在框中，`onChange` 收到按选择先后排列的值数组（全部移除时为空数组）。
 */
interface SelectMultipleProps<V extends SelectValue> extends SelectCommonProps<V> {
  /**
   * Shows a clear button while something is selected.
   * @zh 有选中内容时显示清除按钮。
   */
  readonly allowClear?: boolean
  /**
   * Allows selecting several options; the value becomes an array.
   * @zh 可以选择多个选项，值变为数组。
   */
  readonly multiple: true
  /**
   * Values of the selected options (controlled); `null` keeps it empty, and `undefined` makes it uncontrolled.
   * @zh 选中的选项的值（受控）；`null` 保持空选择，`undefined` 为非受控。
   */
  readonly value?: readonly V[] | null
  /**
   * Initially selected values (uncontrolled).
   * @zh 初始选中的值（非受控）。
   */
  readonly defaultValue?: readonly V[] | null
  /**
   * Called with the new values.
   * @zh 值变化时调用。
   */
  readonly onChange?: (value: V[]) => void
}

/**
 * Props of Select: one value by default, an array of values with `multiple`.
 * @zh Select 属性：默认选择一个值，`multiple` 时选择多个值（数组）。
 */
export type SelectProps<V extends SelectValue = string> =
  | SelectSingleProps<V>
  | SelectClearableProps<V>
  | SelectMultipleProps<V>

/** 按内容定宽的列表不使用虚拟滚动（rc-select 的限制），选项超过这个数目时仍与框同宽，保留虚拟滚动。 */
const FIT_POPUP_MAX_OPTIONS = 100

/**
 * 选项列表的默认宽度：至少与框同宽、随选项变宽（`false`）。antd 默认与框同宽，按内容定宽的窄框（如只显示「浅色」）
 * 会把「跟随系统」截成「跟…」。选项很多时与框同宽（`true`），保留虚拟滚动。
 */
function matchPopupWidth(options: SelectProps<SelectValue>['options']): boolean {
  let count = 0
  for (const o of options ?? []) count += 'options' in o ? o.options.length : 1
  return count > FIT_POPUP_MAX_OPTIONS
}

// 两个重载：多选的签名不是联合类型。属性是联合类型时，单选的 `V | null` 会把多选的数组也当作 V 的候选，
// 字面量数组（`defaultValue={['a']}`）推断出错误的值类型；先匹配多选的签名就没有这个问题（见 test/value-types.typecheck.tsx）
/**
 * Selects one or several (`multiple`) values from a list of options; add `showSearch` when there are many
 * options.
 * @zh 选择器：从一组选项中选择一个或多个（`multiple`），选项多时加 `showSearch`。
 * @category Basic
 * @usage Filters, enumerated form fields, choosing members and roles
 * @usageZh 筛选条件、表单中的枚举字段、成员与角色选择
 */
export function Select<V extends SelectValue = string>(props: SelectMultipleProps<V>): JSX.Element
/**
 * Selects one or several (`multiple`) values from a list of options; add `showSearch` when there are many
 * options.
 * @zh 选择器：从一组选项中选择一个或多个（`multiple`），选项多时加 `showSearch`。
 * @category Basic
 * @usage Filters, enumerated form fields, choosing members and roles
 * @usageZh 筛选条件、表单中的枚举字段、成员与角色选择
 */
export function Select<V extends SelectValue = string>(props: SelectProps<V>): JSX.Element
export function Select<V extends SelectValue = string>(props: SelectProps<V>) {
  const { block, size, multiple, value, defaultValue, onChange, testId, filterOption, ...rest } =
    props
  const label = useFieldLabel(rest)
  // onChange 是各用法的函数类型的联合，不能直接调用；antd 按 mode 给出一个值或值的数组
  const change = onChange as ((value: V | readonly V[] | null) => void) | undefined
  // 默认按 label 提取的纯文本筛选（支持 ReactNode label，不区分大小写）；自定义函数跳过分组头对象
  const antFilterOption =
    filterOption === false
      ? false
      : typeof filterOption === 'function'
        ? (input: string, option?: SelectOption<V> | SelectOptionGroup<V>) => {
            if (!option || 'options' in option) return false
            return filterOption(input, option)
          }
        : (input: string, option?: SelectOption<V> | SelectOptionGroup<V>) => {
            if (!option) return false
            return extractNodeText(option.label).toLowerCase().includes(input.toLowerCase())
          }
  return (
    <AntSelect<V | readonly V[]>
      {...(rest as Loose)}
      {...label}
      // antd 把 data-* 放在选择器的根元素上
      data-testid={testId}
      // 清除时 antd 给 undefined；本库的「没有值」一律是 null（与 DatePicker、InputNumber 一致）
      onChange={change && ((v) => change(v ?? null))}
      // null 保持受控且显示占位文字；不能转为表示非受控的 undefined
      value={normalizeSelectionValue(value, multiple)}
      defaultValue={normalizeSelectionValue(defaultValue, multiple)}
      mode={multiple ? 'multiple' : undefined}
      size={toAntSize(size)}
      popupMatchSelectWidth={rest.popupMatchSelectWidth ?? matchPopupWidth(rest.options)}
      filterOption={antFilterOption as never}
      className={withInjected(block ? styles.block : undefined, rest)}
    />
  )
}

// —— TreeSelect ——

/**
 * A node of TreeSelect.
 * @zh TreeSelect 的一个节点。
 */
export interface TreeSelectOption<V extends SelectValue = string> {
  /**
   * Value of the node.
   * @zh 节点的值。
   */
  readonly value: V
  /**
   * Text of the node.
   * @zh 节点的文字。
   */
  readonly label: ReactNode
  /**
   * Child nodes.
   * @zh 子节点。
   */
  readonly children?: readonly TreeSelectOption<V>[]
  /**
   * The node cannot be selected or checked.
   * @zh 节点不可选、不可勾选。
   */
  readonly disabled?: boolean
  /**
   * The node can be expanded but not selected, such as a group heading.
   * @zh 节点可以展开但不能选择，如分组标题。
   */
  readonly selectable?: boolean
}

/** TreeSelect 单选与多选共有的属性。 */
interface TreeSelectCommonProps<V extends SelectValue> extends PickerCommonProps {
  /**
   * The tree of nodes.
   * @zh 节点树。
   */
  readonly options: readonly TreeSelectOption<V>[]
  /**
   * Filters nodes by the search text when `showSearch` is enabled: `true` (the default) matches the text extracted
   * from each node's `label` (ignoring case), `false` disables local filtering (for remote search with `onSearch`),
   * or a custom predicate.
   * @zh 开启 `showSearch` 时按搜索文字筛选节点：`true`（默认）匹配从节点 `label` 中提取的文字（不区分大小写），
   * `false` 关闭本地筛选（配合 `onSearch` 做远程搜索），也可以传入自定义筛选函数。
   */
  readonly filterOption?: boolean | ((input: string, option: TreeSelectOption<V>) => boolean)
  /**
   * Expands all nodes when the list opens.
   * @zh 打开时展开全部节点。
   */
  readonly defaultExpandAll?: boolean
}

/**
 * Single selection (default)
 * `value` is the value of one node. There is no clear button, so `onChange` always receives the value of a node.
 * @zh 单选（默认）
 * `value` 是一个节点的值。没有清除按钮，`onChange` 收到的总是某个节点的值。
 */
interface TreeSelectSingleProps<V extends SelectValue> extends TreeSelectCommonProps<V> {
  /**
   * Shows a clear button while something is selected; `onChange` then receives `null` when cleared.
   * @zh 有选中内容时显示清除按钮；清除时 `onChange` 收到 `null`。
   */
  readonly allowClear?: false
  /**
   * Allows selecting several nodes; the value becomes an array.
   * @zh 可以选择多个节点，值变为数组。
   */
  readonly multiple?: false
  /**
   * With `multiple`, shows a checkbox in front of each node; checking a parent checks its children.
   * @zh 与 `multiple` 一起使用：每个节点前显示复选框，勾选父节点会勾选其子节点。
   */
  readonly checkable?: false
  /**
   * With `checkable`: which checked nodes the field shows — `all`, only the `parent` when all its children are
   * checked, or only the `child` nodes.
   * @zh 与 `checkable` 一起使用：框中显示哪些勾选的节点——全部（`all`）、子节点全选时只显示父节点（`parent`）、只显示子节点（`child`）。
   */
  readonly showChecked?: undefined
  /**
   * Value of the selected node (controlled); `null` keeps it empty, and `undefined` makes it uncontrolled.
   * @zh 选中的节点的值（受控）；`null` 保持空选择，`undefined` 为非受控。
   */
  readonly value?: V | null
  /**
   * Initially selected value (uncontrolled).
   * @zh 初始选中的值（非受控）。
   */
  readonly defaultValue?: V | null
  /**
   * Called with the new value.
   * @zh 值变化时调用。
   */
  readonly onChange?: (value: V) => void
}

/**
 * Single selection that can be cleared: `allowClear`
 * `value` is the value of one node; a clear button appears while something is selected, and `onChange` receives
 * `null` when the field is cleared.
 * @zh 可以清除的单选：`allowClear`
 * `value` 是一个节点的值；有选中内容时显示清除按钮，清除时 `onChange` 收到 `null`。
 */
interface TreeSelectClearableProps<V extends SelectValue> extends TreeSelectCommonProps<V> {
  /**
   * Shows a clear button while something is selected; `onChange` then receives `null` when cleared.
   * @zh 有选中内容时显示清除按钮；清除时 `onChange` 收到 `null`。
   */
  readonly allowClear: boolean
  /**
   * Allows selecting several nodes; the value becomes an array.
   * @zh 可以选择多个节点，值变为数组。
   */
  readonly multiple?: false
  /**
   * With `multiple`, shows a checkbox in front of each node; checking a parent checks its children.
   * @zh 与 `multiple` 一起使用：每个节点前显示复选框，勾选父节点会勾选其子节点。
   */
  readonly checkable?: false
  /**
   * With `checkable`: which checked nodes the field shows — `all`, only the `parent` when all its children are
   * checked, or only the `child` nodes.
   * @zh 与 `checkable` 一起使用：框中显示哪些勾选的节点——全部（`all`）、子节点全选时只显示父节点（`parent`）、只显示子节点（`child`）。
   */
  readonly showChecked?: undefined
  /**
   * Value of the selected node (controlled); `null` keeps it empty, and `undefined` makes it uncontrolled.
   * @zh 选中的节点的值（受控）；`null` 保持空选择，`undefined` 为非受控。
   */
  readonly value?: V | null
  /**
   * Initially selected value (uncontrolled).
   * @zh 初始选中的值（非受控）。
   */
  readonly defaultValue?: V | null
  /**
   * Called with the new value; `null` when cleared.
   * @zh 值变化时调用；清除时为 `null`。
   */
  readonly onChange?: (value: V | null) => void
}

/**
 * Multiple selection: `multiple`
 * `value` is an array of node values, shown as tags in the field. Add `checkable` for checkboxes, where checking a
 * parent checks all its children; `showChecked` then decides which of the checked nodes are shown and included in
 * the value.
 * @zh 多选：`multiple`
 * `value` 是节点值的数组，以标签显示在框中。加 `checkable` 显示复选框，勾选父节点即勾选它的全部子节点；此时
 * `showChecked` 决定显示哪些勾选的节点、哪些进入值。
 */
interface TreeSelectMultipleProps<V extends SelectValue> extends TreeSelectCommonProps<V> {
  /**
   * Shows a clear button while something is selected.
   * @zh 有选中内容时显示清除按钮。
   */
  readonly allowClear?: boolean
  /**
   * Allows selecting several nodes; the value becomes an array.
   * @zh 可以选择多个节点，值变为数组。
   */
  readonly multiple: true
  /**
   * Shows a checkbox in front of each node; checking a parent checks its children.
   * @zh 每个节点前显示复选框，勾选父节点会勾选其子节点。
   */
  readonly checkable?: boolean
  /**
   * With `checkable`: which checked nodes the field shows — `all`, only the `parent` when all its children are
   * checked, or only the `child` nodes.
   * @zh 与 `checkable` 一起使用：框中显示哪些勾选的节点——全部（`all`）、子节点全选时只显示父节点（`parent`）、只显示子节点（`child`）。
   * @default 'child'
   */
  readonly showChecked?: 'all' | 'parent' | 'child'
  /**
   * Values of the selected nodes (controlled); `null` keeps it empty, and `undefined` makes it uncontrolled.
   * @zh 选中的节点的值（受控）；`null` 保持空选择，`undefined` 为非受控。
   */
  readonly value?: readonly V[] | null
  /**
   * Initially selected values (uncontrolled).
   * @zh 初始选中的值（非受控）。
   */
  readonly defaultValue?: readonly V[] | null
  /**
   * Called with the new values.
   * @zh 值变化时调用。
   */
  readonly onChange?: (value: V[]) => void
}

/**
 * Props of TreeSelect: one node by default, several with `multiple`.
 * @zh TreeSelect 属性：默认选择一个节点，`multiple` 时选择多个。
 */
export type TreeSelectProps<V extends SelectValue = string> =
  | TreeSelectSingleProps<V>
  | TreeSelectClearableProps<V>
  | TreeSelectMultipleProps<V>

const SHOW_CHECKED = { all: 'SHOW_ALL', parent: 'SHOW_PARENT', child: 'SHOW_CHILD' } as const

interface AntTreeNode<V extends SelectValue> {
  readonly value: V
  readonly title: ReactNode
  /**
   * 搜索时 rc-tree-select 判断节点是否匹配的字段（`treeNodeFilterProp`）：本节点符合当前的筛选时为当前的搜索文字，
   * 否则为空串。见 TreeSelect 中的说明。
   */
  readonly match: string
  readonly children?: AntTreeNode<V>[]
  readonly disabled?: boolean
  readonly selectable?: boolean
}

/** 判断选项是否符合搜索文字的函数；`null` 表示不在本地筛选（`filterOption={false}`，远程搜索）。 */
type TreeMatcher<V extends SelectValue> =
  | ((input: string, option: TreeSelectOption<V>) => boolean)
  | null

function mapTreeOptions<V extends SelectValue>(
  nodes: readonly TreeSelectOption<V>[],
  byValue: Map<V, TreeSelectOption<V>>,
  search: string,
  matches: TreeMatcher<V>,
): AntTreeNode<V>[] {
  return nodes.map((node) => {
    byValue.set(node.value, node)
    return {
      value: node.value,
      title: node.label,
      // 没有本地筛选时（远程搜索）每个节点都算匹配：搜索后第一个可选的节点获得键盘焦点
      match: search && (matches === null || matches(search, node)) ? search : '',
      disabled: node.disabled,
      selectable: node.selectable,
      ...(node.children
        ? { children: mapTreeOptions(node.children, byValue, search, matches) }
        : {}),
    }
  })
}

// 两个重载：多选的签名不是联合类型。属性是联合类型时，单选的 `V | null` 会把多选的数组也当作 V 的候选，
// 字面量数组（`defaultValue={['a']}`）推断出错误的值类型；先匹配多选的签名就没有这个问题（见 test/value-types.typecheck.tsx）
/**
 * Selects nodes from hierarchical data such as teams or folders. With `multiple`, several nodes can be selected,
 * and `checkable` adds checkboxes; `showChecked` decides which checked nodes the field shows.
 * @zh 树选择：从树形数据（团队、文件夹）中选择节点。`multiple` 时可选多个，`checkable` 显示复选框，`showChecked`
 * 决定框中显示哪些勾选的节点。
 * @category Basic
 * @usage Choosing a team, a parent folder or a category
 * @usageZh 选择团队、上级文件夹、分类
 */
export function TreeSelect<V extends SelectValue = string>(
  props: TreeSelectMultipleProps<V>,
): JSX.Element
/**
 * Selects nodes from hierarchical data such as teams or folders. With `multiple`, several nodes can be selected,
 * and `checkable` adds checkboxes; `showChecked` decides which checked nodes the field shows.
 * @zh 树选择：从树形数据（团队、文件夹）中选择节点。`multiple` 时可选多个，`checkable` 显示复选框，`showChecked`
 * 决定框中显示哪些勾选的节点。
 * @category Basic
 * @usage Choosing a team, a parent folder or a category
 * @usageZh 选择团队、上级文件夹、分类
 */
export function TreeSelect<V extends SelectValue = string>(props: TreeSelectProps<V>): JSX.Element
export function TreeSelect<V extends SelectValue = string>(props: TreeSelectProps<V>) {
  const {
    block,
    size,
    options,
    defaultExpandAll,
    multiple,
    checkable,
    showChecked,
    value,
    defaultValue,
    onChange,
    testId,
    filterOption,
    onSearch,
    ...rest
  } = props
  const label = useFieldLabel(rest)
  const change = onChange as ((value: V | readonly V[] | null) => void) | undefined
  // 搜索后哪个节点获得键盘焦点（回车选中它）由 rc-tree-select 另行判断：它只看 `treeNodeFilterProp` 指向的字段是否
  // 包含搜索文字（不区分大小写），与决定显示哪些节点的 filterTreeNode 无关。所以按当前的搜索文字给每个节点写上
  // `match`：符合下面同一个筛选函数时是搜索文字本身，否则是空串，两处的判断因此总是一致（默认筛选、自定义
  // filterOption 与远程搜索都是）。搜索文字从 onSearch 得到；rc-tree-select 自己清空搜索时不调用它，但那时它也不判断
  const [search, setSearch] = useState('')
  const matches = useMemo<TreeMatcher<V>>(
    () =>
      filterOption === false
        ? null
        : typeof filterOption === 'function'
          ? filterOption
          : (input, option) =>
              extractNodeText(option.label).toLowerCase().includes(input.toLowerCase()),
    [filterOption],
  )
  const { treeData, byValue } = useMemo(() => {
    const map = new Map<V, TreeSelectOption<V>>()
    return { treeData: mapTreeOptions(options, map, search, matches), byValue: map }
  }, [options, search, matches])
  const antFilterTreeNode =
    matches === null
      ? false
      : (input: string, node: Loose) => {
          const original = byValue.get(node.value as V)
          return matches(
            input,
            original ?? {
              value: node.value as V,
              label: node.title as ReactNode,
              disabled: node.disabled as boolean | undefined,
              selectable: node.selectable as boolean | undefined,
            },
          )
        }
  return (
    // antd 的类型不含 null，但 rc-tree-select 把 null 当作受控的空选择（与 Select 一致）
    <AntTreeSelect<V | readonly V[] | null>
      {...(rest as Loose)}
      {...label}
      data-testid={testId}
      onChange={change && ((v) => change(v ?? null))}
      onSearch={(input: string) => {
        setSearch(input)
        onSearch?.(input)
      }}
      value={normalizeSelectionValue(value, multiple || checkable)}
      defaultValue={normalizeSelectionValue(defaultValue, multiple || checkable)}
      treeData={treeData as unknown as Loose[]}
      treeDefaultExpandAll={defaultExpandAll}
      switcherIcon={treeSwitcherIcon}
      multiple={multiple}
      treeCheckable={checkable}
      // 静态成员（AntTreeSelect.SHOW_PARENT 等）的值就是这些字符串；不在模块顶层读取它们，以免打包工具保留整个 TreeSelect
      showCheckedStrategy={showChecked ? SHOW_CHECKED[showChecked] : undefined}
      filterTreeNode={antFilterTreeNode as never}
      treeNodeFilterProp="match"
      size={toAntSize(size)}
      className={withInjected(block ? styles.block : undefined, rest)}
    />
  )
}
