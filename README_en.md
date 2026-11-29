<div align="center">
  <img src="assets/logo.svg" width="72" height="72" alt="WeChat Agent Logo" />
  <h1>WeChat Agent for Antigravity 2.0</h1>
  <p><strong>Native WeChat Remote Bridge Plugin for Antigravity 2.0 (Sidecar Architecture)</strong></p>
  <p>Web UI QR Login · Continuous Multi-turn Sessions · Dynamic Model &amp; Thinking Switching · Multimodal File Exchange · Zero-Token System Commands</p>
  <p>v3.0.0 | MIT License | Antigravity 2.0+ | Node.js &gt;= 20 | Windows</p>
  <p><a href="README.md">简体中文</a> | <strong>English</strong></p>
</div>

---

## Overview

**WeChat Agent** connects your personal WeChat directly to a locally running **Antigravity 2.0** client, turning WeChat on your phone into a full-duplex remote control for your local AI Agent.

In `v3.0.0`, the project has been rebuilt from a legacy `.vsix` extension into a **native Antigravity 2.0 bundle (`plugin.json` + `sidecars` + `skills` + `rules`)**. No public server or legacy VS Code extension package is needed—open the **WeChat Agent** auxiliary pane inside Antigravity, scan the QR code, and start chatting. All credentials and session files stay strictly on your local machine.

---

## Key Features

- **Native Sidecar Web Console**: Built-in auxiliary pane UI with QR code login (auto-refresh on expiry), listener start/stop toggle, one-click jump to the active conversation in the main window, and live activity logs.
- **Continuous Multi-turn Conversations**: Incoming WeChat messages automatically dispatch to and continue the same Antigravity conversation so context carries across turns. Reset anytime from the UI or via `/reset`.
- **Dynamic Model & Thinking Level Selection (with Live Quota)**: Queries the local Antigravity Language Server for real-time available models and remaining quota percentages. Switch model family and thinking level (`Low` / `Medium` / `High` / `XHigh`) from the Web UI dropdowns or via `/model` in WeChat, with optional automatic session reset on model change.
- **Multimodal Messaging & Typing Indicator**:
  - Receives text, images, files, and WeChat voice-to-text transcripts for local Agent analysis;
  - Maintains the WeChat `"Typing..."` status while Antigravity is working (with automatic completion detection and a 10-minute safety timeout);
  - Replies concisely with text (auto-chunked at 1,800 chars) and generated images/files via the bundled `wechat-reply` skill while keeping intermediate tool noise off your phone.
- **Zero-Token Slash Commands**: Built-in `/status`, `/screenshot`, `/awake`, `/lock`, and `/sleep` commands execute locally inside the Sidecar with instant response and zero LLM token usage.
- **Single-Instance Lock & Log Redaction**: PID-verified `listener.lock` prevents duplicate pollers; rolling local logs (30-day retention) automatically mask `Bearer` tokens and secret fields.

---

## Installation & Uninstallation

> **Prerequisites**: Windows 10 / 11, **Antigravity 2.0+** installed and launched at least once, and **Node.js >= 20** (with `npm`).

### Option 1: Ask Antigravity to Install Automatically (Recommended)

Send the following prompt directly to Antigravity:

> Please install the WeChat Agent plugin from https://github.com/lovexiaoo-debug/wechatclawbot_agy . Clone the repository to a temporary directory, run `scripts/install-plugin.ps1` to build and deploy the plugin, verify the installation, and let me know how to open WeChat Agent in the side pane.

### Option 2: PowerShell Command Line

Clone this repository and run the installer script (it automatically installs build dependencies if needed, compiles TypeScript, deploys runtime files to `%USERPROFILE%\.gemini\config\plugins\wechat-antigravity`, and restarts any running Sidecar):

```powershell
git clone https://github.com/lovexiaoo-debug/wechatclawbot_agy.git
cd wechatclawbot_agy
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\install-plugin.ps1
```

