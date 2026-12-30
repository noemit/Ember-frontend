export type BlobStyle = "buddy" | "crystal" | "mosaic" | "lava" | "scribble";
export type BlobSize = "sm" | "md" | "lg";
export type BallState = "idle" | "busy" | "unread" | "error" | "question";
export type BallMood =
  | "idle"
  | "busy"
  | "thinking"
  | "unread"
  | "error"
  | "question"
  | "waiting"
  | "offline";

export interface AvatarIdentity {
  colorSeed: string;
  shapeSeed: string;
  motionSeed: string;
  style?: BlobStyle;
  color?: string;
  colorIndex?: number;
  shapeName?: string;
  projectKey?: string;
}

export type AvatarAssignment = AvatarIdentity;
export type AvatarOverride = Partial<AvatarIdentity>;

export interface Project {
  id?: string;
  directory?: string;
  worktree?: string;
  name?: string;
}

export interface Session {
  id: string;
  instanceId?: string;
  directory?: string;
  parentID?: string;
  title?: string;
}

export interface ChatMessage {
  id?: string;
  role?: string;
  parts?: Array<{ type?: string; state?: string; tool?: string; text?: string }>;
}

export function sessionKey(session: { id: string; instanceId?: string }): string {
  return session.instanceId ? `${session.instanceId}:${session.id}` : session.id;
}
