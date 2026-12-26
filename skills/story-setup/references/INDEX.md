# story-setup 参考资料索引

按宿主查：部署时只需读目标宿主那一行对应的文件；其余宿主文件与本宿主无关，项目副本可用 `scripts/trim-references.js` 裁掉。

## 共享部分（所有宿主都要）

| 路径 | 用途 |
|------|------|
| `agent-references/` | 各 story skill 的 agent 定义与 genre-styles 真源，部署时物化到项目（`.claude/skills/…`、`.codex/skills/…`、`.agents/skills/…`、`skills/…`） |
| `templates/` | AGENTS.md / 项目指令 / hooks core 模板（`templates/hooks/story_hook_core.js` 是 hooks 共享核） |
| `diagnostics.md` | 仅检查模式（`/story-setup check`）走这份 |

## 按宿主（部署时只读自己那一份）

| 宿主 | 部署文件 | 宿主目录 | 说明 |
|------|----------|----------|------|
| `claude-code` | `deploy-claude-code.md` | —（无专属目录） | 只物化 `agent-references/`，不整份拷 skill |
| `opencode` | `deploy-opencode.md` | `opencode/` | 插件 + agents；先过版本门 |
| `codex` | `deploy-codex.md` | `codex/` | hooks 与 agents 由生成脚本产出 |
| `antigravity` | `deploy-antigravity.md` | `antigravity/` | `.agents/` 根，rule + hooks + 7 agents |
| `zcode` | `deploy-zcode.md` | `zcode/` | 命令、agents、hook |
| `openclaw` | `deploy-openclaw.md` | `openclaw/` | 只部署 skills，不部署 agents |
| `reasonix` | `deploy-reasonix.md` | `reasonix/` | skills + 项目指令 |
| `generic` | `deploy-generic.md` | `generic/` | `AGENTS.md` 模板 + 项目 `skills/` |

## 裁剪（项目副本变小）

会整份拷贝 skill 的宿主（`antigravity` / `zcode` / `openclaw` / `reasonix` / `generic`）部署完成后，可裁掉别的宿主文件：

```bash
node "{story-setup skill目录}/scripts/trim-references.js" "{项目}/…/story-setup" <host[,host…]> --apply
```

- 默认只打印计划；`--apply` 才删；`all` 表示不裁剪（多端共存或不确定时用）。
- 裁剪后写 `references/.trimmed-for`，SKILL.md 的「先自检参考目录」会据此放宽：只要求被裁剩的宿主文件齐全。
- `claude-code` 与 `opencode` 不整份拷 skill，无需裁剪。
