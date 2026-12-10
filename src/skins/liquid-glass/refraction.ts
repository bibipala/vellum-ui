/**
 * 液态玻璃的折射运行时（只在 Chromium 中启用）：为每个玻璃表面按它的尺寸与圆角生成位移图与高光图，做成 SVG
 * 滤镜，表面元素的 `backdrop-filter` 经由 `--vl-glass-refraction: url(#…)` 引用它。
 *
 * 滤镜：背景先做极轻的模糊，再按位移图折射——斜面上的像素从边缘之外取样，玻璃外侧的内容沿边缘“弯进来”，中间保持
 * 通透；然后叠一张高光图：沿边缘一道细亮线，朝向光源（左上）的一侧更亮，背光一侧较暗，斜面上有一层很淡的内光。
 * 滤镜区域比元素大一圈（向外取样要读到元素之外的背景），区域内位移图以外的部分铺中性色（不位移）。
 *
 * 为什么只在 Chromium：`backdrop-filter: url(#svg)` 只有 Chromium 渲染；WebKit（Safari、WebKitGTK）与 Firefox
 * 解析它（`CSS.supports` 返回 true）却不渲染，所以按引擎判断。其他引擎不启动运行时，表面保持皮肤令牌里的毛玻璃。
 *
 * Chromium 的背景根（backdrop root）：带 backdrop-filter 的元素会挡住它里面的玻璃看到页面。所以折射只给浮在内容
 * 上、里面没有别的玻璃要透过它的表面（浮层、对话框、按钮、输入框、选中块、开关圆点）；卡片与轨道只用半透明底色。
 *
 * 跟踪的元素：皮肤作用域内（最近的 `data-vl-skin` 是本皮肤）的这些角色的表面。用 ResizeObserver 取布局尺寸（不受
 * transform 影响）；尺寸变化不超过滤镜外扩的余量时（如选中块滑动中的宽度变化）先沿用原来的滤镜，停下来后再换。
 * 模糊程度读元素上的 `--vl-glass-blur`（px，皮肤按角色设置），高光强度读 `--vl-glass-specular`（皮肤按明暗模式
 * 设置）；明暗模式切换时（`data-vl-mode` 变化）重新生成。
 */
import type { SurfaceRole } from '../../theme/surfaces.ts'
import { surfaceSelector } from '../../theme/surfaces.ts'

const SVG_NS = 'http://www.w3.org/2000/svg'

/** 折射的几何：斜面宽度（按短边的比例，有上限）、折射深度（最大位移 = 斜面宽度 × 深度）与高光强度（0–1）。 */
export interface GlassShape {
  readonly bezelRatio: number
  readonly bezelMax: number
  readonly depth: number
  readonly specular: number
}

/** 有折射的角色与各自的形状。卡片、轨道在背景根的限制之外，只用半透明底色（见文件开头）。 */
export const REFRACTING: Readonly<Partial<Record<SurfaceRole, GlassShape>>> = {
  floating: { bezelRatio: 0.24, bezelMax: 22, depth: 0.9, specular: 1 },
  dialog: { bezelRatio: 0.2, bezelMax: 28, depth: 0.9, specular: 1 },
  control: { bezelRatio: 0.34, bezelMax: 14, depth: 0.9, specular: 1 },
  field: { bezelRatio: 0.3, bezelMax: 10, depth: 0.6, specular: 0.6 },
  thumb: { bezelRatio: 0.36, bezelMax: 14, depth: 1.1, specular: 1 },
  knob: { bezelRatio: 0.42, bezelMax: 12, depth: 1.2, specular: 1 },
}

/** 有折射的角色。 */
export const REFRACTING_ROLES = Object.keys(REFRACTING) as SurfaceRole[]

