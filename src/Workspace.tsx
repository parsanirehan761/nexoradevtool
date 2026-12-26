import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Icon, Logo } from './icons'
import { CodeEditor } from './Editor'
import { Markdown } from './Markdown'
import {
  api, getStatus, streamChat, MODE_META, LANG_LABEL, timeAgo,
  type Status, type ModelInfo, type Conversation, type ChatMessage, type Project, type ProjectFile, type Mode, type Usage,
} from './lib/api'

type SidebarView = 'files' | 'chats' | 'bridge' | 'usage'

const MODES: Mode[] = ['chat', 'explain', 'fix', 'optimize', 'tests', 'docs', 'review', 'plan']

const QUICK: { label: string; mode: Mode; prompt: string; icon: string }[] = [
  { label: 'Explain this file', mode: 'explain', prompt: 'Explain this file step by step.', icon: 'book' },
  { label: 'Find and fix bugs', mode: 'fix', prompt: 'Find bugs in this code and propose a safe fix.', icon: 'bug' },
  { label: 'Generate unit tests', mode: 'tests', prompt: 'Generate unit tests for this code.', icon: 'shield' },
  { label: 'Review this file', mode: 'review', prompt: 'Review this file and list issues by severity.', icon: 'target' },
  { label: 'Plan a refactor', mode: 'plan', prompt: 'Plan a refactor of this code without changing its behaviour.', icon: 'command' },
  { label: 'Optimize performance', mode: 'optimize', prompt: 'Optimize this code for readability and performance.', icon: 'zap' },
]

/* ---------- line diff (LCS) for the review-before-apply modal ---------- */
type DiffRow = { type: 'same' | 'add' | 'del'; text: string; oldNo?: number; newNo?: number }
function lineDiff(before: string, after: string): { rows: DiffRow[]; added: number; removed: number } {
  const A = before.split('\n'), B = after.split('\n')
  const n = A.length, m = B.length
  const rows: DiffRow[] = []
  let added = 0, removed = 0
  if (n * m > 250000) {
    A.forEach((t, i) => { rows.push({ type: 'del', text: t, oldNo: i + 1 }); removed++ })
    B.forEach((t, i) => { rows.push({ type: 'add', text: t, newNo: i + 1 }); added++ })
    return { rows, added, removed }
  }
  const dp: Uint16Array[] = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1))
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) {
    dp[i][j] = A[i] === B[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1])
  }
  let i = 0, j = 0
  while (i < n && j < m) {
    if (A[i] === B[j]) { rows.push({ type: 'same', text: A[i], oldNo: i + 1, newNo: j + 1 }); i++; j++ }
    else if (dp[i + 1][j] >= dp[i][j + 1]) { rows.push({ type: 'del', text: A[i], oldNo: i + 1 }); removed++; i++ }
    else { rows.push({ type: 'add', text: B[j], newNo: j + 1 }); added++; j++ }
  }
  while (i < n) { rows.push({ type: 'del', text: A[i], oldNo: i + 1 }); removed++; i++ }
  while (j < m) { rows.push({ type: 'add', text: B[j], newNo: j + 1 }); added++; j++ }
  return { rows, added, removed }
}

const fileIcon = (lang: string) => (lang === 'tsx' || lang === 'jsx' ? '⚛' : lang === 'ts' || lang === 'js' ? 'TS' : lang === 'java' ? '☕' : lang === 'python' ? 'PY' : lang === 'md' || lang === 'markdown' ? 'M↓' : '{}')
const baseName = (p: string) => p.split('/').pop() || p
const FALLBACK_MODELS: ModelInfo[] = [
  { id: 'nexora-mini', name: 'Nexora Mini', provider: 'demo', tag: 'Fast', desc: 'Instant answers, demo mode' },
  { id: 'nexora-pro', name: 'Nexora Pro', provider: 'demo', tag: 'Deep', desc: 'Structured long answers, demo mode' },
]

