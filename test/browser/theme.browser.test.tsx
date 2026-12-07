/**
 * 主题在真实浏览器中的运行时切换（ThemeProvider）：明暗、「减少动态效果」切换后无需刷新即生效，
 * 组件的实际样式随之变化。另含 CodeBlock：内容超出时可以用键盘聚焦并滚动。
 */
import { useState } from 'react'
import { describe, expect, it } from 'vitest'
import { useReducedMotion } from '../../src/components/useReducedMotion.ts'
import {
  Button,
  CodeBlock,
  defaultTheme,
  extendTheme,
  type MessageApi,
  oklch,
  ThemeProvider,
  useMessage,
  useTheme,
} from '../../src/index.ts'
import { css, ms, page, render, settle, token, transitionOf, userEvent } from './render.tsx'

let theme: ReturnType<typeof useTheme>
let api: MessageApi
function Probe() {
  theme = useTheme()
  api = useMessage()
  return <Button>Save</Button>
}

const brandTheme = extendTheme(defaultTheme, {
  id: 'brand',
  colors: { accent: oklch(0.55, 0.2, 150) },
})

function MotionReadout(props: { readonly id: string }) {
  const reduced = useReducedMotion()
  return <span data-testid={props.id}>{String(reduced)}</span>
}

function NestedHarness() {
  const [showNested, setShowNested] = useState(true)
  return (
    <>
      <MotionReadout id="outer-motion" />
      <button type="button" onClick={() => setShowNested((v) => !v)}>
        Toggle nested
      </button>
      {showNested && (
        <ThemeProvider theme={brandTheme} defaultColorMode="dark" reducedMotion>
          <div data-testid="nested-box">
            <MotionReadout id="nested-motion" />
            <ThemeProvider>
              <MotionReadout id="inherited-motion" />
            </ThemeProvider>
          </div>
        </ThemeProvider>
      )}
    </>
  )
}

describe('ThemeProvider 运行时切换', () => {
  it('明暗：切换后根元素标记、令牌与 antd 组件的颜色立即变化', async () => {
    await render(<Probe />)
    const btn = page.getByRole('button', { name: 'Save' }).element()
    const lightCanvas = token('color-bg-canvas')
    const lightText = css(btn).color
    expect(document.documentElement.dataset.vlMode).toBe('light')
    theme.setColorMode('dark')
    await expect.poll(() => document.documentElement.dataset.vlMode).toBe('dark')
    expect(token('color-bg-canvas')).not.toBe(lightCanvas)
    await expect.poll(() => css(btn).color).not.toBe(lightText)
  })

  it('控件高度 36px；根元素不带密度标记（2.1 起只有一种密度）', async () => {
    await render(<Probe />)
    const btn = page.getByRole('button', { name: 'Save' }).element()
    expect(btn.getBoundingClientRect().height).toBe(36)
    expect(document.documentElement.hasAttribute('data-vl-density')).toBe(false)
  })

  it('减少动态效果：动效时长令牌（含离场时长）为 0，消息条的进出场没有过渡', async () => {
    await render(<Probe />, { reducedMotion: true })
    expect(document.documentElement.dataset.vlReducedMotion).toBe('true')
    expect(ms(token('motion-duration-fast'))).toBe(0)
    expect(ms(token('motion-duration-exit-fast'))).toBe(0)
    expect(ms(token('motion-duration-exit'))).toBe(0)
    expect(ms(token('motion-duration-exit-slow'))).toBe(0)
    api.info('Synced')
    await settle()
    const msg = document.querySelector('[data-kind]') as HTMLElement
    // 进出场是过渡，时长为 0：立即出现，关闭后立即移除（见 motion.browser.test.tsx）
    expect(transitionOf(msg, 'opacity')).toBe(0)
    expect(transitionOf(msg, 'transform')).toBe(0)
    expect(css(msg).opacity).toBe('1')
  })

  it('卸载根 ThemeProvider 时清理注入的 style 与 html 属性', async () => {
    const view = await render(<Probe />)
    expect(document.getElementById('vl-theme-vars')).not.toBeNull()
    expect(document.documentElement.dataset.vlTheme).toBe('default')
    await view.unmount()
    expect(document.getElementById('vl-theme-vars')).toBeNull()
    expect(document.documentElement.dataset.vlTheme).toBeUndefined()
    expect(document.documentElement.dataset.vlMode).toBeUndefined()
    expect(document.documentElement.dataset.vlReducedMotion).toBeUndefined()
  })

  it('嵌套 ThemeProvider：局部覆盖主题与减少动态效果，不改写 html，卸载后移除局部样式', async () => {
    await render(<NestedHarness />, { defaultColorMode: 'light', reducedMotion: false })
    const rootCanvas = token('color-bg-canvas')
    expect(document.documentElement.dataset.vlTheme).toBe('default')
    expect(document.documentElement.dataset.vlMode).toBe('light')
    expect(document.documentElement.dataset.vlReducedMotion).toBe('false')
    expect(page.getByTestId('outer-motion').element().textContent).toBe('false')
    expect(page.getByTestId('nested-motion').element().textContent).toBe('true')
    expect(page.getByTestId('inherited-motion').element().textContent).toBe('true')

    const nestedBox = page.getByTestId('nested-box').element()
    const nestedCanvas = css(nestedBox).getPropertyValue('--vl-color-bg-canvas').trim()
    expect(nestedCanvas).not.toBe('')
    expect(nestedCanvas).not.toBe(rootCanvas)
    expect(ms(css(nestedBox).getPropertyValue('--vl-motion-duration-fast').trim())).toBe(0)
    expect(ms(token('motion-duration-fast'))).toBeGreaterThan(0)
    expect(document.querySelectorAll('style[data-vl-scope]').length).toBe(2)

    await userEvent.click(page.getByRole('button', { name: 'Toggle nested' }))
    await expect.poll(() => document.querySelectorAll('style[data-vl-scope]').length).toBe(0)
    expect(document.getElementById('vl-theme-vars')).not.toBeNull()
    expect(document.documentElement.dataset.vlMode).toBe('light')
  })
})

describe('CodeBlock', () => {
  it('内容超出时在块内滚动，可以用 Tab 聚焦并用方向键滚动', async () => {
    const code = Array.from({ length: 80 }, (_, i) => `line ${i + 1}: {"id": ${i}}`).join('\n')
    await render(<CodeBlock code={code} maxHeight="sm" testId="code" />)
    const pre = page.getByTestId('code').element() as HTMLElement
    expect(pre.scrollHeight).toBeGreaterThan(pre.clientHeight)
    expect(css(pre).overflowY).toMatch(/auto|scroll/)
    await userEvent.tab()
    expect(document.activeElement).toBe(pre)
    await userEvent.keyboard('{ArrowDown}{ArrowDown}{ArrowDown}')
    await expect.poll(() => pre.scrollTop).toBeGreaterThan(0)
  })
})
