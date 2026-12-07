/**
 * 选择类输入：滑块、颜色选择、级联选择、自动补全。antd 只作为内部实现，对外的属性、选项与值的类型由本库声明（ADR 0021）。
 * 输入框形态的组件（级联、自动补全）与 Input、Select 一样默认是填充式（不描边的凹槽：浅中性底配上沿的内阴影，聚焦时亮起为表面色并显示强调色细边与光环）。
 */
import {
  AutoComplete as AntAutoComplete,
  Cascader as AntCascader,
  ColorPicker as AntColorPicker,
  Slider as AntSlider,
  ConfigProvider,
} from 'antd'
import type {
  CSSProperties,
  FocusEvent,
  HTMLAttributes,
  JSX,
  KeyboardEvent,
  ReactElement,
  ReactNode,
  Ref,
} from 'react'
import {
  cloneElement,
  isValidElement,
  useContext,
  useEffect,
  useId,
  useImperativeHandle,
  useRef,
  useState,
} from 'react'
import { useT } from '../i18n/index.ts'
import type { ControlSize } from './basic.tsx'
import { useFieldLabel } from './fieldLabel.ts'
import { useFormDisabled } from './formContext.ts'
import styles from './inputs.module.css'
import { normalizeSelectionValue, toAntSize, withInjected } from './internal.ts'
import { usePopupFocus } from './overlays.tsx'
import { useComposedRefs } from './refs.ts'
import type { FieldAttributes, SelectRef, SelectValue } from './select.tsx'

// antd 的属性类型与本库的声明在结构上兼容，但 antd 的泛型与重载让直接传递很繁琐：内部统一转成宽松的对象再交给 antd
type Loose = Record<string, unknown>

/** 递归提取 ReactNode 中的纯文本，供 Cascader 与 AutoComplete 筛选 JSX label 时匹配。 */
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

// —— Slider ——

/**
 * 单值与范围共有的属性。Slider 不接受原生属性：antd 的滑块只把 id 放在根元素上，其余属性（`data-*`、事件）都会丢掉；
 * 读屏名称放在手柄（role="slider"）上，测试定位用 `testId`。
 */
interface SliderCommonProps extends FieldAttributes {
  /**
   * Smallest value.
   * @zh 最小值。
   * @default 0
   */
  readonly min?: number
  /**
   * Largest value.
   * @zh 最大值。
   * @default 100
   */
  readonly max?: number
  /**
   * Step between values; `null` allows only the values in `marks`.
   * @zh 取值的步长；为 `null` 时只能选 `marks` 中的值。
   * @default 1
   */
  readonly step?: number | null
  /**
   * Labels under the track: value → text.
   * @zh 轨道下方的刻度：值 → 文字。
   */
  readonly marks?: Readonly<Record<number, ReactNode>>
  /**
   * Formats the value shown in the handle tooltip and announced to screen readers, such as `(v) => v + '%'`.
   * @zh 格式化手柄提示中显示与读屏播报的值，如 `(v) => v + '%'`。
   */
  readonly formatValue?: (value: number) => string
  /**
   * Disables the slider.
   * @zh 禁用。
   */
  readonly disabled?: boolean
  /**
   * Handle of the slider.
   * @zh 滑块的句柄。
   */
  readonly ref?: Ref<SelectRef>
}

/**
 * Single value (default)
 * One handle; `value`, `defaultValue` and the callbacks use a number.
 * @zh 单个值（默认）
 * 一个手柄；`value`、`defaultValue` 与回调都用一个数值。
 */
interface SliderSingleProps extends SliderCommonProps {
  /**
   * Picks a range `[start, end]` with two handles instead of one value.
   * @zh 用两个手柄选择范围 `[起点, 终点]`，而不是一个值。
   */
  readonly range?: false
  /**
   * Current value (controlled).
   * @zh 当前值（受控）。
   */
  readonly value?: number
  /**
   * Initial value (uncontrolled).
   * @zh 初始值（非受控）。
   */
  readonly defaultValue?: number
  /**
   * Called while the value changes, including during dragging.
   * @zh 值变化时调用，拖动过程中也会调用。
   */
  readonly onChange?: (value: number) => void
  /**
   * Called once when dragging ends or a key changes the value, such as to save it.
   * @zh 拖动结束或按键改变值时调用一次，如用于保存。
   */
  readonly onChangeComplete?: (value: number) => void
}

/**
 * Range: `range`
 * Two handles; `value`, `defaultValue` and the callbacks use a pair `[start, end]`, with `start <= end`.
 * @zh 范围：`range`
 * 两个手柄；`value`、`defaultValue` 与回调都用一对数值 `[起点, 终点]`，起点不大于终点。
 */
