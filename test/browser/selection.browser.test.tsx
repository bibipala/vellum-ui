/**
 * 选择类组件在真实浏览器中的键盘与选中指示（docs/11 §6.2「键盘」「选中指示」「不跳」）：
 * Tabs / Segmented / Radio / Checkbox / Switch 的方向键、空格、Enter；选中指示滑动（200ms）；Tabs 选中后相邻项不移位。
 * ListItem：可点击时 Enter / 空格激活，焦点环向内收。
 */
import { createRef } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { Checkbox, IconButton, ListItem, Radio, Segmented, Switch, Tabs } from '../../src/index.ts'
import {
  css,
  easingOf,
  expectFocusRing,
  expectNoFocusRing,
  focused,
  ms,
  page,
  press,
  pseudo,
  render,
  sameEasing,
  token,
  transitionOf,
  userEvent,
} from './render.tsx'

/** 选中指示沿弹簧滑动的时长（motion-duration-spring）。令牌在 ThemeProvider 渲染后才写入，用时再读。 */
const spring = () => ms(token('motion-duration-spring'))

describe('选择控件的原生 ref', () => {
  it.each([
    { name: 'Checkbox', Control: Checkbox },
    { name: 'Radio', Control: Radio },
    { name: 'Radio.Button', Control: Radio.Button },
  ])('$name：ref 指向 input，支持原生操作、更换引用及 React 19 卸载清理', async ({ Control }) => {
    const ref = createRef<HTMLInputElement>()
    const { rerender, unmount } = await render(
      <Control ref={ref} checked>
        Choice
      </Control>,
    )
    expect(ref.current).toBeInstanceOf(HTMLInputElement)
    expect(ref.current?.checked).toBe(true)
    ref.current?.focus()
    expect(focused()).toBe(ref.current)
    const input = ref.current
    const cleanup = vi.fn()
    const callback = vi.fn((el: HTMLInputElement | null) => (el ? cleanup : undefined))
    await rerender(
      <Control ref={callback} checked>
        Choice
      </Control>,
    )
    expect(ref.current).toBeNull()
    expect(callback).toHaveBeenLastCalledWith(input)
    const cleanupsBeforeUnmount = cleanup.mock.calls.length
    await unmount()
    expect(cleanup).toHaveBeenCalledTimes(cleanupsBeforeUnmount + 1)
    expect(callback).not.toHaveBeenCalledWith(null)
  })
})

