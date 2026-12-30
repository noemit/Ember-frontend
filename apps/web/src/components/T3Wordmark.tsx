import type { SVGProps } from "react";
import { EmberThreadBlob } from "../ember/EmberThreadBlob";

export function T3Wordmark(props: SVGProps<SVGSVGElement>) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 font-semibold tracking-tight text-foreground ${props.className ?? ""}`}
      aria-label="Ember"
    >
      <EmberThreadBlob seed="ember-brand-wordmark" size={18} interactive={false} />
      <span className="text-[14px] leading-none">Ember</span>
    </span>
  );
}