interface SliderRangeProps extends SliderCommonProps {
  /**
   * Picks a range `[start, end]` with two handles instead of one value.
   * @zh 用两个手柄选择范围 `[起点, 终点]`，而不是一个值。
   */
  readonly range: true
  /**
   * Current range (controlled).
   * @zh 当前范围（受控）。
   */
  readonly value?: readonly [number, number]
  /**
   * Initial range (uncontrolled).
   * @zh 初始范围（非受控）。
   */
  readonly defaultValue?: readonly [number, number]
  /**
   * Called while the range changes, including during dragging.
   * @zh 范围变化时调用，拖动过程中也会调用。
   */
  readonly onChange?: (value: [number, number]) => void
  /**
   * Called once when dragging ends or a key changes the range.
   * @zh 拖动结束或按键改变范围时调用一次。
   */
  readonly onChangeComplete?: (value: [number, number]) => void
}

/**
 * Props of Slider: one value, or a range with `range`.
 * @zh Slider 属性：一个值，或 `range` 时的范围。
 */
export type SliderProps = SliderSingleProps | SliderRangeProps

/**
 * Slider picks a number, or a range with `range`, by dragging a handle along a track. The track is a neutral fill
 * and the selected part uses the accent color. When the exact value matters, put an InputNumber next to it.
 *
 * **Interaction**: hovering or dragging a handle shows its value in a tooltip. `Tab` focuses a handle and shows the
 * focus ring; `←` / `→` (and `↑` / `↓`) change the value by one `step`, `Page Up` / `Page Down` by larger steps,
 * and `Home` / `End` go to the minimum and maximum.
 * @zh 滑块：沿轨道拖动手柄选择一个数值，`range` 时选择一个范围。轨道为中性填充，选中的部分用强调色。需要精确数值时
 * 在旁边配一个 InputNumber。
 *
 * **交互**：悬停或拖动手柄时用提示显示当前值。`Tab` 聚焦手柄并显示焦点环；`←` / `→`（以及 `↑` / `↓`）按 `step`
 * 调整，`Page Up` / `Page Down` 大步调整，`Home` / `End` 到最小值与最大值。
 * @category Basic
 * @usage Volume and zoom, opacity, price and size ranges in filters
 * @usageZh 音量与缩放、不透明度、筛选中的价格与尺寸范围
 */
export function Slider(props: SliderProps) {
  const {
    'aria-label': ariaLabel,
    'aria-labelledby': ariaLabelledBy,
    'aria-describedby': ariaDescribedBy,
    marks,
    formatValue,
    testId,
    onKeyDown,
    ref,
    ...rest
  } = props
  const label = useFieldLabel(props)
  const { direction } = useContext(ConfigProvider.ConfigContext)
  // antd 把根元素上的 aria-* 留在外层 div 上；读屏名称要放在手柄（role="slider"）上
  const slider = (
    <AntSlider
      ref={ref as never}
      {...(rest as Loose)}
      marks={marks && alignEndMarks(marks, props.min ?? 0, props.max ?? 100, direction === 'rtl')}
      tooltip={
        formatValue
          ? { formatter: (value) => (value === undefined ? '' : formatValue(value)) }
          : undefined
      }
      ariaValueTextFormatterForHandle={formatValue}
      ariaLabelForHandle={ariaLabel}
      ariaLabelledByForHandle={label['aria-labelledby'] ?? ariaLabelledBy}
      ariaDescribedByForHandle={label['aria-describedby'] ?? ariaDescribedBy}
    />
  )
  // antd 的滑块不把 data-* 和 onKeyDown 放到根元素上：有 testId 或 onKeyDown 时包一层不生成盒子的元素（display: contents），
  // 布局不变；都没有时不包，DOM 与以前相同
  return testId === undefined && onKeyDown === undefined ? (
    slider
  ) : (
    // biome-ignore lint/a11y/noStaticElementInteractions: 仅用于透传手柄冒泡上来的键盘事件与 data-testid，交互元素是内部手柄
    <div className={styles.contents} data-testid={testId} onKeyDown={onKeyDown}>
      {slider}
    </div>
  )
}

/**
 * 滑块两端的刻度文字：antd 让每段文字以刻度为中心（LTR 为 translateX(-50%)，RTL 为 translateX(50%)），
 * 两端的文字有一半伸出轨道，超出内容的边缘（如右端的「100%」）。起点（min）与终点（max）各加反向 50% 的 translate，
 * 与行内 transform 叠加后两端与轨道齐平。
 */
