<div align="center">
  <img src="assets/logo.svg" width="72" height="72" alt="WeChat Agent Logo" />
  <h1>WeChat Agent for Antigravity 2.0</h1>
  <p><strong>Antigravity 2.0 原生微信远程连接插件（Sidecar 架构）</strong></p>
  <p>面板扫码绑定 · 连续多轮对话 · 动态模型与思考等级切换 · 多模态文件收发 · 零 Token 快捷指令</p>
  <p>v3.0.0 | MIT License | Antigravity 2.0+ | Node.js &gt;= 20 | Windows</p>
  <p><strong>简体中文</strong> | <a href="README_en.md">English</a></p>
</div>

---

## 简介

本项目将个人微信直接接入本地运行的 **Antigravity 2.0** 客户端，使手机微信成为操控本地 AI Agent 的全双工远程终端。

`v3.0.0` 已从旧版 `.vsix` 扩展重构为 **Antigravity 2.0 原生插件（Plugin + Sidecar + Skill + Rule）**：无需额外部署公网服务器或安装旧版扩展，在客户端内打开 **WeChat Agent** 辅助面板扫码即可使用。所有微信凭证与对话数据均保存在本机。

---

## 主要功能

- **原生 Sidecar 可视化面板**：内置辅助面板（Aux Pane）Web UI 控制台，支持微信二维码展示与过期自动刷新、监听启停、绑定会话一键跳转主窗口及实时运行动态查看。
- **连续多轮会话接力**：微信消息自动派发并续接至同一个 Antigravity 会话，保持完整上下文记忆；也可随时在面板点击「重置对话」或发送 `/reset` 开启全新会话。
- **动态模型与思考等级切换（含实时额度）**：直连本机 Antigravity Language Server 拉取当前可用模型目录与剩余配额百分比，支持按「模型家族 + 思考等级（`Low` / `Medium` / `High` / `XHigh`）」在面板下拉框或微信 `/model` 指令实时切换，可选切换模型时自动新建会话。
- **多模态收发与输入状态守护**：
  - 支持接收微信文本、图片、文件及微信语音识别文本，自动落盘并交由 Agent 分析；
  - 任务执行期间自动维持微信顶部「对方正在输入中…」提示（含会话完成自动收尾与 10 分钟超时保护）；
  - 通过内置 `wechat-reply` 技能与全局回复规则，仅将精简结果或生成的图片/文件回传微信（长文本按 1,800 字自动分段），屏蔽中间工具调用噪音。
- **零 Token 本地快捷指令**：内置 `/status`、`/screenshot`、`/awake`、`/lock`、`/sleep` 等斜杠指令，由本地 Sidecar 直接执行，秒级返回且不消耗模型配额。
- **单实例防冲突与日志脱敏**：内置基于 PID 存活校验的 `listener.lock` 互斥锁防止重复监听；本地滚动日志（保留最近 30 天）自动脱敏 `Bearer` 令牌与密钥字段。

---

## 安装与卸载

> **前置要求**：Windows 10 / 11，已安装并启动过 **Antigravity 2.0+**，本机已安装 **Node.js >= 20**（含 `npm`）。

### 方式一：发给 Antigravity 自动安装（推荐）

将下面这段话直接发给 Antigravity：

> 请帮我安装微信连接插件：https://github.com/lovexiaoo-debug/wechatclawbot_agy 。克隆仓库到本地临时目录后运行 `scripts/install-plugin.ps1` 完成编译和插件部署，完成后核对插件安装状态并告知我如何在侧边栏打开 WeChat Agent。

### 方式二：PowerShell 命令行安装

克隆本仓库后运行一键安装脚本（脚本会自动检查并安装编译依赖、编译 TypeScript、部署至 `%USERPROFILE%\.gemini\config\plugins\wechat-antigravity` 并热重启运行中的 Sidecar）：

```powershell
git clone https://github.com/lovexiaoo-debug/wechatclawbot_agy.git
cd wechatclawbot_agy
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\install-plugin.ps1
```

也可在仓库根目录通过 `npm` 脚本执行：

```powershell
npm install
npm run install:plugin
```

### 更新与卸载

- **更新插件**：在仓库目录执行 `git pull`，随后重新运行 `npm run install:plugin`，原有微信登录态与配置会自动保留。
- **卸载插件（保留微信登录态与配置）**：
  ```powershell
  powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\uninstall-plugin.ps1 -KeepData
  ```
