import { CopyIcon, DownloadIcon, GemIcon, PaletteIcon, SparklesIcon, XIcon } from "lucide-react";
import { useState } from "react";
import { cn } from "~/lib/utils";
import { useEnvironmentIdentities } from "../state/environments";
import { EmberDockIconPicker } from "./EmberDockIconPicker";
import { setDefaultDeviceId, useDefaultDeviceId } from "./devicePrefsStore";
import {
  EMBER_BLOB_STYLES,
  setEmberBlobStyle,
  useEmberBlobStyle,
} from "./EmberThreadBlob";
import {
  buildMonthlyRetroPrompt,
  downloadRatingsJsonl,
  usePromptRatings,
} from "./promptRatingsStore";
import {
  EMBER_PALETTES,
  readEmberPaletteId,
  setEmberPaletteId,
  type EmberPaletteId,
} from "./themes";

export function EmberUtilityBar() {
  const ratings = usePromptRatings();
  const blobStyle = useEmberBlobStyle();
  const environments = useEnvironmentIdentities();
  const defaultDeviceId = useDefaultDeviceId();
  const [paletteId, setPaletteId] = useState<EmberPaletteId>(() => readEmberPaletteId());
  const [panel, setPanel] = useState<"none" | "ratings" | "look">("none");
  const [showDockPicker, setShowDockPicker] = useState(false);
  const [copied, setCopied] = useState(false);

  const diamondCount = ratings.filter((r) => r.rating === 5).length;
  const ratedCount = ratings.filter((r) => r.rating !== null).length;

  const choosePalette = (id: EmberPaletteId) => {
    setPaletteId(id);
    setEmberPaletteId(id);
  };

  const handleCopyRetro = async () => {
    try {
      await navigator.clipboard.writeText(buildMonthlyRetroPrompt(ratings));
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      downloadRatingsJsonl(ratings);
    }
  };

  return (
    <div className="relative px-2 pb-1.5">
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={() => setPanel((p) => (p === "ratings" ? "none" : "ratings"))}
          className={cn(
            "inline-flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-lg bg-secondary/55 px-2 py-1.5 text-[11px] font-medium text-foreground/90 transition-colors hover:bg-secondary",
            panel === "ratings" && "bg-secondary text-foreground",
          )}
          title="Prompt ratings & monthly retro export"
        >
          <GemIcon className="size-3.5 text-sky-400" />
          <span>{diamondCount}</span>
          <span className="text-muted-foreground">· {ratings.length} logged</span>
        </button>

        <button
          type="button"
          onClick={() => setPanel((p) => (p === "look" ? "none" : "look"))}
          className={cn(
            "inline-flex cursor-pointer items-center justify-center gap-1 rounded-lg bg-secondary/55 px-2.5 py-1.5 text-[11px] text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground",
            panel === "look" && "bg-secondary text-foreground",
          )}
          title="Ember palette & blob style"
        >
          <PaletteIcon className="size-3.5" />
          <span>Look</span>
        </button>
      </div>

      {panel === "ratings" ? (
        <div className="absolute right-2 bottom-11 left-2 z-50 flex flex-col gap-2 rounded-xl bg-popover p-3 shadow-xl ring-1 ring-foreground/8">
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
              <GemIcon className="size-3.5 text-sky-400" />
              Prompt Ratings
            </span>
            <button
              type="button"
              onClick={() => setPanel("none")}
              className="cursor-pointer text-muted-foreground hover:text-foreground"
            >
              <XIcon className="size-3.5" />
            </button>
          </div>
          <div className="grid grid-cols-3 gap-1.5 text-center">
            <div className="rounded-lg bg-background/70 p-1.5">
              <div className="text-sm font-semibold tabular-nums">{ratings.length}</div>
              <div className="text-[10px] text-muted-foreground">Logged</div>
            </div>
            <div className="rounded-lg bg-background/70 p-1.5">
              <div className="text-sm font-semibold tabular-nums">{ratedCount}</div>
              <div className="text-[10px] text-muted-foreground">Rated</div>
            </div>
            <div className="rounded-lg bg-sky-500/10 p-1.5">
              <div className="text-sm font-semibold tabular-nums text-sky-400">{diamondCount}</div>
              <div className="text-[10px] text-sky-400/80">💎 Diamond</div>
            </div>
          </div>
          <p className="text-[10.5px] leading-snug text-muted-foreground">
            Unrated prompts are logged locally too so your monthly retro can compare 💎 5-star prompts against your baseline.
          </p>
          <div className="flex gap-1.5">
            <button
              type="button"
              disabled={ratings.length === 0}
              onClick={() => downloadRatingsJsonl(ratings)}
              className="inline-flex flex-1 cursor-pointer items-center justify-center gap-1 rounded-lg bg-secondary px-2 py-1.5 text-[11px] font-medium text-foreground hover:bg-secondary/80 disabled:opacity-40"
            >
              <DownloadIcon className="size-3" />
              Export .jsonl
            </button>
            <button
              type="button"
              disabled={ratings.length === 0}
              onClick={() => void handleCopyRetro()}
              className="inline-flex flex-1 cursor-pointer items-center justify-center gap-1 rounded-lg bg-primary px-2 py-1.5 text-[11px] font-medium text-primary-foreground hover:opacity-90 disabled:opacity-40"
            >
              <CopyIcon className="size-3" />
              {copied ? "Copied!" : "Retro prompt"}
            </button>
          </div>
        </div>
      ) : null}

      {panel === "look" ? (
        <div className="absolute right-2 bottom-11 left-2 z-50 flex max-h-[70vh] flex-col gap-2.5 overflow-y-auto rounded-xl bg-popover p-3 shadow-xl ring-1 ring-foreground/8">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-foreground">Ember Look</span>
            <button
              type="button"
              onClick={() => setPanel("none")}
              className="cursor-pointer text-muted-foreground hover:text-foreground"
            >
              <XIcon className="size-3.5" />
            </button>
          </div>
          <div>
            <div className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
              Palette
            </div>
            <div className="grid grid-cols-2 gap-1">
              {(["system", ...EMBER_PALETTES.map((p) => p.id)] as const).map((id) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => choosePalette(id)}
                  className={cn(
                    "cursor-pointer rounded-lg px-2 py-1 text-left text-[11px] capitalize transition-colors",
                    paletteId === id
                      ? "bg-primary/20 font-medium text-foreground"
                      : "bg-secondary/60 text-muted-foreground hover:text-foreground",
                  )}
                >
                  {id}
                </button>
              ))}
            </div>
          </div>
          <div>
            <div className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
              Blob Style
            </div>
            <div className="grid grid-cols-2 gap-1">
              {EMBER_BLOB_STYLES.map((style) => (
                <button
                  key={style}
                  type="button"
                  onClick={() => setEmberBlobStyle(style)}
                  className={cn(
                    "cursor-pointer rounded-lg px-2 py-1 text-left text-[11px] capitalize transition-colors",
                    blobStyle === style
                      ? "bg-primary/20 font-medium text-foreground"
                      : "bg-secondary/60 text-muted-foreground hover:text-foreground",
                  )}
                >
                  {style === "none" ? "No blob" : style}
                </button>
              ))}
            </div>
          </div>
          <div>
            <div className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
              Default device
            </div>
            <div className="grid grid-cols-2 gap-1">
              <button
                type="button"
                onClick={() => setDefaultDeviceId(null)}
                className={cn(
                  "cursor-pointer truncate rounded-lg px-2 py-1 text-left text-[11px] transition-colors",
                  defaultDeviceId === null
                    ? "bg-primary/20 font-medium text-foreground"
                    : "bg-secondary/60 text-muted-foreground hover:text-foreground",
                )}
              >
                Show on all
              </button>
              {environments.map((environment) => (
                <button
                  key={environment.environmentId}
                  type="button"
                  title={environment.label}
                  onClick={() => setDefaultDeviceId(environment.environmentId)}
                  className={cn(
                    "cursor-pointer truncate rounded-lg px-2 py-1 text-left text-[11px] transition-colors",
                    defaultDeviceId === environment.environmentId
                      ? "bg-primary/20 font-medium text-foreground"
                      : "bg-secondary/60 text-muted-foreground hover:text-foreground",
                  )}
                >
                  {environment.label}
                </button>
              ))}
            </div>
            <p className="mt-1 text-[10px] leading-snug text-muted-foreground">
              Device chips only show on apps from other machines.
            </p>
          </div>
          <div>
            <div className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
              App Icon (macOS Dock)
            </div>
            {showDockPicker ? (
              <EmberDockIconPicker />
            ) : (
              <button
                type="button"
                onClick={() => setShowDockPicker(true)}
                className="inline-flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-lg bg-secondary/70 px-2.5 py-1.5 text-[11px] font-medium text-foreground transition-colors hover:bg-secondary"
              >
                <SparklesIcon className="size-3.5 text-primary" />
                <span>Change T3 Code icon…</span>
              </button>
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
}
