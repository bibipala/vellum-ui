/**
 * 文本与数字输入：Input（含 Password、Search、TextArea）与 InputNumber。
 * antd 只作为内部实现，对外的属性由本库声明（ADR 0021）。输入类组件默认是填充式（不描边的凹槽：浅中性底配上沿的内阴影，聚焦时亮起为表面色并显示强调色细边与光环），
 * 由 ThemeProvider 的 ConfigProvider 设定。
 */
import type { GetRef } from 'antd'
import { Input as AntInput, InputNumber as AntInputNumber } from 'antd'
import { LoaderCircle, Search } from 'lucide-react'
import type {
  ChangeEvent,
  InputHTMLAttributes,
  JSX,
  KeyboardEvent,
  ReactNode,
  Ref,
  TextareaHTMLAttributes,
} from 'react'
import { useId, useImperativeHandle, useRef } from 'react'
import { useT } from '../i18n/index.ts'
import type { ControlSize } from './basic.tsx'
import { useFieldLabel } from './fieldLabel.ts'
import { Glyph } from './glyph.tsx'
import styles from './inputs.module.css'
import type { NativeProps } from './internal.ts'
import { toAntSize, withInjected } from './internal.ts'
import loadingCss from './loading.module.css'
import hidden from './visually-hidden.module.css'

const cx = (...names: (string | false | undefined)[]) =>
  names.filter(Boolean).join(' ') || undefined

/**
 * Where to put the cursor when focusing a text field: at the `start`, at the `end`, or select `all` of the text.
 * @zh 聚焦文本框时光标的位置：开头（`start`）、末尾（`end`），或选中全部文字（`all`）。
 */
export interface InputFocusOptions {
  /**
   * Cursor position after focusing.
   * @zh 聚焦后光标的位置。
   */
  readonly cursor?: 'start' | 'end' | 'all'
}

/**
 * Handle of Input (and Password, Search): focus, blur, select, and the native element.
 * @zh Input（及 Password、Search）的句柄：聚焦、失焦、选中文字，以及原生元素。
 */
export interface InputRef {
  /**
   * Focuses the field; `cursor` places the cursor or selects the text.
   * @zh 聚焦输入框；`cursor` 指定光标位置或选中文字。
   */
  focus(options?: InputFocusOptions): void
  /**
   * Removes the focus.
   * @zh 移除焦点。
   */
  blur(): void
  /**
   * Selects all text.
   * @zh 选中全部文字。
   */
  select(): void
  /**
   * The native `<input>` element.
   * @zh 原生的 `<input>` 元素。
   */
  readonly input: HTMLInputElement | null
}

/**
 * Handle of Input.TextArea: focus, blur, select, and the native element.
 * @zh Input.TextArea 的句柄：聚焦、失焦、选中文字，以及原生元素。
 */
export interface TextAreaRef {
  /**
   * Focuses the field; `cursor` places the cursor or selects the text.
   * @zh 聚焦输入框；`cursor` 指定光标位置或选中文字。
   */
  focus(options?: InputFocusOptions): void
  /**
   * Removes the focus.
   * @zh 移除焦点。
   */
  blur(): void
  /**
   * Selects all text.
   * @zh 选中全部文字。
   */
  select(): void
  /**
   * The native `<textarea>` element.
   * @zh 原生的 `<textarea>` 元素。
   */
  readonly textarea: HTMLTextAreaElement | null
}

