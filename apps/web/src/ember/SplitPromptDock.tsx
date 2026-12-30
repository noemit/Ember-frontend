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
  BookmarkIcon,
  ChevronDownIcon,
  ChevronRightIcon,
  ChevronUpIcon,
  GripVerticalIcon,
  PencilIcon,
  SparklesIcon,
  Trash2Icon,
  UsersIcon,
  XIcon,
} from "lucide-react";
import { useState, type DragEvent } from "react";
import { useMessages } from "gt-react";

import { useQuietThreadProjection } from "../state/entities";
import { threadEnvironment } from "../state/threads";
import { useAtomCommand } from "../state/use-atom-command";
import type { EditQueuedRunRequest } from "../components/chat/QueuedRunsControl";
import { cn } from "~/lib/utils";
import { EmberThreadBlob } from "./EmberThreadBlob";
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
  const [folded, setFolded] = useState(false);
  const [busyRunId, setBusyRunId] = useState<RunId | null>(null);
  const [dragRunId, setDragRunId] = useState<RunId | null>(null);
  const [dragOverRunId, setDragOverRunId] = useState<RunId | null>(null);

  const activeSaved = scope === "global" ? globalPrompts : threadPrompts;
  const totalSaved = threadPrompts.length + globalPrompts.length;
  const hasHelpers = subagents.length > 0 || props.ultraDelegatorMode !== "off";
  const hasAnything = queued.length > 0 || totalSaved > 0 || hasHelpers;

  if (!hasAnything) return null;

  const activeTab = tab === "helpers" && !hasHelpers ? "prompts" : tab;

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
    // Save first so a failed cancel never loses text.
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
    // If dragging downward, insert after target (before the item after target, or null for end).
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
      aria-label="Prompt dock"
      className="mx-auto mb-2 w-full max-w-3xl px-2"
    >
      <div className="rounded-2xl bg-card/90 p-2 shadow-xs">
        {/* Quiet single-line dock header */}
        <div className="flex items-center gap-1 px-1 pb-1.5 text-xs">
          <button
            type="button"
            onClick={() => {
              if (activeTab === "prompts") setFolded((f) => !f);
              else {
                setTab("prompts");
                setFolded(false);
              }
            }}
            className={cn(
              "inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-2 py-1 text-[11.5px] transition-colors",
              activeTab === "prompts"
                ? "bg-secondary/80 font-medium text-foreground"
                : "text-muted-foreground hover:bg-secondary/50 hover:text-foreground",
            )}
          >
            <BookmarkIcon className="size-3 opacity-75" />
            <span>Prompts</span>
            <span className="tabular-nums text-[10.5px] text-muted-foreground">
              {queued.length} · {totalSaved}
            </span>
          </button>

          {hasHelpers ? (
            <button
              type="button"
              onClick={() => {
                if (activeTab === "helpers") setFolded((f) => !f);
                else {
                  setTab("helpers");
                  setFolded(false);
                }
              }}
              className={cn(
                "inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-2 py-1 text-[11.5px] transition-colors",
                activeTab === "helpers"
                  ? "bg-secondary/80 font-medium text-foreground"
                  : "text-muted-foreground hover:bg-secondary/50 hover:text-foreground",
              )}
            >
              <UsersIcon className="size-3 opacity-75" />
              <span>Helpers</span>
              <span className="tabular-nums text-[10.5px] text-muted-foreground">
                {subagents.length}
              </span>
              {subagents.some((s) => s.status === "running") ? (
                <span className="size-1.5 rounded-full bg-emerald-400" />
              ) : null}
            </button>
          ) : null}

          <button
            type="button"
            onClick={() => setFolded((f) => !f)}
            aria-label={folded ? "Expand prompt dock" : "Collapse prompt dock"}
            className="ml-auto inline-flex size-6 cursor-pointer items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-secondary/60 hover:text-foreground"
          >
            {folded ? <ChevronRightIcon className="size-3.5" /> : <ChevronDownIcon className="size-3.5" />}
          </button>
        </div>

        {folded ? null : activeTab === "helpers" ? (
          <div className="grid gap-1.5 px-1 pt-1">
            {subagents.length === 0 ? (
              <div className="flex items-center gap-2 rounded-xl bg-background/60 px-3 py-2.5 text-xs text-muted-foreground">
                <SparklesIcon className="size-3.5 text-amber-400" />
                <span>
                  Ultra Delegator is active — delegated background helpers will appear here as they spin up.
                </span>
              </div>
            ) : (
              subagents.map((sub) => {
                const running = sub.status === "running";
                const childId = sub.threadId;
                return (
                  <button
                    key={sub.id}
                    type="button"
                    onClick={() => {
                      if (childId) props.onOpenThread(childId, props.environmentId);
                    }}
                    disabled={!childId}
                    className="flex w-full cursor-pointer items-center gap-2.5 rounded-xl bg-background/70 px-2.5 py-2 text-left transition-colors hover:bg-secondary/70 disabled:cursor-default"
                  >
                    <EmberThreadBlob
                      seed={childId ?? sub.id}
                      size={20}
                      mood={running ? "thinking" : "idle"}
                    />
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-xs font-medium text-foreground">
                        {sub.title || "Helper agent"}
                      </div>
                      <div className="truncate text-[10.5px] text-muted-foreground">
                        {sub.status}
                        {sub.model ? ` · ${sub.model}` : ""}
                      </div>
                    </div>
                    <span
                      className={cn(
                        "rounded-full px-2 py-0.5 text-[10px] font-medium",
                        running
                          ? "bg-emerald-500/15 text-emerald-400"
                          : "bg-secondary text-muted-foreground",
                      )}
                    >
                      {running ? "running" : sub.status}
                    </span>
                  </button>
                );
              })
            )}
          </div>
        ) : (
          /* Direction 2: Split Prompt Dock — Queue (left) + For Later (right) */
          <div className="grid grid-cols-1 gap-2 pt-0.5 sm:grid-cols-2">
            {/* LEFT: Queue */}
            <div className="flex min-w-0 flex-col gap-1.5 rounded-xl bg-background/60 p-2">
              <div className="flex items-center justify-between px-1 text-[11px] font-medium text-muted-foreground">
                <span>Queue ({queued.length})</span>
                <span className="text-[10px] font-normal">Drag or ↑↓ · park →</span>
              </div>
              {queued.length === 0 ? (
                <div className="px-1 py-3 text-[11px] text-muted-foreground/80">
                  No prompts queued. Send while busy or pull one from For later.
                </div>
              ) : (
                <div className="flex max-h-44 flex-col gap-1.5 overflow-y-auto pr-0.5">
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
                          "group/qcard flex items-start gap-1.5 rounded-lg bg-card/90 p-2 transition-colors",
                          dragOverRunId === runId && "ring-2 ring-primary/50",
                          isEditing && "ring-1 ring-primary/40",
                        )}
                      >
                        <span
                          className="mt-0.5 cursor-grab text-muted-foreground/60 hover:text-foreground"
                          title="Drag to reorder"
                        >
                          <GripVerticalIcon className="size-3.5" />
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="line-clamp-2 whitespace-pre-wrap text-xs text-foreground">
                            {entry.text || `${entry.attachments.length} attachment(s)`}
                          </p>
                          <div className="mt-1 flex items-center gap-1">
                            <span className="mr-auto font-mono text-[10px] text-muted-foreground">
                              #{index + 1}
                            </span>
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
                                  className="inline-flex size-5 cursor-pointer items-center justify-center rounded text-muted-foreground hover:bg-secondary hover:text-foreground disabled:opacity-30"
                                >
                                  <ChevronUpIcon className="size-3.5" />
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
                                  className="inline-flex size-5 cursor-pointer items-center justify-center rounded text-muted-foreground hover:bg-secondary hover:text-foreground disabled:opacity-30"
                                >
                                  <ChevronDownIcon className="size-3.5" />
                                </button>
                              </>
                            ) : null}
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void handleSendNow(runId)}
                              title="Send now"
                              className="inline-flex size-5 cursor-pointer items-center justify-center rounded text-muted-foreground hover:bg-secondary hover:text-foreground disabled:opacity-30"
                            >
                              <ArrowUpIcon className="size-3" />
                            </button>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() =>
                                props.onEditQueuedRun({
                                  runId,
                                  messageId: entry.run.userMessageId,
                                  text: entry.text,
                                  attachments: entry.attachments,
                                })
                              }
                              title="Edit in composer"
                              className="inline-flex size-5 cursor-pointer items-center justify-center rounded text-muted-foreground hover:bg-secondary hover:text-foreground disabled:opacity-30"
                            >
                              <PencilIcon className="size-3" />
                            </button>
                            <button
                              type="button"
                              disabled={isBusy || !entry.text.trim()}
                              onClick={() => void handleParkQueued(runId, entry.text)}
                              title="Save for later and remove from queue"
                              className="inline-flex h-5 cursor-pointer items-center gap-0.5 rounded-md bg-secondary/70 px-1.5 text-[10px] font-medium text-foreground/90 transition-colors hover:bg-secondary disabled:opacity-30"
                            >
                              <span>Later</span>
                              <ArrowRightIcon className="size-2.5" />
                            </button>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void handleCancelQueued(runId)}
                              title="Remove from queue"
                              className="inline-flex size-5 cursor-pointer items-center justify-center rounded text-muted-foreground hover:bg-destructive/15 hover:text-destructive disabled:opacity-30"
                            >
                              <XIcon className="size-3" />
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* RIGHT: For Later */}
            <div className="flex min-w-0 flex-col gap-1.5 rounded-xl bg-background/60 p-2">
              <div className="flex items-center justify-between px-1 text-[11px] font-medium text-muted-foreground">
                <span>For later ({activeSaved.length})</span>
                <div className="inline-flex rounded-md bg-card/80 p-0.5 text-[10px]">
                  <button
                    type="button"
                    onClick={() => setScope("thread")}
                    className={cn(
                      "cursor-pointer rounded px-1.5 py-0.5 transition-colors",
                      scope === "thread"
                        ? "bg-secondary font-medium text-foreground"
                        : "text-muted-foreground hover:text-foreground",
                    )}
                  >
                    Thread ({threadPrompts.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setScope("global")}
                    className={cn(
                      "cursor-pointer rounded px-1.5 py-0.5 transition-colors",
                      scope === "global"
                        ? "bg-secondary font-medium text-foreground"
                        : "text-muted-foreground hover:text-foreground",
                    )}
                  >
                    Global ({globalPrompts.length})
                  </button>
                </div>
              </div>
              {activeSaved.length === 0 ? (
                <div className="px-1 py-3 text-[11px] text-muted-foreground/80">
                  Nothing saved yet — click <b>Save for later</b> next to Send or park a queued prompt.
                </div>
              ) : (
                <div className="flex max-h-44 flex-col gap-1.5 overflow-y-auto pr-0.5">
                  {activeSaved.map((item) => (
                    <div
                      key={item.id}
                      className="flex flex-col gap-1 rounded-lg bg-card/90 p-2"
                    >
                      <p className="line-clamp-2 whitespace-pre-wrap text-xs text-foreground">
                        {item.text}
                      </p>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => handleQueueSaved(item)}
                          title="Send / queue this prompt"
                          className="inline-flex h-5 cursor-pointer items-center gap-0.5 rounded-md bg-secondary/80 px-1.5 text-[10px] font-medium text-foreground transition-colors hover:bg-primary hover:text-primary-foreground"
                        >
                          <ArrowLeftIcon className="size-2.5" />
                          <span>Queue</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleEditSaved(item)}
                          title="Load into composer"
                          className="inline-flex size-5 cursor-pointer items-center justify-center rounded text-muted-foreground hover:bg-secondary hover:text-foreground"
                        >
                          <PencilIcon className="size-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => removeSavedPrompt(item.id)}
                          title="Delete saved prompt"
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
    </section>
  );
}
