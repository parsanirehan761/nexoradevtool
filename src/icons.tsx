import type { CSSProperties } from 'react'

const P: Record<string, string[]> = {
  logo: ['M6 19V5l12 14V5'],
  files: ['M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z'],
  chat: ['M21 12a8 8 0 0 1-8 8H7l-4 3V12a8 8 0 0 1 8-8h2a8 8 0 0 1 8 8z'],
  search: ['M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14z', 'M20 20l-3.5-3.5'],
  settings: ['M4 6h9', 'M17 6h3', 'M4 12h3', 'M11 12h9', 'M4 18h11', 'M19 18h1', 'M15 4v4', 'M7 10v4', 'M17 16v4'],
  send: ['M22 2L11 13', 'M22 2l-7 20-4-9-9-4z'],
  plus: ['M12 5v14', 'M5 12h14'],
  trash: ['M3 6h18', 'M8 6V4h8v2', 'M6 6l1 14h10l1-14'],
  x: ['M6 6l12 12', 'M18 6L6 18'],
  copy: ['M9 9h11v11H9z', 'M5 15V5a2 2 0 0 1 2-2h10'],
  check: ['M5 12l5 5L20 7'],
  spark: ['M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z', 'M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z'],
  bug: ['M8 9a4 4 0 0 1 8 0v5a4 4 0 0 1-8 0z', 'M8 11H4', 'M16 11h4', 'M8 15l-3 2', 'M16 15l3 2', 'M9 5L7 3', 'M15 5l2-2', 'M12 9v9'],
  zap: ['M13 2L4 14h7l-1 8 9-12h-7z'],
  book: ['M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2z', 'M4 19a2 2 0 0 1 2-2h13'],
  shield: ['M12 3l8 3v6c0 4.5-3.2 7.8-8 9-4.8-1.2-8-4.5-8-9V6z', 'M9 12l2 2 4-4'],
  terminal: ['M4 17l6-5-6-5', 'M12 19h8'],
  arrow: ['M5 12h14', 'M13 6l6 6-6 6'],
  sun: ['M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8z', 'M12 2v2', 'M12 20v2', 'M4.9 4.9l1.4 1.4', 'M17.7 17.7l1.4 1.4', 'M2 12h2', 'M20 12h2', 'M4.9 19.1l1.4-1.4', 'M17.7 6.3l1.4-1.4'],
  moon: ['M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z'],
  menu: ['M4 7h16', 'M4 12h16', 'M4 17h16'],
  code: ['M8 6l-6 6 6 6', 'M16 6l6 6-6 6'],
  layers: ['M12 3l9 5-9 5-9-5z', 'M3 13l9 5 9-5', 'M3 17l9 5 9-5'],
  history: ['M3 12a9 9 0 1 0 3-6.7L3 8', 'M3 3v5h5', 'M12 7v5l3 2'],
  plug: ['M9 2v6', 'M15 2v6', 'M6 8h12v3a6 6 0 0 1-12 0z', 'M12 17v5'],
  chevron: ['M6 9l6 6 6-6'],
  refresh: ['M20 11a8 8 0 0 0-14.3-4L3 9', 'M3 4v5h5', 'M4 13a8 8 0 0 0 14.3 4L21 15', 'M21 20v-5h-5'],
  stop: ['M7 7h10v10H7z'],
  external: ['M14 4h6v6', 'M20 4l-9 9', 'M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5'],
  panelLeft: ['M3 4h18v16H3z', 'M9 4v16'],
  panelRight: ['M3 4h18v16H3z', 'M15 4v16'],
  command: ['M8 9h8a3 3 0 1 0-3-3v12a3 3 0 1 0 3-3H8a3 3 0 1 0 3 3V6a3 3 0 1 0-3 3z'],
  branch: ['M6 4a2 2 0 1 0 0 4 2 2 0 0 0 0-4z', 'M6 16a2 2 0 1 0 0 4 2 2 0 0 0 0-4z', 'M18 7a2 2 0 1 0 0 4 2 2 0 0 0 0-4z', 'M6 8v8', 'M18 11c0 4-6 3-12 5'],
  alert: ['M12 3l10 18H2z', 'M12 9v6', 'M12 18h.01'],
  gauge: ['M5 20v-8', 'M12 20V4', 'M19 20v-5', 'M3 20h18'],
  target: ['M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z', 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8z', 'M12 12h.01'],
  attach: ['M21 11l-8.5 8.5a5 5 0 0 1-7-7L14 4a3.5 3.5 0 0 1 5 5l-8.5 8.5a2 2 0 0 1-3-3L15 7'],
  globe: ['M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z', 'M3 12h18', 'M12 3c3 3 3 15 0 18', 'M12 3c-3 3-3 15 0 18'],
  play: ['M7 4l13 8-13 8z'],
}

export function Icon({ name, size = 16, style, filled }: { name: string; size?: number; style?: CSSProperties; filled?: boolean }) {
  const paths = P[name] || P.spark
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill={filled ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round" style={{ flex: 'none', ...style }} aria-hidden="true">
      {paths.map((d, i) => <path key={i} d={d} />)}
    </svg>
  )
}

export function Logo({ size = 26 }: { size?: number }) {
  return (
    <span className="logo-mark" style={{ width: size + 8, height: size + 8 }} aria-hidden="true">
      <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
        <defs>
          <linearGradient id="nxg" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#5B8CFF" /><stop offset="1" stopColor="#9575FF" />
          </linearGradient>
        </defs>
        <path d="M5 19V5l14 14V5" stroke="url(#nxg)" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
        <circle cx="19" cy="5" r="2.2" fill="#5B8CFF" />
      </svg>
    </span>
  )
}
