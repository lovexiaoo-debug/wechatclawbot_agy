import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { logger } from '../logger.js';

export interface SidecarSdkApp {
  config: { projectId?: string; conversationId?: string };
  sendMessage(conversationId: string, message: string, opts?: { title?: string; projectId?: string }): unknown;
  startConversation(message: string, opts?: { model?: string; projectId?: string }): unknown;
  getConversationMetadata(conversationId: string): unknown;
}

export interface ModelOption {
  id: string;
  label: string;
  family: string;
  thinking: string;
  modelEnum?: string;
  quotaPercent?: number | null;
}

export interface ConversationInfo {
  id: string;
  metadata?: {
    projectId?: string;
    tags?: string[];
  };
  annotations?: {
    title?: string;
    archived?: boolean;
  };
  state?: {
    summary?: string;
    runState?: string;
    updateTime?: string;
  };
}

const DEFAULT_FALLBACK_MODEL = 'gemini-4-carbon-medium';
const MODEL_CACHE_TTL_MS = 30_000;

const FALLBACK_MODEL_OPTIONS: ModelOption[] = [
  { id: 'gemini-4-neon-high', label: 'Gemini 4 Neon (High)', family: 'Gemini 4 Neon', thinking: 'High', modelEnum: 'MODEL_PLACEHOLDER_M532' },
  { id: 'gemini-4-neon-xhigh', label: 'Gemini 4 Neon (XHigh)', family: 'Gemini 4 Neon', thinking: 'XHigh', modelEnum: 'MODEL_PLACEHOLDER_M535' },
  { id: 'gemini-4-neon-medium', label: 'Gemini 4 Neon (Medium)', family: 'Gemini 4 Neon', thinking: 'Medium', modelEnum: 'MODEL_PLACEHOLDER_M533' },
  { id: 'gemini-4-neon-low', label: 'Gemini 4 Neon (Low)', family: 'Gemini 4 Neon', thinking: 'Low', modelEnum: 'MODEL_PLACEHOLDER_M534' },
  { id: 'gemini-4-carbon-medium', label: 'Gemini 4 Carbon (Medium)', family: 'Gemini 4 Carbon', thinking: 'Medium', modelEnum: 'MODEL_PLACEHOLDER_M437' },
  { id: 'gemini-4-carbon-high', label: 'Gemini 4 Carbon (High)', family: 'Gemini 4 Carbon', thinking: 'High', modelEnum: 'MODEL_PLACEHOLDER_M427' },
  { id: 'gemini-4-carbon-low', label: 'Gemini 4 Carbon (Low)', family: 'Gemini 4 Carbon', thinking: 'Low', modelEnum: 'MODEL_PLACEHOLDER_M438' },
  { id: 'gemini-4-argon-medium', label: 'Gemini 4 Argon (Medium)', family: 'Gemini 4 Argon', thinking: 'Medium', modelEnum: 'MODEL_PLACEHOLDER_M418' },
  { id: 'gemini-4-argon-high', label: 'Gemini 4 Argon (High)', family: 'Gemini 4 Argon', thinking: 'High', modelEnum: 'MODEL_PLACEHOLDER_M417' },
  { id: 'gemini-4-argon-low', label: 'Gemini 4 Argon (Low)', family: 'Gemini 4 Argon', thinking: 'Low', modelEnum: 'MODEL_PLACEHOLDER_M419' },
  { id: 'gemini-4-hydrogen-high', label: 'Gemini 4 Hydrogen (High)', family: 'Gemini 4 Hydrogen', thinking: 'High', modelEnum: 'MODEL_PLACEHOLDER_M525' },
  { id: 'gemini-4-hydrogen-xhigh', label: 'Gemini 4 Hydrogen (XHigh)', family: 'Gemini 4 Hydrogen', thinking: 'XHigh', modelEnum: 'MODEL_PLACEHOLDER_M528' },
  { id: 'gemini-4-hydrogen-medium', label: 'Gemini 4 Hydrogen (Medium)', family: 'Gemini 4 Hydrogen', thinking: 'Medium', modelEnum: 'MODEL_PLACEHOLDER_M526' },
  { id: 'gemini-4-hydrogen-low', label: 'Gemini 4 Hydrogen (Low)', family: 'Gemini 4 Hydrogen', thinking: 'Low', modelEnum: 'MODEL_PLACEHOLDER_M527' },
  { id: 'gemini-pro-orchestrator-neon', label: 'Orchestrator (Neon)', family: 'Orchestrator (Neon)', thinking: 'Default', modelEnum: 'MODEL_PLACEHOLDER_M537' },
  { id: 'gemini-pro-orchestrator', label: 'Orchestrator (Carbon)', family: 'Orchestrator (Carbon)', thinking: 'Default', modelEnum: 'MODEL_PLACEHOLDER_M667' },
  { id: 'gemini-pro-orchestrator-argon', label: 'Orchestrator (Argon)', family: 'Orchestrator (Argon)', thinking: 'Default', modelEnum: 'MODEL_PLACEHOLDER_M681' },
  { id: 'gemini-3.8-flash-high', label: 'Gemini 3.8 Flash (High)', family: 'Gemini 3.8 Flash', thinking: 'High', modelEnum: 'MODEL_PLACEHOLDER_M318' },
  { id: 'gemini-3.8-flash-medium', label: 'Gemini 3.8 Flash (Medium)', family: 'Gemini 3.8 Flash', thinking: 'Medium', modelEnum: 'MODEL_PLACEHOLDER_M319' },
  { id: 'gemini-3.8-flash-low', label: 'Gemini 3.8 Flash (Low)', family: 'Gemini 3.8 Flash', thinking: 'Low', modelEnum: 'MODEL_PLACEHOLDER_M320' },
  { id: 'claude-opus-5-5-low', label: 'Claude Opus 5.5 (Low)', family: 'Claude Opus 5.5', thinking: 'Low', modelEnum: 'MODEL_PLACEHOLDER_M400' },
  { id: 'claude-opus-5-5-medium', label: 'Claude Opus 5.5 (Medium)', family: 'Claude Opus 5.5', thinking: 'Medium', modelEnum: 'MODEL_PLACEHOLDER_M401' },
  { id: 'claude-opus-5-5-high', label: 'Claude Opus 5.5 (High)', family: 'Claude Opus 5.5', thinking: 'High', modelEnum: 'MODEL_PLACEHOLDER_M402' },
  { id: 'claude-sonnet-5-5-low', label: 'Claude Sonnet 5.5 (Low)', family: 'Claude Sonnet 5.5', thinking: 'Low', modelEnum: 'MODEL_PLACEHOLDER_M403' },
  { id: 'claude-sonnet-5-5-medium', label: 'Claude Sonnet 5.5 (Medium)', family: 'Claude Sonnet 5.5', thinking: 'Medium', modelEnum: 'MODEL_PLACEHOLDER_M404' },
  { id: 'claude-sonnet-5-5-high', label: 'Claude Sonnet 5.5 (High)', family: 'Claude Sonnet 5.5', thinking: 'High', modelEnum: 'MODEL_PLACEHOLDER_M405' },
  { id: 'gpt-oss-120b-medium', label: 'GPT-OSS 120B (Medium)', family: 'GPT-OSS 120B', thinking: 'Medium', modelEnum: 'MODEL_OPENAI_GPT_OSS_120B_MEDIUM' },
];

