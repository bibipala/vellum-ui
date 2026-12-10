/**
 * The documentation site of vellum-ui, built with vellum-ui in the editorial style of the DocsArticle recipe:
 * a quiet full-width top bar with a scroll-driven reading progress hairline, and a centered three-column reading
 * surface (navigation, article, "On this page") that moves navigation into a Drawer on narrow screens.
 *
 * Color mode, accent preset and language are saved on this device (`localStorage`); the language of a link always
 * wins, so a shared link opens in the language it was copied in.
 */
import { type RefObject, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  App,
  type BreadcrumbItem,
  type ColorModePreference,
  CommandPalette,
  type CommandPaletteItem,
  type DocLanguage,
  Drawer,
  Dropdown,
  Icon,
  IconButton,
  type IconComponentProps,
  Kbd,
  Nav,
  type NavGroup,
  type NavItem,
  ThemeProvider,
  useHotkeys,
} from 'vellum-ui'
import { liquidGlassSkin } from 'vellum-ui/skins'
import pkg from '../package.json' with { type: 'json' }
import {
  focusHeading,
  MAIN_ID,
  NO_CONTEXT,
  type PageContext,
  pageHeadings,
  SCROLLER_ID,
  scrollToHeading,
} from './article.tsx'
import {
  apiPages,
  categories,
  categoryOf,
  components,
  guidePages,
  homePage,
  type MarkdownPageInfo,
  markdownLoaderOf,
  markdownPageOf,
  type RecipeLevel,
  recipeLevelOf,
  recipePages,
  tokensPage,
} from './content.ts'
import { ComponentPage } from './pages/ComponentPage.tsx'
import { MarkdownPage, NotFoundPage, RecipePage } from './pages/MarkdownPage.tsx'
import {
  anchorOfHash,
  createSlugger,
  hrefOf,
  LANGUAGES,
  languageOf,
  pageOfPath,
  pagePath,
  parseHash,
  pathWithoutLanguage,
  type Route,
  type SitePage,
  slugify,
} from './routes.ts'
import styles from './site.module.css'
import { TEXT } from './text.ts'
import { ACCENT_IDS, ACCENT_PRESETS, type AccentId, themeOf } from './themes.tsx'

// —— Preferences saved on this device ——

const STORAGE_PREFIX = 'vellum-ui-docs:'

function readSetting<T extends string>(name: string, allowed: readonly T[], fallback: T): T {
  try {
    const value = globalThis.localStorage?.getItem(STORAGE_PREFIX + name)
    return allowed.find((a) => a === value) ?? fallback
  } catch {
    return fallback
  }
}

function saveSetting(name: string, value: string) {
  try {
    globalThis.localStorage?.setItem(STORAGE_PREFIX + name, value)
  } catch {
    // Storage is not available (such as in private browsing): the choice lasts for this visit only
  }
}

const COLOR_MODES: readonly ColorModePreference[] = ['light', 'dark', 'system']
/** Skins in the appearance menu: the default look, or liquid glass from `vellum-ui/skins`. */
const SKIN_IDS = ['default', 'liquid-glass'] as const
type SkinId = (typeof SKIN_IDS)[number]
const MODE_ICONS = { light: 'sun', dark: 'moon', system: 'monitor' } as const

/** The language of a link without one: the saved choice, else the language of the browser. */
function preferredLanguage(): DocLanguage {
  const browser = globalThis.navigator?.language?.toLowerCase().startsWith('zh') ? 'zh' : 'en'
  return readSetting<DocLanguage>(
    'lang',
    LANGUAGES.map((l) => l.lang),
    browser,
  )
}

/** GitHub mark implementing IconComponent so it integrates natively with IconButton. */
function GitHubIcon({ size = 16, color = 'currentColor', ...rest }: IconComponentProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill={color}
      aria-hidden={rest['aria-hidden']}
      aria-label={rest['aria-label']}
      role={rest.role}
      data-testid={rest['data-testid']}
    >
      <path d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.531 1.032 1.531 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0 1 12 6.844a9.59 9.59 0 0 1 2.504.337c1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.02 10.02 0 0 0 22 12.017C22 6.484 17.522 2 12 2Z" />
    </svg>
  )
}

// —— Routing ——