/** 单行输入框共有的自有属性。 */
interface FieldOwnProps {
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
   * Called on every change of the text, with the native change event (`e.target.value`).
   * @zh 文字每次变化时调用，参数是原生的变更事件（`e.target.value`）。
   */
  readonly onChange?: (event: ChangeEvent<HTMLInputElement>) => void
  /**
   * Called when `Enter` is pressed.
   * @zh 按下 `Enter` 时调用。
   */
  readonly onPressEnter?: (event: KeyboardEvent<HTMLInputElement>) => void
  /**
   * Size: `sm` in table rows and toolbars, `lg` for prominent forms.
   * @zh 尺寸：`sm` 用于表格行内与工具栏，`lg` 用于醒目的表单。
   * @default 'md'
   */
  readonly size?: ControlSize
  /**
   * Validation status, usually set by Form.Item: `error` or `warning` colors the field.
   * @zh 校验状态，通常由 Form.Item 设置：`error`、`warning` 时输入框显示对应的颜色。
   */
  readonly status?: 'error' | 'warning'
  /**
   * Appearance: `filled` (a borderless well in the surface, the default), `outlined` (surface background with a thin
   * border) or `borderless` (no background, for fields inside other surfaces such as a command palette).
   * @zh 外观：`filled` 填充式（不描边的凹槽，默认），`outlined` 描边式（表面色底配细描边），`borderless` 无底色
   * （用于命令面板等其他表面内部）。
   * @default 'filled'
   */
  readonly variant?: 'outlined' | 'filled' | 'borderless'
  /**
   * Shows a clear button while the field has text.
   * @zh 有文字时显示清除按钮。
   */
  readonly allowClear?: boolean
  /**
   * Content before the text, inside the field, such as an icon.
   * @zh 文字前面、框内的内容，如图标。
   */
  readonly prefix?: ReactNode
  /**
   * Content after the text, inside the field, such as a unit.
   * @zh 文字后面、框内的内容，如单位。
   */
  readonly suffix?: ReactNode
  /**
   * Largest number of characters, a native attribute: the field does not accept more (typing stops at the limit and
   * pasted text is cut). To let people type more and show an error message instead, leave it out and use a Form
   * rule `{ max, message }`. With `showCount`, the counter shows the limit.
   * @zh 最多字符数，原生属性：输入框不接受更多的字符（输入到上限后无法继续输入，粘贴的文字被截断）。要允许多输入、
   * 改为显示错误提示，不设它，改用 Form 的规则 `{ max, message }`。与 `showCount` 一起使用时，计数显示上限。
   */
  readonly maxLength?: number
  /**
   * Shows a character counter at the end of the field: the number of characters, and the limit with `maxLength`
   * ("12 / 100"). Screen readers do not read it on every keystroke; they read the count, such as "12 of 100
   * characters", as the description of the field when it gets the focus.
   * @zh 在框内末尾显示字数统计：已输入的字符数，有 `maxLength` 时还显示上限（「12 / 100」）。读屏不在每次输入时播报，
   * 而是在聚焦时把字数（如「已输入 12 个字符，最多 100 个」）作为输入框的说明读出。
   */
  readonly showCount?: boolean
}

/** 原生 input 元素的属性中，自有属性已经覆盖或不适用的项。 */
type InputNativeKeys = 'size' | 'prefix' | 'type' | 'color'

/** Input 自有的属性。 */
interface InputOwnProps extends FieldOwnProps {
  /**
   * Native input type, such as `email`, `tel` or `url`. The date and time types show the browser's own picker;
   * prefer DatePicker and TimePicker for a consistent look.
   * @zh 原生输入类型，如 `email`、`tel`、`url`。日期与时间类型显示浏览器自带的选择器；外观要统一时用 DatePicker、TimePicker。
   * @default 'text'
   */
  readonly type?:
    | 'text'
    | 'email'
    | 'tel'
    | 'url'
    | 'search'
    | 'date'
    | 'datetime-local'
    | 'time'
    | 'month'
  /**
   * Tabular numbers for numeric input such as amounts, quantities and reference numbers: every digit has the same
   * width, which makes values easy to align and check (same as `<Text numeric>`).
   * @zh 等宽数字：金额、数量、编号等数字输入，数字位宽一致便于对齐与核对（与 `<Text numeric>` 一致）。
   */
  readonly numeric?: boolean
  /**
   * Handle of the field.
   * @zh 输入框的句柄。
   */
  readonly ref?: Ref<InputRef>
}

/**
 * Props of Input.
 * @zh Input 属性。
 */
export interface InputProps
  extends InputOwnProps,
    Omit<NativeProps<InputHTMLAttributes<HTMLInputElement>, InputOwnProps>, InputNativeKeys> {}

/** Input.Password 自有的属性。 */
interface InputPasswordOwnProps extends FieldOwnProps {
  /**
   * Shows the button that toggles between hidden and visible text.
   * @zh 显示切换明文与密文的按钮。
   * @default true
   */
  readonly visibilityToggle?: boolean
  /**
   * Handle of the field.
   * @zh 输入框的句柄。
   */
  readonly ref?: Ref<InputRef>
}

