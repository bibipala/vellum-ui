/**
 * 表面角色（src/theme/surfaces.ts）在真实浏览器中：各角色的代表元素带 data-vl-surface，不需要表面的变体不带；
 * 不设置角色变量时底色、阴影与原来相同，没有背景滤镜；皮肤在根元素上设置角色变量后，底色、阴影与背景滤镜随之改变，
 * 只影响对应角色的表面。控件的悬停、按下、聚焦读取各自的状态变量；禁用、错误与警告状态不读取变量。
 */
import { afterEach, describe, expect, it } from 'vitest'
import { ChartContainer } from '../../src/charts.ts'
import {
  AppShell,
  Box,
  Button,
  ColorPicker,
  DatePicker,
  Drawer,
  Dropdown,
  IconButton,
  Input,
  InputNumber,
  Modal,
  Panel,
  Popover,
  Radio,
  Segmented,
  Select,
  Slider,
  SplitView,
  Switch,
  TreeSelect,
} from '../../src/index.ts'
import type { SurfaceKind, SurfaceRole } from '../../src/theme/surfaces.ts'
import { surfaceSelector } from '../../src/theme/surfaces.ts'
import {
  css,
  inAct,
  isOpen,
  page,
  parkPointer,
  press,
  pseudo,
  render,
  sameColor,
  token,
  transitionOf,
  userEvent,
} from './render.tsx'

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
const SKIN: Record<SurfaceRole, Partial<Record<SurfaceKind, string>>> = {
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
  control: {
    bg: 'rgba(100, 110, 120, 0.5)',
    'hover-bg': 'rgba(101, 111, 121, 0.5)',
    'active-bg': 'rgba(102, 112, 122, 0.5)',
    shadow: 'rgb(40, 0, 0) 0px 1px 1px 0px',
    backdrop: 'blur(2px)',
  },
  prominent: {
    shadow: 'rgb(50, 0, 0) 0px 2px 2px 0px',
    'active-shadow': 'rgb(51, 0, 0) 0px 1px 1px 0px',
    backdrop: 'blur(3px)',
  },
  field: {
    bg: 'rgba(130, 140, 150, 0.5)',
    'hover-bg': 'rgba(131, 141, 151, 0.5)',
    'focus-bg': 'rgba(132, 142, 152, 0.5)',
    shadow: 'rgb(60, 0, 0) 0px 1px 2px 0px inset',
    backdrop: 'blur(5px)',
  },
  track: {
    bg: 'rgba(160, 170, 180, 0.5)',
    shadow: 'rgb(70, 0, 0) 0px 1px 3px 0px inset',
    backdrop: 'blur(6px)',
  },
  thumb: {
    bg: 'rgba(190, 200, 210, 0.5)',
    shadow: 'rgb(80, 0, 0) 0px 1px 4px 0px',
    backdrop: 'blur(7px)',
  },
  knob: {
    bg: 'rgba(220, 230, 240, 0.5)',
    shadow: 'rgb(90, 0, 0) 0px 1px 5px 0px',
    backdrop: 'blur(9px)',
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

/** 皮肤生效：底色（角色有底色变量时）、阴影与背景滤镜取该角色静止时的变量。 */
function expectSkinned(el: Element, role: SurfaceRole): void {
  const skin = SKIN[role]
  if (skin.bg) expect(css(el).backgroundColor, `${role} background-color`).toBe(skin.bg)
  if (skin.shadow) expect(css(el).boxShadow, `${role} box-shadow`).toBe(skin.shadow)
  if (skin.backdrop) expect(css(el).backdropFilter, `${role} backdrop-filter`).toBe(skin.backdrop)
}

/** 底色、阴影与背景滤镜的快照：比较不读取变量的元素在皮肤生效前后是否不变。 */
const look = (el: Element) => {
  const s = css(el)
  return { background: s.backgroundColor, boxShadow: s.boxShadow, backdrop: s.backdropFilter }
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

/** 按钮：中性填充、实色、危险色调、虚线、文字与禁用，以及图标按钮的各个变体。 */
function Buttons() {
  return (
    <>
      <Button>Save</Button>
      <Button tone="danger">Discard</Button>
      <Button variant="primary">Publish</Button>
      <Button variant="primary" tone="danger">
        Delete
      </Button>
      <Button variant="dashed">Add row</Button>
      <Button variant="text">Cancel</Button>
      <Button disabled>Archive</Button>
      <IconButton icon="plus" label="Add" variant="soft" />
      <IconButton icon="trash" label="Remove" variant="soft" tone="danger" />
      <IconButton icon="send" label="Send" variant="accent" />
      <IconButton icon="trash" label="Erase" variant="accent" tone="danger" />
      <IconButton icon="refresh" label="Refresh" />
    </>
  )
}

const fruits = [
  { value: 'apple', label: 'Apple' },
  { value: 'pear', label: 'Pear' },
]

/** 填充式输入：可用的、错误与警告状态的、禁用的。 */
function Fields() {
  return (
    <>
      <Input aria-label="Name" />
      <Input aria-label="Search" allowClear />
      <InputNumber aria-label="Count" />
      <Select aria-label="Fruit" options={fruits} />
      <DatePicker aria-label="Due" />
      <ColorPicker />
      <Input aria-label="Broken" status="error" />
      <Input aria-label="Risky" status="warning" />
      <Input aria-label="Locked" disabled />
      <Select aria-label="Fixed" options={fruits} disabled />
      <DatePicker aria-label="Late" status="error" />
    </>
  )
}

/** 轨道类控件：Segmented、两种写法的按钮式单选组、普通单选组、开关与滑块。 */
function Choices() {
  return (
    <>
      <Segmented aria-label="View" options={['List', 'Board']} defaultValue="Board" />
      <Radio.Group
        aria-label="Visibility"
        variant="button"
        options={['Team', 'Public']}
        defaultValue="Team"
      />
      <Radio.Group aria-label="Scope" defaultValue="all">
        <Radio.Button value="all">All</Radio.Button>
        <Radio.Button value="mine">Mine</Radio.Button>
      </Radio.Group>
      <Radio.Group aria-label="Plain" options={['One', 'Two']} defaultValue="One" />
      <Switch aria-label="Notify" />
      <Switch aria-label="Sync" defaultChecked />
      <Slider aria-label="Volume" defaultValue={30} />
      <Slider aria-label="Muted" defaultValue={30} disabled />
    </>
  )
}

describe('按钮', () => {
  const button = (name: string) => page.getByRole('button', { name }).element() as HTMLElement

  it('中性填充的按钮是 control，实色按钮是 prominent，未设置变量时外观与原来相同；其他按钮不带 data-vl-surface', async () => {
    await render(<Buttons />, { reducedMotion: true })
    expectSurface(button('Save'), 'control', 'var(--vl-color-fill-control)')
    expectSurface(button('Archive'), 'control', 'var(--vl-color-fill-control-disabled)')
    const raised = ['var(--vl-color-accent-fill)', 'var(--vl-shadow-raised)'] as const
    expectSurface(button('Publish'), 'prominent', ...raised)
    expectSurface(
      button('Delete'),
      'prominent',
      'var(--vl-color-danger)',
      'var(--vl-shadow-raised)',
    )
    expectSurface(button('Add'), 'control', 'var(--vl-color-fill-control)')
    expectSurface(button('Send'), 'prominent', 'var(--vl-color-accent-fill)')
    expectSurface(button('Erase'), 'prominent', 'var(--vl-color-danger)')
    for (const name of ['Discard', 'Add row', 'Cancel', 'Remove', 'Refresh'])
      expect(button(name).hasAttribute('data-vl-surface'), name).toBe(false)
    const found = [...document.querySelectorAll(surfaceSelector('control'))]
    expect(found).toEqual([button('Save'), button('Archive'), button('Add')])
    // 状态未设置变量时也与原来相同：悬停、按下的底色，主按钮按下时收起的阴影
    await userEvent.hover(button('Save'))
    expect(css(button('Save')).backgroundColor).toBe(
      original(button('Save'), 'var(--vl-color-fill-control-hover)').background,
    )
    const release = await press(button('Publish'))
    expect(css(button('Publish')).boxShadow).toBe(
      original(button('Publish'), 'none', 'var(--vl-shadow-raised-pressed)').boxShadow,
    )
    await release()
    // 底色的过渡仍在
    expect(transitionOf(button('Save'), 'background-color')).toBeDefined()
    expect(transitionOf(button('Send'), 'box-shadow')).toBeDefined()
  })

  it('皮肤设置变量后：control 的底色随静止、悬停、按下、打开菜单变化；prominent 只改阴影；危险色调与禁用保持原样', async () => {
    await render(
      <>
        <Buttons />
        <Dropdown open menu={menu}>
          <Button>More</Button>
        </Dropdown>
      </>,
      { reducedMotion: true },
    )
    const discard = look(button('Discard'))
    const remove = look(button('Remove'))
    const archive = look(button('Archive'))
    const publish = css(button('Publish')).backgroundColor
    const send = css(button('Send')).backgroundColor
    applySkin()
    expectSkinned(button('Save'), 'control')
    expectSkinned(button('Add'), 'control')
    expectSkinned(button('Publish'), 'prominent')
    expectSkinned(button('Delete'), 'prominent')
    expectSkinned(button('Send'), 'prominent')
    expectSkinned(button('Erase'), 'prominent')
    expect(css(button('Publish')).backgroundColor).toBe(publish)
    expect(css(button('Send')).backgroundColor).toBe(send)
    expect(look(button('Discard'))).toEqual(discard)
    expect(look(button('Remove'))).toEqual(remove)
    // 禁用的按钮保持自己的底色、没有阴影
    expect(css(button('Archive')).backgroundColor).toBe(archive.background)
    expect(css(button('Archive')).boxShadow).toBe('none')
    // 打开了菜单的触发按钮同悬停
    expect(css(button('More')).backgroundColor).toBe(SKIN.control['hover-bg'])

    await userEvent.hover(button('Save'))
    expect(css(button('Save')).backgroundColor).toBe(SKIN.control['hover-bg'])
    let release = await press(button('Save'))
    expect(css(button('Save')).backgroundColor).toBe(SKIN.control['active-bg'])
    await release()
    // 危险色调的悬停仍是自己的颜色
    await userEvent.hover(button('Discard'))
    expect(css(button('Discard')).backgroundColor).not.toBe(SKIN.control['hover-bg'])

    for (const name of ['Publish', 'Delete', 'Send', 'Erase']) {
      release = await press(button(name))
      expect(css(button(name)).boxShadow, name).toBe(SKIN.prominent['active-shadow'])
      await release()
    }
  })
})

describe('填充式输入', () => {
  /** 输入框画底色的外框（antd 渲染）：有前后缀时是外层包裹，Select、DatePicker、InputNumber 是根元素。 */
  const frame = (label: string) => {
    const el = page.getByLabelText(label, { exact: true }).element() as HTMLElement
    return (
      el.closest<HTMLElement>(
        '.ant-input-affix-wrapper, .ant-input-number, .ant-select, .ant-picker',
      ) ?? el
    )
  }
  const trigger = () => document.querySelector('.ant-color-picker-trigger') as HTMLElement
  const focusIn = (el: HTMLElement) =>
    inAct(() =>
      (el.matches('input, textarea') ? el : (el.querySelector('input') as HTMLElement)).focus(),
    )

  const usable = ['Name', 'Search', 'Count', 'Fruit', 'Due']
  const excluded = ['Broken', 'Risky', 'Locked', 'Fixed', 'Late']

  it('可用的填充式输入与颜色选择的触发块是 field 表面，未设置变量时外观与原来相同', async () => {
    await render(<Fields />, { reducedMotion: true })
    const field = surfaceSelector('field')
    for (const label of usable) {
      const el = frame(label)
      expect(el.matches(field), label).toBe(true)
      expect(sameColor(css(el).backgroundColor, token('color-fill-field')), label).toBe(true)
      expect(css(el).boxShadow, label).toBe(
        original(el.parentElement as Element, 'none', 'var(--vl-shadow-field)').boxShadow,
      )
      expect(css(el).backdropFilter, label).toBe('none')
      expect(transitionOf(el, 'background-color'), label).toBeDefined()
    }
    expect(trigger().matches(field)).toBe(true)
    expect(sameColor(css(trigger()).backgroundColor, token('color-fill-field'))).toBe(true)
    for (const label of excluded) expect(frame(label).matches(field), label).toBe(false)

    await userEvent.hover(frame('Name'))
    expect(sameColor(css(frame('Name')).backgroundColor, token('color-fill-field-hover'))).toBe(
      true,
    )
    await parkPointer()
    await focusIn(frame('Name'))
    expect(sameColor(css(frame('Name')).backgroundColor, token('color-fill-field-active'))).toBe(
      true,
    )
    await focusIn(frame('Fruit'))
    await expect.poll(() => frame('Fruit').classList.contains('ant-select-focused')).toBe(true)
    expect(sameColor(css(frame('Fruit')).backgroundColor, token('color-bg-surface'))).toBe(true)
  })

  it('深色模式下聚焦的底色：输入框为 fill-field-active，选择器类保持 antd 的表面色', async () => {
    await render(<Fields />, { reducedMotion: true, colorMode: 'dark' })
    await focusIn(frame('Count'))
    expect(sameColor(css(frame('Count')).backgroundColor, token('color-fill-field-active'))).toBe(
      true,
    )
    await focusIn(frame('Fruit'))
    await expect.poll(() => frame('Fruit').classList.contains('ant-select-focused')).toBe(true)
    expect(sameColor(css(frame('Fruit')).backgroundColor, token('color-bg-surface'))).toBe(true)
  })

  it('皮肤设置变量后：底色随静止、悬停、聚焦变化，聚焦的细边与光环不变；错误、警告与禁用保持原样', async () => {
    await render(<Fields />, { reducedMotion: true })
    const before = Object.fromEntries(excluded.map((label) => [label, look(frame(label))]))
    applySkin()
    for (const label of usable) expectSkinned(frame(label), 'field')
    expectSkinned(trigger(), 'field')
    for (const label of excluded) expect(look(frame(label)), label).toEqual(before[label])

    for (const label of usable) {
      await userEvent.hover(frame(label))
      expect(css(frame(label)).backgroundColor, label).toBe(SKIN.field['hover-bg'])
    }
    await userEvent.hover(trigger())
    expect(css(trigger()).backgroundColor).toBe(SKIN.field['hover-bg'])
    await parkPointer()

    for (const label of usable) {
      await focusIn(frame(label))
      await expect
        .poll(() => css(frame(label)).backgroundColor, { message: label })
        .toBe(SKIN.field['focus-bg'])
      // 聚焦时的光环替换静止的阴影
      expect(css(frame(label)).boxShadow, label).toMatch(/0px 0px 0px 3px$/)
    }
    // 错误状态聚焦时仍是 antd 的底色与状态色光环
    await focusIn(frame('Broken'))
    expect(css(frame('Broken')).backgroundColor).not.toBe(SKIN.field['focus-bg'])
    expect(css(frame('Broken')).boxShadow).toMatch(/0px 0px 0px 3px$/)
  })

  it('颜色选择打开时：触发块读取 focus-bg，强调色细边与光环不变', async () => {
    await render(<ColorPicker open />, { reducedMotion: true })
    await expect
      .poll(() => trigger().classList.contains('ant-color-picker-trigger-active'))
      .toBe(true)
    expect(sameColor(css(trigger()).backgroundColor, token('color-fill-field-active'))).toBe(true)
    applySkin()
    expect(css(trigger()).backgroundColor).toBe(SKIN.field['focus-bg'])
    expect(css(trigger()).boxShadow).toMatch(/0px 0px 0px 3px$/)
    expect(sameColor(css(trigger()).borderTopColor, token('color-accent'))).toBe(true)
  })
})

describe('轨道、选中块与圆点', () => {
  const byRole = (role: 'radiogroup' | 'switch', name: string) =>
    page.getByRole(role, { name }).element() as HTMLElement
  const radio = (name: string) =>
    (page.getByRole('radio', { name }).element() as HTMLElement).closest('label') as HTMLElement
  const thumbOf = (el: Element) => el.querySelector('[data-vl-segmented-thumb]') as HTMLElement
  const handleOf = (el: Element) => el.querySelector('[data-vl-switch-handle]') as HTMLElement
  const sliderHandle = (i: number) =>
    document.querySelectorAll<HTMLElement>('.ant-slider-handle')[i] as HTMLElement

  it('轨道是 track，选中块是 thumb，圆点是 knob；未设置变量时外观与原来相同', async () => {
    await render(<Choices />, { reducedMotion: true })
    const view = byRole('radiogroup', 'View')
    await expect.poll(() => view.hasAttribute('data-thumb')).toBe(true)
    expectSurface(view, 'track', 'var(--vl-color-fill)')
    expectSurface(thumbOf(view), 'thumb', 'var(--vl-color-bg-surface)', 'var(--vl-shadow-thumb)')
    expectSurface(byRole('radiogroup', 'Visibility'), 'track', 'var(--vl-color-fill)')
    expectSurface(byRole('radiogroup', 'Scope'), 'track', 'var(--vl-color-fill)')
    const checked = ['var(--vl-color-bg-surface)', 'var(--vl-shadow-thumb)'] as const
    expectSurface(radio('Team'), 'thumb', ...checked)
    expectSurface(radio('All'), 'thumb', ...checked)
    expectSurface(byRole('switch', 'Notify'), 'track', 'var(--vl-color-fill-strong)')
    expectSurface(byRole('switch', 'Sync'), 'track', 'var(--vl-color-accent-fill)')
    for (const name of ['Notify', 'Sync'])
      expectSurface(
        handleOf(byRole('switch', name)),
        'knob',
        'var(--vl-color-text-on-accent)',
        'var(--vl-shadow-thumb)',
      )
    for (const el of [
      radio('Public'),
      radio('Mine'),
      byRole('radiogroup', 'Plain'),
      ...view.querySelectorAll('[data-vl-segmented-item]'),
    ])
      expect(el.hasAttribute('data-vl-surface'), el.outerHTML.slice(0, 80)).toBe(false)
    // antd 的滑块手柄：圆点（::after）是浮层色，手柄元素没有阴影；禁用的手柄不是 knob
    const knob = surfaceSelector('knob')
    expect(sliderHandle(0).matches(knob)).toBe(true)
    expect(sliderHandle(1).matches(knob)).toBe(false)
    expect(
      sameColor(pseudo(sliderHandle(0), '::after').backgroundColor, token('color-bg-elevated')),
    ).toBe(true)
    expect(css(sliderHandle(0)).boxShadow).toBe('none')
    expect(pseudo(sliderHandle(0), '::after').backdropFilter).toBe('none')
  })

  it('皮肤设置变量后：轨道、选中块与圆点随之改变；打开的开关保持强调色，禁用的滑块保持原样', async () => {
    await render(<Choices />, { reducedMotion: true })
    const view = byRole('radiogroup', 'View')
    await expect.poll(() => view.hasAttribute('data-thumb')).toBe(true)
    const sync = css(byRole('switch', 'Sync')).backgroundColor
    const muted = pseudo(sliderHandle(1), '::after').backgroundColor
    applySkin()
    for (const el of [
      view,
      byRole('radiogroup', 'Visibility'),
      byRole('radiogroup', 'Scope'),
      byRole('switch', 'Notify'),
    ])
      expectSkinned(el, 'track')
    expect(css(byRole('switch', 'Sync')).backgroundColor).toBe(sync)
    for (const el of [thumbOf(view), radio('Team'), radio('All')]) expectSkinned(el, 'thumb')
    expect(css(radio('Public')).backgroundColor).toBe('rgba(0, 0, 0, 0)')
    for (const name of ['Notify', 'Sync']) expectSkinned(handleOf(byRole('switch', name)), 'knob')
    // 滑块手柄：圆点的底色与背景滤镜、手柄元素的阴影（antd 的强调色外圈仍在圆点上）
    const after = pseudo(sliderHandle(0), '::after')
    expect(after.backgroundColor).toBe(SKIN.knob.bg)
    expect(after.backdropFilter).toBe(SKIN.knob.backdrop)
    expect(after.boxShadow).toMatch(/0px 0px 0px 2px$/)
    expect(css(sliderHandle(0)).boxShadow).toBe(SKIN.knob.shadow)
    expect(pseudo(sliderHandle(1), '::after').backgroundColor).toBe(muted)
    expect(css(sliderHandle(1)).boxShadow).toBe('none')
  })

  it('深色模式：选中块用较深的填充，皮肤的 thumb 底色优先；就位后的选中项不盖住滑块', async () => {
    await render(<Choices />, { reducedMotion: true, colorMode: 'dark' })
    const view = byRole('radiogroup', 'View')
    await expect.poll(() => view.hasAttribute('data-thumb')).toBe(true)
    const selected = view.querySelector('[data-selected]') as HTMLElement
    expect(css(thumbOf(view)).backgroundColor).toBe(
      original(view, 'var(--vl-color-fill-strong)').background,
    )
    expect(css(radio('Team')).backgroundColor).toBe(
      original(radio('Team'), 'var(--vl-color-fill-strong)').background,
    )
    expect(css(selected).backgroundColor).toBe('rgba(0, 0, 0, 0)')
    applySkin()
    expect(css(thumbOf(view)).backgroundColor).toBe(SKIN.thumb.bg)
    expect(css(radio('Team')).backgroundColor).toBe(SKIN.thumb.bg)
    expect(css(selected).backgroundColor).toBe('rgba(0, 0, 0, 0)')
  })
})

describe('弹层里 antd 的内层面板', () => {
  it('日期面板与树选择的树是透明的，透出容器的 floating 表面', async () => {
    await render(
      <>
        <DatePicker aria-label="Due" open />
        <TreeSelect
          aria-label="Folder"
          open
          options={[{ value: 'docs', label: 'Docs', children: [{ value: 'api', label: 'API' }] }]}
        />
      </>,
      { colorMode: 'dark' },
    )
    await expect
      .poll(() => isOpen('.ant-picker-dropdown') && isOpen('.ant-tree-select-dropdown'))
      .toBe(true)
    const panel = document.querySelector('.ant-picker-dropdown .ant-picker-panel') as HTMLElement
    const tree = document.querySelector('.ant-select-dropdown .ant-select-tree') as HTMLElement
    expect(css(panel).backgroundColor).toBe('rgba(0, 0, 0, 0)')
    expect(css(tree).backgroundColor).toBe('rgba(0, 0, 0, 0)')
    const container = panel.closest('.ant-picker-panel-container') as HTMLElement
    expect(sameColor(css(container).backgroundColor, token('color-bg-elevated'))).toBe(true)
    applySkin()
    expectSkinned(container, 'floating')
    expectSkinned(tree.closest('.ant-select-dropdown') as HTMLElement, 'floating')
    expect(css(panel).backgroundColor).toBe('rgba(0, 0, 0, 0)')
  })
})
