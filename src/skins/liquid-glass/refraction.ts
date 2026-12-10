/**
 * 液态玻璃的折射运行时（只在 Chromium 中启用）：为每个浮层、对话框表面按它的尺寸与圆角生成一张位移图，做成 SVG
 * 滤镜，表面元素的 `backdrop-filter` 经由 `--vl-glass-refraction: url(#…)` 引用它。背景在玻璃边缘的斜面上被折射
 * （向内拉伸、轻微色散），中间保持清晰。
 *
 * 为什么只在 Chromium：`backdrop-filter: url(#svg)` 只有 Chromium 渲染；WebKit（Safari、WebKitGTK）与 Firefox
 * 解析它（`CSS.supports` 返回 true）却不渲染，所以按引擎判断，不按 `CSS.supports` 判断。其他引擎不启动运行时，
 * 表面保持皮肤令牌里的毛玻璃。
 *
 * 跟踪的元素：皮肤作用域内（最近的 `data-vl-skin` 是本皮肤）的浮层与对话框表面（surfaceSelector）。用
 * ResizeObserver 取布局尺寸（不受进出场的 transform 影响），尺寸或圆角变化时换一张位移图；同一尺寸的表面共用滤镜，
 * 不再被引用的滤镜保留少量以备弹层再次打开。
 */
import type { SurfaceRole } from '../../theme/surfaces.ts'
import { surfaceSelector } from '../../theme/surfaces.ts'

const SVG_NS = 'http://www.w3.org/2000/svg'

/** 有折射的表面角色：浮层与对话框属于功能层，浮在内容之上；卡片属于内容层，只用毛玻璃。 */
export const REFRACTING_ROLES: readonly SurfaceRole[] = ['floating', 'dialog']

/**
 * 折射之前先做的模糊（标准差，px），在 SVG 滤镜内部完成。不用 CSS 的 `blur()` 接在 `url()` 后面：Chromium 的
 * 背景滤镜模糊在边缘读取盒子之外未经折射的背景，斜面上会留下一圈清晰的条带。模糊也不能重：重模糊会把折射抹平。
 */
export const REFRACTION_BLUR: Readonly<Record<'floating' | 'dialog', number>> = {
  floating: 3,
  dialog: 4,
}

/** 表面上记录折射滤镜的属性（皮肤 CSS 只在带它的元素上把折射接入背景滤镜）。 */
export const GLASS_ATTR = 'data-vl-glass'
/** 表面上引用折射滤镜的自定义属性。 */
export const REFRACTION_VAR = '--vl-glass-refraction'

/** 不再被引用、仍然保留的滤镜数量上限（弹层关闭后再打开不必重新生成）。 */
const RETAINED_FILTERS = 12
/** 小于这个尺寸（px）的表面不折射。 */
const MIN_SIZE = 24

/** 斜面宽度与最大位移（px），按表面的短边取。 */
export function glassGeometry(width: number, height: number) {
  const short = Math.min(width, height)
  const bezel = Math.max(6, Math.min(22, short * 0.22))
  return { bezel, displacement: bezel * 0.9 }
}

/**
 * 圆角矩形的位移图（RGBA 像素，R = x 方向、G = y 方向，128 为不位移）：斜面内的像素从更靠里的位置取背景，越靠近
 * 边缘取得越远，形成凸透镜边缘的拉伸；斜面以内不位移。按 CSS 像素生成，滤镜把它铺满表面。
 */
export function displacementPixels(
  width: number,
  height: number,
  radius: number,
  bezel: number,
): Uint8ClampedArray<ArrayBuffer> {
  const w = Math.max(1, Math.round(width))
  const h = Math.max(1, Math.round(height))
  const r = Math.max(0, Math.min(radius, w / 2, h / 2))
  const data = new Uint8ClampedArray(new ArrayBuffer(w * h * 4))
  const hw = w / 2
  const hh = h / 2
  for (let y = 0; y < h; y++) {
    const py = y + 0.5 - hh
    const qy = Math.abs(py) - (hh - r)
    for (let x = 0; x < w; x++) {
      const px = x + 0.5 - hw
      const qx = Math.abs(px) - (hw - r)
      const i = (y * w + x) * 4
      data[i + 2] = 128
      data[i + 3] = 255
      // 到边缘的距离（向内为正）与向外的法线
      let dist: number
      let nx = 0
      let ny = 0
      if (qx > 0 && qy > 0) {
        const len = Math.hypot(qx, qy)
        dist = r - len
        nx = (qx / len) * Math.sign(px)
        ny = (qy / len) * Math.sign(py)
      } else if (qx > qy) {
        dist = r - qx
        nx = Math.sign(px)
      } else {
        dist = r - qy
        ny = Math.sign(py)
      }
      if (dist < 0 || dist >= bezel) {
        data[i] = 128
        data[i + 1] = 128
        continue
      }
      // 凸面的斜率：边缘最大，到斜面内侧平滑地归零
      const t = 1 - dist / bezel
      const magnitude = t * t * (3 - 2 * t) * t
      // 向内取样：位移与向外的法线相反
      data[i] = 128 - Math.round(nx * magnitude * 127)
      data[i + 1] = 128 - Math.round(ny * magnitude * 127)
    }
  }
  return data
}

