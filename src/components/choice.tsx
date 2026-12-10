/**
 * 选择类控件：Checkbox、Radio、Switch、Segmented。
 * 纯原生 React 19 + CSS Modules 实现，对外的属性由本库声明（ADR 0021）：值类控件的 `onChange` 直接收到新值。
 */
import { LoaderCircle } from 'lucide-react'
import type {
  ButtonHTMLAttributes,
  ChangeEvent,
  CSSProperties,
  HTMLAttributes,
  InputHTMLAttributes,
  JSX,
  MouseEvent,
  ReactNode,
  Ref,
  RefObject,
} from 'react'
import {
  Children,
  createContext,
  isValidElement,
  useCallback,
  useContext,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from 'react'
import { ThemeBaseContext } from '../theme/context.ts'
import type { ControlSize } from './basic.tsx'
import styles from './choice.module.css'
import { useFieldLabel } from './fieldLabel.ts'
import { useFormDisabled } from './formContext.ts'
import type { IconComponent } from './glyph.tsx'
import { Glyph } from './glyph.tsx'
import { AnyIcon } from './Icon.tsx'
import type { IconName } from './iconNames.ts'
import type { NativeProps } from './internal.ts'
import { useIsoLayoutEffect, withInjected } from './internal.ts'
import loadingCss from './loading.module.css'
import { useComposedRefs } from './refs.ts'
import { placeThumb } from './slidingThumb.ts'
import hidden from './visually-hidden.module.css'

const EMPTY_VALUES: readonly never[] = Object.freeze([])

/** 受控 / 非受控统一状态：当外部受控值从有值变回 undefined（如 Form.Item resetFields）时同步回到默认态。 */
function useControllableState<T>(
  controlled: T | undefined,
  fallback: T,
): readonly [T, (next: T) => void] {
  const isControlled = controlled !== undefined
  const [wasControlled, setWasControlled] = useState(isControlled)
  const [inner, setInner] = useState<T>(fallback)
  if (wasControlled !== isControlled) {
    setWasControlled(isControlled)
    if (wasControlled && !isControlled && !Object.is(inner, fallback)) {
      setInner(fallback)
    }
  }
  const value = isControlled ? controlled : inner
  const setValue = useCallback(
    (next: T) => {
      if (!isControlled) setInner(next)
    },
    [isControlled],
  )
  return [value, setValue] as const
}

function optionKey(value: unknown, index: number): string {
  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
    return `${typeof value}:${String(value)}`
  }
  return `idx:${index}`
}

function normalizeChoiceOption<V>(option: V | ChoiceOption<V>): ChoiceOption<V> {
  if (typeof option === 'object' && option !== null && 'value' in option) {
    return option as ChoiceOption<V>
  }
  return { value: option as V, label: String(option) }
}

/**
 * An option of Checkbox.Group, Radio.Group or Segmented.
 * @zh Checkbox.Group、Radio.Group、Segmented 的一个选项。
 */
export interface ChoiceOption<V> {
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
   * The option cannot be chosen.
   * @zh 选项不可选。
   */
  readonly disabled?: boolean
}

// —— Checkbox ——

interface CheckboxGroupContextValue {
  readonly value: readonly unknown[]
  readonly disabled: boolean
  readonly name?: string
  readonly toggle: (optionValue: unknown, checked: boolean) => void
}

const CheckboxGroupContext = createContext<CheckboxGroupContextValue | null>(null)

/** Checkbox 自有的属性。 */
interface CheckboxOwnProps {
  /**
   * Checked (controlled).
   * @zh 是否勾选（受控）。
   */
  readonly checked?: boolean
  /**
   * Initially checked (uncontrolled).
   * @zh 初始是否勾选（非受控）。
   */
  readonly defaultChecked?: boolean
  /**
   * Partly checked, such as a "select all" box when only some items are selected. Only the appearance changes;
   * `checked` still decides the value.
   * @zh 部分勾选，如只选中了一部分时的「全选」框。只改变外观，值仍由 `checked` 决定。
   */
  readonly indeterminate?: boolean
  /**
   * Called with the new checked state.
   * @zh 勾选状态变化时调用，参数是新的勾选状态。
   */
  readonly onChange?: (checked: boolean) => void
  /**
   * Label next to the box; clicking it toggles the box.
   * @zh 复选框旁边的文字，点击它也会切换勾选。
   */
  readonly children?: ReactNode
  /**
   * The native `<input type="checkbox">`.
   * @zh 原生的 `<input type="checkbox">`。
   */
  readonly ref?: Ref<HTMLInputElement>
}

/**
 * Props of Checkbox.
 * @zh Checkbox 属性。
 */
export interface CheckboxProps
  extends CheckboxOwnProps,
    Omit<NativeProps<InputHTMLAttributes<HTMLInputElement>, CheckboxOwnProps>, 'type' | 'color'> {}

