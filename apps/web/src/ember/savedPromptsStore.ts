import { useSyncExternalStore } from "react";

export type SavedPromptScope = "thread" | "global";

export interface SavedPrompt {
  readonly id: string;
  readonly scope: SavedPromptScope;
  readonly threadId: string | null;
  readonly text: string;
  readonly modelLabel?: string | null;
  readonly createdAt: number;
}

const STORAGE_KEY = "ember:saved-prompts:v1";
const listeners = new Set<() => void>();

let cache: readonly SavedPrompt[] | null = null;

function readStorage(): readonly SavedPrompt[] {
  if (cache !== null) return cache;
  if (typeof window === "undefined") {
    cache = [];
    return cache;
  }
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      cache = [];
      return cache;
    }
    const parsed = JSON.parse(raw);
    cache = Array.isArray(parsed) ? (parsed as SavedPrompt[]) : [];
  } catch {
    cache = [];
  }
  return cache;
}

function writeStorage(next: readonly SavedPrompt[]): void {
  cache = next;
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore quota errors in private browsing.
    }
  }
  for (const listener of listeners) {
    listener();
  }
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function addSavedPrompt(input: {
  readonly scope: SavedPromptScope;
  readonly threadId: string | null;
  readonly text: string;
  readonly modelLabel?: string | null;
}): SavedPrompt | null {
  const trimmed = input.text.trim();
  if (!trimmed) return null;
  const entry: SavedPrompt = {
    id: `sp_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    scope: input.scope,
    threadId: input.scope === "thread" ? input.threadId : null,
    text: trimmed,
    modelLabel: input.modelLabel ?? null,
    createdAt: Date.now(),
  };
  writeStorage([entry, ...readStorage()]);
  return entry;
}

export function removeSavedPrompt(id: string): void {
  writeStorage(readStorage().filter((item) => item.id !== id));
}

export function updateSavedPrompt(
  id: string,
  patch: Partial<Pick<SavedPrompt, "text" | "scope" | "threadId">>,
): void {
  writeStorage(
    readStorage().map((item) =>
      item.id === id
        ? {
            ...item,
            ...patch,
          }
        : item,
    ),
  );
}

export function useAllSavedPrompts(): readonly SavedPrompt[] {
  return useSyncExternalStore(subscribe, readStorage, () => []);
}

export function useSavedPrompts(threadId: string | null): {
  readonly threadPrompts: readonly SavedPrompt[];
  readonly globalPrompts: readonly SavedPrompt[];
} {
  const all = useAllSavedPrompts();
  const threadPrompts = threadId
    ? all.filter((item) => item.scope === "thread" && item.threadId === threadId)
    : [];
  const globalPrompts = all.filter((item) => item.scope === "global");
  return { threadPrompts, globalPrompts };
}
