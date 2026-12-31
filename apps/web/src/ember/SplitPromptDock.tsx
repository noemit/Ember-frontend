import { scopeThreadRef } from "@t3tools/client-runtime/environment";
import {
  deriveThreadQueueWorkflowState,
  queuedRunMoves,
} from "@t3tools/client-runtime/state/thread-workflows";
import type { EnvironmentId, RunId, ThreadId } from "@t3tools/contracts/baseSchemas";
import {
  ArrowLeftIcon,
  ArrowRightIcon,
  ArrowUpIcon,
  ChevronDownIcon,
  ChevronRightIcon,
  ChevronUpIcon,
  GripVerticalIcon,
  PencilIcon,
  Trash2Icon,
  XIcon,
} from "lucide-react";
import { useEffect, useRef, useState, type CSSProperties, type DragEvent } from "react";
import { useMessages } from "gt-react";

import { useQuietThreadProjection } from "../state/entities";
import { threadEnvironment } from "../state/threads";
import { useAtomCommand } from "../state/use-atom-command";
import type { EditQueuedRunRequest } from "../components/chat/QueuedRunsControl";
import { cn } from "~/lib/utils";
import { EmberThreadBlob, emberThreadBlobColor } from "./EmberThreadBlob";
import {
  addSavedPrompt,
  removeSavedPrompt,
  useSavedPrompts,
  type SavedPrompt,
  type SavedPromptScope,
} from "./savedPromptsStore";
import type { UltraDelegatorMode } from "./ultraDelegatorStore";

interface SplitPromptDockProps {
  readonly environmentId: EnvironmentId;
  readonly threadId: ThreadId;
  readonly canOperateThread: boolean;
  readonly editingRunId: RunId | null;
  readonly ultraDelegatorMode: UltraDelegatorMode;
  readonly onEditQueuedRun: (request: EditQueuedRunRequest) => void;
  readonly onLoadIntoComposer: (text: string) => void;
  readonly onQueueSavedPrompt: (text: string) => void;
  readonly onOpenThread: (threadId: ThreadId, environmentId?: EnvironmentId) => void;
}

