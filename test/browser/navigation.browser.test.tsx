/**
 * 导航组件在真实浏览器中的键盘与焦点（docs/11 §6.2「键盘」「焦点」）：
 * Steps：原生有序列表，当前步骤 aria-current、已完成的步骤显示 Lucide 的勾、当前步骤用强调色；
 * 可点击时为原生按钮，Tab 逐个聚焦、Enter / 空格切换、禁用的步骤跳过。
 * Breadcrumb：原生 nav + ol，导航区域的读屏名称、当前页 aria-current 且不可交互、链接与按钮的焦点环、
 * 带菜单的项用 Enter 打开菜单、Esc 关闭后焦点回到该项。
 */
import { describe, expect, it, vi } from 'vitest'
import { Breadcrumb, Steps } from '../../src/index.ts'
import {
  css,
  expectFocusRing,
  focused,
  isOpen,
  page,
  render,
  sameColor,
  token,
  userEvent,
} from './render.tsx'

const items = [
  { title: 'Details', content: 'Name and owner' },
  { title: 'Members', content: 'Who has access' },
  { title: 'Review', content: 'Check and create' },
]

const stepItems = () => [...document.querySelectorAll<HTMLElement>('[data-vl-step]')]

describe('Steps', () => {
  it('当前步骤带 aria-current="step" 并用强调色；已完成的步骤显示 Lucide 的勾；不可点击时没有按钮，零 antd 元素', async () => {
    await render(<Steps current={1} items={items} aria-label="Project setup" />)
    expect(document.querySelector('.ant-steps')).toBeNull()
    const [done, current, waiting] = stepItems()
    expect(current?.getAttribute('aria-current')).toBe('step')
    expect(done?.getAttribute('aria-current')).toBeNull()
    expect(done?.querySelector('[data-vl-step-icon] svg.lucide-check')).not.toBeNull()
    expect(done?.querySelector('.anticon')).toBeNull()
    const icon = current?.querySelector('[data-vl-step-icon]') as Element
    expect(sameColor(css(icon).backgroundColor, token('color-accent-fill'))).toBe(true)
    expect(waiting?.textContent).toContain('3')
    expect(
      document.querySelector('[data-vl-steps] button, [data-vl-steps] [role="button"]'),
    ).toBeNull()
    expect(page.getByLabelText('Project setup').element().tagName).toBe('OL')
  })

  it('出错的步骤显示 Lucide 的叉与危险色底', async () => {
    await render(<Steps current={1} status="error" items={items} />)
    const icon = stepItems()[1]?.querySelector('[data-vl-step-icon]') as Element
    expect(icon.querySelector('svg.lucide-x')).not.toBeNull()
    expect(sameColor(css(icon).backgroundColor, token('color-danger'))).toBe(true)
  })

  it('支持 vertical、size="sm"/"lg"、单项 status 与 icon', async () => {
    const { unmount } = await render(
      <Steps orientation="vertical" size="sm" current={1} items={items} />,
    )
    const list = document.querySelector('[data-vl-steps]') as HTMLElement
    expect(list.dataset.orientation).toBe('vertical')
    expect(list.dataset.size).toBe('sm')
    const [first, second] = stepItems()
    expect(second?.getBoundingClientRect().top).toBeGreaterThan(
      (first?.getBoundingClientRect().top ?? 0) + 20,
    )
    await unmount()

    await render(
      <Steps
        size="lg"
        testId="lg-steps"
        current={0}
        items={[
          { title: 'User', icon: 'user', status: 'finish' },
          { title: 'Review', status: 'error' },
        ]}
      />,
    )
    const lg = page.getByTestId('lg-steps').element()
    expect(lg.getAttribute('data-size')).toBe('lg')
    const [s1, s2] = stepItems()
    expect(s1?.dataset.status).toBe('finish')
    expect(s1?.querySelector('[data-vl-step-icon] svg.lucide-user')).not.toBeNull()
    expect(s2?.dataset.status).toBe('error')
  })

  it('可点击时：Tab 逐个聚焦步骤按钮并显示焦点环，Enter / 空格切换；禁用的步骤跳过', async () => {
    const onChange = vi.fn()
    await render(
      <Steps
        current={0}
        onChange={onChange}
        items={[
          ...items.slice(0, 2),
          ...items.slice(2).map((item) => ({ ...item, disabled: true })),
        ]}
      />,
    )
    const [first, second, third] = stepItems()
    const firstBtn = first?.querySelector('button') as HTMLButtonElement
    const secondBtn = second?.querySelector('button') as HTMLButtonElement
    const thirdBtn = third?.querySelector('button') as HTMLButtonElement
    await userEvent.tab()
    expect(focused()).toBe(firstBtn)
    expectFocusRing(firstBtn, 2)
    await userEvent.tab()
    expect(focused()).toBe(secondBtn)
    await userEvent.keyboard('{Enter}')
    expect(onChange).toHaveBeenLastCalledWith(1)
    await userEvent.keyboard(' ')
    expect(onChange).toHaveBeenCalledTimes(2)
    expect(thirdBtn).toBeDisabled()
    await userEvent.tab()
    expect(third?.contains(focused())).toBe(false)
  })
})