export function Workspace({ navigate, theme, toggleTheme }: { navigate: (p: string) => void; theme: string; toggleTheme: () => void }) {
  /* ---------- server state ---------- */
  const [status, setStatus] = useState<Status | null>(null)
  const [model, setModel] = useState('nexora-mini')
  const [mode, setMode] = useState<Mode>('chat')
  const [project, setProject] = useState<Project | null>(null)
  const [conversations, setConversations] = useState<Conversation[]>([])
  const [usage, setUsage] = useState<Usage | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)

  /* ---------- editor state ---------- */
  const [files, setFiles] = useState<Record<string, string>>({})
  const [dirty, setDirty] = useState<Record<string, boolean>>({})
  const [tabs, setTabs] = useState<string[]>(['src/App.tsx'])
  const [activePath, setActivePath] = useState('src/App.tsx')

  /* ---------- chat state ---------- */
  const [activeConvId, setActiveConvId] = useState<string | null>(null)
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [input, setInput] = useState('')
  const [streaming, setStreaming] = useState(false)
  const [notices, setNotices] = useState<string[]>([])
  const [attach, setAttach] = useState(true)
  const [lastTokens, setLastTokens] = useState(0)

  /* ---------- layout state ---------- */
  const [view, setView] = useState<SidebarView>('files')
  // On phones the panels are overlays, so start with the editor visible.
  const wideScreen = () => typeof window === 'undefined' || window.innerWidth >= 900
  const [sidebarOpen, setSidebarOpen] = useState(wideScreen)
  const [chatOpen, setChatOpen] = useState(wideScreen)
  const [sidebarW, setSidebarW] = useState(250)
  const [chatW, setChatW] = useState(400)
  const [convQuery, setConvQuery] = useState('')
  const [paletteOpen, setPaletteOpen] = useState(false)
  const [paletteQ, setPaletteQ] = useState('')
  const [toast, setToast] = useState<string | null>(null)
  const [diff, setDiff] = useState<{ path: string; before: string; after: string; lang: string } | null>(null)

  const inputRef = useRef<HTMLTextAreaElement>(null)
  const chatEndRef = useRef<HTMLDivElement>(null)
  const abortRef = useRef<AbortController | null>(null)
  const toastTimer = useRef<number | null>(null)
  const paletteInputRef = useRef<HTMLInputElement>(null)

  const models = status?.models?.length ? status.models : FALLBACK_MODELS
  const providerName = status?.provider === 'live' ? 'Live provider' : 'Demo engine'

  const showToast = useCallback((msg: string) => {
    setToast(msg)
    if (toastTimer.current) window.clearTimeout(toastTimer.current)
    toastTimer.current = window.setTimeout(() => setToast(null), 2600)
  }, [])

  /* ---------- boot ---------- */
  useEffect(() => {
    let alive = true
    getStatus().then((s) => { if (alive) { setStatus(s); setModel(s.defaultModel) } })
    api<{ projects: Project[] }>('/api/projects').then((res) => {
      if (!alive) return
      const p = res.projects[0]
      if (!p) return
      setProject(p)
      const seed: Record<string, string> = {}
      p.files.forEach((f) => { seed[f.path] = f.content })
      try {
        const saved = JSON.parse(localStorage.getItem('nexora-files') || '{}')
        for (const k of Object.keys(saved)) if (k in seed) seed[k] = saved[k]
      } catch { /* ignore */ }
      setFiles(seed)
      setTabs(['src/App.tsx'].filter((t) => t in seed).concat(p.files[0] && !('src/App.tsx' in seed) ? [p.files[0].path] : []))
      setActivePath('src/App.tsx' in seed ? 'src/App.tsx' : p.files[0]?.path || '')
    }).catch(() => setLoadError('The NEXORA API is not reachable right now. Chat and project files need the Worker backend.'))
    refreshConversations(); refreshUsage()
    return () => { alive = false; abortRef.current?.abort() }
  }, [])

  const refreshConversations = useCallback(() => {
    api<{ conversations: Conversation[] }>('/api/conversations').then((r) => setConversations(r.conversations)).catch(() => {})
  }, [])
  const refreshUsage = useCallback(() => {
    api<Usage>('/api/usage').then(setUsage).catch(() => {})
  }, [])

  /* ---------- derived ---------- */
  const projectFiles: ProjectFile[] = project?.files || []
  const activeFile = projectFiles.find((f) => f.path === activePath)
  const language = activeFile?.language || 'ts'
  const fileValue = files[activePath] ?? activeFile?.content ?? ''
  const activeConv = conversations.find((c) => c.id === activeConvId)
  const totalTokens = usage?.tokens ?? 0
  const grouped = useMemo(() => {
    const map = new Map<string, ProjectFile[]>()
    for (const f of projectFiles) {
      const dir = f.path.includes('/') ? f.path.slice(0, f.path.lastIndexOf('/')) : ''
      if (!map.has(dir)) map.set(dir, [])
      map.get(dir)!.push(f)
    }
    // Root files first, then folders parent-before-child so a root file never
    // appears to live inside the last folder group.
    return [...map.entries()].sort(([a], [b]) => {
      if (a === b) return 0
      if (!a) return -1
      if (!b) return 1
      return a.localeCompare(b)
    })
  }, [projectFiles])
  const filteredConvs = conversations.filter((c) => c.title.toLowerCase().includes(convQuery.trim().toLowerCase()))

  useEffect(() => {
    // Don't scroll the welcome screen — only keep the conversation pinned to the newest message.
    if (!messages.length) return
    chatEndRef.current?.scrollIntoView({ block: 'end', behavior: streaming ? 'auto' : 'smooth' })
  }, [messages.length, streaming, notices.length])

  /* ---------- file actions ---------- */
  const openFile = useCallback((path: string) => {
    setTabs((prev) => (prev.includes(path) ? prev : [...prev, path]))
    setActivePath(path)
  }, [])
  const closeTab = (path: string) => {
    setTabs((prev) => {
      const next = prev.filter((p) => p !== path)
      if (path === activePath) setActivePath(next[next.length - 1] || '')
      return next.length ? next : []
    })
  }
  const updateFile = (value: string) => {
    if (!activePath) return
    setFiles((prev) => ({ ...prev, [activePath]: value }))
    setDirty((prev) => ({ ...prev, [activePath]: true }))
  }
  const saveFile = useCallback(() => {
    if (!activePath || !dirty[activePath]) return
    try {
      const saved = JSON.parse(localStorage.getItem('nexora-files') || '{}')
      saved[activePath] = files[activePath]
      localStorage.setItem('nexora-files', JSON.stringify(saved))
    } catch { /* storage blocked */ }
    setDirty((prev) => ({ ...prev, [activePath]: false }))
    showToast(`Saved ${activePath} in this browser · copy to your repo to persist on disk`)
  }, [activePath, dirty, files, showToast])

  /* ---------- diff + apply ---------- */
  const proposeCode = (code: string, lang: string) => {
    const path = activePath || 'src/App.tsx'
    setDiff({ path, before: fileValue, after: code, lang })
  }
  const diffResult = useMemo(() => (diff ? lineDiff(diff.before, diff.after) : null), [diff])
  const applyDiff = () => {
    if (!diff) return
    setFiles((prev) => ({ ...prev, [diff.path]: diff.after }))
    setDirty((prev) => ({ ...prev, [diff.path]: true }))
    openFile(diff.path)
    setDiff(null); setChatOpen(true)
    showToast(`Applied to ${diff.path} — review, then press Ctrl+S to save`)
  }

  /* ---------- chat actions ---------- */
  const stopStream = useCallback(() => {
    abortRef.current?.abort()
    abortRef.current = null
    setStreaming(false)
    setMessages((prev) => {
      const next = [...prev]
      const last = next[next.length - 1]
      if (last && last.role === 'assistant' && last.pending) {
        next[next.length - 1] = { ...last, pending: false, content: last.content || '*Stopped before an answer was generated.*' }
      }
      return next
    })
    refreshConversations()
  }, [refreshConversations])

  const newChat = useCallback(() => {
    if (abortRef.current) abortRef.current.abort()
    abortRef.current = null; setStreaming(false)
    setActiveConvId(null); setMessages([]); setNotices([]); setInput('')
    setChatOpen(true); setView((v) => (v === 'chats' ? 'chats' : v))
    setTimeout(() => inputRef.current?.focus(), 30)
  }, [])

  const openConversation = async (id: string) => {
    if (abortRef.current) abortRef.current.abort()
    abortRef.current = null; setStreaming(false)
    try {
      const r = await api<{ conversation: Conversation; messages: ChatMessage[] }>('/api/conversations/' + id)
      setActiveConvId(id)
      setMessages(r.messages.map((m) => ({ ...m })))
      setNotices([]); setChatOpen(true)
      const lastMode = r.conversation.mode as Mode
      if (MODES.includes(lastMode)) setMode(lastMode)
    } catch (e: any) {
      showToast(e?.message || 'Could not open that conversation')
    }
  }

  const deleteConversation = async (e: React.MouseEvent, id: string) => {
    e.stopPropagation()
    try {
      await api('/api/conversations/' + id, { method: 'DELETE' })
      if (id === activeConvId) { setActiveConvId(null); setMessages([]); setNotices([]) }
      refreshConversations(); refreshUsage()
      showToast('Conversation deleted')
    } catch { showToast('Could not delete conversation') }
  }

  const send = async (textArg?: string, modeArg?: Mode) => {
    const content = (textArg ?? input).trim()
    if (!content || streaming) return
    const useMode = modeArg ?? mode
    if (modeArg) setMode(modeArg)
    let convId = activeConvId
    const ctx = attach && activeFile ? { fileName: activePath, language, code: fileValue.slice(0, 8000) } : undefined
    setNotices([]); setInput('')
    setMessages((prev) => [...prev, { role: 'user', content }, { role: 'assistant', content: '', pending: true, model: model }])
    setStreaming(true)
    const controller = new AbortController()
    abortRef.current = controller
    try {
      await streamChat({ conversationId: convId, message: content, mode: useMode, model, context: ctx }, {
        onMeta: (d) => { if (d.conversationId !== convId) { convId = d.conversationId; setActiveConvId(d.conversationId) } },
        onDelta: (t) => setMessages((prev) => {
          const next = [...prev]; const last = next[next.length - 1]
          if (last && last.role === 'assistant' && last.pending) next[next.length - 1] = { ...last, content: last.content + t }
          return next
        }),
        onNotice: (t) => setNotices((prev) => (prev.includes(t) ? prev : [...prev, t])),
        onDone: (d) => {
          setLastTokens(d.tokens)
          setMessages((prev) => {
            const next = [...prev]; const last = next[next.length - 1]
            if (last && last.role === 'assistant') next[next.length - 1] = { ...last, pending: false, tokens: d.tokens, model: d.modelUsed }
            return next
          })
        },
        onError: (m) => setMessages((prev) => {
          const next = [...prev]; const last = next[next.length - 1]
          if (last && last.role === 'assistant') next[next.length - 1] = { ...last, pending: false, content: last.content || '⚠ ' + m }
          return next
        }),
      }, controller.signal)
    } catch (e: any) {
      if (e?.name !== 'AbortError') {
        setMessages((prev) => {
          const next = [...prev]; const last = next[next.length - 1]
          if (last && last.role === 'assistant' && last.pending) next[next.length - 1] = { ...last, pending: false, content: last.content || '⚠ ' + (e?.message || 'Could not reach the NEXORA API.') }
          return next
        })
      }
    } finally {
      if (abortRef.current === controller) { abortRef.current = null; setStreaming(false) }
      refreshConversations(); refreshUsage()
    }
  }

  const regenerate = (index: number) => {
    if (streaming) return
    let userText = ''
    for (let i = index; i >= 0; i--) if (messages[i].role === 'user') { userText = messages[i].content; break }
    if (!userText) return
    setMessages((prev) => prev.slice(0, index))
    setTimeout(() => send(userText), 30)
  }

  const quick = (q: { mode: Mode; prompt: string }) => send(q.prompt, q.mode)

  /* ---------- command palette commands ---------- */
  const commands = useMemo(() => [
    { label: 'New conversation', hint: 'chat', icon: 'plus', run: newChat },
    { label: 'Focus AI chat', hint: 'Ctrl L', icon: 'chat', run: () => { setChatOpen(true); setTimeout(() => inputRef.current?.focus(), 40) } },
    { label: 'Explain active file', hint: 'AI', icon: 'book', run: () => { setChatOpen(true); send('Explain this file step by step.', 'explain') } },
    { label: 'Find and fix bugs', hint: 'AI', icon: 'bug', run: () => { setChatOpen(true); send('Find bugs in this code and propose a safe fix.', 'fix') } },
    { label: 'Generate unit tests', hint: 'AI', icon: 'shield', run: () => { setChatOpen(true); send('Generate unit tests for this code.', 'tests') } },
    { label: 'Review active file', hint: 'AI', icon: 'target', run: () => { setChatOpen(true); send('Review this file and list issues by severity.', 'review') } },
    { label: 'Plan a change (agent mode)', hint: 'AI', icon: 'command', run: () => { setChatOpen(true); send('Plan a safe change for this code.', 'plan') } },
    { label: 'Save active file', hint: 'Ctrl S', icon: 'check', run: saveFile },
    { label: 'Toggle sidebar', hint: 'Ctrl B', icon: 'panelLeft', run: () => setSidebarOpen((v) => !v) },
    { label: 'Toggle AI panel', hint: 'Ctrl J', icon: 'panelRight', run: () => setChatOpen((v) => !v) },
    { label: 'Switch light / dark theme', hint: 'theme', icon: theme === 'dark' ? 'sun' : 'moon', run: toggleTheme },
    { label: 'View Context Bridge', hint: 'panel', icon: 'plug', run: () => { setView('bridge'); setSidebarOpen(true) } },
    { label: 'Usage & limits', hint: 'panel', icon: 'gauge', run: () => { setView('usage'); setSidebarOpen(true) } },
    { label: 'Back to landing page', hint: 'page', icon: 'globe', run: () => navigate('/') },
  ], [newChat, saveFile, theme, toggleTheme, navigate, streaming, activePath]) // eslint-disable-line react-hooks/exhaustive-deps
  const filteredCommands = commands.filter((c) => c.label.toLowerCase().includes(paletteQ.trim().toLowerCase()))

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const mod = e.ctrlKey || e.metaKey
      const key = e.key.toLowerCase()
      if (mod && key === 'k') { e.preventDefault(); setPaletteOpen(true); setPaletteQ(''); setTimeout(() => paletteInputRef.current?.focus(), 30) }
      else if (mod && e.shiftKey && key === 'p') { e.preventDefault(); setPaletteOpen(true); setPaletteQ(''); setTimeout(() => paletteInputRef.current?.focus(), 30) }
      else if (mod && key === 'l') { e.preventDefault(); setChatOpen(true); setTimeout(() => inputRef.current?.focus(), 40) }
      else if (mod && key === 's') { e.preventDefault(); saveFile() }
      else if (mod && key === 'b') { e.preventDefault(); setSidebarOpen((v) => !v) }
      else if (mod && key === 'j') { e.preventDefault(); setChatOpen((v) => !v) }
      else if (e.key === 'Escape') { setPaletteOpen(false); setDiff(null) }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [saveFile])

  /* ---------- resizers ---------- */
  const startResize = (kind: 'sidebar' | 'chat', e: React.PointerEvent) => {
    e.preventDefault()
    const startX = e.clientX
    const startW = kind === 'sidebar' ? sidebarW : chatW
    const move = (ev: PointerEvent) => {
      if (kind === 'sidebar') setSidebarW(Math.max(196, Math.min(380, startW + ev.clientX - startX)))
      else setChatW(Math.max(320, Math.min(640, startW - (ev.clientX - startX))))
    }
    const up = () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up) }
    window.addEventListener('pointermove', move); window.addEventListener('pointerup', up)
  }

  const openSidebarView = (v: SidebarView) => {
    if (view === v && sidebarOpen) setSidebarOpen(false)
    else { setView(v); setSidebarOpen(true) }
  }

  const copyText = async (text: string, msg: string) => {
    try { await navigator.clipboard.writeText(text); showToast(msg) } catch { showToast('Copy was blocked by the browser') }
  }

  return (
    <div className="ws" data-view={view}>
      {/* ================= title bar ================= */}
      <header className="ws-top">
        <div className="ws-top-left">
          <button className="brand brand-btn" onClick={() => navigate('/')} title="Back to landing page">
            <Logo size={20} /><span>NEXORA <b>AI</b></span>
          </button>
          <span className="ws-sep" />
          <button className="icon-btn only-mobile" onClick={() => setSidebarOpen((v) => !v)} aria-label="Toggle sidebar"><Icon name="panelLeft" /></button>
          <span className="ws-project" title="Current project"><Icon name="branch" size={13} /> {project?.name || 'nexora-web'} <span className="ws-project-sub">/{activeConv ? activeConv.title : 'new chat'}</span></span>
        </div>
        <button className="ws-search" onClick={() => { setPaletteOpen(true); setPaletteQ(''); setTimeout(() => paletteInputRef.current?.focus(), 30) }}>
          <Icon name="search" size={14} /><span>Search or run a command…</span><kbd>Ctrl K</kbd>
        </button>
        <div className="ws-top-right">
          <span className={'provider-pill ' + (status?.provider === 'live' ? 'live' : 'demo')} title="Active AI engine"><span className="pulse-dot" /> {providerName}</span>
          <button className="icon-btn" onClick={toggleTheme} aria-label="Toggle theme" title="Toggle theme"><Icon name={theme === 'dark' ? 'sun' : 'moon'} /></button>
          <button className="icon-btn" onClick={() => navigate('/')} aria-label="Landing page" title="Landing page"><Icon name="globe" /></button>
          <span className="ws-avatar" title="Local demo developer">NX</span>
        </div>
      </header>

      <div className="ws-body">
        {/* ================= activity bar ================= */}
        <nav className="ws-activity" aria-label="Workspace views">
          {([
            ['files', 'files', 'Explorer & project files'],
            ['chats', 'chat', 'Conversations'],
            ['bridge', 'plug', 'NEXORA Context Bridge'],
            ['usage', 'gauge', 'Usage & limits'],
          ] as [SidebarView, string, string][]).map(([id, icon, label]) => (
            <button key={id} className={'activity-btn' + (view === id && sidebarOpen ? ' active' : '')} onClick={() => openSidebarView(id)} title={label} aria-label={label}>
              <Icon name={icon} size={20} />
            </button>
          ))}
          <div className="ws-activity-spacer" />
          <button className="activity-btn" onClick={toggleTheme} title="Toggle theme" aria-label="Toggle theme"><Icon name={theme === 'dark' ? 'sun' : 'moon'} size={19} /></button>
          <button className="activity-btn" onClick={() => { setPaletteOpen(true); setPaletteQ('') }} title="Command palette (Ctrl+Shift+P)" aria-label="Command palette"><Icon name="settings" size={19} /></button>
        </nav>

        {/* ================= sidebar ================= */}
        {sidebarOpen && (
          <aside className="ws-sidebar" style={{ width: sidebarW }}>
            {view === 'files' && (
              <>
                <div className="side-head"><span>Explorer</span><span className="side-count">{projectFiles.length} files</span></div>
                <div className="side-project"><Icon name="files" size={13} /> {project?.name || 'nexora-web'} <span className="side-badge">demo index</span></div>
                <div className="file-tree">
                  {grouped.map(([dir, items]) => (
                    <div key={dir || 'root'} className="tree-group">
                      {dir && <div className="tree-folder"><Icon name="chevron" size={12} /> {dir}</div>}
                      {items.map((f) => (
                        <button key={f.path} className={'tree-file' + (f.path === activePath ? ' active' : '')} onClick={() => { openFile(f.path); if (window.innerWidth < 900) setSidebarOpen(false) }} title={f.path}>
                          <span className="tree-icon" data-lang={f.language}>{fileIcon(f.language)}</span>
                          <span className="tree-name">{baseName(f.path)}</span>
                          {dirty[f.path] && <span className="tree-dirty" title="Unsaved changes" />}
                        </button>
                      ))}
                    </div>
                  ))}
                  {!projectFiles.length && <div className="side-empty">{loadError || 'Loading project…'}</div>}
                </div>
                <div className="side-context">
                  <div className="side-context-head"><Icon name="attach" size={13} /> Active context</div>
                  <label className="switch-row">
                    <input type="checkbox" checked={attach} onChange={(e) => setAttach(e.target.checked)} />
                    <span className="switch" aria-hidden="true" />
                    <span className="switch-label">{activePath ? baseName(activePath) : 'No file open'}</span>
                  </label>
                  <p>Attached files are sent to the AI with your next message. Uncheck to ask without project context.</p>
                </div>
              </>
            )}

            {view === 'chats' && (
              <>
                <div className="side-head"><span>Conversations</span><button className="mini-btn" onClick={newChat}><Icon name="plus" size={13} /> New</button></div>
                <div className="side-search"><Icon name="search" size={13} /><input value={convQuery} onChange={(e) => setConvQuery(e.target.value)} placeholder="Search conversations" /></div>
                <div className="conv-list">
                  {filteredConvs.map((c) => (
                    <div key={c.id} className={'conv-item' + (c.id === activeConvId ? ' active' : '')} onClick={() => { openConversation(c.id); if (window.innerWidth < 900) setSidebarOpen(false) }} role="button" tabIndex={0} onKeyDown={(e) => e.key === 'Enter' && openConversation(c.id)}>
                      <Icon name="chat" size={14} />
                      <div className="conv-body"><b>{c.title}</b><small>{MODE_META[c.mode as Mode]?.label || c.mode} · {c.message_count ?? 0} messages · {timeAgo(c.updated_at)}</small></div>
                      <button className="conv-del" onClick={(e) => deleteConversation(e, c.id)} title="Delete conversation" aria-label="Delete conversation"><Icon name="trash" size={13} /></button>
                    </div>
                  ))}
                  {!filteredConvs.length && <div className="side-empty">No conversations yet. Ask something in the AI panel and it will be saved here.</div>}
                </div>
              </>
            )}

            {view === 'bridge' && (
              <div className="bridge-panel">
                <div className="side-head"><span>Context Bridge</span></div>
                <div className="bridge-card">
                  <span className="bridge-ico"><Icon name="plug" size={16} /></span>
                  <b>One conversation. Two clients.</b>
                  <p>Conversations are stored on the shared backend, so the web workspace and NEXORA for VS Code continue from the same history.</p>
                </div>
                <ol className="bridge-steps">
                  <li><b>Web</b><span>Start any conversation here — it is saved automatically.</span></li>
                  <li><b>VS Code</b><span>Open the NEXORA sidebar in the extension and load the conversation.</span></li>
                  <li><b>Context</b><span>Attach a selection from the editor and continue the same thread.</span></li>
                </ol>
                <div className="bridge-endpoint">
                  <span>API base URL</span>
                  <code>{typeof location !== 'undefined' ? location.origin : ''}</code>
                  <button className="mini-btn" onClick={() => copyText(location.origin, 'API base URL copied')}><Icon name="copy" size={12} /> Copy</button>
                </div>
                <div className="bridge-connect"><span className="conn-dot on" /> Web workspace · connected</div>
                <div className="bridge-connect"><span className="conn-dot" /> VS Code extension · source in <code>extensions/vscode</code></div>
                <p className="bridge-note">The extension is scaffolded in this repo. Build the VSIX and point it at this API URL to test the bridge end to end.</p>
              </div>
            )}

            {view === 'usage' && (
              <div className="usage-panel">
                <div className="side-head"><span>Usage</span><button className="mini-btn" onClick={refreshUsage} title="Refresh usage"><Icon name="refresh" size={12} /></button></div>
                <div className="usage-grid">
                  <div className="usage-card"><span>Requests</span><b>{usage?.requests ?? 0}</b></div>
                  <div className="usage-card"><span>Tokens (est.)</span><b>{totalTokens.toLocaleString()}</b></div>
                  <div className="usage-card"><span>Conversations</span><b>{usage?.conversations ?? 0}</b></div>
                  <div className="usage-card"><span>Last answer</span><b>{lastTokens || '—'}</b></div>
                </div>
                <div className="usage-models">
                  <span className="usage-title">By model</span>
                  {(usage?.byModel || []).map((m) => (
                    <div key={m.model} className="usage-row"><b>{m.model}</b><span>{m.requests} req · {Number(m.tokens).toLocaleString()} tok</span></div>
                  ))}
                  {!(usage?.byModel || []).length && <p className="bridge-note">No requests yet this session. Usage is logged in D1 after every answer.</p>}
                </div>
                <p className="bridge-note">Token counts are estimates (~4 characters per token) and stored in the shared database.</p>
              </div>
            )}
            <div className="resizer resizer-right" onPointerDown={(e) => startResize('sidebar', e)} />
          </aside>
        )}

        {/* ================= main editor ================= */}
        <main className="ws-main">
          {activePath ? (
            <>
              <div className="tabbar">
                {tabs.map((p) => (
                  <div key={p} className={'tab' + (p === activePath ? ' active' : '')} onClick={() => setActivePath(p)} role="tab" aria-selected={p === activePath}>
                    <span className="tree-icon" data-lang={projectFiles.find((f) => f.path === p)?.language || 'ts'}>{fileIcon(projectFiles.find((f) => f.path === p)?.language || 'ts')}</span>
                    <span>{baseName(p)}</span>
                    {dirty[p] && <span className="tree-dirty" />}
                    <button className="tab-close" onClick={(e) => { e.stopPropagation(); closeTab(p) }} aria-label={'Close ' + baseName(p)}><Icon name="x" size={12} /></button>
                  </div>
                ))}
                <div className="tabbar-spacer" />
                <button className="icon-btn sm" onClick={() => setSidebarOpen((v) => !v)} title="Toggle sidebar (Ctrl+B)" aria-label="Toggle sidebar"><Icon name="panelLeft" size={15} /></button>
                <button className="icon-btn sm" onClick={() => setChatOpen((v) => !v)} title="Toggle AI panel (Ctrl+J)" aria-label="Toggle AI panel"><Icon name="panelRight" size={15} /></button>
              </div>
              <div className="breadcrumb">
                {activePath.split('/').map((seg, i, arr) => (
                  <span key={i}>{seg}{i < arr.length - 1 && <Icon name="chevron" size={11} style={{ transform: 'rotate(-90deg)' }} />}</span>
                ))}
                <span className="breadcrumb-right">{LANG_LABEL[language] || language} · {fileValue.split('\n').length} lines{dirty[activePath] ? ' · unsaved' : ''}</span>
              </div>
              <CodeEditor value={fileValue} onChange={updateFile} language={language} fileName={activePath} />
            </>
          ) : (
            <div className="editor-empty">
              <Logo size={34} />
              <h2>NEXORA workspace</h2>
              <p>{loadError || 'Open a file from the explorer to start editing, or ask NEXORA anything in the AI panel.'}</p>
              <div className="editor-empty-actions">
                {projectFiles.map((f) => <button key={f.path} className="btn btn-ghost btn-sm" onClick={() => openFile(f.path)}>{fileIcon(f.language)} {baseName(f.path)}</button>)}
              </div>
            </div>
          )}
        </main>

        {/* ================= AI panel ================= */}
        {chatOpen && (
          <section className="ws-ai" style={{ width: chatW }} aria-label="NEXORA AI assistant">
            <div className="resizer resizer-left" onPointerDown={(e) => startResize('chat', e)} />
            <div className="ai-head">
              <div className="ai-title"><span className="ai-avatar"><Icon name="spark" size={14} /></span><b>NEXORA Assistant</b></div>
              <div className="ai-head-actions">
                <select className="ai-model" value={model} onChange={(e) => setModel(e.target.value)} title="Model" aria-label="Model">
                  {models.map((m) => <option key={m.id} value={m.id}>{m.name} · {m.tag || m.provider}</option>)}
                </select>
                <button className="icon-btn sm" onClick={newChat} title="New conversation" aria-label="New conversation"><Icon name="plus" size={15} /></button>
                <button className="icon-btn sm only-mobile" onClick={() => setChatOpen(false)} title="Close AI panel" aria-label="Close AI panel"><Icon name="x" size={15} /></button>
              </div>
            </div>
            <div className="ai-modes" role="tablist" aria-label="AI mode">
              {MODES.map((m) => (
                <button key={m} role="tab" aria-selected={mode === m} className={'mode-chip' + (mode === m ? ' active' : '')} onClick={() => setMode(m)} title={MODE_META[m].hint}>
                  <Icon name={MODE_META[m].icon} size={12} /> {MODE_META[m].label}
                </button>
              ))}
            </div>

            <div className="ai-messages">
              {notices.map((n, i) => <div key={i} className="ai-notice"><Icon name="alert" size={13} /> <span>{n}</span></div>)}
              {messages.length === 0 && (
                <div className="ai-welcome">
                  <div className="ai-welcome-icon"><Icon name="spark" size={22} /></div>
                  <h3>What are we building?</h3>
                  <p>I can see {activePath ? <code>{activePath}</code> : 'your project files'}. Pick a mode above or start with one of these:</p>
                  <div className="quick-list">
                    {QUICK.map((q) => (
                      <button key={q.mode} className="quick-item" onClick={() => quick(q)}>
                        <span className="quick-ic"><Icon name={q.icon} size={14} /></span>
                        <span><b>{q.label}</b><small>{MODE_META[q.mode].hint}</small></span>
                        <Icon name="arrow" size={13} />
                      </button>
                    ))}
                  </div>
                  <p className="ai-welcome-foot"><Icon name="shield" size={12} /> Nothing changes in your files until you review and apply the diff.</p>
                </div>
              )}
              {messages.map((m, i) => {
                const isLast = i === messages.length - 1
                if (m.role === 'user') {
                  return (
                    <div key={i} className="msg msg-user">
                      <div className="msg-bubble">{m.content}</div>
                      <span className="msg-who">You</span>
                    </div>
                  )
                }
                return (
                  <div key={i} className="msg msg-ai">
                    <div className="msg-ai-head">
                      <span className="ai-avatar sm"><Icon name="spark" size={12} /></span>
                      <b>NEXORA</b>
                      {m.pending ? <span className="msg-status"><span className="typing"><i /><i /><i /></span> generating</span> : <span className="msg-meta">{m.model || providerName}{m.tokens ? ` · ${m.tokens} tok` : ''}</span>}
                    </div>
                    {m.content ? <Markdown content={m.content} onInsert={proposeCode} /> : m.pending ? <div className="msg-skeleton"><i /><i /><i /></div> : null}
                    {!m.pending && m.content && (
                      <div className="msg-actions">
                        <button className="mini-btn" onClick={() => copyText(m.content, 'Answer copied')}><Icon name="copy" size={12} /> Copy</button>
                        {isLast && !streaming && <button className="mini-btn" onClick={() => regenerate(i)}><Icon name="refresh" size={12} /> Regenerate</button>}
                      </div>
                    )}
                  </div>
                )
              })}
              <div ref={chatEndRef} />
            </div>

            <div className="ai-composer">
              {attach && activePath && (
                <div className="context-chip"><Icon name="attach" size={12} /> {baseName(activePath)} <span>context</span><button onClick={() => setAttach(false)} aria-label="Remove context" title="Remove context"><Icon name="x" size={11} /></button></div>
              )}
              {!attach && activePath && (
                <button className="context-chip off" onClick={() => setAttach(true)}><Icon name="attach" size={12} /> Attach {baseName(activePath)} as context</button>
              )}
              <div className="composer-box">
                <textarea
                  ref={inputRef}
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send() } }}
                  placeholder={mode === 'chat' ? 'Ask NEXORA anything… (Ctrl+L)' : `${MODE_META[mode].label}: ${MODE_META[mode].hint.toLowerCase()}`}
                  rows={2}
                  aria-label="Message NEXORA"
                />
                {streaming ? (
                  <button className="send-btn stop" onClick={stopStream} title="Stop generating" aria-label="Stop generating"><Icon name="stop" size={14} filled /></button>
                ) : (
                  <button className="send-btn" onClick={() => send()} disabled={!input.trim()} title="Send (Enter)" aria-label="Send message"><Icon name="send" size={15} /></button>
                )}
              </div>
              <div className="composer-hint"><span>Enter to send · Shift+Enter for a new line</span><span className="composer-mode">{MODE_META[mode].label}</span></div>
            </div>
          </section>
        )}
        {!chatOpen && (
          <button className="ai-reopen" onClick={() => setChatOpen(true)} title="Open AI panel (Ctrl+J)"><Icon name="spark" size={15} /> Ask NEXORA</button>
        )}
      </div>

      {/* ================= status bar ================= */}
      <footer className="ws-status">
        <div className="status-left">
          <span><Icon name="branch" size={12} /> main</span>
          <span className="status-hide-sm"><Icon name="alert" size={12} /> 0 problems</span>
        </div>
        <div className="status-right">
          {activePath && <span className="status-hide-sm">{activePath}</span>}
          <span>{LANG_LABEL[language] || 'Plain text'}</span>
          <span>{models.find((m) => m.id === model)?.name || model}</span>
          <span className="status-provider"><span className="pulse-dot" /> {providerName}</span>
          <span title="Estimated tokens used in this workspace">{totalTokens.toLocaleString()} tok</span>
          <span className="status-hide-sm">UTF-8</span>
        </div>
      </footer>

      {/* ================= command palette ================= */}
      {paletteOpen && (
        <div className="overlay" onMouseDown={(e) => { if (e.target === e.currentTarget) setPaletteOpen(false) }}>
          <div className="palette" role="dialog" aria-label="Command palette">
            <div className="palette-input"><Icon name="command" size={15} /><input ref={paletteInputRef} value={paletteQ} onChange={(e) => setPaletteQ(e.target.value)} placeholder="Type a command or search…" onKeyDown={(e) => { if (e.key === 'Enter' && filteredCommands[0]) { filteredCommands[0].run(); setPaletteOpen(false) } }} /></div>
            <div className="palette-list">
              {filteredCommands.map((c) => (
                <button key={c.label} className="palette-item" onClick={() => { c.run(); setPaletteOpen(false) }}>
                  <Icon name={c.icon} size={15} /><span>{c.label}</span><kbd>{c.hint}</kbd>
                </button>
              ))}
              {!filteredCommands.length && <div className="palette-empty">No matching command.</div>}
            </div>
          </div>
        </div>
      )}

      {/* ================= diff review modal ================= */}
      {diff && diffResult && (
        <div className="overlay" onMouseDown={(e) => { if (e.target === e.currentTarget) setDiff(null) }}>
          <div className="diff-modal" role="dialog" aria-label="Review change">
            <div className="diff-head">
              <div><b>Review change</b><span className="diff-path">{diff.path}</span></div>
              <span className="diff-stats"><em className="plus">+{diffResult.added}</em><em className="minus">−{diffResult.removed}</em></span>
            </div>
            <div className="diff-body">
              {diffResult.rows.map((r, i) => (
                <div key={i} className={'diff-row ' + r.type}>
                  <span className="diff-no">{r.oldNo ?? ''}</span><span className="diff-no">{r.newNo ?? ''}</span>
                  <span className="diff-sign">{r.type === 'add' ? '+' : r.type === 'del' ? '−' : ' '}</span>
                  <span className="diff-text">{r.text || ' '}</span>
                </div>
              ))}
            </div>
            <div className="diff-foot">
              <p><Icon name="shield" size={13} /> Nothing is applied until you confirm. Only <code>{baseName(diff.path)}</code> changes.</p>
              <div>
                <button className="btn btn-ghost btn-sm" onClick={() => setDiff(null)}>Reject</button>
                <button className="btn btn-primary btn-sm" onClick={applyDiff}><Icon name="check" size={14} /> Apply to editor</button>
              </div>
            </div>
          </div>
        </div>
      )}

      {toast && <div className="toast" role="status"><Icon name="check" size={14} /> {toast}</div>}
    </div>
  )
}
