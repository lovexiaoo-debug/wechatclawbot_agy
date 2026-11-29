import { execFile } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { DATA_DIR } from '../constants.js';
import { fetchAvailableModelOptions, resolveModelSelection } from './agent-client.js';
import { loadSidecarState, saveSidecarState } from './state.js';

const execFileAsync = promisify(execFile);

export interface CommandResult {
  handled: boolean;
  replyText?: string;
  replyFilePath?: string;
  resetConversation?: boolean;
}

function runPowerShellFile(scriptPath: string, args: string[] = []): Promise<string> {
  return execFileAsync(
    'powershell.exe',
    ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', scriptPath, ...args],
    { encoding: 'utf-8', windowsHide: true, timeout: 25_000 },
  ).then((res) => (res.stdout || '').trim());
}

/**
 * Handle built-in slash commands locally for fast, zero-token execution.
 */
export async function handleSlashCommand(params: {
  rawText: string;
  pluginRoot: string;
}): Promise<CommandResult> {
  const trimmed = params.rawText.trim();
  if (!trimmed.startsWith('/')) {
    return { handled: false };
  }

  const [cmdRaw, ...rest] = trimmed.split(/\s+/);
  const cmd = cmdRaw.toLowerCase();
  const arg = rest.join(' ').trim();
  const scriptsDir = join(params.pluginRoot, 'scripts');

  if (cmd === '/help') {
    const state = loadSidecarState();
    const { models } = await fetchAvailableModelOptions();
    const curOpt = models.find((m) => m.id === state.model);
    const modelLabel = curOpt ? `${curOpt.label} (${state.model})` : state.model;
    return {
      handled: true,
      replyText: [
        '📱 WeChat Agent 可用指令：',
        '/status - 查看系统 CPU/内存/磁盘与开机时间',
        '/screenshot - 截取当前电脑主屏并发送图片',
        '/awake - 开启/关闭防休眠模式',
        '/lock - 锁定电脑屏幕',
        '/sleep - 使电脑进入睡眠状态',
        '/reset - 清空上下文绑定，下条消息开新对话',
        '/model [序号|模型与思考等级] - 查看或切换模型（如 /model 5 或 /model carbon high）',
        '',
        `当前会话: ${state.activeConversationId || '尚未创建（下条消息自动新建）'}`,
        `当前模型: ${modelLabel}`,
      ].join('\n'),
    };
  }

  if (cmd === '/reset') {
    saveSidecarState({ activeConversationId: '', activeConversationModel: '' });
    return {
      handled: true,
      resetConversation: true,
      replyText: '🧹 已重置会话上下文。下一条微信消息将开启一个全新的 Antigravity 对话。',
    };
  }

  if (cmd === '/model') {
    const state = loadSidecarState();
    const { models } = await fetchAvailableModelOptions();
    if (!arg) {
      const curOpt = models.find((m) => m.id === state.model);
      const curLabel = curOpt ? `${curOpt.label} (${state.model})` : state.model;
      const listLines = models.map((m, idx) => {
        const mark = m.id === state.model ? ' ✅' : '';
        const quota = typeof m.quotaPercent === 'number' ? ` [${m.quotaPercent}%]` : '';
        return `${idx + 1}. ${m.label}${quota}${mark}`;
      });
      return {
        handled: true,
        replyText: [
          `当前模型: ${curLabel}`,
          '',
          '可选模型与思考等级：',
          ...listLines,
          '',
          '用法示例：',
          '/model 5',
          '/model carbon medium',
          '/model neon xhigh',
          '/model opus high',
        ].join('\n'),
      };
    }

    const matched = resolveModelSelection(arg, models);
    if (!matched) {
      return {
        handled: true,
        replyText: `⚠️ 未匹配到模型：“${arg}”\n请发送 /model 查看完整编号列表（支持序号如 /model 5，或关键词如 /model carbon medium）。`,
      };
    }

    const willReset = Boolean(
      state.activeConversationId && state.model !== matched.id && state.resetOnModelChange,
    );
    saveSidecarState(
      willReset
        ? { model: matched.id, activeConversationId: '', activeConversationModel: '' }
        : { model: matched.id },
    );

    const effectNote = willReset
      ? '已自动重置当前连续会话，下条消息将立即按新模型与思考等级创建新对话。'
      : '后续新建会话（或 /reset 后）将使用该模型与思考等级。';

    return {
      handled: true,
      resetConversation: willReset,
      replyText: `✅ 已将默认模型切换为: ${matched.label} (${matched.id})\n${effectNote}`,
    };
  }

  if (process.platform !== 'win32') {
    return {
      handled: true,
      replyText: `⚠️ 指令 ${cmd} 当前仅支持 Windows 系统。`,
    };
  }

  if (cmd === '/status') {
    const output = await runPowerShellFile(join(scriptsDir, 'status.ps1'));
    return {
      handled: true,
      replyText: output || '未能获取系统状态。',
    };
  }

  if (cmd === '/screenshot') {
    const outPath = join(DATA_DIR, 'screenshot.png');
    await runPowerShellFile(join(scriptsDir, 'screenshot.ps1'), ['-OutputPath', outPath]);
    if (!existsSync(outPath)) {
      return {
        handled: true,
        replyText: '❌ 截图失败，未生成图片文件。',
      };
    }
    return {
      handled: true,
      replyFilePath: outPath,
    };
  }

  if (cmd === '/awake') {
    const output = await runPowerShellFile(join(scriptsDir, 'toggle-awake.ps1'));
    const on = output.includes('ON');
    return {
      handled: true,
      replyText: on ? '☀️ 已开启防休眠挂机模式（系统将保持清醒）。' : '🌙 已关闭防休眠挂机模式。',
    };
  }

  if (cmd === '/lock') {
    setTimeout(() => {
      void runPowerShellFile(join(scriptsDir, 'lock.ps1')).catch(() => {});
    }, 600);
    return {
      handled: true,
      replyText: '🔒 正在锁定电脑屏幕...',
    };
  }

  if (cmd === '/sleep') {
    setTimeout(() => {
      void runPowerShellFile(join(scriptsDir, 'sleep.ps1')).catch(() => {});
    }, 1000);
    return {
      handled: true,
      replyText: '🌙 电脑即将进入睡眠模式...',
    };
  }

  return { handled: false };
}
