/**
 * 日期与时间选择：DatePicker（含 RangePicker）、TimePicker（含 RangePicker）。
 * 对外的值是 ISO 字符串，不暴露 dayjs（ADR 0021 §3）：值可以直接存储、传给接口。内部用 dayjs 与 antd 交换。
 */
import { DatePicker as AntDatePicker, TimePicker as AntTimePicker } from 'antd'
import type { Dayjs } from 'dayjs'
import dayjs from 'dayjs'
// 日期组件按语言格式化时需要 dayjs 的语言数据（en 内置）
import 'dayjs/locale/zh-cn.js'
import type { JSX, Ref } from 'react'
import { useMemo } from 'react'
import type { ControlSize } from './basic.tsx'
import { useFieldLabel } from './fieldLabel.ts'
import styles from './inputs.module.css'
import { toAntSize, withInjected } from './internal.ts'
import type { FieldAttributes, SelectRef } from './select.tsx'

// antd 的属性类型与本库的声明在结构上兼容，但 antd 的泛型与重载让直接传递很繁琐：内部统一转成宽松的对象再交给 antd
type Loose = Record<string, unknown>

/** 日期与时间选择共有的属性。 */
interface PickerFieldProps extends FieldAttributes {
  /**
   * Display format of the value in the field, such as `YYYY/MM/DD` or `HH:mm` (dayjs tokens). On DatePicker it does
   * not change the value format; on TimePicker, omitting seconds from the format also omits seconds from the value
   * (`HH:mm` instead of `HH:mm:ss`).
   * @zh 框中显示的格式，如 `YYYY/MM/DD`、`HH:mm`（dayjs 的格式记号）。DatePicker 中不改变值的格式；TimePicker 中
   * 格式不含秒时，值与 onChange 输出也不含秒（`HH:mm`，否则为 `HH:mm:ss`）。
   */
  readonly format?: string
  /**
   * Shows a clear button while there is a value.
   * @zh 有值时显示清除按钮。
   * @default true
   */
  readonly allowClear?: boolean
  /**
   * Disables the field.
   * @zh 禁用。
   */
  readonly disabled?: boolean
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
   * Fills the width of the container.
   * @zh 占满容器的宽度。
   */
  readonly block?: boolean
  /**
   * The popup panel is open (controlled).
   * @zh 选择面板是否打开（受控）。
   */
  readonly open?: boolean
  /**
   * The popup panel is open initially.
   * @zh 选择面板初始是否打开。
   */
  readonly defaultOpen?: boolean
  /**
   * Called when the popup panel opens or closes.
   * @zh 选择面板打开或关闭时调用。
   */
  readonly onOpenChange?: (open: boolean) => void
  /**
   * Handle of the picker.
   * @zh 选择器的句柄。
   */
  readonly ref?: Ref<SelectRef>
}

/** 单个日期与日期范围共有的属性。 */
interface DateFieldProps extends PickerFieldProps {
  /**
   * What is picked: a `date` (the default), a `month` or a `year`. The value is `2026-11-06`, `2026-11` or `2026`.
   * @zh 选择什么：日期（`date`，默认）、月份（`month`）或年份（`year`）。值分别是 `2026-11-06`、`2026-11`、`2026`。
   * @default 'date'
   */
  readonly picker?: 'date' | 'month' | 'year'
  /**
   * Also picks a time; the value becomes an ISO date-time with the local offset, such as
   * `2026-11-06T14:30:00+08:00`.
   * @zh 同时选择时间；值变为带本地时区偏移的 ISO 日期时间，如 `2026-11-06T14:30:00+08:00`。
   */
  readonly showTime?: boolean
  /**
   * Days that cannot be picked, such as dates in the past. Receives the date as `YYYY-MM-DD`.
   * @zh 不能选择的日期，如过去的日期。参数是 `YYYY-MM-DD` 格式的日期。
   */
  readonly disabledDate?: (date: string) => boolean
  /**
   * Earliest selectable date as an ISO string, such as `2026-01-01`.
   * @zh 可选择的最小日期，ISO 字符串，如 `2026-01-01`。
   */
  readonly minDate?: string
  /**
   * Latest selectable date as an ISO string, such as `2026-12-31`.
   * @zh 可选择的最大日期，ISO 字符串，如 `2026-12-31`。
   */
  readonly maxDate?: string
}

