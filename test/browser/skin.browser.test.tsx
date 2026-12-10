/**
 * 皮肤（ThemeProvider 的 `skin`）：令牌按明暗模式并入主题、CSS 注入级联层 vellum-skin 并按 `@scope` 限定范围、
 * 运行时按 ID 引用计数，嵌套实例继承、更换或关闭皮肤（关闭时外层皮肤的令牌与 CSS 都不进入局部作用域及其弹层）。
 */
import { useState } from 'react'
import { describe, expect, it } from 'vitest'
import { Button, Popover, type SkinDefinition, ThemeProvider } from '../../src/index.ts'
import { css, page, render, token, userEvent } from './render.tsx'

function makeSkin(id = 'test-skin'): SkinDefinition & { readonly calls: string[] } {
  const calls: string[] = []
  return {
    id,
    calls,
    tokens: { 'radius-lg': '19px', 'surface-floating-bg': 'rgb(1, 2, 3)' },
    light: { 'surface-card-bg': 'rgb(10, 20, 30)' },
    dark: { 'surface-card-bg': 'rgb(40, 50, 60)' },
    css: '[data-testid="skinned"] { outline-color: rgb(255, 0, 0); } :scope[data-testid="skin-root"] { outline-color: rgb(0, 0, 255); }',
    setup: () => {
      calls.push('setup')
      return () => calls.push('cleanup')
    },
  }
}

function NestedToggle() {
  const [nested, setNested] = useState(true)
  return (
    <>
      <div data-testid="skinned">a</div>
      <button type="button" onClick={() => setNested((v) => !v)}>
        Toggle
      </button>
      {nested && (
        <ThemeProvider>
          <div data-testid="inherited">b</div>
        </ThemeProvider>
      )}
    </>
  )
}

const skinStyles = () => document.querySelectorAll('style[data-vl-skin-style]')