Or via `npm` scripts in the repository root:

```powershell
npm install
npm run install:plugin
```

### Updating & Uninstalling

- **Update**: Run `git pull` in the repository directory and re-run `npm run install:plugin` (existing WeChat login credentials and settings are preserved).
- **Uninstall (keep WeChat login & state)**:
  ```powershell
  powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\uninstall-plugin.ps1 -KeepData
  ```
- **Full Uninstall (remove plugin and `~/.wechat-antigravity` data)**:
  ```powershell
  npm run uninstall:plugin
  ```

---

## Quick Start

1. **Open the Console**: After installation (restart Antigravity once if installing for the first time), open **WeChat Agent** in the auxiliary side pane.
2. **Scan to Bind**: Scan the QR code with your personal WeChat on your phone. Once bound, the indicator turns green (`监听运行中`).
3. **Configure Preferences**:
   - **Default Model / Thinking Level**: Pick a model family and thinking level (click `刷新模型` to refresh available models and quota percentages);
   - **Auto-start Listener**: Enabled by default so message listening starts automatically with Antigravity;
   - **Send Receipt (ACK)**: Enabled by default to send an immediate receipt when a message or voice note arrives;
   - **New Session on Model Change**: Enabled by default so switching models starts a clean conversation on the next WeChat message.
4. **Chat Remotely**: Send tasks, screenshots, or files from WeChat. Click `在主窗口打开` in the console anytime to inspect the full conversation in Antigravity.

---

## WeChat Slash Commands

Send any of the following commands starting with `/` in WeChat for instant local execution (zero LLM tokens):

| Command | Description |
| :--- | :--- |
| `/help` | List available commands, current bound conversation ID, and active model |
| `/model` | List all available models, thinking levels, and remaining quota percentages |
| `/model <index\|keywords>` | Switch default model & thinking level (e.g. `/model 5`, `/model carbon high`, `/model neon xhigh`, `/model opus high`) |
| `/reset` | Unbind the current conversation so the next WeChat message starts a fresh session |
| `/status` | Check real-time CPU load, memory usage, disk space, and system uptime |
| `/screenshot` | Capture a DPI-aware primary desktop screenshot and send it back to WeChat |
| `/awake` | Toggle Windows keep-awake mode (prevents system sleep while screen turns off) |
| `/lock` | Lock the Windows workstation immediately |
| `/sleep` | Put the PC into sleep mode |

---

## Project Layout & Data Paths

### Repository Structure

```text
wechatclawbot_agy/
├── plugin.json                      # Antigravity 2.0 plugin manifest
├── package.json                     # Build and installer scripts
├── assets/logo.svg                  # Plugin icon
├── rules/AGENTS.md                  # Always-on rule for replying to remote WeChat turns
├── skills/wechat-reply/SKILL.md     # Skill instructions for sending replies & files to WeChat
├── sidecars/wechat-bridge/          # Native Sidecar manifest & entrypoint
│   ├── sidecar.json
│   └── main.mjs
├── scripts/                         # Install/uninstall, WeChat reply CLI & Windows helper scripts
└── src/
    ├── sidecar/                     # Sidecar bridge, LS RPC client, Web UI & slash commands
    └── wechat/                      # WeChat iLink auth, long-poll monitor, AES-ECB crypto & media I/O
```

### Local Runtime Paths

| Path | Purpose |
| :--- | :--- |
| `%USERPROFILE%\.gemini\config\plugins\wechat-antigravity\` | Installed plugin runtime directory |
| `%USERPROFILE%\.wechat-antigravity\` | Local WeChat credentials, `sidecar_state.json`, `active_reply.json`, media cache, and logs (customizable via `WCC_DATA_DIR`) |

---

## Credits & License

- Adapted and rebuilt for Antigravity 2.0 native Sidecar architecture based on [bestxby/wechat-with-antigravity](https://github.com/bestxby/wechat-with-antigravity).
- Released under the [MIT License](LICENSE).