/**
 * Props of Input.Password.
 * @zh Input.Password 属性。
 */
export interface InputPasswordProps
  extends InputPasswordOwnProps,
    Omit<
      NativeProps<InputHTMLAttributes<HTMLInputElement>, InputPasswordOwnProps>,
      InputNativeKeys
    > {}

/**
 * Where a search of Input.Search comes from.
 * @zh Input.Search 的一次搜索来自哪里。
 */
export interface InputSearchInfo {
  /**
   * `input`: `Enter` was pressed; `clear`: the clear button was clicked.
   * @zh `input`：按了回车；`clear`：点了清除按钮。
   */
  readonly source: 'input' | 'clear'
}

/** Input.Search 自有的属性。 */
interface InputSearchOwnProps extends FieldOwnProps {
  /**
   * Custom content before the text, replacing the default search icon while not `loading`; pass `null` to omit it.
   * @zh 文字前面、框内的自定义内容，非 `loading` 时替换默认的搜索图标；传 `null` 不显示。
   */
  readonly prefix?: ReactNode
  /**
   * Search: called with the current text when `Enter` is pressed, and with an empty string when the clear button of
   * `allowClear` is clicked (`info.source` is `clear`). `Enter` while composing text with an input method, and while
   * `loading`, does not search.
   * @zh 搜索：按回车时以当前文字调用；`allowClear` 时点清除按钮以空字符串调用（`info.source` 为 `clear`）。
   * 输入法组字过程中的回车、`loading` 期间的回车不触发。
   */
  readonly onSearch?: (value: string, info: InputSearchInfo) => void
  /**
   * Searching: the leading icon in the field becomes a spinning loading indicator, and `Enter` does not search again
   * meanwhile.
   * @zh 搜索中：框内前面的图标换成转动的加载指示，期间回车不重复触发。
   */
  readonly loading?: boolean
  /**
   * Handle of the field.
   * @zh 输入框的句柄。
   */
  readonly ref?: Ref<InputRef>
}

/**
 * Props of Input.Search.
 * @zh Input.Search 属性。
 */
export interface InputSearchProps
  extends InputSearchOwnProps,
    Omit<
      NativeProps<InputHTMLAttributes<HTMLInputElement>, InputSearchOwnProps>,
      InputNativeKeys
    > {}

/** Input.TextArea 自有的属性。 */
interface InputTextAreaOwnProps {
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
   * Called on every change of the text, with the native change event (`e.target.value`).
   * @zh 文字每次变化时调用，参数是原生的变更事件（`e.target.value`）。
   */
  readonly onChange?: (event: ChangeEvent<HTMLTextAreaElement>) => void
  /**
   * Called when `Enter` is pressed.
   * @zh 按下 `Enter` 时调用。
   */
  readonly onPressEnter?: (event: KeyboardEvent<HTMLTextAreaElement>) => void
  /**
   * Size: `sm` in table rows and toolbars, `lg` for prominent forms.
   * @zh 尺寸：`sm` 用于表格行内与工具栏，`lg` 用于醒目的表单。
   * @default 'md'
   */
  readonly size?: ControlSize
  /**
   * Grows with the content: `true`, or the smallest and largest number of rows.
   * @zh 随内容增高：`true`，或最少与最多的行数。
   */
  readonly autoSize?: boolean | { readonly minRows?: number; readonly maxRows?: number }
  /**
   * Validation status, usually set by Form.Item.
   * @zh 校验状态，通常由 Form.Item 设置。
   */
  readonly status?: 'error' | 'warning'
  /**
   * Appearance: `filled` (a borderless well in the surface, the default), `outlined` (surface background with a thin
   * border) or `borderless`.
   * @zh 外观：`filled` 填充式（不描边的凹槽，默认），`outlined` 描边式（表面色底配细描边）或 `borderless` 无底色。
   * @default 'filled'
   */
  readonly variant?: 'outlined' | 'filled' | 'borderless'
  /**
   * Shows a clear button while the field has text.
   * @zh 有文字时显示清除按钮。
   */
  readonly allowClear?: boolean
  /**
   * Largest number of characters, a native attribute: the field does not accept more (typing stops at the limit and
   * pasted text is cut). To let people type more and show an error message instead, leave it out and use a Form
   * rule `{ max, message }`. With `showCount`, the counter shows the limit.
   * @zh 最多字符数，原生属性：输入框不接受更多的字符（输入到上限后无法继续输入，粘贴的文字被截断）。要允许多输入、
   * 改为显示错误提示，不设它，改用 Form 的规则 `{ max, message }`。与 `showCount` 一起使用时，计数显示上限。
   */
  readonly maxLength?: number
  /**
   * Shows a character counter at the end of the field: the number of characters, and the limit with `maxLength`
   * ("12 / 100"). Screen readers do not read it on every keystroke; they read the count, such as "12 of 100
   * characters", as the description of the field when it gets the focus.
   * @zh 在框内末尾显示字数统计：已输入的字符数，有 `maxLength` 时还显示上限（「12 / 100」）。读屏不在每次输入时播报，
   * 而是在聚焦时把字数（如「已输入 12 个字符，最多 100 个」）作为输入框的说明读出。
   */
  readonly showCount?: boolean
  /**
   * Handle of the field.
   * @zh 输入框的句柄。
   */
  readonly ref?: Ref<TextAreaRef>
}

