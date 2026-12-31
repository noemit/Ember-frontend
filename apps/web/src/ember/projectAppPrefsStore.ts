import { useSyncExternalStore } from "react";
import type { BlobStyle } from "./types";

export type ProjectAppIconMode = "auto" | "blob";

export interface ProjectAppBlobConfig {
  readonly style: BlobStyle;
  readonly color: string;
  readonly seedIndex: number;
}

type StoredIconEntry = ProjectAppIconMode | ProjectAppBlobConfig;

const STORAGE_KEY = "ember:project-app-icon-mode:v1";
const listeners = new Set<() => void>();
let cache: Record<string, ProjectAppBlobConfig> | null = null;

const HEX_COLOR_RE = /^#[0-9a-f]{6}$/i;

function sanitizeHexColor(raw: unknown): string {
  return typeof raw === "string" && HEX_COLOR_RE.test(raw.trim()) ? raw.trim() : "";
}

function normalizeEntry(raw: unknown): ProjectAppBlobConfig | null {
  if (raw === "blob") {
    return { style: "mosaic", color: "", seedIndex: 0 };
  }
  if (raw && typeof raw === "object" && !Array.isArray(raw)) {
    const obj = raw as Partial<ProjectAppBlobConfig>;
    const style: BlobStyle =
      obj.style === "mosaic" ||
      obj.style === "buddy" ||
      obj.style === "lava" ||
      obj.style === "crystal"
        ? obj.style
        : "mosaic";
    return {
      style,
      color: sanitizeHexColor(obj.color),
      seedIndex: typeof obj.seedIndex === "number" ? obj.seedIndex : 0,
    };
  }
  return null;
}

function readMap(): Record<string, ProjectAppBlobConfig> {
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
      const normalized: Record<string, ProjectAppBlobConfig> = {};
      for (const [k, v] of Object.entries(parsed as Record<string, StoredIconEntry>)) {
        const entry = normalizeEntry(v);
        if (entry) normalized[k] = entry;
      }
      cache = normalized;
      return cache;
    }
  } catch {
    // Ignore malformed storage
  }
  cache = {};
  return cache;
}

function writeMap(next: Record<string, ProjectAppBlobConfig>): void {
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

export function setProjectAppBlobConfig(
  projectKey: string,
  config: ProjectAppBlobConfig | null,
): void {
  const current = readMap();
  if (config === null) {
    if (!(projectKey in current)) return;
    const next = { ...current };
    delete next[projectKey];
    writeMap(next);
    return;
  }
  writeMap({ ...current, [projectKey]: config });
}

export function useProjectAppBlobConfigs(): Readonly<Record<string, ProjectAppBlobConfig>> {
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
