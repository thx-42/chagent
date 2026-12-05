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
      nodejs \
      npm \
      openbox \
      pcmanfm \
      procps \
      python3 \
      tint2 \
      tini \
      unzip \
      x11-utils \
      x11vnc \
      xvfb \
 && rm -rf /var/lib/apt/lists/*

# uv runs MCP servers published on PyPI (`uvx`), as npx runs those on npm.
COPY --from=ghcr.io/astral-sh/uv:0.13.13 /uv /uvx /usr/local/bin/

# The browser an agent drives through MCP: Playwright MCP on the image's own
# Chromium, so no browser is downloaded.
ENV PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1
RUN npm install --global --no-fund --no-audit @playwright/mcp@0.0.86 \
 && npm cache clean --force

# The language servers behind the agent's `lsp` tool, and the script that asks
# them one question. Its tests run outside the image (docker/computer/lsp).
RUN npm install --global --no-fund --no-audit \
      typescript-language-server@5.3.0 typescript@5.9.3 pyright@1.1.414 \
 && npm cache clean --force
COPY lsp/package.json lsp/chagent-lsp.mjs /opt/chagent-lsp/
COPY lsp/lib/ /opt/chagent-lsp/lib/
RUN cd /opt/chagent-lsp \
 && npm install --omit=dev --no-fund --no-audit --no-package-lock \
 && npm cache clean --force \
 && chmod 755 chagent-lsp.mjs \
 && ln -s /opt/chagent-lsp/chagent-lsp.mjs /usr/local/bin/chagent-lsp

# Unprivileged desktop user (no sudo) with a persistent home volume.
# MCP servers run as `mcp`, whose home (its own volume) and processes the agent
# cannot read: their secrets and the browser's sessions stay out of its reach.
RUN groupadd --gid 1000 agent \
 && useradd --uid 1000 --gid agent --create-home --home-dir /home/agent \
      --shell /bin/bash agent \
 && groupadd --gid 1001 mcp \
 && useradd --uid 1001 --gid mcp --create-home --home-dir /home/mcp \
      --shell /usr/sbin/nologin mcp \
 && chmod 700 /home/mcp \
 && mkdir -p /tmp/.X11-unix \
 && chmod 1777 /tmp/.X11-unix

COPY --chmod=755 start-desktop.sh /usr/local/bin/start-desktop.sh
COPY --chmod=755 theme/chagent-browser /usr/local/bin/chagent-browser
COPY --chmod=755 chagent-browser-mcp /usr/local/bin/chagent-browser-mcp

# chagent's look, system-wide so a fresh or reset home volume still gets it:
# fonts, window theme, dock, terminal colors, browser home page and settings.
COPY theme/home/ /usr/share/chagent/home/
COPY theme/icons/ /usr/share/chagent/icons/
COPY theme/apps/ /usr/share/chagent/apps/
COPY theme/wallpaper.png /usr/share/chagent/wallpaper.png
COPY theme/themerc /usr/share/themes/chagent/openbox-3/themerc
COPY theme/tint2rc /etc/xdg/tint2/tint2rc
COPY theme/lxterminal.conf /usr/share/lxterminal/lxterminal.conf
COPY theme/chromium-policy.json /etc/chromium/policies/managed/chagent.json
COPY openbox-menu.xml /etc/xdg/openbox/menu.xml
RUN mkdir -p /usr/share/fonts/chagent \
 && cp /usr/share/chagent/home/*.woff2 /usr/share/fonts/chagent/ \
 && fc-cache -f \
 && sed -i \
      -e 's|<name>Clearlooks</name>|<name>chagent</name>|' \
      -e 's|<titleLayout>NLIMC</titleLayout>|<titleLayout>LIMC</titleLayout>|' \
      -e 's|<name>sans</name>|<name>IBM Plex Sans</name>|g' \
      -e 's|<size>8</size>|<size>10</size>|g' \
      -e 's|<number>4</number>|<number>1</number>|' \
      /etc/xdg/openbox/rc.xml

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
