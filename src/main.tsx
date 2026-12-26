import { useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { Landing } from './Landing'
import { Workspace } from './Workspace'
import './styles.css'

// Hash-based routes (/#/workspace) work on every static host, including ones
// that do not rewrite unknown paths to index.html. A real /workspace path is
// also honoured when the host does support SPA fallback.
function currentRoute(): string {
  const hash = location.hash.replace(/^#/, '')
  if (hash.startsWith('/')) return hash
  return location.pathname.startsWith('/workspace') ? '/workspace' : '/'
}

function App() {
  const [path, setPath] = useState(currentRoute)
  const [theme, setTheme] = useState(() => {
    try { return localStorage.getItem('nexora-theme') || 'dark' } catch { return 'dark' }
  })

  useEffect(() => {
    document.documentElement.dataset.theme = theme
    try { localStorage.setItem('nexora-theme', theme) } catch { /* ignore */ }
  }, [theme])

  useEffect(() => {
    const onRoute = () => setPath(currentRoute())
    window.addEventListener('hashchange', onRoute)
    window.addEventListener('popstate', onRoute)
    return () => {
      window.removeEventListener('hashchange', onRoute)
      window.removeEventListener('popstate', onRoute)
    }
  }, [])

  const navigate = (to: string) => {
    const next = to.startsWith('/workspace') ? '/workspace' : '/'
    const target = next === '/' ? '#/' : '#' + next
    if (location.hash !== target) {
      history.pushState({}, '', target)
      setPath(next)
    }
    window.scrollTo({ top: 0 })
  }
  const toggleTheme = () => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))

  return path.startsWith('/workspace')
    ? <Workspace navigate={navigate} theme={theme} toggleTheme={toggleTheme} />
    : <Landing navigate={navigate} theme={theme} toggleTheme={toggleTheme} />
}

createRoot(document.getElementById('root')!).render(<App />)
