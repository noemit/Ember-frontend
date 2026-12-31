import { useAtomValue } from "@effect/atom-react";
import { ThreadId } from "@t3tools/contracts/baseSchemas";
import { CheckIcon, DownloadIcon, Loader2Icon, ShuffleIcon, SparklesIcon } from "lucide-react";
import { useMemo, useRef, useState } from "react";

import { localEnvironmentIdAtom } from "../state/primaryEnvironment";
import { terminalEnvironment } from "../state/terminal";
import { useAtomCommand } from "../state/use-atom-command";
import { cn } from "~/lib/utils";
import Blob from "./blob/Blob";
import { IDENTITY_COLORS } from "./blob/contrast";
import { seedIdentity } from "./blob/seed";
import type { AvatarIdentity, BlobStyle } from "./types";

const PICKER_STYLES: readonly BlobStyle[] = ["mosaic", "buddy", "lava", "crystal"];
const DOCK_ICON_THREAD_ID = ThreadId.make("ember-dock-icon-runner");

function renderBlobSvgToPngDataUrl(
  container: HTMLElement,
  bgHex: string,
): Promise<string> {
  return new Promise((resolve, reject) => {
    const svg = container.querySelector("svg");
    if (!svg) {
      reject(new Error("Blob SVG not found"));
      return;
    }
    const clone = svg.cloneNode(true) as SVGSVGElement;
    clone.setAttribute("xmlns", "http://www.w3.org/2000/svg");
    if (!clone.getAttribute("width")) clone.setAttribute("width", "360");
    if (!clone.getAttribute("height")) clone.setAttribute("height", "360");

    // Inline computed CSS variables if any exist on the SVG
    const svgMarkup = new XMLSerializer().serializeToString(clone);
    const svgBlob = new window.Blob([svgMarkup], { type: "image/svg+xml;charset=utf-8" });
    const url = URL.createObjectURL(svgBlob);

    const img = new Image();
    img.onload = () => {
      try {
        const size = 512;
        const canvas = document.createElement("canvas");
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          URL.revokeObjectURL(url);
          reject(new Error("Canvas 2D unavailable"));
          return;
        }

        // macOS squircle background
        const pad = 32;
        const rectSize = size - pad * 2;
        const radius = 104;
        ctx.beginPath();
        ctx.roundRect(pad, pad, rectSize, rectSize, radius);
        ctx.fillStyle = bgHex;
        ctx.fill();

        // Draw blob centered inside squircle
        const blobSize = 330;
        const offset = (size - blobSize) / 2;
        ctx.drawImage(img, offset, offset, blobSize, blobSize);

        URL.revokeObjectURL(url);
        resolve(canvas.toDataURL("image/png"));
      } catch (error) {
        URL.revokeObjectURL(url);
        reject(error);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("Failed to rasterize blob SVG"));
    };
    img.src = url;
  });
}

function buildMacDockIconCommand(base64Png: string): string {
  // Single self-contained bash command that writes the PNG and applies it via AppKit NSWorkspace.
  return [
    `printf '%s' '${base64Png}' | base64 -d > /tmp/ember-dock-icon.png`,
    `&& osascript -e 'use framework "AppKit"' -e 'set img to current application'\''s NSImage'\''s alloc()'\''s initWithContentsOfFile:"/tmp/ember-dock-icon.png"' -e 'current application'\''s NSWorkspace'\''s sharedWorkspace()'\''s setIcon:img forFile:"/Applications/T3 Code.app" options:0'`,
    `&& killall Dock`,
    `&& exit\n`,
  ].join(" ");
}