/** Checkbox.Group 自有的属性。 */
interface CheckboxGroupOwnProps<V> {
  /**
   * The options: plain values (shown as text) or option objects.
   * @zh 选项：直接是值（显示为文字），或选项对象。
   */
  readonly options: readonly (V | ChoiceOption<V>)[]
  /**
   * Values of the checked options (controlled).
   * @zh 已勾选的选项的值（受控）。
   */
  readonly value?: readonly V[]
  /**
   * Initially checked values (uncontrolled).
   * @zh 初始勾选的值（非受控）。
   */
  readonly defaultValue?: readonly V[]
  /**
   * Called with the values of the checked options, in the order of `options`.
   * @zh 勾选变化时调用，参数是已勾选的选项的值，按 `options` 的顺序。
   */
  readonly onChange?: (value: V[]) => void
  /**
   * Disables all options.
   * @zh 禁用全部选项。
   */
  readonly disabled?: boolean
  /**
   * Name of the native checkboxes, for form submission.
   * @zh 原生复选框的 name，用于表单提交。
   */
  readonly name?: string
}

/**
 * Props of Checkbox.Group.
 * @zh Checkbox.Group 属性。
 */
export interface CheckboxGroupProps<V = string>
  extends CheckboxGroupOwnProps<V>,
    Omit<
      NativeProps<HTMLAttributes<HTMLDivElement>, CheckboxGroupOwnProps<V>>,
      'defaultChecked' | 'color'
    > {}

function CheckboxRoot({
  checked,
  defaultChecked,
  indeterminate,
  onChange,
  children,
  disabled,
  name,
  ref,
  ...rest
}: CheckboxProps) {
  const group = useContext(CheckboxGroupContext)
  const formDisabled = useFormDisabled()
  const innerRef = useRef<HTMLInputElement | null>(null)
  const composedRef = useComposedRefs(innerRef, ref)
  // 带文字的复选框以文字为名称，SettingRow 不覆盖
  const label = useFieldLabel(rest, children !== undefined)

  const inGroup = group !== null && checked === undefined && rest.value !== undefined
  const groupChecked = inGroup ? group.value.includes(rest.value) : undefined
  const [standaloneChecked, setStandaloneChecked] = useControllableState(
    checked,
    Boolean(defaultChecked),
  )
  const isChecked = inGroup ? Boolean(groupChecked) : standaloneChecked
  const isDisabled = Boolean(disabled ?? (group?.disabled || formDisabled))
  const effectiveName = name ?? group?.name

  useIsoLayoutEffect(() => {
    if (innerRef.current) innerRef.current.indeterminate = Boolean(indeterminate)
  }, [indeterminate, ref])

  const handleChange = (e: ChangeEvent<HTMLInputElement>) => {
    if (isDisabled) return
    const next = e.target.checked
    if (inGroup) {
      group.toggle(rest.value, next)
    } else {
      setStandaloneChecked(next)
    }
    onChange?.(next)
  }

  const injectedStyle = (rest as { style?: CSSProperties }).style

  return (
    <label
      className={withInjected(styles.choiceLabel, rest)}
      style={injectedStyle}
      data-checked={isChecked ? '' : undefined}
      data-indeterminate={indeterminate ? '' : undefined}
      data-disabled={isDisabled ? '' : undefined}
    >
      <span className={styles.checkboxBox} data-vl-checkbox="">
        <input
          {...rest}
          {...label}
          ref={composedRef}
          type="checkbox"
          className={styles.nativeInput}
          style={undefined}
          checked={isChecked}
          disabled={isDisabled}
          name={effectiveName}
          onChange={handleChange}
        />
        <span className={styles.checkboxMark} data-vl-checkbox-mark="" aria-hidden="true">
          {indeterminate ? (
            <svg className={styles.checkboxIcon} viewBox="0 0 12 12" fill="none" aria-hidden="true">
              <path d="M2.5 6H9.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
            </svg>
          ) : (
            <svg className={styles.checkboxIcon} viewBox="0 0 12 12" fill="none" aria-hidden="true">
              <path
                d="M2.5 6.2L5 8.7L9.5 3.5"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          )}
        </span>
      </span>
      {children !== undefined && <span className={styles.choiceText}>{children}</span>}
    </label>
  )
}

