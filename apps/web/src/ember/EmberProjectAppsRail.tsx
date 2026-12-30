import { scopeProjectRef, scopeThreadRef, scopedThreadKey } from "@t3tools/client-runtime/environment";
import type { EnvironmentProject, EnvironmentThreadShell } from "@t3tools/client-runtime/state/shell";
import { resolveThreadActivityTimestamp } from "@t3tools/client-runtime/state/thread-sort";
import {
  hasUnseenCompletion,
  resolveThreadListRowStatus,
} from "@t3tools/client-runtime/state/thread-status";
import type { ScopedProjectRef, ScopedThreadRef } from "@t3tools/contracts/environment";
import { PlusIcon } from "lucide-react";
import { useMemo, useState } from "react";

import { ProjectFavicon } from "../components/ProjectFavicon";
import { resolveThreadLastVisitedAt } from "../components/Sidebar.logic";
import { RelativeTimeLabel } from "../components/sidebar/SidebarThreadRow";
import { useUiStateStore } from "../uiStateStore";
import { cn } from "~/lib/utils";

interface ProjectAppEntry {
  readonly project: EnvironmentProject;
  readonly projectKey: string;
  readonly displayName: string;
  readonly activeThreads: readonly EnvironmentThreadShell[];
  readonly unreadCount: number;
  readonly workingCount: number;
  readonly hasActiveRoute: boolean;
}

export interface EmberProjectAppsRailProps {
  readonly projects: readonly EnvironmentProject[];
  readonly activeThreads: readonly EnvironmentThreadShell[];
  readonly projectDisplayNameByKey: ReadonlyMap<string, string>;
  readonly routeThreadKey: string | null;
  readonly onSelectThread: (threadRef: ScopedThreadRef) => void;
  readonly onNewThread: (projectRef: ScopedProjectRef) => void;
}

