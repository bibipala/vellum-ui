/**
 * The frame of every page of the site, in the editorial style of the DocsArticle recipe: breadcrumb above a large
 * title, a lede, the body in a column of a comfortable measure, hover section anchors (with monospace folio numbers
 * on guides), previous/next links at the end, and an "On this page" rail with quick actions beside it.
 *
 * The outline is read from the rendered headings (`h2`, `h3`), since Markdown and the examples render after their code
 * has loaded; headings inside live examples and recipes (`data-toc-skip`) are left out.
 */
import { type MouseEvent, type ReactNode, type RefObject, useEffect, useRef, useState } from 'react'
import {
  Breadcrumb,
  type BreadcrumbItem,
  type DocLanguage,
  Icon,
  LinkButton,
  Text,
} from 'vellum-ui'
import {
  createSlugger,
  docFileOf,
  hrefOf,
  parseHash,
  REPOSITORY_URL,
  type SitePage,
} from './routes.ts'
import styles from './site.module.css'
import { TEXT } from './text.ts'

export const MAIN_ID = 'vl-docs-main'
export const SCROLLER_ID = 'vl-docs-scroller'

/** A page of the navigation, linked from another page. */
export interface PageLink {
  readonly page: SitePage
  readonly label: string
}

/** Where a page sits in the navigation: the label of its group, and the pages before and after it. */
export interface PageContext {
  readonly group: string | null
  readonly prev: PageLink | null
  readonly next: PageLink | null
}

export const NO_CONTEXT: PageContext = { group: null, prev: null, next: null }

/**
 * The width of the column: `prose` for guides (a 66ch reading measure, the body one step larger),
 * `reference` for overview, component, API and tokens pages (wide enough for tables), `wide` for live recipes.
 */
export type ArticleWidth = 'prose' | 'reference' | 'wide'

/** A section heading of the page (`h2`, `h3`, `h4`) outside `[data-toc-skip]`, with its deduplicated slug. */
export interface PageHeading {
  readonly slug: string
  readonly text: string
  readonly level: 2 | 3 | 4
  readonly element: HTMLElement
}

interface OutlineEntry extends PageHeading {
  readonly level: 2 | 3
}

/**
 * The section headings (`h2`, `h3`, `h4`) inside `root` outside `[data-toc-skip]`, with deduplicated slugs
 * (`props`, `props-2`, `props-3`). Both the table of contents (`h2`, `h3`) and anchor navigation read from this so
 * their slugs always agree.
 */
export function pageHeadings(root: HTMLElement): PageHeading[] {
  const nextSlug = createSlugger()
  const out: PageHeading[] = []
  for (const h of root.querySelectorAll<HTMLElement>('h2, h3, h4')) {
    if (h.closest('[data-toc-skip]')) continue
    const text = (h.textContent ?? '').trim()
    if (!text) continue
    const level: 2 | 3 | 4 = h.tagName === 'H2' ? 2 : h.tagName === 'H3' ? 3 : 4
    out.push({ slug: nextSlug(text), text, level, element: h })
  }
  return out
}

/** Focuses a heading without scrolling the page twice (headings are not focusable by themselves). */
export function focusHeading(el: HTMLElement) {
  if (!el.hasAttribute('tabindex')) el.setAttribute('tabindex', '-1')
  el.focus({ preventScroll: true })
}

/** Scrolls `scroller` so `el` sits below a comfortable breathing margin, and moves keyboard focus to `el`. */
export function scrollToHeading(scroller: HTMLElement, el: HTMLElement) {
  const gap = Number.parseFloat(getComputedStyle(scroller).getPropertyValue('--vl-space-5')) || 24
  scroller.scrollTop += el.getBoundingClientRect().top - scroller.getBoundingClientRect().top - gap
  focusHeading(el)
}

const SVG_NS = 'http://www.w3.org/2000/svg'

