export function renderWebUiHtml(version: string): string {
  return `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>WeChat Agent</title>
  <script src="/preload.js"></script>
  <style>
    :root {
      color-scheme: light dark;
      --font-sans: Arial, "DengXian", "等线", "Microsoft YaHei", sans-serif;
    }
    * { box-sizing: border-box; }
    [hidden] { display: none !important; }
    body {
      margin: 0;
      padding: 14px;
      font-family: var(--font-sans);
      font-size: 13px;
      line-height: 1.5;
      color: var(--foreground, #1f2328);
      background: var(--background, #fafafa);
      font-variant-numeric: tabular-nums;
    }
    .stack {
      display: flex;
      flex-direction: column;
      gap: 12px;
      max-width: 680px;
      margin: 0 auto;
    }
    .card {
      border: 1px solid var(--border, rgba(127, 127, 127, 0.22));
      background: var(--card, rgba(127, 127, 127, 0.05));
      border-radius: 10px;
      padding: 14px;
      display: flex;
      flex-direction: column;
      gap: 10px;
    }
    .row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      flex-wrap: wrap;
    }
    .title-group {
      display: flex;
      align-items: center;
      gap: 8px;
    }
    h1 {
      margin: 0;
      font-size: 15px;
      font-weight: 600;
    }
    h2 {
      margin: 0;
      font-size: 13px;
      font-weight: 600;
      color: var(--foreground, #1f2328);
    }
    .muted {
      color: var(--muted-foreground, #667085);
      font-size: 12px;
    }
    .pill {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      padding: 2px 8px;
      border-radius: 999px;
      font-size: 12px;
      border: 1px solid var(--border, rgba(127, 127, 127, 0.25));
      background: rgba(127, 127, 127, 0.08);
    }
    .dot {
      width: 8px;
      height: 8px;
      border-radius: 50%;
      background: #9ca3af;
      flex-shrink: 0;
    }
    .dot.running { background: #16a34a; }
    .dot.warn { background: #f59e0b; }
    .dot.error { background: #dc2626; }
    button, select {
      font-family: var(--font-sans);
      font-size: 12px;
      border-radius: 6px;
      border: 1px solid var(--border, rgba(127, 127, 127, 0.3));
      background: var(--background, #ffffff);
      color: var(--foreground, #1f2328);
      padding: 6px 12px;
      cursor: pointer;
    }
    button:hover { opacity: 0.9; }
    button:disabled { opacity: 0.5; cursor: not-allowed; }
    button.primary {
      background: var(--primary, #1f2328);
      color: var(--primary-foreground, #ffffff);
      border-color: transparent;
    }
    button.danger {
      color: #dc2626;
      border-color: rgba(220, 38, 38, 0.35);
      background: transparent;
    }
    .qr-box {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 10px;
      padding: 12px;
      border: 1px dashed var(--border, rgba(127, 127, 127, 0.35));
      border-radius: 8px;
      background: rgba(255, 255, 255, 0.92);
    }
    .qr-box img {
      width: 180px;
      height: 180px;
      display: block;
    }
    .qr-hint {
      color: #374151;
      font-size: 12px;
      text-align: center;
    }
    .kv {
      display: grid;
      grid-template-columns: 92px 1fr;
      gap: 6px 10px;
      align-items: center;
      font-size: 12px;
    }
    .mono {
      font-family: Consolas, "Courier New", monospace;
      font-size: 12px;
      word-break: break-all;
    }
    .toggle-label {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      font-size: 12px;
      cursor: pointer;
    }
    .cmd-grid {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(180px, 1fr));
      gap: 6px;
      font-size: 12px;
    }
    .cmd-item {
      padding: 6px 8px;
      border-radius: 6px;
      border: 1px solid var(--border, rgba(127, 127, 127, 0.18));
      background: rgba(127, 127, 127, 0.04);
    }
    .logs {
      max-height: 200px;
      overflow-y: auto;
      display: flex;
      flex-direction: column;
      gap: 4px;
      font-size: 12px;
    }
    .log-line {
      display: flex;
      gap: 8px;
      padding: 4px 6px;
      border-radius: 4px;
      background: rgba(127, 127, 127, 0.04);
    }
    .log-line.warn { color: #d97706; }
    .log-line.error { color: #dc2626; }
    .log-time { color: var(--muted-foreground, #667085); flex-shrink: 0; }
  </style>
</head>
<body>
  <div class="stack">
    <div class="card">
      <div class="row">
        <div class="title-group">
          <h1>WeChat Agent</h1>
          <span class="muted">v${version}</span>
        </div>
        <div class="pill">
          <span id="status-dot" class="dot"></span>
          <span id="status-text">初始化中…</span>
        </div>
      </div>
      <div class="muted">通过微信远程连续操控当前 Antigravity 2.0，多轮上下文自动串联。</div>
    </div>

    <div id="login-card" class="card" hidden>
      <div class="row">
        <h2>微信扫码绑定</h2>
        <button id="btn-refresh-qr">刷新二维码</button>
      </div>
      <div class="qr-box">
        <img id="qr-img" alt="微信登录二维码" hidden />
        <div id="qr-loading" class="qr-hint">正在请求微信登录二维码…</div>
        <div class="qr-hint">请使用手机微信扫一扫完成授权，凭证仅加密保存于本机。</div>
      </div>
    </div>

    <div id="connected-card" class="card" hidden>
      <div class="row">
        <div>
          <h2>已绑定微信</h2>
          <div id="user-label" class="muted">账号就绪</div>
        </div>
        <div class="row">
          <button id="btn-daemon" class="primary">启动监听</button>
          <button id="btn-disconnect" class="danger">断开绑定</button>
        </div>
      </div>
    </div>

    <div class="card">
      <div class="row">
        <h2>连续对话与模型配置</h2>
        <div class="row">
          <button id="btn-open-conv" hidden>在主窗口打开</button>
          <button id="btn-reset-conv">重置对话</button>
        </div>
      </div>
      <div class="kv">
        <span class="muted">绑定会话</span>
        <span id="conv-id" class="mono">尚未创建（下条微信消息自动新建）</span>
        <span class="muted">默认模型</span>
        <div class="row">
          <select id="select-family"></select>
          <button id="btn-refresh-models" type="button">刷新模型</button>
        </div>
        <span class="muted">思考等级</span>
        <div class="row">
          <select id="select-thinking"></select>
          <span id="model-id-hint" class="muted mono"></span>
        </div>
        <span class="muted">运行选项</span>
        <div class="row">
          <label class="toggle-label">
            <input type="checkbox" id="chk-autostart" />
            打开客户端自动监听
          </label>
          <label class="toggle-label">
            <input type="checkbox" id="chk-ack" />
            收到消息发送回执
          </label>
          <label class="toggle-label">
            <input type="checkbox" id="chk-reset-on-model" />
            切换模型自动新建会话
          </label>
        </div>
      </div>
    </div>

    <div class="card">
      <h2>微信快捷指令</h2>
      <div class="cmd-grid">
        <div class="cmd-item"><b>/reset</b> 新建独立会话</div>
        <div class="cmd-item"><b>/status</b> 系统资源状态</div>
        <div class="cmd-item"><b>/screenshot</b> 主屏实时截图</div>
        <div class="cmd-item"><b>/awake</b> 切换防休眠挂机</div>
        <div class="cmd-item"><b>/lock</b> 立即锁定屏幕</div>
        <div class="cmd-item"><b>/sleep</b> 电脑进入睡眠</div>
        <div class="cmd-item"><b>/model</b> 切换模型档位</div>
        <div class="cmd-item"><b>/help</b> 查看指令帮助</div>
      </div>
    </div>

    <div class="card">
      <div class="row">
        <h2>运行动态</h2>
        <span class="muted">每 3 秒自动刷新</span>
      </div>
      <div id="logs" class="logs">
        <div class="muted">暂无动态</div>
      </div>
    </div>
  </div>

  <script>
    (function () {
      const apiFetch = (path, opts) => {
        if (window.sidecar && typeof window.sidecar.fetch === 'function') {
          return window.sidecar.fetch(path, opts);
        }
        return fetch(path, opts);
      };

      const el = (id) => document.getElementById(id);
      let currentConvId = '';
      let currentDaemonRunning = false;
      let availableModels = [];

      const THINKING_LABELS = {
        Low: 'Low（低）',
        Medium: 'Medium（中）',
        High: 'High（高）',
        XHigh: 'XHigh（超高）',
        Default: 'Default（默认）',
      };

      function getOrderedFamilies(models) {
        const seen = new Set();
        const out = [];
        for (const m of models) {
          if (!seen.has(m.family)) {
            seen.add(m.family);
            out.push({
              family: m.family,
              quotaPercent: m.quotaPercent,
            });
          }
        }
        return out;
      }

      function renderThinkingOptions(family, selectedThinking) {
        const selectThinking = el('select-thinking');
        const list = availableModels.filter((m) => m.family === family);
        selectThinking.innerHTML = '';
        for (const item of list) {
          const opt = document.createElement('option');
          opt.value = item.thinking;
          opt.textContent = THINKING_LABELS[item.thinking] || item.thinking;
          selectThinking.appendChild(opt);
        }
        const matched = list.find((m) => m.thinking === selectedThinking) || list[0];
        if (matched) {
          selectThinking.value = matched.thinking;
        }
        selectThinking.disabled = list.length <= 1 && (!matched || matched.thinking === 'Default');
      }

      function renderModelSelectors(selectedModelId) {
        const selectFamily = el('select-family');
        const selectThinking = el('select-thinking');
        const hintEl = el('model-id-hint');

        const activeOpt =
          availableModels.find((m) => m.id === selectedModelId) ||
          availableModels.find((m) => m.id === 'gemini-4-carbon-medium') ||
          availableModels[0] ||
          null;

        if (hintEl) {
          if (activeOpt) {
            const quota = typeof activeOpt.quotaPercent === 'number' ? ' · 额度 ' + activeOpt.quotaPercent + '%' : '';
            hintEl.textContent = activeOpt.id + quota;
          } else {
            hintEl.textContent = selectedModelId || '';
          }
        }

        const isEditing =
          document.activeElement === selectFamily || document.activeElement === selectThinking;
        if (isEditing || availableModels.length === 0) {
          return;
        }

        const families = getOrderedFamilies(availableModels);
        selectFamily.innerHTML = '';
        for (const f of families) {
          const opt = document.createElement('option');
          opt.value = f.family;
          const quota = typeof f.quotaPercent === 'number' ? ' (' + f.quotaPercent + '%)' : '';
          opt.textContent = f.family + quota;
          selectFamily.appendChild(opt);
        }

        if (activeOpt) {
          selectFamily.value = activeOpt.family;
          renderThinkingOptions(activeOpt.family, activeOpt.thinking);
        }
      }

      function applyState(s) {
        const dot = el('status-dot');
        const statusText = el('status-text');
        const loginCard = el('login-card');
        const connectedCard = el('connected-card');
        const qrImg = el('qr-img');
        const qrLoading = el('qr-loading');
        const btnDaemon = el('btn-daemon');
        const convIdEl = el('conv-id');
        const btnOpenConv = el('btn-open-conv');

        currentDaemonRunning = Boolean(s.daemonRunning);
        currentConvId = s.activeConversationId || '';
        if (Array.isArray(s.availableModels)) {
          availableModels = s.availableModels;
        }

        if (s.authStatus === 'connected') {
          loginCard.hidden = true;
          connectedCard.hidden = false;
          el('user-label').textContent = '用户标识: ' + (s.userName || '已就绪');
          if (currentDaemonRunning) {
            dot.className = 'dot running';
            statusText.textContent = '监听运行中';
            btnDaemon.textContent = '停止监听';
            btnDaemon.className = '';
          } else {
            dot.className = 'dot warn';
            statusText.textContent = '已绑定（监听已暂停）';
            btnDaemon.textContent = '启动监听';
            btnDaemon.className = 'primary';
          }
        } else {
          loginCard.hidden = false;
          connectedCard.hidden = true;
          dot.className = 'dot warn';
          statusText.textContent = s.authStatus === 'loading' ? '获取二维码中…' : '等待微信扫码';
          if (s.qrDataUrl) {
            qrImg.src = s.qrDataUrl;
            qrImg.hidden = false;
            qrLoading.hidden = true;
          } else {
            qrImg.hidden = true;
            qrLoading.hidden = false;
          }
        }

        convIdEl.textContent = currentConvId || '尚未创建（下条微信消息自动新建）';
        btnOpenConv.hidden = !currentConvId;

        renderModelSelectors(s.model);
        el('chk-autostart').checked = Boolean(s.autoStart);
        el('chk-ack').checked = Boolean(s.sendAck);
        el('chk-reset-on-model').checked = s.resetOnModelChange !== false;

        const logsEl = el('logs');
        const entries = Array.isArray(s.activities) ? s.activities : [];
        if (entries.length === 0) {
          logsEl.innerHTML = '<div class="muted">暂无动态</div>';
        } else {
          logsEl.innerHTML = entries.map((item) => {
            const cls = item.level === 'error' ? 'log-line error' : item.level === 'warn' ? 'log-line warn' : 'log-line';
            const msg = String(item.message || '').replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
            return '<div class="' + cls + '"><span class="log-time">' + item.time + '</span><span>' + msg + '</span></div>';
          }).join('');
        }
      }

      async function poll() {
        try {
          const res = await apiFetch('/api/state');
          if (!res.ok) return;
          const data = await res.json();
          applyState(data);
        } catch {}
      }

      async function post(path, body) {
        const res = await apiFetch(path, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: body ? JSON.stringify(body) : '{}'
        });
        if (res.ok) {
          await poll();
        }
      }

      el('btn-refresh-qr').addEventListener('click', () => post('/api/login/start'));
      el('btn-disconnect').addEventListener('click', () => post('/api/login/disconnect'));
      el('btn-daemon').addEventListener('click', () => {
        post(currentDaemonRunning ? '/api/daemon/stop' : '/api/daemon/start');
      });
      el('btn-reset-conv').addEventListener('click', () => post('/api/conversation/reset'));
      el('btn-open-conv').addEventListener('click', () => {
        if (currentConvId && window.sidecar && window.sidecar.ui && typeof window.sidecar.ui.toggleConversation === 'function') {
          window.sidecar.ui.toggleConversation(currentConvId);
        }
      });
      el('select-family').addEventListener('change', (e) => {
        const nextFamily = e.target.value;
        const curThinking = el('select-thinking').value;
        const candidates = availableModels.filter((m) => m.family === nextFamily);
        const nextOpt =
          candidates.find((m) => m.thinking === curThinking) ||
          candidates.find((m) => m.thinking === 'Medium') ||
          candidates.find((m) => m.thinking === 'High') ||
          candidates[0];
        if (nextOpt) {
          renderThinkingOptions(nextFamily, nextOpt.thinking);
          void post('/api/settings', { model: nextOpt.id });
        }
      });
      el('select-thinking').addEventListener('change', (e) => {
        const curFamily = el('select-family').value;
        const nextThinking = e.target.value;
        const nextOpt = availableModels.find(
          (m) => m.family === curFamily && m.thinking === nextThinking,
        );
        if (nextOpt) {
          void post('/api/settings', { model: nextOpt.id });
        }
      });
      el('btn-refresh-models').addEventListener('click', () => post('/api/models/refresh'));
      el('chk-autostart').addEventListener('change', (e) => post('/api/settings', { autoStart: e.target.checked }));
      el('chk-ack').addEventListener('change', (e) => post('/api/settings', { sendAck: e.target.checked }));
      el('chk-reset-on-model').addEventListener('change', (e) => post('/api/settings', { resetOnModelChange: e.target.checked }));

      void poll();
      setInterval(poll, 3000);
    })();
  </script>
</body>
</html>`;
}
