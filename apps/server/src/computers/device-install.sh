#!/bin/sh
# Installs chagent-node on this computer and pairs it with chagent (D-174).
# Usage: curl -fsSL __SERVER__/spawner/install.sh | sh -s -- <code>
set -eu

SERVER='__SERVER__'
NODE_VERSION='__NODE_VERSION__'
PTY_VERSION='__PTY_VERSION__'
CODE="${1:-}"
if [ -z "$CODE" ]; then
  echo "Missing code. Open Settings > Machines > Add this computer in chagent and copy the command." >&2
  exit 2
fi

os=$(uname -s)
machine=$(uname -m)
case "$os-$machine" in
  Darwin-arm64) file="node-v$NODE_VERSION-darwin-arm64.tar.gz"; sha='__SHA_DARWIN_ARM64__' ;;
  Darwin-x86_64) file="node-v$NODE_VERSION-darwin-x64.tar.gz"; sha='__SHA_DARWIN_X64__' ;;
  Linux-x86_64) file="node-v$NODE_VERSION-linux-x64.tar.xz"; sha='__SHA_LINUX_X64__' ;;
  Linux-aarch64 | Linux-arm64) file="node-v$NODE_VERSION-linux-arm64.tar.xz"; sha='__SHA_LINUX_ARM64__' ;;
  *) echo "chagent-node does not support $os on $machine yet." >&2; exit 1 ;;
esac

sha256_of() {
  if command -v sha256sum >/dev/null 2>&1; then sha256sum "$1" | cut -d' ' -f1
  else shasum -a 256 "$1" | cut -d' ' -f1; fi
}

dir="$HOME/.chagent-node"
mkdir -p "$dir/tmp" "$dir/node"
chmod 700 "$dir"

if [ "$("$dir/node/bin/node" --version 2>/dev/null || true)" != "v$NODE_VERSION" ]; then
  echo "Downloading Node $NODE_VERSION…"
  curl -fsSL -o "$dir/tmp/$file" "https://nodejs.org/dist/v$NODE_VERSION/$file"
  if [ "$(sha256_of "$dir/tmp/$file")" != "$sha" ]; then
    echo "The Node download does not match its official checksum: nothing was installed." >&2
    rm -rf "$dir/tmp"
    exit 1
  fi
  rm -rf "$dir/node"
  mkdir -p "$dir/node"
  tar -xf "$dir/tmp/$file" -C "$dir/node" --strip-components=1
fi
rm -rf "$dir/tmp"
PATH="$dir/node/bin:$PATH"
export PATH

echo "Downloading chagent-node…"
curl -fsSL -o "$dir/chagent-node.mjs" "$SERVER/spawner/chagent-node.mjs"
[ -f "$dir/package.json" ] || echo '{"private":true}' > "$dir/package.json"
(cd "$dir" && npm install --no-audit --no-fund --silent "@lydell/node-pty@$PTY_VERSION")

node "$dir/chagent-node.mjs" pair "$CODE" --server "$SERVER"

case "$os" in
  Darwin)
    plist="$HOME/Library/LaunchAgents/dev.chagent.node.plist"
    mkdir -p "$HOME/Library/LaunchAgents"
    cat > "$plist" <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
<key>Label</key><string>dev.chagent.node</string>
<key>ProgramArguments</key><array><string>$dir/node/bin/node</string><string>$dir/chagent-node.mjs</string></array>
<key>RunAtLoad</key><true/><key>KeepAlive</key><true/>
<key>StandardOutPath</key><string>$dir/chagent-node.log</string>
<key>StandardErrorPath</key><string>$dir/chagent-node.log</string>
</dict></plist>
PLIST
    launchctl bootout "gui/$(id -u)" "$plist" >/dev/null 2>&1 || true
    launchctl bootstrap "gui/$(id -u)" "$plist"
    ;;
  Linux)
    unit="$HOME/.config/systemd/user/chagent-node.service"
    mkdir -p "$HOME/.config/systemd/user"
    cat > "$unit" <<UNIT
[Unit]
Description=chagent-node
After=network-online.target

[Service]
ExecStart=$dir/node/bin/node $dir/chagent-node.mjs
Restart=always
RestartSec=5

[Install]
WantedBy=default.target
UNIT
    systemctl --user daemon-reload
    systemctl --user enable --now chagent-node
    loginctl enable-linger "$USER" >/dev/null 2>&1 || true
    ;;
esac
echo "Done. This computer now appears in chagent under Settings > Machines."