/** Creates the inline hover anchor icon (matching Lucide's `link` at 16px / 1.75 stroke) without any text content. */
function createAnchorLink(href: string, label: string): HTMLAnchorElement {
  const a = document.createElement('a')
  a.setAttribute('data-vl-anchor', '')
  a.className = styles.headingAnchor ?? ''
  a.href = href
  a.setAttribute('aria-label', label)
  const svg = document.createElementNS(SVG_NS, 'svg')
  svg.setAttribute('width', '16')
  svg.setAttribute('height', '16')
  svg.setAttribute('viewBox', '0 0 24 24')
  svg.setAttribute('fill', 'none')
  svg.setAttribute('stroke', 'currentColor')
  svg.setAttribute('stroke-width', '2.625')
  svg.setAttribute('stroke-linecap', 'round')
  svg.setAttribute('stroke-linejoin', 'round')
  svg.setAttribute('aria-hidden', 'true')
  for (const d of [
    'M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71',
    'M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71',
  ]) {
    const path = document.createElementNS(SVG_NS, 'path')
    path.setAttribute('d', d)
    svg.appendChild(path)
  }
  a.appendChild(svg)
  return a
}

/**
 * Reads `h2` and `h3` headings of the body, keeps their `id`s, hover anchor links, and (on guides) folio numbers in
 * sync whenever content mounts or updates.
 */
function useOutline(
  body: RefObject<HTMLDivElement | null>,
  lang: DocLanguage,
  page: SitePage,
  numbered: boolean,
): OutlineEntry[] {
  const [outline, setOutline] = useState<OutlineEntry[]>([])
  useEffect(() => {
    const root = body.current
    if (!root) return
    const t = TEXT[lang]
    const read = () => {
      const headings = pageHeadings(root)
      let h2Index = 0
      for (const h of headings) {
        if (h.element.id !== h.slug) h.element.id = h.slug
        if (h.level === 2) {
          h2Index++
          if (!h.element.hasAttribute('data-vl-heading')) {
            h.element.setAttribute('data-vl-heading', '')
          }
          // Keep the heading's accessible name equal to its title (excluding the nested anchor link's label and any ::before folio number)
          if (h.element.getAttribute('aria-label') !== h.text) {
            h.element.setAttribute('aria-label', h.text)
          }
          if (numbered) {
            const num = String(h2Index).padStart(2, '0')
            if (h.element.getAttribute('data-section-number') !== num) {
              h.element.setAttribute('data-section-number', num)
            }
          } else if (h.element.hasAttribute('data-section-number')) {
            h.element.removeAttribute('data-section-number')
          }
          const href = hrefOf({ lang, page, anchor: h.slug })
          const label = t.linkToSection(h.text)
          const existing = h.element.querySelector<HTMLAnchorElement>(':scope > a[data-vl-anchor]')
          if (!existing) {
            h.element.appendChild(createAnchorLink(href, label))
          } else {
            if (existing.getAttribute('href') !== href) existing.setAttribute('href', href)
            if (existing.getAttribute('aria-label') !== label) {
              existing.setAttribute('aria-label', label)
            }
          }
        }
      }
      const next = headings.filter((h): h is OutlineEntry => h.level === 2 || h.level === 3)
      setOutline((prev) =>
        prev.length === next.length &&
        prev.every(
          (e, i) =>
            e.element === next[i]?.element && e.slug === next[i]?.slug && e.text === next[i]?.text,
        )
          ? prev
          : next,
      )
    }
    read()
    const observer = new MutationObserver(read)
    observer.observe(root, { childList: true, subtree: true })
    return () => observer.disconnect()
  }, [body, lang, page, numbered])
  return outline
}

/**
 * The section in view: the last heading above a line a little below the top of the scrolling area. At the very end
 * of the page the last heading wins, even when it cannot scroll up to that line.
 */