/** 表面上记录折射滤镜的属性（皮肤 CSS 只在带它的元素上把折射接入背景滤镜）。 */
export const GLASS_ATTR = 'data-vl-glass'
/** 表面上引用折射滤镜的自定义属性。 */
export const REFRACTION_VAR = '--vl-glass-refraction'
/** 元素上读取的模糊程度（px）。 */
export const BLUR_VAR = '--vl-glass-blur'
/**
 * 元素上读取的高光强度倍数（皮肤按明暗模式设置）：白色的高光在深色背景上亮得多，深色模式要弱很多，否则像一圈白边。
 */
export const SPECULAR_VAR = '--vl-glass-specular'

/** 不再被引用、仍然保留的滤镜数量上限（弹层关闭后再打开不必重新生成）。 */
const RETAINED_FILTERS = 24
/** 小于这个尺寸（px）的表面不折射。 */
const MIN_SIZE = 12
/** 尺寸停止变化多久之后重新生成滤镜（ms）。 */
const SETTLE_DELAY = 160
/** 指向光源的单位向量：左上方。 */
const LIGHT = { x: -0.55, y: -0.83 }

/** 斜面宽度与最大位移（px）。 */
export function glassGeometry(width: number, height: number, shape: GlassShape) {
  const short = Math.min(width, height)
  const bezel = Math.max(3, Math.min(shape.bezelMax, short * shape.bezelRatio))
  return { bezel, displacement: bezel * shape.depth }
}

/** 圆角矩形上一点到边缘的距离（向内为正）与向外的法线。 */
function edge(px: number, py: number, hw: number, hh: number, r: number) {
  const qx = Math.abs(px) - (hw - r)
  const qy = Math.abs(py) - (hh - r)
  if (qx > 0 && qy > 0) {
    const len = Math.hypot(qx, qy)
    return { dist: r - len, nx: (qx / len) * Math.sign(px), ny: (qy / len) * Math.sign(py) }
  }
  if (qx > qy) return { dist: r - qx, nx: Math.sign(px), ny: 0 }
  return { dist: r - qy, nx: 0, ny: Math.sign(py) }
}

/**
 * 圆角矩形的位移图（R = x 方向、G = y 方向，128 为不位移）：斜面内的像素沿向外的法线从边缘之外取样，越靠近边缘
 * 取得越远（凸面的斜率在边缘最陡），斜面以内与圆角之外不位移。按 CSS 像素生成。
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
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4
      const { dist, nx, ny } = edge(x + 0.5 - w / 2, y + 0.5 - h / 2, w / 2, h / 2, r)
      data[i + 2] = 128
      data[i + 3] = 255
      if (dist < 0 || dist >= bezel) {
        data[i] = 128
        data[i + 1] = 128
        continue
      }
      const magnitude = (1 - dist / bezel) ** 2.2
      data[i] = 128 + Math.round(nx * magnitude * 127)
      data[i + 1] = 128 + Math.round(ny * magnitude * 127)
    }
  }
  return data
}

const smoothstep = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

/**
 * 高光图（白色，强度在 alpha 中）。不是一圈均匀的亮边：光源在左上方，只在朝向光源的那一角附近有一道很细的亮光，
 * 沿上边与左边渐渐淡去；对角（右下）有一道更弱的反光；其余的边缘没有亮线。亮光贴着边缘、约 1px 宽，斜面内侧在
 * 亮光处再有一层很淡的光泽。位置按“从中心指向该点的方向”判断（按宽高归一），所以亮光落在角上，不会铺满整条直边。
 */
export function specularPixels(
  width: number,
  height: number,
  radius: number,
  bezel: number,
  strength: number,
): Uint8ClampedArray<ArrayBuffer> {
  const w = Math.max(1, Math.round(width))
  const h = Math.max(1, Math.round(height))
  const r = Math.max(0, Math.min(radius, w / 2, h / 2))
  const data = new Uint8ClampedArray(new ArrayBuffer(w * h * 4))
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const px = x + 0.5 - w / 2
      const py = y + 0.5 - h / 2
      const { dist } = edge(px, py, w / 2, h / 2, r)
      if (dist < 0 || dist >= bezel) continue
      const ux = px / (w / 2)
      const uy = py / (h / 2)
      const len = Math.hypot(ux, uy) || 1
      const toward = (ux * LIGHT.x + uy * LIGHT.y) / len
      const glint = smoothstep(0.55, 1, toward) + 0.45 * smoothstep(0.65, 1, -toward)
      if (glint <= 0) continue
      const rim = Math.exp(-((dist / 0.85) ** 2))
      const sheen = (1 - dist / bezel) ** 4 * 0.14
      const a = glint * (rim + sheen)
      const i = (y * w + x) * 4
      data[i] = 255
      data[i + 1] = 255
      data[i + 2] = 255
      data[i + 3] = Math.round(Math.min(1, a * strength) * 255)
    }
  }
  return data
}

