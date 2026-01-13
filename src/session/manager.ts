/**
 * Session persistence manager.
 */

import {
  existsSync,
  mkdirSync,
  readFileSync,
  writeFileSync,
  readdirSync,
  unlinkSync,
} from "node:fs";
import { join } from "node:path";
import { homedir } from "node:os";
import { ConversationContext, type UsageStats } from "../agent/context.ts";

const SESSIONS_DIR = join(
  homedir(),
  ".local",
  "share",
  "codepal",
  "sessions"
);

export interface SessionMetadata {
  id: string;
  name: string;
  createdAt: string;
  model: string;
  messageCount: number;
}

export interface SavedSession {
  id: string;
  name: string;
  createdAt: string;
  model: string;
  systemPrompt: string;
  messages: Array<{
    role: string;
    content: unknown;
    timestamp: string;
  }>;
  usage: UsageStats;
}

/**
 * Ensure sessions directory exists.
 */
function ensureSessionsDir(): void {
  mkdirSync(SESSIONS_DIR, { recursive: true });
}

/**
 * Generate a unique session ID.
 */
export function generateSessionId(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  const hour = String(now.getHours()).padStart(2, "0");
  const min = String(now.getMinutes()).padStart(2, "0");
  const sec = String(now.getSeconds()).padStart(2, "0");
  return `${year}${month}${day}_${hour}${min}${sec}`;
}

export interface SaveOptions {
  sessionId?: string;
  name?: string;
  model?: string;
}

/**
 * Save a session to disk.
 */
export function saveSession(
  context: ConversationContext,
  options: SaveOptions = {}
): string {
  ensureSessionsDir();

  const sessionId = options.sessionId ?? generateSessionId();
  const sessionPath = join(SESSIONS_DIR, `${sessionId}.json`);

  const session: SavedSession = {
    id: sessionId,
    name: options.name ?? `Session ${sessionId}`,
    createdAt: new Date().toISOString(),
    model: options.model ?? "",
    systemPrompt: context.systemPrompt,
    messages: context.messages.map((msg) => ({
      role: msg.role,
      content: msg.content,
      timestamp: msg.timestamp.toISOString(),
    })),
    usage: context.usageStats,
  };

  writeFileSync(sessionPath, JSON.stringify(session, null, 2));
  return sessionPath;
}

/**
 * Load a session from disk.
 */
export function loadSession(sessionId: string): {
  context: ConversationContext;
  metadata: SessionMetadata;
} {
  const sessionPath = join(SESSIONS_DIR, `${sessionId}.json`);

  if (!existsSync(sessionPath)) {
    throw new Error(`Session not found: ${sessionId}`);
  }

  const data: SavedSession = JSON.parse(readFileSync(sessionPath, "utf-8"));

  const context = new ConversationContext();
  context.systemPrompt = data.systemPrompt;
  context.usageStats = data.usage;

  for (const msg of data.messages) {
    context.messages.push({
      role: msg.role as "user" | "assistant",
      content: msg.content as any,
      timestamp: new Date(msg.timestamp),
    });
  }

  return {
    context,
    metadata: {
      id: data.id,
      name: data.name,
      createdAt: data.createdAt,
      model: data.model,
      messageCount: data.messages.length,
    },
  };
}

/**
 * List all saved sessions.
 */
export function listSessions(): SessionMetadata[] {
  ensureSessionsDir();

  const sessions: SessionMetadata[] = [];
  const files = readdirSync(SESSIONS_DIR).filter((f) => f.endsWith(".json"));

  for (const file of files) {
    try {
      const data: SavedSession = JSON.parse(
        readFileSync(join(SESSIONS_DIR, file), "utf-8")
      );
      sessions.push({
        id: data.id,
        name: data.name,
        createdAt: data.createdAt,
        model: data.model,
        messageCount: data.messages.length,
      });
    } catch {
      // Skip invalid files
    }
  }

  // Sort by creation date, newest first
  return sessions.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

/**
 * Delete a session.
 */
export function deleteSession(sessionId: string): boolean {
  const sessionPath = join(SESSIONS_DIR, `${sessionId}.json`);
  try {
    unlinkSync(sessionPath);
    return true;
  } catch {
    return false;
  }
}

/**
 * Get the most recent session ID.
 */
export function getLatestSessionId(): string | undefined {
  const sessions = listSessions();
  return sessions[0]?.id;
}
