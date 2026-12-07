/**
 * 原生实现的展示组件（Alert、Skeleton、Tabs、Divider、Timeline、Descriptions、内置空状态）：读屏语义、交互与几何尺寸。
 */
import { describe, expect, it, vi } from 'vitest'
import { Alert, Descriptions, Divider, Select, Skeleton, Tabs, Timeline } from '../../src/index.ts'
import {
  css,
  expectFocusRing,
  focused,
  ms,
  page,
  pseudo,
  render,
  sameColor,
  sameEasing,
  token,
  transitionOf,
  userEvent,
} from './render.tsx'

const rect = (el: Element) => el.getBoundingClientRect()

describe('Divider', () => {
  it('没有文字时是 hr（隐含 separator），上下 24px', async () => {
    await render(<Divider />)
    const line = page.getByRole('separator').element()
    expect(line.tagName).toBe('HR')
    expect(css(line).marginTop).toBe('24px')
    expect(css(line).marginBottom).toBe('24px')
    expect(css(line).borderTopWidth).toBe('1px')
    expect(rect(line).height).toBe(1)
  })

  it('带文字时是以文字为名称的 separator，两段线在文字的垂直中线上', async () => {
    await render(<Divider plain>November 4</Divider>)
    const divider = page.getByRole('separator', { name: 'November 4' }).element()
    expect(css(divider).fontWeight).toBe('400')
    const text = divider.querySelector('span') as HTMLElement
    const before = pseudo(divider, '::before')
    expect(before.borderTopWidth).toBe('1px')
    // 两段线等宽，占满文字两侧
    const box = rect(divider)
    const textBox = rect(text)
    expect(Number.parseFloat(before.width) * 2 + textBox.width).toBeCloseTo(box.width, 0)
  })

  it('orientation="vertical" 渲染为垂直分隔线', async () => {
    await render(<Divider orientation="vertical" testId="vdiv" />)
    const div = page.getByTestId('vdiv').element()
    expect(div.getAttribute('role')).toBe('separator')
    expect(div.getAttribute('aria-orientation')).toBe('vertical')
    expect(css(div).borderLeftWidth).toBe('1px')
  })
})

describe('Timeline', () => {
  const items = [
    { content: 'Created' },
    { content: 'Reviewed', tone: 'success' as const },
    { content: 'Released', tone: 'neutral' as const },
  ]

  it('有序列表，每个事件一个列表项；圆点直径为大号控件高度的 1/4，竖线从圆点下沿连到下一个圆点', async () => {
    const dot = 11
    const min = 54
    await render(<Timeline items={items} />)
    const list = page.getByRole('list').element()
    expect(list.tagName).toBe('OL')
    const events = page.getByRole('listitem').elements()
    expect(events.map((e) => e.textContent)).toEqual(['Created', 'Reviewed', 'Released'])
    const first = events[0] as HTMLElement
    const dotStyle = pseudo(first, '::before')
    expect(dotStyle.width).toBe(`${dot}px`)
    expect(dotStyle.height).toBe(`${dot}px`)
    expect(rect(first).height).toBe(min)
    // 竖线：上端在圆点下沿，下端在下一个圆点上沿（圆点的上边距 = (24 - 直径) / 2）
    const offset = (24 - dot) / 2
    const rail = pseudo(first, '::after')
    expect(Number.parseFloat(rail.top)).toBeCloseTo(offset + dot, 3)
    expect(Number.parseFloat(rail.bottom)).toBeCloseTo(-offset, 3)
    expect(rail.borderLeftWidth).toBe('2px')
    // 最后一个事件没有竖线
    expect(pseudo(events[2] as Element, '::after').content).toBe('none')
  })

  it('圆点颜色跟随 tone：默认强调色，success、neutral 各用自己的颜色（1.x 中 tone 从未生效）', async () => {
    for (const mode of ['light', 'dark'] as const) {
      const { unmount } = await render(<Timeline items={items} />, { colorMode: mode })
      const [created, reviewed, released] = page.getByRole('listitem').elements()
      const dot = (el: Element | undefined) => pseudo(el as Element, '::before').backgroundColor
      expect(sameColor(dot(created), token('color-accent-fill')), `${mode} 默认`).toBe(true)
      expect(sameColor(dot(reviewed), token('color-success')), `${mode} success`).toBe(true)
      expect(sameColor(dot(released), token('color-text-tertiary')), `${mode} neutral`).toBe(true)
      await unmount()
    }
  })
})

