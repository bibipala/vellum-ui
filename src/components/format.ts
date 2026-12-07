/**
 * 图表（`vellum-ui/charts`）与核心入口的数字展示组件（Statistic、Sparkline、SegmentedBar）共用的部分：数值格式化、
 * 分类色序号。放在 charts 目录之外：核心入口不引用 charts 与 ai 目录中的模块（test/boundary.test.ts）。
 *
 * 数值只用于显示：金额、数量等业务数据在使用方仍按 Decimal 保存与计算，传给图表前再转成 number。
 */
import { useCallback } from 'react'
import { useT } from '../i18n/index.ts'

/**
 * How a value is written.
 * - `'auto'`: in full below 10,000, compact from 10,000 on (1,284 · 12.9K · 4.2M).
 * - `'number'`: always in full, with grouping separators.
 * - `'compact'`: always compact.
 * - `'percent'`: the value is a ratio (0.125 → 12.5%).
 * - a function: your own formatting (units, currencies).
 * @zh 数值的写法。
 * - `'auto'`：小于 10,000 时写全，从 10,000 起用紧凑写法（1,284 · 1.3万 · 420万）。
 * - `'number'`：总是写全，带千分位。
 * - `'compact'`：总是用紧凑写法。
 * - `'percent'`：数值是比例（0.125 → 12.5%）。
 * - 函数：自定义写法（单位、货币）。
 */
export type ValueFormat = 'auto' | 'number' | 'compact' | 'percent' | ((value: number) => string)

/**
 * Position of a series in the categorical chart palette, from 1 to 8 (tokens `color-chart-1` … `color-chart-8`).
 * Pin it when the same entity appears in several charts, so that it keeps its color everywhere.
 * @zh 系列在图表分类色中的序号，1 到 8（令牌 `color-chart-1` … `color-chart-8`）。同一个对象出现在多个图表中时
 * 固定它的序号，让它在各处都是同一个颜色。
 */
export type ChartColorSlot = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8

/** 分类色的数量。第 9 个及以后的系列不生成新颜色，用弱化色（调用方应合并为「其他」或拆成多个小图）。 */
export const CHART_SLOTS = 8

/** 从 10,000 起，`auto` 改用紧凑写法。 */
export const COMPACT_FROM = 10_000

/** 第 n 个系列（从 0 开始）的颜色令牌名（不含 `--vl-` 前缀）。超过 8 个时为弱化色。 */
export function seriesColorToken(index: number, slot?: ChartColorSlot): string {
  const n = slot ?? index + 1
  return n >= 1 && n <= CHART_SLOTS ? `color-chart-${n}` : 'color-chart-muted'
}

type FormatKind = 'percent' | 'compact' | 'number'

const FORMAT_OPTIONS: Readonly<Record<FormatKind, Intl.NumberFormatOptions>> = {
  percent: { style: 'percent', maximumFractionDigits: 1 },
  compact: { notation: 'compact', maximumFractionDigits: 1 },
  number: { maximumFractionDigits: 2 },
}

const formatters = new Map<string, Intl.NumberFormat>()

function numberFormat(locale: string, kind: FormatKind): Intl.NumberFormat {
  const key = `${locale}|${kind}`
  let f = formatters.get(key)
  if (!f) {
    const options = FORMAT_OPTIONS[kind]
    try {
      f = new Intl.NumberFormat(locale, options)
    } catch {
      f = new Intl.NumberFormat('en-US', options)
    }
    formatters.set(key, f)
  }
  return f
}

function formatFinite(value: number, locale: string, kind: FormatKind): string {
  const f = numberFormat(locale, kind)
  const v = value === 0 ? 0 : value
  if (v >= 0 || v <= -0.1) return f.format(v)
  // 极小负数四舍五入后若等于 0，归为 0（避免 "-0" / "-0%"）
  const withoutMinus = f
    .formatToParts(v)
    .filter((p) => p.type !== 'minusSign')
    .map((p) => p.value)
    .join('')
  const zero = f.format(0)
  return withoutMinus === zero ? zero : f.format(v)
}

/**
 * 按写法格式化一个数值。`locale` 是 BCP 47 语言标签（取自文本表的 `format.locale`）。
 * 空值与非有限数（NaN、Infinity）返回 `missing`。
 */
export function formatValue(
  value: number | null | undefined,
  format: ValueFormat,
  locale: string,
  missing: string,
): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return missing
  if (typeof format === 'function') return format(value)
  switch (format) {
    case 'percent':
      return formatFinite(value, locale, 'percent')
    case 'compact':
      return formatFinite(value, locale, 'compact')
    case 'number':
      return formatFinite(value, locale, 'number')
    default:
      return formatFinite(value, locale, Math.abs(value) < COMPACT_FROM ? 'number' : 'compact')
  }
}

/** 当前语言下的数值格式化函数（语言取自 ThemeProvider / LocaleProvider 的文本表）。 */
export function useFormatValue(
  format: ValueFormat = 'auto',
): (value: number | null | undefined) => string {
  const t = useT()
  const locale = t('format.locale')
  const missing = t('format.missing')
  return useCallback(
    (value: number | null | undefined) => formatValue(value, format, locale, missing),
    [format, locale, missing],
  )
}
