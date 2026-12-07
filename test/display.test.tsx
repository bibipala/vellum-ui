import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'

// 展示与导航组件：Divider、Timeline、Descriptions、Alert、Skeleton、Tabs、Steps、Breadcrumb 均为原生标记，
// 这里检查服务端渲染的结构与语义；Tree 仍以 antd 为内部实现，替换 AntTree 检查属性换算。交互见 test/browser。
const received = vi.hoisted(() => ({
  tree: [] as unknown[],
}))
vi.mock('antd', async (importOriginal) => {
  const actual = await importOriginal<typeof import('antd')>()
  const record = (list: unknown[]) => (props: object) => {
    list.push(props)
    return null
  }
  return {
    ...actual,
    Tree: record(received.tree),
  }
})

const {
  Alert,
  Breadcrumb,
  Descriptions,
  Divider,
  Pagination,
  Skeleton,
  Steps,
  Tabs,
  Timeline,
  Tree,
} = await import('../src/index.ts')

type AntDropInfo = {
  dragNode: { key: string }
  node: { key: string; pos: string }
  dropPosition: number
  dropToGap: boolean
}
type AntTreeProps = Record<string, unknown> & {
  treeData: { key: string; children?: unknown[] }[]
  onExpand?: (keys: (string | number)[]) => void
  onDrop?: (info: AntDropInfo) => void
}

describe('Tree', () => {
  const treeData = [
    {
      key: 'eng',
      title: 'Engineering',
      sort: 1,
      children: [
        { key: 'fe', title: 'Frontend', sort: 1 },
        { key: 'be', title: 'Backend', sort: 2 },
      ],
    },
    { key: 'ops', title: 'Operations', sort: 2 },
  ]

  it('没给出的受控 key 不传给 antd（rc-tree 按属性是否存在判断受控），节点只带列出的字段', () => {
    received.tree.length = 0
    renderToStaticMarkup(
      <Tree items={treeData} defaultExpandedKeys={['eng']} defaultSelectedKeys={['fe']} />,
    )
    const props = received.tree.at(-1) as AntTreeProps
    for (const name of ['expandedKeys', 'selectedKeys', 'checkedKeys', 'defaultCheckedKeys'])
      expect(Object.hasOwn(props, name), name).toBe(false)
    expect(props.defaultExpandedKeys).toEqual(['eng'])
    expect(props.defaultSelectedKeys).toEqual(['fe'])
    expect(props.treeData[0]).toEqual({
      key: 'eng',
      title: 'Engineering',
      disabled: undefined,
      children: [
        { key: 'fe', title: 'Frontend', disabled: undefined, children: undefined },
        { key: 'be', title: 'Backend', disabled: undefined, children: undefined },
      ],
    })
    // 拖动不显示 antd 的手柄图标
    expect(props.draggable).toBe(false)
  })

  it('回调收到字符串 key；onDrop 收到原来的节点对象与位置（之前、之内、之后）', () => {
    received.tree.length = 0
    const onExpand = vi.fn()
    const onDrop = vi.fn()
    renderToStaticMarkup(
      <Tree items={treeData} draggable onExpand={onExpand} onDrop={onDrop} testId="tree" />,
    )
    const props = received.tree.at(-1) as AntTreeProps
    expect(props.draggable).toEqual({ icon: false })
    expect(props['data-testid']).toBe('tree')
    props.onExpand?.(['eng', 3])
    expect(onExpand).toHaveBeenCalledWith(['eng', '3'])
    // 目标 be 在同级中的序号是 1（pos 0-0-1）：dropPosition 0 = 之前，2 = 之后；不在缝隙中 = 之内
    const drop = (dropPosition: number, dropToGap: boolean) =>
      props.onDrop?.({
        dragNode: { key: 'ops' },
        node: { key: 'be', pos: '0-0-1' },
        dropPosition,
        dropToGap,
      })
    drop(0, true)
    drop(1, false)
    drop(2, true)
    const ops = treeData[1]
    const be = treeData[0]?.children?.[1]
    expect(onDrop.mock.calls.map(([info]) => info)).toEqual([
      { node: ops, target: be, position: 'before' },
      { node: ops, target: be, position: 'inside' },
      { node: ops, target: be, position: 'after' },
    ])
    // 原来的对象（带调用方自己的字段），不是副本
    expect(onDrop.mock.calls[0]?.[0].node).toBe(ops)
  })
})