export function EmberProjectAppsRail(props: EmberProjectAppsRailProps) {
  const threadLastVisitedAtById = useUiStateStore((state) => state.threadLastVisitedAtById);
  const [expandedProjects, setExpandedProjects] = useState<ReadonlySet<string>>(() => new Set());

  const { multiActiveProjects, appGridProjects } = useMemo(() => {
    const threadsByProjectKey = new Map<string, EnvironmentThreadShell[]>();
    for (const thread of props.activeThreads) {
      if (thread.archivedAt !== null) continue;
      const key = `${thread.environmentId}:${thread.projectId}`;
      const list = threadsByProjectKey.get(key);
      if (list) list.push(thread);
      else threadsByProjectKey.set(key, [thread]);
    }

    const entries: ProjectAppEntry[] = [];
    for (const project of props.projects) {
      if (project.archivedAt !== null) continue;
      const projectKey = `${project.environmentId}:${project.id}`;
      const projectThreads = (threadsByProjectKey.get(projectKey) ?? []).toSorted((a, b) => {
        const aTime = Date.parse(resolveThreadActivityTimestamp(a) ?? "") || 0;
        const bTime = Date.parse(resolveThreadActivityTimestamp(b) ?? "") || 0;
        return bTime - aTime;
      });

      let unreadCount = 0;
      let workingCount = 0;
      let hasActiveRoute = false;

      for (const thread of projectThreads) {
        const ref = scopeThreadRef(thread.environmentId, thread.id);
        const key = scopedThreadKey(ref);
        if (key === props.routeThreadKey) hasActiveRoute = true;
        const lastVisitedAt = resolveThreadLastVisitedAt(
          thread.lastVisitedAt,
          threadLastVisitedAtById[key],
        );
        if (hasUnseenCompletion({ ...thread, lastVisitedAt })) {
          unreadCount += 1;
        }
        const status = resolveThreadListRowStatus({ ...thread, lastVisitedAt });
        if (status === "working" || status === "connecting" || status === "preparing") {
          workingCount += 1;
        }
      }

      entries.push({
        project,
        projectKey,
        displayName: props.projectDisplayNameByKey.get(projectKey) ?? project.title,
        activeThreads: projectThreads,
        unreadCount,
        workingCount,
        hasActiveRoute,
      });
    }

    const multi: ProjectAppEntry[] = [];
    const grid: ProjectAppEntry[] = [];
    for (const entry of entries) {
      if (entry.activeThreads.length >= 2) {
        multi.push(entry);
      } else {
        grid.push(entry);
      }
    }

    // Sort promoted multi-session projects by unread/working/most-recent activity
    multi.sort((a, b) => {
      if (a.hasActiveRoute !== b.hasActiveRoute) return a.hasActiveRoute ? -1 : 1;
      if ((a.unreadCount > 0) !== (b.unreadCount > 0)) return a.unreadCount > 0 ? -1 : 1;
      const aTop = Date.parse(resolveThreadActivityTimestamp(a.activeThreads[0]!) ?? "") || 0;
      const bTop = Date.parse(resolveThreadActivityTimestamp(b.activeThreads[0]!) ?? "") || 0;
      return bTop - aTop;
    });

    // Sort app grid: unread first, then 1 active session, then alphabetical
    grid.sort((a, b) => {
      if ((a.unreadCount > 0) !== (b.unreadCount > 0)) return a.unreadCount > 0 ? -1 : 1;
      if (a.activeThreads.length !== b.activeThreads.length) {
        return b.activeThreads.length - a.activeThreads.length;
      }
      return a.displayName.localeCompare(b.displayName);
    });

    return { multiActiveProjects: multi, appGridProjects: grid };
  }, [
    props.projects,
    props.activeThreads,
    props.projectDisplayNameByKey,
    props.routeThreadKey,
    threadLastVisitedAtById,
  ]);

  const handleOpenProjectApp = (entry: ProjectAppEntry) => {
    const first = entry.activeThreads[0];
    if (first) {
      props.onSelectThread(scopeThreadRef(first.environmentId, first.id));
    } else {
      props.onNewThread(scopeProjectRef(entry.project.environmentId, entry.project.id));
    }
  };

  return (
    <div
      data-ember-project-apps-rail="true"
      className="flex flex-col gap-3 px-1.5 py-1.5"
    >
      {/* Promoted projects with 2+ active sessions */}
      {multiActiveProjects.length > 0 ? (
        <div className="flex flex-col gap-2.5">
          {multiActiveProjects.map((entry) => {
            const isExpanded = expandedProjects.has(entry.projectKey);
            const visibleThreads = isExpanded
              ? entry.activeThreads
              : entry.activeThreads.slice(0, 3);
            const hiddenCount = entry.activeThreads.length - visibleThreads.length;

            return (
              <div
                key={entry.projectKey}
                className="flex flex-col gap-1 rounded-2xl bg-card/55 p-2"
              >
                {/* Project App Header */}
                <div className="group/appheader flex items-center gap-2.5 px-0.5">
                  <button
                    type="button"
                    onClick={() => handleOpenProjectApp(entry)}
                    className="relative flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-[10px] bg-secondary/80 shadow-xs transition-transform hover:scale-[1.03]"
                    title={entry.displayName}
                  >
                    <ProjectFavicon
                      project={entry.project}
                      className="size-6 rounded-[6px] object-cover"
                    />
                    {entry.unreadCount > 0 ? (
                      <span
                        aria-label={`${entry.unreadCount} unread`}
                        className="absolute -top-1 -right-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-500 px-1 text-[9.5px] font-semibold leading-none text-white shadow-xs"
                      >
                        {entry.unreadCount}
                      </span>
                    ) : entry.workingCount > 0 ? (
                      <span className="absolute -right-0.5 -bottom-0.5 size-2.5 rounded-full bg-emerald-400 ring-2 ring-sidebar" />
                    ) : null}
                  </button>

                  <button
                    type="button"
                    onClick={() => handleOpenProjectApp(entry)}
                    className="min-w-0 flex-1 cursor-pointer text-left"
                  >
                    <div className="truncate text-[12.5px] font-semibold text-sidebar-foreground">
                      {entry.displayName}
                    </div>
                    <div className="text-[10.5px] text-sidebar-muted-foreground">
                      {entry.activeThreads.length} active
                      {entry.workingCount > 0 ? ` · ${entry.workingCount} running` : ""}
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      props.onNewThread(
                        scopeProjectRef(entry.project.environmentId, entry.project.id),
                      )
                    }
                    title={`New session in ${entry.displayName}`}
                    aria-label={`New session in ${entry.displayName}`}
                    className="inline-flex size-6 shrink-0 cursor-pointer items-center justify-center rounded-lg text-sidebar-muted-foreground opacity-60 transition-all hover:bg-sidebar-row-hover hover:text-sidebar-foreground group-hover/appheader:opacity-100"
                  >
                    <PlusIcon className="size-3.5" />
                  </button>
                </div>

                {/* Compact active session lines (no blobs) */}
                <div className="mt-0.5 flex flex-col gap-0.5">
                  {visibleThreads.map((thread) => {
                    const ref = scopeThreadRef(thread.environmentId, thread.id);
                    const key = scopedThreadKey(ref);
                    const isCurrent = key === props.routeThreadKey;
                    const lastVisitedAt = resolveThreadLastVisitedAt(
                      thread.lastVisitedAt,
                      threadLastVisitedAtById[key],
                    );
                    const isUnread = hasUnseenCompletion({ ...thread, lastVisitedAt });
                    const status = resolveThreadListRowStatus({ ...thread, lastVisitedAt });
                    const isWorking =
                      status === "working" || status === "connecting" || status === "preparing";
                    const needsAttention =
                      status === "approval" ||
                      status === "input" ||
                      status === "action" ||
                      status === "request";

                    return (
                      <button
                        key={key}
                        type="button"
                        onClick={() => props.onSelectThread(ref)}
                        className={cn(
                          "flex h-7 w-full cursor-pointer items-center gap-2 rounded-lg px-2 text-left text-[12px] transition-colors",
                          isCurrent
                            ? "bg-secondary/90 font-medium text-foreground"
                            : "text-sidebar-foreground/85 hover:bg-sidebar-row-hover hover:text-sidebar-foreground",
                        )}
                      >
                        <span
                          className={cn(
                            "size-1.5 shrink-0 rounded-full",
                            isUnread
                              ? "bg-red-500"
                              : needsAttention
                                ? "bg-amber-400"
                                : isWorking
                                  ? "animate-pulse bg-emerald-400"
                                  : "bg-muted-foreground/30",
                          )}
                        />
                        <span className="min-w-0 flex-1 truncate">{thread.title}</span>
                        <span className="shrink-0 text-[10.5px] tabular-nums text-sidebar-muted-foreground/80">
                          <RelativeTimeLabel
                            timestamp={resolveThreadActivityTimestamp(thread)}
                          />
                        </span>
                      </button>
                    );
                  })}

                  {hiddenCount > 0 ? (
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedProjects((prev) => new Set(prev).add(entry.projectKey))
                      }
                      className="cursor-pointer px-2 py-0.5 text-left text-[10.5px] text-sidebar-muted-foreground hover:text-sidebar-foreground"
                    >
                      +{hiddenCount} more
                    </button>
                  ) : isExpanded && entry.activeThreads.length > 3 ? (
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedProjects((prev) => {
                          const next = new Set(prev);
                          next.delete(entry.projectKey);
                          return next;
                        })
                      }
                      className="cursor-pointer px-2 py-0.5 text-left text-[10.5px] text-sidebar-muted-foreground hover:text-sidebar-foreground"
                    >
                      Show less
                    </button>
                  ) : null}
                </div>
              </div>
            );
          })}
        </div>
      ) : null}

      {/* App Launcher Grid for all other projects */}
      {appGridProjects.length > 0 ? (
        <div className="grid grid-cols-3 gap-x-1.5 gap-y-2.5 pt-0.5">
          {appGridProjects.map((entry) => (
            <div
              key={entry.projectKey}
              className="group/apptile relative flex flex-col items-center gap-1"
            >
              <button
                type="button"
                onClick={() => handleOpenProjectApp(entry)}
                title={
                  entry.activeThreads[0]
                    ? `${entry.displayName} — ${entry.activeThreads[0].title}`
                    : `${entry.displayName} — Start new session`
                }
                className={cn(
                  "relative flex size-12 cursor-pointer items-center justify-center rounded-[14px] bg-card/85 shadow-xs transition-all hover:scale-[1.04] hover:bg-secondary/90",
                  entry.hasActiveRoute && "ring-2 ring-primary/70",
                )}
              >
                <ProjectFavicon
                  project={entry.project}
                  className="size-8 rounded-[8px] object-cover"
                />
                {entry.unreadCount > 0 ? (
                  <span
                    aria-label={`${entry.unreadCount} unread`}
                    className="absolute -top-1 -right-1 flex h-4.5 min-w-4.5 items-center justify-center rounded-full bg-red-500 px-1 text-[10px] font-semibold leading-none text-white shadow-sm"
                  >
                    {entry.unreadCount}
                  </span>
                ) : entry.workingCount > 0 ? (
                  <span className="absolute -right-0.5 -bottom-0.5 size-2.5 rounded-full bg-emerald-400 ring-2 ring-sidebar" />
                ) : null}
              </button>

              {/* Quick + button on hover to start a new thread in this app */}
              <button
                type="button"
                onClick={(event) => {
                  event.stopPropagation();
                  props.onNewThread(
                    scopeProjectRef(entry.project.environmentId, entry.project.id),
                  );
                }}
                title={`New session in ${entry.displayName}`}
                aria-label={`New session in ${entry.displayName}`}
                className="absolute top-8 right-1 inline-flex size-4.5 cursor-pointer items-center justify-center rounded-full bg-secondary text-foreground opacity-0 shadow-xs transition-opacity hover:bg-primary hover:text-primary-foreground group-hover/apptile:opacity-100"
              >
                <PlusIcon className="size-2.5" />
              </button>

              <span className="w-full truncate px-0.5 text-center text-[10.5px] leading-tight text-sidebar-foreground/85">
                {entry.displayName}
              </span>
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
}
