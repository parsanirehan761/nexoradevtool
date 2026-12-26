import { useMemo, useRef } from 'react'

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

const KEYWORDS = 'const|let|var|function|return|if|else|for|while|do|switch|case|break|continue|import|from|export|default|async|await|new|class|extends|implements|interface|type|enum|public|private|protected|static|final|void|int|boolean|string|number|any|true|false|null|undefined|this|super|def|lambda|None|True|False|elif|pass|print|try|catch|except|finally|throw|throws|SELECT|FROM|WHERE|INSERT|UPDATE|DELETE|CREATE|TABLE|JOIN|ORDER|BY|GROUP|LIMIT'

export function highlight(code: string, lang: string): string {
  const commentExtra = lang === 'python' ? '|#[^\\n]*' : ''
  const re = new RegExp(
    '(\\/\\/[^\\n]*|\\/\\*[\\s\\S]*?\\*\\/' + commentExtra + ')|("(?:[^"\\\\]|\\\\.)*"|\'(?:[^\'\\\\]|\\\\.)*\'|`(?:[^`\\\\]|\\\\.)*`)|\\b(\\d+(?:\\.\\d+)?)\\b|\\b(' + KEYWORDS + ')\\b|\\b([A-Za-z_$][\\w$]*(?=\\s*\\())|(<\\/?[A-Za-z][\\w.-]*|\\/?>)',
    'g'
  )
  let out = ''
  let last = 0
  let m: RegExpExecArray | null
  while ((m = re.exec(code))) {
    out += esc(code.slice(last, m.index))
    const cls = m[1] ? 'c' : m[2] ? 's' : m[3] ? 'n' : m[4] ? 'k' : m[5] ? 'f' : 't'
    out += '<span class="tok-' + cls + '">' + esc(m[0]) + '</span>'
    last = m.index + m[0].length
  }
  out += esc(code.slice(last))
  return out
}

interface Props {
  value: string
  onChange: (v: string) => void
  language: string
  fileName: string
  readOnly?: boolean
}

/** Lightweight code editor: syntax-highlighted layer + transparent textarea (sync scroll), line numbers. */
export function CodeEditor({ value, onChange, language, fileName }: Props) {
  const taRef = useRef<HTMLTextAreaElement>(null)
  const preRef = useRef<HTMLPreElement>(null)
  const gutterRef = useRef<HTMLDivElement>(null)
  const html = useMemo(() => highlight(value, language) + '\n', [value, language])
  const lineCount = useMemo(() => value.split('\n').length, [value])

  const sync = () => {
    const ta = taRef.current, pre = preRef.current, g = gutterRef.current
    if (!ta || !pre) return
    pre.scrollTop = ta.scrollTop
    pre.scrollLeft = ta.scrollLeft
    if (g) g.style.transform = `translateY(${-ta.scrollTop}px)`
  }

  const onKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Tab') {
      e.preventDefault()
      const ta = e.currentTarget
      const start = ta.selectionStart, end = ta.selectionEnd
      const next = value.slice(0, start) + '  ' + value.slice(end)
      onChange(next)
      requestAnimationFrame(() => { ta.selectionStart = ta.selectionEnd = start + 2 })
    }
  }

  return (
    <div className="editor" data-lang={language}>
      <div className="editor-gutter" aria-hidden="true">
        <div ref={gutterRef} className="editor-gutter-inner">
          {Array.from({ length: lineCount }, (_, i) => <span key={i}>{i + 1}</span>)}
        </div>
      </div>
      <div className="editor-code">
        <pre ref={preRef} className="editor-highlight" aria-hidden="true"><code dangerouslySetInnerHTML={{ __html: html }} /></pre>
        <textarea
          ref={taRef}
          className="editor-input"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onScroll={sync}
          onKeyDown={onKeyDown}
          spellCheck={false}
          autoCapitalize="off"
          autoCorrect="off"
          wrap="off"
          aria-label={`Code editor: ${fileName}`}
        />
      </div>
    </div>
  )
}
