/**
 * 组件库自身的守卫：自研组件的 CSS Modules 没有写死颜色与时长，统一状态层与焦点环的写法，
 * 以及 antd 只作为内部实现（入口不转出 antd）。库的引用边界见 boundary.test.ts。
 */
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { toAntdTheme } from '../src/theme/antd.ts'
import { compileTheme, resolveTheme } from '../src/theme/compile.ts'
import { deriveColors } from '../src/theme/derive.ts'
import { defaultTheme } from '../src/themes/index.ts'
import { controlGeometry } from '../src/tokens/component.ts'
import { toHex } from '../src/tokens/oklch.ts'

const pkgRoot = fileURLToPath(new URL('../', import.meta.url))
const uiSrc = fileURLToPath(new URL('../src/', import.meta.url))

function walk(dir: string, exts: readonly string[], out: string[] = []): string[] {
  let entries: string[]
  try {
    entries = readdirSync(dir)
  } catch {
    return out // 目录不存在（如 plugins/ 尚未创建）
  }
  for (const name of entries) {
    if (name === 'node_modules' || name === 'dist' || name.startsWith('.')) continue
    const full = join(dir, name)
    if (statSync(full).isDirectory()) walk(full, exts, out)
    else if (exts.some((e) => name.endsWith(e))) out.push(full)
  }
  return out
}