function CheckboxGroup<V = string>({
  options,
  value,
  defaultValue,
  onChange,
  disabled,
  name,
  children,
  ...rest
}: CheckboxGroupProps<V>) {
  const formDisabled = useFormDisabled()
  const label = useFieldLabel(rest)
  const isGroupDisabled = Boolean(disabled ?? formDisabled)
  const normalizedOptions = useMemo(() => options.map(normalizeChoiceOption), [options])
  const [selected, setSelected] = useControllableState<readonly V[]>(
    value,
    defaultValue ?? (EMPTY_VALUES as readonly V[]),
  )

  const toggle = useCallback(
    (optionValue: unknown, nextChecked: boolean) => {
      if (isGroupDisabled) return
      const set = new Set<unknown>(selected)
      if (nextChecked) set.add(optionValue)
      else set.delete(optionValue)
      const next: V[] = []
      const seen = new Set<unknown>()
      for (const opt of normalizedOptions) {
        if (set.has(opt.value) && !seen.has(opt.value)) {
          next.push(opt.value)
          seen.add(opt.value)
        }
      }
      // 保留不在 options 中的已选值（如子元素组合用法）
      for (const v of set) {
        if (!seen.has(v)) {
          next.push(v as V)
          seen.add(v)
        }
      }
      setSelected(next)
      onChange?.(next)
    },
    [isGroupDisabled, selected, normalizedOptions, setSelected, onChange],
  )

  const ctx = useMemo<CheckboxGroupContextValue>(
    () => ({ value: selected, disabled: isGroupDisabled, name, toggle }),
    [selected, isGroupDisabled, name, toggle],
  )

  const injectedStyle = (rest as { style?: CSSProperties }).style

  return (
    <CheckboxGroupContext.Provider value={ctx}>
      {/* biome-ignore lint/a11y/useSemanticElements: CheckboxGroupProps 继承 HTMLAttributes<HTMLDivElement>，保持 div + role="group" */}
      <div
        role="group"
        {...rest}
        {...label}
        className={withInjected(styles.choiceGroup, rest)}
        style={injectedStyle}
      >
        {normalizedOptions.map((opt, index) => (
          <CheckboxRoot
            key={optionKey(opt.value, index)}
            checked={selected.includes(opt.value)}
            disabled={isGroupDisabled || Boolean(opt.disabled)}
            name={name}
            value={
              typeof opt.value === 'string' || typeof opt.value === 'number' ? opt.value : undefined
            }
            onChange={(nextChecked) => toggle(opt.value, nextChecked)}
          >
            {opt.label}
          </CheckboxRoot>
        ))}
        {children}
      </div>
    </CheckboxGroupContext.Provider>
  )
}

/**
 * Checkbox and its static members.
 * @zh Checkbox 及其静态成员。
 */
export interface CheckboxComponent {
  /**
   * Renders a single checkbox.
   * @zh 渲染单个复选框。
   */
  (props: CheckboxProps): JSX.Element
  /**
   * A group of checkboxes built from `options`; its value is the array of the values of the checked options, in
   * the order of `options`. Use it for a multiple choice among a few options that should all stay visible, such as
   * permissions or notification channels; with many options, use Select with `multiple`.
   * @zh 由 `options` 生成的一组复选框；值是已勾选的选项的值组成的数组，按 `options` 的顺序。用于在少量、需要全部
   * 展示的选项中多选，如权限、通知渠道；选项多时用 `multiple` 的 Select。
   */
  readonly Group: <V = string>(props: CheckboxGroupProps<V>) => JSX.Element
}

/**
 * Checkbox for multiple choices, or a single yes/no choice such as "Also delete the data". Use `Checkbox.Group`
 * for a group of options. Settings that take effect immediately use Switch; choices that take effect on submit use
 * Checkbox.
 * @zh 复选框：多选或单个开关式的勾选（如「同时删除数据」）。一组选项用 `Checkbox.Group`。
 * 立即生效的开关用 Switch；需要提交才生效的勾选用 Checkbox。
 * @category Basic
 * @usage Boolean form fields, permission checkboxes, bulk selection
 * @usageZh 表单中的布尔字段、权限勾选、批量选择
 */
export const Checkbox: CheckboxComponent = /* @__PURE__ */ Object.assign(CheckboxRoot, {
  Group: CheckboxGroup,
})

// —— Radio ——

interface RadioGroupContextValue {
  readonly value: unknown
  readonly hasValue: boolean
  readonly disabled: boolean
  readonly name: string
  readonly variant: 'default' | 'button'
  readonly size: ControlSize
  readonly select: (optionValue: unknown) => void
}

const RadioGroupContext = createContext<RadioGroupContextValue | null>(null)

/** Radio 自有的属性。 */
interface RadioOwnProps<V> {
  /**
   * Value of this option inside a Radio.Group; the same type as the group's value.
   * @zh 在 Radio.Group 中这个选项的值，类型与 Radio.Group 的值相同。
   */
  readonly value?: V
  /**
   * Selected (controlled; usually set by Radio.Group).
   * @zh 是否选中（受控；通常由 Radio.Group 设置）。
   */
  readonly checked?: boolean
  /**
   * Label next to the circle.
   * @zh 圆圈旁边的文字。
   */
  readonly children?: ReactNode
  /**
   * The native `<input type="radio">`.
   * @zh 原生的 `<input type="radio">`。
   */
  readonly ref?: Ref<HTMLInputElement>
}