describe('Tabs', () => {
  const items = [
    { key: 'overview', label: 'Overview', children: 'Overview panel' },
    { key: 'members', label: 'Members', children: 'Members panel' },
    { key: 'settings', label: 'Settings', children: 'Settings panel' },
  ]

  it('Tab 聚焦当前标签并显示焦点环；← / → 移动焦点不切换，Enter / 空格切换', async () => {
    const onChange = vi.fn()
    await render(<Tabs items={items} onChange={onChange} />)
    await userEvent.tab()
    const overview = page.getByRole('tab', { name: /Overview/ }).element()
    expect(focused()).toBe(overview)
    expectFocusRing(overview, 2)
    await userEvent.keyboard('{ArrowRight}')
    expect(focused()).toBe(page.getByRole('tab', { name: /Members/ }).element())
    expect(onChange).not.toHaveBeenCalled()
    await userEvent.keyboard('{Enter}')
    expect(onChange).toHaveBeenLastCalledWith('members')
    await expect
      .element(page.getByRole('tab', { name: /Members/ }))
      .toHaveAttribute('aria-selected', 'true')
    await userEvent.keyboard('{ArrowRight}')
    await userEvent.keyboard(' ')
    expect(onChange).toHaveBeenLastCalledWith('settings')
    await expect.element(page.getByRole('tabpanel')).toHaveTextContent('Settings panel')
    await userEvent.keyboard('{ArrowLeft}{ArrowLeft}')
    expect(focused()).toBe(overview)
  })

  it('受控：显示 activeKey，切换只调用 onChange；父组件更新 activeKey 后才切换（也可以由外部切换）', async () => {
    const onChange = vi.fn()
    const { rerender } = await render(
      <Tabs items={items} activeKey="members" onChange={onChange} />,
    )
    const selected = () => page.getByRole('tab', { selected: true }).element().textContent
    expect(selected()).toBe('Members')
    await userEvent.click(page.getByRole('tab', { name: /Settings/ }))
    expect(onChange).toHaveBeenLastCalledWith('settings')
    // 父组件没有更新 activeKey：仍是 Members
    expect(selected()).toBe('Members')
    await expect.element(page.getByRole('tabpanel')).toHaveTextContent('Members panel')
    await rerender(<Tabs items={items} activeKey="settings" onChange={onChange} />)
    expect(selected()).toBe('Settings')
    await expect.element(page.getByRole('tabpanel')).toHaveTextContent('Settings panel')
    // 外部切换（如 URL 变化）不调用 onChange
    onChange.mockClear()
    await rerender(<Tabs items={items} activeKey="overview" onChange={onChange} />)
    expect(selected()).toBe('Overview')
    expect(onChange).not.toHaveBeenCalled()
  })

  it('选中下划线在标签之间沿弹簧滑动：transform / width 取弹簧的时长与曲线', async () => {
    await render(<Tabs items={items} />)
    const ink = document.querySelector('[data-vl-tabs-indicator]') as HTMLElement
    for (const prop of ['transform', 'width']) expect(transitionOf(ink, prop), prop).toBe(spring())
    expect(sameEasing(css(ink).transitionTimingFunction, token('motion-ease-spring'))).toBe(true)
    const before = ink.getBoundingClientRect().left
    await userEvent.click(page.getByRole('tab', { name: /Settings/ }))
    await expect.poll(() => ink.getBoundingClientRect().left).toBeGreaterThan(before + 50)
    const settings = page.getByRole('tab', { name: /Settings/ }).element()
    await expect
      .poll(() =>
        Math.abs(ink.getBoundingClientRect().width - settings.getBoundingClientRect().width),
      )
      .toBeLessThan(1)
  })

  it('选中后各标签的位置与宽度不变（选中只变色、不加粗）', async () => {
    await render(<Tabs items={items} />)
    const rects = () =>
      page
        .getByRole('tab')
        .elements()
        .map((el) => {
          const r = el.getBoundingClientRect()
          return [Math.round(r.left * 10) / 10, Math.round(r.width * 10) / 10]
        })
    const before = rects()
    const weight = css(page.getByRole('tab', { name: /Members/ }).element()).fontWeight
    await userEvent.click(page.getByRole('tab', { name: /Members/ }))
    await expect
      .element(page.getByRole('tab', { name: /Members/ }))
      .toHaveAttribute('aria-selected', 'true')
    expect(rects()).toEqual(before)
    expect(css(page.getByRole('tab', { name: /Members/ }).element()).fontWeight).toBe(weight)
  })
})