function useActiveSection(
  scrollerRef: RefObject<HTMLElement | null>,
  outline: readonly OutlineEntry[],
): string | null {
  const [active, setActive] = useState<string | null>(null)
  useEffect(() => {
    const scroller = scrollerRef.current
    if (!scroller || outline.length === 0) return
    let frame = 0
    const update = () => {
      frame = 0
      const top = scroller.getBoundingClientRect().top + scroller.clientHeight * 0.2
      const atEnd =
        scroller.scrollHeight > scroller.clientHeight &&
        scroller.scrollTop + scroller.clientHeight >= scroller.scrollHeight - 2
      let current: OutlineEntry | null = atEnd ? (outline.at(-1) ?? null) : null
      if (!current)
        for (const entry of outline) {
          if (entry.element.getBoundingClientRect().top > top) break
          current = entry
        }
      setActive(current ? current.slug : (outline[0]?.slug ?? null))
    }
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(update)
    }
    update()
    scroller.addEventListener('scroll', onScroll, { passive: true })
    return () => {
      scroller.removeEventListener('scroll', onScroll)
      if (frame) cancelAnimationFrame(frame)
    }
  }, [scrollerRef, outline])
  return active
}

function Pager(props: { readonly lang: DocLanguage; readonly context: PageContext }) {
  const t = TEXT[props.lang]
  const { prev, next } = props.context
  if (!prev && !next) return null
  return (
    <nav aria-label={t.pager} className={styles.pager}>
      {prev && (
        <a
          className={styles.pagerLink}
          data-vl-state=""
          data-direction="prev"
          href={hrefOf({ lang: props.lang, page: prev.page })}
        >
          <span className={styles.pagerHint}>
            <Icon icon="arrow-left" size={14} />
            {t.previous}
          </span>
          <span className={styles.pagerTitle}>{prev.label}</span>
        </a>
      )}
      {next && (
        <a
          className={styles.pagerLink}
          data-vl-state=""
          data-direction="next"
          href={hrefOf({ lang: props.lang, page: next.page })}
        >
          <span className={styles.pagerHint}>
            {t.next}
            <Icon icon="arrow-right" size={14} />
          </span>
          <span className={styles.pagerTitle}>{next.label}</span>
        </a>
      )}
    </nav>
  )
}

/** The lede of a page: the sentence or paragraph under the title, larger and quieter than the body. */
export function ArticleLede(props: { readonly children: ReactNode }) {
  return <div className={styles.lede}>{props.children}</div>
}

