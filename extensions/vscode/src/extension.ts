/**
 * NEXORA AI — VS Code extension (scaffold)
 * Think Beyond Code. Build Beyond Limits.
 *
 * Shares the NEXORA Worker API (worker.ts) with the web workspace:
 *   POST {serverUrl}/api/chat/stream  — SSE events: meta | delta | notice | done | error
 * Optional auth: Authorization: Bearer <NEXORA_ACCESS_KEY> (stored in SecretStorage).
 */
import * as vscode from 'vscode';

type Mode = 'chat' | 'explain' | 'fix' | 'optimize' | 'tests' | 'docs' | 'review' | 'plan';

interface AskParams {
  message: string;
  mode: Mode;
  model?: string;
  code?: string;
  fileName?: string;
  language?: string;
}

interface ChatContext {
  fileName?: string;
  language?: string;
  code?: string;
}

interface HistoryItem {
  role: 'user' | 'assistant';
  content: string;
  mode?: Mode;
  model?: string;
}

interface WorkspaceFileInfo {
  path: string;
  language: string;
  lines: number;
  exports: string[];
}

const SECRET_KEY = 'nexora.accessKey';
const MODES: Mode[] = ['chat', 'explain', 'fix', 'optimize', 'tests', 'docs', 'review', 'plan'];

const PROMPTS: Record<Mode, string> = {
  chat: 'Ask anything about your code or stack.',
  explain: 'Explain this code step by step.',
  fix: 'Find bugs in this code and propose a safe fix.',
  optimize: 'Optimize this code for performance and readability.',
  tests: 'Generate unit tests for this code.',
  docs: 'Write documentation comments and a short usage example for this code.',
  review: 'Review this code like a senior engineer and list issues by severity.',
  plan: 'Plan the changes needed before editing any files.',
};

/* ------------------------------------------------------------------ */
/* SSE helpers (kept in sync with src/lib/api.ts and worker.ts)        */
/* ------------------------------------------------------------------ */

interface SseFrame {
  event: string;
  data: any;
}

function parseSseFrame(frame: string): SseFrame | null {
  let event = 'message';
  const dataLines: string[] = [];
  for (const line of frame.split('\n')) {
    if (line.startsWith('event:')) event = line.slice(6).trim();
    else if (line.startsWith('data:')) dataLines.push(line.slice(5).trim());
  }
  if (!dataLines.length) return null;
  try {
    return { event, data: JSON.parse(dataLines.join('\n')) };
  } catch {
    return null;
  }
}

function extractCodeBlock(text: string): { lang: string; code: string } | null {
  const re = /```([\w+-]*)\r?\n([\s\S]*?)```/g;
  const match = re.exec(text);
  if (!match) return null;
  const code = match[2].replace(/\r?\n$/, '');
  if (!code.trim()) return null;
  return { lang: match[1] || '', code };
}

/* ------------------------------------------------------------------ */
/* Chat view provider                                                  */
/* ------------------------------------------------------------------ */

class ChatViewProvider implements vscode.WebviewViewProvider {
  public static readonly viewType = 'nexora.chatView';
  private view?: vscode.WebviewView;
  private conversationId: string | null = null;
  private abort?: AbortController;
  private pendingContext?: ChatContext;
  private history: HistoryItem[] = [];

  constructor(private readonly context: vscode.ExtensionContext) {}