function alignEndMarks(
  marks: Readonly<Record<number, ReactNode>>,
  min: number,
  max: number,
  rtl: boolean,
): Record<number, ReactNode | { style: CSSProperties; label: ReactNode }> {
  if (min === max) return { ...marks }
  const start = rtl ? '-50%' : '50%'
  const end = rtl ? '50%' : '-50%'
  return Object.fromEntries(
    Object.entries(marks).map(([key, label]) => {
      const value = Number(key)
      const translate = value === min ? start : value === max ? end : undefined
      return [key, translate === undefined ? label : { style: { translate }, label }]
    }),
  )
}

// —— ColorPicker ——

/**
 * A group of preset colors offered by ColorPicker.
 * @zh ColorPicker 提供的一组预设颜色。
 */
export interface ColorPreset {
  /**
   * Title of the group.
   * @zh 分组标题。
   */
  readonly label: ReactNode
  /**
   * Colors in the group, as CSS color strings such as `#2D6BF3`.
   * @zh 组内的颜色，CSS 颜色字符串，如 `#2D6BF3`。
   */
  readonly colors: readonly string[]
}

/** ColorPicker 自有的属性。 */
interface ColorPickerOwnProps extends FieldAttributes {
  /**
   * Current color as a hex string (controlled), such as `#2d6bf3`, or `#2d6bf380` with transparency. Pass `""` for a
   * cleared value.
   * @zh 当前颜色（受控），十六进制字符串，如 `#2d6bf3`；带透明度时如 `#2d6bf380`。空字符串 `""` 表示已清除。
   */
  readonly value?: string
  /**
   * Initial color (uncontrolled); any CSS color string.
   * @zh 初始颜色（非受控），任意 CSS 颜色字符串。
   */
  readonly defaultValue?: string
  /**
   * Called with the new color as a lowercase hex string (with alpha when it is not opaque), or `""` when cleared
   * with `allowClear`.
   * @zh 颜色变化时调用，参数是小写的十六进制字符串（不透明时不带透明度），开启 `allowClear` 并清除时为 `""`。
   */
  readonly onChange?: (value: string) => void
  /**
   * Called once when picking finishes (dragging ends, a preset is clicked, text is entered, or cleared), with the
   * same hex string as `onChange`.
   * @zh 选色完成时调用一次（拖动结束、点击预设、输入文字或清除时），参数格式与 `onChange` 相同。
   */
  readonly onChangeComplete?: (value: string) => void
  /**
   * Shows a clear button in the panel; clearing passes `""` to `onChange` and `onChangeComplete`.
   * @zh 在面板中显示清除按钮；清除时向 `onChange` 与 `onChangeComplete` 传入 `""`。
   * @default false
   */
  readonly allowClear?: boolean
  /**
   * Groups of preset colors shown below the panel.
   * @zh 面板下方的预设颜色分组。
   */
  readonly presets?: readonly ColorPreset[]
  /**
   * Shows the value as text next to the swatch.
   * @zh 在色块旁以文字显示取值。
   */
  readonly showText?: boolean
  /**
   * Hides the alpha slider: the color is always opaque.
   * @zh 隐藏透明度滑块：颜色总是不透明。
   */
  readonly disabledAlpha?: boolean
  /**
   * Disables the picker.
   * @zh 禁用。
   */
  readonly disabled?: boolean
  /**
   * Size of the swatch.
   * @zh 色块的尺寸。
   * @default 'md'
   */
  readonly size?: ControlSize
  /**
   * The panel is open (controlled).
   * @zh 面板是否打开（受控）。
   */
  readonly open?: boolean
  /**
   * The panel is open initially.
   * @zh 面板初始是否打开。
   */
  readonly defaultOpen?: boolean
  /**
   * Called when the panel opens or closes.
   * @zh 面板打开或关闭时调用。
   */
  readonly onOpenChange?: (open: boolean) => void
  /**
   * Accessible name of the built-in trigger; the built-in text by default ("Color"). Not used when `children`
   * provides a custom trigger.
   * @zh 内置触发块的读屏名称，默认为内置文本（「颜色」）。用 `children` 自定义触发元素时不使用。
   */
  readonly 'aria-label'?: string
  /**
   * Custom trigger instead of the swatch, such as a Button.
   * @zh 自定义的触发元素（代替色块），如 Button。
   */
  readonly children?: ReactElement
  /**
   * Handle of the picker.
   * @zh 颜色选择器的句柄。
   */
  readonly ref?: Ref<SelectRef>
}

/**
 * Props of ColorPicker.
 * @zh ColorPicker 属性。
 */
export interface ColorPickerProps extends ColorPickerOwnProps {}

/** 打开面板的按键：与按钮一致。 */
const isActivation = (e: KeyboardEvent) => e.key === 'Enter' || e.key === ' '