describe('Alert', () => {
  it('原生标记：danger / warning 用 role="alert"，info / success 用 role="status"，可关闭带按钮', () => {
    const danger = renderToStaticMarkup(
      <Alert tone="danger" title="Failed" description="Try again" showIcon closable />,
    )
    expect(danger).toContain('role="alert"')
    expect(danger).toContain('data-tone="danger"')
    expect(danger).toContain('lucide-circle-alert')
    expect(danger).toContain('Try again')
    expect(danger).toMatch(/<button type="button"[^>]*aria-label="Close"/)
    expect(danger).not.toContain('ant-')

    const warning = renderToStaticMarkup(<Alert tone="warning" title="Quota low" showIcon />)
    expect(warning).toContain('role="alert"')
    expect(warning).toContain('lucide-triangle-alert')

    const info = renderToStaticMarkup(<Alert title="Note" />)
    expect(info).toContain('role="status"')
    expect(info).toContain('data-tone="info"')
    expect(info).not.toContain('<button')
    expect(info).not.toContain('ant-')

    const success = renderToStaticMarkup(<Alert tone="success" title="Saved" showIcon />)
    expect(success).toContain('role="status"')
    expect(success).toContain('lucide-circle-check')

    const withAction = renderToStaticMarkup(
      <Alert
        title="Sync paused"
        action={<button type="button">Resume</button>}
        testId="sync-alert"
      />,
    )
    expect(withAction).toContain('data-testid="sync-alert"')
    expect(withAction).toContain('>Resume</button>')
  })
})

describe('Skeleton', () => {
  it('原生骨架占位：支持 avatar、title、paragraph 宽度与 loading={false} 直接渲染内容', () => {
    const html = renderToStaticMarkup(
      <Skeleton
        active
        avatar
        title={{ width: '40%' }}
        paragraph={{ rows: 3, width: '70%' }}
        testId="sk"
      />,
    )
    expect(html).toContain('data-testid="sk"')
    expect(html).toContain('data-vl-skeleton=""')
    expect(html).toContain('data-active="true"')
    expect(html).toContain('data-vl-skeleton-avatar=""')
    expect(html).toContain('style="width:40%"')
    expect(html.match(/<li /g)).toHaveLength(3)
    expect(html).toContain('style="width:70%"')
    expect(html).not.toContain('ant-')

    const loaded = renderToStaticMarkup(
      <Skeleton loading={false}>
        <p>Ready</p>
      </Skeleton>,
    )
    expect(loaded).toBe('<p>Ready</p>')
  })
})

describe('Tabs', () => {
  it('原生 WAI-ARIA 标签页：tablist、tab 与 tabpanel 互相引用，默认选中第一项', () => {
    const html = renderToStaticMarkup(
      <Tabs
        items={[
          { key: 'a', label: 'Overview', children: 'Overview panel' },
          { key: 'b', label: 'Members', children: 'Members panel' },
        ]}
      />,
    )
    expect(html).toContain('role="tablist"')
    expect(html).toContain('role="tab"')
    expect(html).toContain('aria-selected="true"')
    expect(html).toContain('aria-selected="false"')
    expect(html).toContain('role="tabpanel"')
    expect(html).toContain('Overview panel')
    expect(html).not.toContain('Members panel')
    expect(html).not.toContain('ant-')

    const rich = renderToStaticMarkup(
      <Tabs
        testId="rich-tabs"
        extra={<button type="button">Add</button>}
        items={[
          { key: 'a', label: 'Overview', icon: 'home', children: 'A' },
          { key: 'b', label: 'Locked', disabled: true, children: 'B' },
        ]}
      />,
    )
    expect(rich).toContain('data-testid="rich-tabs"')
    expect(rich).toContain('>Add</button>')
    expect(rich).toContain('disabled=""')
    expect(rich).toContain('<svg')
  })
})

describe('Timeline', () => {
  it('原生有序列表：每个事件一个 li，tone 默认 accent，key 默认取位置', () => {
    const html = renderToStaticMarkup(
      <Timeline
        testId="tl"
        items={[
          { content: 'a' },
          { content: 'b', tone: 'neutral' },
          { content: 'c', tone: 'danger', key: 'last' },
        ]}
      />,
    )
    expect(html).toMatch(/^<ol class="[^"]+" data-testid="tl">/)
    expect(html).not.toContain('ant-')
    expect([...html.matchAll(/<li [^>]*data-tone="(\w+)"/g)].map((m) => m[1])).toEqual([
      'accent',
      'neutral',
      'danger',
    ])
    expect([...html.matchAll(/<div class="[^"]+">(\w)<\/div>/g)].map((m) => m[1])).toEqual([
      'a',
      'b',
      'c',
    ])
  })
})

describe('Divider', () => {
  it('没有文字时是 hr；带文字时是以文字为名称的 separator（子元素对读屏是表现性的）', () => {
    expect(renderToStaticMarkup(<Divider />)).toMatch(/^<hr class="[^"]+"\/>$/)
    for (const empty of [null, false, ''])
      expect(renderToStaticMarkup(<Divider>{empty}</Divider>)).toMatch(/^<hr /)
    const html = renderToStaticMarkup(<Divider plain>November 4</Divider>)
    const labelledBy = html.match(/aria-labelledby="([^"]+)"/)?.[1]
    expect(html).toMatch(/^<div role="separator"/)
    expect(html).toContain('data-plain=""')
    expect(labelledBy).toBeTruthy()
    expect(html).toContain(`<span id="${labelledBy}" class="`)
    expect(html).toContain('>November 4</span>')
    expect(renderToStaticMarkup(<Divider>Today</Divider>)).not.toContain('data-plain')
    const vertical = renderToStaticMarkup(<Divider orientation="vertical" testId="vdiv" />)
    expect(vertical).toContain('role="separator"')
    expect(vertical).toContain('aria-orientation="vertical"')
    expect(vertical).toContain('data-orientation="vertical"')
    expect(vertical).toContain('data-testid="vdiv"')
  })
})