function displacementDataUrl(width: number, height: number, radius: number, bezel: number) {
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(width))
  canvas.height = Math.max(1, Math.round(height))
  const ctx = canvas.getContext('2d')
  if (!ctx) return null
  const pixels = displacementPixels(width, height, radius, bezel)
  ctx.putImageData(new ImageData(pixels, canvas.width, canvas.height), 0, 0)
  return canvas.toDataURL('image/png')
}

/** 是否启用折射：只在 Chromium 内核（Chrome、Edge、WebView2、Electron）中。 */
export function canRefract(): boolean {
  if (typeof window === 'undefined' || typeof CSS === 'undefined') return false
  // WebKit 支持带前缀的 backdrop-filter，Chromium 不支持；Firefox 两者都没有 Chromium 的标志
  if (CSS.supports('-webkit-backdrop-filter', 'none')) return false
  return 'userAgentData' in navigator || 'chrome' in window
}

interface FilterEntry {
  readonly id: string
  readonly element: SVGFilterElement
  refs: number
}

/**
 * 启动折射运行时：只在 Chromium 中生效，其他环境返回空的清理函数。`skinId` 是皮肤的 ID，只跟踪最近的
 * `data-vl-skin` 等于它的表面。
 */
export function startRefraction(skinId: string): () => void {
  if (!canRefract() || typeof ResizeObserver === 'undefined') return () => {}

  const svg = document.createElementNS(SVG_NS, 'svg')
  svg.setAttribute('aria-hidden', 'true')
  svg.setAttribute('width', '0')
  svg.setAttribute('height', '0')
  svg.setAttribute(
    'style',
    'position:absolute;width:0;height:0;overflow:hidden;pointer-events:none',
  )
  svg.dataset.vlGlassFilters = skinId
  document.body.appendChild(svg)

  const filters = new Map<string, FilterEntry>()
  const tracked = new Map<HTMLElement, string>()
  const selector = REFRACTING_ROLES.map((role) => surfaceSelector(role)).join(',')
  let serial = 0

  const inScope = (el: Element) =>
    el.closest('[data-vl-skin]')?.getAttribute('data-vl-skin') === skinId

  const dialogSelector = surfaceSelector('dialog')

  function createFilter(
    key: string,
    w: number,
    h: number,
    radius: number,
    blur: number,
  ): FilterEntry | null {
    const { bezel, displacement } = glassGeometry(w, h)
    const url = displacementDataUrl(w, h, radius, bezel)
    if (url === null) return null
    const id = `vl-glass-${skinId}-${++serial}`
    const filter = document.createElementNS(SVG_NS, 'filter')
    filter.id = id
    filter.setAttribute('x', '0')
    filter.setAttribute('y', '0')
    filter.setAttribute('width', String(w))
    filter.setAttribute('height', String(h))
    filter.setAttribute('filterUnits', 'userSpaceOnUse')
    filter.setAttribute('primitiveUnits', 'userSpaceOnUse')
    filter.setAttribute('color-interpolation-filters', 'sRGB')
    const scale = displacement * 2
    // 三个通道的位移略有不同：边缘一圈极轻的色散
    filter.innerHTML =
      `<feGaussianBlur in="SourceGraphic" stdDeviation="${blur}" result="src"/>` +
      `<feImage href="${url}" x="0" y="0" width="${w}" height="${h}" preserveAspectRatio="none" result="map"/>` +
      channel('r', scale, '1 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 1 0') +
      channel('g', scale * 0.96, '0 0 0 0 0 0 1 0 0 0 0 0 0 0 0 0 0 0 1 0') +
      channel('b', scale * 0.92, '0 0 0 0 0 0 0 0 0 0 0 0 1 0 0 0 0 0 1 0') +
      '<feBlend in="r" in2="g" mode="screen" result="rg"/>' +
      '<feBlend in="rg" in2="b" mode="screen"/>'
    svg.appendChild(filter)
    const entry = { id, element: filter, refs: 0 }
    filters.set(key, entry)
    return entry
  }

  function release(key: string) {
    const entry = filters.get(key)
    if (!entry) return
    entry.refs--
    if (entry.refs > 0) return
    // 不再被引用：按插入顺序淘汰最早的，只保留少量
    const unused = [...filters].filter(([, e]) => e.refs <= 0)
    for (const [k, e] of unused.slice(0, Math.max(0, unused.length - RETAINED_FILTERS))) {
      e.element.remove()
      filters.delete(k)
    }
  }

  function update(el: HTMLElement, width: number, height: number) {
    const w = Math.round(width)
    const h = Math.round(height)
    if (w < MIN_SIZE || h < MIN_SIZE) {
      untrack(el)
      return
    }
    const radius = Math.round(Number.parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0)
    const blur = REFRACTION_BLUR[el.matches(dialogSelector) ? 'dialog' : 'floating']
    const key = `${w}x${h}r${radius}b${blur}`
    const previous = tracked.get(el)
    if (previous === key) return
    let entry = filters.get(key)
    if (!entry) entry = createFilter(key, w, h, radius, blur) ?? undefined
    if (!entry) return
    entry.refs++
    // 已移出的滤镜重新被引用时移到最后，淘汰时不先被删
    filters.delete(key)
    filters.set(key, entry)
    tracked.set(el, key)
    el.style.setProperty(REFRACTION_VAR, `url(#${entry.id})`)
    el.setAttribute(GLASS_ATTR, '')
    if (previous !== undefined) release(previous)
  }

  function untrack(el: HTMLElement) {
    const key = tracked.get(el)
    if (key === undefined) return
    tracked.delete(el)
    el.style.removeProperty(REFRACTION_VAR)
    el.removeAttribute(GLASS_ATTR)
    release(key)
  }

  const resize = new ResizeObserver((entries) => {
    for (const entry of entries) {
      const el = entry.target as HTMLElement
      const box = entry.borderBoxSize[0]
      if (!box) continue
      if (!el.isConnected || !el.matches(selector) || !inScope(el)) {
        resize.unobserve(el)
        untrack(el)
        continue
      }
      update(el, box.inlineSize, box.blockSize)
    }
  })
  const observed = new Set<HTMLElement>()

  function consider(el: Element) {
    if (!(el instanceof HTMLElement)) return
    if (el.matches(selector) && inScope(el)) {
      if (!observed.has(el)) {
        observed.add(el)
        resize.observe(el, { box: 'border-box' })
      }
    } else if (observed.has(el)) {
      observed.delete(el)
      resize.unobserve(el)
      untrack(el)
    }
  }

  function scan(root: Element) {
    consider(root)
    for (const el of root.querySelectorAll(selector)) consider(el)
  }

  function forget(root: Element) {
    for (const el of [...observed]) {
      if (el === root || root.contains(el)) {
        observed.delete(el)
        resize.unobserve(el)
        untrack(el)
      }
    }
  }

  const mutations = new MutationObserver((records) => {
    for (const record of records) {
      if (record.type === 'attributes') {
        if (record.target instanceof Element) scan(record.target)
        continue
      }
      for (const node of record.removedNodes) if (node instanceof Element) forget(node)
      for (const node of record.addedNodes) if (node instanceof Element) scan(node)
    }
  })
  mutations.observe(document.documentElement, {
    subtree: true,
    childList: true,
    attributes: true,
    attributeFilter: ['data-vl-surface', 'data-vl-skin'],
  })
  scan(document.documentElement)

  return () => {
    mutations.disconnect()
    resize.disconnect()
    for (const el of [...tracked.keys()]) untrack(el)
    observed.clear()
    svg.remove()
    filters.clear()
  }
}

function channel(name: string, scale: number, matrix: string): string {
  return (
    `<feDisplacementMap in="src" in2="map" scale="${scale.toFixed(2)}" xChannelSelector="R" yChannelSelector="G" result="d${name}"/>` +
    `<feColorMatrix in="d${name}" type="matrix" values="${matrix}" result="${name}"/>`
  )
}
