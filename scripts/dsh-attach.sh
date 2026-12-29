#!/usr/bin/env bash
# 把本仓库的 skills/ 挂进 DSH 的 skill 目录（幂等，可重复执行）
# 用法：bash scripts/dsh-attach.sh [仓库路径]
# 仓库路径默认取脚本所在仓库；DSH 配置默认 /root/.dsh/profiles/web/cordis.patch.yml，
# 可用 DSH_PROFILE_PATCH 覆盖。
set -euo pipefail

REPO="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
SKILLS_DIR="${1:-$REPO/skills}"
PATCH="${DSH_PROFILE_PATCH:-/root/.dsh/profiles/web/cordis.patch.yml}"

if [[ ! -d "$SKILLS_DIR" ]]; then
  echo "找不到技能目录：$SKILLS_DIR" >&2
  exit 1
fi
if [[ ! -f "$PATCH" ]]; then
  echo "找不到 DSH profile patch：$PATCH" >&2
  echo "重装 DSH 后先启动一次，让它生成 profile 目录，再跑本脚本。" >&2
  exit 1
fi

if grep -q 'id: xiaobai-write-skills' "$PATCH"; then
  echo "已挂过，无需改动：$PATCH"
  exit 0
fi

cp "$PATCH" "$PATCH.bak-$(date +%Y%m%d%H%M%S)"
cat >> "$PATCH" <<EOF

- insert:
    - id: xiaobai-write-skills
      name: '@deepseek-ai/dsh-skill-filesystem'
      config:
        providerName: xiaobai-write
        includeDefaultRoots: false
        customSkillDirs:
          - $SKILLS_DIR
EOF
echo "已挂载 $SKILLS_DIR 到 $PATCH（改完自动生效）"
