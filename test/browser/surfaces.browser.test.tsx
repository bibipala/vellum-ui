/**
 * 表面角色（src/theme/surfaces.ts）在真实浏览器中：各角色的代表元素带 data-vl-surface，不需要表面的变体不带；
 * 不设置角色变量时底色、阴影与原来相同，没有背景滤镜；皮肤在根元素上设置角色变量后，底色、阴影与背景滤镜随之改变，
 * 只影响对应角色的表面。
 */
import { afterEach, describe, expect, it } from 'vitest'
import { ChartContainer } from '../../src/charts.ts'
import {
  AppShell,
  Box,
  Button,
  Drawer,
  Dropdown,
  Modal,
  Panel,
  Popover,
  Select,
  SplitView,
} from '../../src/index.ts'
import type { SurfaceRole } from '../../src/theme/surfaces.ts'
import { surfaceSelector } from '../../src/theme/surfaces.ts'
import { css, isOpen, page, render, userEvent } from './render.tsx'

const byTestId = (id: string) => page.getByTestId(id).element() as HTMLElement

/**
 * 原来的取值：在元素里放一个探针，用原来的写法（令牌变量）算出计算值。探针与元素在同一作用域里（主题变量相同），
 * 计算值的写法也由浏览器同样规范化，可以直接比较。
 */
function original(el: Element, background: string, boxShadow = 'none') {
  const probe = document.createElement('div')
  probe.style.background = background
  probe.style.boxShadow = boxShadow
  el.appendChild(probe)
  const s = getComputedStyle(probe)
  const out = { background: s.backgroundColor, boxShadow: s.boxShadow }
  probe.remove()
  return out
}

/** 表面元素：带对应的 data-vl-surface，底色与阴影与原来相同，没有背景滤镜。 */
function expectSurface(
  el: Element,
  role: SurfaceRole,
  background: string,
  boxShadow?: string,
): void {
  expect(el.getAttribute('data-vl-surface'), 'data-vl-surface').toBe(role)
  const want = original(el, background, boxShadow)
  expect(css(el).backgroundColor, 'background-color').toBe(want.background)
  expect(css(el).boxShadow, 'box-shadow').toBe(want.boxShadow)
  expect(css(el).backdropFilter, 'backdrop-filter').toBe('none')
}

/** 皮肤为每个角色设置的变量：取值各不相同，读错角色也看得出来（写成浏览器规范化后的样子，便于直接比较）。 */
const SKIN: Record<SurfaceRole, { bg: string; shadow?: string; backdrop?: string }> = {
  canvas: { bg: 'rgb(1, 2, 3)' },
  card: {
    bg: 'rgba(10, 20, 30, 0.5)',
    shadow: 'rgb(10, 0, 0) 0px 1px 2px 0px',
    backdrop: 'blur(4px)',
  },
  floating: {
    bg: 'rgba(40, 50, 60, 0.6)',
    shadow: 'rgb(20, 0, 0) 0px 2px 4px 0px',
    backdrop: 'blur(8px)',
  },
  dialog: {
    bg: 'rgba(70, 80, 90, 0.7)',
    shadow: 'rgb(30, 0, 0) 0px 3px 6px 0px',
    backdrop: 'saturate(1.5) blur(12px)',
  },
}

function applySkin() {
  const root = document.documentElement.style
  for (const [role, values] of Object.entries(SKIN))
    for (const [kind, value] of Object.entries(values))
      root.setProperty(`--vl-surface-${role}-${kind}`, value)
}

afterEach(() => {
  const root = document.documentElement.style
  for (const [role, values] of Object.entries(SKIN))
    for (const kind of Object.keys(values)) root.removeProperty(`--vl-surface-${role}-${kind}`)
})

/** 皮肤生效：底色、阴影与背景滤镜取该角色的变量。 */
function expectSkinned(el: Element, role: SurfaceRole): void {
  const skin = SKIN[role]
  expect(css(el).backgroundColor, `${role} background-color`).toBe(skin.bg)
  if (skin.shadow) expect(css(el).boxShadow, `${role} box-shadow`).toBe(skin.shadow)
  if (skin.backdrop) expect(css(el).backdropFilter, `${role} backdrop-filter`).toBe(skin.backdrop)
}

