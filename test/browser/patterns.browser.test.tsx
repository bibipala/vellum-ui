/**
 * 页面级模式与布局在真实浏览器中的行为：
 * - Page / PageHeader：返回操作（链接或按钮、读屏名称、键盘可达、与标题第一行对齐），标题可用代码聚焦且不在 Tab 顺序中；
 * - Section：标题级别与字号和 Heading 一致，Page 的 h1 之下有三级；
 * - Grid.Item：跨越多列或整行；
 * - ListItem：链接形态（href）与当前项（current）；
 * - 卡片的内边距：Panel 默认 24px，标题行与内容对齐，与并排的 ChartContainer 对齐。
 */
import { useRef } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { ChartContainer } from '../../src/charts.ts'
import {
  Button,
  Grid,
  Heading,
  ListItem,
  Page,
  PageHeader,
  Panel,
  Section,
  SplitView,
  Text,
} from '../../src/index.ts'
import {
  css,
  expectFocusRing,
  expectNoFocusRing,
  focused,
  page,
  pseudo,
  render,
  sameColor,
  token,
  userEvent,
} from './render.tsx'

describe('Page 的返回操作', () => {
  it('href：输出为链接，读屏名称是 label，在标题之前、操作之前到达', async () => {
    await render(
      <Page
        title="Website redesign"
        back={{ label: 'Back to projects', href: '#projects' }}
        actions={<Button>Edit</Button>}
      />,
    )
    const back = page.getByRole('link', { name: 'Back to projects' })
    await expect.element(back).toHaveAttribute('href', '#projects')
    await userEvent.tab()
    expect(focused()).toBe(back.element())
    expectFocusRing(back.element(), 2)
    await userEvent.tab()
    expect(focused()).toBe(page.getByRole('button', { name: 'Edit' }).element())
    // 图标与标题的第一行垂直居中
    const title = page.getByRole('heading', { level: 1 }).element()
    const b = back.element().getBoundingClientRect()
    const lineHeight = Number.parseFloat(css(title).lineHeight)
    const t = title.getBoundingClientRect()
    expect(Math.abs(b.top + b.height / 2 - (t.top + lineHeight / 2))).toBeLessThan(1)
    // 返回操作在标题之前
    expect(b.right).toBeLessThanOrEqual(t.left)
  })

  it('onClick：输出为按钮，点击与 Enter 都调用', async () => {
    const onClick = vi.fn()
    await render(<PageHeader title="Members" back={{ label: 'Back to teams', onClick }} />)
    const back = page.getByRole('button', { name: 'Back to teams' })
    await userEvent.click(back)
    expect(onClick).toHaveBeenCalledOnce()
    back.element().focus()
    await userEvent.keyboard('{Enter}')
    expect(onClick).toHaveBeenCalledTimes(2)
  })

  it('没有 back 时没有返回操作', async () => {
    await render(<Page title="Projects" />)
    expect(document.querySelector('header a, header button')).toBeNull()
  })
})

/** 模拟路由切换：点 Navigate 后聚焦新页面的标题。 */
function Routed() {
  const titleRef = useRef<HTMLHeadingElement>(null)
  return (
    <>
      <Button onClick={() => titleRef.current?.focus()}>Navigate</Button>
      <Page title="Project details" titleRef={titleRef} actions={<Button>Edit</Button>} />
    </>
  )
}

describe('Page 的标题', () => {
  it('titleRef 指向 h1，可以用代码聚焦（不显示焦点环），但不在 Tab 顺序中', async () => {
    await render(<Routed />)
    const title = page.getByRole('heading', { level: 1, name: 'Project details' }).element()
    await userEvent.tab()
    await userEvent.tab()
    // Tab 从 Navigate 直接到 Edit，跳过标题
    expect(focused()).toBe(page.getByRole('button', { name: 'Edit' }).element())
    await userEvent.click(page.getByRole('button', { name: 'Navigate' }))
    expect(focused()).toBe(title)
    expect(css(title).outlineStyle).toBe('none')
    // 聚焦标题后，下一次 Tab 从标题之后开始
    await userEvent.tab()
    expect(focused()).toBe(page.getByRole('button', { name: 'Edit' }).element())
  })
})

