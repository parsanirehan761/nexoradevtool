import { useEffect, useRef } from 'react'
import { Icon, Logo } from './icons'

const MODULES = [
  { n: '01', name: 'AI Chat Engine', tag: 'Core', icon: 'chat', desc: 'Multi-conversation chat with streaming answers, markdown and runnable code blocks. Regenerate, edit and export.',
    points: ['Conversation history + search', 'Multiple models', 'Code block rendering'] },
  { n: '02', name: 'AI Code Studio', tag: 'Core', icon: 'code', desc: 'A browser editor with syntax highlighting, 20+ languages, generation, explanation, debugging and a diff viewer.',
    points: ['Highlighted editor with line numbers', 'Explain · Fix · Optimize', 'Apply with diff preview'] },
  { n: '03', name: 'Project Intelligence', tag: 'Advanced', icon: 'files', desc: 'Your project files live beside the chat, so answers can reference the file you are looking at.',
    points: ['File explorer + tabs', 'Active-file context', 'Context-aware answers'] },
  { n: '04', name: 'AI Agent Mode', tag: 'Expert', icon: 'command', desc: 'Break a task into a reviewable plan before anything changes. NEXORA proposes, you approve.',
    points: ['Step-by-step plans', 'Review-first patches', 'No automatic execution'] },
  { n: '05', name: 'Developer Productivity', tag: 'Advanced', icon: 'zap', desc: 'Turn everyday chores into one shortcut: tests, docs, code review and refactoring suggestions.',
    points: ['Unit test generator', 'Documentation writer', 'Senior-level review'] },
]

const ROADMAP: { n: string; title: string; note?: string; status: 'done' | 'partial' | 'planned' }[] = [
  { n: '01', title: 'Monorepo foundation & shared contract', note: 'Web, Worker API and extension scaffold in one repo', status: 'done' },
  { n: '02', title: 'Premium responsive web workspace', status: 'done' },
  { n: '03', title: 'Streaming AI chat that can be cancelled', status: 'done' },
  { n: '04', title: 'Code Studio: editor, modes and diff apply', status: 'done' },
  { n: '05', title: 'Conversation history & usage insights', status: 'done' },
  { n: '06', title: 'VS Code sidebar and commands', note: 'Extension source included — build the VSIX to install', status: 'partial' },
  { n: '07', title: 'Shared accounts and auth', status: 'planned' },
  { n: '08', title: 'Project indexing and retrieval', note: 'Demo project index served from D1', status: 'partial' },
  { n: '09', title: 'Agent mode with approvals', note: 'Plan mode available in demo', status: 'partial' },
  { n: '10', title: 'Unit, integration and E2E tests', status: 'planned' },
  { n: '11', title: 'Production deployment and VSIX packaging', status: 'planned' },
]
const STATUS_LABEL = { done: 'Done', partial: 'In progress', planned: 'Planned' }

const STATS = [
  ['2 clients', 'one shared backend'],
  ['8 modes', 'ask · explain · fix · tests · review · plan'],
  ['SSE', 'live streaming, cancellable'],
  ['D1', 'history saved server-side'],
]

