/**
 * 输入类组件在真实浏览器中的交互（docs/11 §6.2）：聚焦时强调色细边与光环、Input.Search 的回车与输入法组字、
 * 清空、等宽数字、数字输入的方向键步进。
 */
import { createRef } from 'react'
import { describe, expect, it, vi } from 'vitest'
import {
  DatePicker,
  Input,
  InputNumber,
  type InputNumberRef,
  Select,
  type TextAreaRef,
  TreeSelect,
} from '../../src/index.ts'
import { css, page, render, rgba, sameColor, token, userEvent } from './render.tsx'

/** 输入框的外框：有前后缀（Search、Password、InputNumber）时是外层包裹，否则是 input 自身。 */
const frameOf = (el: Element) =>
  el.closest('.ant-input-affix-wrapper, .ant-input-number') ?? (el as HTMLElement)

/**
 * 聚焦前（填充式的「凹槽」）：不描边、底色为 fill-field 令牌、只有上沿的内阴影；聚焦后：强调色细边 + 3px 光环（halo 令牌）。
 * 默认用鼠标点击聚焦；选择器、日期等内部输入框不可点击的，传入 `focus` 改用键盘聚焦。
 */
async function expectFocusHalo(
  field: HTMLElement,
  frame: Element = frameOf(field),
  focus: () => Promise<void> = () => userEvent.click(field),
) {
  const before = css(frame)
  expect(rgba(before.borderTopColor)[3], '静止时不描边').toBe(0)
  expect(sameColor(before.backgroundColor, token('color-fill-field')), '静止时为凹槽底色').toBe(
    true,
  )
  expect(before.boxShadow, '静止时只有内阴影，没有光环').toMatch(/inset$/)
  await focus()
  expect(document.activeElement).toBe(field)
  await expect.poll(() => sameColor(css(frame).borderTopColor, token('color-accent'))).toBe(true)
  await expect.poll(() => css(frame).boxShadow).toMatch(/0px 0px 0px 3px$/)
  const halo = css(frame).boxShadow.replace(/\s*0px 0px 0px 3px$/, '')
  expect(sameColor(halo, token('color-focus-halo'))).toBe(true)
  // 光环替代焦点轮廓，不再叠加 outline
  expect(css(field).outlineStyle).toBe('none')
}

describe('Input', () => {
  it('聚焦时出现强调色细边与光环', async () => {
    await render(<Input aria-label="Name" />)
    await expectFocusHalo(page.getByRole('textbox', { name: 'Name' }).element() as HTMLElement)
  })

  it('numeric 时使用等宽数字，默认不用', async () => {
    await render(
      <>
        <Input aria-label="Amount" numeric defaultValue="1,280.50" />
        <Input aria-label="Amount with suffix" numeric suffix="CNY" defaultValue="99.00" />
        <Input aria-label="Plain" defaultValue="1,280.50" />
      </>,
    )
    const numeric = (name: string) =>
      css(page.getByRole('textbox', { name, exact: true }).element()).fontVariantNumeric
    expect(numeric('Amount')).toBe('tabular-nums')
    expect(numeric('Amount with suffix')).toBe('tabular-nums')
    expect(numeric('Plain')).toBe('normal')
  })
})

