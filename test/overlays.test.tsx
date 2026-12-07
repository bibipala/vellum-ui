import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import { computePosition, pointRect } from '../src/components/position.ts'
import {
  Avatar,
  Box,
  Button,
  ContextMenu,
  Drawer,
  Dropdown,
  Heading,
  Icon,
  IconButton,
  LinkButton,
  Modal,
  Popconfirm,
  Popover,
  StatusDot,
  Text,
  ThemeProvider,
  Tooltip,
} from '../src/index.ts'

describe('浮层定位引擎（position.ts）', () => {
  const viewport = { width: 800, height: 600 }
  const anchor = { left: 200, top: 200, right: 280, bottom: 236, width: 80, height: 36 }
  const popup = { width: 160, height: 120 }

  it('支持全部 12 个方位与指向触发元素的 transform-origin', () => {
    const bl = computePosition(anchor, popup, { placement: 'bottomLeft', offset: 6, viewport })
    expect(bl).toEqual({
      left: 200,
      top: 242,
      placement: 'bottomLeft',
      transformOrigin: '0px 0px',
    })

    const br = computePosition(anchor, popup, { placement: 'bottomRight', offset: 6, viewport })
    expect(br).toEqual({
      left: 120,
      top: 242,
      placement: 'bottomRight',
      transformOrigin: '100% 0px',
    })

    const top = computePosition(anchor, popup, { placement: 'top', offset: 6, viewport })
    expect(top).toEqual({
      left: 160,
      top: 74,
      placement: 'top',
      transformOrigin: '50% 100%',
    })

    const rightBottom = computePosition(anchor, popup, {
      placement: 'rightBottom',
      offset: 6,
      viewport,
    })
    expect(rightBottom).toEqual({
      left: 286,
      top: 116,
      placement: 'rightBottom',
      transformOrigin: '0px 100%',
    })
  })

  it('主轴溢出视口时自动翻转到对侧，交叉轴按留白夹紧在视口内', () => {
    const nearBottom = { left: 750, top: 550, right: 790, bottom: 586, width: 40, height: 36 }
    const pos = computePosition(nearBottom, popup, {
      placement: 'bottomLeft',
      offset: 6,
      padding: 8,
      viewport,
    })
    expect(pos.placement).toBe('topLeft')
    expect(pos.top).toBe(424)
    expect(pos.left).toBe(632)
    expect(pos.transformOrigin).toMatch(/^\d+px 100%$/)
  })

  it('支持虚拟点坐标（ContextMenu）与 RTL 镜像', () => {
    const ctx = computePosition(pointRect(100, 120), popup, {
      placement: 'bottomLeft',
      offset: 0,
      padding: 4,
      viewport,
    })
    expect(ctx.left).toBe(100)
    expect(ctx.top).toBe(120)
    expect(ctx.transformOrigin).toBe('0px 0px')

    const rtl = computePosition(anchor, popup, {
      placement: 'bottomLeft',
      offset: 6,
      rtl: true,
      viewport,
    })
    expect(rtl.left).toBe(120)
    expect(rtl.placement).toBe('bottomLeft')
    expect(rtl.transformOrigin).toBe('100% 0px')
  })
})

describe('原生弹层服务端渲染', () => {
  it('Modal、Drawer 在无 document 环境下安全输出空节点；触发器类弹层照常渲染触发元素', () => {
    expect(renderToStaticMarkup(<Modal open flush title="Edit" footer={null} />)).toBe('')
    expect(renderToStaticMarkup(<Drawer open title="Details" />)).toBe('')

    const dropdownHtml = renderToStaticMarkup(
      <Dropdown
        trigger={['click']}
        menu={{
          items: [
            { key: 'copy', label: 'Copy', icon: 'copy', shortcut: 'mod+c' },
            { type: 'divider' },
            { key: 'delete', label: 'Delete', danger: true, disabled: true },
          ],
          selectedKeys: ['copy'],
          onClick: vi.fn(),
        }}
      >
        <button type="button">More</button>
      </Dropdown>,
    )
    expect(dropdownHtml).toContain('aria-haspopup="menu"')
    expect(dropdownHtml).toContain('aria-expanded="false"')
    expect(dropdownHtml).toContain('>More</button>')

    const popconfirmHtml = renderToStaticMarkup(
      <Popconfirm title="Remove?" okTone="danger">
        <button type="button">Remove</button>
      </Popconfirm>,
    )
    expect(popconfirmHtml).toContain('aria-expanded="false"')
    expect(popconfirmHtml).toContain('>Remove</button>')

    const popoverHtml = renderToStaticMarkup(
      <Popover title="Details" content="Body" trigger="click">
        <button type="button">Info</button>
      </Popover>,
    )
    expect(popoverHtml).toContain('aria-expanded="false"')
    expect(popoverHtml).toContain('>Info</button>')

    const tooltipTextHtml = renderToStaticMarkup(<Tooltip title="Hint">plain</Tooltip>)
    expect(tooltipTextHtml).toContain('>plain</span>')

    const ctxHtml = renderToStaticMarkup(
      <ContextMenu items={[{ key: 'a', label: 'Action' }]} testId="ctx">
        <button type="button">Target</button>
      </ContextMenu>,
    )
    expect(ctxHtml).toContain('data-testid="ctx"')
    expect(ctxHtml).toContain('>Target</button>')
  })
})

