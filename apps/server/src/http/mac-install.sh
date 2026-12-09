#!/bin/sh
# Installs chagent for Mac from the latest GitHub release (D-199). Downloaded by
# curl, the app carries no quarantine mark: it opens without the first-launch
# step in System Settings. Usage: curl -fsSL https://<your-chagent>/mac | sh
set -eu
[ "$(uname -s)" = Darwin ] || { echo "chagent for Mac needs macOS." >&2; exit 1; }
case "$(uname -m)" in
  arm64) arch=arm64 ;;
  x86_64) arch=x64 ;;
  *) echo "Unsupported Mac: $(uname -m)." >&2; exit 1 ;;
esac
url="https://github.com/thx-42/chagent/releases/latest/download/chagent-mac-$arch.zip"
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT
echo "Downloading chagent for Mac ($arch)…"
curl -fL --progress-bar -o "$tmp/chagent.zip" "$url"
ditto -x -k "$tmp/chagent.zip" "$tmp/app"
target=/Applications
[ -w "$target" ] || { target="$HOME/Applications"; mkdir -p "$target"; }
rm -rf "$target/chagent.app"
ditto "$tmp/app/chagent.app" "$target/chagent.app"
echo "chagent is in $target. Opening it…"
open "$target/chagent.app"