describe('Section 的标题级别', () => {
  it('默认 h2；level 3、4 输出 h3、h4；字号与同级的 Heading 相同，逐级变小', async () => {
    await render(
      <Page title="Guide">
        <Section title="Part" testId="s2">
          <Section level={3} title="Subpart" testId="s3">
            <Section level={4} title="Detail" testId="s4" />
          </Section>
        </Section>
        <div data-testid="headings">
          <Heading level={2}>H2</Heading>
          <Heading level={3}>H3</Heading>
          <Heading level={4}>H4</Heading>
        </div>
      </Page>,
    )
    const size = (el: Element) => Number.parseFloat(css(el).fontSize)
    const h1 = page.getByRole('heading', { level: 1, name: 'Guide' }).element()
    const sections = [2, 3, 4].map((level) =>
      page
        .getByRole('heading', { level, name: ['Part', 'Subpart', 'Detail'][level - 2] })
        .element(),
    )
    const headings = [2, 3, 4].map((level) =>
      page.getByTestId('headings').getByRole('heading', { level }).element(),
    )
    expect(sections.map(size)).toEqual(headings.map(size))
    expect(sections.map((el) => css(el).fontWeight)).toEqual(
      headings.map((el) => css(el).fontWeight),
    )
    const sizes = [h1, ...sections].map(size)
    expect([...sizes].sort((a, b) => b - a)).toEqual(sizes)
    expect(new Set(sizes).size).toBe(4)
    expect(size(sections[2] as Element)).toBe(Number.parseFloat(token('font-size-md')))
  })
})

describe('Grid.Item', () => {
  it('span 跨越多列（含列间距），full 占满整行；其他子元素各占一列', async () => {
    await render(
      <div style={{ width: 600 }}>
        <Grid columns={3} gap={4}>
          <div data-testid="a">A</div>
          <Grid.Item span={2} testId="wide">
            Wide
          </Grid.Item>
          <Grid.Item span="full" testId="full">
            Full
          </Grid.Item>
          <div data-testid="b">B</div>
        </Grid>
      </div>,
    )
    const rect = (id: string) => page.getByTestId(id).element().getBoundingClientRect()
    const gap = Number.parseFloat(token('space-4'))
    const column = (600 - 2 * gap) / 3
    expect(rect('a').width).toBeCloseTo(column, 0)
    expect(rect('wide').width).toBeCloseTo(column * 2 + gap, 0)
    expect(rect('wide').top).toBe(rect('a').top)
    expect(rect('full').width).toBeCloseTo(600, 0)
    expect(rect('full').top).toBeGreaterThan(rect('a').top)
    expect(rect('b').top).toBeGreaterThan(rect('full').top)
    expect(rect('b').width).toBeCloseTo(column, 0)
  })
})

describe('ListItem 的链接与当前项', () => {
  it('href：整行是链接，Tab 聚焦（焦点环在整行上）、Enter 打开；current 输出 aria-current="page" 并显示选中底色', async () => {
    const onClick = vi.fn((e: { preventDefault(): void }) => e.preventDefault())
    await render(
      <nav aria-label="Project">
        <ListItem title="Overview" href="#overview" current onClick={onClick} />
        <ListItem title="Members" href="#members" onClick={onClick} />
      </nav>,
    )
    const current = page.getByRole('link', { name: 'Overview' })
    await expect.element(current).toHaveAttribute('aria-current', 'page')
    await expect.element(current).toHaveAttribute('href', '#overview')
    const other = page.getByRole('link', { name: 'Members' }).element()
    expect(other.getAttribute('aria-current')).toBeNull()
    const row = current.element().parentElement as HTMLElement
    expect(sameColor(css(row).backgroundColor, token('color-fill-selected'))).toBe(true)
    expect(
      sameColor(css(other.parentElement as Element).backgroundColor, token('color-fill-selected')),
    ).toBe(false)
    await userEvent.tab()
    expect(focused()).toBe(current.element())
    expectFocusRing(row, -2)
    expectNoFocusRing(current.element())
    await userEvent.keyboard('{Enter}')
    expect(onClick).toHaveBeenCalledOnce()
    // 链接不加下划线、不变成链接色；悬停叠加状态层
    await userEvent.hover(other)
    expect(css(other).textDecorationLine).toBe('none')
    expect(sameColor(css(other).color, token('color-text-primary'))).toBe(true)
    await expect
      .poll(() => Number(pseudo(other.parentElement as Element, '::before').opacity))
      .toBeCloseTo(Number(token('state-hover-opacity')), 3)
  })

  it('按钮形态的 current 输出 aria-current="true"；展示行也可以标出当前项', async () => {
    await render(
      <>
        <ListItem title="General" current onClick={() => {}} />
        <ListItem title="Archived" current />
      </>,
    )
    await expect
      .element(page.getByRole('button', { name: 'General' }))
      .toHaveAttribute('aria-current', 'true')
    expect(
      page.getByText('Archived').element().closest('[aria-current]')?.getAttribute('aria-current'),
    ).toBe('true')
  })
})

