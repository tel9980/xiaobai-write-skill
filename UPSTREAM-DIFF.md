# UPSTREAM-DIFF：本地改动 vs oh-story 上游

本仓库 `skills/` 里的 oh-story 部分来自 **[zenstory-ai/oh-story](https://github.com/zenstory-ai/oh-story) v0.14.0**（MIT），不是原样镜像：本地加了「审核校正」与 DSH 宿主支持。升级上游前先看这份清单，升完照着重放。

- 上游基线：tag `v0.14.0`，tree `07f0475470d101f6d2d866b384a36dfd39eb5478`（`skills/` 下 355 个文件）
- 本地 `skills/`：360 个文件（oh-story 14 个 skill + 自研 `xiaobai-write`）
- 比对方式：按 git blob sha1 逐文件比（`sha1("blob <size>\0" + 内容)`），结果见下

## 改过的文件（9 个）

| 文件 | 本地改了什么 |
|---|---|
| `skills/story/SKILL.md` | 路由表下补一句：写作 skill 写完已内置一轮审核校正，要深审再多视角复核才调 `/story-review`、`/story-deslop` |
| `skills/story-long-write/SKILL.md` | 加一行：每章落稿先做一轮审核校正（指向 `flow-drafting.md` 第 4 步），改完复检再提交 |
| `skills/story-long-write/references/flow-revision.md` | 第 3 步由「改后检测」改为「改后审核校正」：先审后校（事实算术 → 跨章连续性 → 卖点钩子 → 文面 AI 腔），改完重跑复检 |
| `skills/story-long-write/references/flow-drafting.md` | 第 4 步补 `check-facts.js --year {书内年份} --check {本章文件}`，核日历/星期/除夕/年龄/算式/跨度 |
| `skills/story-review/SKILL.md` | 宿主表加 DSH 行：无角色文件，按 `references/dsh-subagents.md` 内联角色 prompt，用 `subagent`（需继承上下文用 `subagent_fork`） |
| `skills/story-review/references/agent-prompts.md` | `consistency-checker` 加一句：先跑 `check-facts.js` 取硬错进 FINDINGS（category: factual），再人读推理 |
| `skills/story-short-write/SKILL.md` | 宿主派发句补 DSH（`subagent`，prompt 内联角色） |
| `skills/story-short-write/references/agent-calls.md` | 末尾追加「DSH 宿主派发」一节（派写正文/精修/核事实的调用写法、子代理不得再 spawn） |
| `skills/story-short-write/references/short-delivery.md` | 「审」① 与「复检」清单加 `check-facts.js`（复检第一条） |

## 本地新增（5 个）

| 文件 | 作用 |
|---|---|
| `skills/story-short-write/scripts/check-facts.js` | 确定性事实检查（日历/星期/除夕/年龄/算式/跨度天数），`--check --json --year= --fail-on=` |
| `skills/story-long-write/scripts/check-facts.js` | 同上，逐字一致副本 |
| `skills/story-review/scripts/check-facts.js` | 同上，逐字一致副本（给 consistency-checker 用） |
| `skills/story-review/references/dsh-subagents.md` | DSH 上怎么用 `subagent` 派三个 reviewer（prompt 骨架、并发、降级、与脚本分工） |
| `skills/xiaobai-write/SKILL.md` | 自研总入口 skill，非上游内容 |

## 升级上游时怎么做

1. 把新版 oh-story 解到临时目录（`skills/` 同级结构）。
2. 比一遍差异：`node scripts/compare-upstream.js <新版 skills 目录> skills`
   （输出 modified / missing / extra；本地改过的文件会在 modified 里）。
3. 用新版覆盖 `skills/` 里对应的 14 个目录，再按上表重放改动（9 个文件的改动都是几行文本，可手工重放）。
4. 跑 `node scripts/check-shared-scripts.js --check` 确认共享脚本副本仍然一致（上游靠 `sync-shared-assets.py` 同步，本地不带该脚本）。
5. 新增的 `check-facts.js` 三份副本要一起放回去，否则一致性校验会报不一致。

## 不要动的地方

- 共享脚本（`ai-patterns-*.js`、`check-ai-patterns.js`、`check-degeneration.js`、`style-whitelist.js`、`normalize-punctuation.js`、`check-outline-copy.js`、`tracking_commit.js`、`wordcount_core.js` 等）在多个 skill 下各有一份，**必须字节一致**，改一份要同步全部副本；校验命令见上。
