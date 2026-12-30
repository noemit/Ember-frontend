import { EmberThreadBlob } from "../ember/EmberThreadBlob";

export function T3AppIcon(props: { readonly className?: string }) {
  return (
    <EmberThreadBlob
      seed="ember-app-icon"
      size={22}
      interactive={false}
      {...(props.className ? { className: props.className } : {})}
    />
  );
}