/** 把 antd AggregationColor 转成对外的小写十六进制字符串；清除态返回空字符串。 */
const colorToHex = (color: { readonly cleared?: boolean; toHexString(): string }) =>
  color.cleared ? '' : color.toHexString()

/**
 * ColorPicker picks a color in a panel (saturation area, hue and alpha, a text field in HEX, RGB or HSB) and shows
 * it in a swatch; `presets` offers a set of colors to pick from, and `showText` shows the value next to the
 * swatch.
 *
 * **Interaction**: the swatch is a button: `Tab` focuses it and shows the focus ring, and `Enter` / `Space` or a
 * click open the panel, with focus moving into the panel. `Esc` closes it and focus returns to the swatch.
 * @zh 颜色选择：在面板中选择颜色（饱和度区域、色相与透明度、HEX / RGB / HSB 文本输入），结果显示在色块中；`presets`
 * 提供一组预设颜色，`showText` 在色块旁显示取值。
 *
 * **交互**：色块是一个按钮：`Tab` 聚焦并显示焦点环，`Enter` / 空格或点击打开面板，焦点移入面板；`Esc` 关闭，
 * 焦点回到色块。
 * @category Basic
 * @usage Label and tag colors, brand colors in settings, annotation colors
 * @usageZh 标签颜色、设置中的品牌色、标注颜色
 */
export function ColorPicker({
  id,
  testId,
  autoFocus,
  'aria-label': ariaLabel,
  'aria-labelledby': ariaLabelledBy,
  'aria-describedby': ariaDescribedBy,
  onFocus: onFocusProp,
  onBlur: onBlurProp,
  onKeyDown: onKeyDownProp,
  open: openProp,
  defaultOpen,
  onOpenChange,
  onChange,
  onChangeComplete,
  allowClear,
  size,
  disabled: disabledProp,
  children,
  ref,
  ...rest
}: ColorPickerProps) {
  const t = useT()
  const formDisabled = useFormDisabled()
  const disabled = disabledProp ?? formDisabled
  const fallbackId = useId()
  const triggerId = id ?? fallbackId
  const hasChildren = children !== undefined
  const customTriggerRef = useRef<{ focus?: () => void; blur?: () => void } | null>(null)
  const childRef =
    hasChildren && isValidElement<Loose>(children)
      ? (children.props.ref as Ref<unknown> | undefined)
      : undefined
  const composedChildRef = useComposedRefs(customTriggerRef, childRef)
  useImperativeHandle(
    ref,
    () => ({
      focus: () => {
        if (disabled) return
        const target = hasChildren ? customTriggerRef.current : document.getElementById(triggerId)
        target?.focus?.()
      },
      blur: () => {
        const target = hasChildren ? customTriggerRef.current : document.getElementById(triggerId)
        target?.blur?.()
      },
    }),
    [disabled, hasChildren, triggerId],
  )
  const initialAutoFocus = useRef(Boolean(autoFocus))
  useEffect(() => {
    if (!initialAutoFocus.current || disabled) return
    initialAutoFocus.current = false
    const target = hasChildren ? customTriggerRef.current : document.getElementById(triggerId)
    target?.focus?.()
  }, [disabled, hasChildren, triggerId])

  const label = useFieldLabel({
    'aria-label': ariaLabel,
    'aria-labelledby': ariaLabelledBy,
    'aria-describedby': ariaDescribedBy,
  })
  const [innerOpen, setInnerOpen] = useState(Boolean(defaultOpen))
  const open = !disabled && (openProp ?? innerOpen)
  const change = (next: boolean) => {
    if (next && disabled) return
    if (openProp === undefined) setInnerOpen(next)
    onOpenChange?.(next)
  }
  usePopupFocus(open, true, '.ant-popover')
  const labelledBy = label['aria-labelledby'] ?? ariaLabelledBy
  const describedBy = label['aria-describedby'] ?? ariaDescribedBy
  // antd 内置的触发块是一个不可聚焦的 div：补上按钮语义、Tab 顺序与 Enter / 空格打开（多余的属性由 antd 放到这个 div 上）
  const triggerProps: HTMLAttributes<HTMLDivElement> | undefined = !hasChildren
    ? {
        id: triggerId,
        role: 'button',
        tabIndex: disabled ? -1 : 0,
        ...(testId !== undefined ? { 'data-testid': testId } : {}),
        ...(ariaLabel !== undefined
          ? { 'aria-label': ariaLabel }
          : labelledBy
            ? { 'aria-labelledby': labelledBy }
            : { 'aria-label': t('colorPicker.label') }),
        ...(describedBy ? { 'aria-describedby': describedBy } : {}),
        'aria-haspopup': 'dialog',
        'aria-expanded': open,
        'aria-disabled': disabled || undefined,
        onFocus: onFocusProp,
        onBlur: onBlurProp,
        onKeyDown: (e) => {
          onKeyDownProp?.(e)
          if (e.defaultPrevented || !isActivation(e) || e.target !== e.currentTarget) return
          e.preventDefault()
          change(!open)
        },
      }
    : undefined

  let triggerChild: ReactElement | undefined
  if (hasChildren) {
    const childProps = children.props as Loose
    const childOnFocus = childProps.onFocus as ((e: FocusEvent<HTMLElement>) => void) | undefined
    const childOnBlur = childProps.onBlur as ((e: FocusEvent<HTMLElement>) => void) | undefined
    const childOnKeyDown = childProps.onKeyDown as
      | ((e: KeyboardEvent<HTMLElement>) => void)
      | undefined
    const patch: Loose = {}
    if (composedChildRef !== undefined) patch.ref = composedChildRef
    if (id !== undefined && childProps.id === undefined) patch.id = id
    if (testId !== undefined && childProps['data-testid'] === undefined) {
      patch['data-testid'] = testId
    }
    if (onFocusProp) {
      patch.onFocus = (e: FocusEvent<HTMLElement>) => {
        childOnFocus?.(e)
        onFocusProp(e)
      }
    }
    if (onBlurProp) {
      patch.onBlur = (e: FocusEvent<HTMLElement>) => {
        childOnBlur?.(e)
        onBlurProp(e)
      }
    }
    if (onKeyDownProp) {
      patch.onKeyDown = (e: KeyboardEvent<HTMLElement>) => {
        childOnKeyDown?.(e)
        onKeyDownProp(e)
      }
    }
    triggerChild = Object.keys(patch).length > 0 ? cloneElement(children, patch) : children
  }

  return (
    <AntColorPicker
      {...(rest as Loose)}
      {...(triggerProps as Loose)}
      disabled={disabledProp ?? (formDisabled || undefined)}
      allowClear={allowClear}
      size={toAntSize(size)}
      onChange={onChange ? (color) => onChange(colorToHex(color)) : undefined}
      onChangeComplete={
        onChangeComplete ? (color) => onChangeComplete(colorToHex(color)) : undefined
      }
      open={open}
      onOpenChange={change}
    >
      {triggerChild}
    </AntColorPicker>
  )
}

