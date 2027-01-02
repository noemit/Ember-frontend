import { scopeProjectRef, scopeThreadRef, scopedThreadKey } from "@t3tools/client-runtime/environment";
import type { EnvironmentProject, EnvironmentThreadShell } from "@t3tools/client-runtime/state/shell";
import { resolveThreadActivityTimestamp } from "@t3tools/client-runtime/state/thread-sort";
import {
  hasUnseenCompletion,
  resolveThreadListRowStatus,
} from "@t3tools/client-runtime/state/thread-status";
import type { ScopedProjectRef, ScopedThreadRef } from "@t3tools/contracts/environment";
import { ArchiveIcon, ImageIcon, MailIcon, MailOpenIcon, MessageSquareIcon, PencilIcon, PlusIcon, ShuffleIcon, SparklesIcon } from "lucide-react";
import { useAtomValue } from "@effect/atom-react";
import { isProjectFaviconFallbackUrl } from "@t3tools/shared/projectFavicon";
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type MouseEvent } from "react";
import { createPortal } from "react-dom";

import { ProjectFavicon } from "../components/ProjectFavicon";
import { useEnvironmentIdentities } from "../state/environments";
import { projectFaviconUrlAtom } from "../state/assets";
import { resolveThreadLastVisitedAt } from "../components/Sidebar.logic";
import { RelativeTimeLabel } from "../components/sidebar/SidebarThreadRow";
import { useUiStateStore } from "../uiStateStore";
import { cn } from "~/lib/utils";
import Blob from "./blob/Blob";
import { IDENTITY_COLORS } from "./blob/contrast";
import { seedIdentity } from "./blob/seed";
import type { BlobStyle } from "./types";
import {
  EmberThreadBlob,
  emberThreadBlobColor,
  useEmberBlobStyle,
  type EmberBlobStyle,
} from "./EmberThreadBlob";
import { useDefaultDeviceId } from "./devicePrefsStore";
import { setManualThreadUnread, useManualUnreadThreads } from "./manualUnreadStore";
import {
  setProjectAppBlobConfig,
  setProjectAppCustomName,
  useProjectAppBlobConfigs,
  useProjectAppCustomNames,
  type ProjectAppBlobConfig,
} from "./projectAppPrefsStore";

const APP_BLOB_STYLES: readonly BlobStyle[] = ["mosaic", "buddy", "lava", "crystal"];

interface ProjectAppEntry {
  readonly kind: "project";
  readonly project: EnvironmentProject;
  readonly projectKey: string;
  readonly displayName: string;
  readonly activeThreads: readonly EnvironmentThreadShell[];
  readonly unreadCount: number;
  readonly workingCount: number;
  readonly hasActiveRoute: boolean;
  readonly lastUpdatedMs: number;
}

interface StandaloneSessionAppEntry {
  readonly kind: "standalone-session";
  readonly key: string;
  readonly thread: EnvironmentThreadShell;
  readonly displayName: string;
  readonly isUnread: boolean;
  readonly isWorking: boolean;
  readonly isCurrent: boolean;
  readonly sessionColor: string;
  readonly lastUpdatedMs: number;
}

type GridAppEntry = ProjectAppEntry | StandaloneSessionAppEntry;

type ContextMenuState =
  | {
      readonly kind: "project";
      readonly entry: ProjectAppEntry;
      readonly x: number;
      readonly y: number;
      readonly showBlobPicker?: boolean;
    }
  | {
      readonly kind: "session";
      readonly threadRef: ScopedThreadRef;
      readonly threadKey: string;
      readonly threadId: string;
      readonly title: string;
      readonly isUnread: boolean;
      readonly x: number;
      readonly y: number;
      readonly showBlobPicker?: boolean;
    };

function ProjectDefaultIconMenuItem({
  entry,
  onChoose,
}: {
  readonly entry: ProjectAppEntry;
  readonly onChoose: () => void;
}) {
  const src = useAtomValue(
    projectFaviconUrlAtom({
      environmentId: entry.project.environmentId,
      cwd: entry.project.workspaceRoot,
      faviconPath: entry.project.faviconPath ?? null,
    }),
  );
  if (!src || isProjectFaviconFallbackUrl(src)) return null;
  return (
    <button
      type="button"
      role="menuitem"
      onClick={onChoose}
      className="flex w-full cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5 text-left transition-colors hover:bg-secondary"
    >
      <ImageIcon className="size-3.5 text-muted-foreground" />
      <span>Change to default project icon</span>
    </button>
  );
}

function useProjectHasImageIcon(project: EnvironmentProject): boolean {
  const src = useAtomValue(
    projectFaviconUrlAtom({
      environmentId: project.environmentId,
      cwd: project.workspaceRoot,
      faviconPath: project.faviconPath ?? null,
    }),
  );
  return project.projectIcon != null || Boolean(src && !isProjectFaviconFallbackUrl(src));
}

function ProjectAppIconGlyph({
  entry,
  blobConfig,
  blobStyle,
  variant,
  fullBleed,
}: {
  readonly entry: ProjectAppEntry;
  readonly blobConfig: ProjectAppBlobConfig | undefined;
  readonly blobStyle: EmberBlobStyle;
  readonly variant: "header" | "grid";
  readonly fullBleed: boolean;
}) {
  if (fullBleed) {
    return (
      <ProjectFavicon
        project={entry.project}
        className={
          variant === "header"
            ? "size-12 rounded-[14px] object-cover"
            : "size-20 rounded-[22px] object-cover"
        }
      />
    );
  }
  if (blobConfig) {
    const baseSeed = entry.activeThreads[0]?.id ?? entry.projectKey;
    const seed = blobConfig.seedIndex === 0 ? baseSeed : `${baseSeed}:${blobConfig.seedIndex}`;
    const base = seedIdentity(seed);
    const validHex =
      blobConfig.color && /^#[0-9a-f]{6}$/i.test(blobConfig.color) ? blobConfig.color : undefined;
    const identity = validHex ? { ...base, color: validHex } : base;
    return (
      <Blob
        style={blobConfig.style}
        seed={seed}
        identity={identity}
        size={variant === "header" ? 34 : 56}
        mood={entry.workingCount > 0 ? "thinking" : "idle"}
      />
    );
  }
  return (
    <ProjectFavicon
      project={entry.project}
      className={
        variant === "header"
          ? "size-8 rounded-[8px] object-cover"
          : "size-13 rounded-[14px] object-cover"
      }
    />
  );
}