/** The route of the address; a hash without a language gets the preferred one. */
function readRoute(): Route {
  const hash = globalThis.location?.hash ?? ''
  return (
    parseHash(hash) ?? {
      lang: preferredLanguage(),
      page: pageOfPath(pathWithoutLanguage(hash)),
      anchor: anchorOfHash(hash),
    }
  )
}

/** The current route, following `hashchange`. */
function useHashRoute(): Route {
  const [route, setRoute] = useState(readRoute)
  useEffect(() => {
    const sync = () => {
      const next = readRoute()
      const href = hrefOf(next)
      // An address without a language is replaced (not pushed): it is not a page of its own
      if (globalThis.location.hash !== href) history.replaceState(history.state, '', href)
      setRoute(next)
    }
    sync()
    globalThis.addEventListener('hashchange', sync)
    return () => globalThis.removeEventListener('hashchange', sync)
  }, [])
  return route
}

const navigate = (route: Route) => {
  globalThis.location.hash = hrefOf(route)
}

// —— Navigation ——

interface SiteNavEntry {
  readonly page: SitePage
  readonly label: string
}

interface SiteNavGroup {
  readonly key: string
  readonly label: string | null
  readonly items: readonly SiteNavEntry[]
}

const fromMarkdown = (pages: readonly MarkdownPageInfo[], lang: DocLanguage): SiteNavEntry[] =>
  pages.map((p) => ({ page: p.page, label: p.title[lang] }))

/** The recipes are listed in one navigation group per level, with these labels. */
const RECIPE_GROUPS = [
  ['basic', 'recipesBasic'],
  ['advanced', 'recipesAdvanced'],
  ['scenario', 'recipesScenario'],
] as const satisfies readonly (readonly [RecipeLevel, keyof (typeof TEXT)['en']])[]

function navGroups(lang: DocLanguage): SiteNavGroup[] {
  const t = TEXT[lang]
  const groups: SiteNavGroup[] = [
    { key: 'start', label: null, items: [{ page: { kind: 'home' }, label: t.overview }] },
    { key: 'guides', label: t.guides, items: fromMarkdown(guidePages, lang) },
    ...RECIPE_GROUPS.map(([level, label]) => ({
      key: `recipes-${level}`,
      label: t[label],
      items: fromMarkdown(
        recipePages.filter((p) => p.page.kind === 'recipe' && recipeLevelOf(p.page.name) === level),
        lang,
      ),
    })),
    ...categories.map((cat) => ({
      key: `category-${cat.en}`,
      label: cat[lang],
      items: components
        .filter((c) => c.category === cat.en)
        .map((c) => ({ page: { kind: 'component', name: c.name } as const, label: c.name })),
    })),
    {
      key: 'api',
      label: t.api,
      items: [
        ...fromMarkdown(apiPages, lang),
        ...(tokensPage ? [{ page: tokensPage.page, label: t.tokens }] : []),
      ],
    },
  ]
  return groups.filter((g) => g.items.length > 0)
}

const navKey = (page: SitePage) => `${page.kind}:${pagePath(page)}`

/** The group of a page in the navigation and the pages before and after it, for the head and the end of the page. */
function contextOf(lang: DocLanguage, page: SitePage): PageContext {
  const groups = navGroups(lang)
  const entries = groups.flatMap((g) => g.items.map((item) => ({ ...item, group: g.label })))
  const key = navKey(page)
  const at = entries.findIndex((e) => navKey(e.page) === key)
  if (at < 0) return NO_CONTEXT
  const link = (e: (typeof entries)[number] | undefined) =>
    e ? { page: e.page, label: e.label } : null
  return {
    group: entries[at]?.group ?? null,
    prev: link(entries[at - 1]),
    next: link(entries[at + 1]),
  }
}