describe('ThemeProvider 的 skin', () => {
  it('令牌叠加在主题之上，按明暗模式取 light / dark；html 带 data-vl-skin', async () => {
    const skin = makeSkin()
    const view = await render(<span>content</span>, { skin, colorMode: 'light' })
    expect(document.documentElement.dataset.vlSkin).toBe('test-skin')
    expect(token('radius-lg')).toBe('19px')
    expect(token('surface-floating-bg')).toBe('rgb(1, 2, 3)')
    expect(token('surface-card-bg')).toBe('rgb(10, 20, 30)')
    await view.rerender(<span>content</span>, { colorMode: 'dark' })
    expect(token('surface-card-bg')).toBe('rgb(40, 50, 60)')
    await view.rerender(<span>content</span>, { skin: null })
    expect(document.documentElement.dataset.vlSkin).toBeUndefined()
    expect(token('surface-floating-bg')).toBe('')
    expect(skinStyles().length).toBe(0)
    expect(skin.calls).toEqual(['setup', 'cleanup'])
  })

  it('CSS 注入级联层 vellum-skin 并限定在皮肤作用域内；运行时只启动一次，最后一个使用者卸载时清理', async () => {
    const skin = makeSkin()
    const view = await render(<NestedToggle />, { skin })
    expect(skinStyles().length).toBe(1)
    const text = skinStyles()[0]?.textContent ?? ''
    expect(text.startsWith('@layer vellum-skin{@scope ([data-vl-skin="test-skin"])')).toBe(true)
    expect(css(page.getByTestId('skinned').element()).outlineColor).toBe('rgb(255, 0, 0)')
    // 嵌套实例继承皮肤：不重复注入、不重复启动运行时，局部作用域容器带同样的 data-vl-skin
    const inheritedScope = page.getByTestId('inherited').element().closest('[data-vl-scope]')
    expect(inheritedScope?.getAttribute('data-vl-skin')).toBe('test-skin')
    expect(skin.calls).toEqual(['setup'])
    await userEvent.click(page.getByRole('button', { name: 'Toggle' }))
    expect(skin.calls).toEqual(['setup'])
    expect(skinStyles().length).toBe(1)
    await view.unmount()
    expect(skin.calls).toEqual(['setup', 'cleanup'])
    expect(skinStyles().length).toBe(0)
  })

  it('同一 ID 的新对象（每次渲染新建）不重复注入、不重启运行时', async () => {
    const calls: string[] = []
    const inlineSkin = (): SkinDefinition => ({
      id: 'inline-skin',
      css: '[data-testid="x"] { color: red; }',
      setup: () => {
        calls.push('setup')
        return () => calls.push('cleanup')
      },
    })
    const view = await render(<span data-testid="x">x</span>, { skin: inlineSkin() })
    await view.rerender(<span data-testid="x">x</span>, { skin: inlineSkin() })
    await view.rerender(<span data-testid="x">x</span>, { skin: inlineSkin() })
    expect(calls).toEqual(['setup'])
    expect(skinStyles().length).toBe(1)
    await view.unmount()
    expect(calls).toEqual(['setup', 'cleanup'])
  })

  it('嵌套实例关闭皮肤：外层皮肤的令牌重置、CSS 不进入局部作用域及其弹层；:scope 选中更换皮肤的作用域容器', async () => {
    const outer = makeSkin('outer-skin')
    const inner: SkinDefinition = {
      id: 'inner-skin',
      css: ':scope { outline-color: rgb(0, 255, 0); } [data-testid="inner-child"] { outline-color: rgb(0, 128, 0); }',
    }
    await render(
      <>
        <div data-testid="skinned">outer</div>
        <ThemeProvider skin={null}>
          <div data-testid="plain-box">
            <div data-testid="skinned-inside-null">plain</div>
            <Popover content={<span data-testid="popover-body">Body</span>} defaultOpen>
              <Button>Open</Button>
            </Popover>
          </div>
        </ThemeProvider>
        <ThemeProvider skin={inner}>
          <div data-testid="inner-child">inner</div>
        </ThemeProvider>
      </>,
      { skin: outer },
    )
    const plainBox = page.getByTestId('plain-box').element()
    // 外层皮肤设置的表面令牌在局部作用域中是 initial（读取时取回退值），radius-lg 回到主题自己的取值
    expect(css(plainBox).getPropertyValue('--vl-surface-floating-bg').trim()).toBe('')
    expect(css(plainBox).getPropertyValue('--vl-radius-lg').trim()).not.toBe('19px')
    expect(plainBox.closest('[data-vl-scope]')?.getAttribute('data-vl-skin')).toBe('none')
    // 外层皮肤的 CSS 规则（[data-testid="skinned"]）不进入 skin={null} 的作用域：用同名测试定位验证
    const insideNull = page.getByTestId('skinned-inside-null').element()
    insideNull.setAttribute('data-testid', 'skinned')
    expect(css(insideNull).outlineColor).not.toBe('rgb(255, 0, 0)')
    // 弹层挂到 body，也带着 data-vl-skin="none" 与重置后的令牌
    const popover = (await page.getByTestId('popover-body').element()).closest(
      '[data-vl-scope]',
    ) as HTMLElement
    expect(popover.getAttribute('data-vl-skin')).toBe('none')
    expect(css(popover).getPropertyValue('--vl-surface-floating-bg').trim()).toBe('')
    // 换成另一个皮肤的作用域：:scope 选中作用域容器，后代规则同样生效
    const innerChild = page.getByTestId('inner-child').element()
    const innerScope = innerChild.closest('[data-vl-scope]') as HTMLElement
    expect(innerScope.getAttribute('data-vl-skin')).toBe('inner-skin')
    expect(css(innerScope).outlineColor).toBe('rgb(0, 255, 0)')
    expect(css(innerChild).outlineColor).toBe('rgb(0, 128, 0)')
    expect(skinStyles().length).toBe(2)
  })
})
