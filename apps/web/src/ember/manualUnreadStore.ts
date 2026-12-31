import { useSyncExternalStore } from "react";

const STORAGE_KEY = "ember:manual-unread-threads:v1";
const listeners = new Set<() => void>();
let cache: ReadonlySet<string> | null = null;

function readSet(): ReadonlySet<string> {
  if (cache) return cache;
  if (typeof window === "undefined") {
    cache = new Set();
    return cache;
  }
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      cache = new Set();
      return cache;
    }
    const parsed = JSON.parse(raw) as unknown;
    if (Array.isArray(parsed)) {
      cache = new Set(parsed.filter((item): item is string => typeof item === "string"));
      return cache;
    }
  } catch {
    // Ignore malformed storage
  }
  cache = new Set();
  return cache;
}

function writeSet(next: ReadonlySet<string>): void {
  cache = next;
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify([...next]));
    } catch {
      // Ignore quota errors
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

export function setManualThreadUnread(threadKey: string, unread: boolean): void {
  const current = readSet();
  if (unread === current.has(threadKey)) return;
  const next = new Set(current);
  if (unread) next.add(threadKey);
  else next.delete(threadKey);
  writeSet(next);
}

export function useManualUnreadThreads(): ReadonlySet<string> {
  return useSyncExternalStore(subscribe, readSet, () => new Set());
}