describe('卡片的内边距', () => {
  it('Panel 默认四周 24px（space-5），标题行与内容左对齐，与并排的 ChartContainer 的文字对齐', async () => {
    await render(
      <Grid columns={2}>
        <Panel title="Visits">
          <Text>58.9K</Text>
        </Panel>
        <ChartContainer title="Visits per day">
          <div style={{ height: 40 }} />
        </ChartContainer>
      </Grid>,
    )
    const pad = token('space-5')
    expect(pad).toBe('24px')
    const panel = page
      .getByText('Visits', { exact: true })
      .element()
      .closest('section') as HTMLElement
    const body = page.getByText('58.9K').element().parentElement as HTMLElement
    const head = page.getByText('Visits', { exact: true }).element().parentElement as HTMLElement
    const bodyStyle = getComputedStyle(body)
    for (const side of ['Top', 'Right', 'Bottom', 'Left'] as const)
      expect(bodyStyle[`padding${side}`], `内容 padding${side}`).toBe(pad)
    expect(getComputedStyle(head).paddingTop).toBe(pad)
    expect(getComputedStyle(head).paddingLeft).toBe(pad)

    const chart = page.getByText('Visits per day').element().closest('figure') as HTMLElement
    const chartStyle = getComputedStyle(chart)
    for (const side of ['Top', 'Right', 'Bottom', 'Left'] as const)
      expect(chartStyle[`padding${side}`], `ChartContainer padding${side}`).toBe(pad)

    // 两张卡片里第一行文字距卡片左上角的距离相同
    const inset = (text: HTMLElement, card: HTMLElement) => {
      const t = text.getBoundingClientRect()
      const c = card.getBoundingClientRect()
      return [Math.round(t.left - c.left), Math.round(t.top - c.top)]
    }
    const panelTitle = page.getByText('Visits', { exact: true }).element() as HTMLElement
    const chartTitle = page.getByText('Visits per day').element() as HTMLElement
    expect(inset(panelTitle, panel)[0]).toBe(inset(chartTitle, chart)[0])
    expect(inset(panelTitle, panel)[0]).toBe(24)
  })

  it('传入 padding 时内容与标题行的左右内边距跟随它', async () => {
    await render(
      <Panel title="Compact card" padding={4}>
        <Text>Body</Text>
      </Panel>,
    )
    const body = page.getByText('Body').element().parentElement as HTMLElement
    const head = page.getByText('Compact card').element().parentElement as HTMLElement
    expect(getComputedStyle(body).paddingLeft).toBe('16px')
    expect(getComputedStyle(head).paddingLeft).toBe('16px')
  })
})

describe('SplitView', () => {
  it('asideLabel 设置 aside 的 aria-label；容器窄于 720px 时侧栏堆叠在主区域上方', async () => {
    const { rerender } = await render(
      <div style={{ width: 900, height: 400 }}>
        <SplitView asideLabel="Teams" aside={<div data-testid="sv-aside">Aside</div>}>
          <div data-testid="sv-main">Main</div>
        </SplitView>
      </div>,
    )
    const aside = page.getByRole('complementary', { name: 'Teams' }).element()
    const main = page.getByTestId('sv-main').element().closest('section') as HTMLElement
    expect(aside.getBoundingClientRect().right).toBeLessThanOrEqual(
      main.getBoundingClientRect().left,
    )

    await rerender(
      <div style={{ width: 600, height: 400 }}>
        <SplitView asideLabel="Teams" aside={<div data-testid="sv-aside">Aside</div>}>
          <div data-testid="sv-main">Main</div>
        </SplitView>
      </div>,
    )
    await expect
      .poll(() => aside.getBoundingClientRect().bottom <= main.getBoundingClientRect().top + 1)
      .toBe(true)
  })
})
