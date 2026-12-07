import { theme as antdTheme } from 'antd'
import { describe, expect, it } from 'vitest'
import { toAntdTheme } from '../src/theme/antd.ts'
import {
  compileTheme,
  compileThemeWithDerived,
  cssVar,
  extendTheme,
  METER_TONES,
  resolveTheme,
  toCssText,
} from '../src/theme/compile.ts'
import { antdCssVarClass } from '../src/theme/context.ts'
import { deriveColors, deriveStates } from '../src/theme/derive.ts'
import { defaultTheme } from '../src/themes/index.ts'
import { controlGeometry } from '../src/tokens/component.ts'
import { contrastRatio, formatOklch, oklch, toHex } from '../src/tokens/oklch.ts'
import { defaultScale, defaultSpring, defaultSpringBounce } from '../src/tokens/semantic.ts'
import { springEasing } from '../src/tokens/spring.ts'
import { viewerStageTokens } from '../src/tokens/viewer-stage.ts'

describe('OKLCH', () => {
  it('格式化为 CSS oklch()', () => {
    expect(formatOklch(oklch(0.5, 0.1, 30))).toBe('oklch(50% 0.1 30)')
    expect(formatOklch(oklch(0, 0, 0, 0.45))).toBe('oklch(0% 0 none / 0.45)')
    // 灰色没有色相：输出 `none`，color-mix(in oklch) 时取另一种颜色的色相
    expect(formatOklch(oklch(1, 0, 263))).toBe('oklch(100% 0 none)')
    expect(formatOklch(oklch(1.2, 0.5, -30))).toBe('oklch(100% 0.4 330)')
  })

  it('转换为 sRGB 十六进制', () => {
    expect(toHex(oklch(1, 0, 0))).toBe('#ffffff')
    expect(toHex(oklch(0, 0, 0))).toBe('#000000')
    expect(toHex(oklch(0, 0, 0, 0.5))).toBe('#00000080')
    // 纯红 #ff0000 ≈ oklch(0.628 0.2577 29.23)
    expect(toHex(oklch(0.628, 0.2577, 29.23))).toBe('#ff0000')
  })

  it('非有限数、负彩度、越界不透明度不会产出非法 CSS 或色相翻转的十六进制', () => {
    expect(formatOklch(oklch(0.5, -0.2, 30, -0.5))).toBe('oklch(50% 0 none / 0)')
    expect(formatOklch(oklch(Number.NaN, Number.NaN, Number.NaN, Number.NaN))).toBe(
      'oklch(0% 0 none / 0)',
    )
    expect(formatOklch(oklch(0.5, 0.1, 200, 0.9999))).toBe('oklch(50% 0.1 200)')
    expect(toHex(oklch(0.628, -0.2577, 29.23))).toBe(toHex(oklch(0.628, 0, 29.23)))
    expect(toHex(oklch(0.5, 0.1, 200, 0.9999))).toMatch(/^#[0-9a-f]{6}$/)
    expect(toHex(oklch(Number.NaN, 0.1, Number.NaN, Number.NaN))).toBe('#00000000')
  })

  it('浅色模式：悬停变亮、按下变暗，色相不变', () => {
    const base = oklch(0.56, 0.18, 32)
    const s = deriveStates(base, 'light')
    expect(s.hover.l).toBeGreaterThan(base.l)
    expect(s.active.l).toBeLessThan(base.l)
    expect(s.hover.h).toBe(base.h)
    expect(s.active.h).toBe(base.h)
  })

  it('深色模式：悬停变暗方向相反', () => {
    const base = oklch(0.64, 0.17, 33)
    const s = deriveStates(base, 'dark')
    expect(s.hover.l).toBeLessThan(base.l)
    expect(s.active.l).toBeGreaterThan(base.l)
  })

  it('禁用色降低彩度与不透明度，浅底色贴近背景亮度', () => {
    const base = oklch(0.56, 0.18, 32)
    const light = deriveStates(base, 'light')
    expect(light.disabled.c).toBeLessThan(base.c)
    expect(light.disabled.alpha).toBeLessThan(1)
    expect(light.subtle.l).toBeGreaterThan(0.9)
    expect(deriveStates(base, 'dark').subtle.l).toBeLessThan(0.4)
  })

  it('亮度结果被裁剪在 0–1', () => {
    expect(deriveStates(oklch(0.98, 0.05, 10), 'light').hover.l).toBeLessThanOrEqual(1)
    expect(deriveStates(oklch(0.02, 0.05, 10), 'light').active.l).toBeGreaterThanOrEqual(0)
  })
})

const light = resolveTheme(defaultTheme, 'light')
const dark = resolveTheme(defaultTheme, 'dark')
/** 内置主题的浅色与深色两种解析结果。 */
const variants = [light, dark]

describe('compileTheme', () => {
  it('输出带 --vl- 前缀的三层令牌', () => {
    const vars = compileTheme(light)
    expect(vars['--vl-neutral-900']).toMatch(/^oklch\(/)
    expect(vars['--vl-color-bg-canvas']).toBe(formatOklch(light.colors.bgCanvas))
    expect(vars['--vl-color-accent']).toBe(formatOklch(light.colors.accent))
    expect(vars['--vl-color-accent-subtle']).toBe(
      formatOklch(deriveStates(light.colors.accent, 'light').subtle),
    )
    expect(vars['--vl-space-4']).toBe('16px')
    expect(vars['--vl-radius-md']).toBe('10px')
    expect(vars['--vl-motion-duration-fast']).toBe('120ms')
    expect(vars['--vl-motion-ease-standard']).toBe('cubic-bezier(0.2, 0, 0, 1)')
    for (const key of Object.keys(vars)) expect(key.startsWith('--vl-')).toBe(true)
  })

  it('2.0 删除了没有组件使用的变量：与状态层矛盾的派生状态色、accent-fill 的浅底，以及三个组件令牌', () => {
    for (const theme of variants) {
      const vars = compileTheme(theme)
      const removed = [
        ...['accent', 'danger', 'warning', 'success', 'info', 'accent-fill'].flatMap((tone) =>
          ['hover', 'active', 'disabled'].map((state) => `color-${tone}-${state}`),
        ),
        'color-accent-fill-subtle',
        'button-height-md',
        'table-header-bg',
        'lightbox-control-size',
      ]
      expect(removed).toHaveLength(22)
      for (const name of removed) expect(vars[`--vl-${name}`], name).toBeUndefined()
      // 保留：浅底、作为文字的状态色、描边式输入框悬停的描边（antd 的 hoverBorderColor 引用它）
      for (const tone of ['accent', 'danger', 'warning', 'success', 'info'])
        expect(vars[`--vl-color-${tone}-subtle`]).toMatch(/^oklch\(/)
      for (const tone of ['danger', 'warning', 'success', 'info'])
        expect(vars[`--vl-color-${tone}-text`]).toMatch(/^oklch\(/)
      expect(vars['--vl-color-border-strong-hover']).toMatch(/^oklch\(/)
    }
  })

  it('浅色与深色编译出相同的令牌集合', () => {
    const keys = Object.keys(compileTheme(light)).sort()
    for (const v of variants) expect(Object.keys(compileTheme(v)).sort()).toEqual(keys)
  })

  it('解析主题时按明暗取对应的颜色', () => {
    expect(light.mode).toBe('light')
    expect(dark.mode).toBe('dark')
    expect(light.colors).toBe(defaultTheme.light)
    expect(dark.colors).toBe(defaultTheme.dark)
  })

  it('toCssText 与 cssVar', () => {
    expect(toCssText({ '--vl-a': '1px' }, '.x')).toBe('.x{--vl-a:1px;}')
    expect(cssVar('color-accent')).toBe('var(--vl-color-accent)')
  })

  it('主题覆盖可以改变强调色', () => {
    const brand = extendTheme(defaultTheme, {
      id: 'brand',
      colors: { accent: oklch(0.5, 0.1, 260) },
      dark: { accent: oklch(0.7, 0.1, 260) },
    })
    expect(compileTheme(resolveTheme(brand, 'light'))['--vl-color-accent']).toBe(
      'oklch(50% 0.1 260)',
    )
    // 只覆盖某一模式的颜色优先于两种模式共用的覆盖
    expect(compileTheme(resolveTheme(brand, 'dark'))['--vl-color-accent']).toBe(
      'oklch(70% 0.1 260)',
    )
    expect(brand.id).toBe('brand')
  })

  it('SemanticScale 包含 radius.xs 与焦点几何令牌，主题定义可直接携带 tokens 覆盖', () => {
    expect(defaultScale.radius.xs).toBe(4)
    expect(defaultScale.focusRingWidth).toBe(2)
    expect(defaultScale.focusRingOffset).toBe(2)
    expect(defaultScale.focusHaloWidth).toBe(3)
    const custom = extendTheme(defaultTheme, {
      scale: {
        radius: { ...defaultScale.radius, xs: 6 },
        focusRingWidth: 3,
        focusRingOffset: 4,
        focusHaloWidth: 5,
      },
      tokens: { 'viewer-bg-dark': 'oklch(20% 0 none)' },
    })
    expect(custom.tokens).toEqual({ 'viewer-bg-dark': 'oklch(20% 0 none)' })
    const resolved = resolveTheme(custom, 'light')
    const vars = compileTheme(resolved)
    expect(vars['--vl-radius-xs']).toBe('6px')
    expect(vars['--vl-focus-ring-width']).toBe('3px')
    expect(vars['--vl-focus-ring-offset']).toBe('4px')
    expect(vars['--vl-focus-halo-width']).toBe('5px')
    expect(vars['--vl-viewer-bg-dark']).toBe('oklch(20% 0 none)')
    const antd = toAntdTheme(resolved)
    expect(antd.token?.borderRadiusXS).toBe(6)
    expect(antd.token?.lineWidthFocus).toBe(3)
    expect(antd.token?.controlOutlineWidth).toBe(5)
    // 直接构造带 tokens 字段的 ThemeDefinition
    const plain = resolveTheme({ ...defaultTheme, tokens: { 'radius-lg': '14px' } }, 'light')
    expect(compileTheme(plain)['--vl-radius-lg']).toBe('14px')
  })
})

// 看图背景令牌（viewer-*）是通用的「中性看图背景」：库提供无色偏的默认值，主题可以覆盖。
// 「主题不能修改看图背景」这类产品规则由使用方的预设层实现，不在库内强制。
describe('看图背景令牌', () => {
  it('默认的看图背景彩度为 0（无色偏）', () => {
    for (const key of ['viewer-bg-mid', 'viewer-bg-dark', 'viewer-bg-black']) {
      expect(viewerStageTokens[key]).toMatch(/^oklch\([\d.]+% 0 none\)$/)
    }
  })

  it('不覆盖时，内置主题的浅色、深色编译出相同的默认值', () => {
    const pick = (vars: Record<string, string>) =>
      Object.fromEntries(Object.entries(vars).filter(([k]) => k.startsWith('--vl-viewer-')))
    const expected = Object.fromEntries(
      Object.entries(viewerStageTokens).map(([k, v]) => [`--vl-${k}`, v]),
    )
    for (const v of variants) expect(pick(compileTheme(v))).toEqual(expected)
  })

  it('在库层面可以被主题的令牌级覆盖修改，未覆盖的键保持默认值', () => {
    const warm = extendTheme(defaultTheme, {
      tokens: { 'viewer-bg-dark': 'oklch(22% 0.02 60)', 'color-accent': 'oklch(50% 0.1 100)' },
    })
    for (const mode of ['light', 'dark'] as const) {
      const vars = compileTheme(resolveTheme(warm, mode))
      expect(vars['--vl-viewer-bg-dark']).toBe('oklch(22% 0.02 60)')
      expect(vars['--vl-viewer-bg-mid']).toBe(viewerStageTokens['viewer-bg-mid'])
      expect(vars['--vl-color-accent']).toBe('oklch(50% 0.1 100)')
    }
    // 直接构造的主题对象同样生效
    const vars = compileTheme({ ...light, tokenOverrides: { 'viewer-bg-black': 'white' } })
    expect(vars['--vl-viewer-bg-black']).toBe('white')
  })

  it('组件令牌不受令牌级覆盖影响', () => {
    const vars = compileTheme({ ...light, tokenOverrides: { 'control-height-md': '99px' } })
    expect(vars['--vl-control-height-md']).toBe('36px')
  })

  it('默认值对象被冻结，修改只能经由主题覆盖', () => {
    expect(Object.isFrozen(viewerStageTokens)).toBe(true)
  })
})

describe('状态色作为文字时的对比度（WCAG AA）', () => {
  // Pill、Text 的状态色调使用 color-*-text：在表面、画布与该状态的浅底色上都要达到 4.5:1
  for (const theme of variants) {
    it(`${theme.id}-${theme.mode}`, () => {
      const vars = compileTheme(theme)
      const parse = (v: string | undefined) => {
        const m = /oklch\(([\d.]+)% ([\d.]+) ([\d.]+|none)/.exec(v ?? '')
        if (!m) throw new Error(`无法解析颜色：${v}`)
        return oklch(Number(m[1]) / 100, Number(m[2]), m[3] === 'none' ? 0 : Number(m[3]))
      }
      for (const k of ['danger', 'warning', 'success', 'info']) {
        const text = parse(vars[`--vl-color-${k}-text`])
        for (const bg of ['bg-surface', 'bg-canvas', `${k}-subtle`])
          expect(contrastRatio(text, parse(vars[`--vl-color-${bg}`]))).toBeGreaterThanOrEqual(4.5)
      }
    })
  }
})

describe('量表颜色（Progress，dataviz 的 meter 规则）', () => {
  const parse = (v: string | undefined) => {
    const m = /oklch\(([\d.]+)% ([\d.]+) ([\d.]+|none)/.exec(v ?? '')
    if (!m) throw new Error(`无法解析颜色：${v}`)
    return oklch(Number(m[1]) / 100, Number(m[2]), m[3] === 'none' ? 0 : Number(m[3]))
  }
  for (const theme of variants) {
    it(`${theme.id}-${theme.mode}：轨道是同一色阶更靠近背景的一级，与填充 ≥ 3:1，与表面看得出来`, () => {
      const vars = compileTheme(theme)
      const surface = theme.colors.bgSurface
      expect([...METER_TONES]).toEqual(['accent', 'success', 'warning', 'danger'])
      for (const tone of METER_TONES) {
        const fill = parse(vars[`--vl-color-meter-${tone}`])
        const track = parse(vars[`--vl-color-meter-${tone}-track`])
        expect(contrastRatio(fill, track), tone).toBeGreaterThanOrEqual(3)
        for (const bg of [surface, theme.colors.bgCanvas])
          expect(contrastRatio(fill, bg), tone).toBeGreaterThanOrEqual(3.75)
        expect(contrastRatio(track, surface), tone).toBeGreaterThanOrEqual(1.25)
        // 同一色阶：色相与填充（即该色调）相同，有彩度，不是中性灰
        expect(track.h, tone).toBeCloseTo(theme.colors[tone].h, 1)
        expect(fill.h, tone).toBeCloseTo(theme.colors[tone].h, 1)
        expect(track.c, tone).toBeGreaterThan(0.04)
        // 更靠近背景：亮度在填充与表面之间
        const [lo, hi] = [Math.min(fill.l, surface.l), Math.max(fill.l, surface.l)]
        expect(track.l, tone).toBeGreaterThan(lo)
        expect(track.l, tone).toBeLessThan(hi)
      }
    })
  }

  it('主题的色调本身对比度足够时，填充就是该色调；不够时（浅色模式的警告色）沿亮度方向加深', () => {
    const light = resolveTheme(defaultTheme, 'light')
    const vars = compileTheme(light)
    expect(vars['--vl-color-meter-accent']).toBe(vars['--vl-color-accent'])
    expect(vars['--vl-color-meter-danger']).toBe(vars['--vl-color-danger'])
    const warning = parse(vars['--vl-color-meter-warning'])
    expect(warning.l).toBeLessThan(light.colors.warning.l)
    expect(warning.h).toBeCloseTo(light.colors.warning.h, 1)
  })
})

describe('内置主题对比度（WCAG AA）', () => {
  for (const theme of variants) {
    it(`${theme.id}-${theme.mode}：正文与次要文字对比度 ≥ 4.5`, () => {
      const c = theme.colors
      for (const bg of [c.bgCanvas, c.bgSurface, c.bgElevated]) {
        expect(contrastRatio(c.textPrimary, bg)).toBeGreaterThanOrEqual(4.5)
        expect(contrastRatio(c.textSecondary, bg)).toBeGreaterThanOrEqual(4.5)
      }
      // 主按钮白字在强调色实心底上（深色模式的实心底单独压暗，ADR 0018）
      expect(contrastRatio(c.textOnAccent, c.accentFill)).toBeGreaterThanOrEqual(4.5)
      // 第三级文字与强调色文字同样要可读（v2 起纳入校验）
      for (const bg of [c.bgCanvas, c.bgSurface]) {
        expect(contrastRatio(c.textTertiary, bg)).toBeGreaterThanOrEqual(4.5)
        expect(contrastRatio(c.accentText, bg)).toBeGreaterThanOrEqual(4.5)
      }
    })

    it(`${theme.id}-${theme.mode}：头像色调为五组，文字与底色对比度 ≥ 4.5`, () => {
      const tones = theme.colors.avatar
      expect(tones).toHaveLength(5)
      for (const tone of tones)
        expect(contrastRatio(tone.text, tone.bg)).toBeGreaterThanOrEqual(4.5)
      // 编译出 color-avatar-1-* … color-avatar-5-*，与主题中的取值一致
      const vars = compileTheme(theme)
      tones.forEach((tone, i) => {
        expect(vars[`--vl-color-avatar-${i + 1}-bg`]).toBe(formatOklch(tone.bg))
        expect(vars[`--vl-color-avatar-${i + 1}-text`]).toBe(formatOklch(tone.text))
      })
    })
  }
})

describe('antd 主题映射的控件尺寸', () => {
  it('控件高度 36px，正文字号 14px', () => {
    for (const theme of variants) {
      const token = antdTheme.getDesignToken(toAntdTheme(theme))
      expect(token.controlHeight).toBe(36)
      expect(token.fontSize).toBe(14)
    }
  })

  it('控件高度与组件令牌 control-height-* 出自同一份取值（controlGeometry）', () => {
    const { height } = controlGeometry
    const token = toAntdTheme(light).token ?? {}
    expect([token.controlHeightSM, token.controlHeight, token.controlHeightLG]).toEqual([
      height.sm,
      height.md,
      height.lg,
    ])
    const vars = compileTheme(light)
    expect(vars['--vl-control-height-md']).toBe(`${height.md}px`)
    expect(vars['--vl-control-height-sm']).toBe(`${height.sm}px`)
    expect(vars['--vl-control-height-lg']).toBe(`${height.lg}px`)
  })
})

describe('派生颜色只有一份（deriveColors）', () => {
  for (const theme of variants) {
    it(`${theme.id}-${theme.mode}：CSS 变量与 antd 主题取同一份派生值`, () => {
      const d = deriveColors(theme.colors, theme.mode)
      const vars = compileTheme(theme)
      expect(compileThemeWithDerived(theme, d)).toEqual(vars)
      const { token = {}, components = {} } = toAntdTheme(theme, d)
      expect(toAntdTheme(theme)).toEqual({
        ...toAntdTheme(theme, d),
      })
      // 遮罩与提示气泡底色：CSS 变量与 antd 主题取同一份派生值
      expect(vars['--vl-color-mask']).toBe(formatOklch(d.mask))
      expect(token.colorBgMask).toBe(toHex(d.mask))
      expect(vars['--vl-color-tooltip-bg']).toBe(formatOklch(d.tooltipBg))
      expect(components.Tooltip?.colorBgSpotlight).toBe(toHex(d.tooltipBg))
      // 全局令牌：同一份取值的十六进制
      expect(vars['--vl-color-fill-hover']).toBe(formatOklch(d.fillHover))
      expect(token.colorFillSecondary).toBe(toHex(d.fillHover))
      expect(vars['--vl-color-fill-active']).toBe(formatOklch(d.fillActive))
      expect(token.colorFill).toBe(toHex(d.fillActive))
      expect(vars['--vl-color-fill-selected']).toBe(formatOklch(d.fillSelected))
      expect(token.controlItemBgActive).toBe(toHex(d.fillSelected))
      expect(vars['--vl-color-focus-halo']).toBe(formatOklch(d.focusHalo))
      expect(token.controlOutline).toBe(toHex(d.focusHalo))
      expect(vars['--vl-state-hover-opacity']).toBe(String(d.stateOpacity.hover))
      // 组件令牌：引用 CSS 变量（含交互态底色、滑块悬停、输入框激活底色与状态光环）
      expect(components.Button?.defaultBg).toBe(cssVar('color-fill-control'))
      expect(components.Button?.defaultHoverBg).toBe(cssVar('color-fill-control-hover'))
      expect(components.Button?.defaultActiveBg).toBe(cssVar('color-fill-control-active'))
      expect(components.Button?.defaultBgDisabled).toBe(cssVar('color-fill-control-disabled'))
      expect(components.Slider?.railHoverBg).toBe(cssVar('color-slider-rail-hover'))
      expect(components.Slider?.trackHoverBg).toBe(cssVar('color-slider-track-hover'))
      expect(components.Select?.optionSelectedBg).toBe(cssVar('color-fill-selected'))
      expect(components.Input?.activeBg).toBe(cssVar('color-fill-field-active'))
      expect(components.Input?.activeShadow).toBe(
        `0 0 0 ${cssVar('focus-halo-width')} ${cssVar('color-focus-halo')}`,
      )
      expect(components.Input?.errorActiveShadow).toBe(
        `0 0 0 ${cssVar('focus-halo-width')} ${cssVar('color-status-halo-danger')}`,
      )
      expect(components.Input?.warningActiveShadow).toBe(
        `0 0 0 ${cssVar('focus-halo-width')} ${cssVar('color-status-halo-warning')}`,
      )
      expect(vars['--vl-color-status-halo-danger']).toBe(formatOklch(d.statusHalo.danger))
      expect(vars['--vl-color-status-halo-warning']).toBe(formatOklch(d.statusHalo.warning))
      expect(vars['--vl-color-fill-field-active']).toBe(formatOklch(d.fieldActive))
      // 主按钮与链接：统一取自 deriveColors
      expect(token.colorPrimaryHover).toBe(toHex(d.primaryHover))
      expect(token.colorPrimaryActive).toBe(toHex(d.primaryActive))
      expect(token.colorLinkHover).toBe(toHex(d.accentTextHover))
      expect(token.colorLinkActive).toBe(toHex(d.accentTextActive))
      expect(vars['--vl-color-accent-text-hover']).toBe(formatOklch(d.accentTextHover))
      expect(vars['--vl-color-accent-text-active']).toBe(formatOklch(d.accentTextActive))
    })
  }

  it('不透明 borderStrong 悬停时按明暗偏移亮度，而非停在原地', () => {
    for (const mode of ['light', 'dark'] as const) {
      const base = resolveTheme(defaultTheme, mode)
      const opaque = oklch(0.5, 0.01, 263)
      const d = deriveColors({ ...base.colors, borderStrong: opaque }, mode)
      expect(d.borderStrongHover.l).not.toBe(opaque.l)
      expect(
        mode === 'light' ? d.borderStrongHover.l < opaque.l : d.borderStrongHover.l > opaque.l,
      ).toBe(true)
    }
  })

  it('量表中灰表面单向达不到 3.75:1 时回退到对比度更高的方向', () => {
    const midGray = oklch(0.38, 0, 0)
    const custom = extendTheme(defaultTheme, {
      light: {
        bgSurface: midGray,
        bgCanvas: midGray,
        accent: oklch(0.38, 0.05, 263),
      },
    })
    const vars = compileTheme(resolveTheme(custom, 'light'))
    const m = /oklch\(([\d.]+)% ([\d.]+) ([\d.]+|none)/.exec(vars['--vl-color-meter-accent'] ?? '')
    expect(m).not.toBeNull()
    const fill = oklch(Number(m?.[1]) / 100, Number(m?.[2]), m?.[3] === 'none' ? 0 : Number(m?.[3]))
    // 压黑无法达到 3.75:1（中灰 L=0.38 到黑对比度不足），提亮方向对比度更高
    expect(fill.l).toBeGreaterThan(midGray.l)
    expect(contrastRatio(fill, midGray)).toBeGreaterThanOrEqual(3.75)
  })

  it('tokenOverrides 中的像素覆盖同步到 toAntdTheme，非法值回退默认值', () => {
    const custom = extendTheme(defaultTheme, {
      tokens: {
        'radius-sm': '4px',
        'radius-md': '6px',
        'radius-lg': '16px',
        'font-size-sm': '12px',
        'font-size-md': '15px',
        'font-size-lg': '18px',
        'control-height-sm': '28px',
        'control-height-md': '40px',
        'control-height-lg': '48px',
        'focus-ring-width': '3px',
        'focus-halo-width': '4px',
      },
    })
    const { token = {} } = toAntdTheme(resolveTheme(custom, 'light'))
    expect(token.borderRadiusSM).toBe(4)
    expect(token.borderRadius).toBe(6)
    expect(token.borderRadiusOuter).toBe(6)
    expect(token.borderRadiusLG).toBe(16)
    expect(token.fontSizeSM).toBe(12)
    expect(token.fontSize).toBe(15)
    expect(token.fontSizeLG).toBe(18)
    expect(token.controlHeightSM).toBe(28)
    expect(token.controlHeight).toBe(40)
    expect(token.controlHeightLG).toBe(48)
    expect(token.lineWidthFocus).toBe(3)
    expect(token.controlOutlineWidth).toBe(4)

    const fallback = toAntdTheme(
      resolveTheme(extendTheme(defaultTheme, { tokens: { 'radius-md': '1rem' } }), 'light'),
    )
    expect(fallback.token?.borderRadius).toBe(defaultTheme.scale.radius.md)
  })

  it('antdCssVarClass：清洗非法字符，并为共用 id 的不同自定义主题生成不同类名', () => {
    const weird = resolveTheme(extendTheme(defaultTheme, { id: 'brand / v2!' }), 'light')
    const weirdClass = antdCssVarClass(weird)
    expect(weirdClass).toMatch(/^vl-brand---v2--light-[0-9a-z]+$/)

    const a = resolveTheme(
      extendTheme(defaultTheme, { colors: { accent: oklch(0.55, 0.2, 150) } }),
      'light',
    )
    const b = resolveTheme(
      extendTheme(defaultTheme, { colors: { accent: oklch(0.55, 0.2, 30) } }),
      'light',
    )
    expect(a.id).toBe('default')
    expect(b.id).toBe('default')
    expect(antdCssVarClass(a)).not.toBe(antdCssVarClass(b))
    expect(antdCssVarClass(a)).not.toBe(antdCssVarClass(light))
  })

  it('antd 主题引用的 CSS 变量都由 compileTheme 编译出来', () => {
    for (const theme of variants) {
      const vars = compileTheme(theme)
      const refs = JSON.stringify(toAntdTheme(theme)).match(/var\(--vl-[\w-]+\)/g) ?? []
      expect(refs.length).toBeGreaterThan(50)
      for (const ref of new Set(refs)) expect(vars, ref).toHaveProperty(ref.slice(4, -1))
    }
  })
})

describe('弹簧动效', () => {
  /** linear() 中各点的取值与位置（第一个与最后一个点没有位置） */
  const stops = (easing: string) =>
    easing
      .slice('linear('.length, -1)
      .split(', ')
      .map((stop) => {
        const [value, at] = stop.split(' ')
        return { value: Number(value), at: at === undefined ? undefined : Number.parseFloat(at) }
      })

  it('编译为从 0 到 1 的 linear() 缓动，各点的位置递增，时长是整数毫秒', () => {
    const { easing, duration } = springEasing(defaultSpring)
    expect(easing).toMatch(/^linear\(0, .+, 1\)$/)
    expect(Number.isInteger(duration)).toBe(true)
    const inner = stops(easing).slice(1, -1)
    expect(inner.length).toBeGreaterThan(5)
    // 点数有限（折线简化），不会生成上百个点
    expect(inner.length).toBeLessThan(40)
    const at = inner.map((s) => s.at as number)
    expect(at).toEqual([...at].sort((a, b) => a - b))
    expect(Math.min(...at)).toBeGreaterThan(0)
    expect(Math.max(...at)).toBeLessThan(100)
  })

  it('阻尼为 1 时不越过终点；默认的回弹弹簧越过约 4%；默认弹簧看不出越过', () => {
    const peak = (spring: { response: number; damping: number }) =>
      Math.max(...stops(springEasing(spring).easing).map((s) => s.value))
    expect(peak({ response: 300, damping: 1 })).toBeLessThanOrEqual(1)
    expect(peak(defaultSpringBounce)).toBeGreaterThan(1.03)
    expect(peak(defaultSpringBounce)).toBeLessThan(1.05)
    expect(peak(defaultSpring)).toBeLessThan(1.003)
  })

  it('时长随 response 增长；阻尼越小回弹越久', () => {
    const d = (response: number, damping: number) => springEasing({ response, damping }).duration
    expect(d(400, 0.9)).toBeGreaterThan(d(260, 0.9))
    expect(d(260, 0.5)).toBeGreaterThan(d(260, 0.9))
    // 默认弹簧约 240ms 落定，回弹弹簧约 340ms
    expect(springEasing(defaultSpring).duration).toBeGreaterThan(200)
    expect(springEasing(defaultSpring).duration).toBeLessThan(280)
    expect(springEasing(defaultSpringBounce).duration).toBeGreaterThan(300)
    expect(springEasing(defaultSpringBounce).duration).toBeLessThan(380)
  })

  it('参数不大于 0 或非有限数时抛出错误；阻尼大于 1 按 1 处理；极低阻尼不提前截断', () => {
    expect(() => springEasing({ response: 0, damping: 0.9 })).toThrow(RangeError)
    expect(() => springEasing({ response: 260, damping: 0 })).toThrow(RangeError)
    expect(() => springEasing({ response: Number.POSITIVE_INFINITY, damping: 0.9 })).toThrow(
      RangeError,
    )
    expect(() => springEasing({ response: 260, damping: Number.NaN })).toThrow(RangeError)
    expect(springEasing({ response: 260, damping: 2 })).toEqual(
      springEasing({ response: 260, damping: 1 }),
    )
    const lowDamping = springEasing({ response: 260, damping: 0.1 })
    expect(lowDamping.duration).toBeGreaterThan(2000)
    expect(lowDamping.duration).toBeLessThanOrEqual(10_000)
    const lastInner = stops(lowDamping.easing).at(-2)
    expect(Math.abs((lastInner?.value ?? 0) - 1)).toBeLessThan(0.02)
  })

  it('主题的 scale 可以替换弹簧；编译出四个弹簧令牌', () => {
    const vars = compileTheme(
      resolveTheme(
        extendTheme(defaultTheme, { scale: { motionSpring: { response: 400, damping: 1 } } }),
        'light',
      ),
    )
    expect(vars['--vl-motion-duration-spring']).toBe(
      `${springEasing({ response: 400, damping: 1 }).duration}ms`,
    )
    expect(vars['--vl-motion-ease-spring-bounce']).toBe(springEasing(defaultSpringBounce).easing)
    expect(vars['--vl-motion-duration-spring-bounce']).toMatch(/^\d+ms$/)
  })
})
