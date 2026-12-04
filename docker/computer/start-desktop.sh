#!/usr/bin/env bash
# Start the X11 desktop exposed over VNC. Runs as the unprivileged agent user.
set -eu

export DISPLAY=:1

xvfb_pid=""
openbox_pid=""
openbox_loop_pid=""
vnc_pid=""

# Stop children in reverse startup order, then reap them.
cleanup() {
  trap - TERM INT EXIT

  for pid in "$vnc_pid" "$openbox_loop_pid" "$xvfb_pid"; do
    if [ -n "$pid" ]; then
      kill -TERM "$pid" 2>/dev/null || true
    fi
  done

  for pid in "$vnc_pid" "$openbox_loop_pid" "$xvfb_pid"; do
    if [ -n "$pid" ]; then
      wait "$pid" 2>/dev/null || true
    fi
  done
}

on_signal() {
  cleanup
  exit 0
}

trap on_signal TERM INT
trap cleanup EXIT

# -ac allows the local VNC client to reach the display without Xauthority.
Xvfb :1 -screen 0 1280x800x24 -nolisten tcp -ac &
xvfb_pid=$!

# Wait for the display to answer, up to 20 seconds, before starting clients.
attempt=0
until xdpyinfo -display :1 >/dev/null 2>&1; do
  attempt=$((attempt + 1))
  if [ "$attempt" -ge 100 ]; then
    echo "Xvfb did not answer on display :1 after 20 seconds" >&2
    exit 1
  fi
  sleep 0.2
done

hsetroot -fill /usr/share/chagent/wallpaper.png

# Restart openbox whenever it exits; the subshell stops its child on SIGTERM.
(
  trap 'kill "${openbox_pid:-}" 2>/dev/null || true; exit 0' TERM INT
  while :; do
    openbox &
    openbox_pid=$!
    wait "$openbox_pid" || true
    sleep 0.5
  done
) &
openbox_loop_pid=$!

# The dock: launchers, open windows, clock.
tint2 &

# A terminal to start with; the desktop's right-click menu opens the others.
lxterminal --working-directory="$HOME" --geometry=110x32 &

x11vnc -display :1 -rfbport 5900 -forever -shared -nopw -noxdamage &
vnc_pid=$!

# Stay in the foreground: the container lives as long as the VNC server does.
wait "$vnc_pid"
