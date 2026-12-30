import { GemIcon, SparklesIcon, StarIcon } from "lucide-react";
import { useState } from "react";
import { cn } from "~/lib/utils";
import {
  PROMPT_RATING_TAGS,
  rateAssistantTurn,
  useTurnRating,
  type PromptRatingValue,
} from "./promptRatingsStore";

const SPARKLES = [
  { sx: "-18px", sy: "-16px", ch: "✦", color: "#38bdf8" },
  { sx: "18px", sy: "-15px", ch: "✨", color: "#67e8f9" },
  { sx: "0px", sy: "-22px", ch: "✦", color: "#fbbf24" },
  { sx: "-20px", sy: "6px", ch: "✧", color: "#a78bfa" },
  { sx: "20px", sy: "8px", ch: "✦", color: "#38bdf8" },
] as const;

export function TurnRatingBar(props: {
  readonly threadId: string | null;
  readonly messageId: string;
}) {
  const record = useTurnRating(props.threadId, props.messageId);
  const [hovered, setHovered] = useState<PromptRatingValue | null>(null);
  const [sparkleBurstKey, setSparkleBurstKey] = useState(0);
  const [drawerOpen, setDrawerOpen] = useState(false);

  if (!props.threadId) return null;
  const current = record?.rating ?? null;
  const preview = hovered ?? current ?? 0;

  const handleRate = (value: PromptRatingValue) => {
    const next = current === value ? null : value;
    rateAssistantTurn({
      threadId: props.threadId!,
      messageId: props.messageId,
      rating: next,
    });
    if (next === 5) {
      setSparkleBurstKey((k) => k + 1);
    }
    if (next !== null) {
      setDrawerOpen(true);
    } else {
      setDrawerOpen(false);
    }
  };

  const toggleTag = (tag: string) => {
    if (!record || record.rating === null) return;
    const exists = record.tags.includes(tag);
    const nextTags = exists ? record.tags.filter((t) => t !== tag) : [...record.tags, tag];
    rateAssistantTurn({
      threadId: props.threadId!,
      messageId: props.messageId,
      rating: record.rating,
      tags: nextTags,
    });
  };

  return (
    <div className="relative inline-flex items-center gap-1">
      <div
        className="inline-flex items-center gap-0.5 rounded-full px-1 py-0.5"
        onMouseLeave={() => setHovered(null)}
        role="group"
        aria-label="Rate this prompt outcome"
      >
        {([1, 2, 3, 4] as const).map((star) => {
          const lit = preview >= star;
          return (
            <button
              key={star}
              type="button"
              onMouseEnter={() => setHovered(star)}
              onClick={() => handleRate(star)}
              title={`Rate ${star} of 5`}
              aria-label={`Rate ${star} stars`}
              className={cn(
                "inline-flex size-5 cursor-pointer items-center justify-center rounded-full transition-transform hover:scale-110",
                lit ? "text-amber-400" : "text-muted-foreground/45 hover:text-amber-300",
              )}
            >
              <StarIcon className={cn("size-3", lit && "fill-current")} />
            </button>
          );
        })}

        {/* 5th rating = Diamond with sparkle burst! */}
        <button
          type="button"
          onMouseEnter={() => setHovered(5)}
          onClick={() => handleRate(5)}
          title="5 / 5 — Diamond prompt!"
          aria-label="Rate 5 stars (Diamond prompt)"
          className={cn(
            "relative inline-flex size-5 cursor-pointer items-center justify-center rounded-full transition-transform hover:scale-120",
            preview === 5
              ? "text-sky-400"
              : "text-muted-foreground/45 hover:text-sky-300",
          )}
        >
          <GemIcon
            className={cn(
              "size-3.5 transition-all",
              current === 5 && "ember-diamond-active fill-sky-400/25",
            )}
          />
          {sparkleBurstKey > 0 ? (
            <span key={sparkleBurstKey} aria-hidden className="pointer-events-none absolute inset-0">
              {SPARKLES.map((sp, i) => (
                <span
                  key={i}
                  className="ember-sparkle-particle"
                  style={
                    {
                      "--sx": sp.sx,
                      "--sy": sp.sy,
                      color: sp.color,
                    } as React.CSSProperties
                  }
                >
                  {sp.ch}
                </span>
              ))}
            </span>
          ) : null}
        </button>

        {current === 5 ? (
          <button
            type="button"
            onClick={() => setDrawerOpen((o) => !o)}
            className="ml-0.5 inline-flex cursor-pointer items-center gap-0.5 rounded-full bg-sky-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-sky-400"
          >
            <SparklesIcon className="size-2.5" />
            <span>Diamond</span>
          </button>
        ) : current !== null ? (
          <button
            type="button"
            onClick={() => setDrawerOpen((o) => !o)}
            className="ml-0.5 cursor-pointer rounded-full bg-secondary/70 px-1.5 py-0.5 text-[10px] text-muted-foreground hover:text-foreground"
          >
            {current}★{record?.tags.length ? ` · ${record.tags.length}` : ""}
          </button>
        ) : null}
      </div>

      {drawerOpen && record && record.rating !== null ? (
        <div className="absolute bottom-7 left-0 z-50 flex w-72 flex-col gap-2 rounded-xl bg-popover p-2.5 shadow-lg ring-1 ring-foreground/8">
          <div className="flex items-center justify-between text-[11px] font-medium text-foreground">
            <span>
              {record.rating === 5 ? "💎 Diamond prompt note (optional)" : `Rated ${record.rating}★ (optional)`}
            </span>
            <button
              type="button"
              onClick={() => setDrawerOpen(false)}
              className="cursor-pointer text-[10.5px] text-muted-foreground hover:text-foreground"
            >
              Done
            </button>
          </div>
          <div className="flex flex-wrap gap-1">
            {PROMPT_RATING_TAGS.map((tag) => {
              const active = record.tags.includes(tag);
              return (
                <button
                  key={tag}
                  type="button"
                  onClick={() => toggleTag(tag)}
                  className={cn(
                    "cursor-pointer rounded-full px-2 py-0.5 text-[10px] transition-colors",
                    active
                      ? "bg-primary/20 font-medium text-foreground"
                      : "bg-secondary/70 text-muted-foreground hover:text-foreground",
                  )}
                >
                  {tag}
                </button>
              );
            })}
          </div>
          <input
            type="text"
            value={record.note}
            onChange={(e) =>
              rateAssistantTurn({
                threadId: props.threadId!,
                messageId: props.messageId,
                rating: record.rating,
                note: e.target.value,
              })
            }
            placeholder="Quick note for your monthly prompt retro…"
            className="w-full rounded-lg bg-background/80 px-2 py-1 text-xs text-foreground outline-none placeholder:text-muted-foreground"
          />
        </div>
      ) : null}
    </div>
  );
}