let cachedModels: { expiresAt: number; data: { models: ModelOption[]; defaultModelId: string } } | null = null;

function getLsConfig(): { lsAddress: string; csrfToken: string } {
  const lsAddress = process.env.ANTIGRAVITY_LS_ADDRESS || '';
  const csrfToken = process.env.ANTIGRAVITY_CSRF_TOKEN || '';
  if (!lsAddress || !csrfToken) {
    throw new Error('缺少 ANTIGRAVITY_LS_ADDRESS 或 ANTIGRAVITY_CSRF_TOKEN 环境变量');
  }
  return { lsAddress, csrfToken };
}

async function callLsEndpoint<T>(path: string, body: Record<string, unknown>): Promise<T> {
  const { lsAddress, csrfToken } = getLsConfig();
  const url = `http://${lsAddress}${path}`;
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Connect-Protocol-Version': '1',
      'x-antigravity-csrf-token': csrfToken,
      'x-codeium-csrf-token': csrfToken,
    },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(`${path} HTTP ${res.status}: ${text}`);
  }
  return (await res.json()) as T;
}

async function callConversationService<T>(method: string, body: Record<string, unknown>): Promise<T> {
  return callLsEndpoint<T>(`/product.v1.ConversationService/${method}`, body);
}

async function callLanguageServerService<T>(method: string, body: Record<string, unknown>): Promise<T> {
  return callLsEndpoint<T>(`/exa.language_server_pb.LanguageServerService/${method}`, body);
}

function parseLabelToFamilyAndThinking(label: string): { family: string; thinking: string } {
  const trimmed = label.trim();
  const match = trimmed.match(/^(.+?)\s*\((Low|Medium|High|XHigh)\)$/i);
  if (!match) {
    return { family: trimmed, thinking: 'Default' };
  }
  const rawThinking = match[2].toLowerCase();
  const thinking =
    rawThinking === 'low'
      ? 'Low'
      : rawThinking === 'medium'
        ? 'Medium'
        : rawThinking === 'high'
          ? 'High'
          : 'XHigh';
  return { family: match[1].trim(), thinking };
}