// —— Cascader ——

/**
 * An option of Cascader; `children` are the options of the next level.
 * @zh Cascader 的一个选项；`children` 是下一级的选项。
 */
export interface CascaderOption<V extends SelectValue = string> {
  /**
   * Value of the option.
   * @zh 选项的值。
   */
  readonly value: V
  /**
   * Text of the option.
   * @zh 选项的文字。
   */
  readonly label: ReactNode
  /**
   * Options of the next level.
   * @zh 下一级的选项。
   */
  readonly children?: readonly CascaderOption<V>[]
  /**
   * The option cannot be chosen.
   * @zh 选项不可选。
   */
  readonly disabled?: boolean
}

/** 单选与多选共有的属性。 */
interface CascaderCommonProps<V extends SelectValue> extends FieldAttributes {
  /**
   * The options of the first level.
   * @zh 第一级的选项。
   */
  readonly options: readonly CascaderOption<V>[]
  /**
   * Text shown while nothing is chosen.
   * @zh 没有选择时显示的文字。
   */
  readonly placeholder?: string
  /**
   * Lets the user type to search across all levels.
   * @zh 可以输入文字在所有层级中搜索。
   */
  readonly showSearch?: boolean
  /**
   * Shows a clear button while something is chosen.
   * @zh 有选择时显示清除按钮。
   * @default true
   */
  readonly allowClear?: boolean
  /**
   * Disables the field.
   * @zh 禁用。
   */
  readonly disabled?: boolean
  /**
   * Fills the width of the container.
   * @zh 占满容器的宽度。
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
   * Allows selecting a non-leaf option at any level rather than requiring a leaf option.
   * @zh 允许选择任意层级的选项，不必选到最后一级叶子节点。
   * @default false
   */
  readonly changeOnSelect?: boolean
  /**
   * Maximum number of selected tags shown in `multiple` mode before collapsing the rest into a "+N" summary, or
   * `'responsive'` to fit the field width.
   * @zh 多选时最多显示的标签数，超出部分折叠为「+N」，设为 `'responsive'` 时按框宽自适应。
   */
  readonly maxTagCount?: number | 'responsive'
  /**
   * The columns popup is open (controlled).
   * @zh 下拉菜单是否打开（受控）。
   */
  readonly open?: boolean
  /**
   * The columns popup is open initially.
   * @zh 下拉菜单初始是否打开。
   */
  readonly defaultOpen?: boolean
  /**
   * Called when the columns popup opens or closes.
   * @zh 下拉菜单打开或关闭时调用。
   */
  readonly onOpenChange?: (open: boolean) => void
  /**
   * Handle of the field.
   * @zh 级联选择器的句柄。
   */
  readonly ref?: Ref<SelectRef>
}