describe('Descriptions', () => {
  const items = [
    { key: 'a', label: 'Name', children: 'Alex Morgan' },
    { key: 'b', label: 'Team', children: 'Design' },
    { label: 'Status', children: 'Active' },
  ]

  it('原生描述列表：每个字段一组 dt / dd，包在 div 中', () => {
    const html = renderToStaticMarkup(<Descriptions items={items} size="sm" />)
    expect(html).toMatch(/^<dl class="[^"]+" data-size="sm" data-responsive="">/)
    expect(html).not.toContain('ant-')
    expect(
      html.match(
        /<div class="[^"]+"><dt class="[^"]+">\w+<\/dt><dd class="[^"]+">[\w ]+<\/dd><\/div>/g,
      ),
    ).toHaveLength(3)
  })

  it('指定列数：写入列数，最后一行排不满时最后一个字段占满余下的列', () => {
    const two = renderToStaticMarkup(<Descriptions items={items} column={2} />)
    expect(two).toContain('style="--descriptions-columns:2"')
    expect(two).not.toContain('data-responsive')
    expect(two.match(/grid-column:span \d/g)).toEqual(['grid-column:span 2'])
    const four = renderToStaticMarkup(<Descriptions items={items} column={4} />)
    expect(four.match(/grid-column:span \d/g)).toEqual(['grid-column:span 2'])
    // 正好排满：不占满
    expect(renderToStaticMarkup(<Descriptions items={items} column={3} />)).not.toContain(
      'grid-column',
    )
    expect(renderToStaticMarkup(<Descriptions items={items} column={1} />)).not.toContain(
      'grid-column',
    )
    const spanned = renderToStaticMarkup(
      <Descriptions
        column={3}
        testId="desc"
        items={[
          { key: 'a', label: 'A', children: '1', span: 2 },
          { key: 'b', label: 'B', children: '2' },
        ]}
      />,
    )
    expect(spanned).toContain('data-testid="desc"')
    expect(spanned.match(/grid-column:span \d/g)).toEqual(['grid-column:span 2'])
  })
})

describe('Steps', () => {
  it('原生有序列表：当前步骤带 aria-current="step"，已完成显示勾，支持 sm/md/lg、单项 status 与 icon', () => {
    const html = renderToStaticMarkup(
      <Steps current={1} size="sm" items={[{ title: 'A' }, { title: 'B' }, { title: 'C' }]} />,
    )
    expect(html).toMatch(
      /^<ol class="[^"]+" data-vl-steps="" data-orientation="horizontal" data-size="sm">/,
    )
    expect(html).not.toContain('ant-')
    expect([...html.matchAll(/<li [^>]*data-status="(\w+)"/g)].map((m) => m[1])).toEqual([
      'finish',
      'process',
      'wait',
    ])
    expect(html.match(/aria-current="step"/g)).toHaveLength(1)
    expect(html).toContain('lucide-check')

    const custom = renderToStaticMarkup(
      <Steps
        size="lg"
        testId="wizard"
        current={1}
        items={[
          { title: 'Account', icon: 'user', status: 'finish' },
          { title: 'Billing', status: 'error' },
        ]}
      />,
    )
    expect(custom).toContain('data-size="lg"')
    expect(custom).toContain('data-testid="wizard"')
    expect(custom).toContain('data-status="error"')
    expect(custom).toContain('lucide-user')
  })
})

describe('Breadcrumb', () => {
  it('原生 nav + ol：最后一项带 aria-current="page"，零 antd 类名', () => {
    const html = renderToStaticMarkup(
      <Breadcrumb
        testId="crumbs"
        items={[{ title: 'Projects', href: '#projects' }, { title: 'Mockups' }]}
      />,
    )
    expect(html).toMatch(
      /^<nav class="[^"]+" aria-label="Breadcrumb" data-vl-breadcrumb="" data-testid="crumbs">/,
    )
    expect(html).toContain('<ol ')
    expect(html).toContain('href="#projects"')
    expect(html).toContain('aria-current="page"')
    expect(html).toContain('lucide-chevron-right')
    expect(html).not.toContain('ant-')
  })
})

describe('Pagination', () => {
  it('支持 hideOnSinglePage、disabled、defaultPageSize、pageSizeOptions 与 testId', () => {
    expect(
      renderToStaticMarkup(<Pagination total={5} defaultPageSize={10} hideOnSinglePage />),
    ).toBe('')
    const html = renderToStaticMarkup(
      <Pagination
        total={120}
        defaultPageSize={20}
        pageSizeOptions={[20, 50, 100]}
        disabled
        testId="pager"
      />,
    )
    expect(html).toContain('data-testid="pager"')
    expect(html).toContain('ant-pagination-disabled')
  })
})