/**
 * Props of Input.TextArea.
 * @zh Input.TextArea 属性。
 */
export interface InputTextAreaProps
  extends InputTextAreaOwnProps,
    Omit<
      NativeProps<TextareaHTMLAttributes<HTMLTextAreaElement>, InputTextAreaOwnProps>,
      'color'
    > {}

// antd 的属性类型与本库的声明在结构上兼容，但 antd 的泛型与重载让直接传递很繁琐：内部统一转成宽松的对象再交给 antd
type Loose = Record<string, unknown>

/**
 * 字数统计：可见的「12 / 100」对读屏隐藏（逐字播报太吵）；另有一段只给读屏的完整说明，作为输入框的
 * `aria-describedby`，聚焦时读出当前字数。返回交给 antd 的 `showCount` 与要合并的 `aria-describedby`。
 */
function useCount(
  showCount: boolean | undefined,
  describedBy: string | undefined,
): { showCount?: { formatter: (info: { count: number; maxLength?: number }) => ReactNode } } & {
  'aria-describedby'?: string
} {
  const t = useT()
  const id = useId()
  if (!showCount) return describedBy ? { 'aria-describedby': describedBy } : {}
  return {
    'aria-describedby': [describedBy, id].filter(Boolean).join(' '),
    showCount: {
      formatter: ({ count, maxLength }) => (
        <>
          <span aria-hidden="true">
            {maxLength === undefined ? count : `${count} / ${maxLength}`}
          </span>
          <span id={id} className={hidden.hidden}>
            {maxLength === undefined
              ? t('input.countNoMax', { count })
              : t('input.count', { count, max: maxLength })}
          </span>
        </>
      ),
    },
  }
}

function InputRoot({ numeric, size, showCount, ...rest }: InputProps) {
  const label = useFieldLabel(rest)
  const count = useCount(showCount, label['aria-describedby'] ?? rest['aria-describedby'])
  return (
    <AntInput
      {...(rest as Loose)}
      {...label}
      {...count}
      size={toAntSize(size)}
      className={withInjected(cx(numeric && styles.numeric, showCount && styles.counted), rest)}
    />
  )
}

function InputPassword({ size, showCount, ...rest }: InputPasswordProps) {
  const label = useFieldLabel(rest)
  const count = useCount(showCount, label['aria-describedby'] ?? rest['aria-describedby'])
  return (
    <AntInput.Password
      {...(rest as Loose)}
      {...label}
      {...count}
      size={toAntSize(size)}
      className={withInjected(showCount ? styles.counted : undefined, rest)}
    />
  )
}

