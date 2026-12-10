/**
 * 液态玻璃皮肤（vellum-ui/skins）：位移图（斜面内沿法线向外取样、斜面以内与圆角之外不位移）、高光图（朝向光源的
 * 一侧更亮）、按角色的折射形状，以及两种明暗模式的令牌成套。
 */
import { describe, expect, it } from 'vitest'
import {
  displacementPixels,
  glassGeometry,
  REFRACTING,
  REFRACTING_ROLES,
  specularPixels,
} from '../src/skins/liquid-glass/refraction.ts'
import { liquidGlassSkin } from '../src/skins.ts'

const at = (data: Uint8ClampedArray, w: number, x: number, y: number) => {
  const i = (y * w + x) * 4
  return [data[i] ?? 0, data[i + 1] ?? 0, data[i + 2] ?? 0, data[i + 3] ?? 0] as const
}

describe('液态玻璃的位移图与高光图', () => {
  const w = 200
  const h = 120
  const r = 16
  const shape = REFRACTING.floating
  if (!shape) throw new Error('floating refracts')
  const { bezel } = glassGeometry(w, h, shape)
  const data = displacementPixels(w, h, r, bezel)

  it('中间不位移，斜面内沿法线向外取样（左边缘 R < 128、上边缘 G < 128、右下相反）', () => {
    expect(at(data, w, 100, 60).slice(0, 2)).toEqual([128, 128])
    expect(at(data, w, 0, 60)[0]).toBeLessThan(56)
    expect(at(data, w, 100, 0)[1]).toBeLessThan(56)
    expect(at(data, w, w - 1, 60)[0]).toBeGreaterThan(200)
    expect(at(data, w, 100, h - 1)[1]).toBeGreaterThan(200)
  })

  it('越靠近边缘位移越大，到斜面内侧归零', () => {
    const edge = 128 - at(data, w, 1, 60)[0]
    const mid = 128 - at(data, w, Math.round(bezel / 2), 60)[0]
    const inner = 128 - at(data, w, Math.ceil(bezel) + 1, 60)[0]
    expect(edge).toBeGreaterThan(mid)
    expect(mid).toBeGreaterThan(0)
    expect(inner).toBe(0)
  })

  it('圆角之外的像素不位移', () => {
    expect(at(data, w, 0, 0).slice(0, 2)).toEqual([128, 128])
    expect(at(data, w, w - 1, h - 1).slice(0, 2)).toEqual([128, 128])
  })

  it('高光不是一圈白边：只在朝向光源的左上角最亮，右下角较弱，另外两角与中间没有', () => {
    const spec = specularPixels(w, h, r, bezel, 1)
    const peak = (x0: number, y0: number, x1: number, y1: number) => {
      let max = 0
      for (let y = y0; y < y1; y++)
        for (let x = x0; x < x1; x++) max = Math.max(max, at(spec, w, x, y)[3])
      return max
    }
    const topLeft = peak(0, 0, 30, 30)
    const bottomRight = peak(w - 30, h - 30, w, h)
    expect(topLeft).toBeGreaterThan(bottomRight)
    expect(bottomRight).toBeGreaterThan(0)
    expect(peak(w - 30, 0, w, 30)).toBe(0)
    expect(peak(0, h - 30, 30, h)).toBe(0)
    expect(at(spec, w, 100, 60)[3]).toBe(0)
  })

  it('斜面宽度随短边变化，有上下限；卡片与轨道不折射（背景根）', () => {
    expect(glassGeometry(1000, 1000, shape).bezel).toBe(shape.bezelMax)
    expect(glassGeometry(4, 400, shape).bezel).toBe(3)
    expect(REFRACTING_ROLES).not.toContain('card')
    expect(REFRACTING_ROLES).not.toContain('track')
    for (const role of ['floating', 'dialog', 'control', 'field', 'thumb', 'knob'])
      expect(REFRACTING_ROLES).toContain(role)
  })
})