function dataUrl(pixels: Uint8ClampedArray<ArrayBuffer>, w: number, h: number) {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')
  if (!ctx) return null
  ctx.putImageData(new ImageData(pixels, w, h), 0, 0)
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
  /** 滤镜外扩的余量（px）：尺寸变化在它之内时可以暂时沿用。 */
  readonly pad: number
  readonly w: number
  readonly h: number
  refs: number
}

interface Tracked {
  readonly key: string
  readonly role: SurfaceRole
  timer: ReturnType<typeof setTimeout> | undefined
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
  const tracked = new Map<HTMLElement, Tracked>()
  const roleSelectors = REFRACTING_ROLES.map((role) => [role, surfaceSelector(role)] as const)
  const selector = roleSelectors.map(([, s]) => s).join(',')
  let serial = 0

  const inScope = (el: Element) =>
    el.closest('[data-vl-skin]')?.getAttribute('data-vl-skin') === skinId
  const roleOf = (el: Element) => roleSelectors.find(([, s]) => el.matches(s))?.[0]

  function createFilter(
    key: string,
    role: SurfaceRole,
    w: number,
    h: number,
    radius: number,
    blur: number,
    specular: number,
  ): FilterEntry | null {
    const shape = REFRACTING[role]
    if (!shape) return null
    const { bezel, displacement } = glassGeometry(w, h, shape)
    const map = dataUrl(displacementPixels(w, h, radius, bezel), w, h)
    const spec = dataUrl(specularPixels(w, h, radius, bezel, shape.specular * specular), w, h)
    if (map === null || spec === null) return null
    const pad = Math.ceil(displacement + blur * 3 + 4)
    const id = `vl-glass-${skinId}-${++serial}`
    const filter = document.createElementNS(SVG_NS, 'filter')
    filter.id = id
    filter.setAttribute('x', String(-pad))
    filter.setAttribute('y', String(-pad))
    filter.setAttribute('width', String(w + pad * 2))
    filter.setAttribute('height', String(h + pad * 2))
    filter.setAttribute('filterUnits', 'userSpaceOnUse')
    filter.setAttribute('primitiveUnits', 'userSpaceOnUse')
    filter.setAttribute('color-interpolation-filters', 'sRGB')
    filter.innerHTML =
      // 位移图之外（外扩的一圈）铺中性色：不位移
      '<feFlood flood-color="rgb(128,128,128)" result="neutral"/>' +
      `<feImage href="${map}" x="0" y="0" width="${w}" height="${h}" preserveAspectRatio="none" result="dmap"/>` +
      '<feMerge result="map"><feMergeNode in="neutral"/><feMergeNode in="dmap"/></feMerge>' +
      `<feGaussianBlur in="SourceGraphic" stdDeviation="${blur}" result="src"/>` +
      `<feDisplacementMap in="src" in2="map" scale="${(displacement * 2).toFixed(2)}" xChannelSelector="R" yChannelSelector="G" result="refracted"/>` +
      `<feImage href="${spec}" x="0" y="0" width="${w}" height="${h}" preserveAspectRatio="none" result="spec"/>` +
      '<feBlend in="spec" in2="refracted" mode="screen"/>'
    svg.appendChild(filter)
    const entry = { id, element: filter, pad, w, h, refs: 0 }
    filters.set(key, entry)
    return entry
  }