const menu = {
  items: [
    { key: 'edit', label: 'Edit' },
    { key: 'archive', label: 'Archive' },
  ],
}

/** 页面里的表面：AppShell（宽布局）中的卡片与 Box 的各种底色。 */
function Surfaces() {
  return (
    <div style={{ height: 800 }}>
      <AppShell contained testId="shell" sidebar={<span>Navigation</span>}>
        <Panel testId="panel" title="Visits">
          Body
        </Panel>
        <Box testId="box-canvas" surface="canvas">
          Canvas
        </Box>
        <Box testId="box-surface" surface="surface">
          Surface
        </Box>
        <Box testId="box-elevated" surface="elevated">
          Elevated
        </Box>
        <Box testId="box-sunken" surface="sunken">
          Sunken
        </Box>
        <Box testId="box-none">None</Box>
        <SplitView testId="split" aside="Projects">
          Details
        </SplitView>
        <SplitView testId="split-flush" variant="flush" aside="Projects">
          Details
        </SplitView>
        <ChartContainer testId="chart" title="Chart">
          Plot
        </ChartContainer>
        <ChartContainer testId="chart-plain" plain title="Plain chart">
          Plot
        </ChartContainer>
      </AppShell>
    </div>
  )
}

const sidebar = () => byTestId('shell').querySelector('[data-vl-surface="dialog"]') as HTMLElement
const splitPart = (id: string, tag: 'aside' | 'section') =>
  byTestId(id).querySelector(tag) as HTMLElement

describe('页面里的表面', () => {
  it('canvas 与 card 表面带对应的 data-vl-surface，未设置变量时外观与原来相同', async () => {
    await render(<Surfaces />)
    expectSurface(byTestId('shell'), 'canvas', 'var(--vl-color-bg-canvas)')
    expectSurface(byTestId('box-canvas'), 'canvas', 'var(--vl-color-bg-canvas)')
    const card = ['var(--vl-color-bg-surface)', 'var(--vl-shadow-near)'] as const
    expectSurface(byTestId('panel'), 'card', ...card)
    expectSurface(splitPart('split', 'aside'), 'card', ...card)
    expectSurface(splitPart('split', 'section'), 'card', ...card)
    expectSurface(byTestId('chart'), 'card', ...card)
    expectSurface(byTestId('box-surface'), 'card', 'var(--vl-color-bg-surface)')
    expectSurface(
      byTestId('box-elevated'),
      'card',
      'var(--vl-color-bg-elevated)',
      'var(--vl-shadow-float)',
    )
  })

  it('没有自己表面的变体不带 data-vl-surface', async () => {
    await render(<Surfaces />)
    for (const el of [
      byTestId('box-sunken'),
      byTestId('box-none'),
      byTestId('chart-plain'),
      splitPart('split-flush', 'aside'),
      splitPart('split-flush', 'section'),
    ])
      expect(el.hasAttribute('data-vl-surface'), el.outerHTML.slice(0, 80)).toBe(false)
  })

  it('皮肤设置角色变量后，canvas 与 card 表面随之改变；无卡片的图表、凹陷区域、宽布局的侧栏不受影响', async () => {
    await render(<Surfaces />)
    const sunken = css(byTestId('box-sunken')).backgroundColor
    const flushAside = css(splitPart('split-flush', 'aside')).backgroundColor
    applySkin()
    expectSkinned(byTestId('shell'), 'canvas')
    expectSkinned(byTestId('box-canvas'), 'canvas')
    for (const el of [
      byTestId('panel'),
      splitPart('split', 'aside'),
      splitPart('split', 'section'),
      byTestId('chart'),
      byTestId('box-surface'),
      byTestId('box-elevated'),
    ])
      expectSkinned(el, 'card')
    const plain = css(byTestId('chart-plain'))
    expect(plain.backgroundColor).toBe('rgba(0, 0, 0, 0)')
    expect(plain.boxShadow).toBe('none')
    expect(plain.backdropFilter).toBe('none')
    expect(css(byTestId('box-sunken')).backgroundColor).toBe(sunken)
    expect(css(splitPart('split-flush', 'aside')).backgroundColor).toBe(flushAside)
    // 宽布局中侧栏是透明的一列：带着 dialog 角色，但只有窄布局的抽屉读取变量
    expect(css(sidebar()).backgroundColor).toBe('rgba(0, 0, 0, 0)')
    expect(css(sidebar()).backdropFilter).toBe('none')
  })
})

