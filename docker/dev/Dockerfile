# syntax=docker/dockerfile:1

# Build context is this directory:
#   docker build -t chagent-dev docker/dev
FROM debian:13-slim

# Debian 13 ships Node.js 20, below the 22 a modern project expects, so Node
# comes from the official archive; each architecture's tarball is pinned and
# checked against its SHA-256.
ARG NODE_VERSION=22.23.5

# What a project needs to build, test and reach Git over SSH. The apt lists
# are removed in the same layer so they never reach the final image.
RUN apt-get update \
 && apt-get install --no-install-recommends -y \
      build-essential \
      ca-certificates \
      curl \
      git \
      inotify-tools \
      openssh-client \
      python3 \
      python3-venv \
      ripgrep \
      socat \
 && rm -rf /var/lib/apt/lists/*

ARG TARGETARCH
RUN set -eux; \
    case "$TARGETARCH" in \
      amd64) node_arch=x64; \
             node_sha=c54118104acc524633b5abe106bbf44a53126ec8b4e5fa105cb92b5d7de8a1a1 ;; \
      arm64) node_arch=arm64; \
             node_sha=8bd3dc69eee8f3f226315a80d7d1d4faccf217a4c8fae500168ac2e38f3bdba3 ;; \
      *) echo "unsupported architecture: $TARGETARCH" >&2; exit 1 ;; \
    esac; \
    node_tar="node-v${NODE_VERSION}-linux-${node_arch}.tar.gz"; \
    curl -fsSLO "https://nodejs.org/dist/v${NODE_VERSION}/${node_tar}"; \
    echo "${node_sha}  ${node_tar}" | sha256sum -c -; \
    tar -xzf "${node_tar}" -C /usr/local --strip-components=1 --no-same-owner; \
    rm "${node_tar}"

# The unprivileged owner of the repository and its home. Everything a project
# installs lives there, so no extra capability is needed.
RUN groupadd --gid 1000 dev \
 && useradd --uid 1000 --gid dev --create-home --home-dir /home/dev \
      --shell /bin/bash dev \
 && mkdir -p /workspace \
 && chown dev:dev /workspace /home/dev

# Git asks chagent for a credential, and a human allows each use (D-154): the
# helper talks to a relay that the spawner runs in the container, through a
# socket in /run/chagent.
COPY chagent/git-credential.mjs chagent/git-bridge.mjs /usr/local/lib/chagent/
RUN mkdir -p /run/chagent \
 && chown dev:dev /run/chagent \
 && git config --system credential.helper \
      '/usr/local/bin/node /usr/local/lib/chagent/git-credential.mjs' \
 && git config --system credential.useHttpPath true

USER dev
WORKDIR /workspace

CMD ["sleep", "infinity"]
