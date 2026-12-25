#!/usr/bin/env bash
set -euo pipefail

REPO_ROOT="$(git rev-parse --show-toplevel)"
mkdir -p "$REPO_ROOT/memory_backups"
STAMP="$(date +%Y-%m-%d_%H-%M)"
DEST="$REPO_ROOT/memory_backups/MEMORY_${STAMP}.md"
cp "$REPO_ROOT/MEMORY.md" "$DEST"
echo "Backup creado: $DEST"