/** DatePicker 自有的属性。 */
interface DatePickerOwnProps extends DateFieldProps {
  /**
   * The picked date as an ISO string (controlled); `null` when empty.
   * @zh 选择的日期，ISO 字符串（受控）；为空时是 `null`。
   */
  readonly value?: string | null
  /**
   * Initial date (uncontrolled).
   * @zh 初始日期（非受控）。
   */
  readonly defaultValue?: string | null
  /**
   * Called with the new value as an ISO string; `null` when cleared.
   * @zh 值变化时调用，参数是 ISO 字符串；清除时是 `null`。
   */
  readonly onChange?: (value: string | null) => void
  /**
   * Text shown while there is no value.
   * @zh 没有值时显示的文字。
   */
  readonly placeholder?: string
}

/**
 * Props of DatePicker.
 * @zh DatePicker 属性。
 */
export interface DatePickerProps extends DatePickerOwnProps {}

/** DatePicker.RangePicker 自有的属性。 */
interface RangePickerOwnProps extends DateFieldProps {
  /**
   * Start and end as ISO strings (controlled); `null` when empty.
   * @zh 开始与结束，ISO 字符串（受控）；为空时是 `null`。
   */
  readonly value?: readonly [string, string] | null
  /**
   * Initial range (uncontrolled).
   * @zh 初始范围（非受控）。
   */
  readonly defaultValue?: readonly [string, string] | null
  /**
   * Called with the new range; `null` when cleared.
   * @zh 范围变化时调用；清除时是 `null`。
   */
  readonly onChange?: (value: [string, string] | null) => void
  /**
   * Texts shown in the start and end fields while there is no value.
   * @zh 没有值时开始与结束框中显示的文字。
   */
  readonly placeholder?: readonly [string, string]
}

/**
 * Props of DatePicker.RangePicker.
 * @zh DatePicker.RangePicker 属性。
 */
export interface RangePickerProps extends RangePickerOwnProps {}

/** 选择的粒度对应的值格式。 */
function dateFormat(picker: DateFieldProps['picker'], showTime: boolean | undefined) {
  if (showTime) return null // 带时区偏移的完整 ISO（dayjs 的默认 format()）
  return picker === 'month' ? 'YYYY-MM' : picker === 'year' ? 'YYYY' : 'YYYY-MM-DD'
}

const parseDayjs = (raw: string): Dayjs | null => {
  const d = dayjs(raw)
  return d.isValid() ? d : null
}

const toDayjs = (value: string | null | undefined) =>
  value === undefined ? undefined : value === null || value === '' ? null : parseDayjs(value)

const fromDayjs = (value: Dayjs | null | undefined, format: string | null) =>
  value ? (format === null ? value.format() : value.format(format)) : null

function useRangeMemo(
  value: readonly [string, string] | null | undefined,
  parse: (pair: readonly [string, string]) => readonly [Dayjs | null, Dayjs | null] | null,
): readonly [Dayjs | null, Dayjs | null] | null | undefined {
  const kind = value === undefined ? 0 : value === null ? 1 : 2
  const start = value?.[0] ?? ''
  const end = value?.[1] ?? ''
  return useMemo(
    () => (kind === 0 ? undefined : kind === 1 ? null : parse([start, end])),
    [kind, start, end, parse],
  )
}

/**
 * 范围选择的测试定位：antd 把 data-* 放在两个输入框上（同一个测试定位出现两次），改为包住两个输入框、不生成盒子的
 * 元素（display: contents），布局不变；没有 testId 时不包。
 */
