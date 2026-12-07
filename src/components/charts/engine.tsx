/**
 * 图表引擎的封装（组件库内部，不从入口导出）：ECharts 只作为内部实现，使用方看不到它的类型与选项。
 *
 * - 第一次渲染图表时才加载（lazy.ts）：ECharts 的核心与 SVG 渲染器（engine-core.ts）只在这里用 `import()` 加载一次，
 *   每种图表再用 `import()` 加载自己需要的图表类型与组件（engine-line.ts 等，`load` 属性），加载后 `use()`。
 *   只引入 Button 等组件的应用不包含 ECharts 的代码；用到图表的应用由打包工具把 ECharts 拆成单独的分块。
 *   本目录的其他文件只能从 echarts 导入类型（编译后去掉），不能静态导入它的代码；
 * - 引擎就绪之前：图形区域已经是最终的尺寸（不跳），超过 200ms 才显示加载指示（与图表的首次加载相同）；标题、图例、
 *   视图切换与表格视图是 DOM，不等引擎。服务端与注水的第一次渲染都按「引擎未就绪」输出，两边一致；
 *   加载失败时在图形区域显示错误状态与「重试」；
 * - 实例只在 effect 中创建（元素出现、有了尺寸、引擎就绪之后），卸载或元素被替换时 dispose；
 * - 宽度随容器（ResizeObserver）；配色与动画时长在主题、明暗切换（ThemeProvider 的 cssVars）与「减少动态效果」
 *   变化后立即重新读取并应用，不等下一次数据更新；
 * - 键盘：图形区域可聚焦，方向键在数据之间移动并显示与悬停相同的提示（ECharts 的 showTip / highlight），
 *   Esc 关闭提示；读屏通过礼貌播报区读出当前项。
 */
import type { EChartsCoreOption, EChartsType } from 'echarts/core'
import type { KeyboardEvent, MouseEvent, PointerEvent } from 'react'
import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import { useCssVars } from '../../theme/context.ts'
import { ErrorState, Loading } from '../feedback.tsx'
import type { Lazy } from '../lazy.ts'
import { lazy, useLazy } from '../lazy.ts'
import { useDelayedPending } from '../useDelayedPending.ts'
import { useReducedMotion } from '../useReducedMotion.ts'
import hidden from '../visually-hidden.module.css'
import type { ChartRenderer, ChartSelectInfo } from './ChartContainer.tsx'
import type { ChartPalette } from './palette.ts'
import { readPalette } from './palette.ts'
import styles from './plot.module.css'

/** 引擎的核心（`init`、`use` 与 SVG / Canvas 渲染器）。只用类型，代码由 `import()` 加载。 */
type EngineCore = typeof import('./engine-core.ts')

/** `use()` 接受的一个模块（图表类型、组件）。 */
export type ChartModule = Exclude<Parameters<EngineCore['use']>[0], readonly unknown[]>

/**
 * 加载一种图表需要的 ECharts 模块：每个图表在模块顶层定义一个常量，如 `() => import('./engine-line.ts')`
 * （引用不变，加载结果按它缓存）。
 */
export type ChartLoader = () => Promise<{ readonly modules: readonly ChartModule[] }>

/** 核心：加载后注册 SVG 与 Canvas 渲染器。所有图表共用。 */
const core = lazy(() =>
  import('./engine-core.ts').then((c) => {
    c.use([c.SVGRenderer, c.CanvasRenderer])
    return c
  }),
)

/** 每种图表的引擎（核心 + 这种图表的模块，模块已经 `use()`），按加载函数缓存。 */
const engines = new Map<ChartLoader, Lazy<EngineCore>>()

function engineFor(load: ChartLoader): Lazy<EngineCore> {
  let engine = engines.get(load)
  if (!engine) {
    engine = lazy(() =>
      Promise.all([core.load(), load()]).then(([c, { modules }]) => {
        c.use([...modules])
        return c
      }),
    )
    engines.set(load, engine)
  }
  return engine
}