/**
 * Single selection (default)
 * The value is the path from the first level to the chosen option, such as `['asia', 'cn', 'shanghai']`; `null`
 * when nothing is chosen.
 * @zh 单选（默认）
 * 值是从第一级到所选选项的路径，如 `['asia', 'cn', 'shanghai']`；没有选择时为 `null`。
 */
interface CascaderSingleProps<V extends SelectValue> extends CascaderCommonProps<V> {
  /**
   * Allows choosing several options; the value becomes an array of paths.
   * @zh 可以选择多个选项，值变为路径的数组。
   */
  readonly multiple?: false
  /**
   * With `multiple`: when all children of an option are chosen, show only the `parent` or only the `child`
   * options.
   * @zh 与 `multiple` 一起使用：某个选项的子选项全部选中时，只显示父选项（`parent`）或只显示子选项（`child`）。
   */
  readonly showChecked?: undefined
  /**
   * Path of the chosen option, from the first level (controlled), such as `['asia', 'cn', 'shanghai']`.
   * `null` keeps it empty, and `undefined` makes it uncontrolled.
   * @zh 所选选项的路径，从第一级开始（受控），如 `['asia', 'cn', 'shanghai']`。
   * `null` 保持空选择，`undefined` 为非受控。
   */
  readonly value?: readonly V[] | null
  /**
   * Initial path (uncontrolled).
   * @zh 初始路径（非受控）。
   */
  readonly defaultValue?: readonly V[] | null
  /**
   * Called with the new path; `null` when cleared.
   * @zh 路径变化时调用；清除时为 `null`。
   */
  readonly onChange?: (value: V[] | null) => void
}

/**
 * Multiple selection: `multiple`
 * Options are chosen with checkboxes, and the value is an array of paths. Choosing an option chooses all its
 * children; `showChecked` decides whether a fully chosen option is kept as one path or as the paths of its children.
 * @zh 多选：`multiple`
 * 用复选框选择选项，值是路径的数组。选中一个选项即选中它的全部子选项；`showChecked` 决定全部选中的选项是作为一条
 * 路径保留，还是展开为各个子选项的路径。
 */
interface CascaderMultipleProps<V extends SelectValue> extends CascaderCommonProps<V> {
  /**
   * Allows choosing several options; the value becomes an array of paths.
   * @zh 可以选择多个选项，值变为路径的数组。
   */
  readonly multiple: true
  /**
   * When all children of an option are chosen, show only the `parent` (the default) or only the `child` options.
   * @zh 某个选项的子选项全部选中时，只显示父选项（`parent`，默认）或只显示子选项（`child`）。
   * @default 'parent'
   */
  readonly showChecked?: 'parent' | 'child'
  /**
   * Paths of the chosen options (controlled); `null` keeps it empty, and `undefined` makes it uncontrolled.
   * @zh 所选选项的路径（受控）；`null` 保持空选择，`undefined` 为非受控。
   */
  readonly value?: readonly (readonly V[])[] | null
  /**
   * Initial paths (uncontrolled).
   * @zh 初始路径（非受控）。
   */
  readonly defaultValue?: readonly (readonly V[])[] | null
  /**
   * Called with the new paths.
   * @zh 路径变化时调用。
   */
  readonly onChange?: (value: V[][]) => void
}

/**
 * Props of Cascader: one path by default, several with `multiple`.
 * @zh Cascader 属性：默认选择一条路径，`multiple` 时选择多条。
 */
export type CascaderProps<V extends SelectValue = string> =
  | CascaderSingleProps<V>
  | CascaderMultipleProps<V>

const cascaderSearchFilter = (
  inputValue: string,
  path: readonly { readonly label?: ReactNode }[],
) => {
  const needle = inputValue.toLowerCase()
  return path.some((option) => extractNodeText(option.label).toLowerCase().includes(needle))
}

const CASCADER_SEARCH = { filter: cascaderSearchFilter }

