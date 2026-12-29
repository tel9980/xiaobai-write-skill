# xiaobai-write-skill

给写作小白的「一句话入口」：用大白话串起 **找题材 → 拆书 → 开书 → 写章 → 审稿 → 去 AI 味 → 存网盘**，全程用免费件。

仓库里已经打包了 15 个 skill，clone 一次装齐：

- `skills/xiaobai-write/` —— 总入口（本仓库自己写的）
- `skills/story-*`、`skills/story/`、`skills/browser-cdp/` —— 14 个写作 skill，来自 [oh-story](https://github.com/zenstory-ai/oh-story) v0.14.0（MIT，许可证见 `LICENSE-oh-story`），本地加了「审核校正（先审后校，改完复检）」流程

## 它串起的东西

| 环节 | 用什么 |
|---|---|
| 找题材 / 看热点 | `last30days`（另装）+ `story-long-scan` / `story-short-scan`（已含） |
| 拆书、排纲、写正文、审稿、去 AI 味 | 已含的 14 个 oh-story skill |
| 从网盘取资料、把稿子存回网盘 | `cloud-drive-bridge`（另装，115 / 天翼 / 演示盘） |

只有 `last30days` 和 `cloud-drive-bridge` 还要另外装，不装也能用主线功能。

## 安装

```bash
git clone https://github.com/tel9980/xiaobai-write-skill.git ~/.agents/xiaobai-write-skill
bash ~/.agents/xiaobai-write-skill/install.sh
```

`install.sh` 会把 `skills/` 下 15 个目录逐个软链到 `~/.agents/skills/`（已有同名链接会被替换）。

### 重装 DSH 后挂回（推荐：直接从本仓库挂）

DSH 不需要软链，直接把本仓库的 `skills/` 注册为一个独立技能来源即可（改仓库里的 `SKILL.md` 会自动生效）：

```bash
git clone https://github.com/tel9980/xiaobai-write-skill.git /workspace/xiaobai-write-skill
bash /workspace/xiaobai-write-skill/scripts/dsh-attach.sh /workspace/xiaobai-write-skill/skills
```

脚本会把下面这段幂等地追加到 DSH profile 的 `cordis.patch.yml`（默认 `/root/.dsh/profiles/web/cordis.patch.yml`，可用 `DSH_PROFILE_PATCH` 覆盖），并先备份原文件：

```yaml
- insert:
    - id: xiaobai-write-skills
      name: '@deepseek-ai/dsh-skill-filesystem'
      config:
        providerName: xiaobai-write
        includeDefaultRoots: false
        customSkillDirs:
          - /workspace/xiaobai-write-skill/skills
```

重装 DSH 后先启动一次让它生成 profile 目录，再跑脚本；加载成功后技能目录里会出现 `xiaobai-write` 和 14 个 `story-*`/`story`/`browser-cdp`。

另两件（可选）：

- cloud-drive-bridge：<https://github.com/tel9980/cloud-drive-bridge-skill>
- last30days：按 `last30days-skill` 仓库安装

## 用它

直接说人话就行：

- 「帮我写一本小说」
- 「这几天什么题材火？」
- 「帮我拆一下这本书」
- 「这段太 AI 了，帮我改改」
- 「把第一章存到天翼云盘」

总入口会先问最多 3 件事（长短篇 / 平台 / 稿子放哪），之后自动在后台调对应的 skill，回复里不出现脚本名和技术名词。

## 本地相对上游 oh-story 的改动

- 短篇：`story-short-write` 的交付步骤加了「审核校正」（审事实与算术 → 校硬错 → 6 个脚本复检，硬错最多修 2 轮）
- 长篇：`story-long-write` 单章写完、改稿之后都先过一轮审核校正
- `story` 总入口和 `xiaobai-write` 入口各加一句「写完必审校」
- 新增 `check-facts.js`（三个 skill 各一份，逐字一致）：确定性核对日历、星期、除夕与腊月三十（1950–2100 表）、立春/清明/冬至、年龄、算式、跨度天数、单位换算；`--check` 有硬错退出 1
- 新增 `check-typos.js`（三个 skill 各一份）：词级错别字约 290 条 + 上下文硬错 7 条 + 易混/港台提示 8 条（港台写法只提示不拦），`--fix` 只改硬错，作者刻意写法记 `.typo-whitelist`
- 新增 `check-compliance.js`（三个 skill 各一份）：投稿前合规自检——站外引流硬错（微信号/QQ/公众号/二维码/外链/手机号），极限词、真实品牌、平台名只提示，涉政涉黄等人工必查
- `story-publish` 加了知乎盐言 / 七猫 / 点众三份**未核验骨架**（只有字段、没有候选值，分类标签一律留空标「待平台核实」）
- 新增 DSH 子代理派发说明：`story-review/references/dsh-subagents.md`（三个 reviewer 怎么用 `subagent` 并发派）与 `story-short-write/references/agent-calls.md` 的「DSH 宿主派发」节
- `UPSTREAM-DIFF.md`：本地改动 vs 上游 v0.14.0 的逐文件清单与升级步骤；`patches/local-changes.patch` 是重放补丁
- 仓库脚本：`scripts/sync-shared-scripts.js`（共享脚本单一来源：`shared/scripts/` 铺到各 skill，`--check`/`--write`）、`scripts/check-shared-scripts.js`（副本一致性）、`scripts/check-syntax.js`（跨平台语法检查）、`scripts/compare-upstream.js`（比对上游）、`scripts/selftest.js`（检查器冒烟测试 17 例）、`scripts/selftest-core.js`（金样回归 8 例）、`scripts/repo-report.js`（体积与重复报告）
- 扫榜缓存：`shared/scripts/scan-cache.js`（`~/.cache/story-scan`，抓完自动存、可按关键词恢复、超 7 天在汇总里提示「数据已 N 天前」）
- `story-setup`：新增 `references/INDEX.md`（按宿主查要读哪份参考）与 `scripts/trim-references.js`（项目副本按宿主裁掉别的宿主的参考文件，`--apply` 才删，`all` 不裁）
- `.github/workflows/ci.yml`：ubuntu + windows 双矩阵，跑语法检查 + 共享脚本一致性 + 冒烟测试 + 金样回归

## 注意

- DSH 里没有 oh-story 的 hooks 和 7 个分工助手，写成流程靠 skill 软约束 + 主会话串行执行；「先大纲后正文」由总入口自己守。审稿三个视角可用 DSH 的 `subagent` 并发派（见 `story-review/references/dsh-subagents.md`），派不动就降级单会话审。
- 缺付费 Key 的能力（生图、生视频、付费搜索源）不主动调用；缺就跳过，不影响主线。
- 全流程只用免费源，写正文用 DSH 自己的对话模型，不产生额外费用。
