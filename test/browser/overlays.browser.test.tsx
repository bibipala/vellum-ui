/**
 * 弹出类组件在真实浏览器中的键盘与时序（docs/11 §6.2「键盘」「弹层」）：
 * Select / TreeSelect / DatePicker / Dropdown / Popconfirm 用键盘打开、方向键选择、Esc 关闭，
 * 关闭后焦点回到触发元素；Tooltip 延迟 500ms 出现，连续悬停时立即切换。
 */
import { useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import {
  Button,
  Cascader,
  DatePicker,
  Dropdown,
  IconButton,
  Popconfirm,
  Popover,
  Select,
  Tooltip,
  TreeSelect,
} from '../../src/index.ts'
import {
  clock,
  inAct,
  isOpen,
  page,
  parkPointer,
  render,
  settle,
  useFakeTimers,
  userEvent,
  visibleTooltips,
} from './render.tsx'

const fruits = [
  { value: 'apple', label: 'Apple' },
  { value: 'banana', label: 'Banana' },
  { value: 'cherry', label: 'Cherry' },
]

describe('受控空选择', () => {
  const options = [{ value: 'apple', label: 'Apple' }]
  const tree = [{ value: 'apple', label: 'Apple' }]
  it.each([
    {
      name: 'Select',
      field: (onChange: (value: unknown) => void) => (
        <Select
          aria-label="Choice"
          placeholder="Choose"
          value={null}
          options={options}
          onChange={onChange}
        />
      ),
      expected: 'apple',
    },
    {
      name: 'Select multiple',
      field: (onChange: (value: unknown) => void) => (
        <Select
          aria-label="Choice"
          placeholder="Choose"
          multiple
          value={null}
          options={options}
          onChange={onChange}
        />
      ),
      expected: ['apple'],
    },
    {
      name: 'TreeSelect',
      field: (onChange: (value: unknown) => void) => (
        <TreeSelect
          aria-label="Choice"
          placeholder="Choose"
          value={null}
          options={tree}
          onChange={onChange}
        />
      ),
      expected: 'apple',
    },
    {
      name: 'TreeSelect multiple',
      field: (onChange: (value: unknown) => void) => (
        <TreeSelect
          aria-label="Choice"
          placeholder="Choose"
          multiple
          value={null}
          options={tree}
          onChange={onChange}
        />
      ),
      expected: ['apple'],
    },
    {
      name: 'Cascader',
      field: (onChange: (value: unknown) => void) => (
        <Cascader
          aria-label="Choice"
          placeholder="Choose"
          value={null}
          options={options}
          onChange={onChange}
        />
      ),
      expected: ['apple'],
    },
    {
      name: 'Cascader multiple',
      field: (onChange: (value: unknown) => void) => (
        <Cascader
          aria-label="Choice"
          placeholder="Choose"
          multiple
          value={null}
          options={options}
          onChange={onChange}
        />
      ),
      expected: [['apple']],
    },
  ])('$name：value=null 拒绝内部选择并保留占位文字', async ({ field, expected }) => {
    const changed = vi.fn()
    const { container } = await render(field(changed))
    await userEvent.click(page.getByRole('combobox', { name: 'Choice' }))
    await userEvent.click(page.getByText('Apple', { exact: true }))
    expect(changed).toHaveBeenCalledWith(expected)
    expect(container.querySelector('.ant-select')?.textContent).not.toContain('Apple')
    expect(container.querySelector('.ant-select')?.textContent).toContain('Choose')
  })
})

describe('Select', () => {
  it('Tab 聚焦，方向键打开并移动高亮，Enter 选中并关闭，焦点留在选择器上', async () => {
    const onChange = vi.fn()
    await render(<Select aria-label="Fruit" options={fruits} onChange={onChange} />)
    await userEvent.tab()
    const input = page.getByRole('combobox', { name: 'Fruit' }).element()
    expect(document.activeElement).toBe(input)
    await userEvent.keyboard('{ArrowDown}')
    await expect.poll(() => isOpen('.ant-select-dropdown')).toBe(true)
    expect(input.getAttribute('aria-expanded')).toBe('true')
    const active = () => document.querySelector('.ant-select-item-option-active')?.textContent
    await expect.poll(active).toBe('Apple')
    await userEvent.keyboard('{ArrowDown}')
    await expect.poll(active).toBe('Banana')
    await userEvent.keyboard('{Enter}')
    expect(onChange).toHaveBeenCalledWith('banana')
    await expect.poll(() => isOpen('.ant-select-dropdown')).toBe(false)
    expect(document.activeElement).toBe(input)
  })

  it('allowClear：清除后 onChange 收到 null（「没有值」与 DatePicker、InputNumber 一致）', async () => {
    const onChange = vi.fn()
    await render(
      <Select
        aria-label="Fruit"
        options={fruits}
        defaultValue="apple"
        allowClear
        onChange={onChange}
      />,
    )
    await userEvent.hover(page.getByRole('combobox', { name: 'Fruit' }))
    const clear = document.querySelector('.ant-select-clear') as HTMLElement
    await userEvent.click(clear)
    expect(onChange).toHaveBeenCalledTimes(1)
    expect(onChange).toHaveBeenLastCalledWith(null)
  })

  it('Esc 关闭，不改变取值，焦点留在选择器上', async () => {
    const onChange = vi.fn()
    await render(<Select aria-label="Fruit" options={fruits} onChange={onChange} />)
    await userEvent.tab()
    await userEvent.keyboard('{ArrowDown}')
    await expect.poll(() => isOpen('.ant-select-dropdown')).toBe(true)
    await userEvent.keyboard('{ArrowDown}')
    await userEvent.keyboard('{Escape}')
    await expect.poll(() => isOpen('.ant-select-dropdown')).toBe(false)
    expect(onChange).not.toHaveBeenCalled()
    expect(document.activeElement).toBe(page.getByRole('combobox', { name: 'Fruit' }).element())
  })
})

describe('TreeSelect', () => {
  const tree = [
    {
      value: 'eng',
      label: 'Engineering',
      children: [{ value: 'frontend', label: 'Frontend' }],
    },
    { value: 'ops', label: 'Operations' },
  ]

  it('方向键打开并在节点间移动，Enter 选中并关闭；Esc 关闭；焦点始终在选择器上', async () => {
    const onChange = vi.fn()
    await render(
      <TreeSelect aria-label="Team" defaultExpandAll options={tree} onChange={onChange} />,
    )
    await userEvent.tab()
    const input = page.getByRole('combobox', { name: 'Team' }).element()
    expect(document.activeElement).toBe(input)
    await userEvent.keyboard('{ArrowDown}')
    await expect.poll(() => isOpen('.ant-tree-select-dropdown')).toBe(true)
    const active = () => document.querySelector('.ant-select-tree-treenode-active')?.textContent
    await expect.poll(active).toBe('Engineering')
    await userEvent.keyboard('{ArrowDown}')
    await expect.poll(active).toBe('Frontend')
    await userEvent.keyboard('{Enter}')
    expect(onChange).toHaveBeenCalledWith('frontend')
    await expect.poll(() => isOpen('.ant-tree-select-dropdown')).toBe(false)
    expect(document.activeElement).toBe(input)

    await userEvent.keyboard('{ArrowDown}')
    await expect.poll(() => isOpen('.ant-tree-select-dropdown')).toBe(true)
    await userEvent.keyboard('{Escape}')
    await expect.poll(() => isOpen('.ant-tree-select-dropdown')).toBe(false)
    expect(document.activeElement).toBe(input)
  })
})

describe('DatePicker', () => {
  it('Tab 聚焦后 Enter 打开面板；键入日期按 Enter 选中并关闭；Esc 关闭；焦点留在输入框上', async () => {
    const picked: string[] = []
    await render(
      <DatePicker
        aria-label="Due date"
        format="YYYY-MM-DD"
        onChange={(d) => picked.push(d ?? '')}
      />,
    )
    await userEvent.tab()
    const input = page.getByRole('textbox', { name: 'Due date' }).element()
    expect(document.activeElement).toBe(input)
    await userEvent.keyboard('{Enter}')
    await expect.poll(() => isOpen('.ant-picker-dropdown')).toBe(true)
    await userEvent.keyboard('2026-03-14')
    await userEvent.keyboard('{Enter}')
    expect(picked).toEqual(['2026-03-14'])
    await expect.poll(() => isOpen('.ant-picker-dropdown')).toBe(false)
    expect(document.activeElement).toBe(input)

    await userEvent.keyboard('{Enter}')
    await expect.poll(() => isOpen('.ant-picker-dropdown')).toBe(true)
    await userEvent.keyboard('{Escape}')
    await expect.poll(() => isOpen('.ant-picker-dropdown')).toBe(false)
    expect(document.activeElement).toBe(input)
    expect(picked).toEqual(['2026-03-14'])
  })
})

describe('Dropdown', () => {
  const menu = {
    items: [
      { key: 'edit', label: 'Edit' },
      { key: 'archive', label: 'Archive' },
      { key: 'delete', label: 'Delete', danger: true },
    ],
  }
  const focusedItem = () =>
    document.activeElement?.getAttribute('role') === 'menuitem'
      ? document.activeElement.textContent
      : undefined

  it('点击触发：Enter 打开后焦点进入菜单，方向键移动，Enter 执行并关闭，焦点回到触发按钮', async () => {
    const onClick = vi.fn()
    await render(
      <Dropdown trigger={['click']} menu={{ ...menu, onClick: (i) => onClick(i.key) }}>
        <Button>More</Button>
      </Dropdown>,
    )
    await userEvent.tab()
    const trigger = page.getByRole('button', { name: 'More' }).element()
    expect(document.activeElement).toBe(trigger)
    await userEvent.keyboard('{Enter}')
    await expect.poll(() => isOpen('[data-vl-floating="dropdown"]')).toBe(true)
    await expect.poll(focusedItem).toBe('Edit')
    await userEvent.keyboard('{ArrowDown}')
    await expect.poll(focusedItem).toBe('Archive')
    await userEvent.keyboard('{ArrowUp}')
    await expect.poll(focusedItem).toBe('Edit')
    await userEvent.keyboard('{ArrowDown}')
    await userEvent.keyboard('{Enter}')
    expect(onClick).toHaveBeenCalledWith('archive')
    await expect.poll(() => isOpen('[data-vl-floating="dropdown"]')).toBe(false)
    expect(document.activeElement).toBe(trigger)
  })

  it('Esc 关闭，焦点回到触发按钮（IconButton 作为触发元素）', async () => {
    await render(
      <Dropdown trigger={['click']} menu={menu}>
        <IconButton icon="more" label="More actions" tooltip={false} />
      </Dropdown>,
    )
    await userEvent.tab()
    const trigger = page.getByRole('button', { name: 'More actions' }).element()
    await userEvent.keyboard(' ')
    await expect.poll(focusedItem).toBe('Edit')
    await userEvent.keyboard('{Escape}')
    await expect.poll(() => isOpen('[data-vl-floating="dropdown"]')).toBe(false)
    expect(document.activeElement).toBe(trigger)
  })

  it('鼠标点开、在页面其他位置点击关闭时，焦点不被拉回触发按钮', async () => {
    await render(
      <>
        <input aria-label="Elsewhere" />
        <Dropdown trigger={['click']} menu={menu}>
          <Button>More</Button>
        </Dropdown>
      </>,
    )
    await userEvent.click(page.getByRole('button', { name: 'More' }))
    await expect.poll(() => isOpen('[data-vl-floating="dropdown"]')).toBe(true)
    const elsewhere = page.getByRole('textbox', { name: 'Elsewhere' }).element()
    await userEvent.click(elsewhere)
    await expect.poll(() => isOpen('[data-vl-floating="dropdown"]')).toBe(false)
    expect(document.activeElement).toBe(elsewhere)
  })

  it('支持 defaultOpen、testId、菜单项 onClick 与 menu.onSelect', async () => {
    const itemClick = vi.fn()
    const onSelect = vi.fn()
    await render(
      <Dropdown
        defaultOpen
        testId="dd-menu"
        trigger={['click']}
        menu={{
          items: [{ key: 'rename', label: 'Rename', onClick: itemClick }],
          onSelect,
        }}
      >
        <Button>Actions</Button>
      </Dropdown>,
      { reducedMotion: true },
    )
    expect(page.getByTestId('dd-menu').element()).toBeDefined()
    await userEvent.click(page.getByRole('menuitem', { name: 'Rename' }))
    expect(itemClick).toHaveBeenCalledOnce()
    expect(onSelect).toHaveBeenCalledWith('rename')
  })
})

describe('Popconfirm', () => {
  it('Enter 打开后焦点在「取消」上，Tab 移到「确认」，Enter 确认并关闭，焦点回到触发按钮', async () => {
    const onConfirm = vi.fn()
    await render(
      <Popconfirm title="Remove this member?" onConfirm={onConfirm}>
        <Button>Remove</Button>
      </Popconfirm>,
    )
    await userEvent.tab()
    const trigger = page.getByRole('button', { name: 'Remove' }).element()
    await userEvent.keyboard('{Enter}')
    await expect.poll(() => isOpen('[data-vl-floating="popconfirm"]')).toBe(true)
    await expect.poll(() => document.activeElement?.textContent).toBe('Cancel')
    await userEvent.tab()
    expect(document.activeElement?.textContent).toBe('OK')
    await userEvent.keyboard('{Enter}')
    expect(onConfirm).toHaveBeenCalledOnce()
    await expect.poll(() => isOpen('[data-vl-floating="popconfirm"]')).toBe(false)
    expect(document.activeElement).toBe(trigger)
  })

  it('Esc 关闭，不确认，焦点回到触发按钮', async () => {
    const onConfirm = vi.fn()
    const onCancel = vi.fn()
    await render(
      <Popconfirm title="Remove this member?" onConfirm={onConfirm} onCancel={onCancel}>
        <Button>Remove</Button>
      </Popconfirm>,
    )
    await userEvent.tab()
    const trigger = page.getByRole('button', { name: 'Remove' }).element()
    await userEvent.keyboard('{Enter}')
    await expect.poll(() => document.activeElement?.textContent).toBe('Cancel')
    await userEvent.keyboard('{Escape}')
    await expect.poll(() => isOpen('[data-vl-floating="popconfirm"]')).toBe(false)
    expect(onConfirm).not.toHaveBeenCalled()
    expect(document.activeElement).toBe(trigger)
  })

  it('支持 open / defaultOpen / onOpenChange、cancelText、placement、disabled 与 testId', async () => {
    const onOpenChange = vi.fn()
    const { unmount } = await render(
      <Popconfirm
        title="Delete item?"
        cancelText="Keep"
        placement="bottom"
        defaultOpen
        testId="pc-popup"
        onOpenChange={onOpenChange}
      >
        <Button>Delete</Button>
      </Popconfirm>,
      { reducedMotion: true },
    )
    const popup = page.getByTestId('pc-popup').element()
    expect(popup.textContent).toContain('Keep')
    await userEvent.click(page.getByRole('button', { name: 'Keep' }))
    expect(onOpenChange).toHaveBeenCalledWith(false)
    await unmount()

    const onDisabledOpen = vi.fn()
    await render(
      <Popconfirm title="Blocked?" disabled onOpenChange={onDisabledOpen}>
        <Button>Locked</Button>
      </Popconfirm>,
    )
    await userEvent.click(page.getByRole('button', { name: 'Locked' }))
    expect(isOpen('[data-vl-floating="popconfirm"]')).toBe(false)
    expect(onDisabledOpen).not.toHaveBeenCalled()
  })
})

function ControlledTooltipPopup({ kind }: { kind: 'Dropdown' | 'Popover' }) {
  const [open, setOpen] = useState(false)
  const button = <IconButton icon="settings" label="Appearance" />
  return (
    <>
      <button type="button" onClick={() => setOpen(!open)}>
        Toggle popup
      </button>
      {kind === 'Dropdown' ? (
        <Dropdown
          open={open}
          trigger={['click']}
          menu={{ items: [{ key: 'dark', label: 'Dark' }] }}
        >
          {button}
        </Dropdown>
      ) : (
        <Popover open={open} trigger="click" content={<Button>Dark</Button>}>
          {button}
        </Popover>
      )}
    </>
  )
}

describe('Tooltip', () => {
  it('悬停 500ms 后出现，不足 500ms 不出现；移开后消失', async () => {
    useFakeTimers()
    await render(
      <Tooltip title="Last synced 2 minutes ago">
        <Button>Status</Button>
      </Tooltip>,
    )
    const before = clock()
    await userEvent.hover(page.getByRole('button', { name: 'Status' }))
    const after = clock()
    await before.to(450)
    expect(visibleTooltips()).toEqual([])
    await after.to(550)
    expect(visibleTooltips()).toEqual(['Last synced 2 minutes ago'])
    await parkPointer()
    await settle(300)
    await expect.poll(visibleTooltips).toEqual([])
  })

  it('连续悬停：一个提示打开后移到相邻元素，新提示立即出现；停一会儿再悬停又恢复延迟', async () => {
    useFakeTimers()
    // 延迟设为 3 秒：相邻提示在远不到 3 秒时就出现，只可能来自「连续悬停立即切换」，与交互耗时无关
    await render(
      <>
        <Tooltip title="Bold" mouseEnterDelay={3}>
          <Button>B</Button>
        </Tooltip>
        <Tooltip title="Italic" mouseEnterDelay={3}>
          <Button>I</Button>
        </Tooltip>
        <Tooltip title="Underline" mouseEnterDelay={3}>
          <Button>U</Button>
        </Tooltip>
      </>,
    )
    await userEvent.hover(page.getByRole('button', { name: 'B' }))
    await clock().to(3050)
    expect(visibleTooltips()).toEqual(['Bold'])
    const switching = clock()
    await userEvent.hover(page.getByRole('button', { name: 'I' }))
    await settle()
    expect(visibleTooltips()).toContain('Italic')
    await userEvent.hover(page.getByRole('button', { name: 'U' }))
    await settle()
    expect(visibleTooltips()).toContain('Underline')
    expect(switching.elapsed()).toBeLessThan(3000)
    // 上一个提示立即让位，不等它自己的离开延迟
    await expect.poll(visibleTooltips).toEqual(['Underline'])
    // 离开后过一段时间，提示不再「热」：下一次悬停重新等待延迟
    await parkPointer()
    await settle(1500)
    await expect.poll(visibleTooltips).toEqual([])
    const before = clock()
    await userEvent.hover(page.getByRole('button', { name: 'B' }))
    const after = clock()
    await before.to(2900)
    expect(visibleTooltips()).toEqual([])
    await after.to(3050)
    expect(visibleTooltips()).toEqual(['Bold'])
  })

  it('键盘聚焦时立即出现，失焦或 Esc 时消失；鼠标点击（非键盘焦点）不立即弹出', async () => {
    useFakeTimers()
    await render(
      <>
        <input aria-label="Before" />
        <Tooltip title="Sync now">
          <Button>Sync</Button>
        </Tooltip>
      </>,
    )
    await userEvent.click(page.getByRole('textbox', { name: 'Before' }))
    await userEvent.tab()
    await settle()
    expect(visibleTooltips()).toEqual(['Sync now'])
    await userEvent.keyboard('{Escape}')
    await settle(300)
    await expect.poll(visibleTooltips).toEqual([])
    await userEvent.tab({ shift: true })
    await settle(300)
    await expect.poll(visibleTooltips).toEqual([])

    // 鼠标点击：按钮获得焦点但不是键盘焦点，提示仍按悬停延迟出现
    const before = clock()
    await userEvent.click(page.getByRole('button', { name: 'Sync' }))
    await before.to(400)
    expect(visibleTooltips()).toEqual([])
    await expect.poll(visibleTooltips).toEqual(['Sync now'])
  })
  it.each(['Dropdown', 'Popover'] as const)(
    '%s 共用触发按钮：菜单打开时关闭悬停提示并阻止它再次盖住操作',
    async (kind) => {
      const action = vi.fn()
      const button = <IconButton icon="settings" label="Appearance" />
      await render(
        kind === 'Dropdown' ? (
          <Dropdown
            trigger={['click']}
            placement="bottomRight"
            menu={{ items: [{ key: 'dark', label: 'Dark' }], onClick: action }}
          >
            {button}
          </Dropdown>
        ) : (
          <Popover trigger="click" content={<Button onClick={action}>Dark</Button>}>
            {button}
          </Popover>
        ),
      )
      const trigger = page.getByRole('button', { name: 'Appearance' })
      await userEvent.hover(trigger)
      await expect.poll(visibleTooltips).toEqual(['Appearance'])
      await userEvent.click(trigger)
      const operation = page.getByRole(kind === 'Dropdown' ? 'menuitem' : 'button', {
        name: 'Dark',
      })
      await expect.element(operation).toBeVisible()
      await expect.poll(visibleTooltips).toEqual([])
      await parkPointer()
      useFakeTimers()
      await userEvent.hover(trigger)
      // 保持菜单打开，再次悬停超过提示延迟：不能被未取消的计时器重新打开。
      await settle(1000)
      expect(visibleTooltips()).toEqual([])
      vi.useRealTimers()
      await userEvent.click(operation)
      expect(action).toHaveBeenCalledOnce()
    },
  )

  it.each(['Dropdown', 'Popover'] as const)(
    '%s：受控打开时取消待显示的提示，关闭后可再次悬停显示',
    async (kind) => {
      await render(<ControlledTooltipPopup kind={kind} />)
      useFakeTimers()
      await userEvent.hover(page.getByRole('button', { name: 'Appearance' }))
      // 原生事件打开受控弹层，不移动指针，让悬停的延迟计时器仍有机会执行。
      const toggle = page.getByRole('button', { name: 'Toggle popup' }).element() as HTMLElement
      await inAct(() => toggle.click())
      await settle(1000)
      await expect.poll(visibleTooltips).toEqual([])
      await inAct(() => toggle.click())
      await settle()
      await parkPointer()
      await userEvent.hover(page.getByRole('button', { name: 'Appearance' }))
      await settle(1000)
      expect(visibleTooltips()).toEqual(['Appearance'])
    },
  )

  it('支持受控 open / defaultOpen / onOpenChange 与 testId', async () => {
    const onOpenChange = vi.fn()
    const { rerender } = await render(
      <Tooltip title="Controlled tip" open onOpenChange={onOpenChange} testId="tip-pop">
        <Button>Info</Button>
      </Tooltip>,
      { reducedMotion: true },
    )
    expect(page.getByTestId('tip-pop').element().textContent).toBe('Controlled tip')
    await userEvent.keyboard('{Escape}')
    expect(onOpenChange).toHaveBeenCalledWith(false)
    await rerender(
      <Tooltip title="Controlled tip" open={false} onOpenChange={onOpenChange} testId="tip-pop">
        <Button>Info</Button>
      </Tooltip>,
    )
    expect(document.querySelector('[data-testid="tip-pop"]')).toBeNull()
  })
})
