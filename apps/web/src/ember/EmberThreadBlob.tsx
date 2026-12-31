import { useSyncExternalStore } from "react";
import Blob from "./blob/Blob";
import { blobColor } from "./blob/color";
import { seedIdentity } from "./blob/seed";
import { useProjectAppBlobConfigs } from "./projectAppPrefsStore";
import type { BallMood, BallState, BlobStyle } from "./types";

const BLOB_STYLE_KEY = "ember:blob-style:v1";
const listeners = new Set<() => void>();

export const EMBER_BLOB_STYLES = ["mosaic", "buddy", "lava", "crystal", "none"] as const;
export type EmberBlobStyle = (typeof EMBER_BLOB_STYLES)[number];

export function readEmberBlobStyle(): EmberBlobStyle {
  if (typeof window === "undefined") return "mosaic";
  const raw = window.localStorage.getItem(BLOB_STYLE_KEY);
  if (
    raw === "mosaic" ||
    raw === "buddy" ||
    raw === "lava" ||
    raw === "crystal" ||
    raw === "none"
  ) {
    return raw;
  }
  return "mosaic";
}

export function setEmberBlobStyle(style: EmberBlobStyle): void {
  if (typeof window !== "undefined") {
    window.localStorage.setItem(BLOB_STYLE_KEY, style);
  }
  for (const listener of listeners) {
    listener();
  }
}

function subscribeBlobStyle(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useEmberBlobStyle(): EmberBlobStyle {
  return useSyncExternalStore(subscribeBlobStyle, readEmberBlobStyle, () => "mosaic");
}

export function emberThreadBlobColor(
  seed: string,
  style: EmberBlobStyle = readEmberBlobStyle(),
): string {
  const effectiveStyle: BlobStyle = style === "none" ? "mosaic" : style;
  return blobColor(effectiveStyle, seed);
}

/** Reactive thread accent color: honors a session's or project's custom blob color when set. */
export function useEmberThreadColor(seed: string, projectKey?: string | null): string {
  const style = useEmberBlobStyle();
  const blobConfigs = useProjectAppBlobConfigs();
  const sessionColor = blobConfigs[seed]?.color;
  if (sessionColor && sessionColor.trim().length > 0) {
    return sessionColor;
  }
  const projectColor = projectKey ? blobConfigs[projectKey]?.color : undefined;
  if (projectColor && projectColor.trim().length > 0) {
    return projectColor;
  }
  return emberThreadBlobColor(seed, style);
}

export function EmberThreadBlob(props: {
  readonly seed: string;
  readonly projectKey?: string | null;
  readonly size?: number;
  readonly state?: BallState;
  readonly mood?: BallMood;
  readonly interactive?: boolean;
  readonly styleOverride?: BlobStyle;
  readonly className?: string;
}) {
  const globalStyle = useEmberBlobStyle();
  const blobConfigs = useProjectAppBlobConfigs();
  const customCfg =
    blobConfigs[props.seed] ?? (props.projectKey ? blobConfigs[props.projectKey] : undefined);
  const resolvedStyle = props.styleOverride ?? (globalStyle === "none" ? "none" : (customCfg?.style ?? globalStyle));
  if (resolvedStyle === "none") return null;
  const effectiveSeed =
    customCfg && customCfg.seedIndex > 0 ? `${props.seed}:${customCfg.seedIndex}` : props.seed;
  const customIdentity =
    customCfg?.color && /^#[0-9a-f]{6}$/i.test(customCfg.color)
      ? { ...seedIdentity(effectiveSeed), color: customCfg.color }
      : undefined;
  return (
    <span className={props.className ?? "inline-flex shrink-0 items-center justify-center"}>
      <Blob
        style={resolvedStyle}
        seed={effectiveSeed}
        {...(customIdentity ? { identity: customIdentity } : {})}
        size={props.size ?? 18}
        {...(props.state ? { state: props.state } : {})}
        {...(props.mood ? { mood: props.mood } : {})}
        interactive={props.interactive ?? false}
      />
    </span>
  );
}