/** Breadcrumb items above the page title for non-root pages. */
function breadcrumbsOf(
  lang: DocLanguage,
  page: SitePage,
  title: string,
  context: PageContext,
): readonly BreadcrumbItem[] {
  const t = TEXT[lang]
  const home = hrefOf({ lang, page: { kind: 'home' } })
  switch (page.kind) {
    case 'home':
    case 'missing':
      return []
    case 'tokens':
      return [{ title: t.docs, href: home }, { title }]
    case 'guide':
      return [
        { title: t.docs, href: home },
        {
          title: t.guides,
          href: hrefOf({ lang, page: { kind: 'home' }, anchor: slugify(t.guides) }),
        },
        { title },
      ]
    case 'recipe':
      return [
        { title: t.docs, href: home },
        {
          title: context.group ?? t.recipes,
          href: hrefOf({ lang, page: { kind: 'home' }, anchor: slugify(t.recipes) }),
        },
        { title },
      ]
    case 'component': {
      const group = context.group
      return [
        { title: t.components, href: home },
        ...(group
          ? [
              {
                title: group,
                href: hrefOf({ lang, page: { kind: 'home' }, anchor: slugify(group) }),
              },
            ]
          : []),
        { title },
      ]
    }
    case 'api':
      return [
        { title: t.docs, href: home },
        { title: t.api, href: hrefOf({ lang, page: { kind: 'home' }, anchor: slugify(t.api) }) },
        { title },
      ]
  }
}

/**
 * The sidebar: a Nav whose entries are links to their routes, so that they also open in a new tab; plain clicks
 * navigate through `onSelect`. Nav moves between the entries with the arrow keys.
 */
function Sidebar(props: {
  readonly lang: DocLanguage
  readonly current: SitePage
  readonly onSelect: (page: SitePage) => void
  readonly scrollerRef?: RefObject<HTMLElement | null>
}) {
  const { lang, onSelect, scrollerRef } = props
  const currentKey = navKey(props.current)
  const { items, pages } = useMemo(() => {
    const pages = new Map<string, SitePage>()
    const item = (entry: SiteNavEntry): NavItem => {
      const key = navKey(entry.page)
      pages.set(key, entry.page)
      return { key, label: entry.label, href: hrefOf({ lang, page: entry.page }) }
    }
    const items = navGroups(lang).flatMap((g): (NavItem | NavGroup)[] =>
      g.label === null
        ? g.items.map(item)
        : [{ type: 'group', key: g.key, label: g.label, items: g.items.map(item) }],
    )
    return { items, pages }
  }, [lang])

  // Keep the active navigation item inside the visible part of the sticky sidebar when landing on a deep link
  useEffect(() => {
    const view = scrollerRef?.current
    if (!currentKey || !view || view.scrollHeight <= view.clientHeight) return
    const current = view.querySelector<HTMLElement>('[aria-current="page"]')
    if (!current) return
    const box = current.getBoundingClientRect()
    const area = view.getBoundingClientRect()
    if (box.top >= area.top && box.bottom <= area.bottom) return
    view.scrollTop += box.top - area.top - (area.height - box.height) / 2
  }, [currentKey, scrollerRef])

  return (
    <Nav
      aria-label={TEXT[lang].navigation}
      items={items}
      value={currentKey}
      onSelect={(key) => {
        const page = pages.get(key)
        if (page) onSelect(page)
      }}
    />
  )
}

// —— Search ——

function searchItems(lang: DocLanguage, go: (page: SitePage, anchor?: string) => void) {
  const t = TEXT[lang]
  const other: DocLanguage = lang === 'en' ? 'zh' : 'en'
  const items: CommandPaletteItem[] = []
  const markdownItem = (p: MarkdownPageInfo, group: string, icon: CommandPaletteItem['icon']) => {
    items.push({
      id: hrefOf({ lang, page: p.page }),
      title: p.title[lang],
      group,
      icon,
      keywords: [p.title[other], ...p.headings[lang]],
      onSelect: () => go(p.page),
    })
  }
  if (homePage)
    markdownItem(
      { ...homePage, title: { en: TEXT.en.overview, zh: TEXT.zh.overview } },
      t.overview,
      'home',
    )
  for (const p of guidePages) markdownItem(p, t.guides, 'book')
  for (const p of recipePages) {
    const level = p.page.kind === 'recipe' ? recipeLevelOf(p.page.name) : 'basic'
    const group = RECIPE_GROUPS.find(([l]) => l === level)?.[1] ?? 'recipesBasic'
    markdownItem(p, t[group], 'layers')
  }
  for (const c of components)
    items.push({
      id: hrefOf({ lang, page: { kind: 'component', name: c.name } }),
      title: c.name,
      group: categoryOf(c)[lang],
      icon: 'grid',
      keywords: [c.summary.en, c.summary.zh, c.usage.en, c.usage.zh],
      onSelect: () => go({ kind: 'component', name: c.name }),
    })
  for (const p of apiPages) {
    markdownItem(p, t.api, 'braces')
    // Each export of the API reference is an entry of its own, opening its heading on the page
    const nextSlug = createSlugger()
    for (const h of p.headings[lang]) {
      const anchor = nextSlug(h)
      items.push({
        id: hrefOf({ lang, page: p.page, anchor }),
        title: h,
        group: t.api,
        icon: 'code',
        keywords: [p.title.en, p.title.zh],
        onSelect: () => go(p.page, anchor),
      })
    }
  }
  if (tokensPage) markdownItem(tokensPage, t.tokens, 'palette')
  return items
}