export function Article(props: {
  readonly lang: DocLanguage
  readonly page: SitePage
  readonly context: PageContext
  readonly scrollerRef: RefObject<HTMLElement | null>
  readonly title: ReactNode
  /** Breadcrumb path shown above the title on non-root pages. */
  readonly breadcrumbs?: readonly BreadcrumbItem[]
  /** Custom editorial hero header (used on the overview home page). */
  readonly hero?: ReactNode
  /** Adds monospace accent folio numbers (`01`, `02`, ...) to `h2` headings (used on guides). */
  readonly numbered?: boolean
  /** The sentence or paragraph under the title, larger and quieter than the body. */
  readonly lede?: ReactNode
  /**
   * Instead of `lede`, a part that renders its own ArticleLede once it is known: the lede of a Markdown page comes with
   * the text of the page, which is downloaded after the title is shown.
   */
  readonly ledeSlot?: ReactNode
  readonly width: ArticleWidth
  readonly children?: ReactNode
}) {
  const t = TEXT[props.lang]
  const body = useRef<HTMLDivElement>(null)
  const numbered = Boolean(props.numbered)
  const outline = useOutline(body, props.lang, props.page, numbered)
  const active = useActiveSection(props.scrollerRef, outline)
  const hasToc = props.width !== 'wide' && outline.filter((e) => e.level === 2).length >= 2
  const docFile = docFileOf(props.lang, props.page)
  const githubFileUrl = docFile ? `${REPOSITORY_URL}/blob/main/${docFile}` : null

  const scrollToTop = () => {
    const scroller = props.scrollerRef.current
    if (!scroller) return
    const reduced =
      typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches
    scroller.scrollTo({ top: 0, behavior: reduced ? 'instant' : 'smooth' })
  }

  // Clicking an already-active heading anchor leaves location.hash unchanged (no hashchange): scroll directly
  const handleBodyClick = (event: MouseEvent<HTMLDivElement>) => {
    if (
      event.defaultPrevented ||
      event.button !== 0 ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey
    ) {
      return
    }
    const anchor = (event.target as HTMLElement | null)?.closest<HTMLAnchorElement>(
      'a[data-vl-anchor]',
    )
    if (!anchor) return
    const href = anchor.getAttribute('href')
    const scroller = props.scrollerRef.current
    const heading = anchor.parentElement
    if (!href || !scroller || !heading) return
    const current = parseHash(globalThis.location.hash)
    if (current && hrefOf(current) === href) {
      event.preventDefault()
      scrollToHeading(scroller, heading)
    }
  }

  const hasFooter = Boolean(props.context.prev || props.context.next || docFile)

  return (
    <>
      <main id={MAIN_ID} className={styles.main} data-toc-present={hasToc || undefined}>
        <article
          className={styles.article}
          data-width={props.width}
          data-numbered={numbered || undefined}
        >
          {props.hero ? (
            props.hero
          ) : (
            <header className={styles.articleHeader}>
              {props.breadcrumbs && props.breadcrumbs.length > 0 && (
                <Breadcrumb items={props.breadcrumbs} />
              )}
              <h1 className={styles.title}>{props.title}</h1>
              {props.lede && <ArticleLede>{props.lede}</ArticleLede>}
              {props.ledeSlot}
            </header>
          )}
          {/* biome-ignore lint/a11y/noStaticElementInteractions: delegated click handler for heading anchor links */}
          {/* biome-ignore lint/a11y/useKeyWithClickEvents: native <a> inside headings handles Enter activation */}
          <div ref={body} className={styles.articleBody} onClick={handleBodyClick}>
            {props.children}
          </div>
          {hasFooter && (
            <footer className={styles.articleFooter}>
              {docFile && (
                <div className={styles.articleMetaLinks} data-has-toc={hasToc || undefined}>
                  <LinkButton
                    icon="file-text"
                    href={docFile}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    {t.viewMarkdown}
                  </LinkButton>
                  {githubFileUrl && (
                    <LinkButton
                      icon="external-link"
                      href={githubFileUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      {t.viewOnGitHub}
                    </LinkButton>
                  )}
                </div>
              )}
              <Pager lang={props.lang} context={props.context} />
            </footer>
          )}
        </article>
      </main>
      {hasToc && (
        <aside className={styles.toc} aria-labelledby="vl-docs-toc-title">
          <Text overline id="vl-docs-toc-title">
            {t.onThisPage}
          </Text>
          <ol className={styles.tocList}>
            {outline.map((e) => {
              const href = hrefOf({ lang: props.lang, page: props.page, anchor: e.slug })
              return (
                <li key={e.slug}>
                  <a
                    className={styles.tocLink}
                    data-level={e.level}
                    aria-current={active === e.slug ? 'location' : undefined}
                    href={href}
                    onClick={(event) => {
                      if (
                        event.defaultPrevented ||
                        event.button !== 0 ||
                        event.metaKey ||
                        event.ctrlKey ||
                        event.shiftKey ||
                        event.altKey
                      ) {
                        return
                      }
                      const scroller = props.scrollerRef.current
                      if (!scroller) return
                      // Clicking an already-active anchor leaves the hash unchanged (no hashchange): scroll directly
                      const current = parseHash(globalThis.location.hash)
                      if (current && hrefOf(current) === href) {
                        event.preventDefault()
                        scrollToHeading(scroller, e.element)
                      }
                    }}
                  >
                    {e.text}
                  </a>
                </li>
              )
            })}
          </ol>
          <div className={styles.tocActions}>
            <LinkButton icon="arrow-up" onClick={scrollToTop}>
              {t.backToTop}
            </LinkButton>
            {docFile && (
              <LinkButton icon="file-text" href={docFile} target="_blank" rel="noopener noreferrer">
                {t.viewMarkdown}
              </LinkButton>
            )}
            {githubFileUrl && (
              <LinkButton
                icon="external-link"
                href={githubFileUrl}
                target="_blank"
                rel="noopener noreferrer"
              >
                {t.viewOnGitHub}
              </LinkButton>
            )}
          </div>
        </aside>
      )}
    </>
  )
}