describe('Segmented', () => {
  it('Tab 直接落到当前选项上；← / → 切换选项；键盘焦点显示焦点环', async () => {
    const onChange = vi.fn()
    await render(
      <>
        <input aria-label="Before" />
        <Segmented options={['List', 'Grid', 'Board']} onChange={onChange} />
      </>,
    )
    await userEvent.click(page.getByRole('textbox', { name: 'Before' }))
    await userEvent.tab()
    const list = page.getByRole('radio', { name: 'List' }).element()
    expect(focused()).toBe(list)
    expectFocusRing(list.closest('[data-vl-segmented-item]') as Element, 2)
    await userEvent.keyboard('{ArrowRight}')
    expect(onChange).toHaveBeenLastCalledWith('Grid')
    expect(focused()).toBe(page.getByRole('radio', { name: 'Grid' }).element())
    await userEvent.keyboard('{ArrowRight}')
    expect(onChange).toHaveBeenLastCalledWith('Board')
    await userEvent.keyboard('{ArrowLeft}')
    expect(onChange).toHaveBeenLastCalledWith('Grid')
  })

  it('选中滑块在选项之间沿弹簧滑动（左右两条边与纵向位置），选项宽度不变', async () => {
    await render(<Segmented options={['List', 'Grid', 'Board']} />)
    const items = () =>
      [...document.querySelectorAll('[data-vl-segmented-item]')].map((el) =>
        Math.round(el.getBoundingClientRect().width * 10),
      )
    const widths = items()
    const thumb = document.querySelector<HTMLElement>('[data-vl-segmented-thumb]') as HTMLElement
    // 位置与宽度由左右两条边（注册的长度属性）算出，两条边和纵向位置都沿弹簧过渡
    for (const edge of ['--vl-segmented-x0', '--vl-segmented-x1', '--vl-segmented-y'])
      expect(transitionOf(thumb, edge), edge).toBe(spring())
    expect(css(thumb).transitionTimingFunction).toContain('linear(')
    await userEvent.click(page.getByText('Board'))
    const selected = document.querySelector<HTMLElement>(
      '[data-vl-segmented-item][data-selected]',
    ) as HTMLElement
    expect(selected.textContent).toBe('Board')
    await expect
      .poll(() =>
        Math.abs(thumb.getBoundingClientRect().left - selected.getBoundingClientRect().left),
      )
      .toBeLessThan(1)
    await expect
      .poll(() =>
        Math.abs(thumb.getBoundingClientRect().width - selected.getBoundingClientRect().width),
      )
      .toBeLessThan(1)
    expect(items()).toEqual(widths)
  })
})

describe('Radio', () => {
  it('Tab 落到选中项上并显示焦点环；↓ / → 选中下一项，↑ / ← 选中上一项', async () => {
    const onChange = vi.fn()
    await render(
      <Radio.Group
        options={[
          { value: 'read', label: 'Read' },
          { value: 'write', label: 'Write' },
          { value: 'admin', label: 'Admin' },
        ]}
        defaultValue="write"
        onChange={onChange}
      />,
    )
    await userEvent.tab()
    const write = page.getByRole('radio', { name: 'Write' }).element()
    expect(focused()).toBe(write)
    expectFocusRing(write.closest('[data-vl-radio]') as Element, 2)
    await userEvent.keyboard('{ArrowDown}')
    expect(onChange).toHaveBeenLastCalledWith('admin')
    await userEvent.keyboard('{ArrowUp}{ArrowLeft}')
    expect(onChange).toHaveBeenLastCalledWith('read')
    await expect.element(page.getByRole('radio', { name: 'Read' })).toBeChecked()
  })

  it('选中圆点有过渡（不是瞬间出现），鼠标点击不显示焦点环', async () => {
    await render(<Radio.Group options={['Read', 'Write']} />)
    const write = page.getByRole('radio', { name: 'Write' })
    await userEvent.click(page.getByText('Write'))
    await expect.element(write).toBeChecked()
    expectNoFocusRing(write.element().closest('[data-vl-radio]') as Element)
    const radio = write.element().closest('[data-vl-radio]') as Element
    expect(ms(css(radio).transitionDuration)).toBeGreaterThan(0)
    expect(ms(pseudo(radio, '::after').transitionDuration)).toBeGreaterThan(0)
  })
})

