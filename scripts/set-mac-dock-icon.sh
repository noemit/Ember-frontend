#!/usr/bin/env bash
# Swaps the macOS Dock icon on /Applications/T3 Code.app to the Ember icon.
# Re-run this script if T3 Code auto-updates its .app bundle.
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ICON_PNG="${1:-$SCRIPT_DIR/../assets/ember/ember-icon.png}"
APP_PATH="${2:-/Applications/T3 Code.app}"

if [[ ! -f "$ICON_PNG" ]]; then
  echo "Icon not found: $ICON_PNG" >&2
  exit 1
fi
if [[ ! -d "$APP_PATH" ]]; then
  echo "App bundle not found: $APP_PATH" >&2
  exit 1
fi

osascript - "$ICON_PNG" "$APP_PATH" <<'APPLESCRIPT'
use framework "AppKit"
on run argv
  set iconPath to item 1 of argv
  set appPath to item 2 of argv
  set img to current application's NSImage's alloc()'s initWithContentsOfFile:iconPath
  set ws to current application's NSWorkspace's sharedWorkspace()
  ws's setIcon:img forFile:appPath options:0
end run
APPLESCRIPT

killall Dock || true
echo "✓ Updated Dock icon on $APP_PATH"
