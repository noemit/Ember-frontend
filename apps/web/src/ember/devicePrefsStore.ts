import { useSyncExternalStore } from "react";

const STORAGE_KEY = "ember:default-device-id:v1";
const listeners = new Set<() => void>();

let cache: string | null | undefined;

function readDefaultDeviceId(): string | null {
  if (cache !== undefined) return cache;
  if (typeof window === "undefined") {
    cache = null;
    return cache;
  }
  try {
    const value = window.localStorage.getItem(STORAGE_KEY);
    cache = value && value.trim().length > 0 ? value : null;
  } catch {
    cache = null;
  }
  return cache;
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function setDefaultDeviceId(deviceId: string | null): void {
  cache = deviceId && deviceId.trim().length > 0 ? deviceId : null;
  if (typeof window !== "undefined") {
    try {
      if (cache === null) {
        window.localStorage.removeItem(STORAGE_KEY);
      } else {
        window.localStorage.setItem(STORAGE_KEY, cache);
      }
    } catch {
      // Ignore storage failures.
    }
  }
  for (const listener of listeners) listener();
}

export function useDefaultDeviceId(): string | null {
  return useSyncExternalStore(subscribe, readDefaultDeviceId, () => null);
}
