import { existsSync, mkdirSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import * as QRCode from 'qrcode';
import { DATA_DIR } from '../constants.js';
import { logger } from '../logger.js';
import { deleteAccount, loadLatestAccount } from '../wechat/accounts.js';
import { WeChatApi } from '../wechat/api.js';
import { startQrLogin, waitForQrScan } from '../wechat/login.js';
import {
  extractFirstFileItem,
  extractFirstImageUrl,
  extractFirstVoiceItem,
  extractText,
  saveImageToFile,
} from '../wechat/media.js';
import { createMonitor } from '../wechat/monitor.js';
import { createSender } from '../wechat/send.js';
import { MessageType, type WeixinMessage } from '../wechat/types.js';
import {
  dispatchToConversation,
  fetchAvailableModelOptions,
  getConversation,
  resolveModelSelection,
  type SidecarSdkApp,
} from './agent-client.js';
import { handleSlashCommand } from './commands.js';
import {
  getActivities,
  loadActiveReply,
  loadSidecarState,
  pushActivity,
  saveActiveReply,
  saveSidecarState,
  type SidecarState,
} from './state.js';
import { renderWebUiHtml } from './webview.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const PLUGIN_ROOT = join(__dirname, '..', '..');
const LOCK_PATH = join(DATA_DIR, 'listener.lock');

async function loadSidecarSdk(): Promise<{ SidecarApp: new () => SidecarSdkApp & { page: Function; api: Function; run: Function; close: Function } }> {
  try {
    return await import('sidecar_sdk' as string);
  } catch {
    const base = process.env.ANTIGRAVITY_APP_DATA_DIR || join(homedir(), '.gemini', 'antigravity');
    const fallback = join(base, 'lib', 'node_modules', 'sidecar_sdk', 'index.mjs');
    return await import(pathToFileURL(fallback).href);
  }
}

function getVersion(): string {
  try {
    const pkg = JSON.parse(readFileSync(join(PLUGIN_ROOT, 'package.json'), 'utf-8'));
    return pkg.version || '3.0.0';
  } catch {
    return '3.0.0';
  }
}

function acquireListenerLock(): boolean {
  if (!existsSync(DATA_DIR)) {
    mkdirSync(DATA_DIR, { recursive: true });
  }
  if (existsSync(LOCK_PATH)) {
    const rawPid = readFileSync(LOCK_PATH, 'utf-8').trim();
    const pid = parseInt(rawPid, 10);
    if (!Number.isNaN(pid) && pid > 0 && pid !== process.pid) {
      try {
        process.kill(pid, 0);
        return false;
      } catch {
        // Stale lock
      }
    }
  }
  writeFileSync(LOCK_PATH, String(process.pid), 'utf-8');
  return true;
}

function releaseListenerLock(): void {
  try {
    if (existsSync(LOCK_PATH)) {
      const pid = parseInt(readFileSync(LOCK_PATH, 'utf-8').trim(), 10);
      if (pid === process.pid) {
        unlinkSync(LOCK_PATH);
      }
    }
  } catch {
    // ignore
  }
}

export async function startWeChatSidecar(): Promise<void> {
  const { SidecarApp } = await loadSidecarSdk();
  const app = new SidecarApp();
  const version = getVersion();

  let authStatus: 'loading' | 'disconnected' | 'connected' = 'disconnected';
  let userName = '';
  let qrDataUrl = '';
  let loginPolling = false;
  let daemonRunning = false;
  let activeMonitor: { run: () => Promise<void>; stop: () => void } | null = null;
  let stopActiveTyping: (() => void) | null = null;
  let typingWatchTimer: NodeJS.Timeout | null = null;

  const stopTypingIndicator = () => {
    if (typingWatchTimer) {
      clearInterval(typingWatchTimer);
      typingWatchTimer = null;
    }
    if (stopActiveTyping) {
      try { stopActiveTyping(); } catch {}
      stopActiveTyping = null;
    }
  };

  const watchReplyCompletion = (conversationId: string) => {
    if (typingWatchTimer) {
      clearInterval(typingWatchTimer);
    }
    const startedAt = Date.now();
    const MAX_TYPING_MS = 10 * 60 * 1000;
    let idleSeenAt = 0;

    typingWatchTimer = setInterval(async () => {
      const replyCtx = loadActiveReply();
      if (!replyCtx || !replyCtx.typingActive) {
        stopTypingIndicator();
        return;
      }
      if (Date.now() - startedAt > MAX_TYPING_MS) {
        pushActivity('warn', '等待回复超时，已自动停止输入中状态');
        stopTypingIndicator();
        return;
      }
      const conv = await getConversation(conversationId);
      if (conv?.state?.runState === 'RUN_STATE_IDLE') {
        if (!idleSeenAt) {
          idleSeenAt = Date.now();
        } else if (Date.now() - idleSeenAt >= 4000) {
          // Conversation finished and reply script was not marked done
          stopTypingIndicator();
        }
      } else {
        idleSeenAt = 0;
      }
    }, 3000);
    typingWatchTimer.unref?.();
  };

  const stopDaemon = () => {
    stopTypingIndicator();
    if (activeMonitor) {
      activeMonitor.stop();
      activeMonitor = null;
    }
    daemonRunning = false;
    releaseListenerLock();
    pushActivity('info', '微信消息监听已停止');
  };

  const startDaemon = () => {
    if (daemonRunning) return;
    const account = loadLatestAccount();
    if (!account) {
      pushActivity('warn', '尚未绑定微信账号，无法启动监听');
      return;
    }
    if (!acquireListenerLock()) {
      pushActivity('warn', '检测到另一个监听实例正在运行，已跳过启动');
      return;
    }

    const api = new WeChatApi(account.botToken, account.baseUrl);
    const sender = createSender(api, account.accountId);
    daemonRunning = true;
    pushActivity('info', '微信消息监听已启动');

    const monitor = createMonitor(api, {
      onMessage: async (msg: WeixinMessage) => {
        if (msg.message_type !== MessageType.USER || !msg.item_list) return;
        if (account.userId && msg.from_user_id !== account.userId) return;

        const fromUserId = msg.from_user_id || '';
        const contextToken = msg.context_token || '';
        const userText = msg.item_list.map(extractText).filter(Boolean).join('\n');
        const imageItem = extractFirstImageUrl(msg.item_list);
        const fileItem = extractFirstFileItem(msg.item_list);
        const voiceItem = extractFirstVoiceItem(msg.item_list);

        let imagePath = '';
        if (imageItem) {
          imagePath = (await saveImageToFile(imageItem)) || '';
        }

        if (!userText && !imageItem && !fileItem && !voiceItem) return;

        saveSidecarState({
          lastFromUserId: fromUserId,
          lastContextToken: contextToken,
          lastMessageAt: new Date().toISOString(),
        });

        pushActivity('info', `收到微信消息: ${(userText || '[媒体消息]').slice(0, 60)}`);

        // 1. Check built-in slash commands first
        if (userText.trim().startsWith('/')) {
          const cmdRes = await handleSlashCommand({
            rawText: userText,
            pluginRoot: PLUGIN_ROOT,
          });
          if (cmdRes.handled) {
            if (cmdRes.replyFilePath) {
              await sender.sendFile(fromUserId, contextToken, cmdRes.replyFilePath);
            }
            if (cmdRes.replyText) {
              await sender.sendText(fromUserId, contextToken, cmdRes.replyText);
            }
            pushActivity('info', `已执行快捷指令: ${userText.trim().split(/\s+/)[0]}`);
            return;
          }
        }

        // 2. Normal conversation turn: keep typing & route to continuous conversation
        stopTypingIndicator();
        stopActiveTyping = sender.startTyping(fromUserId, contextToken);

        const state = loadSidecarState();
        if (state.sendAck) {
          const ack = voiceItem?.voice_item?.text
            ? `🔊 语音识别：“${voiceItem.voice_item.text}”\n✅ 已收到，正在处理中...`
            : '✅ 已收到，正在处理中...';
          sender.sendText(fromUserId, contextToken, ack).catch((err) => {
            logger.warn('Failed to send ACK', { error: String(err) });
          });
        }

        const parts: string[] = [];
        if (userText) parts.push(`文本内容: ${userText}`);
        if (imagePath) parts.push(`附带图片本地路径: ${imagePath}`);
        if (fileItem?.local_file_path) {
          parts.push(`附带文件本地路径: ${fileItem.local_file_path} (文件名: ${fileItem.file_item?.file_name || ''})`);
        }

        const replyScript = join(PLUGIN_ROOT, 'scripts', 'wechat-reply.mjs');
        const replyTmpPath = join(DATA_DIR, 'last-reply.txt');
        const promptText = [
          `【微信远程消息】来自用户 ${fromUserId}`,
          ...parts,
          '',
          '要求：',
          '1. 在当前连续对话上下文中完成用户请求。',
          `2. 完成后，请将要发回微信的精简答复写入 "${replyTmpPath}"，并运行命令回传微信：`,
          `   node "${replyScript}" --text-file "${replyTmpPath}"`,
          `   （如需附带发送图片或文件，可加参数 --file "<本地文件路径>"）`,
        ].join('\n');

        try {
          const dispatched = await dispatchToConversation({
            sidecarApp: app,
            activeConversationId: state.activeConversationId,
            activeConversationModel: state.activeConversationModel,
            resetOnModelChange: state.resetOnModelChange,
            model: state.model,
            projectId: state.projectId || app.config.projectId,
            promptText,
            messageTitle: '微信消息',
          });

          saveSidecarState({
            activeConversationId: dispatched.conversationId,
            activeConversationModel: dispatched.usedModel,
          });
          saveActiveReply({
            fromUserId,
            contextToken,
            accountId: account.accountId,
            conversationId: dispatched.conversationId,
            typingActive: true,
            updatedAt: new Date().toISOString(),
          });
          watchReplyCompletion(dispatched.conversationId);

          pushActivity(
            'info',
            dispatched.createdNew
              ? `已新建对话 ${dispatched.conversationId.slice(0, 8)}（模型: ${dispatched.usedModel}）并派发任务`
              : `已续接对话 ${dispatched.conversationId.slice(0, 8)}（模型: ${dispatched.usedModel}）处理本轮消息`,
          );
        } catch (err) {
          stopTypingIndicator();
          const msgErr = err instanceof Error ? err.message : String(err);
          pushActivity('error', `唤醒 Antigravity 对话失败: ${msgErr}`);
          await sender
            .sendText(fromUserId, contextToken, `❌ 唤醒 Antigravity 失败: ${msgErr}`)
            .catch(() => {});
        }
      },
      onSessionExpired: async () => {
        pushActivity('warn', '微信登录会话已过期，请重新扫码绑定');
        authStatus = 'disconnected';
        stopDaemon();
        void startLoginFlow();
      },
    });

    activeMonitor = monitor;
    void monitor.run().catch((err) => {
      logger.error('Monitor loop crashed', { error: err instanceof Error ? err.message : String(err) });
      daemonRunning = false;
      releaseListenerLock();
    });
  };

  const startLoginFlow = async () => {
    const existing = loadLatestAccount();
    if (existing) {
      authStatus = 'connected';
      userName = existing.userId || existing.accountId;
      qrDataUrl = '';
      if (loadSidecarState().autoStart) {
        startDaemon();
      }
      return;
    }

    if (loginPolling) return;
    loginPolling = true;
    authStatus = 'loading';
    qrDataUrl = '';

    try {
      while (loginPolling) {
        const { qrcodeUrl, qrcodeId } = await startQrLogin();
        qrDataUrl = await QRCode.toDataURL(qrcodeUrl, {
          type: 'image/png',
          width: 280,
          margin: 2,
        });
        authStatus = 'disconnected';
        pushActivity('info', '已生成微信登录二维码，等待扫码');

        try {
          const accountData = await waitForQrScan(qrcodeId);
          loginPolling = false;
          authStatus = 'connected';
          userName = accountData.userId || accountData.accountId;
          qrDataUrl = '';
          pushActivity('info', `微信扫码绑定成功: ${userName}`);
          if (loadSidecarState().autoStart) {
            startDaemon();
          }
          return;
        } catch (err) {
          const errMsg = err instanceof Error ? err.message : String(err);
          if (errMsg.includes('expired')) {
            pushActivity('info', '二维码已过期，正在自动刷新');
            authStatus = 'loading';
            continue;
          }
          throw err;
        }
      }
    } catch (err) {
      loginPolling = false;
      authStatus = 'disconnected';
      pushActivity('error', `登录流程失败: ${err instanceof Error ? err.message : String(err)}`);
    }
  };

  // Register Web UI routes
  app.page('/', () => renderWebUiHtml(version));

  app.api(
    '/api/state',
    async () => {
      const state = loadSidecarState();
      const { models } = await fetchAvailableModelOptions();
      return {
        version,
        authStatus,
        userName,
        qrDataUrl,
        daemonRunning,
        activeConversationId: state.activeConversationId,
        activeConversationModel: state.activeConversationModel,
        model: state.model,
        resetOnModelChange: state.resetOnModelChange,
        availableModels: models,
        autoStart: state.autoStart,
        sendAck: state.sendAck,
        activities: getActivities(),
      };
    },
    'GET',
  );

  app.api('/api/models/refresh', async () => {
    const { models } = await fetchAvailableModelOptions(true);
    pushActivity('info', `已刷新可用模型列表（共 ${models.length} 项）`);
    return { ok: true, availableModels: models };
  });

  app.api('/api/login/start', async () => {
    loginPolling = false;
    void startLoginFlow();
    return { ok: true };
  });

  app.api('/api/login/disconnect', async () => {
    loginPolling = false;
    stopDaemon();
    const account = loadLatestAccount();
    if (account) {
      deleteAccount(account.accountId);
    }
    pushActivity('info', '已断开当前微信绑定');
    void startLoginFlow();
    return { ok: true };
  });

  app.api('/api/daemon/start', async () => {
    startDaemon();
    return { ok: true, daemonRunning };
  });

  app.api('/api/daemon/stop', async () => {
    stopDaemon();
    return { ok: true, daemonRunning };
  });

  app.api('/api/conversation/reset', async () => {
    saveSidecarState({ activeConversationId: '', activeConversationModel: '' });
    pushActivity('info', '已重置连续会话绑定，下条微信消息将新建对话');
    return { ok: true };
  });

  app.api('/api/settings', async (data: Record<string, unknown>) => {
    const cur = loadSidecarState();
    const patch: Partial<SidecarState> = {};
    const nextResetOnModelChange =
      typeof data.resetOnModelChange === 'boolean' ? data.resetOnModelChange : cur.resetOnModelChange;
    if (typeof data.resetOnModelChange === 'boolean') {
      patch.resetOnModelChange = data.resetOnModelChange;
    }

    let switchedLabel = '';
    let autoResetConv = false;
    if (typeof data.model === 'string' && data.model.trim()) {
      const { models } = await fetchAvailableModelOptions();
      const matched = resolveModelSelection(data.model.trim(), models);
      if (!matched) {
        return { ok: false, error: `未知模型: ${data.model.trim()}` };
      }
      patch.model = matched.id;
      switchedLabel = matched.label;
      if (matched.id !== cur.model && nextResetOnModelChange && cur.activeConversationId) {
        patch.activeConversationId = '';
        patch.activeConversationModel = '';
        autoResetConv = true;
      }
    }
    if (typeof data.autoStart === 'boolean') {
      patch.autoStart = data.autoStart;
    }
    if (typeof data.sendAck === 'boolean') {
      patch.sendAck = data.sendAck;
    }
    const next = saveSidecarState(patch);
    if (switchedLabel) {
      pushActivity(
        'info',
        autoResetConv
          ? `已切换默认模型为 ${switchedLabel}（已自动重置会话，下条消息生效）`
          : `已切换默认模型为 ${switchedLabel}`,
      );
    } else {
      pushActivity('info', '已更新插件配置');
    }
    return { ok: true, state: next };
  });

  process.on('SIGINT', () => {
    stopDaemon();
    process.exit(0);
  });
  process.on('SIGTERM', () => {
    stopDaemon();
    process.exit(0);
  });

  await app.run();
  pushActivity('info', `WeChat Agent Sidecar v${version} 已启动`);
  void startLoginFlow();
}