describe('Descriptions', () => {
  const fields = [
    { key: 'name', label: 'Name', children: 'Alex Morgan' },
    { key: 'username', label: 'Username', children: 'alex.morgan' },
    { key: 'team', label: 'Team', children: 'Design' },
  ]

  it('原生描述列表：名称是 term，值是 definition', async () => {
    await render(<Descriptions items={fields} />)
    expect(
      page
        .getByRole('term')
        .elements()
        .map((e) => e.textContent),
    ).toEqual(['Name', 'Username', 'Team'])
    expect(
      page
        .getByRole('definition')
        .elements()
        .map((e) => e.textContent),
    ).toEqual(['Alex Morgan', 'alex.morgan', 'Design'])
    const label = page.getByRole('term').first().element()
    expect(sameColor(css(label).color, token('color-text-secondary'))).toBe(true)
    // 名称与值之间 12px
    const value = page.getByRole('definition').first().element()
    expect(rect(value).left - rect(label).right).toBeCloseTo(12, 3)
  })

  it('指定列数时各列等宽、列距 16px；最后一行排不满时最后一个字段占满余下的列', async () => {
    await render(
      <div style={{ width: 600 }}>
        <Descriptions items={fields} column={2} />
      </div>,
    )
    const rows = page
      .getByRole('term')
      .elements()
      .map((e) => e.parentElement as HTMLElement)
    const [a, b, c] = rows.map(rect) as [DOMRect, DOMRect, DOMRect]
    expect(a.width).toBeCloseTo(b.width, 3)
    expect(b.left - a.right).toBeCloseTo(16, 3)
    expect(c.width).toBeCloseTo(600, 3)
    // 行距：没有指定尺寸时 16px
    expect(c.top - a.bottom).toBeCloseTo(16, 3)
  })

  it('默认的列数随窗口宽度：1280px 宽时 3 列；行距随尺寸', async () => {
    const { unmount } = await render(<Descriptions items={[...fields, ...fields]} size="sm" />)
    const tops = page
      .getByRole('term')
      .elements()
      .map((e) => Math.round(rect(e).top))
    expect(new Set(tops).size).toBe(2)
    const rows = page
      .getByRole('term')
      .elements()
      .map((e) => e.parentElement as HTMLElement)
    expect(rect(rows[3] as Element).top - rect(rows[0] as Element).bottom).toBeCloseTo(8, 3)
    await unmount()
  })
})

describe('内置空状态（renderEmpty）', () => {
  it('选择器没有选项时显示插画与「No data」，居中，两侧边距 8px', async () => {
    const margin = '8px'
    await render(<Select aria-label="Empty" options={[]} />)
    await userEvent.tab()
    await userEvent.keyboard('{ArrowDown}')
    const open = '.ant-select-dropdown:not(.ant-select-dropdown-hidden)'
    await expect.poll(() => document.querySelector(open)?.textContent ?? '').toContain('No data')
    const dropdown = document.querySelector(open) as HTMLElement
    const art = dropdown.querySelector('svg[aria-hidden="true"]') as SVGElement
    const empty = art.parentElement?.parentElement as HTMLElement
    expect(css(empty).textAlign).toBe('center')
    expect(css(empty).marginLeft).toBe(margin)
    expect(css(empty).paddingTop).toBe('32px')
    expect(empty.querySelector('.ant-empty')).toBeNull()
    expect(empty.classList.contains('ant-empty')).toBe(false)
    await userEvent.keyboard('{Escape}')
  })
})

describe('Alert', () => {
  it('按语义选择 role（danger / warning 为 alert，info / success 为 status）与浅底色，零 antd 元素', async () => {
    await render(
      <>
        <Alert tone="danger" title="Connection failed" description="Check your network." showIcon />
        <Alert tone="info" title="Syncing files" showIcon />
      </>,
    )
    const danger = page.getByRole('alert').element()
    const info = page.getByRole('status').element()
    expect(sameColor(css(danger).backgroundColor, token('color-danger-subtle'))).toBe(true)
    expect(sameColor(css(info).backgroundColor, token('color-info-subtle'))).toBe(true)
    expect(danger.querySelector('svg.lucide-circle-alert')).not.toBeNull()
    expect(info.querySelector('svg.lucide-info')).not.toBeNull()
    expect(document.querySelector('.ant-alert')).toBeNull()
  })

  it('可关闭时关闭按钮可 Tab 聚焦并显示焦点环，Enter 触发 onClose 并在离场后移除', async () => {
    const onClose = vi.fn()
    await render(<Alert tone="warning" title="Storage almost full" closable onClose={onClose} />)
    await userEvent.tab()
    const close = focused() as HTMLElement
    expect(close.tagName).toBe('BUTTON')
    expectFocusRing(close, 2)
    await userEvent.keyboard('{Enter}')
    expect(onClose).toHaveBeenCalledOnce()
    await expect.poll(() => document.querySelector('[data-vl-alert]')).toBeNull()
  })
})

describe('Skeleton', () => {
  it('原生骨架：active 光泽使用 loop 令牌（1400ms），减少动态效果时归零，loading={false} 直接渲染内容', async () => {
    const { unmount } = await render(
      <>
        <Skeleton active avatar title={{ width: '40%' }} paragraph={{ rows: 2 }} immediate />
        <Skeleton loading={false}>
          <p data-testid="loaded-body">Loaded</p>
        </Skeleton>
      </>,
    )
    const root = document.querySelector('[data-vl-skeleton]') as HTMLElement
    expect(root).not.toBeNull()
    expect(document.querySelector('.ant-skeleton')).toBeNull()
    expect(root.querySelector('[data-vl-skeleton-avatar]')).not.toBeNull()
    const title = root.querySelector('[data-vl-skeleton-title]') as HTMLElement
    expect(ms(css(title).animationDuration)).toBe(1400)
    expect(page.getByTestId('loaded-body').element().textContent).toBe('Loaded')
    await unmount()

    await render(<Skeleton active immediate />, { reducedMotion: true })
    const reducedTitle = document.querySelector('[data-vl-skeleton-title]') as HTMLElement
    expect(ms(css(reducedTitle).animationDuration)).toBe(0)
  })
})

