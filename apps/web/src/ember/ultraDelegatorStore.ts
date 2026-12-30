import { useSyncExternalStore } from "react";

export type UltraDelegatorMode = "off" | "ultra" | "ultra-artifact";

const STORAGE_KEY = "ember:ultra-delegator:v1";
const listeners = new Set<() => void>();

let cache: Record<string, UltraDelegatorMode> | null = null;

function readMap(): Record<string, UltraDelegatorMode> {
  if (cache !== null) return cache;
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
    const parsed = JSON.parse(raw);
    cache = parsed && typeof parsed === "object" ? (parsed as Record<string, UltraDelegatorMode>) : {};
  } catch {
    cache = {};
  }
  return cache;
}

function writeMap(next: Record<string, UltraDelegatorMode>): void {
  cache = next;
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage failures.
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

export function getUltraDelegatorMode(threadKey: string | null): UltraDelegatorMode {
  if (!threadKey) return "off";
  return readMap()[threadKey] ?? "off";
}

export function setUltraDelegatorMode(threadKey: string, mode: UltraDelegatorMode): void {
  const prev = readMap();
  if (mode === "off") {
    const { [threadKey]: _, ...rest } = prev;
    writeMap(rest);
    return;
  }
  writeMap({ ...prev, [threadKey]: mode });
}

const EMPTY_MAP: Record<string, UltraDelegatorMode> = {};

export function useUltraDelegatorMode(threadKey: string | null): UltraDelegatorMode {
  const map = useSyncExternalStore(subscribe, readMap, () => EMPTY_MAP);
  return threadKey ? (map[threadKey] ?? "off") : "off";
}

export const ULTRA_DELEGATOR_LABELS: Record<
  UltraDelegatorMode,
  { readonly short: string; readonly label: string; readonly description: string }
> = {
  off: {
    short: "Normal",
    label: "Standard",
    description: "Run directly in this thread.",
  },
  ultra: {
    short: "Ultra delegator",
    label: "Ultra delegator",
    description: "Keep foreground light; delegate substantial work to async background workers.",
  },
  "ultra-artifact": {
    short: "Ultra · Artifact",
    label: "Ultra delegator — artifact only",
    description: "Delegate execution asynchronously and deliver the final result as an inline HTML artifact.",
  },
};

export function applyUltraDelegatorDirective(
  promptText: string,
  mode: UltraDelegatorMode,
): string {
  const trimmed = promptText.trim();
  if (!trimmed || mode === "off") return promptText;
  if (mode === "ultra") {
    return `[Coordinator / Ultra Delegator Mode: Stay lightweight in this foreground thread so I can keep directing you. Delegate substantial research, coding, verification, and review to async subagents/delegates (delegate_task with mode:"async"), then summarize concise outcomes.]\n\n${promptText}`;
  }
  return `[Coordinator / Ultra Delegator Mode — Artifact Only: Stay lightweight in this foreground thread and delegate substantial execution to async subagents/delegates (delegate_task with mode:"async"). Deliver your final answer as a clean, self-contained inline HTML artifact (html_preview then html_render) with minimal surrounding prose.]\n\n${promptText}`;
}