describe('Checkbox', () => {
  it('Tab 聚焦显示焦点环，空格勾选与取消；勾选标记有过渡', async () => {
    const onChange = vi.fn()
    await render(<Checkbox onChange={(checked) => onChange(checked)}>Notify me</Checkbox>)
    await userEvent.tab()
    const box = page.getByRole('checkbox', { name: 'Notify me' }).element()
    expect(focused()).toBe(box)
    expectFocusRing(box.closest('[data-vl-checkbox]') as Element, 2)
    await userEvent.keyboard(' ')
    expect(onChange).toHaveBeenLastCalledWith(true)
    await userEvent.keyboard(' ')
    expect(onChange).toHaveBeenLastCalledWith(false)
    // 勾选标记画在 [data-vl-checkbox-mark] 上：勾选时沿回弹的弹簧放大，不等方框变色（没有延迟）
    const mark = box
      .closest('[data-vl-checkbox]')
      ?.querySelector('[data-vl-checkbox-mark]') as Element
    await userEvent.keyboard(' ')
    expect(css(mark).transitionProperty).toMatch(/all|transform/)
    expect(ms(css(mark).transitionDuration)).toBeGreaterThan(0)
    const [markEase] = css(mark).transitionTimingFunction.split(/,\s*(?=linear|cubic|ease)/)
    expect(sameEasing(markEase ?? '', token('motion-ease-spring-bounce'))).toBe(true)
    expect(ms(css(mark).transitionDelay)).toBe(0)
  })

  it('Checkbox.Group：Tab 逐项聚焦，空格切换', async () => {
    const onChange = vi.fn()
    await render(<Checkbox.Group options={['Read', 'Write']} onChange={onChange} />)
    await userEvent.tab()
    await userEvent.keyboard(' ')
    await userEvent.tab()
    await userEvent.keyboard(' ')
    expect(onChange).toHaveBeenLastCalledWith(['Read', 'Write'])
  })
})

describe('Switch', () => {
  it('onClick 收到点击事件（不是 rc-switch 传的勾选状态）', async () => {
    const onClick = vi.fn()
    await render(<Switch aria-label="Enabled" onClick={onClick} />)
    await userEvent.click(page.getByRole('switch', { name: 'Enabled' }))
    expect(onClick).toHaveBeenCalledTimes(1)
    expect(onClick.mock.lastCall?.[0]?.type).toBe('click')
  })

  it('Tab 聚焦显示焦点环，空格与 Enter 切换；滑块有过渡', async () => {
    const onChange = vi.fn()
    await render(<Switch aria-label="Enabled" onChange={onChange} />)
    await userEvent.tab()
    const sw = page.getByRole('switch', { name: 'Enabled' }).element()
    expect(focused()).toBe(sw)
    expectFocusRing(sw, 2)
    await userEvent.keyboard(' ')
    expect(onChange).toHaveBeenLastCalledWith(true)
    await userEvent.keyboard('{Enter}')
    expect(onChange).toHaveBeenLastCalledWith(false)
    const handle = sw.querySelector('[data-vl-switch-handle]') as Element
    expect(ms(css(handle).transitionDuration)).toBeGreaterThan(0)
    await expect.element(page.getByRole('switch')).toHaveAttribute('aria-checked', 'false')
  })

  it('手柄用 transform 滑动（合成线程），不过渡 inset；停在两端 2px 内边距处', async () => {
    await render(
      <>
        <Switch aria-label="Off" />
        <Switch aria-label="On" defaultChecked />
        <Switch aria-label="Small" size="sm" defaultChecked />
      </>,
    )
    const offsetOf = (name: string) => {
      const sw = page.getByRole('switch', { name }).element()
      const handle = sw.querySelector('[data-vl-switch-handle]') as HTMLElement
      // 只看静止位置：等过渡结束后再量
      return {
        sw,
        handle,
        start: handle.getBoundingClientRect().left - sw.getBoundingClientRect().left,
        end: sw.getBoundingClientRect().right - handle.getBoundingClientRect().right,
      }
    }
    const off = offsetOf('Off')
    // 宽度只在皮肤设置了按下加宽（surface-knob-press-stretch）时、按下期间变化，切换时只有 transform 在动
    expect(css(off.handle).transitionProperty).toBe('transform, width')
    // 沿回弹的弹簧落到另一端
    expect(
      sameEasing(easingOf(off.handle, 'transform') ?? '', token('motion-ease-spring-bounce')),
    ).toBe(true)
    expect(transitionOf(off.handle, 'transform')).toBe(ms(token('motion-duration-spring-bounce')))
    expect(css(off.sw).transitionProperty).toBe('background-color')
    const handleBox = off.handle.getBoundingClientRect()
    expect(handleBox.width).toBeCloseTo(handleBox.height, 1)
    // 关：手柄贴起点（2px 内边距）；开：贴终点，两种尺寸都一样
    expect(off.start).toBeCloseTo(2, 0)
    await expect.poll(() => offsetOf('On').end).toBeCloseTo(2, 0)
    await expect.poll(() => offsetOf('Small').end).toBeCloseTo(2, 0)
  })
})