function InputSearch({
  onSearch,
  loading,
  onPressEnter,
  onChange,
  onCompositionStart,
  onCompositionEnd,
  size,
  showCount,
  prefix,
  ...rest
}: InputSearchProps) {
  // 输入法组字时的回车用于确认候选词，不是搜索；WebKitGTK 上确认候选词的 Enter 可能在 compositionend 后 50ms 内到达
  const composing = useRef(false)
  const compositionEnded = useRef<{ readonly at: number; readonly trusted: boolean } | null>(null)
  const label = useFieldLabel(rest)
  const count = useCount(showCount, label['aria-describedby'] ?? rest['aria-describedby'])
  const leadingPrefix = loading ? (
    <span className={styles.searchIcon} aria-hidden="true">
      <span className={loadingCss.spin}>
        <Glyph icon={LoaderCircle} />
      </span>
    </span>
  ) : prefix !== undefined ? (
    prefix
  ) : (
    <span className={styles.searchIcon} aria-hidden="true">
      <Glyph icon={Search} />
    </span>
  )
  return (
    <AntInput
      // type=search：读屏识别为搜索框；antd 已隐藏浏览器自带的清除按钮
      type="search"
      enterKeyHint="search"
      {...(rest as Loose)}
      {...label}
      {...count}
      className={withInjected(showCount ? styles.counted : undefined, rest)}
      size={toAntSize(size)}
      prefix={leadingPrefix}
      onCompositionStart={(e) => {
        composing.current = true
        compositionEnded.current = null
        onCompositionStart?.(e)
      }}
      onCompositionEnd={(e) => {
        composing.current = false
        if (e?.nativeEvent) {
          compositionEnded.current = {
            at: performance.now(),
            trusted: e.nativeEvent.isTrusted,
          }
        }
        onCompositionEnd?.(e)
      }}
      onPressEnter={(e) => {
        const native = e?.nativeEvent
        const ended = compositionEnded.current
        const justEnded =
          ended !== null &&
          native !== undefined &&
          native.isTrusted === ended.trusted &&
          performance.now() - ended.at < 50
        if (
          composing.current ||
          native?.isComposing ||
          e?.keyCode === 229 ||
          native?.keyCode === 229 ||
          justEnded ||
          loading
        ) {
          if (justEnded) compositionEnded.current = null
          return
        }
        onPressEnter?.(e)
        onSearch?.(e.currentTarget.value, { source: 'input' })
      }}
      onChange={(e) => {
        onChange?.(e)
        // antd 的清除按钮以 click 事件调用 onChange，此时输入框的值已是空字符串
        if (e.type === 'click' && !loading) onSearch?.(e.target.value, { source: 'clear' })
      }}
    />
  )
}

function InputTextArea({ ref, size, showCount, ...props }: InputTextAreaProps) {
  const inner = useRef<GetRef<typeof AntInput.TextArea>>(null)
  // antd 的引用把原生元素藏在 resizableTextArea.textArea 里：对外给出本库的句柄
  useImperativeHandle(
    ref,
    () => ({
      focus: (options) => inner.current?.focus(options),
      blur: () => inner.current?.blur(),
      select: () => inner.current?.resizableTextArea?.textArea?.select(),
      get textarea() {
        return inner.current?.resizableTextArea?.textArea ?? null
      },
    }),
    [],
  )
  const label = useFieldLabel(props)
  const count = useCount(showCount, label['aria-describedby'] ?? props['aria-describedby'])
  return (
    <AntInput.TextArea
      ref={inner}
      {...(props as Loose)}
      {...label}
      {...count}
      size={toAntSize(size)}
      className={withInjected(showCount ? styles.counted : undefined, props)}
    />
  )
}

/**
 * Input and its static members.
 * @zh Input 及其静态成员。
 */