describe('Input.Search', () => {
  it('聚焦时外框出现强调色细边与光环', async () => {
    await render(<Input.Search aria-label="Search" />)
    await expectFocusHalo(page.getByRole('searchbox', { name: 'Search' }).element() as HTMLElement)
  })

  it('回车以当前文字触发 onSearch（source: input）', async () => {
    const onSearch = vi.fn()
    await render(<Input.Search aria-label="Search" onSearch={onSearch} />)
    await userEvent.click(page.getByRole('searchbox', { name: 'Search' }))
    await userEvent.keyboard('quarterly report')
    await userEvent.keyboard('{Enter}')
    expect(onSearch).toHaveBeenCalledOnce()
    expect(onSearch.mock.calls[0]?.[0]).toBe('quarterly report')
    expect(onSearch.mock.calls[0]?.[1]).toEqual({ source: 'input' })
  })

  it('输入法组字时的回车不触发；组字结束后的回车触发', async () => {
    const onSearch = vi.fn()
    await render(<Input.Search aria-label="Search" onSearch={onSearch} />)
    const box = page.getByRole('searchbox', { name: 'Search' }).element() as HTMLInputElement
    await userEvent.click(box)
    box.dispatchEvent(new CompositionEvent('compositionstart', { bubbles: true, data: '' }))
    await userEvent.keyboard('lin')
    await userEvent.keyboard('{Enter}')
    expect(onSearch).not.toHaveBeenCalled()
    box.dispatchEvent(new CompositionEvent('compositionend', { bubbles: true, data: 'lin' }))
    await userEvent.keyboard('{Enter}')
    expect(onSearch).toHaveBeenCalledOnce()
    expect(onSearch.mock.calls[0]?.[0]).toBe('lin')
  })

  it('点清除按钮：以空字符串触发 onSearch（source: clear），输入框清空并保持焦点', async () => {
    const onSearch = vi.fn()
    await render(
      <Input.Search aria-label="Search" allowClear defaultValue="atlas" onSearch={onSearch} />,
    )
    const box = page.getByRole('searchbox', { name: 'Search' }).element() as HTMLInputElement
    const clear = box.closest('.ant-input-affix-wrapper')?.querySelector('.ant-input-clear-icon')
    expect(clear).toBeTruthy()
    await userEvent.click(clear as Element)
    expect(onSearch).toHaveBeenCalledOnce()
    expect(onSearch.mock.calls[0]?.[0]).toBe('')
    expect(onSearch.mock.calls[0]?.[1]).toEqual({ source: 'clear' })
    expect(box.value).toBe('')
    expect(document.activeElement).toBe(box)
  })

  it('loading 时回车不重复触发，搜索图标换成转动的加载指示', async () => {
    const onSearch = vi.fn()
    await render(<Input.Search aria-label="Search" loading onSearch={onSearch} />)
    const box = page.getByRole('searchbox', { name: 'Search' }).element()
    await userEvent.click(box)
    await userEvent.keyboard('x{Enter}')
    expect(onSearch).not.toHaveBeenCalled()
    const spinner = box.closest('.ant-input-affix-wrapper')?.querySelector('.lucide-loader-circle')
    expect(spinner).toBeTruthy()
    expect(css(spinner?.parentElement as Element).animationIterationCount).toBe('infinite')
  })
})

