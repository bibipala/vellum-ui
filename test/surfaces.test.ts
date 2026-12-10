/**
 * 表面角色（src/theme/surfaces.ts）：皮肤只靠 CSS 变量改写表面，所以样式表里对角色变量的引用必须规整——
 * 角色与种类都是已知的、写在对应的属性上、带有原来取值的回退（未设置时外观不变），变量本身不在库里定义；
 * antd 渲染的弹层加不上 data-vl-surface，base.css 对它们的选择器与 ANTD_SURFACE_SELECTORS 一致。
 */
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import type { SurfaceRole } from '../src/theme/surfaces.ts'
import { ANTD_SURFACE_SELECTORS, SURFACE_ROLES, surfaceSelector } from '../src/theme/surfaces.ts'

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

/** 每种变量写在哪个属性上；backdrop 未设置时回退 none（不加滤镜）。 */
const PROPERTY = { bg: 'background', shadow: 'box-shadow', backdrop: 'backdrop-filter' } as const
type Kind = keyof typeof PROPERTY
/** 每个角色有哪些变量：画布只有底色。 */
const KINDS: Record<SurfaceRole, readonly Kind[]> = {
  canvas: ['bg'],
  card: ['bg', 'shadow', 'backdrop'],
  floating: ['bg', 'shadow', 'backdrop'],
  dialog: ['bg', 'shadow', 'backdrop'],
}

/** 所有含 `--vl-surface-` 的声明：`属性: 值`（值里可能有嵌套的 var()）。 */
const declarations = cssFiles.flatMap(({ file, css }) =>
  [...css.matchAll(/([\w-]+)\s*:\s*([^;{}]*--vl-surface-[^;{}]*)/g)].map((m) => ({
    file,
    property: m[1] as string,
    value: (m[2] as string).trim(),
  })),
)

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
  return out.map((x) => x.replace(/\s+/g, ' ').trim()).filter(Boolean)
}

/** 最内层的「选择器 { 声明 }」。 */
const rules = (css: string) =>
  [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((m) => ({
    selectors: splitTop(m[1] as string),
    body: m[2] as string,
  }))

describe('样式表对表面角色变量的引用', () => {
  it('能找到引用：每个角色至少被一个表面读取', () => {
    for (const role of SURFACE_ROLES)
      expect(
        declarations.some((d) => d.value.includes(`--vl-surface-${role}-`)),
        role,
      ).toBe(true)
  })

  it('只用已知的角色与种类（canvas 只有 bg）', () => {
    const offenders = cssFiles.flatMap(({ file, css }) =>
      [...css.matchAll(/--vl-surface-[\w-]*/g)]
        .map((m) => m[0])
        .filter((name) => {
          const [, role, kind] = /^--vl-surface-([a-z]+)-([a-z]+)$/.exec(name) ?? []
          return !(
            SURFACE_ROLES.includes(role as SurfaceRole) &&
            KINDS[role as SurfaceRole].includes(kind as Kind)
          )
        })
        .map((name) => `${file}: ${name}`),
    )
    expect(offenders).toEqual([])
  })

  it('写在对应的属性上，并以原来的取值作回退：var(--vl-surface-<角色>-<种类>, …)', () => {
    const offenders = declarations
      .filter(({ property, value }) => {
        const m = /^var\(--vl-surface-([a-z]+)-([a-z]+),\s*(.+)\)$/.exec(value)
        if (!m) return true
        const [, , kind, fallback] = m
        if (PROPERTY[kind as Kind] !== property) return true
        return kind === 'backdrop' ? fallback !== 'none' : !fallback?.trim()
      })
      .map(({ file, property, value }) => `${file}: ${property}: ${value}`)
    expect(offenders).toEqual([])
  })

  it('变量不在库里定义（由皮肤设置），默认外观不变', () => {
    const offenders = cssFiles.flatMap(({ file, css }) =>
      [...css.matchAll(/(--vl-surface-[\w-]*)\s*:/g)].map((m) => `${file}: ${m[1]}`),
    )
    expect(offenders).toEqual([])
  })

  it('TSX 中的 data-vl-surface 只用已知的角色', () => {
    const roles = walk(srcDir, ['.tsx']).flatMap((f) =>
      [...readFileSync(f, 'utf8').matchAll(/data-vl-surface="([^"]*)"/g)].map((m) => ({
        file: relative(pkgRoot, f),
        role: m[1] as string,
      })),
    )
    expect(roles.length).toBeGreaterThan(0)
    expect(roles.filter((r) => !SURFACE_ROLES.includes(r.role as SurfaceRole))).toEqual([])
  })
})

describe('antd 渲染的表面', () => {
  it('ANTD_SURFACE_SELECTORS 中的每个选择器都在 base.css 中，且所在规则读取该角色的全部变量', () => {
    const all = rules(base)
    for (const role of SURFACE_ROLES)
      for (const selector of ANTD_SURFACE_SELECTORS[role]) {
        const rule = all.find((r) => r.selectors.includes(selector))
        expect(rule, `${selector} 不在 base.css 中`).toBeDefined()
        for (const kind of KINDS[role])
          expect(rule?.body, `${selector} 没有读取 --vl-surface-${role}-${kind}`).toMatch(
            new RegExp(`${PROPERTY[kind]}:\\s*var\\(--vl-surface-${role}-${kind},`),
          )
      }
  })

  it('base.css 中读取角色变量的选择器都登记在 ANTD_SURFACE_SELECTORS 或带 data-vl-surface', () => {
    const offenders = rules(base)
      .filter((r) => r.body.includes('--vl-surface-'))
      .flatMap((r) =>
        r.selectors.filter(
          (s) =>
            !s.includes('[data-vl-surface') &&
            !SURFACE_ROLES.some((role) => ANTD_SURFACE_SELECTORS[role].includes(s)),
        ),
      )
    expect(offenders).toEqual([])
  })
})

describe('surfaceSelector', () => {
  it('一个角色：属性选择器加上该角色的 antd 选择器', () => {
    expect(surfaceSelector('card')).toBe('[data-vl-surface="card"]')
    expect(surfaceSelector('floating')).toBe(
      ['[data-vl-surface="floating"]', ...ANTD_SURFACE_SELECTORS.floating].join(', '),
    )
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