describe('ListItem', () => {
  it('可点击时 Tab 聚焦，焦点环画在整行上、向内收 2px；Enter 与空格激活', async () => {
    const onClick = vi.fn()
    await render(<ListItem title="Lin Xiao" description="Design" onClick={onClick} />)
    await userEvent.tab()
    const hit = page.getByRole('button', { name: /Lin Xiao/ }).element()
    expect(focused()).toBe(hit)
    const row = hit.parentElement as HTMLElement
    expectFocusRing(row, -2)
    expectNoFocusRing(hit)
    await userEvent.keyboard('{Enter}')
    await userEvent.keyboard(' ')
    expect(onClick).toHaveBeenCalledTimes(2)
  })

  it('鼠标点击不显示焦点环；悬停、按下叠加状态层', async () => {
    const onClick = vi.fn()
    await render(<ListItem title="Lin Xiao" onClick={onClick} />)
    const hit = page.getByRole('button', { name: /Lin Xiao/ }).element()
    const row = hit.parentElement as HTMLElement
    await userEvent.hover(hit)
    await expect
      .poll(() => Number(pseudo(row, '::before').opacity))
      .toBeCloseTo(Number(token('state-hover-opacity')), 3)
    const release = await press(hit)
    await expect
      .poll(() => Number(pseudo(row, '::before').opacity))
      .toBeCloseTo(Number(token('state-press-opacity')), 3)
    await release()
    expect(onClick).toHaveBeenCalledOnce()
    expectNoFocusRing(row)
  })

  it('actionsOnHover：操作在悬停或键盘焦点进入该行时出现；按下行内操作时整行保持悬停、不跟着变深', async () => {
    const onEdit = vi.fn()
    await render(
      <ListItem
        title="Lin Xiao"
        onClick={() => {}}
        actionsOnHover
        actions={<IconButton icon="edit" label="Edit" tooltip={false} onClick={onEdit} />}
      />,
    )
    const hit = page.getByRole('button', { name: /Lin Xiao/ }).element()
    const row = hit.parentElement as HTMLElement
    const actions = page.getByRole('button', { name: 'Edit' }).element()
      .parentElement as HTMLElement
    expect(css(actions).opacity).toBe('0')
    await userEvent.tab()
    await expect.poll(() => css(actions).opacity).toBe('1')
    await userEvent.tab()
    expect(focused()).toBe(page.getByRole('button', { name: 'Edit' }).element())
    ;(focused() as HTMLElement).blur()
    await expect.poll(() => css(actions).opacity).toBe('0')
    const edit = page.getByRole('button', { name: 'Edit' }).element()
    const release = await press(edit)
    await expect.poll(() => css(actions).opacity).toBe('1')
    await expect
      .poll(() => Number(pseudo(row, '::before').opacity))
      .toBeCloseTo(Number(token('state-hover-opacity')), 3)
    await release()
    expect(onEdit).toHaveBeenCalledOnce()
  })

  it('不可点击时只是展示行：没有按钮、没有状态层；dense 减小行高', async () => {
    const { container } = await render(
      <>
        <ListItem title="Default row" testId="normal" />
        <ListItem title="Dense row" dense testId="dense" />
      </>,
    )
    expect(container.querySelector('button')).toBeNull()
    expect(container.querySelector('[data-vl-state]')).toBeNull()
    const normal = page.getByTestId('normal').element()
    const dense = page.getByTestId('dense').element()
    expect(dense.hasAttribute('data-dense')).toBe(true)
    expect(dense.getBoundingClientRect().height).toBeLessThan(normal.getBoundingClientRect().height)
  })
})