function ProjectHeaderAppIconButton({
  entry,
  blobConfig,
  blobStyle,
  onOpen,
}: {
  readonly entry: ProjectAppEntry;
  readonly blobConfig: ProjectAppBlobConfig | undefined;
  readonly blobStyle: EmberBlobStyle;
  readonly onOpen: () => void;
}) {
  const hasImageIcon = useProjectHasImageIcon(entry.project) && !blobConfig;
  const color =
    blobConfig?.color ||
    emberThreadBlobColor(entry.activeThreads[0]?.id ?? entry.projectKey, blobStyle);
  const workingGlow =
    !hasImageIcon && entry.workingCount > 0
      ? buildSoftAuroraGlow(entry.projectKey, color, true)
      : null;

  return (
    <button
      type="button"
      onClick={onOpen}
      style={
        workingGlow
          ? {
              backgroundColor: "var(--card)",
              boxShadow: workingGlow.boxShadow,
            }
          : undefined
      }
      className={cn(
        "relative flex size-12 shrink-0 cursor-pointer items-center justify-center rounded-[14px] transition-transform hover:scale-[1.03]",
        !hasImageIcon && "bg-secondary/80 shadow-xs",
      )}
      title={`${entry.displayName} (right-click for icon options)`}
    >
      {workingGlow ? (
        <span className="pointer-events-none absolute inset-0 overflow-hidden rounded-[inherit]">
          <span
            aria-hidden="true"
            style={{ background: workingGlow.background }}
            className="ember-aurora-working absolute inset-0 rounded-[inherit]"
          />
        </span>
      ) : null}
      <span
        className={cn(
          "relative z-10",
          hasImageIcon ? "block size-full" : "flex items-center justify-center",
        )}
      >
        <ProjectAppIconGlyph
          entry={entry}
          blobConfig={blobConfig}
          blobStyle={blobStyle}
          variant="header"
          fullBleed={hasImageIcon}
        />
      </span>
      {entry.unreadCount > 0 ? (
        <span
          aria-label={`${entry.unreadCount} unread`}
          className="absolute -top-1 -right-1 z-20 flex h-4.5 min-w-4.5 items-center justify-center rounded-full bg-red-500 px-1 text-[10px] font-semibold leading-none text-white shadow-xs"
        >
          {entry.unreadCount}
        </span>
      ) : entry.workingCount > 0 ? (
        <span className="absolute -right-0.5 -bottom-0.5 z-20 size-2.5 rounded-full bg-emerald-400 ring-2 ring-sidebar" />
      ) : null}
    </button>
  );
}

function ProjectGridAppIconButton({
  entry,
  blobConfig,
  blobStyle,
  onOpen,
}: {
  readonly entry: ProjectAppEntry;
  readonly blobConfig: ProjectAppBlobConfig | undefined;
  readonly blobStyle: EmberBlobStyle;
  readonly onOpen: () => void;
}) {
  const hasImageIcon = useProjectHasImageIcon(entry.project) && !blobConfig;
  const singleSessionColor =
    entry.activeThreads.length === 1
      ? blobConfig?.color || emberThreadBlobColor(entry.activeThreads[0]!.id, blobStyle)
      : null;
  const projectAurora =
    !hasImageIcon && singleSessionColor
      ? buildSoftAuroraGlow(entry.projectKey, singleSessionColor, entry.hasActiveRoute)
      : null;

  return (
    <button
      type="button"
      onClick={onOpen}
      title={
        entry.activeThreads[0]
          ? `${entry.displayName} — ${entry.activeThreads[0].title} (right-click for options)`
          : `${entry.displayName} — Start new session (right-click for options)`
      }
      style={
        projectAurora
          ? {
              backgroundColor: "var(--card)",
              boxShadow: projectAurora.boxShadow,
            }
          : undefined
      }
      className={cn(
        "relative flex size-20 cursor-pointer items-center justify-center rounded-[22px] transition-all hover:scale-[1.03]",
        !hasImageIcon && "bg-card/85 shadow-xs hover:bg-secondary/90",
        !hasImageIcon && !projectAurora && entry.hasActiveRoute && "ring-2 ring-primary/60",
      )}
    >
      {projectAurora ? (
        <span className="pointer-events-none absolute inset-0 overflow-hidden rounded-[inherit]">
          <span
            aria-hidden="true"
            style={{ background: projectAurora.background }}
            className={cn(
              "absolute inset-0 rounded-[inherit]",
              entry.workingCount > 0 && "ember-aurora-working",
            )}
          />
        </span>
      ) : null}
      <span
        className={cn(
          "relative z-10",
          hasImageIcon ? "block size-full" : "flex items-center justify-center",
        )}
      >
        <ProjectAppIconGlyph
          entry={entry}
          blobConfig={blobConfig}
          blobStyle={blobStyle}
          variant="grid"
          fullBleed={hasImageIcon}
        />
      </span>
      {entry.unreadCount > 0 ? (
        <span
          aria-label={`${entry.unreadCount} unread`}
          className="absolute -top-1 -right-1 z-20 flex h-5 min-w-5 items-center justify-center rounded-full bg-red-500 px-1.5 text-[10.5px] font-semibold leading-none text-white shadow-sm"
        >
          {entry.unreadCount}
        </span>
      ) : entry.workingCount > 0 ? (
        <span className="absolute right-0 bottom-0 z-20 size-3 rounded-full bg-emerald-400 ring-2 ring-sidebar" />
      ) : null}
    </button>
  );
}

function DeviceChip({ label, className }: { readonly label: string; readonly className?: string }) {
  return (
    <span
      title={label}
      className={cn(
        "inline-flex max-w-full items-center truncate rounded-full bg-foreground/10 px-1.5 py-0.5 text-[9px] font-medium leading-none text-sidebar-muted-foreground",
        className,
      )}
    >
      {label}
    </span>
  );
}