describe('窄布局的 AppShell 侧栏', () => {
  it('浮起的抽屉是 dialog 表面：未设置变量时与原来相同，设置后随之改变', async () => {
    await render(
      <div style={{ width: 600, height: 500 }}>
        <AppShell contained testId="shell" sidebar={<span>Navigation</span>}>
          Content
        </AppShell>
      </div>,
    )
    expectSurface(sidebar(), 'dialog', 'var(--vl-color-bg-elevated)', 'var(--vl-shadow-pop)')
    applySkin()
    expectSkinned(sidebar(), 'dialog')
  })
})

describe('弹层表面', () => {
  it('气泡卡片、下拉菜单是 floating 表面；对话框、抽屉是 dialog 表面', async () => {
    await render(
      <>
        <Popover open content="Details">
          <Button>Info</Button>
        </Popover>
        <Dropdown open menu={menu}>
          <Button>More</Button>
        </Dropdown>
      </>,
    )
    const query = (kind: string) =>
      document.querySelector<HTMLElement>(`[data-vl-floating="${kind}"]`)
    await expect.poll(() => query('popover') && query('dropdown')).toBeTruthy()
    const popover = query('popover') as HTMLElement
    const dropdown = query('dropdown') as HTMLElement
    const floating = ['var(--vl-color-bg-elevated)', 'var(--vl-shadow-float)'] as const
    expectSurface(popover, 'floating', ...floating)
    expectSurface(dropdown, 'floating', ...floating)
    // 皮肤运行时用 surfaceSelector() 找到这些元素
    const found = [...document.querySelectorAll(surfaceSelector('floating'))]
    expect(found).toContain(popover)
    expect(found).toContain(dropdown)
    applySkin()
    expectSkinned(popover, 'floating')
    expectSkinned(dropdown, 'floating')
  })

  it('对话框与抽屉是 dialog 表面', async () => {
    await render(
      <>
        <Modal open title="Rename" onCancel={() => {}}>
          Body
        </Modal>
        <Drawer open title="Filters" onClose={() => {}}>
          Body
        </Drawer>
      </>,
    )
    await expect.poll(() => document.querySelector('[data-vl-dialog-panel="drawer"]')).toBeTruthy()
    const modal = document.querySelector('[data-vl-dialog-panel="modal"]') as HTMLElement
    const drawer = document.querySelector('[data-vl-dialog-panel="drawer"]') as HTMLElement
    const dialog = ['var(--vl-color-bg-elevated)', 'var(--vl-shadow-pop)'] as const
    expectSurface(modal, 'dialog', ...dialog)
    expectSurface(drawer, 'dialog', ...dialog)
    expect([...document.querySelectorAll(surfaceSelector())]).toEqual(
      expect.arrayContaining([modal, drawer]),
    )
    applySkin()
    expectSkinned(modal, 'dialog')
    expectSkinned(drawer, 'dialog')
  })

  it('antd 渲染的选择器弹层加不上属性，同样读取 floating 角色的变量', async () => {
    await render(
      <Select
        aria-label="Fruit"
        options={[
          { value: 'apple', label: 'Apple' },
          { value: 'banana', label: 'Banana' },
        ]}
      />,
    )
    await userEvent.tab()
    await userEvent.keyboard('{ArrowDown}')
    await expect.poll(() => isOpen('.ant-select-dropdown')).toBe(true)
    const popup = document.querySelector('.ant-select-dropdown') as HTMLElement
    expect(popup.matches(surfaceSelector('floating'))).toBe(true)
    const want = original(popup, 'var(--vl-color-bg-elevated)', 'var(--vl-shadow-float)')
    expect(css(popup).backgroundColor).toBe(want.background)
    expect(css(popup).boxShadow).toBe(want.boxShadow)
    expect(css(popup).backdropFilter).toBe('none')
    applySkin()
    expectSkinned(popup, 'floating')
  })
})