/** 生成选项时的环境：配色与图形区域的尺寸。 */
export interface PlotEnv {
  readonly palette: ChartPalette
  readonly width: number
  readonly height: number
}

/** 键盘或指针指向的一个数据项。 */
export interface NavTarget {
  readonly seriesIndex: number
  readonly dataIndex: number
  /** 由这里高亮图形（柱、扇区、点、格子）；折线图的数据点由坐标轴提示自己高亮。 */
  readonly highlight: boolean
  /** 读屏播报的文字（与提示的内容相同）。 */
  readonly text: string
}

/** 键盘浏览的模型：列 × 行的网格；一维的图形只有一行。 */
export interface ChartNav {
  readonly cols: number
  readonly rows: number
  /** 在列之间、行之间移动的按键（如柱状图横向时上下键在类别之间移动）。 */
  readonly keys: {
    readonly colNext: string
    readonly colPrev: string
    readonly rowNext?: string
    readonly rowPrev?: string
  }
  /** 某一格的数据项；没有数据时为 null（移动时跳过）。 */
  readonly target: (col: number, row: number) => NavTarget | null
}

/** 图形区域的属性。 */
export interface ChartPlotProps {
  /** 加载这种图表需要的 ECharts 模块（模块顶层的常量，见 ChartLoader）。 */
  readonly load: ChartLoader
  /** 生成 ECharts 选项（纯函数；引用变化时重新生成）。 */
  readonly build: (env: PlotEnv) => EChartsCoreOption
  readonly nav: ChartNav
  /** 读屏名称（图表标题）。 */
  readonly label: string
  /** 读屏读出的角色说明（如「折线图」）。 */
  readonly kind: string
  /** 键盘操作说明（读屏通过 aria-describedby 读出）。 */
  readonly hint: string
  /** 渲染方式：默认 SVG，数据量大时可用 Canvas。 */
  readonly renderer?: ChartRenderer
  /** 点击或键盘 Enter / 空格激活数据项时的回调。 */
  readonly onSelect?: (info: ChartSelectInfo) => void
  /** 把 (seriesIndex, dataIndex) 转为对外公开的 ChartSelectInfo。 */
  readonly resolveSelect?: (seriesIndex: number, dataIndex: number) => ChartSelectInfo | null
  /**
   * 指针最近的数据项（散点图：点很小，按最近点命中，而不是要求指针正好落在点上）。
   * 提供时由这里根据指针位置显示提示，ECharts 自己的悬停触发应关闭。
   */
  readonly nearest?: (chart: EChartsType, x: number, y: number) => NavTarget | null
  /**
   * 折线 / 面积图点击网格区域时按坐标轴吸附查找目标（数据点默认隐藏，点击十字线时同样触发 onSelect）。
   */
  readonly gridClick?: (
    chart: EChartsType,
    x: number,
    y: number,
  ) => { readonly seriesIndex: number; readonly dataIndex: number } | null
}

interface Size {
  readonly width: number
  readonly height: number
}

export type Pos = { col: number; row: number }

/** 在同一行或同一列中从 start 出发沿 (dc, dr) 找第一个有数据的格子。 */
function seekLine(nav: ChartNav, start: Pos, dc: number, dr: number): Pos | null {
  let { col, row } = start
  while (col >= 0 && col < nav.cols && row >= 0 && row < nav.rows) {
    if (nav.target(col, row)) return { col, row }
    if (dc === 0 && dr === 0) return null
    col += dc
    row += dr
  }
  return null
}