/**
 * Props of Radio and Radio.Button.
 * @zh Radio 与 Radio.Button 属性。
 */
export interface RadioProps<V = string>
  extends RadioOwnProps<V>,
    Omit<
      NativeProps<InputHTMLAttributes<HTMLInputElement>, RadioOwnProps<V>>,
      'type' | 'color' | 'onChange' | 'defaultChecked' | 'defaultValue'
    > {}

/** Radio.Group 自有的属性。 */
interface RadioGroupOwnProps<V> {
  /**
   * The options: plain values (shown as text) or option objects. Instead of `options`, Radio or Radio.Button
   * elements can be given as children.
   * @zh 选项：直接是值（显示为文字），或选项对象。也可以不用 `options`，而以 Radio 或 Radio.Button 作为子元素。
   */
  readonly options?: readonly (V | ChoiceOption<V>)[]
  /**
   * Value of the selected option (controlled).
   * @zh 选中的选项的值（受控）。
   */
  readonly value?: V
  /**
   * Initially selected value (uncontrolled).
   * @zh 初始选中的值（非受控）。
   */
  readonly defaultValue?: V
  /**
   * Called with the value of the newly selected option.
   * @zh 选中的选项变化时调用，参数是新选中的选项的值。
   */
  readonly onChange?: (value: V) => void
  /**
   * Disables all options.
   * @zh 禁用全部选项。
   */
  readonly disabled?: boolean
  /**
   * Shows `options` as buttons (like Radio.Button). For switching views, prefer Segmented.
   * @zh 以按钮的样式显示 `options`（与 Radio.Button 相同）。切换视图优先用 Segmented。
   * @default 'default'
   */
  readonly variant?: 'default' | 'button'
  /**
   * Size of button-style options.
   * @zh 按钮样式的选项的尺寸。
   * @default 'md'
   */
  readonly size?: ControlSize
  /**
   * Name of the native radios, for form submission.
   * @zh 原生单选框的 name，用于表单提交。
   */
  readonly name?: string
  /**
   * Radio or Radio.Button elements, when `options` is not used.
   * @zh 不用 `options` 时，作为子元素的 Radio 或 Radio.Button。
   */
  readonly children?: ReactNode
}

/**
 * Props of Radio.Group.
 * @zh Radio.Group 属性。
 */
export interface RadioGroupProps<V = string>
  extends RadioGroupOwnProps<V>,
    Omit<
      NativeProps<HTMLAttributes<HTMLDivElement>, RadioGroupOwnProps<V>>,
      'defaultChecked' | 'color'
    > {}

function RadioRoot<V = string>({
  value,
  checked,
  children,
  disabled,
  name,
  ref,
  ...rest
}: RadioProps<V>) {
  const group = useContext(RadioGroupContext)
  const formDisabled = useFormDisabled()
  const label = useFieldLabel(rest, children !== undefined)
  const inGroup = group !== null && checked === undefined
  const isChecked = inGroup ? group.hasValue && Object.is(group.value, value) : Boolean(checked)
  const isDisabled = Boolean(disabled ?? (group?.disabled || formDisabled))
  const effectiveName = name ?? group?.name
  const domValue = typeof value === 'string' || typeof value === 'number' ? value : undefined

  const handleChange = () => {
    if (isDisabled) return
    if (group) group.select(value)
  }

  const injectedStyle = (rest as { style?: CSSProperties }).style

  return (
    <label
      className={withInjected(styles.choiceLabel, rest)}
      style={injectedStyle}
      data-checked={isChecked ? '' : undefined}
      data-disabled={isDisabled ? '' : undefined}
    >
      <span className={styles.radioCircle} data-vl-radio="">
        <input
          {...rest}
          {...label}
          ref={ref}
          type="radio"
          className={styles.nativeInput}
          style={undefined}
          name={effectiveName}
          value={domValue}
          checked={isChecked}
          disabled={isDisabled}
          onChange={handleChange}
        />
      </span>
      {children !== undefined && <span className={styles.choiceText}>{children}</span>}
    </label>
  )
}

function RadioButton<V = string>({
  value,
  checked,
  children,
  disabled,
  name,
  ref,
  ...rest
}: RadioProps<V>) {
  const group = useContext(RadioGroupContext)
  const formDisabled = useFormDisabled()
  const mode = useContext(ThemeBaseContext)?.theme.mode
  const inGroup = group !== null && checked === undefined
  const isChecked = inGroup ? group.hasValue && Object.is(group.value, value) : Boolean(checked)
  const isDisabled = Boolean(disabled ?? (group?.disabled || formDisabled))
  const effectiveName = name ?? group?.name
  const size = group?.size ?? 'md'
  const domValue = typeof value === 'string' || typeof value === 'number' ? value : undefined

  const handleChange = () => {
    if (isDisabled) return
    if (group) group.select(value)
  }

  const injectedStyle = (rest as { style?: CSSProperties }).style

  return (
    <label
      className={withInjected(styles.radioButton, rest)}
      style={injectedStyle}
      data-vl-radio-button=""
      data-vl-surface={isChecked ? 'thumb' : undefined}
      data-size={size}
      data-mode={mode}
      data-checked={isChecked ? '' : undefined}
      data-disabled={isDisabled ? '' : undefined}
    >
      <input
        {...rest}
        ref={ref}
        type="radio"
        className={styles.nativeInput}
        style={undefined}
        name={effectiveName}
        value={domValue}
        checked={isChecked}
        disabled={isDisabled}
        onChange={handleChange}
      />
      <span>{children}</span>
    </label>
  )
}

