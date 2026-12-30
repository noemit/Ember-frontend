import { useSyncExternalStore } from "react";
import type { UltraDelegatorMode } from "./ultraDelegatorStore";

export type PromptRatingValue = 1 | 2 | 3 | 4 | 5;

export interface PromptRatingRecord {
  readonly id: string;
  readonly threadId: string;
  readonly messageId: string | null;
  readonly createdAt: number;
  readonly ratedAt: number | null;
  readonly promptText: string;
  readonly charCount: number;
  readonly model: string | null;
  readonly provider: string | null;
  readonly reasoningEffort: string | null;
  readonly ultraDelegatorMode: UltraDelegatorMode;
  /** null = unrated (still logged so monthly retros can compare Diamond 5s vs baseline). */
  readonly rating: PromptRatingValue | null;
  readonly tags: readonly string[];
  readonly note: string;
}

export const PROMPT_RATING_TAGS = [
  "one-shot",
  "great plan",
  "clean diff",
  "spot-on UI",
  "missed context",
  "over-engineered",
  "had to steer",
] as const;

const STORAGE_KEY = "ember:prompt-ratings:v1";
const MAX_RECORDS = 2000;
const listeners = new Set<() => void>();

let cache: readonly PromptRatingRecord[] | null = null;

function readRecords(): readonly PromptRatingRecord[] {
  if (cache !== null) return cache;
  if (typeof window === "undefined") {
    cache = [];
    return cache;
  }
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      cache = [];
      return cache;
    }
    const parsed = JSON.parse(raw);
    cache = Array.isArray(parsed) ? (parsed as PromptRatingRecord[]) : [];
  } catch {
    cache = [];
  }
  return cache;
}

function writeRecords(next: readonly PromptRatingRecord[]): void {
  const bounded = next.length > MAX_RECORDS ? next.slice(0, MAX_RECORDS) : next;
  cache = bounded;
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(bounded));
    } catch {
      // Ignore quota errors.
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

/** Log every sent prompt (unrated by default) so monthly retros have a true baseline. */
export function recordSentPrompt(input: {
  readonly threadId: string;
  readonly promptText: string;
  readonly model?: string | null;
  readonly provider?: string | null;
  readonly reasoningEffort?: string | null;
  readonly ultraDelegatorMode?: UltraDelegatorMode;
}): PromptRatingRecord | null {
  const trimmed = input.promptText.trim();
  if (!trimmed) return null;
  const entry: PromptRatingRecord = {
    id: `pr_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    threadId: input.threadId,
    messageId: null,
    createdAt: Date.now(),
    ratedAt: null,
    promptText: trimmed,
    charCount: trimmed.length,
    model: input.model ?? null,
    provider: input.provider ?? null,
    reasoningEffort: input.reasoningEffort ?? null,
    ultraDelegatorMode: input.ultraDelegatorMode ?? "off",
    rating: null,
    tags: [],
    note: "",
  };
  writeRecords([entry, ...readRecords()]);
  return entry;
}

export function rateAssistantTurn(input: {
  readonly threadId: string;
  readonly messageId: string;
  readonly rating: PromptRatingValue | null;
  readonly tags?: readonly string[];
  readonly note?: string;
  readonly fallbackPromptText?: string;
}): PromptRatingRecord {
  const records = readRecords();
  const existingByMessage = records.find(
    (record) => record.threadId === input.threadId && record.messageId === input.messageId,
  );
  if (existingByMessage) {
    const updated: PromptRatingRecord = {
      ...existingByMessage,
      rating: input.rating,
      ratedAt: input.rating === null ? null : Date.now(),
      tags: input.tags ?? existingByMessage.tags,
      note: input.note ?? existingByMessage.note,
    };
    writeRecords(records.map((r) => (r.id === existingByMessage.id ? updated : r)));
    return updated;
  }

  // Attach to the most recent unlinked prompt in this thread if one was just logged.
  const recentUnlinked = records.find(
    (record) => record.threadId === input.threadId && record.messageId === null,
  );
  if (recentUnlinked) {
    const updated: PromptRatingRecord = {
      ...recentUnlinked,
      messageId: input.messageId,
      rating: input.rating,
      ratedAt: input.rating === null ? null : Date.now(),
      tags: input.tags ?? recentUnlinked.tags,
      note: input.note ?? recentUnlinked.note,
    };
    writeRecords(records.map((r) => (r.id === recentUnlinked.id ? updated : r)));
    return updated;
  }

  const created: PromptRatingRecord = {
    id: `pr_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    threadId: input.threadId,
    messageId: input.messageId,
    createdAt: Date.now(),
    ratedAt: input.rating === null ? null : Date.now(),
    promptText: input.fallbackPromptText?.trim() ?? "",
    charCount: input.fallbackPromptText?.trim().length ?? 0,
    model: null,
    provider: null,
    reasoningEffort: null,
    ultraDelegatorMode: "off",
    rating: input.rating,
    tags: input.tags ?? [],
    note: input.note ?? "",
  };
  writeRecords([created, ...records]);
  return created;
}

export function usePromptRatings(): readonly PromptRatingRecord[] {
  return useSyncExternalStore(subscribe, readRecords, () => []);
}

export function useTurnRating(
  threadId: string | null,
  messageId: string,
): PromptRatingRecord | null {
  const records = usePromptRatings();
  if (!threadId) return null;
  return (
    records.find((record) => record.threadId === threadId && record.messageId === messageId) ?? null
  );
}

export function buildRatingsJsonl(records: readonly PromptRatingRecord[]): string {
  return records.map((record) => JSON.stringify(record)).join("\n");
}

export function buildMonthlyRetroPrompt(records: readonly PromptRatingRecord[]): string {
  const diamonds = records.filter((r) => r.rating === 5);
  const rated = records.filter((r) => r.rating !== null);
  return [
    `Analyze my Ember prompt log below (${records.length} total prompts, ${rated.length} rated, ${diamonds.length} 💎 Diamond 5-star prompts).`,
    `Compare my 💎 5-star prompts against lower-rated and unrated prompts:`,
    `1. What prompt structures, lengths, phrasing patterns, and constraints show up most in my 💎 Diamond prompts?`,
    `2. Which models / reasoning levels / Ultra Delegator modes correlated with the best outcomes?`,
    `3. Give me 5 concrete, personal prompting rules I should reuse next month.`,
    ``,
    "```jsonl",
    buildRatingsJsonl(records),
    "```",
  ].join("\n");
}

export function downloadRatingsJsonl(records: readonly PromptRatingRecord[]): void {
  const blob = new Blob([buildRatingsJsonl(records)], { type: "application/x-ndjson" });
  const url = URL.createObjectURL(blob);
  const date = new Date().toISOString().slice(0, 10);
  const link = document.createElement("a");
  link.href = url;
  link.download = `ember-prompt-ratings-${date}.jsonl`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}
