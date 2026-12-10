/**
 * 液态玻璃皮肤（vellum-ui/skins）：位移图的几何（斜面内向内取样、斜面以内与圆角之外不位移），以及两种明暗模式的
 * 令牌成套。
 */
import { describe, expect, it } from 'vitest'
import { displacementPixels, glassGeometry } from '../src/skins/liquid-glass/refraction.ts'
import { liquidGlassSkin } from '../src/skins.ts'

const at = (data: Uint8ClampedArray, w: number, x: number, y: number) => {
  const i = (y * w + x) * 4
  return [data[i] ?? 0, data[i + 1] ?? 0] as const
}

describe('液态玻璃的位移图', () => {
  const w = 200
  const h = 120
  const r = 16
  const { bezel } = glassGeometry(w, h)
  const data = displacementPixels(w, h, r, bezel)

  it('中间不位移，斜面内从更靠里的位置取样（左边缘 R > 128、上边缘 G > 128、右下相反）', () => {
    expect(at(data, w, 100, 60)).toEqual([128, 128])
    expect(at(data, w, 0, 60)[0]).toBeGreaterThan(200)
    expect(at(data, w, 100, 0)[1]).toBeGreaterThan(200)
    expect(at(data, w, w - 1, 60)[0]).toBeLessThan(56)
    expect(at(data, w, 100, h - 1)[1]).toBeLessThan(56)
  })

  it('越靠近边缘位移越大，到斜面内侧归零', () => {
    const edge = at(data, w, 1, 60)[0] - 128
    const mid = at(data, w, Math.round(bezel / 2), 60)[0] - 128
    const inner = at(data, w, Math.ceil(bezel) + 1, 60)[0] - 128
    expect(edge).toBeGreaterThan(mid)
    expect(mid).toBeGreaterThan(0)
    expect(inner).toBe(0)
  })

  it('圆角之外的像素不位移', () => {
    expect(at(data, w, 0, 0)).toEqual([128, 128])
    expect(at(data, w, w - 1, h - 1)).toEqual([128, 128])
  })

  it('斜面宽度随短边变化并有上下限', () => {
    expect(glassGeometry(1000, 1000).bezel).toBe(22)
    expect(glassGeometry(20, 400).bezel).toBe(6)
  })
})

describe('liquidGlassSkin', () => {
  it('浅色与深色设置同一组令牌，覆盖四种表面角色', () => {
    const light = Object.keys(liquidGlassSkin.light ?? {}).sort()
    const dark = Object.keys(liquidGlassSkin.dark ?? {}).sort()
    expect(light).toEqual(dark)
    for (const role of ['card', 'floating', 'dialog'])
      for (const prop of ['bg', 'shadow', 'backdrop'])
        expect(light).toContain(`surface-${role}-${prop}`)
    expect(light).toContain('surface-canvas-bg')
  })

  it('控件类角色：中性按钮带三种状态的底色，主按钮只换高光阴影，输入框带聚焦底色，轨道、选中块与开关圆点成套', () => {
    const light = Object.keys(liquidGlassSkin.light ?? {})
    for (const kind of ['bg', 'hover-bg', 'active-bg', 'shadow', 'backdrop'])
      expect(light).toContain(`surface-control-${kind}`)
    expect(light).toContain('surface-prominent-shadow')
    expect(light).toContain('surface-prominent-active-shadow')
    expect(light.some((k) => /^surface-prominent-.*bg$/.test(k))).toBe(false)
    for (const kind of ['bg', 'hover-bg', 'focus-bg', 'shadow', 'backdrop'])
      expect(light).toContain(`surface-field-${kind}`)
    for (const role of ['track', 'thumb', 'knob'])
      for (const kind of ['bg', 'shadow', 'backdrop'])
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