export interface InputComponent {
  /**
   * Renders a single-line text input.
   * @zh 渲染单行输入框。
   */
  (props: InputProps): JSX.Element
  /**
   * Password input: the text is masked, and a button at the end of the field shows it as plain text
   * (`visibilityToggle`, on by default). Otherwise the same as Input.
   * @zh 密码输入框：文字以掩码显示，框内末尾的按钮可以切换为明文（`visibilityToggle`，默认开启）。其余与 Input 相同。
   */
  readonly Password: (props: InputPasswordProps) => JSX.Element
  /**
   * Search input: a search icon at the start of the field and no attached button. `Enter` calls `onSearch` with the
   * text (not while an input method is composing, nor while `loading`); with `allowClear`, the clear button calls it
   * with an empty string. `loading` turns the icon into a spinning loading indicator. Renders `type="search"`, so
   * screen readers announce a search field.
   * @zh 搜索输入框：框内前面有搜索图标，没有附着的按钮。按 `Enter` 以当前文字调用 `onSearch`（输入法组字中、
   * `loading` 期间不触发）；`allowClear` 时点清除按钮以空字符串调用。`loading` 时图标换成转动的加载指示。输出
   * `type="search"`，读屏会播报为搜索框。
   */
  readonly Search: (props: InputSearchProps) => JSX.Element
  /**
   * Multi-line text input, such as for descriptions and comments; `autoSize` makes it grow with the content. Its ref
   * is a handle (`TextAreaRef`) with `focus`, `blur`, `select` and the native `textarea`.
   * @zh 多行输入框，如用于描述、备注；`autoSize` 让它随内容增高。它的 ref 是句柄（`TextAreaRef`），含 `focus`、`blur`、
   * `select` 与原生的 `textarea`。
   */
  readonly TextArea: (props: InputTextAreaProps) => JSX.Element
}

/**
 * Single-line text input. Use `Input.Password` for passwords, `Input.Search` for searching and `Input.TextArea`
 * for multi-line text. By default, the field is a borderless well in the surface (a light neutral fill with a faint
 * inner shadow); on focus it lights up to the surface color with an accent border and a focus halo. Use
 * `variant="outlined"` for a surface background with a thin border.
 *
 * `Input.Search` shows the search icon at the start of the field and has no attached button: pressing `Enter`
 * searches, and clearing the field with `allowClear` also calls `onSearch`.
 * @zh 输入框：单行文本输入。`Input.Password` 输入密码，`Input.Search` 用于搜索，`Input.TextArea` 输入多行文本。
 * 默认是不描边的凹槽（浅中性底配极淡的内阴影），聚焦时亮起为表面色并显示强调色细边与光环。用 `variant="outlined"` 可改为表面色底配细描边。
 *
 * `Input.Search` 的搜索图标在框内前面，没有附着的按钮：按回车搜索，`allowClear` 时清空也会触发 `onSearch`。
 * @category Basic
 * @usage Form fields, search fields in toolbars, entering a name in a dialog
 * @usageZh 表单字段、工具栏中的搜索框、弹窗内的名称输入
 */
export const Input: InputComponent = /* @__PURE__ */ Object.assign(InputRoot, {
  Password: InputPassword,
  Search: InputSearch,
  TextArea: InputTextArea,
})

// —— InputNumber ——

/**
 * Handle of InputNumber: focus, blur, select, and the native elements.
 * @zh InputNumber 的句柄：聚焦、失焦、选中文字，以及原生元素。
 */
export interface InputNumberRef {
  /**
   * Focuses the field; `cursor` places the cursor or selects the text.
   * @zh 聚焦输入框；`cursor` 指定光标位置或选中文字。
   */
  focus(options?: InputFocusOptions): void
  /**
   * Removes the focus.
   * @zh 移除焦点。
   */
  blur(): void
  /**
   * Selects all text.
   * @zh 选中全部文字。
   */
  select(): void
  /**
   * The native `<input>` element.
   * @zh 原生的 `<input>` 元素。
   */
  readonly input: HTMLInputElement | null
  /**
   * The outer element of the field.
   * @zh 输入框的外层元素。
   */
  readonly nativeElement?: HTMLElement | null
}

