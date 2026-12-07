/**
 * The documentation site (site/) in a real browser: the root component at a few routes (the overview with its
 * editorial hero, a component page with unified live examples and split summary, an API page, the tokens page, a
 * numbered guide), links of the Markdown rewritten to routes, the language dropdown, focus after navigating, search
 * with `Mod+K`, and color mode + accent presets saved on this device.
 *
 * The site has its own ThemeProvider and App, so it is mounted here directly rather than through render(). Nothing
 * may log an error or a warning.
 */
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, type MockInstance, vi } from 'vitest'
import { pageHeadings, SCROLLER_ID } from '../../site/article.tsx'
import { SiteRoot } from '../../site/Site.tsx'
import { focused, inAct, page, userEvent, visibleTooltips } from './render.tsx'

/** Markdown and the examples load their code on first use. */
const WAIT = { timeout: 8000 }

const modKey = () => {
  const nav = navigator as Navigator & { userAgentData?: { platform?: string } }
  return /mac|iphone|ipad|ipod/i.test(nav.userAgentData?.platform || nav.platform || '')
    ? 'Meta'
    : 'Control'
}

const pressMod = (key: string) => {
  const m = modKey()
  return userEvent.keyboard(`{${m}>}${key}{/${m}}`)
}

let mounted: { root: Root; container: HTMLElement } | null = null

// No errors or warnings from React, Ant Design or the library while the site renders and navigates
let error: MockInstance
let warn: MockInstance
beforeEach(() => {
  error = vi.spyOn(console, 'error')
  warn = vi.spyOn(console, 'warn')
})

async function openSite(hash: string) {
  history.replaceState(null, '', hash)
  const container = document.createElement('div')
  document.body.appendChild(container)
  const root = createRoot(container)
  mounted = { root, container }
  await inAct(() => root.render(<SiteRoot />))
  return container
}

afterEach(async () => {
  if (mounted) {
    const { root, container } = mounted
    mounted = null
    await inAct(() => root.unmount())
    container.remove()
  }
  history.replaceState(null, '', location.pathname + location.search)
  localStorage.clear()
  document.title = ''
  const logged = [...error.mock.calls, ...warn.mock.calls]
  vi.restoreAllMocks()
  expect(logged).toEqual([])
})

const pageTitle = (name: string) => page.getByRole('heading', { level: 1, name })

async function switchLanguage(target: 'English' | '简体中文') {
  await userEvent.click(page.getByRole('button', { name: /^(?:Language|语言):/ }))
  await userEvent.click(page.getByRole('menuitem', { name: target }))
}