  resolveWebviewView(view: vscode.WebviewView): void {
    this.view = view;
    view.webview.options = { enableScripts: true, localResourceRoots: [] };
    view.webview.html = this.getHtml(view.webview);

    view.webview.onDidReceiveMessage(async (msg: any) => {
      if (!msg || typeof msg !== 'object') return;
      switch (msg.type) {
        case 'ready':
          this.post({ type: 'history', items: this.history });
          this.post({ type: 'state', conversationId: this.conversationId, hasKey: !!(await this.context.secrets.get(SECRET_KEY)) });
          break;
        case 'send': {
          const text = typeof msg.text === 'string' ? msg.text.trim() : '';
          if (!text) return;
          const mode: Mode = MODES.includes(msg.mode) ? msg.mode : 'chat';
          const ctx = this.pendingContext;
          this.pendingContext = undefined;
          this.post({ type: 'context', context: null });
          void this.ask({ message: text, mode, model: msg.model, code: ctx?.code, fileName: ctx?.fileName, language: ctx?.language });
          break;
        }
        case 'stop':
          this.stop();
          break;
        case 'newChat':
          this.newChat();
          break;
        case 'setKey':
          void vscode.commands.executeCommand('nexora.setApiKey');
          break;
        case 'openWeb':
          void vscode.commands.executeCommand('nexora.openWebWorkspace');
          break;
      }
    });
  }

  post(message: unknown): void {
    this.view?.webview.postMessage(message);
  }

  newChat(): void {
    this.stop();
    this.conversationId = null;
    this.history = [];
    this.post({ type: 'history', items: [] });
    this.post({ type: 'state', conversationId: null });
  }

  stop(): void {
    this.abort?.abort();
  }

  setPendingContext(context: ChatContext): void {
    this.pendingContext = context;
    this.post({ type: 'context', context });
  }

  /** Streams one chat turn and resolves with the full assistant reply. */
  async ask(params: AskParams): Promise<string> {
    const cfg = vscode.workspace.getConfiguration('nexora');
    const serverUrl = String(cfg.get<string>('serverUrl') || '').replace(/\/+$/, '');
    const model = params.model || cfg.get<string>('defaultModel') || 'nexora-mini';
    const accessKey = await this.context.secrets.get(SECRET_KEY);
    const mode: Mode = MODES.includes(params.mode) ? params.mode : 'chat';

    if (!serverUrl) {
      const message = 'Set the NEXORA server URL first (command: "NEXORA: Set NEXORA Server URL").';
      this.history.push({ role: 'assistant', content: message, mode, model });
      this.post({ type: 'error', message });
      return '';
    }

    this.stop();
    const ac = new AbortController();
    this.abort = ac;

    const userItem: HistoryItem = { role: 'user', content: params.message, mode, model };
    this.history.push(userItem);
    this.post({ type: 'item', item: userItem });
    this.post({ type: 'status', streaming: true, mode, model });

    let full = '';
    try {
      const res = await fetch(`${serverUrl}/api/chat/stream`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(accessKey ? { Authorization: `Bearer ${accessKey}` } : {}),
        },
        body: JSON.stringify({
          conversationId: this.conversationId,
          message: params.message,
          mode,
          model,
          context: params.code ? { fileName: params.fileName, language: params.language, code: params.code } : undefined,
        }),
        signal: ac.signal,
      });

