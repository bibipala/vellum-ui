/**
 * 液态玻璃皮肤在 Chromium 中的折射运行时：浮层、对话框表面按尺寸引用生成的 SVG 滤镜，背景滤镜接入折射；
 * 卡片只有毛玻璃；关闭皮肤的局部作用域中的弹层不折射；卸载后清理滤镜与表面上的标记。
 */
import { describe, expect, it } from 'vitest'
import { Button, Modal, Panel, Popover, ThemeProvider } from '../../src/index.ts'
import { liquidGlassSkin } from '../../src/skins.ts'
import { css, page, render } from './render.tsx'

const filtersRoot = () => document.querySelector('svg[data-vl-glass-filters="liquid-glass"]')

describe('liquidGlassSkin（Chromium）', () => {
  it('浮层与对话框引用按尺寸生成的折射滤镜，卡片不加背景滤镜；卸载后清理', async () => {
    const view = await render(
      <>
        <Panel title="Usage">
          <span>Body</span>
        </Panel>
        <Popover content={<span data-testid="popover-body">Popover body</span>} defaultOpen>
          <Button>Open</Button>
        </Popover>
        <Modal open title="Rename project" footer={null}>
          <span data-testid="modal-body">Modal body</span>
        </Modal>
      </>,
      { skin: liquidGlassSkin },
    )
    expect(document.documentElement.dataset.vlSkin).toBe('liquid-glass')
    const popover = (await page.getByTestId('popover-body').element()).closest(
      '[data-vl-surface="floating"]',
    ) as HTMLElement
    const modal = (await page.getByTestId('modal-body').element()).closest(
      '[data-vl-surface="dialog"]',
    ) as HTMLElement
    for (const surface of [popover, modal]) {
      await expect.poll(() => surface.hasAttribute('data-vl-glass')).toBe(true)
      const ref = surface.style.getPropertyValue('--vl-glass-refraction')
      const id = /url\(#(.+)\)/.exec(ref)?.[1] ?? ''
      expect(filtersRoot()?.querySelector(`filter[id="${id}"]`)).not.toBeNull()
      await expect.poll(() => css(surface).backdropFilter).toContain('url(')
    }
    // 卡片是不加背景滤镜的半透明层：带背景滤镜的元素会挡住它里面的玻璃看到页面（背景根）
    const panel = document.querySelector('[data-vl-surface="card"]') as HTMLElement
    expect(panel.hasAttribute('data-vl-glass')).toBe(false)
    expect(css(panel).backdropFilter).toBe('none')
    await view.unmount()
    expect(filtersRoot()).toBeNull()
    expect(popover.hasAttribute('data-vl-glass')).toBe(false)
  })

  it('关闭皮肤的嵌套作用域中，弹层保持默认外观、不折射', async () => {
    await render(
      <ThemeProvider skin={null}>
        <Popover content={<span data-testid="plain-body">Plain</span>} defaultOpen>
          <Button>Open</Button>
        </Popover>
      </ThemeProvider>,
      { skin: liquidGlassSkin },
    )
    const popover = (await page.getByTestId('plain-body').element()).closest(
      '[data-vl-surface="floating"]',
    ) as HTMLElement
    await new Promise((resolve) => setTimeout(resolve, 100))
    expect(popover.hasAttribute('data-vl-glass')).toBe(false)
    expect(css(popover).backdropFilter).toBe('none')
  })
})
