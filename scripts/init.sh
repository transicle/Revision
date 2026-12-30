#!/bin/bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"

maxRetries=3
count=0
devCommand="${REVISION_DEV_CMD:-node src/server.js}"

bash scripts/node.sh

if [ ! -d "$ROOT_DIR/node_modules" ]; then
    echo "Installing dependencies..."
    npm install
fi

until [ "$count" -ge "$maxRetries" ]; do
    echo "Attempt $((count + 1))..."

    set +e
    eval "$devCommand"
    exitCode=$?
    set -e

    if [ "$exitCode" -eq 0 ]; then
        echo "Revision exited cleanly."
        exit 0
    fi

    if [ "$exitCode" -eq 130 ]; then
        echo "Revision server interrupted by user."
        exit 130
    fi

    echo "Revision server exited with code $exitCode. Retrying..."
    count=$((count + 1))
    sleep 2
done

echo "Failed after $maxRetries attempts."
exit 1