      if (!res.ok || !res.body) {
        const data: any = await res.json().catch(() => ({}));
        throw new Error(data?.error || `Request failed (${res.status})${res.status === 401 ? ' — set or refresh your NEXORA access key.' : ''}`);
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';

      const dispatch = (frame: string) => {
        const parsed = parseSseFrame(frame);
        if (!parsed) return;
        const { event, data } = parsed;
        if (event === 'meta' && typeof data.conversationId === 'string') {
          this.conversationId = data.conversationId;
        } else if (event === 'delta' && typeof data.text === 'string') {
          full += data.text;
          this.post({ type: 'delta', text: data.text });
        } else if (event === 'notice' && typeof data.text === 'string') {
          this.post({ type: 'notice', text: data.text });
        } else if (event === 'error' && typeof data.message === 'string') {
          this.post({ type: 'error', message: data.message });
        }
      };

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const frames = buffer.split('\n\n');
        buffer = frames.pop() || '';
        frames.forEach(dispatch);
      }
      if (buffer.trim()) dispatch(buffer);
    } catch (err: any) {
      if (err?.name === 'AbortError') {
        this.post({ type: 'notice', text: 'Generation stopped.' });
      } else {
        const message = err?.message || 'NEXORA request failed. Check the server URL and your connection.';
        this.post({ type: 'error', message });
        if (!full) full = `> ${message}`;
      }
    }

    const assistant: HistoryItem = { role: 'assistant', content: full, mode, model };
    if (full) this.history.push(assistant);
    this.post({ type: 'done', item: assistant });
    if (this.abort === ac) this.abort = undefined;
    return full;
  }

  private getHtml(webview: vscode.Webview): string {
    const nonce = Array.from({ length: 24 }, () => Math.floor(Math.random() * 36).toString(36)).join('');
    const csp = [
      "default-src 'none'",
      `style-src 'nonce-${nonce}'`,
      `script-src 'nonce-${nonce}'`,
    ].join('; ');

    const modeOptions = MODES.map((m) => `<option value="${m}">${m[0].toUpperCase() + m.slice(1)}</option>`).join('');

    return /* html */ `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta http-equiv="Content-Security-Policy" content="${csp}" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<style nonce="${nonce}">
  :root { color-scheme: light dark; }
  body { margin: 0; padding: 0; font-family: var(--vscode-font-family); font-size: var(--vscode-font-size); color: var(--vscode-foreground); background: transparent; display: flex; flex-direction: column; height: 100vh; }
  header { display: flex; align-items: center; gap: 6px; padding: 8px 10px; border-bottom: 1px solid var(--vscode-panel-border); flex-wrap: wrap; }
  header strong { font-size: 12px; letter-spacing: .04em; margin-right: auto; }
  select, button, textarea { font: inherit; color: var(--vscode-input-foreground); background: var(--vscode-input-background); border: 1px solid var(--vscode-input-border, transparent); border-radius: 4px; }
  select { padding: 3px 4px; font-size: 11px; }
  button { padding: 4px 9px; cursor: pointer; font-size: 11px; }
  button:hover { background: var(--vscode-button-hoverBackground); color: var(--vscode-button-foreground); }
  button.primary { background: var(--vscode-button-background); color: var(--vscode-button-foreground); border-color: transparent; }
  #log { flex: 1; overflow-y: auto; padding: 10px; display: flex; flex-direction: column; gap: 10px; min-height: 0; }
  .empty { color: var(--vscode-descriptionForeground); font-size: 12px; line-height: 1.6; padding: 6px 2px; }
  .msg { padding: 8px 10px; border-radius: 8px; font-size: 12px; line-height: 1.55; white-space: pre-wrap; word-break: break-word; }
  .user { align-self: flex-end; max-width: 90%; background: var(--vscode-textBlockQuote-background); border: 1px solid var(--vscode-panel-border); }
  .assistant { background: var(--vscode-editor-background); border: 1px solid var(--vscode-panel-border); }
  .who { font-size: 10px; text-transform: uppercase; letter-spacing: .08em; color: var(--vscode-descriptionForeground); margin-bottom: 4px; }
  .notice { font-size: 11px; color: var(--vscode-editorWarning-foreground); }
  .error { font-size: 11px; color: var(--vscode-errorForeground); }
  footer { border-top: 1px solid var(--vscode-panel-border); padding: 8px 10px 10px; display: flex; flex-direction: column; gap: 6px; }
  .ctx { display: none; align-items: center; gap: 6px; font-size: 11px; color: var(--vscode-descriptionForeground); }
  .ctx.on { display: flex; }
  .ctx button { padding: 1px 6px; }
  .row { display: flex; gap: 6px; align-items: flex-end; }
  textarea { flex: 1; resize: vertical; min-height: 46px; max-height: 160px; padding: 6px 8px; }
  .hint { font-size: 10.5px; color: var(--vscode-descriptionForeground); }
</style>
</head>
<body>
  <header>
    <strong>NEXORA AI</strong>
    <select id="mode" title="Mode">${modeOptions}</select>
    <button id="newBtn" title="Start a new conversation">New</button>
  </header>
  <div id="log"><div class="empty" id="empty">Ask NEXORA about your code. Use the editor context menu (Explain / Fix / Optimize / Tests / Docs / Send to Chat) to attach a selection.</div></div>
  <footer>
    <div class="ctx" id="ctx"><span id="ctxLabel"></span><button id="ctxClear" title="Remove context">×</button></div>
    <div class="row">
      <textarea id="input" placeholder="Ask NEXORA… (Ctrl+Enter to send)"></textarea>
      <button id="sendBtn" class="primary">Send</button>
      <button id="stopBtn" style="display:none">Stop</button>
    </div>
    <div class="hint" id="hint">Enter to send · Shift+Enter for a new line</div>
  </footer>
<script nonce="${nonce}">
(function () {
  const vscode = acquireVsCodeApi();
  const log = document.getElementById('log');
  const empty = document.getElementById('empty');
  const input = document.getElementById('input');
  const sendBtn = document.getElementById('sendBtn');
  const stopBtn = document.getElementById('stopBtn');
  const modeSel = document.getElementById('mode');
  const ctxBar = document.getElementById('ctx');
  const ctxLabel = document.getElementById('ctxLabel');
  const hint = document.getElementById('hint');
  let streaming = false;
  let liveEl = null;

  function atBottom() { return log.scrollHeight - log.scrollTop - log.clientHeight < 60; }
  function scrollDown() { log.scrollTop = log.scrollHeight; }
  function hideEmpty() { if (empty) empty.style.display = 'none'; }
  function addBubble(role, text) {
    hideEmpty();
    const stick = atBottom();
    const wrap = document.createElement('div');
    wrap.className = 'msg ' + role;
    const who = document.createElement('div');
    who.className = 'who';
    who.textContent = role === 'user' ? 'You' : 'NEXORA';
    const body = document.createElement('div');
    body.textContent = text || '';
    wrap.appendChild(who); wrap.appendChild(body);
    log.appendChild(wrap);
    if (stick) scrollDown();
    return body;
  }
  function addLine(cls, text) {
    const el = document.createElement('div');
    el.className = cls;
    el.textContent = text;
    log.appendChild(el);
    scrollDown();
  }
  function setStreaming(on) {
    streaming = on;
    sendBtn.style.display = on ? 'none' : '';
    stopBtn.style.display = on ? '' : 'none';
    hint.textContent = on ? 'NEXORA is thinking…' : 'Enter to send · Shift+Enter for a new line';
  }
  function send() {
    const text = input.value.trim();
    if (!text || streaming) return;
    vscode.postMessage({ type: 'send', text: text, mode: modeSel.value });
    input.value = '';
    liveEl = null;
  }
  sendBtn.addEventListener('click', send);
  stopBtn.addEventListener('click', function () { vscode.postMessage({ type: 'stop' }); });
  input.addEventListener('keydown', function (e) {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); }
  });
  document.getElementById('newBtn').addEventListener('click', function () {
    vscode.postMessage({ type: 'newChat' });
  });
  document.getElementById('ctxClear').addEventListener('click', function () {
    ctxBar.classList.remove('on');
  });

  window.addEventListener('message', function (ev) {
    const m = ev.data || {};
    if (m.type === 'history') {
      log.querySelectorAll('.msg').forEach(function (n) { n.remove(); });
      log.querySelectorAll('.notice,.error').forEach(function (n) { n.remove(); });
      liveEl = null;
      if (m.items && m.items.length) { hideEmpty(); m.items.forEach(function (it) { addBubble(it.role, it.content); }); scrollDown(); }
      else if (empty) empty.style.display = '';
    } else if (m.type === 'item') {
      addBubble(m.item.role, m.item.content);
    } else if (m.type === 'status') {
      setStreaming(!!m.streaming);
      if (m.streaming) addBubble('assistant', '');
      liveEl = log.querySelector('.msg.assistant:last-of-type > div:last-child');
      if (liveEl) liveEl.textContent = '…';
    } else if (m.type === 'delta') {
      if (!liveEl) { addBubble('assistant', ''); liveEl = log.querySelector('.msg.assistant:last-of-type > div:last-child'); }
      const stick = atBottom();
      liveEl.textContent = (liveEl.textContent === '…' ? '' : liveEl.textContent) + m.text;
      if (stick) scrollDown();
    } else if (m.type === 'notice') {
      addLine('notice', m.text);
    } else if (m.type === 'error') {
      addLine('error', m.message);
    } else if (m.type === 'done') {
      if (liveEl) liveEl.textContent = (m.item && m.item.content) || liveEl.textContent;
      liveEl = null;
      setStreaming(false);
    } else if (m.type === 'context') {
      if (m.context) { ctxLabel.textContent = 'Context: ' + (m.context.fileName || 'selection'); ctxBar.classList.add('on'); }
      else { ctxBar.classList.remove('on'); }
    } else if (m.type === 'state') {
      const saved = vscode.getState() || {};
      saved.hasKey = !!m.hasKey;
      vscode.setState(saved);
    }
  });
  vscode.postMessage({ type: 'ready' });
})();
</script>
</body>
</html>`;
  }
}

