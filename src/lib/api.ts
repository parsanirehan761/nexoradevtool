/* NEXORA AI — typed API client + SSE stream parser (shared contract with worker.ts) */

export type ModelInfo = { id: string; name: string; provider: string; tag?: string; desc?: string }
export type Status = { ok: boolean; provider: 'demo' | 'live'; demo: boolean; defaultModel: string; models: ModelInfo[] }
export type Conversation = { id: string; title: string; model: string; mode: string; created_at: number; updated_at: number; message_count?: number }
export type ChatMessage = { id?: number | string; role: 'user' | 'assistant'; content: string; model?: string | null; created_at?: number; pending?: boolean; notice?: string; tokens?: number }
export type ProjectFile = { path: string; language: string; content: string }
export type Project = { id: string; name: string; updated_at?: number; files: ProjectFile[] }
export type Mode = 'chat' | 'explain' | 'fix' | 'optimize' | 'tests' | 'docs' | 'review' | 'plan'
export type Usage = { requests: number; tokens: number; conversations: number; byModel: { model: string; requests: number; tokens: number }[] }

const LOCAL_STATUS: Status = {
  ok: true, provider: 'demo', demo: true, defaultModel: 'nexora-mini',
  models: [
    { id: 'nexora-mini', name: 'Nexora Mini', provider: 'demo', tag: 'Fast', desc: 'Instant answers, runs in demo mode' },
    { id: 'nexora-pro', name: 'Nexora Pro', provider: 'demo', tag: 'Deep', desc: 'Longer structured answers, demo mode' },
  ],
}

export async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, {
    ...init,
    headers: { ...(init?.body ? { 'Content-Type': 'application/json' } : {}), ...(init?.headers || {}) },
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error((data as any)?.error || `Request failed (${res.status})`)
  return data as T
}

export async function getStatus(): Promise<Status> {
  try { return await api<Status>('/api/status') } catch { return LOCAL_STATUS }
}

export interface StreamHandlers {
  onMeta?: (d: { conversationId: string; mode: string; model: string }) => void
  onDelta?: (text: string) => void
  onNotice?: (text: string) => void
  onDone?: (d: { conversationId: string; tokens: number; modelUsed: string }) => void
  onError?: (message: string) => void
}

/** POST /api/chat/stream and consume Server-Sent Events. */
export async function streamChat(body: {
  conversationId: string | null; message: string; mode: Mode; model: string
  context?: { fileName?: string; language?: string; code?: string }
}, handlers: StreamHandlers, signal?: AbortSignal): Promise<void> {
  const res = await fetch('/api/chat/stream', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal,
  })
  if (!res.ok || !res.body) {
    const data = await res.json().catch(() => ({}))
    throw new Error((data as any)?.error || `Chat request failed (${res.status})`)
  }
  const reader = res.body.getReader()
  const decoder = new TextDecoder()
  let buffer = ''
  const dispatch = (frame: string) => {
    let event = 'message'
    const dataLines: string[] = []
    for (const line of frame.split('\n')) {
      if (line.startsWith('event:')) event = line.slice(6).trim()
      else if (line.startsWith('data:')) dataLines.push(line.slice(5).trim())
    }
    if (!dataLines.length) return
    let data: any
    try { data = JSON.parse(dataLines.join('\n')) } catch { return }
    if (event === 'meta') handlers.onMeta?.(data)
    else if (event === 'delta') handlers.onDelta?.(typeof data.text === 'string' ? data.text : '')
    else if (event === 'notice') handlers.onNotice?.(data.text || '')
    else if (event === 'done') handlers.onDone?.(data)
    else if (event === 'error') handlers.onError?.(data.message || 'Generation failed')
  }
  try {
    while (true) {
      const { value, done } = await reader.read()
      if (done) break
      buffer += decoder.decode(value, { stream: true })
      const frames = buffer.split('\n\n')
      buffer = frames.pop() || ''
      frames.forEach(dispatch)
    }
    if (buffer.trim()) dispatch(buffer)
  } catch (err: any) {
    if (err?.name === 'AbortError') return
    throw err
  }
}

export const MODE_META: Record<Mode, { label: string; icon: string; hint: string }> = {
  chat: { label: 'Ask', icon: 'spark', hint: 'Ask anything about your code or stack' },
  explain: { label: 'Explain', icon: 'book', hint: 'Walk through the active file step by step' },
  fix: { label: 'Fix', icon: 'bug', hint: 'Find bugs and propose a safe fix' },
  optimize: { label: 'Optimize', icon: 'zap', hint: 'Improve speed and readability' },
  tests: { label: 'Tests', icon: 'shield', hint: 'Generate unit tests for the active code' },
  docs: { label: 'Docs', icon: 'book', hint: 'Write doc comments and usage examples' },
  review: { label: 'Review', icon: 'target', hint: 'Senior-level code review with severities' },
  plan: { label: 'Plan', icon: 'command', hint: 'Agent mode: plan changes before touching files' },
}

export const LANG_LABEL: Record<string, string> = {
  ts: 'TypeScript', tsx: 'TypeScript React', js: 'JavaScript', jsx: 'JavaScript React', java: 'Java', python: 'Python',
  json: 'JSON', css: 'CSS', html: 'HTML', md: 'Markdown', markdown: 'Markdown', sql: 'SQL', text: 'Plain text',
}

export const timeAgo = (t: number) => {
  const s = Math.max(1, Math.floor((Date.now() - t) / 1000))
  if (s < 60) return 'just now'
  if (s < 3600) return Math.floor(s / 60) + 'm ago'
  if (s < 86400) return Math.floor(s / 3600) + 'h ago'
  return Math.floor(s / 86400) + 'd ago'
}
