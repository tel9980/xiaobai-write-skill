# UPSTREAM-DIFF：本地改动 vs oh-story 上游

本仓库 `skills/` 里的 oh-story 部分来自 **[zenstory-ai/oh-story](https://github.com/zenstory-ai/oh-story) v0.14.0**（MIT），不是原样镜像：本地加了「审核校正」、确定性检查器与 DSH 宿主支持。升级上游前先看这份清单，升完用 `patches/local-changes.patch` 重放。

- 上游基线：tag `v0.14.0`，tree `07f0475470d101f6d2d866b384a36dfd39eb5478`（`skills/` 下 355 个文件）
- 本地 `skills/`：373 个文件（oh-story 14 个 skill + 自研 `xiaobai-write`）
- 比对方式：按 git blob sha1 逐文件比（`sha1("blob <size>\0" + 内容)`），结果见下
- 本地改动全部收在 `patches/local-changes.patch`（16 个改过的文件 + 17 个新增文件，`git apply -p1` 即可重放；改完用 `node scripts/make-upstream-patch.js <上游 skills 目录>` 重新生成）

## 改过的文件（16 个）

| 文件 | 本地改了什么 |
|---|---|
| `skills/story/SKILL.md` | 路由表下补一句：写作 skill 写完已内置一轮审核校正，要深审再多视角复核才调 `/story-review`、`/story-deslop` |
| `skills/story-long-write/SKILL.md` | 加一行：每章落稿先做一轮审核校正（指向 `flow-drafting.md` 第 4 步），改完复检再提交 |
| `skills/story-long-write/references/flow-revision.md` | 第 3 步由「改后检测」改为「改后审核校正」：先审后校（事实算术 → 跨章连续性 → 卖点钩子 → 文面 AI 腔），改完重跑复检 |
| `skills/story-long-write/references/flow-drafting.md` | 第 4 步补 `check-facts.js`、`check-typos.js`、`check-compliance.js` 三个检查器 |
| `skills/story-review/SKILL.md` | 宿主表加 DSH 行：无角色文件，按 `references/dsh-subagents.md` 内联角色 prompt，用 `subagent`（需继承上下文用 `subagent_fork`） |
| `skills/story-review/references/agent-prompts.md` | `consistency-checker` 加一句：先跑 `check-facts.js`、`check-typos.js` 取硬错进 FINDINGS（category: factual），再人读推理 |
| `skills/story-short-write/SKILL.md` | 宿主派发句补 DSH（`subagent`，prompt 内联角色） |
| `skills/story-short-write/references/agent-calls.md` | 末尾追加「DSH 宿主派发」一节（派写正文/精修/核事实的调用写法、子代理不得再 spawn） |
| `skills/story-short-write/references/short-delivery.md` | 「审」① 与「复检」清单加 `check-facts.js`、`check-typos.js`、`check-compliance.js` |
| `skills/story-publish/SKILL.md` | 平台一节改为「已核验：番茄」+「未核验骨架：知乎盐言/七猫/点众」+「其他平台未适配」三档；description 同步 |
| `skills/story-setup/SKILL.md` | 「先自检参考目录」加一条：若 `references/.trimmed-for` 存在（项目副本已按宿主裁剪），只核被裁剩的宿主文件；参考资料表加 `references/INDEX.md` 与 `scripts/trim-references.js` |
| `skills/story-setup/references/deploy-zcode.md` | 部署算法加一步：装完按宿主裁掉别的宿主的参考文件 |
| `skills/story-setup/references/deploy-openclaw.md` | 同上 |
| `skills/story-setup/references/deploy-reasonix.md` | 同上 |
| `skills/story-setup/references/deploy-generic.md` | 同上 |
| `skills/story-setup/references/deploy-antigravity.md` | 同上 |

## 本地新增（17 个）

| 文件 | 作用 |
|---|---|
| `skills/story-short-write/scripts/check-facts.js` | 确定性事实检查（日历/星期/除夕/腊月三十/节气/年龄/算式/跨度天数/单位换算），`--check --json --year= --fail-on=` |
| `skills/story-long-write/scripts/check-facts.js` | 同上，逐字一致副本 |
| `skills/story-review/scripts/check-facts.js` | 同上，逐字一致副本（给 consistency-checker 用） |
| `skills/story-short-write/scripts/check-typos.js` | 错别字检查：词级错别字（约 290 条）+ 上下文硬错（7 条）+ 易混/港台提示（8 条），`--fix` 只改硬错，`.typo-whitelist` 放行 |
| `skills/story-long-write/scripts/check-typos.js` | 同上，逐字一致副本 |
| `skills/story-review/scripts/check-typos.js` | 同上，逐字一致副本 |
| `skills/story-short-write/scripts/check-compliance.js` | 投稿前合规自检：站外引流硬错（微信号/QQ/公众号/二维码/外链/手机号）+ 极限词、真实品牌、平台名提示；涉政涉黄等人工必查 |
| `skills/story-long-write/scripts/check-compliance.js` | 同上，逐字一致副本 |
| `skills/story-review/scripts/check-compliance.js` | 同上，逐字一致副本 |
| `skills/story-review/references/dsh-subagents.md` | DSH 上怎么用 `subagent` 派三个 reviewer（prompt 骨架、并发、降级、与脚本分工） |
| `skills/story-publish/references/yanyan.md` | 知乎盐言未核验骨架（只有字段、无候选值，`status: 未核验`） |
| `skills/story-publish/references/qimao.md` | 七猫未核验骨架 |
| `skills/story-publish/references/dianzhong.md` | 点众未核验骨架 |
| `skills/story-setup/references/INDEX.md` | 按宿主查：哪个宿主读哪份部署文件、哪些是共享部分、怎么裁剪 |
| `skills/story-setup/scripts/trim-references.js` | 项目副本按宿主裁剪 `references/`（默认只打印计划，`--apply` 才删，`all` 不裁剪） |
| `skills/story-long-scan/scripts/scan-cache.js` | 扫榜缓存：抓完自动存档，可按关键词恢复（`~/.cache/story-scan`） |
| `skills/story-short-scan/scripts/scan-cache.js` | 同上，逐字一致副本 |
| `skills/xiaobai-write/SKILL.md` | 自研总入口 skill，非上游内容 |

## 仓库级脚本与配置（不随上游覆盖）

- `shared/scripts/` + `shared/manifest.json`：共享脚本单一来源（18 份），`scripts/sync-shared-scripts.js` 负责铺到各 skill 副本
- `scripts/sync-shared-scripts.js`：`--check`（默认，比副本一致性）/`--write`（铺开）/`--adopt`（收编）
- `scripts/check-shared-scripts.js`：转调上者的兼容入口
- `scripts/check-syntax.js`：全仓库脚本语法检查（跨平台，Windows 也能跑）
- `scripts/compare-upstream.js`：按 git blob sha1 比对上/本地 skills 目录
- `scripts/make-upstream-patch.js`：从上游 skills 目录重新生成 `patches/local-changes.patch`
- `scripts/selftest.js`：三个检查器 + 金样的冒烟测试（16 条断言）
- `scripts/selftest-core.js`：AI 腔/退化/标点三类检查器的金样回归（8 条断言）
- `scripts/repo-report.js`：体积与跨目录重复报告
- `.github/workflows/ci.yml`：push/PR 时 ubuntu + windows 双矩阵跑语法检查 + 共享脚本一致性 + 冒烟测试 + 金样回归
- `patches/local-changes.patch`：本清单对应的统一补丁

## 升级上游时怎么做

1. 把新版 oh-story 解到临时目录（`skills/` 同级结构）。
2. 比一遍差异：`node scripts/compare-upstream.js <新版 skills 目录> skills`
   （输出 modified / missing / extra；本地改过的文件会在 modified 里）。
3. 用新版覆盖 `skills/` 里对应的 14 个目录，然后重放本地改动：
   `git apply -p1 patches/local-changes.patch`
   （补丁基于 v0.14.0；上游若改了同一批文件，`git apply` 会报冲突，按上表逐条手工合并，冲突处以上游新写法为底、加上本地的检查器接线）。
4. 跑 `node scripts/check-shared-scripts.js --check` 与 `node scripts/selftest.js`，确认共享脚本副本一致、检查器还能跑。
5. 新增的 9 份检查器副本（3 个脚本 × 3 个 skill）要一起放回去，否则一致性校验会报不一致。

## 不要动的地方

- 共享脚本（`ai-patterns-*.js`、`check-ai-patterns.js`、`check-degeneration.js`、`style-whitelist.js`、`normalize-punctuation.js`、`check-outline-copy.js`、`tracking_commit.js`、`wordcount_core.js` 等）在多个 skill 下各有一份，**必须字节一致**，改一份要同步全部副本；校验命令见上。
