# NEXORA AI — Think Beyond Code. Build Beyond Limits.

An AI developer workspace in the browser, backed by a Cloudflare Worker + D1 database, with a
VS Code extension scaffold that shares the same backend. The root `README.md` belongs to the
unrelated PureDesi Gold site preserved in `PureDesi Gold/`.

## Try it

- Landing page: `/`
- Workspace: `/#/workspace` (hash routing so it works on any static host; a real `/workspace`
  path falls back to the SPA only when the host supports rewrites)

## What works (verified in preview)

- **Landing page** with animated hero canvas, product modules, Context Bridge flow, architecture
  and roadmap — desktop and phone layouts.
- **Workspace**: activity bar, resizable Explorer / Conversations / Context Bridge / Usage
  sidebar, file tabs, syntax-highlighted editor (custom overlay, no Monaco), AI assistant panel
  with 8 modes, status bar, command palette (`Ctrl+K` / `Ctrl+Shift+P`), theme toggle, mobile
  overlay panels.
- **Demo AI engine** (default): streaming SSE answers for `chat`, `explain`, `fix`, `optimize`,
  `tests`, `docs`, `review`, `plan`; answers are saved in D1 and counted in usage.
- **Diff review**: code blocks from answers have **Insert**; the LCS line diff modal shows
  changes and only edits the active file after **Apply to editor**. `Ctrl+S` saves edits to
  localStorage.
- **API**: `GET /api/status`, `GET /api/models`, `GET/POST /api/conversations`,
  `GET/PATCH/DELETE /api/conversations/:id`, `POST /api/chat/stream` (SSE), `POST /api/code/action`,
  `GET /api/projects`, `GET /api/usage`.
- **Self-hosted fonts** (Inter, JetBrains Mono — latin subset) in `public/fonts/`, so the preview
  has no external network dependencies.

## Demo engine vs live provider

With no `AI_API_KEY` the Worker uses the built-in **Nexora demo engine** and labels itself
"Demo engine" in the UI. The demo engine is heuristic (regex-based): it produces useful,
code-aware sample answers, not real reasoning. Fixes cover division guards, `==`, `var`,
`console.log`, and `any`.

To connect a live OpenAI-compatible provider, add these Worker secrets/vars:
`AI_API_KEY`, and optionally `AI_BASE_URL`, `AI_MODEL`. Then choose the live model in the model
selector. Request handling falls back to the demo engine with a visible notice if the provider
fails.

Set `NEXORA_ACCESS_KEY` to require `Authorization: Bearer <key>` on all API routes except
`/api/status`.

## Architecture

| Layer | Implementation |
| --- | --- |
| Frontend | React 19 + TypeScript + Vite (`src/`), plain CSS design system (`src/styles.css`) |
| Backend | `worker.ts` — Worker fetch handler, REST + SSE, D1 binding `DB` |
| Database | Cloudflare D1; tables `conversations`, `messages`, `usage_logs`, `projects` created lazily; seeded demo project `nexora-web` with 5 files |
| Extension | `extensions/vscode/` — scaffold, not compiled or published here |
| Hosting | Freecode Dynamic Worker (preview/publish) |

The original blueprint named PostgreSQL, Prisma, Supabase auth and Vercel. This workspace is a
Cloudflare Worker with no outbound network in preview, so the equivalent was built on Worker +
D1. Moving to Postgres/Supabase later mainly means replacing the D1 calls in `worker.ts`.

## Project files

- `index.html`, `src/main.tsx` — entry + hash router
- `src/Landing.tsx`, `src/Workspace.tsx` — the two pages
- `src/Editor.tsx`, `src/Markdown.tsx`, `src/icons.tsx`, `src/lib/api.ts`, `src/styles.css`
- `worker.ts`, `wrangler.jsonc`
- `extensions/vscode/` — `package.json`, `tsconfig.json`, `src/extension.ts`, `media/nexora.svg`, `README.md`
- `PureDesi Gold/` and root `README.md` — earlier unrelated project, left untouched

## Not implemented yet

- User accounts / authentication (a single optional access key only)
- Real semantic indexing / embeddings for the Context Bridge (the workspace shows the bridge
  UI and project file context; the extension has a local text-based file index)
- Real agentic multi-file edits (Plan mode returns a plan as text)
- Automated tests / CI
- Compiled or published VS Code extension (no npm registry or VS Code runtime in this workspace;
  build locally with `cd extensions/vscode && npm install && npm run compile`, then F5 or
  `vsce package`)

## Run locally

```bash
npm install
npm run dev      # Vite dev server; the Worker API needs `wrangler dev` or the Freecode preview
npm run build    # production assets in dist/
```

Files here live in the cloud workspace. Use the workspace's Publish button to share the site;
`freecode.sh/download` installs Freecode for local work.