function RadioGroup<V = string>({
  options,
  value,
  defaultValue,
  onChange,
  disabled,
  variant = 'default',
  size = 'md',
  name,
  children,
  ...rest
}: RadioGroupProps<V>) {
  const formDisabled = useFormDisabled()
  const label = useFieldLabel(rest)
  const generatedName = useId()
  const groupName = name ?? generatedName
  const isGroupDisabled = Boolean(disabled ?? formDisabled)
  const [currentValue, setCurrentValue] = useControllableState<V | undefined>(value, defaultValue)

  const select = useCallback(
    (optionValue: unknown) => {
      if (isGroupDisabled) return
      const next = optionValue as V
      setCurrentValue(next)
      onChange?.(next)
    },
    [isGroupDisabled, setCurrentValue, onChange],
  )

  const ctx = useMemo<RadioGroupContextValue>(
    () => ({
      value: currentValue,
      hasValue: currentValue !== undefined,
      disabled: isGroupDisabled,
      name: groupName,
      variant,
      size,
      select,
    }),
    [currentValue, isGroupDisabled, groupName, variant, size, select],
  )

  const normalizedOptions = useMemo(
    () => (options ? options.map(normalizeChoiceOption) : undefined),
    [options],
  )
  // 按钮组是 track 表面（见 src/theme/surfaces.ts）：variant="button"，或者以 Radio.Button 作为子元素（与样式中的
  // `:has(> [data-vl-radio-button])` 相同）
  const isTrack =
    variant === 'button' ||
    (!normalizedOptions &&
      Children.toArray(children).some(
        (child) => isValidElement(child) && child.type === RadioButton,
      ))
  const injectedStyle = (rest as { style?: CSSProperties }).style

  return (
    <RadioGroupContext.Provider value={ctx}>
      <div
        role="radiogroup"
        {...rest}
        {...label}
        className={withInjected(`${styles.choiceGroup} ${styles.radioGroup}`, rest)}
        style={injectedStyle}
        data-variant={variant}
        data-vl-surface={isTrack ? 'track' : undefined}
        data-size={size}
      >
        {normalizedOptions
          ? normalizedOptions.map((opt, index) =>
              variant === 'button' ? (
                <RadioButton<V>
                  key={optionKey(opt.value, index)}
                  value={opt.value}
                  disabled={isGroupDisabled || Boolean(opt.disabled)}
                >
                  {opt.label}
                </RadioButton>
              ) : (
                <RadioRoot<V>
                  key={optionKey(opt.value, index)}
                  value={opt.value}
                  disabled={isGroupDisabled || Boolean(opt.disabled)}
                >
                  {opt.label}
                </RadioRoot>
              ),
            )
          : children}
      </div>
    </RadioGroupContext.Provider>
  )
}

/**
 * Radio and its static members.
 * @zh Radio 及其静态成员。
 */
export interface RadioComponent {
  /**
   * Renders a single radio button; usually a child of Radio.Group.
   * @zh 渲染单个单选项；通常作为 Radio.Group 的子元素。
   */
  <V = string>(props: RadioProps<V>): JSX.Element
  /**
   * A group of mutually exclusive options; its value is the value of the selected option. Give the options with
   * `options`, or as Radio or Radio.Button children; `variant="button"` shows `options` as buttons.
   * @zh 一组互斥的选项；值是选中的选项的值。选项用 `options` 给出，或以 Radio、Radio.Button 作为子元素；
   * `variant="button"` 把 `options` 显示为按钮。
   */
  readonly Group: <V = string>(props: RadioGroupProps<V>) => JSX.Element
  /**
   * A radio option styled as a button, used as a child of Radio.Group (the same look as `variant="button"`). To
   * switch between two or three views, prefer Segmented.
   * @zh 按钮样式的单选项，作为 Radio.Group 的子元素使用（外观与 `variant="button"` 相同）。在两三个视图之间切换时
   * 优先用 Segmented。
   */
  readonly Button: <V = string>(props: RadioProps<V>) => JSX.Element
}