// —— Page ——

function PageFor(props: {
  readonly route: Route
  readonly scrollerRef: RefObject<HTMLElement | null>
}) {
  const { lang, page } = props.route
  const context = useMemo(() => contextOf(lang, page), [lang, page])
  switch (page.kind) {
    case 'component': {
      const info = components.find((c) => c.name === page.name)
      return info ? (
        <ComponentPage
          info={info}
          lang={lang}
          context={context}
          scrollerRef={props.scrollerRef}
          breadcrumbs={breadcrumbsOf(lang, page, info.name, context)}
        />
      ) : (
        <NotFoundPage lang={lang} scrollerRef={props.scrollerRef} />
      )
    }
    case 'missing':
      return <NotFoundPage lang={lang} scrollerRef={props.scrollerRef} />
    default: {
      // The title is in the manifest; the text of the page is downloaded for this route and language
      const info = markdownPageOf(page)
      const source = markdownLoaderOf(lang, page)
      if (!info || !source) return <NotFoundPage lang={lang} scrollerRef={props.scrollerRef} />
      const title = info.title[lang]
      const breadcrumbs = breadcrumbsOf(lang, page, title, context)
      return page.kind === 'recipe' ? (
        <RecipePage
          lang={lang}
          page={page}
          context={context}
          scrollerRef={props.scrollerRef}
          breadcrumbs={breadcrumbs}
          name={page.name}
          title={title}
          source={source}
        />
      ) : (
        <MarkdownPage
          lang={lang}
          page={page}
          context={context}
          scrollerRef={props.scrollerRef}
          breadcrumbs={breadcrumbs}
          title={title}
          source={source}
        />
      )
    }
  }
}

/** The title of a route, for `document.title`. */
function titleOf(route: Route): string {
  const t = TEXT[route.lang]
  const { page } = route
  if (page.kind === 'home') return t.siteName
  const name =
    page.kind === 'component'
      ? page.name
      : page.kind === 'missing'
        ? t.notFound
        : (markdownPageOf(page)?.title[route.lang] ?? t.notFound)
  return `${name} · ${t.siteName}`
}

/** Waits until `find` returns an element (Markdown renders after its renderer has loaded), at most `timeout` ms. */
function whenFound(root: HTMLElement, find: () => HTMLElement | null, timeout = 3000) {
  return new Promise<HTMLElement | null>((resolve) => {
    const found = find()
    if (found) return resolve(found)
    const observer = new MutationObserver(() => {
      const el = find()
      if (!el) return
      observer.disconnect()
      clearTimeout(timer)
      resolve(el)
    })
    const timer = setTimeout(() => {
      observer.disconnect()
      resolve(null)
    }, timeout)
    observer.observe(root, { childList: true, subtree: true })
  })
}

/**
 * After navigating: scroll to the top and move the focus to the page title, so that screen readers start at the new
 * page and `Tab` continues from there. With an anchor, scroll to that heading instead.
 */
function useFocusOnNavigate(route: Route, scrollerRef: RefObject<HTMLElement | null>) {
  const key = hrefOf(route)
  const anchor = route.anchor
  // The address handled last: the first page of a visit keeps the focus where the browser puts it, and an effect
  // that runs twice for the same address (StrictMode) does not move the focus again
  const handled = useRef<string | null>(null)
  useEffect(() => {
    const scroller = scrollerRef.current
    const main = document.getElementById(MAIN_ID)
    const previous = handled.current
    handled.current = key
    if (!scroller || !main) return
    if (anchor) {
      let cancelled = false
      void whenFound(
        main,
        () => pageHeadings(main).find((h) => h.slug === anchor)?.element ?? null,
      ).then((el) => {
        if (cancelled || !el) return
        scrollToHeading(scroller, el)
      })
      return () => {
        cancelled = true
      }
    }
    if (previous === null || previous === key) return
    scroller.scrollTop = 0
    const h1 = main.querySelector<HTMLElement>('h1')
    if (h1) focusHeading(h1)
  }, [key, anchor, scrollerRef])
}

