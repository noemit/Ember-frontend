import { contrastTextForHex, identityPaletteFor } from "./blob/contrast";

export type EmberPaletteId = "stone" | "clay" | "graphite" | "system";

export interface EmberPalette {
  readonly id: Exclude<EmberPaletteId, "system">;
  readonly name: string;
  readonly dark: boolean;
  readonly bg: string;
  readonly panel: string;
  readonly elev: string;
  readonly text: string;
  readonly dim: string;
  readonly border: string;
  readonly highlight: string;
  readonly highlightText: string;
}

export const EMBER_PALETTES: readonly EmberPalette[] = [
  {
    id: "stone",
    name: "Stone",
    dark: false,
    bg: "#e6e5e2",
    panel: "#dcdbd7",
    elev: "#d3d2cd",
    text: "#232322",
    dim: "#555551",
    border: "rgba(35, 35, 34, 0.08)",
    highlight: "#d96b27",
    highlightText: "#ffffff",
  },
  {
    id: "clay",
    name: "Clay",
    dark: true,
    bg: "#312d28",
    panel: "#3a342f",
    elev: "#453e37",
    text: "#f1ebe2",
    dim: "#bfb4a4",
    border: "rgba(241, 235, 226, 0.08)",
    highlight: "#f0a35e",
    highlightText: "#231e18",
  },
  {
    id: "graphite",
    name: "Graphite",
    dark: true,
    bg: "#121417",
    panel: "#181b20",
    elev: "#21252c",
    text: "#e6e9ed",
    dim: "#8d96a1",
    border: "rgba(230, 233, 237, 0.08)",
    highlight: "#f0a35e",
    highlightText: "#161412",
  },
];

const PALETTE_STORAGE_KEY = "ember:palette:v1";
const listeners = new Set<() => void>();
let revision = 0;

function bumpRevision() {
  revision += 1;
  for (const listener of listeners) {
    listener();
  }
}

export function getThemeRevision(): number {
  return revision;
}

export function subscribeTheme(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function readEmberPaletteId(): EmberPaletteId {
  if (typeof window === "undefined") return "clay";
  const raw = window.localStorage.getItem(PALETTE_STORAGE_KEY);
  if (raw === "stone" || raw === "clay" || raw === "graphite" || raw === "system") {
    return raw;
  }
  return "clay";
}

export function applyEmberBlobCssVariables(isDark: boolean): void {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  const surfaceHex = isDark ? "#2a2622" : "#e6e5e2";
  const palette = identityPaletteFor([surfaceHex]);
  palette.forEach((hex, index) => {
    root.style.setProperty(`--blob-${index}`, hex);
    root.style.setProperty(`--blob-${index}-fg`, contrastTextForHex(hex));
  });
}

export function applyEmberPalette(paletteId: EmberPaletteId = readEmberPaletteId()): void {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  const isDarkDoc =
    root.classList.contains("dark") ||
    window.matchMedia?.("(prefers-color-scheme: dark)").matches === true;

  if (paletteId === "system") {
    root.removeAttribute("data-ember-palette");
    applyEmberBlobCssVariables(isDarkDoc);
    bumpRevision();
    return;
  }

  const palette = EMBER_PALETTES.find((entry) => entry.id === paletteId) ?? EMBER_PALETTES[1]!;
  root.setAttribute("data-ember-palette", palette.id);
  root.classList.toggle("dark", palette.dark);
  root.style.colorScheme = palette.dark ? "dark" : "light";
  root.style.setProperty("--ember-bg", palette.bg);
  root.style.setProperty("--ember-panel", palette.panel);
  root.style.setProperty("--ember-elev", palette.elev);
  root.style.setProperty("--ember-text", palette.text);
  root.style.setProperty("--ember-dim", palette.dim);
  root.style.setProperty("--ember-border", palette.border);
  root.style.setProperty("--ember-highlight", palette.highlight);
  root.style.setProperty("--ember-highlight-fg", palette.highlightText);
  applyEmberBlobCssVariables(palette.dark);
  bumpRevision();
}

export function setEmberPaletteId(paletteId: EmberPaletteId): void {
  if (typeof window !== "undefined") {
    window.localStorage.setItem(PALETTE_STORAGE_KEY, paletteId);
  }
  applyEmberPalette(paletteId);
}

let initialized = false;
export function initEmberThemeBridge(): void {
  if (initialized || typeof document === "undefined") return;
  initialized = true;
  applyEmberPalette(readEmberPaletteId());
  const observer = new MutationObserver(() => {
    if (readEmberPaletteId() === "system") {
      applyEmberBlobCssVariables(document.documentElement.classList.contains("dark"));
      bumpRevision();
    }
  });
  observer.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["class", "style"],
  });
}