/**
 * Radio buttons choose one of a few mutually exclusive options when all of them should stay visible (use Select
 * when there are many). Usually used through `Radio.Group`.
 * @zh 单选：在少量互斥选项中选一个，选项需要全部展示时使用（选项多时用 Select）。通常以 `Radio.Group` 使用。
 * @category Basic
 * @usage Mutually exclusive options such as access level, storage type or visibility
 * @usageZh 授权级别、存储类型、可见范围等互斥选项
 */
export const Radio: RadioComponent = /* @__PURE__ */ Object.assign(RadioRoot, {
  Group: RadioGroup,
  Button: RadioButton,
})

// —— Switch ——

/** Switch 自有的属性。 */
interface SwitchOwnProps {
  /**
   * On (controlled).
   * @zh 是否打开（受控）。
   */
  readonly checked?: boolean
  /**
   * Initially on (uncontrolled).
   * @zh 初始是否打开（非受控）。
   */
  readonly defaultChecked?: boolean
  /**
   * Called with the new state when the switch is toggled.
   * @zh 切换时调用，参数是新的状态。
   */
  readonly onChange?: (checked: boolean) => void
  /**
   * Shows a loading indicator in the handle and ignores clicks, such as while the change is saved.
   * @zh 在滑块中显示加载指示并忽略点击，如保存修改期间。
   */
  readonly loading?: boolean
  /**
   * Size: `sm` inside lists and tables.
   * @zh 尺寸：`sm` 用于列表与表格行内。
   * @default 'md'
   */
  readonly size?: 'sm' | 'md'
  /**
   * The native `<button role="switch">`.
   * @zh 原生的 `<button role="switch">`。
   */
  readonly ref?: Ref<HTMLButtonElement>
}

/**
 * Props of Switch.
 * @zh Switch 属性。
 */
export interface SwitchProps
  extends SwitchOwnProps,
    Omit<
      NativeProps<ButtonHTMLAttributes<HTMLButtonElement>, SwitchOwnProps>,
      'type' | 'color' | 'value' | 'defaultValue' | 'children'
    > {}

/**
 * Switch for an on/off setting that takes effect immediately. Options that take effect on submit use Checkbox.
 * Update optimistically when toggled; if the change fails, roll it back and show a message.
 * @zh 开关：立即生效的二元设置。需要提交才生效的选项用 Checkbox。
 * 切换时请乐观更新，失败后回滚并用消息条提示。
 * @category Basic
 * @usage Toggles in setting rows, enabling and disabling, showing disabled records
 * @usageZh 设置行的开关、启用与停用、显示已停用的记录
 */
export function Switch({
  checked,
  defaultChecked,
  onChange,
  loading,
  size = 'md',
  disabled,
  onClick,
  ref,
  ...rest
}: SwitchProps) {
  const formDisabled = useFormDisabled()
  const label = useFieldLabel(rest)
  const [isChecked, setChecked] = useControllableState(checked, Boolean(defaultChecked))
  const isDisabled = Boolean(disabled ?? formDisabled)
  const effectiveDisabled = isDisabled || Boolean(loading)
  const injectedStyle = (rest as { style?: CSSProperties }).style

  const handleClick = (e: MouseEvent<HTMLButtonElement>) => {
    onClick?.(e)
    if (effectiveDisabled || e.defaultPrevented) return
    const next = !isChecked
    setChecked(next)
    onChange?.(next)
  }

  return (
    <button
      {...rest}
      {...label}
      ref={ref}
      type="button"
      role="switch"
      aria-checked={isChecked}
      aria-busy={loading || undefined}
      disabled={effectiveDisabled}
      className={withInjected(styles.switch, rest)}
      style={injectedStyle}
      data-vl-surface="track"
      data-size={size}
      data-loading={loading ? '' : undefined}
      onClick={handleClick}
    >
      <span
        className={styles.switchHandle}
        data-vl-switch-handle=""
        data-vl-surface="knob"
        aria-hidden="true"
      >
        {loading && (
          <span className={`${styles.switchSpin} ${loadingCss.spin}`} data-vl-spin="">
            <Glyph icon={LoaderCircle} size={size === 'sm' ? 10 : 12} />
          </span>
        )}
      </span>
    </button>
  )
}

// —— Segmented ——

/**
 * An option of Segmented: a ChoiceOption that can also have an icon.
 * @zh Segmented 的一个选项：在 ChoiceOption 之上还可以有图标。
 */
export interface SegmentedOption<V> extends Omit<ChoiceOption<V>, 'label'> {
  /**
   * Text of the option; leave it out for an option with only an icon (then give `title`).
   * @zh 选项的文字；只有图标的选项可以省略（此时要提供 `title`）。
   */
  readonly label?: ReactNode
  /**
   * Icon before the label: a name, or an icon component such as Lucide's `List` (like Button and IconButton).
   * @zh 文字前的图标：图标名，或 Lucide 的 `List` 这样的图标组件（与 Button、IconButton 一致）。
   */
  readonly icon?: IconName | IconComponent
  /**
   * Tooltip of the option; required for an option with only an icon, where it is also the accessible name.
   * @zh 选项的提示；只有图标的选项必须提供，它同时是读屏名称。
   */
  readonly title?: string
}