// 两个重载：多选的签名不是联合类型。属性是联合类型时，单选的 `V | null` 会把多选的数组也当作 V 的候选，
// 字面量数组（`defaultValue={['a']}`）推断出错误的值类型；先匹配多选的签名就没有这个问题（见 test/value-types.typecheck.tsx）
/**
 * Cascader picks a value from options nested in several levels, such as region → city → district or category →
 * subcategory; each level opens in its own column. Add `showSearch` to search across all levels, and `multiple` for
 * several values.
 *
 * **Interaction**: a borderless well by default, like Select. `↓` or `Enter` opens the columns; `↑` / `↓` move within a column,
 * `→` opens the next level and `←` goes back; `Enter` picks the highlighted option; `Esc` closes the columns. Focus
 * stays in the input.
 * @zh 级联选择：从多层嵌套的选项中选择，如地区 → 城市 → 区县、分类 → 子分类，每一层在单独的一列中展开。`showSearch`
 * 跨层级搜索，`multiple` 多选。
 *
 * **交互**：与 Select 一样默认是不描边的填充式。`↓` 或 `Enter` 展开；`↑` / `↓` 在列内移动，`→` 展开下一层，`←` 返回上一层；
 * `Enter` 选中高亮的选项；`Esc` 收起。焦点始终在输入框中。
 * @category Basic
 * @usage Regions and addresses, nested categories, choosing a folder by path
 * @usageZh 地区与地址、多级分类、按路径选择文件夹
 */
export function Cascader<V extends SelectValue = string>(
  props: CascaderMultipleProps<V>,
): JSX.Element
/**
 * Cascader picks a value from options nested in several levels, such as region → city → district or category →
 * subcategory; each level opens in its own column. Add `showSearch` to search across all levels, and `multiple` for
 * several values.
 *
 * **Interaction**: a borderless well by default, like Select. `↓` or `Enter` opens the columns; `↑` / `↓` move within a column,
 * `→` opens the next level and `←` goes back; `Enter` picks the highlighted option; `Esc` closes the columns. Focus
 * stays in the input.
 * @zh 级联选择：从多层嵌套的选项中选择，如地区 → 城市 → 区县、分类 → 子分类，每一层在单独的一列中展开。`showSearch`
 * 跨层级搜索，`multiple` 多选。
 *
 * **交互**：与 Select 一样默认是不描边的填充式。`↓` 或 `Enter` 展开；`↑` / `↓` 在列内移动，`→` 展开下一层，`←` 返回上一层；
 * `Enter` 选中高亮的选项；`Esc` 收起。焦点始终在输入框中。
 * @category Basic
 * @usage Regions and addresses, nested categories, choosing a folder by path
 * @usageZh 地区与地址、多级分类、按路径选择文件夹
 */
export function Cascader<V extends SelectValue = string>(props: CascaderProps<V>): JSX.Element
export function Cascader<V extends SelectValue = string>(props: CascaderProps<V>) {
  const {
    block,
    size,
    showChecked,
    showSearch,
    value,
    defaultValue,
    onChange,
    onOpenChange,
    testId,
    ...rest
  } = props
  const label = useFieldLabel(rest)
  // onChange 是两种用法的函数类型的联合；antd 的取值类型由它的选项类型推导，与 V 对应不上，
  // 在这里按本库的声明转换：一条路径，或路径的数组（清除时 antd 给 undefined）
  const change = onChange as ((value: V[] | V[][] | null) => void) | undefined
  return (
    <AntCascader
      {...(rest as Loose)}
      {...label}
      data-testid={testId}
      showSearch={showSearch ? (CASCADER_SEARCH as never) : undefined}
      onChange={change && ((v: unknown) => change((v ?? null) as V[] | V[][] | null))}
      onOpenChange={onOpenChange ? (next: boolean) => onOpenChange(next) : undefined}
      value={normalizeSelectionValue(value, rest.multiple) as never}
      defaultValue={normalizeSelectionValue(defaultValue, rest.multiple) as never}
      // 静态成员（AntCascader.SHOW_PARENT 等）的值就是这些字符串；不在模块顶层读取，以免打包工具保留整个 Cascader
      showCheckedStrategy={
        showChecked === 'child'
          ? 'SHOW_CHILD'
          : showChecked === 'parent'
            ? 'SHOW_PARENT'
            : undefined
      }
      size={toAntSize(size)}
      className={withInjected(block ? styles.block : undefined, rest)}
    />
  )
}

// —— AutoComplete ——

/**
 * A suggestion of AutoComplete.
 * @zh AutoComplete 的一个建议。
 */
export interface AutoCompleteOption {
  /**
   * Text filled into the field when the suggestion is chosen.
   * @zh 选择这个建议时填入框中的文字。
   */
  readonly value: string
  /**
   * Content shown in the list; `value` by default.
   * @zh 在列表中显示的内容，默认是 `value`。
   */
  readonly label?: ReactNode
}