export interface EmberProjectAppsRailProps {
  readonly projects: readonly EnvironmentProject[];
  readonly activeThreads: readonly EnvironmentThreadShell[];
  readonly projectDisplayNameByKey: ReadonlyMap<string, string>;
  readonly routeThreadKey: string | null;
  readonly onSelectThread: (threadRef: ScopedThreadRef) => void;
  readonly onNewThread: (projectRef: ScopedProjectRef, prompt?: string) => void;
  readonly onArchiveThread: (threadRef: ScopedThreadRef) => void;
}

function hashSeedForGlow(seed: string): number {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i += 1) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function buildSoftAuroraGlow(
  seed: string,
  color: string,
  isActive: boolean,
): { readonly boxShadow: string; readonly background: string } {
  const h = hashSeedForGlow(seed);
  const a1 = ((h % 360) * Math.PI) / 180;
  const a2 = a1 + 2.15 + ((h >> 8) % 50) / 100;
  const a3 = a2 + 2.0 + ((h >> 16) % 50) / 100;
  const pt = (a: number, r: number) =>
    `${Math.round(50 + Math.cos(a) * r)}% ${Math.round(50 + Math.sin(a) * r)}%`;
  const rim = isActive ? "16%" : "10%";
  const p1 = isActive ? "26%" : "18%";
  const p2 = isActive ? "17%" : "12%";
  const p3 = isActive ? "14%" : "10%";
  return {
    boxShadow: `inset 0 0 14px 4px color-mix(in srgb, ${color} ${rim}, transparent)`,
    background: [
      `radial-gradient(circle at ${pt(a1, 46)}, color-mix(in srgb, ${color} ${p1}, transparent) 0%, transparent 66%)`,
      `radial-gradient(circle at ${pt(a2, 48)}, color-mix(in oklch, oklch(from ${color} l c calc(h - 28)) ${p2}, transparent) 0%, transparent 64%)`,
      `radial-gradient(circle at ${pt(a3, 44)}, color-mix(in oklch, oklch(from ${color} l c calc(h + 32)) ${p3}, transparent) 0%, transparent 62%)`,
    ].join(", "),
  };
}

/** Smooth springy FLIP animation whenever items reorder in a list or 2D grid. */
function useFlipReorder(orderKey: string) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const prevRectsRef = useRef<Map<string, DOMRect>>(new Map());

  useLayoutEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches === true;
    const elements = container.querySelectorAll<HTMLElement>("[data-flip-id]");
    const nextRects = new Map<string, DOMRect>();
    elements.forEach((el) => {
      const id = el.dataset.flipId;
      if (id) nextRects.set(id, el.getBoundingClientRect());
    });

    if (!reduced && prevRectsRef.current.size > 0) {
      elements.forEach((el) => {
        const id = el.dataset.flipId;
        if (!id) return;
        const prev = prevRectsRef.current.get(id);
        const next = nextRects.get(id);
        if (!prev || !next) return;
        const dx = prev.left - next.left;
        const dy = prev.top - next.top;
        if (Math.abs(dx) < 1 && Math.abs(dy) < 1) return;

        // Subtle lift when an app moves upward toward the top of the rail
        const movedUp = dy > 4;
        el.animate(
          [
            {
              transform: `translate3d(${dx}px, ${dy}px, 0) scale(${movedUp ? 1.04 : 0.98})`,
              zIndex: movedUp ? "10" : "1",
            },
            {
              transform: "translate3d(0, 0, 0) scale(1)",
              zIndex: movedUp ? "10" : "1",
            },
          ],
          {
            duration: 380,
            easing: "cubic-bezier(0.22, 1, 0.36, 1)",
          },
        );
      });
    }

    prevRectsRef.current = nextRects;
  }, [orderKey]);

  return containerRef;
}

function isNoProjectBucket(project: EnvironmentProject, displayName: string): boolean {
  const normalized = displayName.trim().toLowerCase();
  if (normalized === "no project" || normalized === "scratch") return true;
  if (project.workspaceRoot.includes("/.t3/scratch") || project.workspaceRoot.includes("\\.t3\\scratch")) {
    return true;
  }
  return false;
}

function buildUpdateIconPrompt(entry: ProjectAppEntry): string {
  const iconTarget = entry.project.faviconPath || "project_icon.png";
  return [
    `I want to update the app icon for ${entry.displayName}.`,
    `Target file: \`${iconTarget}\` (or the project's favicon if it already has one).`,
    "Wait for my next message — I'm about to share details/directions on what to update the image to.",
  ].join("\n\n");
}