function withRangeTestId(testId: string | undefined, picker: JSX.Element): JSX.Element {
  return testId === undefined ? (
    picker
  ) : (
    <div className={styles.contents} data-testid={testId}>
      {picker}
    </div>
  )
}

function useDateProps(props: DateFieldProps) {
  const {
    picker,
    showTime,
    disabledDate,
    minDate,
    maxDate,
    onOpenChange,
    size,
    block,
    testId,
    ...rest
  } = props
  const parsedMin = useMemo(() => toDayjs(minDate) ?? undefined, [minDate])
  const parsedMax = useMemo(() => toDayjs(maxDate) ?? undefined, [maxDate])
  return {
    rest,
    testId,
    format: dateFormat(picker, showTime),
    common: {
      picker: picker === 'date' ? undefined : picker,
      showTime,
      disabledDate: disabledDate ? (d: Dayjs) => disabledDate(d.format('YYYY-MM-DD')) : undefined,
      minDate: parsedMin,
      maxDate: parsedMax,
      onOpenChange: onOpenChange ? (next: boolean) => onOpenChange(next) : undefined,
      size: toAntSize(size),
      className: withInjected(block ? styles.block : undefined, rest),
    },
  }
}

function DatePickerRoot(props: DatePickerProps) {
  const { value, defaultValue, onChange, ...fields } = props
  const { rest, testId, format, common } = useDateProps(fields)
  const label = useFieldLabel(rest)
  const parsedValue = useMemo(() => toDayjs(value), [value])
  const parsedDefault = useMemo(() => toDayjs(defaultValue), [defaultValue])
  return (
    <AntDatePicker
      {...(rest as Loose)}
      {...label}
      {...common}
      // antd 把 data-* 放在输入框上
      data-testid={testId}
      value={parsedValue}
      defaultValue={parsedDefault}
      onChange={onChange ? (d: Dayjs | null) => onChange(fromDayjs(d, format)) : undefined}
    />
  )
}

/** 范围的一端：空字符串与单个日期一样表示「没有值」（否则 dayjs('') 显示为 Invalid Date）。 */
const toEnd = (value: string) => (value === '' ? null : parseDayjs(value))

const parseDateRange = (value: readonly [string, string]) => {
  if (value[0] === '' && value[1] === '') return null
  return [toEnd(value[0]), toEnd(value[1])] as const
}

function RangePicker(props: RangePickerProps) {
  const { value, defaultValue, onChange, placeholder, ...fields } = props
  const { rest, testId, format, common } = useDateProps(fields)
  const label = useFieldLabel(rest)
  const parsedValue = useRangeMemo(value, parseDateRange)
  const parsedDefault = useRangeMemo(defaultValue, parseDateRange)
  return withRangeTestId(
    testId,
    <AntDatePicker.RangePicker
      {...(rest as Loose)}
      {...label}
      {...common}
      placeholder={placeholder as [string, string] | undefined}
      value={parsedValue as [Dayjs, Dayjs] | null | undefined}
      defaultValue={(parsedDefault ?? undefined) as [Dayjs, Dayjs] | undefined}
      onChange={
        onChange
          ? (range: [Dayjs | null, Dayjs | null] | null) =>
              onChange(
                range?.[0] && range[1]
                  ? [fromDayjs(range[0], format) ?? '', fromDayjs(range[1], format) ?? '']
                  : null,
              )
          : undefined
      }
    />,
  )
}

/**
 * DatePicker and its static members.
 * @zh DatePicker 及其静态成员。
 */
export interface DatePickerComponent {
  /**
   * Renders a date picker.
   * @zh 渲染日期选择。
   */
  (props: DatePickerProps): JSX.Element
  /**
   * Picks a date range in one field with a start and an end. The value is a pair of ISO strings,
   * `['2026-11-01', '2026-11-30']`, in the same format as DatePicker (`picker` and `showTime` apply to both ends);
   * `null` when empty. Use it for filters and periods such as "from … to …".
   * @zh 在一个框中选择日期范围，有开始与结束。值是一对 ISO 字符串，如 `['2026-11-01', '2026-11-30']`，格式与
   * DatePicker 相同（`picker`、`showTime` 对两端都生效）；为空时是 `null`。用于筛选条件、起止时间段等。
   */
  readonly RangePicker: (props: RangePickerProps) => JSX.Element
}