- **彻底卸载（含清除 `~/.wechat-antigravity` 本地凭证与状态）**：
  ```powershell
  npm run uninstall:plugin
  ```

---

## 快速上手

1. **打开控制台**：安装完成后（首次安装如未出现面板可重启一次 Antigravity），在客户端辅助面板打开 **WeChat Agent**。
2. **扫码绑定**：使用手机微信扫描面板中的二维码完成授权，状态变为「监听运行中」即表示就绪。
3. **配置偏好**：
   - **默认模型 / 思考等级**：在下拉框选择模型家族与思考等级（点击「刷新模型」可同步最新模型列表与剩余额度）；
   - **打开客户端自动监听**：默认开启，启动 Antigravity 后自动恢复监听；
   - **收到消息发送回执**：默认开启，收到微信消息或语音时立即回复确认提示；
   - **切换模型自动新建会话**：默认开启，更改默认模型后下一条微信消息自动按新模型创建新对话。
4. **远程对话**：直接在微信发送任务指令、报错截图或文档，Agent 完成后会将结论或结果文件回传至微信；点击面板上的「在主窗口打开」可随时在电脑端查看完整推理过程。

---

## 微信快捷指令速查

在微信聊天框发送以下 `/` 开头的指令，由插件本地直接响应（不消耗大模型额度）：

| 指令 | 功能说明 |
| :--- | :--- |
| `/help` | 查看所有可用快捷指令、当前绑定的会话 ID 与生效模型 |
| `/model` | 列出当前所有可选模型、思考等级及剩余配额百分比 |
| `/model <序号\|关键词>` | 切换默认模型与思考等级（如 `/model 5`、`/model carbon high`、`/model neon xhigh`、`/model opus high`） |
| `/reset` | 清空当前连续会话绑定，下一条微信消息将新建独立对话 |
| `/status` | 查看电脑实时 CPU 负载、内存占用、各磁盘分区容量与系统已运行时间 |
| `/screenshot` | 截取电脑主屏幕高清画面（支持高 DPI 缩放）并发送图片到微信 |
| `/awake` | 切换 Windows 防休眠挂机模式（息屏不断网，保障全天候在线响应） |
| `/lock` | 立即锁定电脑屏幕 |
| `/sleep` | 使电脑进入系统睡眠状态 |

---

## 目录结构与数据路径

### 仓库结构

```text
wechatclawbot_agy/
├── plugin.json                      # Antigravity 2.0 插件清单
├── package.json                     # 构建与安装脚本配置
├── assets/logo.svg                  # 插件图标
├── rules/AGENTS.md                  # 微信远程消息自动回传规则
├── skills/wechat-reply/SKILL.md     # Agent 结果与附件回传技能说明
├── sidecars/wechat-bridge/          # 原生 Sidecar 声明与启动入口
│   ├── sidecar.json
│   └── main.mjs
├── scripts/                         # 安装/卸载、微信回传及系统控制脚本
│   ├── install-plugin.ps1
│   ├── uninstall-plugin.ps1
│   ├── wechat-reply.mjs
│   ├── status.ps1
│   ├── screenshot.ps1
│   ├── keep-awake.ps1 / toggle-awake.ps1
│   └── lock.ps1 / sleep.ps1
└── src/
    ├── sidecar/                     # Sidecar 桥接服务、LS 会话/模型客户端、Web UI 与快捷指令
    └── wechat/                      # 微信 iLink 登录、长轮询监听、AES-ECB 加解密与媒体收发
```

### 本机运行路径

| 路径 | 用途 |
| :--- | :--- |
| `%USERPROFILE%\.gemini\config\plugins\wechat-antigravity\` | 插件安装运行目录 |
| `%USERPROFILE%\.wechat-antigravity\` | 本地微信账号凭证、`sidecar_state.json`、`active_reply.json`、媒体缓存与运行日志（可由环境变量 `WCC_DATA_DIR` 自定义） |

---

## 致谢与开源协议

- 本项目基于 [bestxby/wechat-with-antigravity](https://github.com/bestxby/wechat-with-antigravity) 重构并适配 Antigravity 2.0 原生 Sidecar 插件架构，感谢原作者的基础工作。
- 遵循 [MIT License](LICENSE) 开源协议。
