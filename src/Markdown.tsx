import { useState, type ReactNode } from 'react'
import { Icon } from './icons'

function inline(text: string, keyBase: string): ReactNode[] {
  const parts = text.split(/(\*\*[^*]+\*\*|`[^`]+`|\*[^*\s][^*]*\*)/g)
  return parts.filter((p) => p !== '').map((p, i) => {
    const key = keyBase + '-' + i
    if (p.startsWith('**') && p.endsWith('**')) return <strong key={key}>{p.slice(2, -2)}</strong>
    if (p.startsWith('`') && p.endsWith('`')) return <code key={key} className="inline-code">{p.slice(1, -1)}</code>
    if (p.startsWith('*') && p.endsWith('*') && p.length > 2) return <em key={key}>{p.slice(1, -1)}</em>
    return <span key={key}>{p}</span>
  })
}

function CodeBlock({ code, lang, onInsert }: { code: string; lang: string; onInsert?: (code: string, lang: string) => void }) {
  const [copied, setCopied] = useState(false)
  const copy = async () => {
    try { await navigator.clipboard.writeText(code) } catch { /* clipboard blocked */ }
    setCopied(true); setTimeout(() => setCopied(false), 1600)
  }
  return (
    <div className="code-block">
      <div className="code-block-head">
        <span className="code-lang">{lang || 'code'}</span>
        <div className="code-actions">
          {onInsert && <button className="mini-btn" onClick={() => onInsert(code, lang)} title="Insert into active editor"><Icon name="code" size={13} /> Insert</button>}
          <button className="mini-btn" onClick={copy} title="Copy code">{copied ? <Icon name="check" size={13} /> : <Icon name="copy" size={13} />} {copied ? 'Copied' : 'Copy'}</button>
        </div>
      </div>
      <pre><code>{code}</code></pre>
    </div>
  )
}

interface Props {
  content: string
  onInsert?: (code: string, lang: string) => void
}

/** Renders the markdown subset NEXORA produces: headings, lists, bold, inline code and fenced code blocks. */
export function Markdown({ content, onInsert }: Props) {
  const blocks: ({ type: 'code'; lang: string; code: string } | { type: 'text'; text: string })[] = []
  const re = /```([\w+-]*)\n([\s\S]*?)```/g
  let last = 0
  let m: RegExpExecArray | null
  while ((m = re.exec(content))) {
    if (m.index > last) blocks.push({ type: 'text', text: content.slice(last, m.index) })
    blocks.push({ type: 'code', lang: m[1] || '', code: m[2].replace(/\n$/, '') })
    last = m.index + m[0].length
  }
  if (last < content.length) blocks.push({ type: 'text', text: content.slice(last) })

  return (
    <div className="md">
      {blocks.map((b, bi) => {
        if (b.type === 'code') return <CodeBlock key={bi} code={b.code} lang={b.lang} onInsert={onInsert} />
        const lines = b.text.split('\n')
        const nodes: ReactNode[] = []
        let list: { ordered: boolean; items: string[] } | null = null
        let table: string[] | null = null
        const flush = () => {
          if (table) {
            const rows = table.filter((r) => !/^\s*\|?[\s:|-]+\|?\s*$/.test(r)).map((r) => r.replace(/^\s*\|/, '').replace(/\|\s*$/, '').split('|').map((c) => c.trim()))
            nodes.push(
              <div key={'tb' + bi + nodes.length} className="md-table-wrap">
                <table className="md-table">
                  {rows.map((cells, ri) => (
                    <tr key={ri}>{cells.map((c, ci) => ri === 0 ? <th key={ci}>{inline(c, 'th' + ri + ci)}</th> : <td key={ci}>{inline(c, 'td' + ri + ci)}</td>)}</tr>
                  ))}
                </table>
              </div>
            )
            table = null
          }
          if (!list) return
          const items = list.items.map((it, i) => <li key={i}>{inline(it, 'li-' + bi + '-' + i)}</li>)
          nodes.push(list.ordered ? <ol key={'l' + bi + nodes.length}>{items}</ol> : <ul key={'l' + bi + nodes.length}>{items}</ul>)
          list = null
        }
        lines.forEach((raw, li) => {
          const line = raw.trimEnd()
          const key = 't' + bi + '-' + li
          if (!line.trim()) { flush(); return }
          if (line.startsWith('|')) {
            if (list) flush()
            if (!table) table = []
            table.push(line)
            return
          }
          const h = line.match(/^(#{1,4})\s+(.*)$/)
          if (h) { flush(); nodes.push(<h4 key={key} className={'md-h md-h' + h[1].length}>{inline(h[2], key)}</h4>); return }
          const ul = line.match(/^\s*[-*]\s+(.*)$/)
          const ol = line.match(/^\s*\d+[.)]\s+(.*)$/)
          if (ul || ol) {
            const ordered = !!ol
            if (!list || list.ordered !== ordered) { flush(); list = { ordered, items: [] } }
            list.items.push((ul ? ul[1] : ol![1]))
            return
          }
          if (line.startsWith('>')) { flush(); nodes.push(<blockquote key={key}>{inline(line.replace(/^>\s?/, ''), key)}</blockquote>); return }
          if (/^[-*_]{3,}$/.test(line.trim())) { flush(); nodes.push(<hr key={key} />); return }
          flush(); nodes.push(<p key={key}>{inline(line, key)}</p>)
        })
        flush()
        return <div key={bi} className="md-block">{nodes}</div>
      })}
    </div>
  )
}