/** Segmented 自有的属性。 */
interface SegmentedOwnProps<V> {
  /**
   * The options: plain values (shown as text) or option objects.
   * @zh 选项：直接是值（显示为文字），或选项对象。
   */
  readonly options: readonly (V | SegmentedOption<V>)[]
  /**
   * Value of the selected option (controlled).
   * @zh 选中的选项的值（受控）。
   */
  readonly value?: V
  /**
   * Initially selected value (uncontrolled).
   * @zh 初始选中的值（非受控）。
   */
  readonly defaultValue?: V
  /**
   * Called with the value of the newly selected option.
   * @zh 选中的选项变化时调用，参数是新选中的选项的值。
   */
  readonly onChange?: (value: V) => void
  /**
   * Disables all options.
   * @zh 禁用全部选项。
   */
  readonly disabled?: boolean
  /**
   * Size: `sm` in toolbars and panel headers.
   * @zh 尺寸：`sm` 用于工具栏与面板标题栏。
   * @default 'md'
   */
  readonly size?: ControlSize
  /**
   * Fills the width of the container; the options share it equally.
   * @zh 占满容器的宽度，选项平分。
   */
  readonly block?: boolean
  /**
   * The root element.
   * @zh 根元素。
   */
  readonly ref?: Ref<HTMLDivElement>
}

/**
 * Props of Segmented.
 * @zh Segmented 属性。
 */
export interface SegmentedProps<V extends string | number = string>
  extends SegmentedOwnProps<V>,
    Omit<
      NativeProps<HTMLAttributes<HTMLDivElement>, SegmentedOwnProps<V>>,
      'defaultChecked' | 'color'
    > {}

function normalizeSegmentedOption<V extends string | number>(
  option: V | SegmentedOption<V>,
): SegmentedOption<V> {
  if (typeof option === 'object' && option !== null && 'value' in option) {
    return option
  }
  return { value: option, label: String(option) }
}

function hasVisibleLabel(label: ReactNode): boolean {
  return label !== undefined && label !== null && label !== false && label !== ''
}

const segmentedIconSize = (size: ControlSize) => (size === 'sm' ? 14 : size === 'lg' ? 18 : 16)

/** 选项横向排列：滑块沿 x 滑动，起止两条边分别过渡（见 choice.module.css 的 .segmentedThumb）。 */
const SEGMENTED_THUMB_AXIS = { start: '--vl-segmented-x0', end: '--vl-segmented-x1' } as const

/**
 * 选中滑块的位置与尺寸：当前项变化时沿弹簧滑动，布局或尺寸变化时立即跟上。
 * 量好之前（服务端渲染、第一帧）由当前项自己的底色显示选中，滑块就位后在根节点加 `data-thumb`。
 * 几何写成滑块上的自定义属性，滑动方向写在 `data-vl-direction`（见 slidingThumb.ts）。
 */
function useSegmentedThumb(
  rootRef: RefObject<HTMLDivElement | null>,
  thumbRef: RefObject<HTMLSpanElement | null>,
  value: unknown,
  size: ControlSize,
  block: boolean | undefined,
  structure: string,
) {
  const place = useCallback(
    (animate: boolean) => {
      const root = rootRef.current
      const thumb = thumbRef.current
      if (!root || !thumb) return
      const selected = root.querySelector<HTMLElement>('[data-vl-segmented-item][data-selected]')
      if (!selected) {
        delete root.dataset.thumb
        return
      }
      const box = selected.getBoundingClientRect()
      const area = root.getBoundingClientRect()
      // 弹层进场缩放（如 Modal / Popover）期间按缩放比还原局部坐标，避免滑块被量小
      const scaleX = root.offsetWidth > 0 ? area.width / root.offsetWidth : 1
      const scaleY = root.offsetHeight > 0 ? area.height / root.offsetHeight : 1
      const x = (box.left - area.left) / (scaleX || 1)
      const y = (box.top - area.top) / (scaleY || 1)
      const w = box.width / (scaleX || 1)
      const h = box.height / (scaleY || 1)
      const instant = !animate || root.dataset.thumb === undefined
      placeThumb(
        thumb,
        SEGMENTED_THUMB_AXIS,
        {
          '--vl-segmented-x0': x,
          '--vl-segmented-x1': x + w,
          '--vl-segmented-y': y,
          '--vl-segmented-h': h,
        },
        instant,
      )
      root.dataset.thumb = ''
    },
    [rootRef, thumbRef],
  )

  useIsoLayoutEffect(() => place(true), [place, value])
  useIsoLayoutEffect(() => place(false), [place, size, block, structure])

  useEffect(() => {
    const root = rootRef.current
    if (!root || typeof ResizeObserver !== 'function') return
    let prevSize = `${root.offsetWidth}x${root.offsetHeight}`
    const observer = new ResizeObserver(() => {
      const nextSize = `${root.offsetWidth}x${root.offsetHeight}`
      if (nextSize === prevSize) return
      prevSize = nextSize
      place(false)
    })
    observer.observe(root)
    return () => observer.disconnect()
  }, [rootRef, place])
}