export function Landing({ navigate, theme, toggleTheme }: { navigate: (p: string) => void; theme: string; toggleTheme: () => void }) {
  const canvasRef = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const cv = canvasRef.current
    if (!cv) return
    const ctx = cv.getContext('2d')
    if (!ctx) return
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
    let W = 0, H = 0, raf = 0, t = 0, visible = true
    const mouse = { x: -9999, y: -9999 }
    type Node = { x: number; y: number; vx: number; vy: number; r: number; hue: number }
    let nodes: Node[] = []
    const resize = () => {
      const rect = cv.getBoundingClientRect()
      const dpr = Math.min(2, window.devicePixelRatio || 1)
      W = rect.width; H = rect.height
      cv.width = W * dpr; cv.height = H * dpr
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      const n = Math.max(26, Math.min(64, Math.floor(W * H / 26000)))
      nodes = Array.from({ length: n }, () => ({
        x: Math.random() * W, y: Math.random() * H, vx: (Math.random() - 0.5) * 0.32, vy: (Math.random() - 0.5) * 0.32,
        r: 1 + Math.random() * 2.1, hue: Math.random() < 0.6 ? 0 : 1,
      }))
    }
    resize()
    const ro = new ResizeObserver(resize); ro.observe(cv)
    const onMove = (e: PointerEvent) => { const r = cv.getBoundingClientRect(); mouse.x = e.clientX - r.left; mouse.y = e.clientY - r.top }
    const onLeave = () => { mouse.x = -9999; mouse.y = -9999 }
    window.addEventListener('pointermove', onMove); window.addEventListener('pointerup', onLeave)
    const onVis = () => { visible = !document.hidden }
    document.addEventListener('visibilitychange', onVis)

    const draw = () => {
      ctx.clearRect(0, 0, W, H)
      for (const n of nodes) {
        if (!reduced) {
          n.x += n.vx; n.y += n.vy
          const dx = n.x - mouse.x, dy = n.y - mouse.y, d = Math.hypot(dx, dy)
          if (d < 150 && d > 0.5) { n.x += (dx / d) * 0.6; n.y += (dy / d) * 0.6 }
          const pull = 0.0016
          n.vx += (W / 2 - n.x) * pull * 0.08; n.vy += (H / 2 - n.y) * pull * 0.08
          n.vx = Math.max(-0.5, Math.min(0.5, n.vx)); n.vy = Math.max(-0.5, Math.min(0.5, n.vy))
          if (n.x < -20) n.x = W + 20; if (n.x > W + 20) n.x = -20
          if (n.y < -20) n.y = H + 20; if (n.y > H + 20) n.y = -20
        }
      }
      for (let i = 0; i < nodes.length; i++) {
        for (let j = i + 1; j < nodes.length; j++) {
          const a = nodes[i], b = nodes[j]
          const d = Math.hypot(a.x - b.x, a.y - b.y)
          if (d < 136) {
            const alpha = (1 - d / 136) * 0.34
            ctx.strokeStyle = a.hue === 0 ? `rgba(91,140,255,${alpha})` : `rgba(149,117,255,${alpha})`
            ctx.lineWidth = 0.8
            ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke()
          }
        }
        const n = nodes[i]
        const pulse = reduced ? 1 : 0.7 + 0.3 * Math.sin(t * 1.8 + i)
        ctx.beginPath(); ctx.arc(n.x, n.y, n.r * pulse, 0, Math.PI * 2)
        ctx.fillStyle = n.hue === 0 ? 'rgba(91,140,255,0.95)' : 'rgba(149,117,255,0.9)'
        ctx.shadowColor = n.hue === 0 ? '#5B8CFF' : '#9575FF'; ctx.shadowBlur = 12
        ctx.fill(); ctx.shadowBlur = 0
      }
    }
    const loop = () => {
      if (visible) { t += 0.016; draw() }
      if (!reduced) raf = requestAnimationFrame(loop)
    }
    loop()
    return () => {
      cancelAnimationFrame(raf); ro.disconnect()
      window.removeEventListener('pointermove', onMove); window.removeEventListener('pointerup', onLeave)
      document.removeEventListener('visibilitychange', onVis)
    }
  }, [])

  const go = (e: React.MouseEvent, to: string) => { e.preventDefault(); navigate(to) }
  const scrollTo = (e: React.MouseEvent, id: string) => {
    e.preventDefault()
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  return (
    <div className="landing">
      <header className="l-nav">
        <a href="/" className="brand" onClick={(e) => go(e, '/')}><Logo size={22} /><span>NEXORA <b>AI</b></span></a>
        <nav className="l-links" aria-label="Sections">
          <a href="#modules" onClick={(e) => scrollTo(e, 'modules')}>Modules</a>
          <a href="#bridge" onClick={(e) => scrollTo(e, 'bridge')}>Context Bridge</a>
          <a href="#architecture" onClick={(e) => scrollTo(e, 'architecture')}>Architecture</a>
          <a href="#roadmap" onClick={(e) => scrollTo(e, 'roadmap')}>Roadmap</a>
        </nav>
        <div className="l-nav-actions">
          <button className="icon-btn" onClick={toggleTheme} aria-label="Toggle theme" title="Toggle theme"><Icon name={theme === 'dark' ? 'sun' : 'moon'} /></button>
          <a href="#/workspace" className="btn btn-primary btn-sm" onClick={(e) => go(e, '/workspace')}>Open workspace <Icon name="arrow" size={14} /></a>
        </div>
      </header>

      <section className="hero">
        <canvas ref={canvasRef} className="hero-canvas" aria-hidden="true" />
        <div className="hero-glow" aria-hidden="true" />
        <div className="hero-inner">
          <div className="hero-copy">
            <span className="pill"><span className="pulse-dot" /> Milestone 1 · live in preview</span>
            <h1>Think beyond code.<br /><span className="grad-text">Build beyond limits.</span></h1>
            <p className="hero-lead">NEXORA AI is an AI developer workspace for the browser and VS Code. Generate, explain, debug, review and optimize code with context-aware assistance — one backend, two clients, one shared conversation.</p>
            <div className="hero-cta">
              <a href="#/workspace" className="btn btn-primary btn-lg" onClick={(e) => go(e, '/workspace')}><Icon name="play" size={14} filled /> Launch workspace</a>
              <a href="#modules" className="btn btn-ghost btn-lg" onClick={(e) => scrollTo(e, 'modules')}>Explore the modules</a>
            </div>
            <div className="hero-tags">
              <span>React + TypeScript</span><span>Worker API + D1</span><span>SSE streaming</span><span>VS Code API</span>
            </div>
          </div>

          <div className="hero-visual" aria-hidden="true">
            <div className="mock-window">
              <div className="mock-bar"><i /><i /><i /><span>src/lib/math.ts — nexora-web</span></div>
              <div className="mock-body">
                <div className="mock-code">
                  <div><span className="ln">1</span><span className="tk-k">export function</span> <span className="tk-f">divide</span>(a: <span className="tk-t">number</span>, b: <span className="tk-t">number</span>) {'{'}</div>
                  <div><span className="ln">2</span>&nbsp;&nbsp;<span className="tk-k">return</span> a / b</div>
                  <div><span className="ln">3</span>{'}'}</div>
                </div>
                <div className="mock-ai">
                  <div className="mock-ai-head"><span className="mock-avatar"><Icon name="spark" size={12} /></span> NEXORA <span className="mock-mode">Fix</span></div>
                  <p><b>Division by zero</b> is not handled. <code>divide(10, 0)</code> returns <code>Infinity</code> instead of failing clearly.</p>
                  <div className="mock-patch">
                    <div className="add">+ if (b === 0) throw new Error('Divisor cannot be zero')</div>
                    <div>  return a / b</div>
                  </div>
                  <div className="mock-actions"><span className="mock-btn primary">Apply fix</span><span className="mock-btn">Review diff</span></div>
                </div>
              </div>
            </div>
            <div className="float-chip chip-a"><Icon name="plug" size={13} /> Context Bridge · synced</div>
            <div className="float-chip chip-b"><span className="pulse-dot" /> streaming…</div>
          </div>
        </div>
      </section>

      <section className="l-strip" aria-label="Product facts">
        {STATS.map(([a, b]) => <div key={a} className="l-strip-item"><strong>{a}</strong><span>{b}</span></div>)}
      </section>

      <section id="modules" className="l-section">
        <div className="l-section-head">
          <span className="eyebrow">Product modules</span>
          <h2>Not another chatbot.<br />A complete developer ecosystem.</h2>
          <p>Five modules, one workspace. Each one works on the file you have open, and every answer stays reviewable before it touches your code.</p>
        </div>
        <div className="mod-grid">
          {MODULES.map((m) => (
            <article key={m.n} className="mod-card">
              <div className="mod-top"><span className="mod-icon"><Icon name={m.icon} size={18} /></span><span className={'tag tag-' + m.tag.toLowerCase()}>{m.tag}</span></div>
              <span className="mod-num">{m.n}</span>
              <h3>{m.name}</h3>
              <p>{m.desc}</p>
              <ul>{m.points.map((p) => <li key={p}><Icon name="check" size={13} /> {p}</li>)}</ul>
            </article>
          ))}
          <article className="mod-card mod-bridge">
            <div className="mod-top"><span className="mod-icon"><Icon name="plug" size={18} /></span><span className="tag tag-expert">Differentiator</span></div>
            <h3>NEXORA Context Bridge</h3>
            <p>Start a conversation in the browser, open VS Code and continue it with your active project context. Send an editor selection back to the web workspace — the same conversation, on both platforms.</p>
            <div className="bridge-mini">
              <span><Icon name="globe" size={14} /> Web workspace</span><Icon name="arrow" size={14} /><span><Icon name="layers" size={14} /> Shared history</span><Icon name="arrow" size={14} /><span><Icon name="code" size={14} /> VS Code</span>
            </div>
          </article>
        </div>
      </section>

      <section id="bridge" className="l-section bridge-section">
        <div className="bridge-copy">
          <span className="eyebrow">Context Bridge</span>
          <h2>One conversation.<br />Two places to write code.</h2>
          <p>The bridge is the differentiator: conversations are stored server-side and tied to your project, so the web workspace and the VS Code extension never work from separate memories.</p>
          <ol className="steps">
            <li><b>Start on the web.</b> Ask, explain or plan in the browser workspace.</li>
            <li><b>Saved to the backend.</b> Every message is stored against the conversation in D1.</li>
            <li><b>Open VS Code.</b> The NEXORA sidebar loads the same conversation from the API.</li>
            <li><b>Add editor context.</b> Selected code is attached and sent with your next message.</li>
            <li><b>Continue.</b> The answer lands in your chat — review the diff before applying.</li>
          </ol>
        </div>
        <div className="flow-card">
          <div className="flow-node"><Icon name="globe" size={18} /><div><b>NEXORA Web</b><span>React + TypeScript</span></div></div>
          <div className="flow-link"><span /><span /><span /></div>
          <div className="flow-node core"><Icon name="layers" size={18} /><div><b>Shared API</b><span>chat · history · context · usage</span></div></div>
          <div className="flow-link"><span /><span /><span /></div>
          <div className="flow-node"><Icon name="code" size={18} /><div><b>NEXORA for VS Code</b><span>Extension + Webview</span></div></div>
          <div className="flow-foot"><span className="pulse-dot" /> Demo project loaded from D1 · conversations synced across clients</div>
        </div>
      </section>

      <section id="architecture" className="l-section">
        <div className="l-section-head">
          <span className="eyebrow">Architecture</span>
          <h2>One backend, two clients.</h2>
          <p>The web workspace and the extension are two front doors to the same core: identity, streaming AI orchestration, context and data.</p>
        </div>
        <div className="arch-grid">
          <div className="arch-col">
            <span className="arch-label">Clients</span>
            <div className="arch-box"><b>Web workspace</b><small>React + TypeScript · custom code editor · AI panel</small></div>
            <div className="arch-box"><b>VS Code extension</b><small>Webview chat + native editor APIs</small></div>
          </div>
          <div className="arch-col">
            <span className="arch-label">NEXORA core</span>
            <div className="arch-box accent"><b>Worker API + AI orchestration</b><small>/api/chat/stream · /api/conversations · /api/projects · /api/usage</small></div>
            <div className="arch-box"><b>Provider adapter</b><small>Demo engine by default · plug in a live provider with one secret</small></div>
          </div>
          <div className="arch-col">
            <span className="arch-label">Data</span>
            <div className="arch-box"><b>D1 database</b><small>conversations · messages · usage_logs · projects</small></div>
            <div className="arch-box"><b>Streaming</b><small>Server-Sent Events with cancel support</small></div>
          </div>
        </div>
      </section>

      <section id="roadmap" className="l-section">
        <div className="l-section-head">
          <span className="eyebrow">Build tracker</span>
          <h2>Where NEXORA stands today.</h2>
          <p>Transparent progress against the blueprint. Done means working in this preview; planned means not built yet.</p>
        </div>
        <div className="roadmap">
          {ROADMAP.map((r) => (
            <div key={r.n} className={'road-item ' + r.status}>
              <span className="road-num">{r.n}</span>
              <div className="road-body"><b>{r.title}</b>{r.note && <small>{r.note}</small>}</div>
              <span className={'road-status ' + r.status}><span className="road-dot" />{STATUS_LABEL[r.status]}</span>
            </div>
          ))}
        </div>
      </section>

      <section className="l-cta">
        <div className="l-cta-inner">
          <Logo size={30} />
          <h2>Open the workspace.<br />Your project is already indexed.</h2>
          <p>No sign-up needed for the demo. Pick a file, choose a mode and watch NEXORA stream an answer in seconds.</p>
          <a href="#/workspace" className="btn btn-primary btn-lg" onClick={(e) => go(e, '/workspace')}><Icon name="play" size={14} filled /> Launch NEXORA workspace</a>
        </div>
      </section>

      <footer className="l-footer">
        <div className="brand"><Logo size={18} /><span>NEXORA <b>AI</b></span></div>
        <p>Think Beyond Code. Build Beyond Limits.</p>
        <span className="l-footer-right">Web workspace + VS Code extension · demo engine active</span>
      </footer>
    </div>
  )
}
