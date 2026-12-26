# patches/local-changes.patch

本地相对 oh-story v0.14.0 的全部改动，统一补丁格式（`git apply -p1` 可用）。

- 16 个改过的上游文件（story / story-long-write / story-review / story-short-write / story-publish / story-setup 的 SKILL 与 references）
- 17 个新增文件（3 个检查器 × 3 个 skill、2 份 `scan-cache.js`、`dsh-subagents.md`、3 份平台未核验骨架、`story-setup/references/INDEX.md`、`story-setup/scripts/trim-references.js`）
- 不含 `skills/xiaobai-write/`（自研 skill，上游覆盖不会碰它）与仓库级脚本（`scripts/`、`.github/`）

升级上游后重放：

```bash
git apply -p1 patches/local-changes.patch
node scripts/sync-shared-scripts.js --check
node scripts/selftest.js
node scripts/selftest-core.js
```

重新生成（本仓库改了 `skills/` 之后）：

```bash
node scripts/make-upstream-patch.js <上游 oh-story 的 skills 目录>
```

上游若改了同一批文件，`git apply` 会报冲突——按 `UPSTREAM-DIFF.md` 的表格逐条手工合并。
