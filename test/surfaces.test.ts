/**
 * 表面角色（src/theme/surfaces.ts）：皮肤只靠 CSS 变量改写表面，所以样式表里对角色变量的引用必须规整——
 * 角色与种类都是已知的、写在对应的属性上、带有原来取值的回退（未设置时外观与动效不变），变量本身不在库里定义；
 * antd 渲染的元素加不上 data-vl-surface，base.css 对它们的选择器与 ANTD_SURFACE_SELECTORS 一致。
 */
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import type { SurfaceKind, SurfaceRole } from '../src/theme/surfaces.ts'
import {
  ANTD_SURFACE_SELECTORS,
  SURFACE_KINDS,
  SURFACE_ROLES,
  surfaceSelector,
} from '../src/theme/surfaces.ts'

const pkgRoot = fileURLToPath(new URL('../', import.meta.url))
const srcDir = fileURLToPath(new URL('../src/', import.meta.url))

function walk(dir: string, exts: readonly string[], out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name)
    if (statSync(full).isDirectory()) walk(full, exts, out)
    else if (exts.some((e) => name.endsWith(e))) out.push(full)
  }
  return out
}

const stripComments = (css: string) => css.replace(/\/\*[\s\S]*?\*\//g, '')
const cssFiles = walk(srcDir, ['.css']).map((f) => ({
  file: relative(pkgRoot, f),
  css: stripComments(readFileSync(f, 'utf8')),
}))
const base = stripComments(readFileSync(join(srcDir, 'base.css'), 'utf8'))

/**
 * 每个角色有哪些变量：画布只有底色，实色按钮没有底色（保持色调本身），控件按状态另有悬停、按下、聚焦的变量；
 * 按钮另有按下时的缩放，滑动选中块有领先边与跟随边的时长和缓动，圆点有按下时的加宽。
 */
const KINDS: Record<SurfaceRole, readonly SurfaceKind[]> = {
  canvas: ['bg'],
  card: ['bg', 'shadow', 'backdrop'],
  floating: ['bg', 'shadow', 'backdrop'],
  dialog: ['bg', 'shadow', 'backdrop'],
  control: ['bg', 'hover-bg', 'active-bg', 'shadow', 'backdrop', 'press-scale'],
  prominent: ['shadow', 'active-shadow', 'backdrop', 'press-scale'],
  field: ['bg', 'hover-bg', 'focus-bg', 'shadow', 'backdrop'],
  track: ['bg', 'shadow', 'backdrop'],
  thumb: ['bg', 'shadow', 'backdrop', 'lead-duration', 'lead-ease', 'trail-duration', 'trail-ease'],
  knob: ['bg', 'shadow', 'backdrop', 'press-stretch'],
}

/**
 * 运动的变量与未设置时的回退：回退就是默认动效（领先边与跟随边同为默认弹簧，圆点不加宽，按钮不缩放）。
 * 只有组件自己的元素读取它们（antd 渲染的元素不读取）。
 */
const MOTION_FALLBACK: Partial<Record<SurfaceKind, string>> = {
  'lead-duration': 'var(--vl-motion-duration-spring)',
  'trail-duration': 'var(--vl-motion-duration-spring)',
  'lead-ease': 'var(--vl-motion-ease-spring)',
  'trail-ease': 'var(--vl-motion-ease-spring)',
  'press-stretch': '0px',
  'press-scale': 'none',
}
const isMotion = (kind: SurfaceKind) => MOTION_FALLBACK[kind] !== undefined

/** 页面与弹层的表面：底色可以是渐变，只写在 background 上。 */
const PAGE_ROLES: readonly SurfaceRole[] = ['canvas', 'card', 'floating', 'dialog']

/**
 * 每种变量写在哪个属性上；backdrop 未设置时回退 none（不加滤镜）。控件的底色保留规则原来的写法（background 或
 * background-color），页面与弹层的表面只用 background。运动的变量写在过渡的时长与缓动、圆点的 width 与 transform、
 * 按钮的 scale 上，也可以先赋给组件的局部变量（不以 --vl- 开头）再由这些属性读取。
 */
function properties(role: SurfaceRole, kind: SurfaceKind): readonly string[] {
  switch (kind) {
    case 'bg':
    case 'hover-bg':
    case 'active-bg':
    case 'focus-bg':
      return PAGE_ROLES.includes(role) ? ['background'] : ['background', 'background-color']
    case 'shadow':
    case 'active-shadow':
      return ['box-shadow']
    case 'backdrop':
      return ['backdrop-filter']
    case 'lead-duration':
    case 'trail-duration':
      return ['transition', 'transition-duration']
    case 'lead-ease':
    case 'trail-ease':
      return ['transition', 'transition-timing-function']
    case 'press-stretch':
      return ['width', 'transform']
    case 'press-scale':
      return ['scale']
  }
}

/** 组件的局部变量（如 `--switch-stretch`）：不以 `--vl-` 开头，不会与令牌混淆。 */
const LOCAL_PROPERTY = /^--(?!vl-)[a-z][\w-]*$/

/** `--vl-surface-<角色>-<种类>`（种类可以带连字符，如 hover-bg）。 */
const TOKEN = /^--vl-surface-([a-z]+)-([a-z-]+)$/

/** 统一值里的空白（格式化工具会把长的 var() 拆成多行）：括号内侧不留空格，其余空白合成一个空格。 */
const normalizeValue = (value: string) =>
  value.replace(/\s+/g, ' ').replace(/\(\s/g, '(').replace(/\s\)/g, ')').trim()

/** 所有含 `--vl-surface-` 的声明：`属性: 值`（值里可能有嵌套的 var()）。 */
const declarations = cssFiles.flatMap(({ file, css }) =>
  [...css.matchAll(/([\w-]+)\s*:\s*([^;{}]*--vl-surface-[^;{}]*)/g)].map((m) => ({
    file,
    property: m[1] as string,
    value: normalizeValue(m[2] as string),
  })),
)

/** 值里每一处 `var(--vl-surface-<角色>-<种类>[, 回退])`：回退里可能有嵌套的 var()；whole 表示它就是整个值。 */
function surfaceReads(value: string) {
  return [...value.matchAll(/var\(--vl-surface-([a-z]+)-([a-z-]+)(,)?/g)].map((m) => {
    let depth = 0
    let end = value.length
    for (let i = m.index + 3; i < value.length; i++) {
      if (value[i] === '(') depth++
      else if (value[i] === ')' && --depth === 0) {
        end = i
        break
      }
    }
    return {
      role: m[1] as SurfaceRole,
      kind: m[2] as SurfaceKind,
      fallback: m[3] ? value.slice(m.index + m[0].length, end).trim() : undefined,
      whole: m.index === 0 && end === value.length - 1,
    }
  })
}

/**
 * 声明对角色变量的引用是否不规整，返回原因（规整时为 undefined）。角色与种类必须已知；外观的变量（底色、阴影、背景
 * 滤镜）是整个值、写在对应的属性上、带非空的回退（backdrop 回退 none）；运动的变量写在对应的属性或局部变量上，可以在
 * calc() 或过渡列表里，回退必须是默认动效（MOTION_FALLBACK）。
 */
function misplaced(property: string, value: string): string | undefined {
  const reads = surfaceReads(value)
  if (reads.length === 0) return 'not read through var(--vl-surface-…)'
  for (const { role, kind, fallback, whole } of reads) {
    const token = `--vl-surface-${role}-${kind}`
    if (!SURFACE_ROLES.includes(role) || !KINDS[role].includes(kind)) return `${token}: unknown`
    if (fallback === undefined || fallback === '') return `${token}: no fallback`
    if (isMotion(kind)) {
      if (!properties(role, kind).includes(property) && !LOCAL_PROPERTY.test(property))
        return `${token}: on ${property}`
      if (fallback !== MOTION_FALLBACK[kind]) return `${token}: fallback ${fallback}`
    } else {
      if (!whole) return `${token}: not the whole value`
      if (!properties(role, kind).includes(property)) return `${token}: on ${property}`
      if (kind === 'backdrop' && fallback !== 'none') return `${token}: fallback ${fallback}`
    }
  }
  return undefined
}

/** 统一选择器里的空白（格式化工具会把长的 `:not(…)` 拆成多行）：括号内侧不留空格，逗号后一个空格。 */
const normalize = (selector: string) =>
  selector
    .replace(/\s+/g, ' ')
    .replace(/\(\s+/g, '(')
    .replace(/\s+\)/g, ')')
    .replace(/\s*,\s*/g, ', ')
    .trim()

/** 按顶层逗号拆分选择器列表（`:is(a, b)` 括号内的逗号不拆）。 */
function splitTop(list: string): string[] {
  const out: string[] = []
  let depth = 0
  let cur = ''
  for (const ch of list) {
    if (ch === '(') depth++
    else if (ch === ')') depth--
    if (ch === ',' && depth === 0) {
      out.push(cur)
      cur = ''
    } else cur += ch
  }
  out.push(cur)
  return out.map(normalize).filter(Boolean)
}

/** 最内层的「选择器 { 声明 }」。 */
const rules = (css: string) =>
  [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((m) => ({
    selectors: splitTop(m[1] as string),
    body: m[2] as string,
  }))

/** 选择器是 base 本身，或 base 加上状态、伪元素等后缀（`:hover`、`.ant-select-focused`、`::after`）。 */
const extendsSelector = (selector: string, base: string) =>
  selector === base || (selector.startsWith(base) && /^[:.[]/.test(selector.slice(base.length)))

/** 登记的选择器与 base.css 中的写法用同样的空白比较。 */
const registered = (role: SurfaceRole) => ANTD_SURFACE_SELECTORS[role].map(normalize)

/** 规则体里读取的角色变量（`--vl-surface-<角色>-<种类>`）。 */
const tokensIn = (body: string) =>
  [...body.matchAll(/var\((--vl-surface-[\w-]+),/g)].map((m) => {
    const [, role, kind] = TOKEN.exec(m[1] as string) ?? []
    return { role: role as SurfaceRole, kind: kind as SurfaceKind }
  })

describe('角色与变量的种类', () => {
  it('SURFACE_KINDS 与约定一致，每个角色都在 SURFACE_ROLES 中', () => {
    expect(SURFACE_KINDS).toEqual(KINDS)
    expect([...SURFACE_ROLES].sort()).toEqual(Object.keys(KINDS).sort())
  })
})

describe('样式表对表面角色变量的引用', () => {
  it('能找到引用：每个角色的每种变量至少被一个表面读取', () => {
    for (const role of SURFACE_ROLES)
      for (const kind of KINDS[role])
        expect(
          declarations.some((d) =>
            surfaceReads(d.value).some((r) => r.role === role && r.kind === kind),
          ),
          `--vl-surface-${role}-${kind}`,
        ).toBe(true)
  })

  it('只用已知的角色与该角色的种类（如 canvas 只有 bg，prominent 没有 bg）', () => {
    const offenders = cssFiles.flatMap(({ file, css }) =>
      [...css.matchAll(/--vl-surface-[\w-]*/g)]
        .map((m) => m[0])
        .filter((name) => {
          const [, role, kind] = TOKEN.exec(name) ?? []
          return !(
            SURFACE_ROLES.includes(role as SurfaceRole) &&
            KINDS[role as SurfaceRole].includes(kind as SurfaceKind)
          )
        })
        .map((name) => `${file}: ${name}`),
    )
    expect(offenders).toEqual([])
  })

  it('写在对应的属性上，并以原来的取值作回退：var(--vl-surface-<角色>-<种类>, …)', () => {
    const offenders = declarations
      .map(({ file, property, value }) => {
        const reason = misplaced(property, value)
        return reason && `${file}: ${property}: ${value} (${reason})`
      })
      .filter(Boolean)
    expect(offenders).toEqual([])
  })

  it('检查本身：接受规整的外观与运动变量，拒绝未知的种类、错误的属性、缺少或改变默认的回退', () => {
    const accepted: [string, string][] = [
      ['background', 'var(--vl-surface-card-bg, var(--vl-color-bg-surface))'],
      ['backdrop-filter', 'var(--vl-surface-thumb-backdrop, none)'],
      ['--segmented-lead-ease', 'var(--vl-surface-thumb-lead-ease, var(--vl-motion-ease-spring))'],
      [
        'transition-duration',
        'var(--vl-surface-thumb-trail-duration, var(--vl-motion-duration-spring)), var(--vl-motion-duration-spring)',
      ],
      ['width', 'calc(var(--switch-handle) + var(--vl-surface-knob-press-stretch, 0px))'],
      ['scale', 'var(--vl-surface-prominent-press-scale, none)'],
    ]
    for (const [property, value] of accepted)
      expect(misplaced(property, value), `${property}: ${value}`).toBeUndefined()
    const rejected: [string, string][] = [
      // 未知的种类，或该角色没有的种类
      [
        'transition-duration',
        'var(--vl-surface-thumb-lead-speed, var(--vl-motion-duration-spring))',
      ],
      ['scale', 'var(--vl-surface-knob-press-scale, none)'],
      ['--x', 'var(--vl-surface-field-press-stretch, 0px)'],
      // 错误的属性（局部变量也不能以 --vl- 开头）
      ['width', 'var(--vl-surface-thumb-lead-duration, var(--vl-motion-duration-spring))'],
      ['--vl-x', 'var(--vl-surface-knob-press-stretch, 0px)'],
      ['transform', 'var(--vl-surface-control-press-scale, none)'],
      ['--card-bg', 'var(--vl-surface-card-bg, var(--vl-color-bg-surface))'],
      // 缺少回退，或回退不是默认动效
      ['transition-duration', 'var(--vl-surface-thumb-lead-duration)'],
      [
        'transition-duration',
        'var(--vl-surface-thumb-lead-duration, var(--vl-motion-duration-slow))',
      ],
      ['scale', 'var(--vl-surface-control-press-scale, 1.05)'],
      // 外观的变量必须是整个值
      ['background', 'linear-gradient(var(--vl-surface-card-bg, white), white)'],
      ['backdrop-filter', 'var(--vl-surface-card-backdrop, blur(2px))'],
    ]
    for (const [property, value] of rejected)
      expect(misplaced(property, value), `${property}: ${value}`).toBeDefined()
  })

  it('变量不在库里定义（由皮肤设置），默认外观不变', () => {
    const offenders = cssFiles.flatMap(({ file, css }) =>
      [...css.matchAll(/(--vl-surface-[\w-]*)\s*:/g)].map((m) => `${file}: ${m[1]}`),
    )
    expect(offenders).toEqual([])
  })

  it('TSX 中的 data-vl-surface 只用已知的角色（写成字符串字面量的，包括条件表达式里的）', () => {
    const roles = walk(srcDir, ['.tsx']).flatMap((f) =>
      [
        ...readFileSync(f, 'utf8').matchAll(/data-vl-surface(?:="([^"]*)"|=\{[^}]*?'([^']*)')/g),
      ].map((m) => ({ file: relative(pkgRoot, f), role: (m[1] ?? m[2]) as string })),
    )
    for (const role of ['canvas', 'card', 'floating', 'dialog', 'track', 'thumb', 'knob'])
      expect(
        roles.some((r) => r.role === role),
        role,
      ).toBe(true)
    expect(roles.filter((r) => !SURFACE_ROLES.includes(r.role as SurfaceRole))).toEqual([])
  })
})

describe('antd 渲染的表面', () => {
  it('ANTD_SURFACE_SELECTORS 中的每个选择器都在 base.css 中，它（加上状态后缀）的规则读取该角色的全部变量', () => {
    const all = rules(base)
    for (const role of SURFACE_ROLES)
      for (const selector of registered(role)) {
        const own = all.filter((r) => r.selectors.some((s) => extendsSelector(s, selector)))
        expect(own.length, `${selector} 不在 base.css 中`).toBeGreaterThan(0)
        const read = new Set(
          own.flatMap((r) =>
            tokensIn(r.body)
              .filter((t) => t.role === role)
              .map((t) => t.kind),
          ),
        )
        for (const kind of KINDS[role].filter((k) => !isMotion(k)))
          expect(read.has(kind), `${selector} 没有读取 --vl-surface-${role}-${kind}`).toBe(true)
      }
  })

  it('base.css 不读取运动的变量：antd 渲染的元素不跟随皮肤的运动', () => {
    const read = rules(base).flatMap((r) => tokensIn(r.body))
    expect(read.filter((t) => isMotion(t.kind))).toEqual([])
  })

  it('base.css 中读取角色变量的选择器都带 data-vl-surface，或是该角色登记在 ANTD_SURFACE_SELECTORS 中的选择器（可加后缀）', () => {
    const offenders = rules(base).flatMap((r) => {
      const read = new Set(tokensIn(r.body).map((t) => t.role))
      return [...read].flatMap((role) =>
        r.selectors
          .filter(
            (s) =>
              !s.includes('[data-vl-surface') &&
              !registered(role).some((base) => extendsSelector(s, base)),
          )
          .map((s) => `${role}: ${s}`),
      )
    })
    expect(offenders).toEqual([])
  })

  it('状态变量（悬停、按下、聚焦）只写在带状态后缀的选择器上，静止的变量写在登记的选择器本身（或其伪元素）上', () => {
    const STATE_KINDS: readonly SurfaceKind[] = [
      'hover-bg',
      'active-bg',
      'focus-bg',
      'active-shadow',
    ]
    const offenders = rules(base).flatMap((r) =>
      tokensIn(r.body).flatMap(({ role, kind }) =>
        r.selectors
          .filter((s) => {
            const base = registered(role).find((b) => extendsSelector(s, b))
            if (base === undefined) return false
            const suffix = s.slice(base.length)
            return STATE_KINDS.includes(kind)
              ? suffix === ''
              : suffix !== '' && suffix !== '::after'
          })
          .map((s) => `${role}-${kind}: ${s}`),
      ),
    )
    expect(offenders).toEqual([])
  })
})

describe('surfaceSelector', () => {
  it('一个角色：属性选择器加上该角色的 antd 选择器', () => {
    expect(surfaceSelector('card')).toBe('[data-vl-surface="card"]')
    for (const role of SURFACE_ROLES)
      expect(splitTop(surfaceSelector(role))).toEqual([
        `[data-vl-surface="${role}"]`,
        ...ANTD_SURFACE_SELECTORS[role],
      ])
  })

  it('antd 选择器匹配元素本身（不含伪元素），可以用于 querySelectorAll 与 :is()；写法与 base.css 相同', () => {
    for (const role of SURFACE_ROLES)
      for (const s of ANTD_SURFACE_SELECTORS[role]) {
        expect(s, s).not.toMatch(/::/)
        expect(normalize(s), s).toBe(s)
      }
  })

  it('不传角色：全部角色', () => {
    const list = splitTop(surfaceSelector())
    for (const role of SURFACE_ROLES) {
      expect(list).toContain(`[data-vl-surface="${role}"]`)
      for (const s of ANTD_SURFACE_SELECTORS[role]) expect(list).toContain(s)
    }
    expect(new Set(list).size).toBe(list.length)
  })
})