function readConfiguredOrchestratorEnum(): string {
  try {
    const configPath = join(homedir(), '.gemini', 'config', 'config.json');
    if (!existsSync(configPath)) return '';
    const parsed = JSON.parse(readFileSync(configPath, 'utf-8')) as {
      userSettings?: { orchestratorModel?: string };
    };
    return typeof parsed?.userSettings?.orchestratorModel === 'string'
      ? parsed.userSettings.orchestratorModel
      : '';
  } catch {
    return '';
  }
}

/**
 * Fetch available model + thinking level combinations from Antigravity Language Server.
 */
export async function fetchAvailableModelOptions(
  forceRefresh = false,
): Promise<{ models: ModelOption[]; defaultModelId: string }> {
  if (!forceRefresh && cachedModels && Date.now() < cachedModels.expiresAt) {
    return cachedModels.data;
  }

  try {
    const [configData, availableData] = await Promise.all([
      callLanguageServerService<{
        clientModelConfigs?: Array<{
          label?: string;
          disabled?: boolean;
          modelOrAlias?: { model?: string };
          quotaInfo?: { remainingFraction?: number };
        }>;
        defaultOverrideModelConfig?: { modelOrAlias?: { model?: string } };
      }>('GetCascadeModelConfigData', {}),
      callLanguageServerService<{
        response?: {
          models?: Record<
            string,
            {
              displayName?: string;
              model?: string;
              quotaInfo?: { remainingFraction?: number };
            }
          >;
        };
      }>('GetAvailableModels', {}),
    ]);

    const rawModels = availableData?.response?.models || {};
    const enumToId = new Map<string, string>();
    const labelToId = new Map<string, string>();

    for (const [id, info] of Object.entries(rawModels)) {
      const modelEnum = info?.model || '';
      const displayName = (info?.displayName || '').trim().toLowerCase();
      const isTiered = id.includes('-tiered');

      if (modelEnum) {
        const prev = enumToId.get(modelEnum);
        if (!prev || (!isTiered && prev.includes('-tiered'))) {
          enumToId.set(modelEnum, id);
        }
      }
      if (displayName) {
        const prev = labelToId.get(displayName);
        if (!prev || (!isTiered && prev.includes('-tiered'))) {
          labelToId.set(displayName, id);
        }
      }
    }

    const models: ModelOption[] = [];
    const seenIds = new Set<string>();
    for (const item of configData?.clientModelConfigs || []) {
      if (item.disabled === true) continue;
      const label = (item.label || '').trim();
      const modelEnum = item.modelOrAlias?.model || '';
      const id =
        (modelEnum ? enumToId.get(modelEnum) : undefined) ||
        (label ? labelToId.get(label.toLowerCase()) : undefined);
      if (!id || seenIds.has(id)) continue;

      seenIds.add(id);
      const { family, thinking } = parseLabelToFamilyAndThinking(label || id);
      const frac = item.quotaInfo?.remainingFraction;
      const quotaPercent = typeof frac === 'number' ? Math.round(frac * 100) : null;

      models.push({
        id,
        label: label || id,
        family,
        thinking,
        modelEnum: modelEnum || undefined,
        quotaPercent,
      });
    }

    if (models.length === 0) {
      return { models: FALLBACK_MODEL_OPTIONS, defaultModelId: DEFAULT_FALLBACK_MODEL };
    }

    const configuredEnum = readConfiguredOrchestratorEnum();
    const overrideEnum = configData?.defaultOverrideModelConfig?.modelOrAlias?.model || '';
    const defaultModelId =
      (configuredEnum && enumToId.get(configuredEnum)) ||
      (overrideEnum && enumToId.get(overrideEnum)) ||
      (seenIds.has(DEFAULT_FALLBACK_MODEL) ? DEFAULT_FALLBACK_MODEL : models[0].id);

    const data = { models, defaultModelId };
    cachedModels = { expiresAt: Date.now() + MODEL_CACHE_TTL_MS, data };
    return data;
  } catch (err) {
    logger.warn('fetchAvailableModelOptions failed, using fallback catalog', {
      error: err instanceof Error ? err.message : String(err),
    });
    return { models: FALLBACK_MODEL_OPTIONS, defaultModelId: DEFAULT_FALLBACK_MODEL };
  }
}

/**
 * Resolve user input (index, legacy tier alias, exact id/label, or fuzzy tokens) to a ModelOption.
 */