/** InputNumber 的两种取值方式共有的属性。 */
interface InputNumberCommonProps {
  /**
   * Number of decimal places shown and kept.
   * @zh 显示并保留的小数位数。
   */
  readonly precision?: number
  /**
   * Shows the step buttons.
   * @zh 显示步进按钮。
   * @default true
   */
  readonly controls?: boolean
  /**
   * Size: `sm` in table rows and toolbars, `lg` for prominent forms.
   * @zh 尺寸：`sm` 用于表格行内与工具栏，`lg` 用于醒目的表单。
   * @default 'md'
   */
  readonly size?: ControlSize
  /**
   * Validation status, usually set by Form.Item.
   * @zh 校验状态，通常由 Form.Item 设置。
   */
  readonly status?: 'error' | 'warning'
  /**
   * Appearance: `filled` (a borderless well in the surface, the default), `outlined` (surface background with a thin
   * border) or `borderless` (no background, for fields inside other surfaces).
   * @zh 外观：`filled` 填充式（不描边的凹槽，默认），`outlined` 描边式（表面色底配细描边）或 `borderless` 无底色
   * （用于其他表面内部）。
   * @default 'filled'
   */
  readonly variant?: 'outlined' | 'filled' | 'borderless'
  /**
   * Shows a clear button while the field has a value.
   * @zh 有值时显示清除按钮。
   * @default false
   */
  readonly allowClear?: boolean
  /**
   * Content before the number, inside the field, such as a currency symbol. The field grows by the width of the
   * prefix, so the number keeps the room it has without one.
   * @zh 数字前面、框内的内容，如货币符号。输入框随前缀加宽，数字的可用宽度与没有前缀时相同。
   */
  readonly prefix?: ReactNode
  /**
   * Content after the number, inside the field, such as a unit. The field grows by the width of the suffix, so
   * the number keeps the room it has without one.
   * @zh 数字后面、框内的内容，如单位。输入框随后缀加宽，数字的可用宽度与没有后缀时相同。
   */
  readonly suffix?: ReactNode
  /**
   * Called when `Enter` is pressed.
   * @zh 按下 `Enter` 时调用。
   */
  readonly onPressEnter?: (event: KeyboardEvent<HTMLInputElement>) => void
  /**
   * Fills the width of the container (like Select and DatePicker); by default the field is just wide enough for a
   * number of about eight digits and its prefix or suffix.
   * @zh 占满容器的宽度（与 Select、DatePicker 相同）；默认宽度只够放大约八位的数字与前后缀。
   * @default false
   */
  readonly block?: boolean
  /**
   * Handle of the field.
   * @zh 输入框的句柄。
   */
  readonly ref?: Ref<InputNumberRef>
}

/**
 * Number value (default)
 * For ordinary numeric values such as days, ports and counts: `value`, `defaultValue`, `min`, `max` and `step` are
 * numbers, and `onChange` receives a number (`null` when the field is emptied).
 * @zh 以 number 取值（默认）
 * 用于天数、端口、数量等普通数值：`value`、`defaultValue`、`min`、`max`、`step` 都是 number，`onChange` 收到
 * number（清空时为 `null`）。
 */
interface InputNumberAsNumber extends InputNumberCommonProps {
  /**
   * Passes the value as a decimal string instead of a number. Use it for exact values such as amounts: the value
   * never goes through floating point, and `min`, `max` and `step` are strings too.
   * @zh 以十进制字符串而不是 number 传递值。金额等精确值用它：值不经过浮点，`min`、`max`、`step` 也是字符串。
   */
  readonly decimal?: false
  /**
   * Current value (controlled); `null` when empty.
   * @zh 当前值（受控）；为空时是 `null`。
   */
  readonly value?: number | null
  /**
   * Initial value (uncontrolled).
   * @zh 初始值（非受控）。
   */
  readonly defaultValue?: number | null
  /**
   * Called with the new value; `null` when the field is emptied.
   * @zh 值变化时调用；清空时是 `null`。
   */
  readonly onChange?: (value: number | null) => void
  /**
   * Smallest value.
   * @zh 最小值。
   */
  readonly min?: number
  /**
   * Largest value.
   * @zh 最大值。
   */
  readonly max?: number
  /**
   * Step of the buttons and the arrow keys.
   * @zh 步进按钮与方向键的步长。
   * @default 1
   */
  readonly step?: number
}

/**
 * Decimal string value: `decimal`
 * For exact values such as amounts and quantities: `value`, `defaultValue`, `min`, `max` and `step` are decimal
 * strings such as `"1280.50"`, `onChange` receives a decimal string (`null` when the field is emptied), and the value
 * never goes through floating point.
 * @zh 以十进制字符串取值：`decimal`
 * 用于金额、数量等精确值：`value`、`defaultValue`、`min`、`max`、`step` 都是十进制字符串，如 `"1280.50"`，`onChange`
 * 收到十进制字符串（清空时为 `null`），值不经过浮点。
 */