function Shell(props: {
  readonly route: Route
  readonly colorMode: ColorModePreference
  readonly onColorModeChange: (mode: ColorModePreference) => void
  readonly accent: AccentId
  readonly onAccentChange: (accent: AccentId) => void
  readonly skin: SkinId
  readonly onSkinChange: (skin: SkinId) => void
}) {
  const { route } = props
  const { lang } = route
  const t = TEXT[lang]
  const [searchOpen, setSearchOpen] = useState(false)
  const [navOpen, setNavOpen] = useState(false)
  const scrollerRef = useRef<HTMLDivElement>(null)
  const sidebarRef = useRef<HTMLElement>(null)

  const go = useCallback(
    (page: SitePage, anchor?: string) => navigate({ lang, page, anchor: anchor ?? null }),
    [lang],
  )
  const setLanguage = (next: DocLanguage) => {
    saveSetting('lang', next)
    navigate({ ...route, lang: next, anchor: null })
  }

  useHotkeys('mod+k', () => setSearchOpen((o) => !o), {
    description: t.search,
    allowInInputs: true,
  })
  const items = useMemo(() => searchItems(lang, go), [lang, go])

  useEffect(() => {
    document.title = titleOf(route)
    document.documentElement.lang = languageOf(lang).htmlLang
  }, [route, lang])
  useFocusOnNavigate(route, scrollerRef)

  const wide = route.page.kind === 'recipe'
  const pageKey = hrefOf({ ...route, anchor: null })
  const currentLang = languageOf(lang)

  return (
    <div className={styles.docs}>
      <a
        className={styles.skip}
        href={`#${MAIN_ID}`}
        onClick={(event) => {
          // Hash routing owns location.hash: move focus directly without rewriting the hash
          event.preventDefault()
          const main = document.getElementById(MAIN_ID)
          const h1 = main?.querySelector<HTMLElement>('h1')
          if (h1) focusHeading(h1)
        }}
      >
        {t.skipToContent}
      </a>

      <header className={styles.topbar}>
        <div className={styles.topbarInner}>
          <span className={styles.menuButton}>
            <IconButton
              size="sm"
              icon="sidebar"
              label={t.openNav}
              onClick={() => setNavOpen(true)}
            />
          </span>
          <a
            className={styles.brand}
            data-vl-state=""
            href={hrefOf({ lang, page: { kind: 'home' } })}
          >
            <span className={styles.mark}>
              <Icon icon="layers" size={16} />
            </span>
            {t.siteName}
            <span className={styles.brandDocs}>{t.docs}</span>
          </a>
          <a
            className={styles.version}
            data-vl-state=""
            href="CHANGELOG.md"
            target="_blank"
            rel="noopener noreferrer"
          >
            v{pkg.version}
          </a>
          <span className={styles.spacer} />
          <button
            type="button"
            className={styles.search}
            aria-label={t.search}
            data-vl-state=""
            onClick={() => setSearchOpen(true)}
          >
            <Icon icon="search" size={15} />
            <span className={styles.searchLabel}>{t.search}</span>
            <span className={styles.searchKey}>
              <Kbd keys="mod+k" />
            </span>
          </button>
          <Dropdown
            trigger={['click']}
            placement="bottomRight"
            menu={{
              items: LANGUAGES.map((l) => ({ key: l.lang, label: l.label })),
              selectedKeys: [lang],
              onClick: ({ key }) => {
                const next = LANGUAGES.find((l) => l.lang === key)?.lang
                if (next && next !== lang) setLanguage(next)
              },
            }}
          >
            <button
              type="button"
              className={styles.langTrigger}
              data-vl-state=""
              aria-label={`${t.language}: ${currentLang.label}`}
            >
              <span>{t.languageShort}</span>
              <Icon icon="chevron-down" size={12} />
            </button>
          </Dropdown>
          <Dropdown
            trigger={['click']}
            placement="bottomRight"
            menu={{
              items: [
                { key: 'light', label: t.light, icon: 'sun' },
                { key: 'dark', label: t.dark, icon: 'moon' },
                { key: 'system', label: t.system, icon: 'monitor' },
                { type: 'divider' },
                ...ACCENT_PRESETS.map((preset) => ({
                  key: `accent:${preset.id}`,
                  label: preset.label[lang],
                  icon: preset.icon,
                })),
                { type: 'divider' },
                { key: 'skin:default', label: t.skinDefault, icon: 'layers' },
                { key: 'skin:liquid-glass', label: t.skinLiquidGlass, icon: 'sparkles' },
              ],
              selectedKeys: [props.colorMode, `accent:${props.accent}`, `skin:${props.skin}`],
              onClick: ({ key }) => {
                if (key.startsWith('skin:')) {
                  const id = key.slice('skin:'.length) as SkinId
                  if (SKIN_IDS.includes(id)) props.onSkinChange(id)
                  return
                }
                if (key.startsWith('accent:')) {
                  const id = key.slice('accent:'.length) as AccentId
                  if (ACCENT_IDS.includes(id)) props.onAccentChange(id)
                  return
                }
                const mode = COLOR_MODES.find((m) => m === key)
                if (mode) props.onColorModeChange(mode)
              },
            }}
          >
            <IconButton
              size="sm"
              icon={MODE_ICONS[props.colorMode]}
              label={`${t.appearance}: ${t[props.colorMode]}`}
            />
          </Dropdown>
          <span className={styles.repo}>
            <IconButton
              size="sm"
              icon={GitHubIcon}
              label={t.repository}
              href={pkg.homepage.replace(/#readme$/, '')}
              target="_blank"
              rel="noopener noreferrer"
            />
          </span>
        </div>
        {/* Reading progress: a scroll-driven hairline in CSS; stays hidden when unsupported */}
        <span className={styles.progress} aria-hidden="true" />
      </header>

      <div id={SCROLLER_ID} className={styles.body} ref={scrollerRef}>
        <div className={styles.layout} data-wide={wide || undefined}>
          <aside className={styles.sidebar} ref={sidebarRef}>
            <Sidebar
              lang={lang}
              current={route.page}
              onSelect={(page) => go(page)}
              scrollerRef={sidebarRef}
            />
          </aside>
          <PageFor key={pageKey} route={route} scrollerRef={scrollerRef} />
        </div>
      </div>

      <Drawer
        open={navOpen}
        onClose={() => setNavOpen(false)}
        placement="left"
        title={`${t.siteName} ${t.docs}`}
        width={300}
      >
        <Sidebar
          lang={lang}
          current={route.page}
          onSelect={(page) => {
            setNavOpen(false)
            go(page)
          }}
        />
      </Drawer>

      <CommandPalette
        open={searchOpen}
        onOpenChange={setSearchOpen}
        items={items}
        placeholder={t.searchPlaceholder}
        emptyText={t.searchEmpty}
        label={t.search}
      />
    </div>
  )
}

/** The root of the site: the theme and the preferences around the shell. */
export function SiteRoot() {
  const route = useHashRoute()
  const [colorMode, setColorMode] = useState(() =>
    readSetting<ColorModePreference>('color-mode', COLOR_MODES, 'system'),
  )
  const [accent, setAccent] = useState(() => readSetting<AccentId>('accent', ACCENT_IDS, 'blue'))
  const [skin, setSkin] = useState(() => readSetting<SkinId>('skin', SKIN_IDS, 'default'))
  const changeColorMode = (mode: ColorModePreference) => {
    setColorMode(mode)
    saveSetting('color-mode', mode)
  }
  const changeAccent = (next: AccentId) => {
    setAccent(next)
    saveSetting('accent', next)
  }
  const changeSkin = (next: SkinId) => {
    setSkin(next)
    saveSetting('skin', next)
  }
  return (
    <ThemeProvider
      theme={themeOf(accent)}
      skin={skin === 'liquid-glass' ? liquidGlassSkin : null}
      colorMode={colorMode}
      onColorModeChange={changeColorMode}
      locale={languageOf(route.lang).locale}
    >
      <App>
        <Shell
          route={route}
          colorMode={colorMode}
          onColorModeChange={changeColorMode}
          accent={accent}
          onAccentChange={changeAccent}
          skin={skin}
          onSkinChange={changeSkin}
        />
      </App>
    </ThemeProvider>
  )
}