describe('Breadcrumb', () => {
  it('导航区域有读屏名称；最后一项是当前页（aria-current），不是链接；分隔符是 Lucide 图标，零 antd 元素', async () => {
    await render(
      <Breadcrumb
        items={[
          { title: 'Projects', href: '#projects' },
          { title: 'Website redesign', href: '#website' },
          { title: 'Mockups', href: '#mockups' },
        ]}
      />,
    )
    expect(document.querySelector('.ant-breadcrumb')).toBeNull()
    const nav = page.getByRole('navigation', { name: 'Breadcrumb' }).element()
    expect(nav.querySelectorAll('a')).toHaveLength(2)
    const current = nav.querySelector('[aria-current="page"]') as HTMLElement
    expect(current.textContent).toBe('Mockups')
    expect(current.closest('a')).toBeNull()
    expect(
      nav.querySelector('[data-vl-breadcrumb-separator] svg.lucide-chevron-right'),
    ).not.toBeNull()
  })

  it('语言跟随 locale：zh-CN 时读屏名称为中文', async () => {
    await render(<Breadcrumb items={[{ title: 'A', href: '#a' }, { title: 'B' }]} />, {
      locale: 'zh-CN',
    })
    expect(page.getByRole('navigation', { name: '面包屑' }).element()).toBeDefined()
  })

  it('Tab 依次聚焦链接与按钮并显示焦点环；只有 onClick 的项是按钮，Enter 触发；当前页跳过', async () => {
    const onClick = vi.fn()
    await render(
      <Breadcrumb
        items={[
          { title: 'Projects', href: '#projects' },
          { title: 'Files', onClick },
          { title: 'Logos' },
        ]}
      />,
    )
    await userEvent.tab()
    const link = page.getByRole('link', { name: 'Projects' }).element()
    expect(focused()).toBe(link)
    expectFocusRing(link, 2)
    await userEvent.tab()
    const button = page.getByRole('button', { name: 'Files' }).element()
    expect(focused()).toBe(button)
    expectFocusRing(button, 2)
    await userEvent.keyboard('{Enter}')
    expect(onClick).toHaveBeenCalledOnce()
    await userEvent.tab()
    expect(focused()?.textContent).not.toBe('Logos')
  })

  it('带菜单的项：Enter 打开菜单，焦点进入菜单，方向键移动；Esc 关闭后焦点回到该项；最后一项带菜单仍保留 aria-current', async () => {
    const onMenuClick = vi.fn()
    await render(
      <Breadcrumb
        items={[
          {
            title: 'Design',
            menu: {
              items: [
                { key: 'design', label: 'Design' },
                { key: 'marketing', label: 'Marketing' },
              ],
              onClick: (info) => onMenuClick(info.key),
            },
          },
          {
            title: 'Logos',
            menu: {
              items: [{ key: 'logos', label: 'Logos' }],
            },
          },
        ]}
      />,
    )
    const lastTrigger = page.getByRole('button', { name: 'Logos' }).element()
    expect(lastTrigger.getAttribute('aria-current')).toBe('page')
    await userEvent.tab()
    const trigger = page.getByRole('button', { name: 'Design' }).element()
    expect(focused()).toBe(trigger)
    await userEvent.keyboard('{Enter}')
    await expect.poll(() => isOpen('[data-vl-floating="dropdown"]')).toBe(true)
    const focusedItem = () =>
      focused()?.getAttribute('role') === 'menuitem' ? focused()?.textContent : undefined
    await expect.poll(focusedItem).toBe('Design')
    await userEvent.keyboard('{ArrowDown}')
    await expect.poll(focusedItem).toBe('Marketing')
    await userEvent.keyboard('{Escape}')
    await expect.poll(() => isOpen('[data-vl-floating="dropdown"]')).toBe(false)
    await expect.poll(focused).toBe(trigger)
    // 再次打开：焦点回到菜单中（记住上次的高亮项），Enter 选择后菜单关闭，焦点回到触发元素
    await userEvent.keyboard('{Enter}')
    await expect.poll(focusedItem).toBe('Marketing')
    await userEvent.keyboard('{Enter}')
    expect(onMenuClick).toHaveBeenCalledWith('marketing')
    await expect.poll(() => isOpen('[data-vl-floating="dropdown"]')).toBe(false)
    await expect.poll(focused).toBe(trigger)
  })
})