/**
 * Date picker: picks a date (with a time when `showTime` is set, or a month with `picker="month"`). Use
 * `DatePicker.RangePicker` for a date range. Values are ISO strings such as `2026-11-06`, so they can be stored and
 * sent to a server as they are.
 * @zh 日期选择：选择日期（`showTime` 时含时间、`picker="month"` 选月份）。日期范围用 `DatePicker.RangePicker`。
 * 值是 ISO 字符串，如 `2026-11-06`，可以直接存储、传给服务端。
 * @category Basic
 * @usage Date filters, due dates, start dates
 * @usageZh 筛选日期、到期日、开始日期
 */
export const DatePicker: DatePickerComponent = /* @__PURE__ */ Object.assign(DatePickerRoot, {
  RangePicker,
})

// —— TimePicker ——

/** 时间选择共有的属性。 */
interface TimeFieldProps extends PickerFieldProps {
  /**
   * Step of the minute column, such as `15` for quarter hours.
   * @zh 分钟列的步长，如 `15` 表示按刻钟选择。
   * @default 1
   */
  readonly minuteStep?: number
}

/** TimePicker 自有的属性。 */
interface TimePickerOwnProps extends TimeFieldProps {
  /**
   * The picked time (controlled), `HH:mm:ss`, or `HH:mm` when `format` has no seconds; `null` when empty.
   * @zh 选择的时间（受控），`HH:mm:ss`；`format` 不含秒时为 `HH:mm`。为空时是 `null`。
   */
  readonly value?: string | null
  /**
   * Initial time (uncontrolled).
   * @zh 初始时间（非受控）。
   */
  readonly defaultValue?: string | null
  /**
   * Called with the new time; `null` when cleared.
   * @zh 时间变化时调用；清除时是 `null`。
   */
  readonly onChange?: (value: string | null) => void
  /**
   * Text shown while there is no value.
   * @zh 没有值时显示的文字。
   */
  readonly placeholder?: string
}

/**
 * Props of TimePicker.
 * @zh TimePicker 属性。
 */
export interface TimePickerProps extends TimePickerOwnProps {}

/** TimePicker.RangePicker 自有的属性。 */
interface TimeRangePickerOwnProps extends TimeFieldProps {
  /**
   * Start and end times (controlled); `null` when empty.
   * @zh 开始与结束时间（受控）；为空时是 `null`。
   */
  readonly value?: readonly [string, string] | null
  /**
   * Initial range (uncontrolled).
   * @zh 初始范围（非受控）。
   */
  readonly defaultValue?: readonly [string, string] | null
  /**
   * Called with the new range; `null` when cleared.
   * @zh 范围变化时调用；清除时是 `null`。
   */
  readonly onChange?: (value: [string, string] | null) => void
  /**
   * Texts shown in the start and end fields while there is no value.
   * @zh 没有值时开始与结束框中显示的文字。
   */
  readonly placeholder?: readonly [string, string]
}

/**
 * Props of TimePicker.RangePicker.
 * @zh TimePicker.RangePicker 属性。
 */
export interface TimeRangePickerProps extends TimeRangePickerOwnProps {}

/** 显示格式不含秒（s、S、LTS）时，值也不含秒。 */
const timeFormat = (format: string | undefined) => {
  if (format === undefined) return 'HH:mm:ss'
  const tokens = format.replace(/\[[^\]]*]/g, '')
  return /s|S|LTS/.test(tokens) ? 'HH:mm:ss' : 'HH:mm'
}

const toTime = (value: string | null | undefined) =>
  value === undefined ? undefined : value ? parseDayjs(`1970-01-01T${value}`) : null