interface InputNumberAsDecimal extends InputNumberCommonProps {
  /**
   * Passes the value as a decimal string.
   * @zh 以十进制字符串传递值。
   */
  readonly decimal: true
  /**
   * Current value as a decimal string (controlled), such as `"1280.50"`; `null` when empty.
   * @zh 当前值（受控），十进制字符串，如 `"1280.50"`；为空时是 `null`。
   */
  readonly value?: string | null
  /**
   * Initial value (uncontrolled).
   * @zh 初始值（非受控）。
   */
  readonly defaultValue?: string | null
  /**
   * Called with the new value as a decimal string; `null` when the field is emptied.
   * @zh 值变化时调用，参数是十进制字符串；清空时是 `null`。
   */
  readonly onChange?: (value: string | null) => void
  /**
   * Smallest value, as a decimal string.
   * @zh 最小值，十进制字符串。
   */
  readonly min?: string
  /**
   * Largest value, as a decimal string.
   * @zh 最大值，十进制字符串。
   */
  readonly max?: string
  /**
   * Step, as a decimal string such as `"0.01"`.
   * @zh 步长，十进制字符串，如 `"0.01"`。
   * @default '1'
   */
  readonly step?: string
}

/** 原生 input 元素的属性中，InputNumber 自有属性已经覆盖或不适用的项。 */
type InputNumberNativeKeys =
  | keyof InputNumberAsNumber
  | keyof InputNumberAsDecimal
  | 'type'
  | 'color'
  | 'prefix'

/**
 * Props of InputNumber: a number by default, or a decimal string with `decimal`.
 * @zh InputNumber 属性：默认以 number 取值，`decimal` 时以十进制字符串取值。
 */
export type InputNumberProps = (InputNumberAsNumber | InputNumberAsDecimal) &
  Omit<InputHTMLAttributes<HTMLInputElement>, 'className' | 'style' | InputNumberNativeKeys>

const isRenderable = (node: ReactNode) =>
  node !== undefined && node !== null && node !== false && node !== ''

/**
 * Numeric input with step buttons and tabular numbers. For exact values such as amounts and quantities, add
 * `decimal`: the value is passed as a decimal string and never goes through floating point.
 * @zh 数字输入框：带步进按钮，数字使用等宽字形。金额、数量等精确值加 `decimal`：以十进制字符串传递，不经过浮点。
 * @category Basic
 * @usage Numeric settings such as days, time limits, quantities and sort order
 * @usageZh 天数、时限、数量、排序号等数值设置
 */
export function InputNumber(props: InputNumberProps) {
  const { decimal, size, block, ref, ...rest } = props
  const inner = useRef<GetRef<typeof AntInputNumber>>(null)
  // antd 的 InputNumber 引用是对原生 input 的 Proxy：对外给出与 InputRef 对齐的句柄
  useImperativeHandle(ref, () => {
    const getInput = () => {
      const root = inner.current?.nativeElement
      return (
        root?.querySelector<HTMLInputElement>('input[role="spinbutton"]') ??
        root?.querySelector<HTMLInputElement>('input') ??
        null
      )
    }
    return {
      focus: (options) => inner.current?.focus(options),
      blur: () => inner.current?.blur(),
      select: () => {
        const el = getInput()
        if (el) el.select()
        else inner.current?.select?.()
      },
      get input() {
        return getInput()
      },
      get nativeElement() {
        return inner.current?.nativeElement ?? null
      },
    }
  }, [])
  const label = useFieldLabel(rest)
  const hasAffix =
    isRenderable(rest.prefix) || isRenderable(rest.suffix) || Boolean(rest.allowClear)
  const own = [
    styles.numeric,
    block ? styles.block : undefined,
    hasAffix ? styles.numberAffix : undefined,
  ]
  return (
    <AntInputNumber
      ref={inner}
      {...(rest as Loose)}
      {...label}
      stringMode={decimal === true}
      size={toAntSize(size)}
      className={withInjected(own.filter(Boolean).join(' '), rest)}
    />
  )
}