/* ------------------------------------------------------------------ */
/* Diff preview (TextDocumentContentProvider + WorkspaceEdit)          */
/* ------------------------------------------------------------------ */

class PreviewProvider implements vscode.TextDocumentContentProvider {
  private readonly contents = new Map<string, string>();

  set(uri: vscode.Uri, content: string): void {
    this.contents.set(uri.toString(), content);
  }

  provideTextDocumentContent(uri: vscode.Uri): string {
    return this.contents.get(uri.toString()) || '';
  }
}

async function previewEdit(
  provider: ChatViewProvider,
  document: vscode.TextDocument,
  range: vscode.Range,
  replacement: string,
  mode: Mode
): Promise<void> {
  const original = document.getText();
  const before = original.slice(0, document.offsetAt(range.start));
  const after = original.slice(document.offsetAt(range.end));
  const proposed = before + replacement + after;

  const previewUri = vscode.Uri.from({ scheme: 'nexora-preview', path: document.uri.path, query: String(Date.now()) });
  previewProvider.set(previewUri, proposed);
  const base = vscode.workspace.asRelativePath(document.uri, false);
  await vscode.commands.executeCommand('vscode.diff', document.uri, previewUri, `${base} (current) ↔ NEXORA suggestion`, { preview: true });

  const choice = await vscode.window.showInformationMessage(
    `Apply NEXORA's ${mode} suggestion to ${base}? Review the diff tab first — nothing changes until you choose Apply.`,
    { modal: true },
    'Apply',
    'Reject'
  );
  if (choice !== 'Apply') return;

  const edit = new vscode.WorkspaceEdit();
  edit.replace(document.uri, range, replacement);
  const applied = await vscode.workspace.applyEdit(edit);
  if (applied) {
    await document.save();
    vscode.window.showInformationMessage(`NEXORA: suggestion applied to ${base}.`);
  } else {
    vscode.window.showErrorMessage('NEXORA could not apply the suggestion. The file may have changed.');
  }
}