export function EmberProjectAppsRail(props: EmberProjectAppsRailProps) {
  const threadLastVisitedAtById = useUiStateStore((state) => state.threadLastVisitedAtById);
  const manualUnreadThreads = useManualUnreadThreads();
  const blobConfigs = useProjectAppBlobConfigs();
  const customNames = useProjectAppCustomNames();
  const blobStyle = useEmberBlobStyle();
  const environments = useEnvironmentIdentities();
  const defaultDeviceId = useDefaultDeviceId();
  const environmentLabelById = useMemo<ReadonlyMap<string, string>>(
    () =>
      new Map(
        environments.map((environment) => [String(environment.environmentId), environment.label]),
      ),
    [environments],
  );
  const deviceChipLabelFor = (environmentId: string): string | null => {
    if (defaultDeviceId === String(environmentId)) return null;
    return environmentLabelById.get(String(environmentId)) ?? String(environmentId);
  };
  const [expandedProjects, setExpandedProjects] = useState<ReadonlySet<string>>(() => new Set());
  const [contextMenu, setContextMenu] = useState<ContextMenuState | null>(null);
  const [renamingKey, setRenamingKey] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState("");

  useEffect(() => {
    if (!contextMenu) return;
    const handleClose = () => setContextMenu(null);
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setContextMenu(null);
    };
    window.addEventListener("pointerdown", handleClose);
    window.addEventListener("keydown", handleKey);
    return () => {
      window.removeEventListener("pointerdown", handleClose);
      window.removeEventListener("keydown", handleKey);
    };
  }, [contextMenu]);

  const { multiActiveProjects, appGridEntries } = useMemo(() => {
    const threadsByProjectKey = new Map<string, EnvironmentThreadShell[]>();
    const knownProjectKeys = new Set<string>();
    const noProjectKeys = new Set<string>();

    for (const project of props.projects) {
      if (project.archivedAt !== null) continue;
      const projectKey = `${project.environmentId}:${project.id}`;
      const displayName = props.projectDisplayNameByKey.get(projectKey) ?? project.title;
      knownProjectKeys.add(projectKey);
      if (isNoProjectBucket(project, displayName)) {
        noProjectKeys.add(projectKey);
      }
    }

    const standaloneThreads: EnvironmentThreadShell[] = [];
    for (const thread of props.activeThreads) {
      if (thread.archivedAt !== null) continue;
      const key = `${thread.environmentId}:${thread.projectId}`;
      if (!knownProjectKeys.has(key) || noProjectKeys.has(key)) {
        standaloneThreads.push(thread);
        continue;
      }
      const list = threadsByProjectKey.get(key);
      if (list) list.push(thread);
      else threadsByProjectKey.set(key, [thread]);
    }

    const projectEntries: ProjectAppEntry[] = [];
    for (const project of props.projects) {
      if (project.archivedAt !== null) continue;
      const projectKey = `${project.environmentId}:${project.id}`;
      if (noProjectKeys.has(projectKey)) continue;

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
        if (hasUnseenCompletion({ ...thread, lastVisitedAt }) || manualUnreadThreads.has(key)) {
          unreadCount += 1;
        }
        const status = resolveThreadListRowStatus({ ...thread, lastVisitedAt });
        if (status === "working" || status === "connecting" || status === "preparing") {
          workingCount += 1;
        }
      }

      const lastUpdatedMs = projectThreads.reduce((max, t) => {
        const ts = Date.parse(resolveThreadActivityTimestamp(t) ?? "") || 0;
        return ts > max ? ts : max;
      }, 0);

      projectEntries.push({
        kind: "project",
        project,
        projectKey,
        displayName:
          customNames[projectKey] ||
          props.projectDisplayNameByKey.get(projectKey) ||
          project.title,
        activeThreads: projectThreads,
        unreadCount,
        workingCount,
        hasActiveRoute,
        lastUpdatedMs,
      });
    }

    const standaloneEntries: StandaloneSessionAppEntry[] = standaloneThreads
      .toSorted((a, b) => {
        const aTime = Date.parse(resolveThreadActivityTimestamp(a) ?? "") || 0;
        const bTime = Date.parse(resolveThreadActivityTimestamp(b) ?? "") || 0;
        return bTime - aTime;
      })
      .map((thread) => {
        const ref = scopeThreadRef(thread.environmentId, thread.id);
        const key = scopedThreadKey(ref);
        const lastVisitedAt = resolveThreadLastVisitedAt(
          thread.lastVisitedAt,
          threadLastVisitedAtById[key],
        );
        const isUnread =
          hasUnseenCompletion({ ...thread, lastVisitedAt }) || manualUnreadThreads.has(key);
        const status = resolveThreadListRowStatus({ ...thread, lastVisitedAt });
        const isWorking =
          status === "working" || status === "connecting" || status === "preparing";
        const lastUpdatedMs = Date.parse(resolveThreadActivityTimestamp(thread) ?? "") || 0;
        const customSessionColor = blobConfigs[thread.id]?.color;
        return {
          kind: "standalone-session",
          key,
          thread,
          displayName: thread.title?.trim() || "Session",
          isUnread,
          isWorking,
          isCurrent: key === props.routeThreadKey,
          sessionColor: customSessionColor || emberThreadBlobColor(thread.id, blobStyle),
          lastUpdatedMs,
        };
      });

    const multi: ProjectAppEntry[] = [];
    const grid: GridAppEntry[] = [...standaloneEntries];
    for (const entry of projectEntries) {
      if (entry.activeThreads.length >= 2) {
        multi.push(entry);
      } else {
        grid.push(entry);
      }
    }

    // Order promoted apps strictly by most recently updated
    multi.sort((a, b) => {
      if (b.lastUpdatedMs !== a.lastUpdatedMs) return b.lastUpdatedMs - a.lastUpdatedMs;
      return a.displayName.localeCompare(b.displayName);
    });

    // Order grid apps strictly by most recently updated (0-session projects fall back to A-Z)
    grid.sort((a, b) => {
      if (b.lastUpdatedMs !== a.lastUpdatedMs) return b.lastUpdatedMs - a.lastUpdatedMs;
      return a.displayName.localeCompare(b.displayName);
    });

    return { multiActiveProjects: multi, appGridEntries: grid };
  }, [
    props.projects,
    props.activeThreads,
    props.projectDisplayNameByKey,
    props.routeThreadKey,
    threadLastVisitedAtById,
    manualUnreadThreads,
    blobConfigs,
    blobStyle,
    customNames,
  ]);

  const handleSelectThreadAndClearUnread = (ref: ScopedThreadRef) => {
    setManualThreadUnread(scopedThreadKey(ref), false);
    props.onSelectThread(ref);
  };

  const handleOpenProjectApp = (entry: ProjectAppEntry) => {
    const first = entry.activeThreads[0];
    if (first) {
      handleSelectThreadAndClearUnread(scopeThreadRef(first.environmentId, first.id));
    } else {
      props.onNewThread(scopeProjectRef(entry.project.environmentId, entry.project.id));
    }
  };

  const handleProjectContextMenu = (entry: ProjectAppEntry, event: MouseEvent) => {
    event.preventDefault();
    event.stopPropagation();
    const x = Math.min(event.clientX, window.innerWidth - 250);
    const y = Math.min(event.clientY, window.innerHeight - 280);
    setContextMenu({ kind: "project", entry, x, y, showBlobPicker: false });
  };

  const handleSessionContextMenu = (
    threadRef: ScopedThreadRef,
    threadKey: string,
    title: string,
    isUnread: boolean,
    event: MouseEvent,
  ) => {
    event.preventDefault();
    event.stopPropagation();
    const x = Math.min(event.clientX, window.innerWidth - 250);
    const y = Math.min(event.clientY, window.innerHeight - 260);
    setContextMenu({
      kind: "session",
      threadRef,
      threadKey,
      threadId: threadRef.threadId,
      title,
      isUnread,
      x,
      y,
      showBlobPicker: false,
    });
  };

  const multiOrderKey = multiActiveProjects.map((e) => e.projectKey).join("|");
  const gridOrderKey = appGridEntries
    .map((e) => (e.kind === "project" ? e.projectKey : e.key))
    .join("|");
  const multiListRef = useFlipReorder(multiOrderKey);
  const appGridRef = useFlipReorder(gridOrderKey);

  return (
    <div
      data-ember-project-apps-rail="true"
      className="flex flex-col gap-3 px-1.5 py-1.5"
    >
      {/* Promoted projects with 2+ active sessions */}
      {multiActiveProjects.length > 0 ? (
        <div ref={multiListRef} className="flex flex-col gap-2.5">
          {multiActiveProjects.map((entry) => {
            const isExpanded = expandedProjects.has(entry.projectKey);
            const visibleThreads = isExpanded
              ? entry.activeThreads
              : entry.activeThreads.slice(0, 3);
            const hiddenCount = entry.activeThreads.length - visibleThreads.length;

            return (
              <div
                key={entry.projectKey}
                data-flip-id={entry.projectKey}
                className="flex flex-col gap-1 rounded-2xl bg-card/55 p-2"
                onContextMenu={(event) => handleProjectContextMenu(entry, event)}
              >
                {/* Project App Header */}
                <div className="group/appheader flex items-center gap-2.5 px-0.5">
                  <ProjectHeaderAppIconButton
                    entry={entry}
                    blobConfig={blobConfigs[entry.projectKey]}
                    blobStyle={blobStyle}
                    onOpen={() => handleOpenProjectApp(entry)}
                  />

                  {renamingKey === entry.projectKey ? (
                    <input
                      autoFocus
                      value={renameDraft}
                      onChange={(e) => setRenameDraft(e.target.value)}
                      onBlur={() => {
                        setProjectAppCustomName(entry.projectKey, renameDraft);
                        setRenamingKey(null);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          setProjectAppCustomName(entry.projectKey, renameDraft);
                          setRenamingKey(null);
                        } else if (e.key === "Escape") {
                          setRenamingKey(null);
                        }
                      }}
                      className="min-w-0 flex-1 rounded-md bg-background px-1.5 py-0.5 text-[12px] font-medium text-foreground outline-none ring-1 ring-primary/60"
                    />
                  ) : (
                    <button
                      type="button"
                      onClick={() => handleOpenProjectApp(entry)}
                      className="min-w-0 flex-1 cursor-pointer text-left"
                    >
                      <div className="truncate text-[12.5px] font-semibold text-sidebar-foreground">
                        {entry.displayName}
                      </div>
                      <div className="flex min-w-0 items-center gap-1.5 text-[10.5px] text-sidebar-muted-foreground">
                        <span className="truncate">
                          {entry.activeThreads.length} active
                          {entry.workingCount > 0 ? ` · ${entry.workingCount} running` : ""}
                        </span>
                        {(() => {
                          const deviceLabel = deviceChipLabelFor(entry.project.environmentId);
                          return deviceLabel ? (
                            <DeviceChip label={deviceLabel} className="max-w-20 shrink-0" />
                          ) : null;
                        })()}
                      </div>
                    </button>
                  )}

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

                {/* Compact active session lines (tinted with per-session color, hover archive) */}
                <div className="mt-0.5 flex flex-col gap-0.5">
                  {visibleThreads.map((thread) => {
                    const ref = scopeThreadRef(thread.environmentId, thread.id);
                    const key = scopedThreadKey(ref);
                    const isCurrent = key === props.routeThreadKey;
                    const lastVisitedAt = resolveThreadLastVisitedAt(
                      thread.lastVisitedAt,
                      threadLastVisitedAtById[key],
                    );
                    const isUnread =
                      hasUnseenCompletion({ ...thread, lastVisitedAt }) ||
                      manualUnreadThreads.has(key);
                    const status = resolveThreadListRowStatus({ ...thread, lastVisitedAt });
                    const isWorking =
                      status === "working" || status === "connecting" || status === "preparing";
                    const needsAttention =
                      status === "approval" ||
                      status === "input" ||
                      status === "action" ||
                      status === "request";
                    const sessionColor =
                      blobConfigs[entry.projectKey]?.color ||
                      emberThreadBlobColor(thread.id, blobStyle);

                    return (
                      <div
                        key={key}
                        onContextMenu={(event) =>
                          handleSessionContextMenu(ref, key, thread.title, isUnread, event)
                        }
                        className={cn(
                          "group/sessionrow flex h-7 w-full items-center gap-1 rounded-lg pr-1 transition-colors",
                          isCurrent
                            ? "bg-secondary/90 font-medium text-foreground"
                            : "text-sidebar-foreground/85 hover:bg-sidebar-row-hover hover:text-sidebar-foreground",
                        )}
                      >
                        <button
                          type="button"
                          onClick={() => handleSelectThreadAndClearUnread(ref)}
                          className="flex h-full min-w-0 flex-1 cursor-pointer items-center gap-2 pl-2 text-left text-[12px]"
                        >
                          <span
                            className={cn(
                              "size-2 shrink-0 rounded-full border-[1.5px]",
                              isWorking && "animate-pulse",
                            )}
                            style={{
                              borderColor: needsAttention ? "#fbbf24" : sessionColor,
                              backgroundColor: isUnread
                                ? needsAttention
                                  ? "#fbbf24"
                                  : sessionColor
                                : "transparent",
                            }}
                          />
                          <span className="min-w-0 flex-1 truncate">{thread.title}</span>
                        </button>

                        <span className="shrink-0 pr-1 text-[10.5px] tabular-nums text-sidebar-muted-foreground/80 group-hover/sessionrow:hidden">
                          <RelativeTimeLabel
                            timestamp={resolveThreadActivityTimestamp(thread)}
                          />
                        </span>

                        <button
                          type="button"
                          onClick={(event) => {
                            event.stopPropagation();
                            props.onArchiveThread(ref);
                          }}
                          title="Archive session"
                          aria-label={`Archive ${thread.title}`}
                          className="hidden size-5 shrink-0 cursor-pointer items-center justify-center rounded-md text-sidebar-muted-foreground transition-colors hover:bg-foreground/10 hover:text-foreground group-hover/sessionrow:inline-flex"
                        >
                          <ArchiveIcon className="size-3" />
                        </button>
                      </div>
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

      {/* App Launcher Grid for all other projects + standalone no-project sessions */}
      {appGridEntries.length > 0 ? (
        <div ref={appGridRef} className="grid grid-cols-2 gap-x-2.5 gap-y-3.5 pt-1">
          {appGridEntries.map((entry) => {
            if (entry.kind === "standalone-session") {
              const ref = scopeThreadRef(entry.thread.environmentId, entry.thread.id);
              const aurora = buildSoftAuroraGlow(entry.key, entry.sessionColor, entry.isCurrent);
              return (
                <div
                  key={entry.key}
                  data-flip-id={entry.key}
                  onContextMenu={(event) =>
                    handleSessionContextMenu(ref, entry.key, entry.displayName, entry.isUnread, event)
                  }
                  className="group/apptile relative flex flex-col items-center gap-1.5"
                >
                  <button
                    type="button"
                    onClick={() => handleSelectThreadAndClearUnread(ref)}
                    title={entry.displayName}
                    style={{
                      backgroundColor: "var(--card)",
                      boxShadow: aurora.boxShadow,
                    }}
                    className="relative flex size-20 cursor-pointer items-center justify-center rounded-[22px] transition-transform hover:scale-[1.03]"
                  >
                    <span className="pointer-events-none absolute inset-0 overflow-hidden rounded-[inherit]">
                      <span
                        aria-hidden="true"
                        style={{ background: aurora.background }}
                        className={cn(
                          "absolute inset-0 rounded-[inherit]",
                          entry.isWorking && "ember-aurora-working",
                        )}
                      />
                    </span>
                    <span className="relative z-10 flex items-center justify-center">
                      {(() => {
                        const cfg = blobConfigs[entry.thread.id];
                        if (blobStyle === "none" && !cfg) {
                          return (
                            <MessageSquareIcon
                              className="size-8"
                              style={{ color: entry.sessionColor }}
                            />
                          );
                        }
                        if (cfg) {
                          const seed =
                            cfg.seedIndex === 0
                              ? entry.thread.id
                              : `${entry.thread.id}:${cfg.seedIndex}`;
                          const base = seedIdentity(seed);
                          const validHex =
                            cfg.color && /^#[0-9a-f]{6}$/i.test(cfg.color)
                              ? cfg.color
                              : undefined;
                          const identity = validHex ? { ...base, color: validHex } : base;
                          return (
                            <Blob
                              style={cfg.style}
                              seed={seed}
                              identity={identity}
                              size={54}
                              mood={entry.isWorking ? "thinking" : "idle"}
                            />
                          );
                        }
                        return (
                          <EmberThreadBlob
                            seed={entry.thread.id}
                            size={54}
                            mood={entry.isWorking ? "thinking" : "idle"}
                          />
                        );
                      })()}
                    </span>
                    {entry.isUnread ? (
                      <span
                        aria-label="Unread"
                        className="absolute -top-1 -right-1 z-20 flex h-5 min-w-5 items-center justify-center rounded-full bg-red-500 px-1.5 text-[10.5px] font-semibold leading-none text-white shadow-sm"
                      >
                        1
                      </span>
                    ) : entry.isWorking ? (
                      <span className="absolute right-0 bottom-0 z-20 size-3 rounded-full bg-emerald-400 ring-2 ring-sidebar" />
                    ) : null}
                  </button>

                  {/* Quick archive button on hover (top-left so it never overlaps top-right unread badge) */}
                  <button
                    type="button"
                    onClick={(event) => {
                      event.stopPropagation();
                      props.onArchiveThread(ref);
                    }}
                    title={`Archive ${entry.displayName}`}
                    aria-label={`Archive ${entry.displayName}`}
                    className="absolute -top-1 left-2 z-20 inline-flex size-5.5 cursor-pointer items-center justify-center rounded-full bg-secondary text-foreground opacity-0 shadow-xs transition-all hover:bg-red-500 hover:text-white group-hover/apptile:opacity-100"
                  >
                    <ArchiveIcon className="size-3" />
                  </button>

                  <span className="w-full truncate px-1 text-center text-[11px] leading-tight text-sidebar-foreground/85">
                    {entry.displayName}
                  </span>
                  {(() => {
                    const deviceLabel = deviceChipLabelFor(entry.thread.environmentId);
                    return deviceLabel ? <DeviceChip label={deviceLabel} className="max-w-full" /> : null;
                  })()}
                </div>
              );
            }

            return (
              <div
                key={entry.projectKey}
                data-flip-id={entry.projectKey}
                onContextMenu={(event) => handleProjectContextMenu(entry, event)}
                className="group/apptile relative flex flex-col items-center gap-1.5"
              >
                <ProjectGridAppIconButton
                  entry={entry}
                  blobConfig={blobConfigs[entry.projectKey]}
                  blobStyle={blobStyle}
                  onOpen={() => handleOpenProjectApp(entry)}
                />

                {/* Quick + button on hover (top-left so it never overlaps unread/running badges) */}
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
                  className="absolute -top-1 left-2 z-20 inline-flex size-5.5 cursor-pointer items-center justify-center rounded-full bg-secondary text-foreground opacity-0 shadow-xs transition-opacity hover:bg-primary hover:text-primary-foreground group-hover/apptile:opacity-100"
                >
                  <PlusIcon className="size-3" />
                </button>

                {renamingKey === entry.projectKey ? (
                  <input
                    autoFocus
                    value={renameDraft}
                    onChange={(e) => setRenameDraft(e.target.value)}
                    onBlur={() => {
                      setProjectAppCustomName(entry.projectKey, renameDraft);
                      setRenamingKey(null);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        setProjectAppCustomName(entry.projectKey, renameDraft);
                        setRenamingKey(null);
                      } else if (e.key === "Escape") {
                        setRenamingKey(null);
                      }
                    }}
                    className="w-full rounded bg-background px-1 py-0.5 text-center text-[11px] text-foreground outline-none ring-1 ring-primary/60"
                  />
                ) : (
                  <span className="w-full truncate px-1 text-center text-[11px] leading-tight text-sidebar-foreground/85">
                    {entry.displayName}
                  </span>
                )}
                {(() => {
                  const deviceLabel = deviceChipLabelFor(entry.project.environmentId);
                  return deviceLabel ? <DeviceChip label={deviceLabel} className="max-w-full" /> : null;
                })()}
              </div>
            );
          })}
        </div>
      ) : null}

      {/* Right-click context menu portaled to document.body so the sidebar never clips it */}
      {contextMenu && contextMenu.kind === "session" && typeof document !== "undefined"
        ? createPortal(
        <div
          role="menu"
          onPointerDown={(event) => event.stopPropagation()}
          style={{ left: contextMenu.x, top: contextMenu.y }}
          className="fixed z-[9999] flex w-48 flex-col gap-0.5 rounded-xl bg-popover p-1.5 text-xs text-popover-foreground shadow-xl ring-1 ring-foreground/10"
        >
          <div className="truncate px-2 py-1 text-[10.5px] font-semibold text-muted-foreground">
            {contextMenu.title}
          </div>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setManualThreadUnread(contextMenu.threadKey, !contextMenu.isUnread);
              setContextMenu(null);
            }}
            className="flex w-full cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5 text-left transition-colors hover:bg-secondary"
          >
            {contextMenu.isUnread ? (
              <MailOpenIcon className="size-3.5 text-muted-foreground" />
            ) : (
              <MailIcon className="size-3.5 text-muted-foreground" />
            )}
            <span>{contextMenu.isUnread ? "Mark as read" : "Mark as unread"}</span>
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              const { threadId } = contextMenu;
              if (!blobConfigs[threadId]) {
                setProjectAppBlobConfig(threadId, {
                  style: blobStyle === "none" ? "mosaic" : blobStyle,
                  color: "",
                  seedIndex: 0,
                });
              }
              setContextMenu({
                ...contextMenu,
                showBlobPicker: !contextMenu.showBlobPicker,
              });
            }}
            className="flex w-full cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5 text-left transition-colors hover:bg-secondary"
          >
            <SparklesIcon className="size-3.5 text-muted-foreground" />
            <span>Customize blob &amp; color…</span>
          </button>

          {contextMenu.showBlobPicker ? (() => {
            const targetKey = contextMenu.threadId;
            const current: ProjectAppBlobConfig = blobConfigs[targetKey] ?? {
              style: blobStyle === "none" ? "mosaic" : blobStyle,
              color: "",
              seedIndex: 0,
            };
            const update = (patch: Partial<ProjectAppBlobConfig>) =>
              setProjectAppBlobConfig(targetKey, { ...current, ...patch });
            return (
              <div className="my-1 flex flex-col gap-2 rounded-lg bg-background/70 p-2">
                <div className="flex items-center gap-1">
                  {APP_BLOB_STYLES.map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => update({ style: s })}
                      className={cn(
                        "flex-1 cursor-pointer rounded px-1 py-0.5 text-[10px] capitalize transition-colors",
                        current.style === s
                          ? "bg-primary/20 font-medium text-foreground"
                          : "bg-secondary/60 text-muted-foreground hover:text-foreground",
                      )}
                    >
                      {s}
                    </button>
                  ))}
                </div>
                <div className="flex flex-wrap items-center gap-1">
                  {IDENTITY_COLORS.slice(0, 12).map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      onClick={() => update({ color: hex })}
                      style={{ backgroundColor: hex }}
                      className={cn(
                        "size-3.5 cursor-pointer rounded-full transition-transform hover:scale-110",
                        current.color === hex &&
                          "ring-2 ring-foreground ring-offset-1 ring-offset-background",
                      )}
                    />
                  ))}
                  <label
                    title="Custom color"
                    className="inline-flex size-3.5 cursor-pointer items-center justify-center rounded-full bg-secondary text-[9px] text-foreground"
                  >
                    +
                    <input
                      type="color"
                      value={current.color || "#fc6b33"}
                      onChange={(e) => update({ color: e.target.value })}
                      className="sr-only"
                    />
                  </label>
                </div>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => update({ seedIndex: current.seedIndex + 1 })}
                    className="inline-flex flex-1 cursor-pointer items-center justify-center gap-1 rounded bg-secondary/70 px-1.5 py-1 text-[10px] text-foreground hover:bg-secondary"
                  >
                    <ShuffleIcon className="size-2.5" />
                    <span>Shuffle shape</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setProjectAppBlobConfig(targetKey, null);
                      setContextMenu(null);
                    }}
                    className="cursor-pointer rounded bg-secondary/50 px-1.5 py-1 text-[10px] text-muted-foreground hover:bg-secondary hover:text-foreground"
                  >
                    Reset
                  </button>
                </div>
              </div>
            );
          })() : null}

          <button
            type="button"
            role="menuitem"
            onClick={() => {
              const { threadRef } = contextMenu;
              setContextMenu(null);
              props.onArchiveThread(threadRef);
            }}
            className="flex w-full cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5 text-left transition-colors hover:bg-secondary"
          >
            <ArchiveIcon className="size-3.5 text-muted-foreground" />
            <span>Archive session</span>
          </button>
        </div>,
        document.body,
      ) : null}

      {contextMenu && contextMenu.kind === "project" && typeof document !== "undefined"
        ? createPortal(
        <div
          role="menu"
          onPointerDown={(event) => event.stopPropagation()}
          style={{ left: contextMenu.x, top: contextMenu.y }}
          className="fixed z-[9999] flex w-52 flex-col gap-0.5 rounded-xl bg-popover p-1.5 text-xs text-popover-foreground shadow-xl ring-1 ring-foreground/10"
        >
          <div className="truncate px-2 py-1 text-[10.5px] font-semibold text-muted-foreground">
            {contextMenu.entry.displayName}
          </div>
          {contextMenu.entry.activeThreads.length > 0 ? (
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                const { entry } = contextMenu;
                if (entry.unreadCount > 0) {
                  for (const t of entry.activeThreads) {
                    setManualThreadUnread(
                      scopedThreadKey(scopeThreadRef(t.environmentId, t.id)),
                      false,
                    );
                  }
                } else {
                  const first = entry.activeThreads[0]!;
                  setManualThreadUnread(
                    scopedThreadKey(scopeThreadRef(first.environmentId, first.id)),
                    true,
                  );
                }
                setContextMenu(null);
              }}
              className="flex w-full cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5 text-left transition-colors hover:bg-secondary"
            >
              {contextMenu.entry.unreadCount > 0 ? (
                <MailOpenIcon className="size-3.5 text-muted-foreground" />
              ) : (
                <MailIcon className="size-3.5 text-muted-foreground" />
              )}
              <span>
                {contextMenu.entry.unreadCount > 0 ? "Mark as read" : "Mark as unread"}
              </span>
            </button>
          ) : null}
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              const { entry } = contextMenu;
              setContextMenu(null);
              setRenamingKey(entry.projectKey);
              setRenameDraft(entry.displayName);
            }}
            className="flex w-full cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5 text-left transition-colors hover:bg-secondary"
          >
            <PencilIcon className="size-3.5 text-muted-foreground" />
            <span>Rename app</span>
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              const { entry } = contextMenu;
              setContextMenu(null);
              props.onNewThread(
                scopeProjectRef(entry.project.environmentId, entry.project.id),
                buildUpdateIconPrompt(entry),
              );
            }}
            className="flex w-full cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5 text-left transition-colors hover:bg-secondary"
          >
            <ImageIcon className="size-3.5 text-muted-foreground" />
            <span>Update icon</span>
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              const { entry } = contextMenu;
              const existing = blobConfigs[entry.projectKey];
              if (!existing) {
                setProjectAppBlobConfig(entry.projectKey, {
                  style: blobStyle === "none" ? "mosaic" : blobStyle,
                  color: "",
                  seedIndex: 0,
                });
              }
              setContextMenu({ ...contextMenu, showBlobPicker: !contextMenu.showBlobPicker });
            }}
            className="flex w-full cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5 text-left transition-colors hover:bg-secondary"
          >
            <SparklesIcon className="size-3.5 text-muted-foreground" />
            <span>
              {blobConfigs[contextMenu.entry.projectKey] ? "Customize blob icon…" : "Use blob icon…"}
            </span>
          </button>
          {blobConfigs[contextMenu.entry.projectKey] ? (
            <ProjectDefaultIconMenuItem
              entry={contextMenu.entry}
              onChoose={() => {
                setProjectAppBlobConfig(contextMenu.entry.projectKey, null);
                setContextMenu(null);
              }}
            />
          ) : null}

          {contextMenu.showBlobPicker ? (() => {
            const projectKey = contextMenu.entry.projectKey;
            const current: ProjectAppBlobConfig = blobConfigs[projectKey] ?? {
              style: blobStyle === "none" ? "mosaic" : blobStyle,
              color: IDENTITY_COLORS[2] ?? "#fc6b33",
              seedIndex: 0,
            };
            const update = (patch: Partial<ProjectAppBlobConfig>) =>
              setProjectAppBlobConfig(projectKey, { ...current, ...patch });
            return (
              <div className="my-1 flex flex-col gap-2 rounded-lg bg-background/70 p-2">
                <div className="flex items-center gap-1">
                  {APP_BLOB_STYLES.map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => update({ style: s })}
                      className={cn(
                        "flex-1 cursor-pointer rounded px-1 py-0.5 text-[10px] capitalize transition-colors",
                        current.style === s
                          ? "bg-primary/20 font-medium text-foreground"
                          : "bg-secondary/60 text-muted-foreground hover:text-foreground",
                      )}
                    >
                      {s}
                    </button>
                  ))}
                </div>
                <div className="flex flex-wrap items-center gap-1">
                  {IDENTITY_COLORS.slice(0, 12).map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      onClick={() => update({ color: hex })}
                      style={{ backgroundColor: hex }}
                      className={cn(
                        "size-3.5 cursor-pointer rounded-full transition-transform hover:scale-110",
                        current.color === hex && "ring-2 ring-foreground ring-offset-1 ring-offset-background",
                      )}
                    />
                  ))}
                  <label
                    title="Custom color"
                    className="inline-flex size-3.5 cursor-pointer items-center justify-center rounded-full bg-secondary text-[9px] text-foreground"
                  >
                    +
                    <input
                      type="color"
                      value={current.color || "#fc6b33"}
                      onChange={(e) => update({ color: e.target.value })}
                      className="sr-only"
                    />
                  </label>
                </div>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => update({ seedIndex: current.seedIndex + 1 })}
                    className="inline-flex flex-1 cursor-pointer items-center justify-center gap-1 rounded bg-secondary/70 px-1.5 py-1 text-[10px] text-foreground hover:bg-secondary"
                  >
                    <ShuffleIcon className="size-2.5" />
                    <span>Shuffle shape</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setProjectAppBlobConfig(projectKey, null);
                      setContextMenu(null);
                    }}
                    className="cursor-pointer rounded bg-secondary/50 px-1.5 py-1 text-[10px] text-muted-foreground hover:bg-secondary hover:text-foreground"
                  >
                    Reset
                  </button>
                </div>
              </div>
            );
          })() : null}
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              const { entry } = contextMenu;
              setContextMenu(null);
              props.onNewThread(
                scopeProjectRef(entry.project.environmentId, entry.project.id),
              );
            }}
            className="flex w-full cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5 text-left transition-colors hover:bg-secondary"
          >
            <PlusIcon className="size-3.5 text-muted-foreground" />
            <span>New session</span>
          </button>
        </div>,
        document.body,
      ) : null}
    </div>
  );
}