export function SplitPromptDock(props: SplitPromptDockProps) {
  const messages = useMessages();
  const threadRef = scopeThreadRef(props.environmentId, props.threadId);
  const projection = useQuietThreadProjection(threadRef)?.projection;
  const workflow = projection ? deriveThreadQueueWorkflowState(projection, messages) : null;
  const queued = workflow?.queuedRuns ?? [];
  const subagents = projection?.subagents ?? [];

  const reorder = useAtomCommand(threadEnvironment.reorderQueuedRun);
  const cancel = useAtomCommand(threadEnvironment.cancelQueuedRun);
  const promote = useAtomCommand(threadEnvironment.promoteQueuedRun);
  const resume = useAtomCommand(threadEnvironment.resumeThreadQueue);
  const activeRun = workflow?.activeRun ?? null;

  const { threadPrompts, globalPrompts } = useSavedPrompts(props.threadId);
  const [tab, setTab] = useState<"prompts" | "helpers">("prompts");
  const [scope, setScope] = useState<SavedPromptScope>("thread");
  const [folded, setFolded] = useState(true);
  const [busyRunId, setBusyRunId] = useState<RunId | null>(null);
  const [dragRunId, setDragRunId] = useState<RunId | null>(null);
  const [dragOverRunId, setDragOverRunId] = useState<RunId | null>(null);

  const activeSaved = scope === "global" ? globalPrompts : threadPrompts;
  const totalSaved = threadPrompts.length + globalPrompts.length;
  const hasAnyPrompt = queued.length > 0 || totalSaved > 0;
  const hasAnyHelper = subagents.length > 0;
  const hasUltra = props.ultraDelegatorMode !== "off";
  const hasAnything = hasAnyPrompt || hasAnyHelper || hasUltra;

  const prevQueuedRef = useRef(queued.length);
  const prevSavedRef = useRef(totalSaved);
  const prevSubagentsRef = useRef(subagents.length);

  useEffect(() => {
    const queuedAdded = queued.length > prevQueuedRef.current;
    const savedAdded = totalSaved > prevSavedRef.current;
    const helperAdded = subagents.length > prevSubagentsRef.current;
    prevQueuedRef.current = queued.length;
    prevSavedRef.current = totalSaved;
    prevSubagentsRef.current = subagents.length;

    if (queuedAdded || savedAdded) {
      setTab("prompts");
      setFolded(false);
    } else if (helperAdded) {
      setTab("helpers");
      setFolded(false);
    }
  }, [queued.length, totalSaved, subagents.length]);

  if (!hasAnything) return null;

  const activeTab = tab;
  const glowColor = emberThreadBlobColor(props.threadId);
  const queueBadge =
    queued.length > 0 && totalSaved > 0
      ? `${queued.length} · ${totalSaved}`
      : queued.length > 0
        ? String(queued.length)
        : totalSaved > 0
          ? String(totalSaved)
          : null;

  const handleMove = async (runId: RunId, beforeRunId: RunId | null) => {
    if (busyRunId !== null) return;
    setBusyRunId(runId);
    try {
      await reorder({
        environmentId: props.environmentId,
        input: {
          threadId: props.threadId,
          runId,
          beforeRunId,
        },
      });
    } finally {
      setBusyRunId(null);
    }
  };

  const handleParkQueued = async (runId: RunId, text: string) => {
    if (busyRunId !== null) return;
    addSavedPrompt({
      scope: "thread",
      threadId: props.threadId,
      text,
    });
    setScope("thread");
    setBusyRunId(runId);
    try {
      await cancel({
        environmentId: props.environmentId,
        input: {
          threadId: props.threadId,
          runId,
        },
      });
    } finally {
      setBusyRunId(null);
    }
  };

  const handleCancelQueued = async (runId: RunId) => {
    if (busyRunId !== null) return;
    setBusyRunId(runId);
    try {
      await cancel({
        environmentId: props.environmentId,
        input: {
          threadId: props.threadId,
          runId,
        },
      });
    } finally {
      setBusyRunId(null);
    }
  };

  const handleSendNow = async (runId: RunId) => {
    if (busyRunId !== null) return;
    setBusyRunId(runId);
    try {
      if (workflow?.canSendNow) {
        await resume({
          environmentId: props.environmentId,
          input: {
            threadId: props.threadId,
            runId,
          },
        });
      } else if (activeRun !== null) {
        await promote({
          environmentId: props.environmentId,
          input: {
            threadId: props.threadId,
            queuedRunId: runId,
            targetRunId: activeRun.id,
          },
        });
      }
    } finally {
      setBusyRunId(null);
    }
  };

  const handleDropOnRow = (targetRunId: RunId, event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    const sourceRunId = dragRunId;
    setDragRunId(null);
    setDragOverRunId(null);
    if (!sourceRunId || sourceRunId === targetRunId) return;
    const sourceIndex = queued.findIndex((q) => q.run.id === sourceRunId);
    const targetIndex = queued.findIndex((q) => q.run.id === targetRunId);
    if (sourceIndex < 0 || targetIndex < 0) return;
    const beforeRunId =
      sourceIndex < targetIndex ? (queued[targetIndex + 1]?.run.id ?? null) : targetRunId;
    void handleMove(sourceRunId, beforeRunId);
  };

  const handleQueueSaved = (item: SavedPrompt) => {
    if (item.scope === "thread") {
      removeSavedPrompt(item.id);
    }
    props.onQueueSavedPrompt(item.text);
  };

  const handleEditSaved = (item: SavedPrompt) => {
    if (item.scope === "thread") {
      removeSavedPrompt(item.id);
    }
    props.onLoadIntoComposer(item.text);
  };

  return (
    <section
      data-ember-split-dock="true"
      data-ember-composer-extras="true"
      aria-label="Composer trays"
      style={{ "--composer-glow-color": glowColor } as CSSProperties}
      className="mx-auto mb-1.5 w-full min-w-0 max-w-(--chat-content-max-width) rounded-xl px-2.5 py-1"
    >
      {/* Ember ComposerShelf single-line tab bar — clicking anywhere on the bar folds/unfolds */}
      <div
        className="flex min-w-0 cursor-pointer items-stretch"
        onClick={(event) => {
          if (!(event.target as HTMLElement).closest("button")) {
            setFolded((f) => !f);
          }
        }}
      >
        <div role="tablist" aria-label="Composer trays" className="flex min-w-0 items-center gap-1">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "prompts"}
            onClick={() => {
              if (activeTab === "prompts") setFolded((f) => !f);
              else {
                setTab("prompts");
                setFolded(false);
              }
            }}
            className={cn(
              "relative flex h-7 cursor-pointer items-center gap-1.5 px-2 text-[11.5px] transition-colors",
              activeTab === "prompts" && !folded
                ? "font-medium text-foreground after:absolute after:inset-x-2 after:bottom-0 after:h-px after:bg-foreground/60"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            <span>Queue</span>
            {queueBadge ? (
              <span className="tabular-nums text-[10.5px] font-normal text-muted-foreground">
                {queueBadge}
              </span>
            ) : null}
          </button>

          {hasAnyHelper || hasUltra ? (
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "helpers"}
              onClick={() => {
                if (activeTab === "helpers") setFolded((f) => !f);
                else {
                  setTab("helpers");
                  setFolded(false);
                }
              }}
              className={cn(
                "relative flex h-7 cursor-pointer items-center gap-1.5 px-2 text-[11.5px] transition-colors",
                activeTab === "helpers" && !folded
                  ? "font-medium text-foreground after:absolute after:inset-x-2 after:bottom-0 after:h-px after:bg-foreground/60"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              <span>Helpers</span>
              {subagents.length > 0 ? (
                <span className="tabular-nums text-[10.5px] font-normal text-muted-foreground">
                  {subagents.length}
                </span>
              ) : null}
              {subagents.some((s) => s.status === "running") ? (
                <span className="size-1.5 rounded-full bg-emerald-400" />
              ) : null}
            </button>
          ) : null}

          {props.ultraDelegatorMode !== "off" ? (
            <span
              className="ml-1 inline-flex h-5 items-center gap-1 rounded-full bg-primary/15 px-2 text-[10px] font-medium text-primary"
              title={
                props.ultraDelegatorMode === "ultra-artifact"
                  ? "Ultra Delegator Mode Engaged (Artifact Only)"
                  : "Ultra Delegator Mode Engaged"
              }
            >
              <span className="size-1.5 rounded-full bg-primary" />
              <span>Ultra Delegator Mode Engaged</span>
            </span>
          ) : null}
        </div>

        <button
          type="button"
          onClick={() => setFolded((f) => !f)}
          aria-label={folded ? "Show trays" : "Fold trays"}
          className="ml-auto flex size-7 cursor-pointer items-center justify-center rounded-md text-muted-foreground transition-colors hover:text-foreground"
        >
          {folded ? <ChevronRightIcon className="size-3.5" /> : <ChevronDownIcon className="size-3.5" />}
        </button>
      </div>

      <div
        className={cn(
          "grid transition-[grid-template-rows,opacity] duration-200 ease-out",
          folded ? "grid-rows-[0fr] opacity-0" : "grid-rows-[1fr] opacity-100",
        )}
      >
      <div className="overflow-hidden">
      {activeTab === "helpers" ? (
        <div className="flex flex-wrap items-center gap-1.5 px-1 pt-1.5 pb-1">
          {subagents.length === 0 ? (
            <div className="px-1 py-1 text-[11.5px] text-muted-foreground">
              No active helpers yet.
            </div>
          ) : (
            subagents.map((sub) => {
              const running = sub.status === "running";
              const childId = sub.threadId;
              const rawTitle = (sub.title || "Helper").trim();
              const shortTitle =
                rawTitle.length > 26 ? `${rawTitle.slice(0, 25).trimEnd()}…` : rawTitle;
              const helperColor = emberThreadBlobColor(childId ?? sub.id);
              return (
                <button
                  key={sub.id}
                  type="button"
                  title={`${rawTitle} (${running ? "running" : sub.status})`}
                  onClick={() => {
                    if (childId) props.onOpenThread(childId, props.environmentId);
                  }}
                  disabled={!childId}
                  style={{
                    backgroundColor: `color-mix(in srgb, ${helperColor} 12%, var(--background))`,
                  }}
                  className={cn(
                    "relative inline-flex max-w-full cursor-pointer items-center gap-2 overflow-hidden rounded-xl px-2.5 py-1.5 text-left transition-all hover:scale-[1.02] hover:brightness-110 disabled:cursor-default",
                  )}
                >
                  {running ? (
                    <span
                      aria-hidden="true"
                      style={{
                        background: `radial-gradient(circle at 20% 50%, color-mix(in oklch, oklch(from ${helperColor} l c calc(h + 35)) 22%, transparent) 0%, transparent 70%), radial-gradient(circle at 80% 50%, color-mix(in oklch, oklch(from ${helperColor} l c calc(h - 30)) 20%, transparent) 0%, transparent 70%)`,
                      }}
                      className="ember-aurora-working pointer-events-none absolute inset-0 rounded-[inherit]"
                    />
                  ) : null}
                  <span className="relative z-10 inline-flex items-center gap-2">
                    <EmberThreadBlob
                      seed={childId ?? sub.id}
                      size={20}
                      mood={running ? "thinking" : "idle"}
                    />
                    <span className="truncate text-[12px] font-medium text-foreground">
                      {shortTitle}
                    </span>
                    <span
                      className={cn(
                        "size-1.5 shrink-0 rounded-full",
                        running ? "animate-pulse bg-emerald-400" : "bg-muted-foreground/45",
                      )}
                    />
                  </span>
                </button>
              );
            })
          )}
        </div>
      ) : (
        /* Flat, borderless 2-column Ember tray split */
        <div className="grid grid-cols-1 gap-2 pt-1.5 pb-1 sm:grid-cols-2 sm:gap-0 sm:divide-x sm:divide-foreground/8">
          {/* LEFT: Queue */}
          <div className="flex min-w-0 flex-col sm:pr-2.5">
            <div className="flex items-center justify-between px-1.5 pb-1 text-[10.5px] font-medium tracking-wide text-muted-foreground">
              <span>Queue</span>
              {queued.length > 0 ? (
                <span className="tabular-nums font-normal opacity-75">{queued.length}</span>
              ) : null}
            </div>
            {queued.length === 0 ? (
              <div className="px-1.5 py-2 text-[11.5px] text-muted-foreground/65">
                Queue is empty
              </div>
            ) : (
              <div className="flex max-h-40 flex-col divide-y divide-foreground/5 overflow-y-auto">
                {queued.map((entry, index) => {
                  const runId = entry.run.id;
                  const moves = queuedRunMoves(queued, index, messages);
                  const upMove = moves.find((m) => m.id === "moveUp");
                  const downMove = moves.find((m) => m.id === "moveDown");
                  const isEditing = props.editingRunId === runId;
                  const isBusy = busyRunId === runId;
                  return (
                    <div
                      key={runId}
                      draggable={props.canOperateThread && queued.length > 1 && !isEditing}
                      onDragStart={() => setDragRunId(runId)}
                      onDragOver={(e) => {
                        e.preventDefault();
                        if (dragOverRunId !== runId) setDragOverRunId(runId);
                      }}
                      onDragLeave={() => {
                        if (dragOverRunId === runId) setDragOverRunId(null);
                      }}
                      onDrop={(e) => handleDropOnRow(runId, e)}
                      onDragEnd={() => {
                        setDragRunId(null);
                        setDragOverRunId(null);
                      }}
                      className={cn(
                        "group/row flex min-w-0 items-start gap-1.5 rounded-lg px-1.5 py-1.5 transition-colors hover:bg-foreground/5",
                        dragOverRunId === runId && "bg-primary/10",
                        isEditing && "bg-primary/10",
                      )}
                    >
                      <span
                        className="mt-1 cursor-grab text-muted-foreground/45 opacity-0 transition-opacity group-hover/row:opacity-100 hover:text-foreground"
                        title="Drag to reorder"
                      >
                        <GripVerticalIcon className="size-3" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <button
                          type="button"
                          onClick={() =>
                            props.onEditQueuedRun({
                              runId,
                              messageId: entry.run.userMessageId,
                              text: entry.text,
                              attachments: entry.attachments,
                            })
                          }
                          className="w-full cursor-pointer text-left text-[12.5px] leading-snug text-foreground"
                        >
                          <span className="line-clamp-2 whitespace-pre-wrap [overflow-wrap:anywhere]">
                            {entry.text || `${entry.attachments.length} attachment(s)`}
                          </span>
                        </button>
                        <div className="mt-0.5 flex items-center gap-0.5">
                          <span className="mr-auto font-mono text-[10px] text-muted-foreground/70">
                            #{index + 1}
                          </span>
                          <div className="flex items-center gap-0.5 opacity-0 transition-opacity group-hover/row:opacity-100 group-focus-within/row:opacity-100 max-sm:opacity-100">
                            {queued.length > 1 ? (
                              <>
                                <button
                                  type="button"
                                  disabled={isBusy || !upMove || upMove.beforeRunId === undefined}
                                  onClick={() => {
                                    if (upMove?.beforeRunId !== undefined) {
                                      void handleMove(runId, upMove.beforeRunId);
                                    }
                                  }}
                                  title="Move up"
                                  className="inline-flex size-5 cursor-pointer items-center justify-center rounded text-muted-foreground hover:bg-foreground/10 hover:text-foreground disabled:opacity-25"
                                >
                                  <ChevronUpIcon className="size-3" />
                                </button>
                                <button
                                  type="button"
                                  disabled={isBusy || !downMove || downMove.beforeRunId === undefined}
                                  onClick={() => {
                                    if (downMove?.beforeRunId !== undefined) {
                                      void handleMove(runId, downMove.beforeRunId);
                                    }
                                  }}
                                  title="Move down"
                                  className="inline-flex size-5 cursor-pointer items-center justify-center rounded text-muted-foreground hover:bg-foreground/10 hover:text-foreground disabled:opacity-25"
                                >
                                  <ChevronDownIcon className="size-3" />
                                </button>
                              </>
                            ) : null}
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void handleSendNow(runId)}
                              title="Send now"
                              className="inline-flex size-5 cursor-pointer items-center justify-center rounded text-muted-foreground hover:bg-foreground/10 hover:text-foreground disabled:opacity-25"
                            >
                              <ArrowUpIcon className="size-3" />
                            </button>
                            <button
                              type="button"
                              disabled={isBusy || !entry.text.trim()}
                              onClick={() => void handleParkQueued(runId, entry.text)}
                              title="Move to For later"
                              className="inline-flex h-5 cursor-pointer items-center gap-0.5 rounded px-1.5 text-[10.5px] text-muted-foreground hover:bg-foreground/10 hover:text-foreground disabled:opacity-25"
                            >
                              <span>Later</span>
                              <ArrowRightIcon className="size-2.5" />
                            </button>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void handleCancelQueued(runId)}
                              title="Remove from queue"
                              className="inline-flex size-5 cursor-pointer items-center justify-center rounded text-muted-foreground hover:bg-destructive/15 hover:text-destructive disabled:opacity-25"
                            >
                              <XIcon className="size-3" />
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* RIGHT: For Later */}
          <div className="flex min-w-0 flex-col sm:pl-2.5">
            <div className="flex items-center justify-between px-1.5 pb-1 text-[10.5px] font-medium tracking-wide text-muted-foreground">
              <span>For later</span>
              <div className="inline-flex items-center gap-1.5 text-[10.5px] font-normal">
                <button
                  type="button"
                  onClick={() => setScope("thread")}
                  className={cn(
                    "cursor-pointer transition-colors",
                    scope === "thread"
                      ? "font-medium text-foreground"
                      : "text-muted-foreground/75 hover:text-foreground",
                  )}
                >
                  Thread {threadPrompts.length > 0 ? threadPrompts.length : ""}
                </button>
                <span className="opacity-35">·</span>
                <button
                  type="button"
                  onClick={() => setScope("global")}
                  className={cn(
                    "cursor-pointer transition-colors",
                    scope === "global"
                      ? "font-medium text-foreground"
                      : "text-muted-foreground/75 hover:text-foreground",
                  )}
                >
                  Global {globalPrompts.length > 0 ? globalPrompts.length : ""}
                </button>
              </div>
            </div>
            {activeSaved.length === 0 ? (
              <div className="px-1.5 py-2 text-[11.5px] text-muted-foreground/65">
                No saved prompts
              </div>
            ) : (
              <div className="flex max-h-40 flex-col divide-y divide-foreground/5 overflow-y-auto">
                {activeSaved.map((item) => (
                  <div
                    key={item.id}
                    className="group/row flex min-w-0 flex-col gap-0.5 rounded-lg px-1.5 py-1.5 transition-colors hover:bg-foreground/5"
                  >
                    <button
                      type="button"
                      onClick={() => handleEditSaved(item)}
                      className="w-full cursor-pointer text-left text-[12.5px] leading-snug text-foreground"
                    >
                      <span className="line-clamp-2 whitespace-pre-wrap [overflow-wrap:anywhere]">
                        {item.text}
                      </span>
                    </button>
                    <div className="flex items-center gap-0.5 opacity-0 transition-opacity group-hover/row:opacity-100 group-focus-within/row:opacity-100 max-sm:opacity-100">
                      <button
                        type="button"
                        onClick={() => handleQueueSaved(item)}
                        title="Send / queue this prompt"
                        className="inline-flex h-5 cursor-pointer items-center gap-0.5 rounded px-1.5 text-[10.5px] text-muted-foreground hover:bg-foreground/10 hover:text-foreground"
                      >
                        <ArrowLeftIcon className="size-2.5" />
                        <span>Queue</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleEditSaved(item)}
                        title="Edit in composer"
                        className="inline-flex size-5 cursor-pointer items-center justify-center rounded text-muted-foreground hover:bg-foreground/10 hover:text-foreground"
                      >
                        <PencilIcon className="size-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => removeSavedPrompt(item.id)}
                        title="Delete"
                        className="ml-auto inline-flex size-5 cursor-pointer items-center justify-center rounded text-muted-foreground hover:bg-destructive/15 hover:text-destructive"
                      >
                        <Trash2Icon className="size-3" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
      </div>
      </div>
    </section>
  );
}
