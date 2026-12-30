import { CheckIcon, ChevronDownIcon, SparklesIcon, ZapIcon } from "lucide-react";
import { useState } from "react";
import { cn } from "~/lib/utils";
import {
  setUltraDelegatorMode,
  ULTRA_DELEGATOR_LABELS,
  useUltraDelegatorMode,
  type UltraDelegatorMode,
} from "./ultraDelegatorStore";

const MODES: readonly UltraDelegatorMode[] = ["off", "ultra", "ultra-artifact"];

export function UltraDelegatorControl(props: { readonly threadKey: string }) {
  const mode = useUltraDelegatorMode(props.threadKey);
  const [open, setOpen] = useState(false);
  const info = ULTRA_DELEGATOR_LABELS[mode];

  return (
    <div className="relative inline-flex">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        title={info.description}
        className={cn(
          "inline-flex h-7 cursor-pointer items-center gap-1 rounded-full px-2.5 text-[11px] font-medium transition-colors",
          mode === "off"
            ? "bg-secondary/50 text-muted-foreground hover:bg-secondary hover:text-foreground"
            : mode === "ultra"
              ? "bg-emerald-500/15 text-emerald-400 hover:bg-emerald-500/20"
              : "bg-sky-500/15 text-sky-400 hover:bg-sky-500/20",
        )}
      >
        {mode === "ultra-artifact" ? (
          <SparklesIcon className="size-3" />
        ) : (
          <ZapIcon className="size-3" />
        )}
        <span className="max-sm:hidden">{info.short}</span>
        <ChevronDownIcon className="size-3 opacity-70" />
      </button>

      {open ? (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setOpen(false)} />
          <div className="absolute bottom-9 left-0 z-50 w-64 rounded-xl bg-popover p-1.5 shadow-lg ring-1 ring-foreground/8">
            <div className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
              Coordinator mode
            </div>
            {MODES.map((option) => {
              const entry = ULTRA_DELEGATOR_LABELS[option];
              const selected = option === mode;
              return (
                <button
                  key={option}
                  type="button"
                  onClick={() => {
                    setUltraDelegatorMode(props.threadKey, option);
                    setOpen(false);
                  }}
                  className={cn(
                    "flex w-full cursor-pointer items-start gap-2 rounded-lg px-2 py-1.5 text-left transition-colors",
                    selected ? "bg-secondary text-foreground" : "hover:bg-secondary/60",
                  )}
                >
                  <span className="mt-0.5 flex size-3.5 shrink-0 items-center justify-center">
                    {selected ? <CheckIcon className="size-3 text-primary" /> : null}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-xs font-medium text-foreground">{entry.label}</span>
                    <span className="block text-[10.5px] leading-snug text-muted-foreground">
                      {entry.description}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
        </>
      ) : null}
    </div>
  );
}
