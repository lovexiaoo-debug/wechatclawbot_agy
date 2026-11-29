import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { DATA_DIR } from '../constants.js';
import { loadJson, saveJson } from '../store.js';

export interface SidecarState {
  activeConversationId: string;
  activeConversationModel: string;
  model: string;
  resetOnModelChange: boolean;
  projectId: string;
  autoStart: boolean;
  sendAck: boolean;
  lastFromUserId: string;
  lastContextToken: string;
  lastMessageAt: string;
}

export interface ActiveReplyContext {
  fromUserId: string;
  contextToken: string;
  accountId: string;
  conversationId: string;
  typingActive: boolean;
  updatedAt: string;
}

export interface ActivityEntry {
  time: string;
  level: 'info' | 'warn' | 'error';
  message: string;
}

const STATE_FILE = join(DATA_DIR, 'sidecar_state.json');
const ACTIVE_REPLY_FILE = join(DATA_DIR, 'active_reply.json');

const LEGACY_MODEL_MIGRATION: Record<string, string> = {
  pro: 'gemini-4-carbon-medium',
  flash: 'gemini-3.8-flash-medium',
  flash_lite: 'gemini-3.8-flash-low',
};

const DEFAULT_STATE: SidecarState = {
  activeConversationId: '',
  activeConversationModel: '',
  model: 'gemini-4-carbon-medium',
  resetOnModelChange: true,
  projectId: '',
  autoStart: true,
  sendAck: true,
  lastFromUserId: '',
  lastContextToken: '',
  lastMessageAt: '',
};

const MAX_ACTIVITIES = 30;
const activities: ActivityEntry[] = [];

/** Append an in-memory status log entry for the Web UI panel. */
export function pushActivity(level: ActivityEntry['level'], message: string): void {
  const now = new Date(Date.now() + 8 * 60 * 60 * 1000);
  const time = now.toISOString().slice(11, 19);
  activities.unshift({ time, level, message });
  if (activities.length > MAX_ACTIVITIES) {
    activities.length = MAX_ACTIVITIES;
  }
}

export function getActivities(): ActivityEntry[] {
  return [...activities];
}

export function loadSidecarState(): SidecarState {
  const saved = loadJson<Partial<SidecarState>>(STATE_FILE, {});
  const merged: SidecarState = {
    ...DEFAULT_STATE,
    ...saved,
  };
  const migratedModel = LEGACY_MODEL_MIGRATION[merged.model];
  if (migratedModel) {
    merged.model = migratedModel;
  }
  return merged;
}

export function saveSidecarState(patch: Partial<SidecarState>): SidecarState {
  const next: SidecarState = {
    ...loadSidecarState(),
    ...patch,
  };
  saveJson(STATE_FILE, next);
  return next;
}

export function loadActiveReply(): ActiveReplyContext | null {
  if (!existsSync(ACTIVE_REPLY_FILE)) return null;
  try {
    return JSON.parse(readFileSync(ACTIVE_REPLY_FILE, 'utf-8')) as ActiveReplyContext;
  } catch {
    return null;
  }
}

export function saveActiveReply(ctx: ActiveReplyContext): void {
  if (!existsSync(DATA_DIR)) {
    mkdirSync(DATA_DIR, { recursive: true });
  }
  writeFileSync(ACTIVE_REPLY_FILE, JSON.stringify(ctx, null, 2), 'utf-8');
}

export function markActiveReplyTypingDone(): void {
  const cur = loadActiveReply();
  if (cur && cur.typingActive) {
    saveActiveReply({
      ...cur,
      typingActive: false,
      updatedAt: new Date().toISOString(),
    });
  }
}

export function getActiveReplyPath(): string {
  return ACTIVE_REPLY_FILE;
}
