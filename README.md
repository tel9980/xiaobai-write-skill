# xiaobai-write-skill

给写作小白的「一句话入口」skill：用大白话串起 **找题材 → 拆书 → 开书 → 写章 → 审稿 → 去 AI 味 → 存网盘**，全程用免费件。

## 它串起的三件免费工具

| 环节 | 用什么 |
|---|---|
| 找题材 / 看热点 | `last30days` + oh-story 的 `story-long-scan` / `story-short-scan` |
| 拆书、排纲、写正文、审稿、去 AI 味 | [oh-story](https://github.com/zenstory-ai/oh-story) 的 14 个 skill（MIT，v0.14.0） |
| 从网盘取资料、把稿子存回网盘 | `cloud-drive-bridge`（115 / 天翼 / 演示盘） |

这个仓库只放「总入口」本身，不含上面三件的源码。

## 安装

```bash
git clone https://github.com/tel9980/xiaobai-write-skill.git ~/.agents/xiaobai-write-skill
ln -s ~/.agents/xiaobai-write-skill/skills/xiaobai-write ~/.agents/skills/xiaobai-write
```

另外两件（自己装）：

- oh-story v0.14.0：下载 release 包，把 `skills/` 下 14 个目录放进 `~/.agents/skills/`（或按官方文档装）
- cloud-drive-bridge：见 <https://github.com/tel9980/cloud-drive-bridge-skill>
- last30days：按 `last30days-skill` 仓库安装

## 用它

直接说人话就行：

- 「帮我写一本小说」
- 「这几天什么题材火？」
- 「帮我拆一下这本书」
- 「这段太 AI 了，帮我改改」
- 「把第一章存到天翼云盘」

总入口会先问最多 3 件事（长短篇 / 平台 / 稿子放哪），之后自动在后台调对应的 skill，回复里不出现脚本名和技术名词。

## 注意

- DSH 里没有 oh-story 的 hooks 和 7 个分工助手，写成流程靠 skill 软约束 + 主会话串行执行；「先大纲后正文」由总入口自己守。
- 缺付费 Key 的能力（生图、生视频、付费搜索源）不主动调用；缺就跳过，不影响主线。
- 全流程只用免费源，写正文用 DSH 自己的对话模型，不产生额外费用。
