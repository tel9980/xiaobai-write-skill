#!/usr/bin/env bash
# 把本仓库的 skills/ 装进 DSH 用户技能目录（幂等，可重复执行）。
# 放进 ~/.dsh/skills 后，DSH 自动发现，且会被 DSH 插件 Git 备份一起备份/恢复。
# 用法：bash scripts/dsh-attach.sh [仓库路径]
# 目标目录默认 ~/.dsh/skills，可用 DSH_SKILLS_HOME 覆盖。
set -euo pipefail

REPO="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
SRC="${1:-$REPO/skills}"
DST="${DSH_SKILLS_HOME:-$HOME/.dsh/skills}"

if [[ ! -d "$SRC" ]]; then
  echo "找不到技能目录：$SRC" >&2
  exit 1
fi
mkdir -p "$DST"

copied=0
for dir in "$SRC"/*/; do
  name="$(basename "$dir")"
  # 只覆盖内容有变化的文件，不动作者自己改过的同名文件以外的东西
  if [[ -d "$DST/$name" ]]; then
    if diff -rq "$dir" "$DST/$name" >/dev/null 2>&1; then
      continue
    fi
  fi
  cp -a "$dir" "$DST/"
  copied=$((copied + 1))
done

echo "已装到 $DST（更新 $copied 个技能目录；DSH 会自动发现，DSH 备份也会自动带上）"