/**
 * Segmented control: switches between two to five mutually exclusive options, with an indicator that slides
 * between them.
 *
 * **Interaction**: the indicator slides to the selected option along the spring and the options keep their
 * width; after focusing it with `Tab`, the arrow keys change the selection.
 * @zh 分段控件：两到五个互斥选项的切换，选中滑块在选项之间滑动。
 *
 * **交互**：选中滑块沿弹簧在选项之间滑动，选项宽度不变；`Tab` 聚焦后用方向键切换选项。
 * @category Basic
 * @usage Switching views (list / grid), time ranges (today / this week / this month)
 * @usageZh 视图切换（列表 / 网格）、时间范围（今天 / 本周 / 本月）
 */
export function Segmented<V extends string | number = string>({
  options,
  value,
  defaultValue,
  onChange,
  disabled,
  size = 'md',
  block,
  ref,
  ...rest
}: SegmentedProps<V>) {
  const formDisabled = useFormDisabled()
  const mode = useContext(ThemeBaseContext)?.theme.mode
  const label = useFieldLabel(rest)
  const groupName = useId()
  const rootRef = useRef<HTMLDivElement | null>(null)
  const thumbRef = useRef<HTMLSpanElement | null>(null)
  const composedRef = useComposedRefs(rootRef, ref)

  const normalizedOptions = useMemo(() => options.map(normalizeSegmentedOption), [options])
  const fallbackValue = defaultValue !== undefined ? defaultValue : normalizedOptions[0]?.value
  const [rawValue, setRawValue] = useControllableState<V | undefined>(value, fallbackValue)
  const currentValue = rawValue !== undefined ? rawValue : normalizedOptions[0]?.value
  const isGroupDisabled = Boolean(disabled ?? formDisabled)

  const structure = normalizedOptions
    .map(
      (o) =>
        `${typeof o.value}:${String(o.value)}:${o.disabled ? 1 : 0}:${o.icon ? 1 : 0}:${
          typeof o.label === 'string' || typeof o.label === 'number' ? o.label : ''
        }`,
    )
    .join('|')

  useSegmentedThumb(rootRef, thumbRef, currentValue, size, block, structure)

  const selectOption = (next: V, itemDisabled: boolean) => {
    if (itemDisabled) return
    setRawValue(next)
    onChange?.(next)
  }

  const iconSize = segmentedIconSize(size)
  const injectedStyle = (rest as { style?: CSSProperties }).style

  return (
    <div
      role="radiogroup"
      {...rest}
      {...label}
      ref={composedRef}
      className={withInjected(styles.segmented, rest)}
      style={injectedStyle}
      data-vl-surface="track"
      data-size={size}
      data-mode={mode}
      data-block={block ? '' : undefined}
      data-disabled={isGroupDisabled ? '' : undefined}
    >
      <span
        ref={thumbRef}
        className={styles.segmentedThumb}
        data-vl-segmented-thumb=""
        data-vl-surface="thumb"
        aria-hidden="true"
      />
      {normalizedOptions.map((opt, index) => {
        const selected = currentValue !== undefined && Object.is(currentValue, opt.value)
        const itemDisabled = isGroupDisabled || Boolean(opt.disabled)
        const showLabel = hasVisibleLabel(opt.label)
        const iconOnly = Boolean(opt.icon && !showLabel)
        return (
          <label
            key={optionKey(opt.value, index)}
            className={styles.segmentedItem}
            title={opt.title}
            data-vl-segmented-item=""
            data-selected={selected ? '' : undefined}
            data-disabled={itemDisabled ? '' : undefined}
            data-icon-only={iconOnly ? '' : undefined}
          >
            <input
              type="radio"
              className={styles.nativeInput}
              name={groupName}
              value={String(opt.value)}
              checked={selected}
              disabled={itemDisabled}
              onChange={() => selectOption(opt.value, itemDisabled)}
            />
            <span className={styles.segmentedContent}>
              {opt.icon && (
                <span className={styles.segmentedIcon} aria-hidden="true">
                  <AnyIcon icon={opt.icon} size={iconSize} />
                </span>
              )}
              {iconOnly && opt.title && <span className={hidden.hidden}>{opt.title}</span>}
              {showLabel && <span className={styles.segmentedLabel}>{opt.label}</span>}
            </span>
          </label>
        )
      })}
    </div>
  )
}