// docs/11 §6.2：因权限或条件不满足而禁用时，悬停或键盘聚焦说明原因
describe('disabledReason', () => {
  it('Button：使用 aria-disabled、隐藏说明与 aria-describedby 关联，移除链接 href', () => {
    const html = renderToStaticMarkup(
      <Button type="submit" href="/x" disabled disabledReason="No permission">
        Delete
      </Button>,
    )
    expect(html).toContain('aria-disabled="true"')
    expect(html).not.toContain(' disabled=""')
    expect(html).not.toContain('href="/x"')
    const describedBy = /aria-describedby="([^"]+)"/.exec(html)?.[1]
    expect(describedBy).toBeTruthy()
    expect(html).toContain(`id="${describedBy}" hidden=""`)
    expect(html).toContain('>No permission</span>')
  })

  it('IconButton：带原因时输出隐藏说明并在中文下使用中文格式', () => {
    const html = renderToStaticMarkup(
      <ThemeProvider locale="zh-CN">
        <IconButton
          icon="download"
          label="下载"
          tooltip={false}
          disabled
          disabledReason="没有下载权限"
        />
      </ThemeProvider>,
    )
    expect(html).toContain('aria-disabled="true"')
    const describedBy = /aria-describedby="([^"]+)"/.exec(html)?.[1]
    expect(describedBy).toBeTruthy()
    expect(html).toContain(`id="${describedBy}" hidden=""`)
    expect(html).toContain('>没有下载权限</span>')
  })

  it('未禁用时按钮照常工作，不输出隐藏说明元素', () => {
    const html = renderToStaticMarkup(<Button disabledReason="No permission">Delete</Button>)
    expect(html).not.toContain('aria-disabled')
    expect(html).not.toContain('No permission')
  })
})

describe('Stage 4A 基础与原语属性', () => {
  it('Heading、Box、Icon、Text、StatusDot、Avatar、IconButton、LinkButton 输出预期属性', () => {
    const headingHtml = renderToStaticMarkup(
      <Heading level={3} id="sec" testId="h3" aria-label="Section" tone="secondary" truncate>
        Long heading
      </Heading>,
    )
    expect(headingHtml).toContain('id="sec"')
    expect(headingHtml).toContain('data-testid="h3"')
    expect(headingHtml).toContain('aria-label="Section"')
    expect(headingHtml).toContain('data-tone="secondary"')
    expect(headingHtml).toContain('data-truncate="true"')

    const boxHtml = renderToStaticMarkup(<Box radius="2xl">Body</Box>)
    expect(boxHtml).toContain('border-radius:var(--vl-radius-2xl)')

    const iconHtml = renderToStaticMarkup(<Icon icon="info" tone="info" testId="info-icon" />)
    expect(iconHtml).toContain('data-testid="info-icon"')
    expect(iconHtml).toContain('var(--vl-color-info)')

    const textHtml = renderToStaticMarkup(<Text tone="info">Note</Text>)
    expect(textHtml).toContain('data-tone="info"')

    const dotHtml = renderToStaticMarkup(<StatusDot tone="info" testId="dot" />)
    expect(dotHtml).toContain('data-tone="info"')
    expect(dotHtml).toContain('data-testid="dot"')

    const avatarHtml = renderToStaticMarkup(
      <Avatar name="Alex" src="https://example.com/a.png" alt="Alex photo" testId="av" />,
    )
    expect(avatarHtml).toContain('data-testid="av"')
    expect(avatarHtml).toContain('<img ')
    expect(avatarHtml).toContain('alt="Alex photo"')

    const iconLinkHtml = renderToStaticMarkup(
      <IconButton
        icon="external-link"
        label="Docs"
        href="https://example.com"
        target="_blank"
        tone="danger"
        tooltip={false}
      />,
    )
    expect(iconLinkHtml).toContain('<a ')
    expect(iconLinkHtml).toContain('rel="noopener noreferrer"')
    expect(iconLinkHtml).toContain('data-tone="danger"')

    const linkBtnHtml = renderToStaticMarkup(
      <LinkButton href="https://example.com" target="_blank">
        Open
      </LinkButton>,
    )
    expect(linkBtnHtml).toContain('<a ')
    expect(linkBtnHtml).toContain('rel="noopener noreferrer"')
  })
})