describe('Input.TextArea 与 Input.Password', () => {
  it('TextArea 聚焦时出现强调色细边与光环', async () => {
    await render(<Input.TextArea aria-label="Notes" />)
    await expectFocusHalo(page.getByRole('textbox', { name: 'Notes' }).element() as HTMLElement)
  })

  it('TextArea 支持 size、onPressEnter 与 ref.select()', async () => {
    const ref = createRef<TextAreaRef>()
    const onPressEnter = vi.fn()
    await render(
      <Input.TextArea
        ref={ref}
        aria-label="Summary"
        size="sm"
        defaultValue="Hello world"
        onPressEnter={onPressEnter}
      />,
    )
    const area = page.getByRole('textbox', { name: 'Summary' }).element() as HTMLTextAreaElement
    expect(area.classList.contains('ant-input-sm')).toBe(true)
    expect(ref.current?.textarea).toBe(area)
    ref.current?.focus()
    ref.current?.select()
    expect(area.selectionStart).toBe(0)
    expect(area.selectionEnd).toBe('Hello world'.length)
    await userEvent.keyboard('{Enter}')
    expect(onPressEnter).toHaveBeenCalledOnce()
  })

  it('Password 聚焦时外框出现光环；点眼睛图标切换明文；支持 prefix', async () => {
    await render(
      <Input.Password
        aria-label="Password"
        prefix={<span data-testid="pw-prefix">#</span>}
        defaultValue="s3cret"
      />,
    )
    const box = page.getByLabelText('Password').element() as HTMLInputElement
    expect(page.getByTestId('pw-prefix').element().textContent).toBe('#')
    await expectFocusHalo(box)
    expect(box.type).toBe('password')
    const eye = box.closest('.ant-input-affix-wrapper')?.querySelector('.ant-input-password-icon')
    await userEvent.click(eye as Element)
    expect(box.type).toBe('text')
  })
})

describe('InputNumber', () => {
  it('等宽数字；聚焦时外框出现光环；↑ / ↓ 按步长增减', async () => {
    const onChange = vi.fn()
    await render(<InputNumber aria-label="Days" defaultValue={7} step={1} onChange={onChange} />)
    const box = page.getByRole('spinbutton', { name: 'Days' }).element() as HTMLInputElement
    expect(css(box).fontVariantNumeric).toBe('tabular-nums')
    await expectFocusHalo(box)
    await userEvent.keyboard('{ArrowUp}')
    expect(box.value).toBe('8')
    await userEvent.keyboard('{ArrowDown}{ArrowDown}')
    expect(box.value).toBe('6')
    expect(onChange).toHaveBeenLastCalledWith(6)
  })

  it('decimal：以十进制字符串传递精确值（不经过浮点）', async () => {
    const onChange = vi.fn()
    await render(
      <InputNumber
        aria-label="Amount"
        decimal
        step="0.01"
        defaultValue="0.10"
        onChange={onChange}
      />,
    )
    const box = page.getByRole('spinbutton', { name: 'Amount' }).element() as HTMLInputElement
    await userEvent.click(box)
    await userEvent.keyboard('{ArrowUp}{ArrowUp}')
    expect(onChange).toHaveBeenLastCalledWith('0.12')
  })

  it('支持 variant、prefix、allowClear、onPressEnter 与 ref.input / ref.select()', async () => {
    const ref = createRef<InputNumberRef>()
    const onPressEnter = vi.fn()
    const onChange = vi.fn()
    await render(
      <InputNumber
        ref={ref}
        aria-label="Budget"
        variant="outlined"
        prefix="$"
        allowClear
        defaultValue={250}
        onChange={onChange}
        onPressEnter={onPressEnter}
      />,
    )
    const box = page.getByRole('spinbutton', { name: 'Budget' }).element() as HTMLInputElement
    const root = box.closest('.ant-input-number') as HTMLElement
    expect(root.classList.contains('ant-input-number-outlined')).toBe(true)
    expect(root.querySelector('.ant-input-number-prefix')?.textContent).toBe('$')
    expect(ref.current?.input).toBe(box)
    ref.current?.focus()
    ref.current?.select()
    expect(box.selectionStart).toBe(0)
    expect(box.selectionEnd).toBe('250'.length)
    await userEvent.keyboard('{Enter}')
    expect(onPressEnter).toHaveBeenCalledOnce()
    await userEvent.click(page.getByRole('button', { name: 'Clear' }))
    expect(onChange).toHaveBeenLastCalledWith(null)
  })
})

describe('Select / TreeSelect / DatePicker 的焦点外观与搜索筛选', () => {
  it('键盘聚焦时外框出现强调色细边与光环；错误状态保持危险色描边，光环也是危险色', async () => {
    await render(
      <>
        <Select aria-label="Fruit" options={[{ value: 'a', label: 'Apple' }]} />
        <TreeSelect aria-label="Team" options={[{ value: 'eng', label: 'Engineering' }]} />
        <DatePicker aria-label="Due date" />
        <Input aria-label="Invalid" status="error" />
      </>,
    )
    const tab = () => userEvent.tab()
    const select = page.getByRole('combobox', { name: 'Fruit' }).element() as HTMLElement
    await expectFocusHalo(select, select.closest('.ant-select') as Element, tab)
    const tree = page.getByRole('combobox', { name: 'Team' }).element() as HTMLElement
    await expectFocusHalo(tree, tree.closest('.ant-select') as Element, tab)
    const date = page.getByRole('textbox', { name: 'Due date' }).element() as HTMLElement
    await expectFocusHalo(date, date.closest('.ant-picker') as Element, tab)
    await userEvent.keyboard('{Escape}')
    const invalid = page.getByRole('textbox', { name: 'Invalid' }).element() as HTMLElement
    await userEvent.click(invalid)
    await expect.poll(() => css(invalid).boxShadow).toMatch(/0px 0px 0px 3px$/)
    const halo = css(invalid).boxShadow.replace(/\s*0px 0px 0px 3px$/, '')
    // 光环取危险色（与描边同色相），不是强调色的焦点光环
    expect(sameColor(halo, token('color-focus-halo'))).toBe(false)
    const [r, g, b] = rgba(halo)
    expect(r).toBeGreaterThan(g)
    expect(r).toBeGreaterThan(b)
    // 填充式：静止时不描边，聚焦后过渡为危险色细边
    await expect
      .poll(() => sameColor(css(invalid).borderTopColor, token('color-danger')))
      .toBe(true)
  })

  it('Select：默认 showSearch 支持 JSX label 文本提取；支持 onSearch、notFoundContent 与 maxTagCount', async () => {
    const onSearch = vi.fn()
    await render(
      <Select
        aria-label="Status"
        multiple
        showSearch
        maxTagCount={1}
        defaultValue={['active', 'paused']}
        onSearch={onSearch}
        notFoundContent={<span data-testid="empty-select">No statuses</span>}
        options={[
          {
            value: 'active',
            label: (
              <span>
                <b>Act</b>ive
              </span>
            ),
          },
          { value: 'paused', label: <span>Paused</span> },
        ]}
      />,
    )
    expect(document.querySelector('.ant-select')?.textContent).toContain('+ 1 ...')
    const combo = page.getByRole('combobox', { name: 'Status' })
    await userEvent.click(combo)
    await userEvent.keyboard('active')
    expect(onSearch).toHaveBeenLastCalledWith('active')
    await expect
      .poll(() =>
        [...document.querySelectorAll('.ant-select-item-option')].map((el) => el.textContent),
      )
      .toEqual(['Active'])
    await userEvent.keyboard('zzz')
    await expect.element(page.getByTestId('empty-select')).toBeInTheDocument()
  })

  it('TreeSelect：搜索后第一个匹配项获得键盘焦点，回车选中（文字与 JSX label 都可以）', async () => {
    const onText = vi.fn()
    const onJsx = vi.fn()
    await render(
      <>
        <TreeSelect
          aria-label="Text Tree"
          showSearch
          defaultExpandAll
          onChange={onText}
          options={[
            {
              value: 'org',
              label: 'Northwind',
              children: [
                { value: 'design', label: 'Design Systems' },
                { value: 'eng', label: 'Engineering' },
              ],
            },
          ]}
        />
        <TreeSelect
          aria-label="Jsx Tree"
          showSearch
          defaultExpandAll
          onChange={onJsx}
          options={[
            {
              value: 'org',
              label: <span>Northwind</span>,
              children: [{ value: 'eng', label: <span>Engineering</span> }],
            },
          ]}
        />
      </>,
    )
    await userEvent.click(
      page.getByRole('combobox', { name: 'Text Tree' }).element().closest('.ant-select') as Element,
    )
    await userEvent.keyboard('engin')
    await expect
      .poll(() => document.querySelector('.ant-select-tree-treenode-active')?.textContent)
      .toBe('Engineering')
    await userEvent.keyboard('{Enter}')
    expect(onText).toHaveBeenLastCalledWith('eng')

    await userEvent.click(
      page.getByRole('combobox', { name: 'Jsx Tree' }).element().closest('.ant-select') as Element,
    )
    await userEvent.keyboard('engin')
    await expect
      .poll(() =>
        [...document.querySelectorAll('.ant-select-tree-treenode-active')].map(
          (el) => el.textContent,
        ),
      )
      .toContain('Engineering')
    await userEvent.keyboard('{Enter}')
    expect(onJsx).toHaveBeenLastCalledWith('eng')
  })

  it('TreeSelect：自定义 filterOption 与远程搜索时，回车同样选中第一个匹配项；匹配的节点不另加强调色粗体', async () => {
    const onCode = vi.fn()
    const onRemote = vi.fn()
    await render(
      <>
        <TreeSelect
          aria-label="Code Tree"
          showSearch
          defaultExpandAll
          onChange={onCode}
          // 按编号筛选：显示的节点与标签文字无关
          filterOption={(input, option) =>
            String(option.value).toLowerCase().includes(input.toLowerCase())
          }
          options={[
            {
              value: 'ORG-1',
              label: 'Northwind',
              children: [
                { value: 'DS-7', label: 'Design Systems' },
                { value: 'ENG-42', label: 'Engineering' },
              ],
            },
          ]}
        />
        <TreeSelect
          aria-label="Remote Tree"
          showSearch
          filterOption={false}
          onChange={onRemote}
          options={[
            { value: 'alpha', label: 'Alpha' },
            { value: 'beta', label: 'Beta' },
          ]}
        />
      </>,
    )
    await userEvent.click(
      page.getByRole('combobox', { name: 'Code Tree' }).element().closest('.ant-select') as Element,
    )
    await userEvent.keyboard('42')
    await expect
      .poll(() => document.querySelector('.ant-select-tree-treenode-active')?.textContent)
      .toBe('Engineering')
    // 匹配的节点与它的父节点字重相同：antd 的 filter-node 强调样式已去掉
    const titleOf = (text: string) =>
      [...document.querySelectorAll('.ant-select-tree-title')].find(
        (el) => el.textContent === text,
      ) as Element
    expect(css(titleOf('Engineering')).fontWeight).toBe(css(titleOf('Northwind')).fontWeight)
    expect(sameColor(css(titleOf('Engineering')).color, token('color-accent'))).toBe(false)
    await userEvent.keyboard('{Enter}')
    expect(onCode).toHaveBeenLastCalledWith('ENG-42')

    // 远程搜索（不在本地筛选）：服务端返回的第一项获得键盘焦点，标签不必包含输入的文字
    await userEvent.click(
      page
        .getByRole('combobox', { name: 'Remote Tree' })
        .element()
        .closest('.ant-select') as Element,
    )
    await userEvent.keyboard('q')
    await expect
      .poll(() =>
        [...document.querySelectorAll('.ant-select-tree-treenode-active')].map(
          (el) => el.textContent,
        ),
      )
      .toContain('Alpha')
    await userEvent.keyboard('{Enter}')
    expect(onRemote).toHaveBeenLastCalledWith('alpha')
  })

  it('TreeSelect：使用 label 字段；默认 showSearch 支持 JSX label，自定义 filterOption 收到 TreeSelectOption', async () => {
    const onSearch = vi.fn()
    const seenLabels: string[] = []
    await render(
      <>
        <TreeSelect
          aria-label="JSX Tree"
          showSearch
          defaultExpandAll
          onSearch={onSearch}
          notFoundContent={<span data-testid="empty-tree">No teams</span>}
          options={[
            {
              value: 'product',
              label: <span>Product</span>,
              children: [
                { value: 'design', label: <span>Design Systems</span> },
                { value: 'dev', label: <span>Engineering</span> },
              ],
            },
          ]}
        />
        <TreeSelect
          aria-label="Custom Filter Tree"
          showSearch
          defaultExpandAll
          filterOption={(input, option) => {
            if (typeof option.label === 'string') seenLabels.push(option.label)
            return String(option.value).includes(input.toLowerCase())
          }}
          options={[
            { value: 'alpha-1', label: 'First Team' },
            { value: 'beta-2', label: 'Second Team' },
          ]}
        />
      </>,
    )
    await userEvent.click(
      page.getByRole('combobox', { name: 'JSX Tree' }).element().closest('.ant-select') as Element,
    )
    await userEvent.keyboard('systems')
    expect(onSearch).toHaveBeenLastCalledWith('systems')
    await expect
      .poll(() =>
        [...document.querySelectorAll('.ant-select-tree-title')].map((el) => el.textContent),
      )
      .toEqual(['Product', 'Design Systems'])
    await userEvent.keyboard('zzz')
    await expect.element(page.getByTestId('empty-tree')).toBeInTheDocument()
    await userEvent.keyboard('{Escape}')

    await userEvent.click(
      page
        .getByRole('combobox', { name: 'Custom Filter Tree' })
        .element()
        .closest('.ant-select') as Element,
    )
    await userEvent.keyboard('beta')
    await expect
      .poll(() =>
        [...document.querySelectorAll('.ant-select-tree-title')].map((el) => el.textContent),
      )
      .toEqual(['Second Team'])
    expect(seenLabels).toContain('Second Team')
  })
})