/** AutoComplete 自有的属性。 */
interface AutoCompleteOwnProps extends FieldAttributes {
  /**
   * The suggestions, usually filtered in `onSearch`.
   * @zh 建议，通常在 `onSearch` 中筛选。
   */
  readonly options?: readonly AutoCompleteOption[]
  /**
   * Current text (controlled).
   * @zh 当前文字（受控）。
   */
  readonly value?: string
  /**
   * Initial text (uncontrolled).
   * @zh 初始文字（非受控）。
   */
  readonly defaultValue?: string
  /**
   * Called with the new text, when typing or choosing a suggestion.
   * @zh 文字变化时调用，包括输入与选择建议。
   */
  readonly onChange?: (value: string) => void
  /**
   * Called with the typed text, to update the suggestions.
   * @zh 输入文字时调用，用于更新建议。
   */
  readonly onSearch?: (text: string) => void
  /**
   * Called when a suggestion is chosen.
   * @zh 选择一个建议时调用。
   */
  readonly onSelect?: (value: string) => void
  /**
   * Filters the suggestions by the typed text: `true` keeps those that contain it (ignoring case), or a function.
   * Leave it out when `onSearch` already filters them.
   * @zh 按输入的文字筛选建议：`true` 保留包含它的建议（不区分大小写），也可以是函数。在 `onSearch` 中已经筛选时省略。
   */
  readonly filterOption?: boolean | ((text: string, option: AutoCompleteOption) => boolean)
  /**
   * Text shown while the field is empty.
   * @zh 框为空时显示的文字。
   */
  readonly placeholder?: string
  /**
   * Shows a clear button while the field has text.
   * @zh 有文字时显示清除按钮。
   */
  readonly allowClear?: boolean
  /**
   * Disables the field.
   * @zh 禁用。
   */
  readonly disabled?: boolean
  /**
   * Fills the width of the container.
   * @zh 占满容器的宽度。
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
   * The suggestion list is open (controlled).
   * @zh 建议列表是否打开（受控）。
   */
  readonly open?: boolean
  /**
   * The suggestion list is open initially.
   * @zh 建议列表初始是否打开。
   */
  readonly defaultOpen?: boolean
  /**
   * Called when the suggestion list opens or closes.
   * @zh 建议列表打开或关闭时调用。
   */
  readonly onOpenChange?: (open: boolean) => void
  /**
   * Handle of the field.
   * @zh 自动补全输入框的句柄。
   */
  readonly ref?: Ref<SelectRef>
}

/**
 * Props of AutoComplete.
 * @zh AutoComplete 属性。
 */
export interface AutoCompleteProps extends AutoCompleteOwnProps {}

const containsText = (text: string, option: AutoCompleteOption) => {
  const needle = text.toLowerCase()
  if (option.value.toLowerCase().includes(needle)) return true
  return extractNodeText(option.label).toLowerCase().includes(needle)
}

/**
 * AutoComplete is a text input that suggests values while typing; unlike Select, any text can be entered. Provide
 * the suggestions with `options`, usually filtered in `onSearch`.
 *
 * **Interaction**: a borderless well by default, like Input. Suggestions open while typing; `↑` / `↓` move the highlight, `Enter`
 * fills in the highlighted suggestion and `Esc` closes the list without changing the text. Focus stays in the
 * input.
 * @zh 自动补全：输入时给出建议的文本输入框；与 Select 不同，可以输入任意文字。建议用 `options` 给出，通常在
 * `onSearch` 中过滤。
 *
 * **交互**：与 Input 一样默认是不描边的填充式。输入时展开建议；`↑` / `↓` 移动高亮，`Enter` 填入高亮的建议，`Esc` 收起建议而不改变
 * 文字。焦点始终在输入框中。
 * @category Basic
 * @usage Email addresses and domains, tags, search with suggestions
 * @usageZh 邮箱地址与域名、标签、带建议的搜索
 */
export function AutoComplete({
  block,
  size,
  filterOption,
  onChange,
  onOpenChange,
  testId,
  ...rest
}: AutoCompleteProps) {
  const label = useFieldLabel(rest)
  return (
    <AntAutoComplete
      {...(rest as Loose)}
      {...label}
      data-testid={testId}
      // 清除时 antd 给 undefined：文字输入的「空」是空字符串
      onChange={onChange ? (v: string | undefined) => onChange(v ?? '') : undefined}
      onOpenChange={onOpenChange ? (next: boolean) => onOpenChange(next) : undefined}
      filterOption={
        filterOption === true
          ? (text: string, option?: AutoCompleteOption) =>
              option ? containsText(text, option) : false
          : typeof filterOption === 'function'
            ? (text: string, option?: AutoCompleteOption) =>
                option ? filterOption(text, option) : false
            : filterOption
      }
      size={toAntSize(size)}
      className={withInjected(block ? styles.block : undefined, rest)}
    />
  )
}