describe('Tabs', () => {
  const items = [
    { key: 'overview', label: 'Overview', children: 'Overview panel' },
    { key: 'members', label: 'Members', children: 'Members panel' },
    { key: 'settings', label: 'Settings', children: 'Settings panel' },
  ]

  it('原生标签页：无 antd 元素，选中下划线沿弹簧滑动（transform 与 width），RTL 下方向键翻转', async () => {
    const onChange = vi.fn()
    const { unmount } = await render(<Tabs items={items} onChange={onChange} />)
    expect(document.querySelector('.ant-tabs')).toBeNull()
    const indicator = document.querySelector('[data-vl-tabs-indicator]') as HTMLElement
    const spring = ms(token('motion-duration-spring'))
    expect(transitionOf(indicator, 'transform')).toBe(spring)
    expect(transitionOf(indicator, 'width')).toBe(spring)
    expect(sameEasing(css(indicator).transitionTimingFunction, token('motion-ease-spring'))).toBe(
      true,
    )
    const before = indicator.getBoundingClientRect().left
    await userEvent.click(page.getByRole('tab', { name: 'Settings' }))
    expect(onChange).toHaveBeenLastCalledWith('settings')
    await expect.poll(() => indicator.getBoundingClientRect().left).toBeGreaterThan(before + 50)
    const settings = page.getByRole('tab', { name: 'Settings' }).element()
    await expect
      .poll(() =>
        Math.abs(indicator.getBoundingClientRect().width - settings.getBoundingClientRect().width),
      )
      .toBeLessThan(1)
    await unmount()

    await render(
      <div dir="rtl">
        <Tabs items={items} />
      </div>,
    )
    await userEvent.tab()
    expect(focused()).toBe(page.getByRole('tab', { name: 'Overview' }).element())
    await userEvent.keyboard('{ArrowLeft}')
    expect(focused()).toBe(page.getByRole('tab', { name: 'Members' }).element())
    await userEvent.keyboard('{End}')
    expect(focused()).toBe(page.getByRole('tab', { name: 'Settings' }).element())
    await userEvent.keyboard('{Home}')
    expect(focused()).toBe(page.getByRole('tab', { name: 'Overview' }).element())
  })

  it('支持 disabled（方向键跳过）、icon、extra 与 destroyOnHidden', async () => {
    const onChange = vi.fn()
    const { unmount } = await render(
      <Tabs
        testId="tabs-ext"
        extra={<button type="button">Extra action</button>}
        onChange={onChange}
        items={[
          { key: 'a', label: 'First', icon: 'home', children: <input aria-label="First input" /> },
          { key: 'b', label: 'Disabled', disabled: true, children: 'Blocked' },
          { key: 'c', label: 'Third', children: 'Third panel' },
        ]}
      />,
    )
    expect(page.getByTestId('tabs-ext').element()).toBeDefined()
    expect(page.getByRole('button', { name: 'Extra action' }).element()).toBeDefined()
    expect(page.getByRole('tab', { name: 'Disabled' }).element()).toBeDisabled()
    await userEvent.fill(page.getByRole('textbox', { name: 'First input' }), 'kept')
    await userEvent.click(page.getByRole('tab', { name: 'First' }))
    // 方向键跳过禁用的中间标签
    await userEvent.keyboard('{ArrowRight}')
    expect(focused()).toBe(page.getByRole('tab', { name: 'Third' }).element())
    await userEvent.keyboard('{Enter}')
    expect(onChange).toHaveBeenLastCalledWith('c')
    await expect.element(page.getByRole('tabpanel')).toHaveTextContent('Third panel')
    // destroyOnHidden 默认为 false：切回后输入内容保留
    await userEvent.click(page.getByRole('tab', { name: 'First' }))
    await expect.element(page.getByRole('textbox', { name: 'First input' })).toHaveValue('kept')
    await unmount()

    await render(
      <Tabs
        destroyOnHidden
        items={[
          { key: 'a', label: 'First', children: <input aria-label="First input" /> },
          { key: 'c', label: 'Third', children: 'Third panel' },
        ]}
      />,
      { reducedMotion: true },
    )
    await userEvent.fill(page.getByRole('textbox', { name: 'First input' }), 'ephemeral')
    await userEvent.click(page.getByRole('tab', { name: 'Third' }))
    await expect.element(page.getByRole('tabpanel')).toHaveTextContent('Third panel')
    await userEvent.click(page.getByRole('tab', { name: 'First' }))
    await expect.element(page.getByRole('textbox', { name: 'First input' })).toHaveValue('')
  })
})
