#!/bin/sh
# Installs felis for Mac from the latest GitHub release (D-199). Downloaded by
# curl, the app carries no quarantine mark: it opens without the first-launch
# step in System Settings. Usage: curl -fsSL https://<your-felis>/mac | sh
set -eu
[ "$(uname -s)" = Darwin ] || { echo "felis for Mac needs macOS." >&2; exit 1; }
case "$(uname -m)" in
  arm64) arch=arm64 ;;
  x86_64) arch=x64 ;;
  *) echo "Unsupported Mac: $(uname -m)." >&2; exit 1 ;;
esac
url="https://github.com/thx-42/felis/releases/latest/download/felis-mac-$arch.zip"
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT
echo "Downloading felis for Mac ($arch)…"
curl -fL --progress-bar -o "$tmp/felis.zip" "$url"
ditto -x -k "$tmp/felis.zip" "$tmp/app"
target=/Applications
[ -w "$target" ] || { target="$HOME/Applications"; mkdir -p "$target"; }
rm -rf "$target/felis.app"
ditto "$tmp/app/felis.app" "$target/felis.app"
echo "felis is in $target. Opening it…"
open "$target/felis.app"