describe('自研组件样式只引用令牌', () => {
  it('CSS Modules 中没有写死颜色值', () => {
    const files = walk(uiSrc, ['.module.css'])
    expect(files.length).toBeGreaterThan(0)
    const color = /#[0-9a-f]{3,8}\b|\b(?:rgb|rgba|hsl|hsla|oklch|oklab|lab|lch)\(/i
    const offenders = files.filter((f) => color.test(readFileSync(f, 'utf8')))
    expect(offenders.map((f) => relative(pkgRoot, f))).toEqual([])
  })

  it('CSS Modules 中的时长都来自动效令牌', () => {
    const files = walk(uiSrc, ['.module.css'])
    const duration = /(?<![\w-])\d+(?:\.\d+)?m?s\b/
    const offenders = files.filter((f) => duration.test(readFileSync(f, 'utf8')))
    expect(offenders.map((f) => relative(pkgRoot, f))).toEqual([])
  })

  // 按下立即变深，不缩放、不位移；悬停与按下统一用状态层（base.css 的 data-vl-state）。皮肤可以让按钮按下时缩放，
  // 但只能通过 control / prominent 的 press-scale 变量，未设置时为 none（见 src/theme/surfaces.ts）
  it('按下状态（:active）不改变 transform，不平移、旋转；缩放只来自回退 none 的 press-scale 变量', () => {
    const files = [
      ...walk(uiSrc, ['.css']),
      ...walk(join(pkgRoot, 'examples'), ['.css']),
      ...walk(join(pkgRoot, 'stories'), ['.css']),
    ]
    const pressScale = /^(?:none|var\(--vl-surface-(?:control|prominent)-press-scale, none\))$/
    const offenders = files.flatMap((f) =>
      [...readFileSync(f, 'utf8').matchAll(/([^{}]*:active[^{}]*)\{([^}]*)\}/g)]
        .filter((m) => {
          const body = m[2] as string
          if (/(?<![\w-])(?:transform|translate|rotate)\s*:/.test(body)) return true
          return [...body.matchAll(/(?<![\w-])scale\s*:\s*([^;]+)/g)].some(
            (d) => !pressScale.test((d[1] as string).trim()),
          )
        })
        .map((m) => `${relative(pkgRoot, f)}: ${(m[1] as string).trim()}`),
    )
    expect(offenders).toEqual([])
  })

  it('统一状态层叠加内容色，透明度与时长取令牌', () => {
    const css = readFileSync(join(uiSrc, 'base.css'), 'utf8')
    expect(css).toMatch(/\[data-vl-state\]\)::before\s*\{[^}]*background:\s*currentColor/)
    expect(css).toMatch(/:hover::before\s*\{\s*opacity:\s*var\(--vl-state-hover-opacity\)/)
    expect(css).toMatch(
      /:active::before\s*\{\s*opacity:\s*var\(--vl-state-press-opacity\);\s*transition-duration:\s*var\(--vl-motion-duration-instant\)/,
    )
    expect(css).toMatch(/:is\(:disabled, \[aria-disabled="true"\]\)::before\s*\{\s*opacity:\s*0/)
  })

  // 键盘焦点环统一为 2px 强调色、外扩 2px（令牌 focus-ring-width、focus-ring-offset）；antd 组件的线宽与颜色来自
  // 主题映射，外扩由 base.css 补齐
  it('antd 组件的键盘焦点环：主题映射 2px 强调色，base.css 外扩 2px', () => {
    for (const mode of ['light', 'dark'] as const) {
      const theme = resolveTheme(defaultTheme, mode)
      const token = toAntdTheme(theme).token ?? {}
      expect(token.lineWidthFocus).toBe(2)
      expect(token.colorPrimaryBorder).toBe(toHex(theme.colors.accent))
      const vars = compileTheme(theme)
      expect(vars['--vl-focus-ring-width']).toBe('2px')
      expect(vars['--vl-focus-ring-offset']).toBe('2px')
    }
    const css = readFileSync(join(uiSrc, 'base.css'), 'utf8')
    // antd 的样式在级联层里，这条规则放在其后的 @layer vellum 中，不需要提高优先级：:is(…)，第一项是复选框
    const rule = /^\s*:is\(\s*(\.ant-checkbox:has[^{]*)\)\s*\{([^}]*)\}/m.exec(css)
    expect(rule, '缺少 antd 组件焦点环的覆盖规则').not.toBeNull()
    const [, selectors = '', body = ''] = rule ?? []
    for (const s of [
      '.ant-checkbox:has(.ant-checkbox-input:focus-visible)',
      '.ant-pagination-item:focus-visible',
      '.ant-slider-handle:focus-visible',
      '.ant-color-picker-trigger:focus-visible',
    ])
      expect(selectors).toContain(s)
    expect(body).toMatch(
      /outline:\s*var\(--vl-focus-ring-width\) solid var\(--vl-color-focus-ring\)/,
    )
    expect(body).toMatch(/outline-offset:\s*var\(--vl-focus-ring-offset\)/)
  })

  // 焦点环的线宽、外扩与聚焦光环的宽度只定义一次（令牌 focus-*，antd 的取值出自同一个常量）
  it('CSS 中的焦点环与聚焦光环不写死线宽、外扩与光环宽度', () => {
    const files = walk(uiSrc, ['.css'])
    const literal =
      /outline:\s*\d+px\s+solid\s+var\(--vl-color-focus-ring\)|outline-offset:\s*-?\d+px|0 0 0 \d+px var\(--vl-color-focus-halo\)/
    const offenders = files.filter((f) => literal.test(readFileSync(f, 'utf8')))
    expect(offenders.map((f) => relative(pkgRoot, f))).toEqual([])
    const token = toAntdTheme(resolveTheme(defaultTheme, 'light')).token ?? {}
    expect(token.controlOutlineWidth).toBe(3)
    expect(compileTheme(resolveTheme(defaultTheme, 'light'))['--vl-focus-halo-width']).toBe('3px')
  })

  // base.css 读不到 TS 的取值：选择器的内边距与填充式输入框的错误、警告光环在 base.css 中写成字面量，
  // 必须与唯一的那份取值（controlGeometry、deriveColors）一致
  it('base.css 的输入类控件内边距与状态光环与 controlGeometry、deriveColors 一致', () => {
    const css = readFileSync(join(uiSrc, 'base.css'), 'utf8')
    const padding = (selector: string) =>
      Number(
        new RegExp(
          `^\\s*${selector.replace('.', '\\.')} \\{\\s*--ant-select-padding-horizontal: (\\d+)px;`,
          'm',
        ).exec(css)?.[1],
      )
    const { fieldPaddingInline } = controlGeometry
    expect(padding('.ant-select')).toBe(fieldPaddingInline.md)
    expect(padding('.ant-select-sm')).toBe(fieldPaddingInline.sm)
    expect(padding('.ant-select-lg')).toBe(fieldPaddingInline.lg)
    const input = toAntdTheme(resolveTheme(defaultTheme, 'light')).components?.Input
    expect([input?.paddingInlineSM, input?.paddingInline, input?.paddingInlineLG]).toEqual([
      fieldPaddingInline.sm,
      fieldPaddingInline.md,
      fieldPaddingInline.lg,
    ])
    const mix = (color: string) =>
      [
        ...css.matchAll(
          new RegExp(`color-mix\\(in oklch, var\\(--vl-color-${color}\\) (\\d+)%`, 'g'),
        ),
      ].map((m) => Number(m[1]) / 100)
    for (const mode of ['light', 'dark'] as const) {
      const { statusHalo } = deriveColors(resolveTheme(defaultTheme, mode).colors, mode)
      expect(mix('danger')).toEqual([statusHalo.danger.alpha])
      expect(mix('warning')).toEqual([statusHalo.warning.alpha])
    }
  })

  // 加载指示的旋转与「延迟出现」只有一份（loading.module.css），各组件把它的类名加在自己的元素上
  it('加载指示的旋转与延迟出现的关键帧不在各组件里重复定义', () => {
    const files = walk(uiSrc, ['.css']).filter((f) => !f.endsWith('loading.module.css'))
    const copy =
      /@keyframes[^{]*\{\s*(?:to\s*\{\s*transform:\s*rotate\([^)]*\);\s*\}|from\s*\{\s*opacity:\s*0;\s*\})\s*\}/
    const offenders = files.filter((f) => copy.test(readFileSync(f, 'utf8')))
    expect(offenders.map((f) => relative(pkgRoot, f))).toEqual([])
  })
})

// antd 只作为内部实现，每个导出都是自有封装（不依赖使用方代码的约束见 boundary.test.ts）
const ANTD_REEXPORT =
  /\bexport\s+(?:type\s+)?(?:\*(?:\s+as\s+\w+)?|\{[^}]*\})\s*from\s*['"](?:antd|@ant-design\/[^'"]+)(?:\/[^'"]*)?['"]/

describe('antd 只作为内部实现', () => {
  it('正则能识别转出写法', () => {
    expect(ANTD_REEXPORT.test("export { Select } from 'antd'")).toBe(true)
    expect(ANTD_REEXPORT.test("export type { InputRef } from 'antd'")).toBe(true)
    expect(ANTD_REEXPORT.test("export {\n  Form,\n  Input,\n} from 'antd'")).toBe(true)
    expect(ANTD_REEXPORT.test("export * from 'antd'")).toBe(true)
    expect(ANTD_REEXPORT.test("export * as antd from 'antd/es/button'")).toBe(true)
    expect(ANTD_REEXPORT.test("import { Select } from 'antd'")).toBe(false)
    expect(ANTD_REEXPORT.test("export { Select } from './inputs.tsx'")).toBe(false)
  })

  const sources = walk(uiSrc, ['.ts', '.tsx'])

  it("源码中没有 `export … from 'antd'`（类型也不例外）", () => {
    expect(sources.length).toBeGreaterThan(0)
    const offenders = sources
      .filter((f) => ANTD_REEXPORT.test(readFileSync(f, 'utf8')))
      .map((f) => relative(pkgRoot, f))
    expect(offenders).toEqual([])
  })

  it('各入口都没有原样导出 antd 的组件（包括赋值后再导出）', async () => {
    const ui: Record<string, unknown> = {
      ...(await import('../src/index.ts')),
      ...(await import('../src/charts.ts')),
      ...(await import('../src/ai.ts')),
      ...(await import('../src/skins.ts')),
    }
    const antd: Record<string, unknown> = await import('antd')
    const antdValues = new Set(
      Object.values(antd).filter((v) => typeof v === 'function' || (typeof v === 'object' && v)),
    )
    const same = Object.entries(ui)
      .filter(([, v]) => antdValues.has(v))
      .map(([k]) => k)
    expect(same).toEqual([])
    // 这个用例在测试体内加载各入口与 antd（单独运行约 1.5 秒），并行跑全部测试时加载可能超过默认的 5 秒；
    // 限时只针对加载时间，断言不变
  }, 30_000)
})

// 红线 14：生产环境是 Windows，文件系统不区分大小写。构建按模块输出（`X.tsx` → `X.js`、`X.d.ts`），
// `Heatmap.tsx` 与 `heatmap.ts` 在源码中不冲突，输出的 `Heatmap.d.ts` / `heatmap.d.ts` 却会互相覆盖
describe('文件名不区分大小写时不冲突', () => {
  /** 构建产物的文件名（不含扩展名的部分），小写。 */
  const outputName = (f: string) =>
    relative(uiSrc, f)
      .split('\\')
      .join('/')
      .replace(/\.(tsx|ts)$/, '')
      .replace(/\.module\.css$/, '.module')
      .toLowerCase()

  it('能识别只有大小写不同的模块', () => {
    expect(outputName(join(uiSrc, 'a/Heatmap.tsx'))).toBe(outputName(join(uiSrc, 'a/heatmap.ts')))
    expect(outputName(join(uiSrc, 'a/heatmap.module.css'))).not.toBe(
      outputName(join(uiSrc, 'a/Heatmap.tsx')),
    )
  })

  it('src 中没有输出名只有大小写不同的文件', () => {
    const files = walk(uiSrc, ['.ts', '.tsx', '.css'])
    const seen = new Map<string, string>()
    const clashes: string[] = []
    for (const f of files) {
      const key = outputName(f)
      const prev = seen.get(key)
      if (prev) clashes.push(`${relative(pkgRoot, prev)} ↔ ${relative(pkgRoot, f)}`)
      else seen.set(key, f)
    }
    expect(clashes).toEqual([])
  })
})

// 图标：组件库内部的固定图标直接导入 Lucide 图标；名称注册表只由按名称取图标的路径导入，只画自己固定图标的组件不包含它
describe('图标注册表只由按名称取图标的路径导入', () => {
  const sources = walk(uiSrc, ['.ts', '.tsx']).filter((f) => !f.endsWith('.d.ts'))
  const rel = (f: string) => relative(pkgRoot, f).split('\\').join('/')
  const read = (f: string) => readFileSync(f, 'utf8')
  /** 导入的模块名：静态 import / export … from、副作用 import、动态 import()。 */
  const imports = (text: string) =>
    [...text.matchAll(/(?:\bfrom\s*|\bimport\s*\(\s*|\bimport\s+)['"]([^'"]+)['"]/g)].map(
      (m) => m[1] as string,
    )
  /** 去掉注释：TSDoc 里的示例（`icon="plus"`）不是代码。 */
  const code = (text: string) => text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')
  const REGISTRY = /(^|\/)iconRegistry(\.ts)?$/

  it('只有 Icon.tsx 导入注册表', () => {
    expect(sources.length).toBeGreaterThan(100)
    const importers = sources.filter((f) => imports(read(f)).some((s) => REGISTRY.test(s)))
    expect(importers.map(rel)).toEqual(['src/components/Icon.tsx'])
  })

  it('名称表只有名称，不导入任何模块（IconName 不依赖注册表）', () => {
    expect(imports(read(join(uiSrc, 'components/iconNames.ts')))).toEqual([])
  })

  it('组件库内部不按名称取图标：固定图标直接导入 Lucide 图标', () => {
    const allowed = new Set([
      'src/components/Icon.tsx',
      'src/components/iconRegistry.ts',
      'src/components/iconNames.ts',
    ])
    // `icon="close"`、`icon: 'close'`、`icon={'close'}`、`<Icon name="close" />`
    const byName = /\bicon(?:=\{?|:\s*)['"][a-z][a-z0-9-]*['"]|<Icon\b[^>]*\bname=/
    const offenders = sources
      .filter((f) => !allowed.has(rel(f)) && byName.test(code(read(f))))
      .map(rel)
    expect(offenders).toEqual([])
  })
})