describe('liquidGlassSkin', () => {
  it('折射玻璃的每个角色都有模糊程度与通透的底色；卡片与轨道不加背景滤镜', () => {
    const tokens = liquidGlassSkin.tokens ?? {}
    const light = liquidGlassSkin.light ?? {}
    for (const role of REFRACTING_ROLES) {
      expect(tokens[`glass-${role}-blur`], role).toBeDefined()
      expect(light[`glass-${role}-tint`], role).toBeDefined()
    }
    expect(tokens['surface-card-backdrop']).toBe('none')
    expect(tokens['surface-track-backdrop']).toBe('none')
  })

  it('液态的运动：选中块前沿与后沿分开计时，开关圆点按下拉宽，玻璃按钮按下放大', () => {
    const tokens = liquidGlassSkin.tokens ?? {}
    for (const name of [
      'surface-thumb-lead-duration',
      'surface-thumb-lead-ease',
      'surface-thumb-trail-duration',
      'surface-thumb-trail-ease',
      'surface-knob-press-stretch',
      'surface-control-press-scale',
      'surface-prominent-press-scale',
    ])
      expect(tokens[name], name).toBeDefined()
  })

  it('浅色与深色设置同一组令牌，覆盖四种表面角色', () => {
    const shared = Object.keys(liquidGlassSkin.tokens ?? {})
    const dark = Object.keys(liquidGlassSkin.dark ?? {}).sort()
    expect(Object.keys(liquidGlassSkin.light ?? {}).sort()).toEqual(dark)
    const light = [...shared, ...Object.keys(liquidGlassSkin.light ?? {})]
    for (const role of ['card', 'floating', 'dialog'])
      for (const prop of ['bg', 'shadow', 'backdrop'])
        expect(light).toContain(`surface-${role}-${prop}`)
    // 画布保持默认的干净底色：皮肤不设置它
    expect(light).not.toContain('surface-canvas-bg')
  })

  it('控件类角色：中性按钮带三种状态的底色，主按钮只换高光阴影，输入框带聚焦底色，轨道、选中块与开关圆点成套', () => {
    const light = [
      ...Object.keys(liquidGlassSkin.tokens ?? {}),
      ...Object.keys(liquidGlassSkin.light ?? {}),
    ]
    for (const kind of ['bg', 'hover-bg', 'active-bg', 'shadow', 'backdrop'])
      expect(light).toContain(`surface-control-${kind}`)
    expect(light).toContain('surface-prominent-shadow')
    expect(light).toContain('surface-prominent-active-shadow')
    expect(light.some((k) => /^surface-prominent-.*bg$/.test(k))).toBe(false)
    for (const kind of ['bg', 'hover-bg', 'focus-bg', 'shadow', 'backdrop'])
      expect(light).toContain(`surface-field-${kind}`)
    // 开关圆点很小，不加背景滤镜（回退 none）
    for (const role of ['track', 'thumb', 'knob'])
      for (const kind of ['bg', 'shadow', ...(role === 'knob' ? [] : ['backdrop'])])
        expect(light).toContain(`surface-${role}-${kind}`)
  })

  it('减少透明度时控件的半透明底色与背景滤镜重置为 initial（回到默认填充）', () => {
    const css = liquidGlassSkin.css ?? ''
    const reduce = css.slice(css.indexOf('prefers-reduced-transparency: reduce'))
    for (const name of [
      'control-bg',
      'control-hover-bg',
      'field-focus-bg',
      'thumb-bg',
      'knob-backdrop',
    ])
      expect(reduce).toContain(`--vl-surface-${name}: initial;`)
  })

  it('减少透明度时全部表面不透明；折射只在带 data-vl-glass 的表面上接入', () => {
    const css = liquidGlassSkin.css ?? ''
    expect(css).toContain('@media (prefers-reduced-transparency: reduce)')
    expect(css).toContain('[data-vl-glass]')
    expect(css).toContain('var(--vl-glass-refraction)')
  })
})