let previewProvider: PreviewProvider;

/* ------------------------------------------------------------------ */
/* Activation + commands                                               */
/* ------------------------------------------------------------------ */

export function activate(context: vscode.ExtensionContext): void {
  previewProvider = new PreviewProvider();
  const provider = new ChatViewProvider(context);

  context.subscriptions.push(
    vscode.workspace.registerTextDocumentContentProvider('nexora-preview', previewProvider),
    vscode.window.registerWebviewViewProvider(ChatViewProvider.viewType, provider, {
      webviewOptions: { retainContextWhenHidden: true },
    })
  );

  const post = (message: unknown) => provider.post(message);

  /** Returns the active editor's selection (or whole document), plus its location. */
  function readEditor(): { editor: vscode.TextEditor; code: string; selected: boolean; fileName: string; language: string } | null {
    const editor = vscode.window.activeTextEditor;
    if (!editor) {
      vscode.window.showWarningMessage('NEXORA: open a file in the editor first.');
      return null;
    }
    const doc = editor.document;
    const selected = !editor.selection.isEmpty;
    const code = selected ? doc.getText(editor.selection) : doc.getText();
    if (!code.trim()) {
      vscode.window.showWarningMessage('NEXORA: the selection or file is empty.');
      return null;
    }
    return {
      editor,
      code,
      selected,
      fileName: vscode.workspace.asRelativePath(doc.uri, false),
      language: doc.languageId,
    };
  }

  async function runMode(mode: Mode): Promise<void> {
    const editor = vscode.window.activeTextEditor;
    const read = readEditor();
    if (!read) return;
    const document = editor!.document;
    const selectionRange = new vscode.Range(editor!.selection.start, editor!.selection.end);

    await vscode.commands.executeCommand('nexora.chatView.focus');
    const reply = await provider.ask({
      message: PROMPTS[mode],
      mode,
      code: read.code,
      fileName: read.fileName,
      language: read.language,
    });

    // Offer an accept/reject diff only for modes that transform the same code.
    if (reply && (mode === 'fix' || mode === 'optimize')) {
      const block = extractCodeBlock(reply);
      if (block) {
        const fullRange = new vscode.Range(document.positionAt(0), document.positionAt(document.getText().length));
        await previewEdit(provider, document, read.selected ? selectionRange : fullRange, block.code, mode);
      } else {
        vscode.window.showInformationMessage('NEXORA: no replacement code block was returned, so no edit was proposed.');
      }
    }
  }

  const cmd = (id: string, fn: (...args: any[]) => any) => context.subscriptions.push(vscode.commands.registerCommand(id, fn));

  cmd('nexora.openChat', async () => {
    await vscode.commands.executeCommand('nexora.chatView.focus');
  });

  cmd('nexora.explain', () => runMode('explain'));
  cmd('nexora.fix', () => runMode('fix'));
  cmd('nexora.optimize', () => runMode('optimize'));
  cmd('nexora.tests', () => runMode('tests'));
  cmd('nexora.docs', () => runMode('docs'));
  cmd('nexora.review', () => runMode('review'));

  cmd('nexora.sendToChat', async () => {
    const read = readEditor();
    if (!read) return;
    await vscode.commands.executeCommand('nexora.chatView.focus');
    provider.setPendingContext({ fileName: read.fileName, language: read.language, code: read.code });
  });

  cmd('nexora.askAboutSelection', async () => {
    const read = readEditor();
    if (!read) return;
    await vscode.commands.executeCommand('nexora.chatView.focus');
    provider.setPendingContext({ fileName: read.fileName, language: read.language, code: read.code });
    const question = await vscode.window.showInputBox({
      prompt: `Ask NEXORA about ${read.fileName}${read.selected ? ' (selection attached)' : ''}`,
      placeHolder: 'e.g. Why does this fail when the list is empty?',
    });
    if (!question) return;
    await provider.ask({ message: question, mode: 'chat', code: read.code, fileName: read.fileName, language: read.language });
  });

  cmd('nexora.indexWorkspace', async () => {
    const files = await vscode.workspace.findFiles(
      '**/*.{ts,tsx,js,jsx,mjs,cjs,java,py,go,rs,json,css,html,md,sql}',
      '**/{node_modules,dist,out,build,.next,.git,vendor,coverage}/**',
      400
    );
    const index: WorkspaceFileInfo[] = [];
    for (const uri of files) {
      try {
        const bytes = await vscode.workspace.fs.readFile(uri);
        if (bytes.byteLength > 200_000) continue;
        const text = Buffer.from(bytes).toString('utf8');
        const exports = Array.from(
          text.matchAll(/export\s+(?:default\s+)?(?:async\s+)?(?:function|class|const|let|interface|type|enum)\s+([A-Za-z_$][\w$]*)/g)
        ).map((m) => m[1]);
        index.push({
          path: vscode.workspace.asRelativePath(uri, false),
          language: uri.path.split('.').pop() || 'text',
          lines: text.split('\n').length,
          exports: exports.slice(0, 12),
        });
      } catch {
        /* unreadable file — skip */
      }
    }
    await vscode.commands.executeCommand('nexora.chatView.focus');
    const summary = index.slice(0, 40).map((f) => `- \`${f.path}\` (${f.lines} lines)${f.exports.length ? ' — exports: ' + f.exports.join(', ') : ''}`).join('\n');
    post({ type: 'notice', text: `Indexed ${index.length} files locally (text-based Context Bridge index, not embeddings).` });
    if (summary) post({ type: 'notice', text: summary });
    const read = readEditor();
    if (read) provider.setPendingContext({ fileName: read.fileName, language: read.language, code: read.code });
    vscode.window.showInformationMessage(`NEXORA: indexed ${index.length} workspace files and attached the active file as context.`);
  });

  cmd('nexora.setApiKey', async () => {
    const key = await vscode.window.showInputBox({
      prompt: 'NEXORA access key (stored in VS Code SecretStorage, never in settings or files)',
      password: true,
      ignoreFocusOut: true,
      placeHolder: 'Leave empty to cancel',
    });
    if (!key) return;
    await context.secrets.store(SECRET_KEY, key.trim());
    vscode.window.showInformationMessage('NEXORA: access key saved securely.');
    post({ type: 'state', conversationId: null, hasKey: true });
  });

  cmd('nexora.clearApiKey', async () => {
    await context.secrets.delete(SECRET_KEY);
    vscode.window.showInformationMessage('NEXORA: access key removed.');
    post({ type: 'state', conversationId: null, hasKey: false });
  });

  cmd('nexora.setServerUrl', async () => {
    const cfg = vscode.workspace.getConfiguration('nexora');
    const current = cfg.get<string>('serverUrl') || 'https://nexora-ai.freecode.page';
    const value = await vscode.window.showInputBox({
      prompt: 'Base URL of your deployed NEXORA Worker (no trailing slash)',
      value: current,
      ignoreFocusOut: true,
      validateInput: (v) => (/^https?:\/\/[^\s]+$/i.test(v.trim()) ? undefined : 'Enter a full http(s) URL.'),
    });
    if (!value) return;
    await cfg.update('serverUrl', value.trim().replace(/\/+$/, ''), vscode.ConfigurationTarget.Global);
    vscode.window.showInformationMessage(`NEXORA: server URL set to ${value.trim().replace(/\/+$/, '')}.`);
  });

  cmd('nexora.openWebWorkspace', async () => {
    const cfg = vscode.workspace.getConfiguration('nexora');
    const base = String(cfg.get<string>('serverUrl') || '').replace(/\/+$/, '');
    if (!base) {
      vscode.window.showWarningMessage('NEXORA: set the server URL first.');
      return;
    }
    await vscode.env.openExternal(vscode.Uri.parse(`${base}/#/workspace`));
  });

  // Show the demo/live provider state once when the extension activates.
  void (async () => {
    try {
      const base = String(vscode.workspace.getConfiguration('nexora').get<string>('serverUrl') || '').replace(/\/+$/, '');
      if (!base) return;
      const res = await fetch(`${base}/api/status`);
      if (!res.ok) return;
      const status: any = await res.json();
      if (status?.demo) {
        vscode.window.setStatusBarMessage('NEXORA: demo engine (no AI provider key configured on the server)', 6000);
      }
    } catch {
      /* offline or unreachable server — chat will surface a clear error */
    }
  })();
}

export function deactivate(): void {
  /* nothing to dispose: subscriptions are handled by VS Code */
}
