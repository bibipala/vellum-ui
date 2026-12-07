/**
 * Markdown 中的引用标记：`[1]`、`[^1]` 渲染为 Citation（Markdown 设置了 `sources` 时才启用）。
 *
 * 用 marked 的行内扩展在解析阶段识别，输出组件库自己的标签 `<vl-citation data-index="1">`，再由 XMarkdown 的
 * `components` 换成 Citation。原文中直接写的 `<vl-citation>` 属于原始 HTML，已被转义为文字，不会变成引用。
 * 后面紧跟 `(` 的不算（那是链接）；引用定义 `[1]: 地址` 在块级解析时已经处理，不会到这里。对象引用固定，XMarkdown 的解析器不会因此重建。
 * 组件库内部使用，不从入口导出。
 */
import type { XMarkdownProps } from '@ant-design/x-markdown/es/index.js'

type MarkedConfig = NonNullable<XMarkdownProps['config']>

/** 引用标记的写法：`[1]` 或 `[^1]`，编号 1–999；后接 `(` 或 `[` 的属于链接语法，不匹配。 */
const CITATION = /^\[\^?([1-9]\d{0,2})\](?![([])/

/** 标识符字符结尾（如 `arr[1]`）时不把后面的方括号当引用。 */
const IDENT_END = /[A-Za-z0-9_]$/

/** HTML 属性值转义，避免原文进入 `data-raw` 时破坏属性边界。 */
function escapeAttr(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
}

/** 自定义标签名（也是 XMarkdown `components` 中的键）。 */
export const CITATION_TAG = 'vl-citation'

export const CITATION_CONFIG: MarkedConfig = {
  extensions: [
    {
      name: 'vlCitation',
      level: 'inline',
      start(src: string) {
        const i = src.search(/\[\^?[1-9]/)
        return i === -1 ? undefined : i
      },
      tokenizer(src, tokens) {
        // 处于链接文本或图片替代文字内部时不生成引用标签（避免嵌套交互元素或污染 img 的 alt 属性）
        if (this.lexer.state.inLink) return undefined
        const m = CITATION.exec(src)
        if (!m) return undefined
        const prev = tokens.at(-1)
        if (prev && typeof prev.raw === 'string' && IDENT_END.test(prev.raw)) return undefined
        const links = this.lexer.tokens.links
        const key = m[0].slice(1, -1).toLowerCase()
        if (links && Object.hasOwn(links, key)) return undefined
        return { type: 'vlCitation', raw: m[0], index: Number(m[1]) }
      },
      renderer(token) {
        const raw = typeof token.raw === 'string' ? token.raw : `[${Number(token.index)}]`
        return `<${CITATION_TAG} data-index="${Number(token.index)}" data-raw="${escapeAttr(raw)}"></${CITATION_TAG}>`
      },
    },
  ],
}
