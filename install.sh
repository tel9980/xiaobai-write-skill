#!/usr/bin/env bash
# 把本仓库 skills/ 下的所有 skill 软链到 agent 的 skills 目录
# 用法：bash install.sh [目标目录]（默认 ~/.agents/skills）
set -euo pipefail

REPO="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
TARGET="${1:-$HOME/.agents/skills}"

mkdir -p "$TARGET"

for d in "$REPO"/skills/*/; do
  name="$(basename "$d")"
  ln -sfn "${d%/}" "$TARGET/$name"
  echo "ok   $name"
done

echo "装好了：$TARGET"
