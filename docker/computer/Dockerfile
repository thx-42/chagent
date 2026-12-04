# syntax=docker/dockerfile:1

# Build context is this directory:
#   docker build -t chagent-computer docker/computer
FROM debian:13-slim

# Desktop packages for the agent computer. The apt lists are removed in the
# same layer so they never reach the final image.
RUN apt-get update \
 && apt-get install --no-install-recommends -y \
      bash \
      ca-certificates \
      chromium \
      curl \
      fonts-dejavu-core \
      fonts-liberation \
      fonts-noto-color-emoji \
      git \
      hsetroot \
      less \
      lxterminal \
      openbox \
      pcmanfm \
      procps \
      python3 \
      tini \
      unzip \
      x11-utils \
      x11vnc \
      xvfb \
 && rm -rf /var/lib/apt/lists/*

# Unprivileged desktop user (no sudo) with a persistent home volume.
RUN groupadd --gid 1000 agent \
 && useradd --uid 1000 --gid agent --create-home --home-dir /home/agent \
      --shell /bin/bash agent \
 && mkdir -p /tmp/.X11-unix \
 && chmod 1777 /tmp/.X11-unix

COPY --chmod=755 start-desktop.sh /usr/local/bin/start-desktop.sh
# System-wide, so a fresh or reset home volume still gets the menu.
COPY openbox-menu.xml /etc/xdg/openbox/menu.xml

ENV DISPLAY=:1 \
    HOME=/home/agent

USER agent
WORKDIR /home/agent

EXPOSE 5900
VOLUME ["/home/agent"]

# The VNC server listens on 5900 once the desktop is up. /dev/tcp is a bash
# builtin, so the check needs no extra package.
HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD ["bash", "-c", "exec 3<>/dev/tcp/127.0.0.1/5900"]

ENTRYPOINT ["tini", "--", "/usr/local/bin/start-desktop.sh"]