const parseTimeRange = (v: readonly [string, string]) => {
  if (v[0] === '' && v[1] === '') return null
  return [toTime(v[0]) ?? null, toTime(v[1]) ?? null] as const
}

function timeProps(props: TimeFieldProps) {
  const { size, block, testId, onOpenChange, ...rest } = props
  return {
    rest,
    testId,
    format: timeFormat(props.format),
    common: {
      onOpenChange: onOpenChange ? (next: boolean) => onOpenChange(next) : undefined,
      size: toAntSize(size),
      className: withInjected(block ? styles.block : undefined, rest),
    },
  }
}

function TimePickerRoot(props: TimePickerProps) {
  const { value, defaultValue, onChange, ...fields } = props
  const { rest, testId, format, common } = timeProps(fields)
  const label = useFieldLabel(rest)
  const parsedValue = useMemo(() => toTime(value), [value])
  const parsedDefault = useMemo(() => toTime(defaultValue), [defaultValue])
  return (
    <AntTimePicker
      {...(rest as Loose)}
      {...label}
      {...common}
      data-testid={testId}
      value={parsedValue}
      defaultValue={parsedDefault}
      onChange={onChange ? (d: Dayjs | null) => onChange(d ? d.format(format) : null) : undefined}
    />
  )
}

function TimeRangePicker(props: TimeRangePickerProps) {
  const { value, defaultValue, onChange, placeholder, ...fields } = props
  const { rest, testId, format, common } = timeProps(fields)
  const label = useFieldLabel(rest)
  const parsedValue = useRangeMemo(value, parseTimeRange)
  const parsedDefault = useRangeMemo(defaultValue, parseTimeRange)
  return withRangeTestId(
    testId,
    <AntTimePicker.RangePicker
      {...(rest as Loose)}
      {...label}
      {...common}
      placeholder={placeholder as [string, string] | undefined}
      value={parsedValue as [Dayjs, Dayjs] | null | undefined}
      defaultValue={(parsedDefault ?? undefined) as [Dayjs, Dayjs] | undefined}
      onChange={
        onChange
          ? (range: [Dayjs | null, Dayjs | null] | null) =>
              onChange(
                range?.[0] && range[1] ? [range[0].format(format), range[1].format(format)] : null,
              )
          : undefined
      }
    />,
  )
}

/**
 * TimePicker and its static members.
 * @zh TimePicker 及其静态成员。
 */
export interface TimePickerComponent {
  /**
   * Renders a time picker.
   * @zh 渲染时间选择。
   */
  (props: TimePickerProps): JSX.Element
  /**
   * Picks a time range in one field with a start and an end, such as working hours. The value is a pair of strings
   * in the same format as TimePicker, `['09:00:00', '18:00:00']` (or `['09:00', '18:00']` when `format` has no
   * seconds); `null` when empty.
   * @zh 在一个框中选择时间范围，有开始与结束，如工作时间。值是一对字符串，格式与 TimePicker 相同，如
   * `['09:00:00', '18:00:00']`（`format` 不含秒时为 `['09:00', '18:00']`）；为空时是 `null`。
   */
  readonly RangePicker: (props: TimeRangePickerProps) => JSX.Element
}

/**
 * Time picker: picks a time of day in columns of hours, minutes and seconds; `format` without seconds (`HH:mm`)
 * hides the seconds and the value has none either. Use `TimePicker.RangePicker` for a range. Values are strings
 * such as `14:30`.
 * @zh 时间选择：在时、分、秒的列中选择一天中的时间；`format` 不含秒（`HH:mm`）时不显示秒，值也不含秒。时间范围用
 * `TimePicker.RangePicker`。值是字符串，如 `14:30`。
 * @category Basic
 * @usage Reminder times, opening hours, scheduled tasks
 * @usageZh 提醒时间、营业时间、定时任务
 */
export const TimePicker: TimePickerComponent = /* @__PURE__ */ Object.assign(TimePickerRoot, {
  RangePicker: TimeRangePicker,
})