export function EmberDockIconPicker() {
  const localEnvId = useAtomValue(localEnvironmentIdAtom);
  const openTerminal = useAtomCommand(terminalEnvironment.open, { reportFailure: false });
  const writeTerminal = useAtomCommand(terminalEnvironment.write, { reportFailure: false });
  const closeTerminal = useAtomCommand(terminalEnvironment.close, { reportFailure: false });

  const [style, setStyle] = useState<BlobStyle>("mosaic");
  const [seedIndex, setSeedIndex] = useState(0);
  const [color, setColor] = useState<string>(IDENTITY_COLORS[2] ?? "#fc6b33");
  const [bgHex, setBgHex] = useState<string>("#221f1c");
  const [status, setStatus] = useState<"idle" | "running" | "done" | "error">("idle");
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const previewRef = useRef<HTMLDivElement | null>(null);

  const seed = `ember-dock-icon-${style}-${seedIndex}`;
  const identity: AvatarIdentity = useMemo(() => {
    const base = seedIdentity(seed);
    return {
      ...base,
      color,
    };
  }, [seed, color]);

  const handleApplyDockIcon = async () => {
    if (!previewRef.current) return;
    setStatus("running");
    setStatusMsg(null);
    try {
      const dataUrl = await renderBlobSvgToPngDataUrl(previewRef.current, bgHex);
      const base64 = dataUrl.replace(/^data:image\/png;base64,/, "");

      if (!localEnvId) {
        setStatus("error");
        setStatusMsg("No local Mac environment connected — use Download PNG instead.");
        return;
      }

      const terminalId = `ember-dock-icon-${Date.now()}`;
      const opened = await openTerminal({
        environmentId: localEnvId,
        input: {
          threadId: DOCK_ICON_THREAD_ID,
          terminalId,
          cwd: "/tmp",
        },
      });
      if (opened._tag !== "Success") {
        setStatus("error");
        setStatusMsg("Could not open local terminal — try Download PNG.");
        return;
      }

      const command = buildMacDockIconCommand(base64);
      const wrote = await writeTerminal({
        environmentId: localEnvId,
        input: {
          threadId: DOCK_ICON_THREAD_ID,
          terminalId,
          data: command,
        },
      });

      window.setTimeout(() => {
        void closeTerminal({
          environmentId: localEnvId,
          input: {
            threadId: DOCK_ICON_THREAD_ID,
            terminalId,
          },
        });
      }, 4500);

      if (wrote._tag !== "Success") {
        setStatus("error");
        setStatusMsg("Failed to run icon script.");
        return;
      }

      setStatus("done");
      setStatusMsg("Dock icon updated!");
      window.setTimeout(() => {
        setStatus("idle");
        setStatusMsg(null);
      }, 3000);
    } catch {
      setStatus("error");
      setStatusMsg("Could not render icon PNG.");
    }
  };

  const handleDownloadPng = async () => {
    if (!previewRef.current) return;
    try {
      const dataUrl = await renderBlobSvgToPngDataUrl(previewRef.current, bgHex);
      const a = document.createElement("a");
      a.href = dataUrl;
      a.download = `ember-icon-${style}.png`;
      a.click();
    } catch {
      // Ignore
    }
  };

  return (
    <div className="flex flex-col gap-2 rounded-xl bg-background/60 p-2.5">
      {/* Preview + shuffle */}
      <div className="flex items-center gap-2.5">
        <div
          ref={previewRef}
          style={{ backgroundColor: bgHex }}
          className="flex size-14 shrink-0 items-center justify-center rounded-[14px] shadow-sm"
        >
          <Blob style={style} seed={seed} identity={identity} size={42} mood="idle" />
        </div>
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <div className="flex items-center gap-1">
            {PICKER_STYLES.map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => setStyle(s)}
                className={cn(
                  "cursor-pointer rounded-md px-1.5 py-0.5 text-[10px] capitalize transition-colors",
                  style === s
                    ? "bg-primary/20 font-medium text-foreground"
                    : "bg-secondary/60 text-muted-foreground hover:text-foreground",
                )}
              >
                {s}
              </button>
            ))}
          </div>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setSeedIndex((n) => n + 1)}
              className="inline-flex cursor-pointer items-center gap-1 rounded-md bg-secondary/70 px-2 py-0.5 text-[10px] text-foreground hover:bg-secondary"
            >
              <ShuffleIcon className="size-2.5" />
              <span>Shape</span>
            </button>
            <label
              className="inline-flex cursor-pointer items-center gap-1 rounded-md bg-secondary/70 px-2 py-0.5 text-[10px] text-foreground hover:bg-secondary"
              title="Icon background color"
            >
              <span
                className="size-2.5 rounded-full ring-1 ring-foreground/20"
                style={{ backgroundColor: bgHex }}
              />
              <span>Bg</span>
              <input
                type="color"
                value={bgHex}
                onChange={(e) => setBgHex(e.target.value)}
                className="sr-only"
              />
            </label>
          </div>
        </div>
      </div>

      {/* Color swatches */}
      <div className="flex flex-wrap items-center gap-1">
        {IDENTITY_COLORS.slice(0, 14).map((hex) => (
          <button
            key={hex}
            type="button"
            onClick={() => setColor(hex)}
            title={hex}
            style={{ backgroundColor: hex }}
            className={cn(
              "size-4 cursor-pointer rounded-full transition-transform hover:scale-110",
              color === hex && "ring-2 ring-foreground ring-offset-1 ring-offset-background",
            )}
          />
        ))}
        <label
          title="Custom blob color"
          className="inline-flex size-4 cursor-pointer items-center justify-center rounded-full bg-secondary text-[9px] text-foreground ring-1 ring-foreground/15"
        >
          +
          <input
            type="color"
            value={color}
            onChange={(e) => setColor(e.target.value)}
            className="sr-only"
          />
        </label>
      </div>

      {/* Apply + Download actions */}
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          disabled={status === "running"}
          onClick={() => void handleApplyDockIcon()}
          className="inline-flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-lg bg-primary px-2.5 py-1.5 text-[11px] font-medium text-primary-foreground transition-opacity hover:opacity-90 disabled:opacity-50"
        >
          {status === "running" ? (
            <Loader2Icon className="size-3 animate-spin" />
          ) : status === "done" ? (
            <CheckIcon className="size-3" />
          ) : (
            <SparklesIcon className="size-3" />
          )}
          <span>
            {status === "running"
              ? "Updating Dock…"
              : status === "done"
                ? "Icon updated!"
                : "Set T3 Code icon"}
          </span>
        </button>
        <button
          type="button"
          onClick={() => void handleDownloadPng()}
          title="Download 512px PNG"
          aria-label="Download 512px PNG"
          className="inline-flex size-7 shrink-0 cursor-pointer items-center justify-center rounded-lg bg-secondary text-muted-foreground hover:text-foreground"
        >
          <DownloadIcon className="size-3.5" />
        </button>
      </div>

      {statusMsg ? (
        <div
          className={cn(
            "text-[10px]",
            status === "error" ? "text-destructive" : "text-emerald-400",
          )}
        >
          {statusMsg}
        </div>
      ) : null}
    </div>
  );
}