describe('documentation site', () => {
  it('home: editorial hero, overview links to component pages, and landmarks of the frame', async () => {
    await openSite('#/en')
    await expect.element(pageTitle('vellum-ui')).toBeVisible()
    expect(document.title).toBe('vellum-ui')
    expect(document.documentElement.lang).toBe('en')
    await expect.element(page.getByRole('banner')).toBeVisible()
    await expect.element(page.getByRole('navigation', { name: 'Documentation' })).toBeVisible()
    await expect.element(page.getByRole('main')).toBeVisible()
    const main = page.getByRole('main')
    // Editorial hero: install command and primary entry point
    await expect.element(main.getByText('pnpm add vellum-ui')).toBeVisible()
    await expect
      .element(main.getByRole('link', { name: 'Get started' }))
      .toHaveAttribute('href', '#/en/guides/building-pages')
    // `components/Box.md` in the Markdown → the route of the page; `../../README.md` → the published file
    await expect
      .element(main.getByRole('link', { name: 'Box', exact: true }), WAIT)
      .toHaveAttribute('href', '#/en/components/Box')
    await expect
      .element(main.getByRole('link', { name: 'README' }))
      .toHaveAttribute('href', 'README.md')
  })

  it('a component page: breadcrumb, split summary, unified examples, props, collapsed long unions and TOC source links', async () => {
    await openSite('#/en/components/Button')
    await expect.element(pageTitle('Button')).toBeVisible()
    expect(document.title).toBe('Button · vellum-ui')
    // Breadcrumb above the title
    const breadcrumb = page.getByRole('navigation', { name: 'Breadcrumb' })
    await expect.element(breadcrumb.getByRole('link', { name: 'Components' })).toBeVisible()
    await expect
      .element(breadcrumb.getByRole('link', { name: 'Basic' }))
      .toHaveAttribute('href', '#/en#basic')
    // Multi-paragraph summary is split: Interaction details live in the body, not inside the header lede
    const header = page.getByRole('main').element().querySelector('header')
    expect(header?.textContent).toContain('Buttons trigger an action.')
    expect(header?.textContent).not.toContain('Interaction:')
    await expect.element(page.getByText('Interaction', { exact: true }), WAIT).toBeVisible()
    // Unified example showcase: live component, copy button and expandable code
    const basic = page.getByTestId('example-Basic')
    await expect.element(basic.getByRole('button', { name: 'Save' }), WAIT).toBeVisible()
    await expect.element(basic.getByRole('button', { name: 'Copy code' })).toBeVisible()
    await userEvent.click(basic.getByRole('button', { name: 'Show code' }))
    await expect.element(basic.getByText('export function Basic()', { exact: false })).toBeVisible()
    await expect.element(page.getByRole('table', { name: 'Props' })).toBeVisible()
    await expect.element(page.getByRole('cell', { name: 'variant', exact: true })).toBeVisible()
    await expect
      .element(page.getByText('Does not accept style or className', { exact: false }))
      .toBeVisible()
    // TOC footer provides Markdown source and GitHub links (title row stays clean)
    const outline = page.getByRole('complementary', { name: 'On this page' })
    const markdownLink = outline.getByRole('link', { name: 'View Markdown' })
    await expect.element(markdownLink).toHaveAttribute('href', 'docs/en-US/components/Button.md')
    await expect.element(markdownLink).toHaveAttribute('target', '_blank')
    await expect.element(markdownLink).toHaveAttribute('rel', 'noopener noreferrer')
    await expect
      .element(outline.getByRole('link', { name: 'View on GitHub' }))
      .toHaveAttribute(
        'href',
        'https://github.com/bibipala/vellum-ui/blob/main/docs/en-US/components/Button.md',
      )
    // Long union types (> 20 values) collapse into a link to their owning component page
    const iconName = page.getByTestId('type-IconName')
    await expect
      .element(iconName.getByRole('link', { name: 'Icon', exact: true }))
      .toHaveAttribute('href', '#/en/components/Icon#types')
    await expect.element(iconName.getByText('"search"', { exact: true })).not.toBeInTheDocument()
  })

  it('the Icon page displays the full IconName union values', async () => {
    await openSite('#/en/components/Icon')
    await expect.element(pageTitle('Icon')).toBeVisible()
    const iconName = page.getByTestId('type-IconName')
    await expect.element(iconName.getByText('"search"', { exact: true }), WAIT).toBeVisible()
  })

  it('an API page: Markdown with the exports as headings', async () => {
    await openSite('#/en/api/theme')
    await expect.element(pageTitle('Theme')).toBeVisible()
    await expect
      .element(page.getByRole('heading', { level: 2, name: 'extendTheme' }), WAIT)
      .toBeVisible()
    // The generated header and the language switch of the file are not shown
    await expect.element(page.getByText('Generated by', { exact: false })).not.toBeInTheDocument()
    await expect
      .element(page.getByRole('main').getByRole('link', { name: '简体中文' }))
      .not.toBeInTheDocument()
  })

  it('the tokens page: tables of tokens, a link to a guide rewritten to its route', async () => {
    await openSite('#/en/tokens')
    await expect.element(pageTitle('Design tokens')).toBeVisible()
    await expect.element(page.getByRole('cell', { name: 'color-bg-canvas' }), WAIT).toBeVisible()
    await expect
      .element(page.getByRole('link', { name: 'custom styles' }))
      .toHaveAttribute('href', '#/en/guides/custom-styles')
  })

  it('switching the language shows the same page in the other language and keeps the choice', async () => {
    await openSite('#/en/tokens')
    await expect.element(pageTitle('Design tokens')).toBeVisible()
    await switchLanguage('简体中文')
    await expect.element(pageTitle('设计令牌')).toBeVisible()
    expect(location.hash).toBe('#/zh/tokens')
    expect(document.documentElement.lang).toBe('zh-CN')
    expect(document.title).toBe('设计令牌 · vellum-ui')
    await expect.element(page.getByRole('navigation', { name: '文档' })).toBeVisible()
    expect(localStorage.getItem('vellum-ui-docs:lang')).toBe('zh')
  })

  it('switching the language clears any heading anchor', async () => {
    await openSite('#/en/guides/building-pages#principles')
    await expect.element(pageTitle('Building pages')).toBeVisible()
    await expect.poll(() => (focused() as HTMLElement | null)?.textContent, WAIT).toBe('Principles')
    await switchLanguage('简体中文')
    await expect.element(pageTitle('搭建页面')).toBeVisible()
    expect(location.hash).toBe('#/zh/guides/building-pages')
  })

  it('a link without a language opens in the saved language and preserves its anchor', async () => {
    localStorage.setItem('vellum-ui-docs:lang', 'zh')
    await openSite('#/api/theme#extendtheme')
    await expect.element(pageTitle('主题')).toBeVisible()
    await expect.poll(() => location.hash).toBe('#/zh/api/theme#extendtheme')
    await expect
      .poll(() => (focused() as HTMLElement | null)?.textContent, WAIT)
      .toBe('extendTheme')
  })

  it('a link without a language opens in the saved language', async () => {
    localStorage.setItem('vellum-ui-docs:lang', 'zh')
    await openSite('#/components/Select')
    await expect.element(pageTitle('Select')).toBeVisible()
    await expect.poll(() => location.hash).toBe('#/zh/components/Select')
    await expect.element(page.getByRole('heading', { level: 2, name: '引入' })).toBeVisible()
  })

  it('navigating with the sidebar (links) moves the focus to the page title; arrow keys move within the sidebar', async () => {
    await openSite('#/en')
    await expect.element(pageTitle('vellum-ui')).toBeVisible()
    const nav = page.getByRole('navigation', { name: 'Documentation' })
    // Entries are links to their routes (they open in a new tab too); a plain click navigates in place
    await expect
      .element(nav.getByRole('link', { name: 'Stack', exact: true }))
      .toHaveAttribute('href', '#/en/components/Stack')
    await userEvent.click(nav.getByRole('link', { name: 'Stack', exact: true }))
    await expect.element(pageTitle('Stack')).toBeVisible()
    expect(location.hash).toBe('#/en/components/Stack')
    await expect.poll(() => focused()).toBe(pageTitle('Stack').element())
    // ↓ from the current entry focuses the next one
    const stack = nav.getByRole('link', { name: 'Stack', exact: true })
    ;(stack.element() as HTMLElement).focus()
    await userEvent.keyboard('{ArrowDown}')
    expect(focused()).toBe(nav.getByRole('link', { name: 'Text', exact: true }).element())
    await userEvent.keyboard('{Home}')
    expect(focused()).toBe(nav.getByRole('link', { name: 'Overview' }).element())
  })

  it('Mod+K opens the search; an export of the API reference opens its page', async () => {
    await openSite('#/en')
    await expect.element(pageTitle('vellum-ui')).toBeVisible()
    await pressMod('k')
    const search = page.getByRole('combobox', { name: 'Search' })
    await expect.element(search).toBeVisible()
    await userEvent.type(search, 'extendTheme')
    await userEvent.keyboard('{Enter}')
    await expect.element(pageTitle('Theme')).toBeVisible()
    expect(location.hash).toBe('#/en/api/theme#extendtheme')
    await expect
      .poll(() => (focused() as HTMLElement | null)?.textContent, WAIT)
      .toBe('extendTheme')
  })

  it('color mode and accent presets are chosen in the unified appearance menu and saved on this device', async () => {
    await openSite('#/en')
    await expect.element(pageTitle('vellum-ui')).toBeVisible()
    // Only a single color-mode control in the top bar (no duplicate toggle button)
    await expect
      .element(page.getByRole('banner').getByRole('button', { name: /Switch to/ }))
      .not.toBeInTheDocument()
    await userEvent.hover(page.getByRole('button', { name: /^Appearance/ }))
    await expect
      .poll(() => visibleTooltips().some((text) => text.startsWith('Appearance')))
      .toBe(true)
    await userEvent.click(page.getByRole('button', { name: /^Appearance/ }))
    await expect.poll(visibleTooltips, { timeout: 3000 }).toEqual([])
    await userEvent.click(page.getByRole('menuitem', { name: 'Dark' }))
    await expect.poll(() => document.documentElement.dataset.vlMode).toBe('dark')
    expect(localStorage.getItem('vellum-ui-docs:color-mode')).toBe('dark')
    await expect.poll(() => page.getByRole('menuitem', { name: 'Dark' }).query()).toBeNull()
    await userEvent.click(page.getByRole('button', { name: 'Appearance: Dark' }))
    await expect.element(page.getByRole('menuitem', { name: 'Light' })).toBeVisible()
    await userEvent.click(page.getByRole('menuitem', { name: 'Light' }))
    await expect.poll(() => document.documentElement.dataset.vlMode).toBe('light')
    expect(localStorage.getItem('vellum-ui-docs:color-mode')).toBe('light')
    // Accent presets live in the same menu and update the compiled runtime theme
    await userEvent.click(page.getByRole('button', { name: 'Appearance: Light' }))
    await userEvent.click(page.getByRole('menuitem', { name: 'Emerald' }))
    await expect.poll(() => document.documentElement.dataset.vlTheme).toBe('emerald')
    expect(localStorage.getItem('vellum-ui-docs:accent')).toBe('emerald')
    await userEvent.click(page.getByRole('button', { name: 'Appearance: Light' }))
    await userEvent.click(page.getByRole('menuitem', { name: 'Blue' }))
    await expect.poll(() => document.documentElement.dataset.vlTheme).toBe('default')
    expect(localStorage.getItem('vellum-ui-docs:accent')).toBe('blue')
  })

  it('a guide: breadcrumb above the title, numbered headings with hover anchors, "On this page" rail and pager', async () => {
    await openSite('#/en/guides/building-pages')
    await expect.element(pageTitle('Building pages')).toBeVisible()
    const breadcrumb = page.getByRole('navigation', { name: 'Breadcrumb' })
    await expect
      .element(breadcrumb.getByRole('link', { name: 'Guides' }))
      .toHaveAttribute('href', '#/en#guides')
    const outline = page.getByRole('complementary', { name: 'On this page' })
    await expect
      .element(outline.getByRole('link', { name: 'Principles' }), WAIT)
      .toHaveAttribute('href', '#/en/guides/building-pages#principles')
    // Numbered folio attribute and hover anchor link on guide h2s, without polluting heading textContent
    const principles = page.getByRole('main').element().querySelector<HTMLElement>('#principles')
    expect(principles?.dataset.sectionNumber).toBe('01')
    expect(principles?.textContent).toBe('Principles')
    const anchor = principles?.querySelector<HTMLAnchorElement>('a[data-vl-anchor]')
    expect(anchor?.getAttribute('href')).toBe('#/en/guides/building-pages#principles')
    await expect.element(outline.getByRole('button', { name: 'Back to top' })).toBeVisible()
    const pager = page.getByRole('navigation', { name: 'Previous and next pages' })
    await expect
      .element(pager.getByRole('link', { name: /Overview/ }))
      .toHaveAttribute('href', '#/en')
    await expect
      .element(pager.getByRole('link', { name: /Conventions/ }))
      .toHaveAttribute('href', '#/en/guides/conventions')
  })

  it('live demos switch the site color mode through useTheme (onColorModeChange)', async () => {
    await openSite('#/en/recipes/AppFrame')
    await expect.element(pageTitle('Application frame')).toBeVisible()
    const preview = page.getByRole('region', { name: 'Live preview' })
    const account = preview.getByRole('button', { name: /Alex Morgan/ })
    await expect.element(account, WAIT).toBeVisible()
    await userEvent.click(account)
    await userEvent.click(page.getByRole('menuitem', { name: 'Dark' }))
    await expect.poll(() => document.documentElement.dataset.vlMode).toBe('dark')
    expect(localStorage.getItem('vellum-ui-docs:color-mode')).toBe('dark')
    await expect.element(page.getByRole('button', { name: 'Appearance: Dark' })).toBeVisible()
  })

  it('deduplicated TOC slugs jump to the right heading and re-clicking an active TOC link scrolls again', async () => {
    await openSite('#/en/api/colors')
    await expect.element(pageTitle('Colors')).toBeVisible()
    const outline = page.getByRole('complementary', { name: 'On this page' })
    const fnLink = outline.getByRole('link', { name: 'oklch', exact: true })
    const typeLink = outline.getByRole('link', { name: 'Oklch', exact: true })
    await expect.element(fnLink, WAIT).toHaveAttribute('href', '#/en/api/colors#oklch')
    await expect.element(typeLink).toHaveAttribute('href', '#/en/api/colors#oklch-2')
    await userEvent.click(typeLink)
    expect(location.hash).toBe('#/en/api/colors#oklch-2')
    await expect.poll(() => (focused() as HTMLElement | null)?.textContent).toBe('Oklch')
    expect((focused() as HTMLElement | null)?.tagName).toBe('H3')
    await expect
      .poll(() => outline.element().querySelectorAll('[aria-current="location"]').length)
      .toBe(1)
    const scroller = document.getElementById(SCROLLER_ID) as HTMLElement
    expect(scroller.scrollTop).toBeGreaterThan(0)
    // Scroll back to the top and click the same TOC link again while the hash is unchanged
    scroller.scrollTop = 0
    ;(document.activeElement as HTMLElement | null)?.blur()
    await userEvent.click(typeLink)
    await expect.poll(() => scroller.scrollTop).toBeGreaterThan(0)
    await expect.poll(() => (focused() as HTMLElement | null)?.textContent).toBe('Oklch')
  })

  it('anchor resolution ignores headings inside [data-toc-skip] live examples', async () => {
    await openSite('#/en/components/Section#props')
    await expect.element(pageTitle('Section')).toBeVisible()
    await expect
      .element(page.getByTestId('example-Basic').getByRole('heading', { name: 'Grants' }), WAIT)
      .toBeVisible()
    await expect.poll(() => (focused() as HTMLElement | null)?.textContent, WAIT).toBe('Props')
    const slugs = pageHeadings(page.getByRole('main').element() as HTMLElement).map((h) => h.slug)
    expect(slugs).toContain('props')
    expect(slugs).not.toContain('grants')
    expect(slugs).not.toContain('installation')
  })

  it('a page downloads its own data in its language only; the code of the examples comes with "Show code"', async () => {
    // Resource timing lists every module the page downloads (the buffer is emptied and enlarged first)
    performance.clearResourceTimings()
    performance.setResourceTimingBufferSize(100_000)
    const fetched = (part: string) =>
      performance.getEntriesByType('resource').some((e) => e.name.includes(part))
    await openSite('#/en/components/Kbd')
    // The title and summary are in the manifest: they show before the data of the page arrives
    await expect.element(pageTitle('Kbd')).toBeVisible()
    const basic = page.getByTestId('example-Basic')
    await expect.element(basic.getByRole('button', { name: 'Show code' }), WAIT).toBeVisible()
    await expect.element(page.getByRole('table', { name: 'Props' })).toBeVisible()
    expect(fetched('/site/generated/components/en/Kbd.json')).toBe(true)
    expect(fetched('/site/generated/components/zh/Kbd.json')).toBe(false)
    expect(fetched('/site/generated/code/Kbd.json')).toBe(false)
    expect(fetched('/docs/zh-CN/')).toBe(false)
    await userEvent.click(basic.getByRole('button', { name: 'Show code' }))
    await expect
      .element(basic.getByText('export function Basic()', { exact: false }), WAIT)
      .toBeVisible()
    expect(fetched('/site/generated/code/Kbd.json')).toBe(true)
  })

  it('search finds every kind of page from the manifest: a component by its uses, a guide by a heading, a recipe', async () => {
    const search = async (query: string) => {
      await pressMod('k')
      const input = page.getByRole('combobox', { name: /Search|搜索/ })
      await expect.element(input).toBeVisible()
      await userEvent.type(input, query)
      await userEvent.keyboard('{Enter}')
    }
    await openSite('#/zh')
    await expect.element(pageTitle('vellum-ui')).toBeVisible()
    await expect.element(page.getByRole('navigation', { name: '文档' })).toBeVisible()
    // A phrase of the common uses of Divider (only its data, not its page, is known before it opens)
    await search('日期分隔')
    await expect.element(pageTitle('Divider')).toBeVisible()
    expect(location.hash).toBe('#/zh/components/Divider')
    await expect
      .element(page.getByRole('heading', { level: 2, name: '基本用法' }), WAIT)
      .toBeVisible()
    await switchLanguage('English')
    await expect.element(pageTitle('Divider')).toBeVisible()
    // A heading of a guide that has not been opened
    await search('Tuning the springs')
    await expect.element(pageTitle('Motion')).toBeVisible()
    expect(location.hash).toBe('#/en/guides/motion')
    await expect
      .element(page.getByRole('heading', { level: 2, name: 'Tuning the springs in a theme' }), WAIT)
      .toBeVisible()
    await search('Sign-in')
    await expect.element(pageTitle('Sign-in page')).toBeVisible()
    expect(location.hash).toBe('#/en/recipes/SignIn')
    await expect.element(page.getByRole('region', { name: 'Live preview' }), WAIT).toBeVisible()
  })

  it('an unknown address shows "not found" with a way back', async () => {
    await openSite('#/en/components/NoSuchThing')
    await expect.element(pageTitle('Page not found')).toBeVisible()
    await expect
      .element(page.getByRole('link', { name: 'Go to the overview' }))
      .toHaveAttribute('href', '#/en')
  })
})