  function release(key: string) {
    const entry = filters.get(key)
    if (!entry) return
    entry.refs--
    if (entry.refs > 0) return
    // 不再被引用：按使用顺序淘汰最早的，只保留少量
    const unused = [...filters].filter(([, e]) => e.refs <= 0)
    for (const [k, e] of unused.slice(0, Math.max(0, unused.length - RETAINED_FILTERS))) {
      e.element.remove()
      filters.delete(k)
    }
  }

  function apply(el: HTMLElement, role: SurfaceRole, w: number, h: number) {
    const style = getComputedStyle(el)
    const radius = Math.round(Number.parseFloat(style.borderTopLeftRadius) || 0)
    const blur = Math.max(0, Number.parseFloat(style.getPropertyValue(BLUR_VAR)) || 0)
    const parsed = Number.parseFloat(style.getPropertyValue(SPECULAR_VAR))
    const specular = Number.isFinite(parsed) ? Math.max(0, parsed) : 1
    const key = `${role}:${w}x${h}r${radius}b${blur}s${specular}`
    const current = tracked.get(el)
    if (current?.key === key) return
    let entry = filters.get(key)
    if (!entry) entry = createFilter(key, role, w, h, radius, blur, specular) ?? undefined
    if (!entry) return
    entry.refs++
    // 重新被引用的滤镜移到最后，淘汰时不先被删
    filters.delete(key)
    filters.set(key, entry)
    if (current) {
      clearTimeout(current.timer)
      release(current.key)
    }
    tracked.set(el, { key, role, timer: undefined })
    el.style.setProperty(REFRACTION_VAR, `url(#${entry.id})`)
    el.setAttribute(GLASS_ATTR, '')
  }

  function update(el: HTMLElement, width: number, height: number) {
    const w = Math.round(width)
    const h = Math.round(height)
    const role = roleOf(el)
    if (!role || w < MIN_SIZE || h < MIN_SIZE) {
      untrack(el)
      return
    }
    const current = tracked.get(el)
    const entry = current && filters.get(current.key)
    // 尺寸在滤镜余量之内变化（如滑动中的选中块）：先沿用，停下来后再按最终尺寸生成
    if (current && entry && current.role === role && (entry.w !== w || entry.h !== h)) {
      if (Math.abs(entry.w - w) <= entry.pad && Math.abs(entry.h - h) <= entry.pad) {
        clearTimeout(current.timer)
        current.timer = setTimeout(() => {
          current.timer = undefined
          if (el.isConnected)
            apply(el, role, Math.round(el.offsetWidth), Math.round(el.offsetHeight))
        }, SETTLE_DELAY)
        return
      }
    }
    apply(el, role, w, h)
  }

  function untrack(el: HTMLElement) {
    const current = tracked.get(el)
    if (!current) return
    clearTimeout(current.timer)
    tracked.delete(el)
    el.style.removeProperty(REFRACTION_VAR)
    el.removeAttribute(GLASS_ATTR)
    release(current.key)
  }

  const observed = new Set<HTMLElement>()
  const resize = new ResizeObserver((entries) => {
    for (const entry of entries) {
      const el = entry.target as HTMLElement
      const box = entry.borderBoxSize[0]
      if (!box) continue
      if (!el.isConnected || !el.matches(selector) || !inScope(el)) {
        observed.delete(el)
        resize.unobserve(el)
        untrack(el)
        continue
      }
      update(el, box.inlineSize, box.blockSize)
    }
  })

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
        if (!(record.target instanceof Element)) continue
        if (record.attributeName === 'data-vl-mode') {
          // 明暗模式切换：高光强度（与模糊）可能变了，按当前尺寸重新生成
          for (const el of tracked.keys())
            if (record.target.contains(el)) {
              const role = roleOf(el)
              if (role) apply(el, role, Math.round(el.offsetWidth), Math.round(el.offsetHeight))
            }
          continue
        }
        scan(record.target)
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
    attributeFilter: ['data-vl-surface', 'data-vl-skin', 'data-vl-mode'],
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
