import { useSyncExternalStore } from "react";

export type ProjectAppIconMode = "auto" | "blob";

const STORAGE_KEY = "ember:project-app-icon-mode:v1";
const listeners = new Set<() => void>();
let cache: Record<string, ProjectAppIconMode> | null = null;

function readMap(): Record<string, ProjectAppIconMode> {
  if (cache) return cache;
  if (typeof window === "undefined") {
    cache = {};
    return cache;
  }
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      cache = {};
      return cache;
    }
    const parsed = JSON.parse(raw) as unknown;
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      cache = parsed as Record<string, ProjectAppIconMode>;
      return cache;
    }
  } catch {
    // Ignore malformed storage
  }
  cache = {};
  return cache;
}

function writeMap(next: Record<string, ProjectAppIconMode>): void {
  cache = next;
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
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

export function getProjectAppIconMode(projectKey: string): ProjectAppIconMode {
  return readMap()[projectKey] === "blob" ? "blob" : "auto";
}

export function setProjectAppIconMode(projectKey: string, mode: ProjectAppIconMode): void {
  const current = readMap();
  if (mode === "auto") {
    if (!(projectKey in current)) return;
    const next = { ...current };
    delete next[projectKey];
    writeMap(next);
    return;
  }
  if (current[projectKey] === "blob") return;
  writeMap({ ...current, [projectKey]: "blob" });
}

export function useProjectAppIconModes(): Readonly<Record<string, ProjectAppIconMode>> {
  return useSyncExternalStore(subscribe, readMap, () => ({}));
}

const NAMES_STORAGE_KEY = "ember:project-app-custom-names:v1";
const nameListeners = new Set<() => void>();
let namesCache: Record<string, string> | null = null;

function readNamesMap(): Record<string, string> {
  if (namesCache) return namesCache;
  if (typeof window === "undefined") {
    namesCache = {};
    return namesCache;
  }
  try {
    const raw = window.localStorage.getItem(NAMES_STORAGE_KEY);
    if (!raw) {
      namesCache = {};
      return namesCache;
    }
    const parsed = JSON.parse(raw) as unknown;
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      namesCache = parsed as Record<string, string>;
      return namesCache;
    }
  } catch {
    // Ignore malformed storage
  }
  namesCache = {};
  return namesCache;
}

function writeNamesMap(next: Record<string, string>): void {
  namesCache = next;
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(NAMES_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore quota errors
    }
  }
  for (const listener of nameListeners) {
    listener();
  }
}

function subscribeNames(listener: () => void): () => void {
  nameListeners.add(listener);
  return () => {
    nameListeners.delete(listener);
  };
}

export function setProjectAppCustomName(projectKey: string, name: string | null): void {
  const current = readNamesMap();
  const trimmed = name?.trim() ?? "";
  if (!trimmed) {
    if (!(projectKey in current)) return;
    const next = { ...current };
    delete next[projectKey];
    writeNamesMap(next);
    return;
  }
  if (current[projectKey] === trimmed) return;
  writeNamesMap({ ...current, [projectKey]: trimmed });
}

export function useProjectAppCustomNames(): Readonly<Record<string, string>> {
  return useSyncExternalStore(subscribeNames, readNamesMap, () => ({}));
}
