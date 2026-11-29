import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadAccount, loadLatestAccount } from '../dist/wechat/accounts.js';
import { WeChatApi } from '../dist/wechat/api.js';
import { createSender } from '../dist/wechat/send.js';
import { loadActiveReply, markActiveReplyTypingDone } from '../dist/sidecar/state.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const MAX_CHUNK_LEN = 1800;

function parseArgs(argv) {
  const args = { text: '', textFile: '', file: '' };
  for (let i = 0; i < argv.length; i++) {
    const cur = argv[i];
    if (cur === '--text' && argv[i + 1] !== undefined) {
      args.text = argv[++i];
    } else if (cur === '--text-file' && argv[i + 1] !== undefined) {
      args.textFile = argv[++i];
    } else if (cur === '--file' && argv[i + 1] !== undefined) {
      args.file = argv[++i];
    }
  }
  return args;
}

function splitChunks(text, maxLen) {
  if (text.length <= maxLen) return [text];
  const chunks = [];
  let rest = text;
  while (rest.length > maxLen) {
    let cut = rest.lastIndexOf('\n', maxLen);
    if (cut < maxLen * 0.5) cut = maxLen;
    chunks.push(rest.slice(0, cut));
    rest = rest.slice(cut).replace(/^\n/, '');
  }
  if (rest) chunks.push(rest);
  return chunks;
}

async function main() {
  const parsed = parseArgs(process.argv.slice(2));
  const replyCtx = loadActiveReply();
  if (!replyCtx || !replyCtx.fromUserId) {
    console.error('未找到有效的微信回复上下文 (~/.wechat-antigravity/active_reply.json)');
    process.exit(1);
  }

  const account = (replyCtx.accountId && loadAccount(replyCtx.accountId)) || loadLatestAccount();
  if (!account) {
    console.error('未找到已登录的微信账号凭据');
    process.exit(1);
  }

  let bodyText = parsed.text;
  if (!bodyText && parsed.textFile) {
    if (!existsSync(parsed.textFile)) {
      console.error(`回复文本文件不存在: ${parsed.textFile}`);
      process.exit(1);
    }
    bodyText = readFileSync(parsed.textFile, 'utf-8').trim();
  }

  if (!bodyText && !parsed.file) {
    console.error('用法: node wechat-reply.mjs [--text "文本" | --text-file <路径>] [--file <附件路径>]');
    process.exit(1);
  }

  const api = new WeChatApi(account.botToken, account.baseUrl);
  const sender = createSender(api, account.accountId);

  if (bodyText) {
    for (const chunk of splitChunks(bodyText, MAX_CHUNK_LEN)) {
      await sender.sendText(replyCtx.fromUserId, replyCtx.contextToken || '', chunk);
    }
  }

  if (parsed.file) {
    await sender.sendFile(replyCtx.fromUserId, replyCtx.contextToken || '', parsed.file);
  }

  markActiveReplyTypingDone();
  console.log('微信消息回复成功');
}

main().catch((err) => {
  console.error('微信回复失败:', err);
  process.exit(1);
});
