#!/bin/bash
# Ensures a modern Node.js runtime (v20+) is available.
set -euo pipefail

MIN_MAJOR=20

has_modern_node() {
    if ! command -v node >/dev/null 2>&1; then
        return 1
    fi
    local major
    major="$(node -p 'Number(process.versions.node.split(".")[0])' 2>/dev/null || echo 0)"
    [ "$major" -ge "$MIN_MAJOR" ]
}

if ! has_modern_node; then
    if [ ! -d "$HOME/.nvm" ] && [ ! -d "/usr/local/share/nvm" ]; then
        echo "Node.js >= v${MIN_MAJOR} not found. Installing NVM..."
        curl -fsSL https://raw.githubusercontent.com/nvm-sh/nvm/v0.39.7/install.sh | bash
    fi

    if [ -d "$HOME/.nvm" ]; then
        export NVM_DIR="$HOME/.nvm"
    elif [ -d "/usr/local/share/nvm" ]; then
        export NVM_DIR="/usr/local/share/nvm"
    fi

    [ -s "${NVM_DIR:-}/nvm.sh" ] && \. "$NVM_DIR/nvm.sh"
    nvm install --lts
    nvm use --lts >/dev/null
fi

echo "Node.js ready: $(node -v)"