/** 在网格中从 start 出发沿 (dc, dr) 找第一个有数据的格子；同行/同列为空时扫描邻近行/列，保证稀疏二维图键盘可达。 */
export function seek(nav: ChartNav, start: Pos, dc: number, dr: number): Pos | null {
  const direct = seekLine(nav, start, dc, dr)
  if (direct) return direct
  if (dc !== 0 && dr === 0) {
    for (let c = start.col; c >= 0 && c < nav.cols; c += dc) {
      for (let d = 1; start.row + d < nav.rows || start.row - d >= 0; d++) {
        if (start.row + d < nav.rows && nav.target(c, start.row + d))
          return { col: c, row: start.row + d }
        if (start.row - d >= 0 && nav.target(c, start.row - d))
          return { col: c, row: start.row - d }
      }
    }
  } else if (dr !== 0 && dc === 0) {
    for (let r = start.row; r >= 0 && r < nav.rows; r += dr) {
      for (let d = 1; start.col + d < nav.cols || start.col - d >= 0; d++) {
        if (start.col + d < nav.cols && nav.target(start.col + d, r))
          return { col: start.col + d, row: r }
        if (start.col - d >= 0 && nav.target(start.col - d, r))
          return { col: start.col - d, row: r }
      }
    }
  }
  return null
}

/** 首次进入时沿原有的行、列方向寻找入口；整行（或整个系列）为空时继续下一行。 */
function entryPosition(nav: ChartNav, dc: 1 | -1, dr: 1 | -1 = 1): Pos | null {
  const col = dc === 1 ? 0 : nav.cols - 1
  for (let row = dr === 1 ? 0 : nav.rows - 1; row >= 0 && row < nav.rows; row += dr) {
    const found = seekLine(nav, { col, row }, dc, 0)
    if (found) return found
  }
  return null
}

