# DSH 宿主派发（subagent）

仅当运行在 DSH 上、且 `full`/`lean` 模式要派 reviewer 时读本文件。DSH 没有 `.claude/agents` 那种角色文件，角色靠 **prompt 内联**声明，派发工具是 `subagent`。

## 1. 派发方式

- 工具：`subagent({ description: "3-5 字", name: "story-architect" | "character-designer" | "consistency-checker", prompt: "..." })`
- `name` 只允许小写字母、数字、连字符、下划线，所以角色名照写即可（`story-architect`、`character-designer`、`consistency-checker`）。
- 子代理**不继承当前会话上下文**：prompt 必须自包含——项目路径、审查范围（文件路径/章节/必要摘录）、篇幅与场景、题材包名、文风路径、`style_resolution`、审查基准包摘要（Phase 1 压出的 5–12 条通用 + 平台 rubric）。
- 三个 reviewer 互不依赖，**在同一条消息里并发派**（一次多个 `subagent` 调用）；并发上限 8，三个足够。
- 需要子代理读到本会话里刚聊过的东西（例如你刚跟作者敲定的取舍）时，改用 `subagent_fork`——它继承已完成轮次；但 fork 仍看不到正在进行的这一轮，别指望它知道「刚才这句」。
- 子代理只读：prompt 里明确「不改任何文件」，并要求按 `agent-prompts.md` 的 VERDICT / FINDINGS / RECOMMENDATIONS 结构回。
- 子代理在 `subagent` 里再 spawn 会递归，prompt 里写明「若发现自己处在子代理内，直接 solo 审，不要再派」。

## 2. 角色 prompt 骨架

直接复制 `agent-prompts.md` 里对应 Agent 的整段，把 `{…}` 占位替换掉即可，不要改写角色定义。三个角色的公共前缀相同：

```text
你是 {story-architect | character-designer | consistency-checker}，在 DSH 上作为独立只读审稿子代理工作。
你的任务是【找问题】，不是验证正确性。按商业网文总编视角严苛审视，但按本章/本篇定位判。
只读审查：不改任何文件，不替 /story-deslop 对表层词句、标点或排版定级。
项目路径：{项目根}
篇幅与场景：{长篇|短篇}｜{大纲卷纲 | 开篇黄金三章/导语 | 长篇日更单章 | 短篇成稿}
题材参考包：{正式包名，无写「无」}
审查范围：{文件路径/章节/必要摘录}
文风路径：{本书文风全文路径，无则写无}
style_resolution：{生效要求及来源、覆盖的默认条款、事实边界}
审查基准包摘要：{5–12 条通用 + 平台 rubric 摘要，必须内联}
Rubric Source: file | embedded fallback
```

`consistency-checker` 另加一句（本仓库本地新增的确定性检查，DSH 上尤其要跑）：

```text
先跑 `node {skill 根}/scripts/check-facts.js --year {书内年份} --check {审查范围}` 取硬错（日历/星期/除夕/年龄/算式/跨度天数），硬错直接进 FINDINGS（category: factual），再做人读推理。
```

## 3. 缺角色 / 派发失败时

DSH 的 `subagent` 若不可用或某个 reviewer 没回来（子代理返回 null 或超时），按 `SKILL.md` 的降级规则直接改 `solo` 重审，不要拿两个视角的结果冒充 full。报告开头用白话说「这次是几个视角分头看的」或「精简审：……」即可，别写工具名。

## 4. 与本地脚本的分工

- 子代理负责**判断**：结构、商业毒点、人物动机、因果与知情差。
- 脚本负责**可复算的硬错**：`check-facts.js`（日历/算术）、`check-ai-patterns.js`、`check-degeneration.js`、`check-outline-copy.js`、`normalize-punctuation.js`。
- 两边结论冲突时，脚本的硬错优先；子代理的文学判断不要覆盖硬错。
