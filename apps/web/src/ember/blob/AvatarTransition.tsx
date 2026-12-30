// @ts-nocheck
import type * as React from "react";

export const AvatarTransitionContext = { Provider: ({ children }: { children: React.ReactNode }) => children };

export default function AvatarTransition({
  children,
}: {
  seed: string;
  children: React.ReactNode;
}) {
  return children;
}