/** 图形区域：ECharts 实例的宿主。 */
export function ChartPlot(props: ChartPlotProps) {
  const hintId = useId()
  const [el, setEl] = useState<HTMLDivElement | null>(null)
  const [size, setSize] = useState<Size | null>(null)
  const [palette, setPalette] = useState<ChartPalette | null>(null)
  const [chart, setChart] = useState<EChartsType | null>(null)
  const chartRef = useRef<EChartsType | null>(null)
  const [announce, setAnnounce] = useState('')
  const pos = useRef<Pos | null>(null)
  const shown = useRef<NavTarget | null>(null)
  const applied = useRef<{
    size: Size
    build: ChartPlotProps['build']
    palette: ChartPalette
  } | null>(null)
  const renderer: ChartRenderer = props.renderer ?? 'svg'
  const ready = size !== null && size.width > 0 && size.height > 0
  // 容器首次获得正尺寸后锁定初始化许可；之后暂时变为 0×0（如未激活的 Tab / 关闭中的 Drawer）时不销毁实例
  const [sizedEl, setSizedEl] = useState<HTMLDivElement | null>(null)
  if (el && ready && sizedEl !== el) setSizedEl(el)
  const canInit = el !== null && sizedEl === el
  const wasHidden = useRef(false)
  const lastValidSize = useRef<Size | null>(null)
  if (ready && size) lastValidSize.current = size
  const onSelectRef = useRef(props.onSelect)
  onSelectRef.current = props.onSelect
  const resolveSelectRef = useRef(props.resolveSelect)
  resolveSelectRef.current = props.resolveSelect
  const nearestRef = useRef(props.nearest)
  nearestRef.current = props.nearest
  const gridClickRef = useRef(props.gridClick)
  gridClickRef.current = props.gridClick
  const lastHandledClickRef = useRef<Event | null>(null)

  // 尺寸：容器变宽变窄时重绘（ResizeObserver 按动画帧合批，拖动改宽时每帧最多测量一次）
  useLayoutEffect(() => {
    if (!el) return
    const measure = () => {
      const width = Math.round(el.clientWidth)
      const height = Math.round(el.clientHeight)
      setSize((s) => (s && s.width === width && s.height === height ? s : { width, height }))
    }
    measure()
    if (typeof ResizeObserver === 'undefined') return
    let raf: number | null = null
    const schedule = () => {
      if (raf !== null) return
      raf = requestAnimationFrame(() => {
        raf = null
        measure()
      })
    }
    const observer = new ResizeObserver(schedule)
    observer.observe(el)
    return () => {
      observer.disconnect()
      if (raf !== null) cancelAnimationFrame(raf)
    }
  }, [el])

  // 配色：主题、明暗切换后重新读取。网页字体加载完成后也重新读取一次：ECharts 按当时的字体测量坐标轴文字的宽度，
  // 用后备字体测得的宽度偏窄，最长的类别名会被裁掉几个像素
  // 只订阅 CSS 变量：切换看图背景等不相关的主题变化时不重新渲染
  const cssVars = useCssVars()
  const [fontsLoaded, setFontsLoaded] = useState(0)
  useEffect(() => {
    const fonts = typeof document === 'undefined' ? undefined : document.fonts
    if (!fonts || fonts.status === 'loaded') return
    let alive = true
    fonts.ready.then(() => {
      if (alive) setFontsLoaded((n) => n + 1)
    })
    return () => {
      alive = false
    }
  }, [])
  // 「减少动态效果」（系统设置或应用内开关）变化时也重新读取：动画时长来自动效令牌，设置打开时令牌归零。
  // 只在下一次数据更新时才读取的话，打开设置后图表还会继续播放动画
  const reducedMotion = useReducedMotion()
  // biome-ignore lint/correctness/useExhaustiveDependencies: cssVars、fontsLoaded、reducedMotion 是触发条件，配色从 DOM 读取
  useLayoutEffect(() => {
    if (el) setPalette(readPalette(el))
  }, [el, cssVars, fontsLoaded, reducedMotion])

  // 引擎：第一次渲染时开始加载。加载超过 200ms 才显示加载指示，显示后至少保持 400ms（useDelayedPending）；
  // 指示消失之后才创建实例，入场动画不会在指示下面播放
  const { value: engine, failed, retry } = useLazy(engineFor(props.load), 'the chart engine')
  const waiting = engine === null && !failed
  const showWaiting = useDelayedPending(waiting)
  const usable = engine !== null && !showWaiting

  // 实例：元素出现、首次有了尺寸、引擎就绪之后创建；只在卸载、元素替换或切换渲染器时释放。
  // 容器暂时变为 0×0（如未激活的 Tab / Drawer）时保留实例，重新可见后再 resize
  useEffect(() => {
    if (!el || !canInit || !usable || !engine) return
    const fallbackSize = el.clientWidth > 0 && el.clientHeight > 0 ? null : lastValidSize.current
    const instance = engine.init(el, null, {
      renderer,
      ...(fallbackSize ? { width: fallbackSize.width, height: fallbackSize.height } : {}),
    })
    instance.on('finished', () => {
      el.dataset.rendered = 'true'
    })
    instance.on('click', (params) => {
      const handler = onSelectRef.current
      const resolve = resolveSelectRef.current
      if (!handler || !resolve) return
      if (typeof params.seriesIndex !== 'number' || typeof params.dataIndex !== 'number') return
      const info = resolve(params.seriesIndex, params.dataIndex)
      if (!info) return
      lastHandledClickRef.current = params.event?.event ?? null
      handler(info)
    })
    chartRef.current = instance
    setChart(instance)
    return () => {
      instance.dispose()
      chartRef.current = null
      applied.current = null
      pos.current = null
      shown.current = null
      wasHidden.current = false
      lastHandledClickRef.current = null
      delete el.dataset.rendered
      setChart(null)
    }
  }, [el, canInit, usable, engine, renderer])

  // 选项：数据、配色、尺寸变化时更新。只有尺寸变化时不做过渡动画（拖动改变宽度时图形直接跟随）
  const { build } = props
  const navRef = useRef(props.nav)
  navRef.current = props.nav
  // biome-ignore lint/correctness/useExhaustiveDependencies: show 只读 ref，不随渲染变化
  useEffect(() => {
    if (!ready) {
      if (chart) wasHidden.current = true
      return
    }
    if (!chart || !palette || !size) return
    const returning = wasHidden.current
    wasHidden.current = false
    const last = applied.current
    const resized =
      !last || returning || last.size.width !== size.width || last.size.height !== size.height
    if (last && resized) chart.resize({ width: size.width, height: size.height })
    const option = build({ palette, width: size.width, height: size.height })
    const sizeOnly = last !== null && resized && last.build === build && last.palette === palette
    // data-rendered 表示「当前的选项已经画完」（ECharts 的 finished：动画结束、没有待渲染的内容）
    if (el) delete el.dataset.rendered
    chart.setOption(sizeOnly ? { ...option, animationDurationUpdate: 0 } : option, {
      replaceMerge: ['series'],
    })
    applied.current = { size, build, palette }
    // 维度缩小时收拢或重置键盘位置；正在显示提示时重新显示并同步读屏播报（或关闭提示）
    const nav = navRef.current
    if (pos.current) {
      if (nav.cols <= 0 || nav.rows <= 0) {
        pos.current = null
      } else if (pos.current.col >= nav.cols || pos.current.row >= nav.rows) {
        const clamped = {
          col: Math.min(pos.current.col, nav.cols - 1),
          row: Math.min(pos.current.row, nav.rows - 1),
        }
        pos.current = nav.target(clamped.col, clamped.row)
          ? clamped
          : (seek(nav, clamped, -1, 0) ?? seek(nav, clamped, 0, -1))
      }
    }
    if (shown.current) {
      const target = pos.current ? nav.target(pos.current.col, pos.current.row) : null
      shown.current = null
      if (target) {
        show(target)
        setAnnounce(target.text)
      } else {
        chart.dispatchAction({ type: 'hideTip' })
        setAnnounce('')
      }
    }
  }, [chart, palette, size, ready, build, el])

  const show = (target: NavTarget | null) => {
    const instance = chartRef.current
    if (!instance) return
    const prev = shown.current
    if (prev?.highlight)
      instance.dispatchAction({
        type: 'downplay',
        seriesIndex: prev.seriesIndex,
        dataIndex: prev.dataIndex,
      })
    shown.current = target
    if (!target) {
      instance.dispatchAction({ type: 'hideTip' })
      return
    }
    if (target.highlight)
      instance.dispatchAction({
        type: 'highlight',
        seriesIndex: target.seriesIndex,
        dataIndex: target.dataIndex,
      })
    instance.dispatchAction({
      type: 'showTip',
      seriesIndex: target.seriesIndex,
      dataIndex: target.dataIndex,
    })
  }

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const { nav } = props
    const { keys } = nav
    if (e.key === 'Escape') {
      // 只在确实有提示时拦截：没有提示时 Esc 照常交给外层（如关闭对话框）
      if (!shown.current) return
      e.preventDefault()
      e.stopPropagation()
      show(null)
      setAnnounce('')
      return
    }
    if (e.key === 'Enter' || e.key === ' ') {
      const active = shown.current
      const handler = onSelectRef.current
      const resolve = resolveSelectRef.current
      if (!active || !handler || !resolve) return
      const info = resolve(active.seriesIndex, active.dataIndex)
      if (!info) return
      e.preventDefault()
      handler(info)
      return
    }
    const p =
      pos.current && pos.current.col < nav.cols && pos.current.row < nav.rows ? pos.current : null
    const last = nav.cols - 1
    let next: Pos | null = null
    if (e.key === keys.colNext)
      next = p ? seek(nav, { col: p.col + 1, row: p.row }, 1, 0) : entryPosition(nav, 1)
    else if (e.key === keys.colPrev)
      next = p ? seek(nav, { col: p.col - 1, row: p.row }, -1, 0) : entryPosition(nav, -1)
    else if (keys.rowNext && e.key === keys.rowNext)
      next = p ? seek(nav, { col: p.col, row: p.row + 1 }, 0, 1) : entryPosition(nav, 1)
    else if (keys.rowPrev && e.key === keys.rowPrev)
      next = p ? seek(nav, { col: p.col, row: p.row - 1 }, 0, -1) : entryPosition(nav, 1, -1)
    else if (e.key === 'Home')
      next = p ? seek(nav, { col: 0, row: p.row }, 1, 0) : entryPosition(nav, 1)
    else if (e.key === 'End')
      next = p ? seek(nav, { col: last, row: p.row }, -1, 0) : entryPosition(nav, -1)
    else return
    e.preventDefault()
    // 已在边缘：停在原处，重新显示当前项（提示被 Esc 关闭后再按方向键也会回来）
    const at = next ?? p
    if (!at) return
    const target = nav.target(at.col, at.row)
    if (!target) return
    pos.current = at
    show(target)
    setAnnounce(target.text)
  }

  const { nearest } = props
  const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    if (!chart) return
    if (!nearest) {
      // 指针接管：键盘打开的提示与高亮一起收起，悬停提示交给 ECharts 自己处理
      const prev = shown.current
      if (prev) {
        if (prev.highlight)
          chart.dispatchAction({
            type: 'downplay',
            seriesIndex: prev.seriesIndex,
            dataIndex: prev.dataIndex,
          })
        chart.dispatchAction({ type: 'hideTip' })
        shown.current = null
        setAnnounce('')
      }
      return
    }
    const rect = e.currentTarget.getBoundingClientRect()
    const target = nearest(chart, e.clientX - rect.left, e.clientY - rect.top)
    const prev = shown.current
    if (
      target?.seriesIndex === prev?.seriesIndex &&
      target?.dataIndex === prev?.dataIndex &&
      Boolean(target) === Boolean(prev)
    )
      return
    show(target)
  }
  const onPointerLeave = () => {
    if (nearest && shown.current) show(null)
  }
  const onClick = (e: MouseEvent<HTMLDivElement>) => {
    if (e.nativeEvent === lastHandledClickRef.current) {
      lastHandledClickRef.current = null
      return
    }
    lastHandledClickRef.current = null
    const handler = onSelectRef.current
    const resolve = resolveSelectRef.current
    if (!chart || !handler || !resolve) return
    const rect = e.currentTarget.getBoundingClientRect()
    const x = e.clientX - rect.left
    const y = e.clientY - rect.top
    const hit = nearestRef.current?.(chart, x, y) ?? gridClickRef.current?.(chart, x, y) ?? null
    if (!hit) return
    const info = resolve(hit.seriesIndex, hit.dataIndex)
    if (info) handler(info)
  }
  const onBlur = () => {
    if (shown.current) show(null)
    setAnnounce('')
  }

  if (failed)
    return (
      <div className={styles.wrap}>
        <ErrorState size="sm" fill onRetry={retry} />
      </div>
    )
  return (
    <div className={styles.wrap}>
      <div
        ref={setEl}
        className={styles.plot}
        role="application"
        aria-roledescription={props.kind}
        aria-label={props.label}
        aria-describedby={hintId}
        // biome-ignore lint/a11y/noNoninteractiveTabindex: role="application" 的图形区域用方向键浏览，必须能聚焦；没有对应的原生元素
        tabIndex={0}
        onKeyDown={onKeyDown}
        onClick={onClick}
        onPointerMove={onPointerMove}
        onPointerLeave={onPointerLeave}
        onBlur={onBlur}
      />
      <span id={hintId} className={hidden.hidden}>
        {props.hint}
      </span>
      <span className={hidden.hidden} aria-live="polite">
        {announce}
      </span>
      {(waiting || showWaiting) && (
        <div className={styles.pending}>
          <Loading fill />
        </div>
      )}
    </div>
  )
}
