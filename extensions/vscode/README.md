# NEXORA AI — VS Code extension (scaffold)

> **Status: scaffold.** The source in this folder is a complete starting point wired to the
> NEXORA Worker API, but it has **not** been compiled, packaged, or published from this
> workspace (no npm registry / VS Code runtime here). Build it locally with the steps below.

Think Beyond Code. Build Beyond Limits.

This extension brings the NEXORA assistant into the editor and uses the same backend as the
web workspace (`worker.ts`), so web and VS Code share conversations, history and usage.

## What it does

| Command | What it does |
| --- | --- |
| `NEXORA: Open AI Chat` (`Ctrl+Alt+N` / `Cmd+Alt+N`) | Opens the NEXORA AI Assistant view in the activity bar. |
| `NEXORA: Explain Selection` | Sends the selection (or whole file) with mode `explain` and shows the answer in the chat view. |
| `NEXORA: Fix / Debug Selection` | Mode `fix`. When the reply contains a fenced code block, opens a **diff preview** (`WorkspaceEdit`) that you apply or reject; nothing changes until you accept. |
| `NEXORA: Optimize Selection` | Mode `optimize`. |
| `NEXORA: Generate Tests` | Mode `tests`. |
| `NEXORA: Generate Docs` | Mode `docs`. |
| `NEXORA: Review File` | Mode `review`. |
| `NEXORA: Send Selection to Chat` (`Ctrl+Alt+K` / `Cmd+Alt+K`) | Attaches the selection as context and focuses the composer. |
| `NEXORA: Index Workspace (Context Bridge)` | Builds a lightweight in-memory index of workspace files (path, language, lines, exported symbols) and attaches the active file as context. This is a local, text-based index — not embeddings. |
| `NEXORA: Set / Clear NEXORA Access Key` | Stores or removes the bearer token in VS Code **SecretStorage** (never in settings or files). |
| `NEXORA: Set NEXORA Server URL` | Changes `nexora.serverUrl` (default `https://nexora-ai.freecode.page`). |
| `NEXORA: Open Web Workspace` | Opens the web workspace in your browser. |

Right-click any selection in the editor to reach the Explain / Fix / Optimize / Tests / Docs /
Send to Chat commands.

## How it talks to the backend

- `POST {serverUrl}/api/chat/stream` with `{ conversationId, message, mode, model, context }`.
  The client parses the SSE stream (`meta`, `delta`, `notice`, `done`, `error`).
- If the deployment has `NEXORA_ACCESS_KEY` set, every request except `/api/status` needs
  `Authorization: Bearer <key>`. The extension attaches the key from SecretStorage automatically.
- Conversations are created and stored server-side, so the web workspace's **Conversations** view
  shows the same threads.
- With no `AI_API_KEY` on the server, replies come from the built-in **demo engine** and the
  extension shows its notice. Add `AI_API_KEY` (and optionally `AI_BASE_URL`, `AI_MODEL`) to the
  Worker to stream from a live OpenAI-compatible provider.

## Build and run locally

```bash
cd extensions/vscode
npm install
npm run compile          # tsc -> out/extension.js
```

Then press **F5** in VS Code (with this folder open) to launch an Extension Development Host,
or package a VSIX:

```bash
npm install -g @vscode/vsce
npm run package          # produces nexora-ai-0.1.0.vsix
code --install-extension nexora-ai-0.1.0.vsix
```

`npm install` needs network access; this cloud workspace's preview has none, which is why the
extension was not compiled here.

## Before you publish

1. Replace `"publisher": "nexora-ai"` in `package.json` with your Marketplace publisher id and add
   `"repository"`, `"license"` and an icon if you plan to list it.
2. Point `nexora.serverUrl` at your deployed Worker (default is a placeholder).
3. If you protect the Worker with `NEXORA_ACCESS_KEY`, run **NEXORA: Set NEXORA Access Key**.
4. Check the API contract whenever `worker.ts` changes — the SSE event names and payloads are
   duplicated in `src/extension.ts` (`parseSseChunk`, `runMode`).

## Limits (scaffold)

- No automated tests or CI for the extension.
- The Context Bridge index is workspace-local and is not synced to the web workspace yet.
- No inline completions / ghost text, no agentic edits across multiple files (plan mode only
  returns a plan as chat text).
- Authentication is a single shared access key, not per-user accounts.