export function resolveModelSelection(rawInput: string, options: ModelOption[]): ModelOption | null {
  const q = rawInput.trim();
  if (!q || options.length === 0) return null;

  if (/^\d+$/.test(q)) {
    const idx = parseInt(q, 10);
    if (idx >= 1 && idx <= options.length) {
      return options[idx - 1];
    }
    return null;
  }

  const lower = q.toLowerCase();
  if (lower === 'pro') {
    return (
      options.find((o) => o.id === 'gemini-4-carbon-high') ||
      options.find((o) => o.id === 'gemini-4-neon-high') ||
      options[0]
    );
  }
  if (lower === 'flash') {
    return options.find((o) => o.id === 'gemini-3.8-flash-medium') || options[0];
  }
  if (lower === 'flash_lite') {
    return options.find((o) => o.id === 'gemini-3.8-flash-low') || options[0];
  }

  const exact = options.find(
    (o) => o.id.toLowerCase() === lower || o.label.toLowerCase() === lower,
  );
  if (exact) return exact;

  const tokens = lower.split(/[\s_()/-]+/).filter(Boolean);
  if (tokens.length === 0) return null;

  const matched = options.filter((o) => {
    const hay = `${o.id} ${o.label} ${o.family} ${o.thinking}`.toLowerCase();
    return tokens.every((tok) => hay.includes(tok));
  });

  if (matched.length === 0) return null;
  if (matched.length === 1) return matched[0];

  return (
    matched.find((o) => o.thinking === 'Medium') ||
    matched.find((o) => o.thinking === 'High') ||
    matched[0]
  );
}

export async function getConversation(conversationId: string): Promise<ConversationInfo | null> {
  if (!conversationId) return null;
  try {
    return await callConversationService<ConversationInfo>('GetConversation', { conversationId });
  } catch (err) {
    logger.warn('GetConversation failed', {
      conversationId,
      error: err instanceof Error ? err.message : String(err),
    });
    return null;
  }
}

export async function listRecentConversations(pageSize = 15): Promise<ConversationInfo[]> {
  try {
    const resp = await callConversationService<{ conversations?: ConversationInfo[] }>('ListConversations', {
      pageSize,
      includeArchived: false,
    });
    return resp.conversations || [];
  } catch (err) {
    logger.warn('ListConversations failed', {
      error: err instanceof Error ? err.message : String(err),
    });
    return [];
  }
}

export async function createConversation(opts: {
  title: string;
  model: string;
  projectId?: string;
  promptText: string;
}): Promise<ConversationInfo> {
  const payload: Record<string, unknown> = {
    title: opts.title,
    model: opts.model || DEFAULT_FALLBACK_MODEL,
    tags: ['wechat'],
    prompt: [{ text: opts.promptText }],
  };
  if (opts.projectId) {
    payload.projectId = opts.projectId;
  }
  const resp = await callConversationService<{ conversation?: ConversationInfo }>('CreateConversation', payload);
  if (!resp.conversation?.id) {
    throw new Error('CreateConversation 未返回 conversation.id');
  }
  return resp.conversation;
}

/**
 * Dispatch a WeChat message to the active continuous conversation, or create a new
 * conversation if none is bound, the previous conversation is unavailable, or the
 * selected model changed with resetOnModelChange enabled.
 */
export async function dispatchToConversation(params: {
  sidecarApp: SidecarSdkApp;
  activeConversationId: string;
  activeConversationModel?: string;
  resetOnModelChange?: boolean;
  model: string;
  projectId?: string;
  promptText: string;
  messageTitle?: string;
}): Promise<{ conversationId: string; createdNew: boolean; usedModel: string }> {
  const {
    sidecarApp,
    activeConversationId,
    activeConversationModel,
    resetOnModelChange = true,
    model,
    projectId,
    promptText,
    messageTitle,
  } = params;
  const targetModel = model || DEFAULT_FALLBACK_MODEL;

  const modelChanged = Boolean(
    resetOnModelChange &&
      activeConversationModel &&
      activeConversationModel !== targetModel,
  );

  if (activeConversationId && !modelChanged) {
    const existing = await getConversation(activeConversationId);
    if (existing && !existing.annotations?.archived) {
      try {
        sidecarApp.sendMessage(activeConversationId, promptText, {
          title: messageTitle || '微信新消息',
          projectId: existing.metadata?.projectId || projectId || undefined,
        });
        return {
          conversationId: activeConversationId,
          createdNew: false,
          usedModel: activeConversationModel || targetModel,
        };
      } catch (err) {
        logger.warn('sendMessage to existing conversation failed, creating a new one', {
          activeConversationId,
          error: err instanceof Error ? err.message : String(err),
        });
      }
    }
  }

  const created = await createConversation({
    title: '微信远程会话',
    model: targetModel,
    projectId: projectId || undefined,
    promptText,
  });
  return { conversationId: created.id, createdNew: true, usedModel: targetModel };
}
