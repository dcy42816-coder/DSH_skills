# DSH_skills

创宇大圣的 DSH（DeepSeek Harness）技能、插件、皮肤与 agent preset 备份仓库。

换机器时把这里的目录拷回 `C:\Users\<用户名>\.dsh\` 对应位置即可恢复。

## 目录对应关系

| 仓库目录 | 恢复到哪里 | 内容 |
|---|---|---|
| `skills/` | `~/.dsh/skills/` | 技能包，每个子目录一个 `SKILL.md` |
| `plugins/` | 工程目录的 `plugins/` | 自建插件（GitHub 上另见各自的远端） |
| `skins/` | `~/.dsh/skins/` | 界面皮肤 |
| `.agent-presets/` | `~/.dsh/.agent-presets/` | agent 预设（redteam / unrestricted） |
| `profiles/web/` | `~/.dsh/profiles/web/` | Web profile 的 `cordis.patch.yml`、`package.json` |
| `profiles/dsh-tui/` | `~/.dsh/profiles/dsh-tui/` | TUI profile 配置 |

## 技能清单（20 个）

**全部为手工触发**：frontmatter 带 `disable-model-invocation: true`，只能打 `/名字` 调用，不占会话上下文。

### 写作与表达

| 技能 | 干什么 |
|---|---|
| `/in-your-own-words` | 让我用自己的话复述你的目标，验证我懂没懂 |
| `/bro` | 把上一条回复翻成人话 |
| `/reframe` | 教你这件事的专业叫法，再用这些词重写需求 |
| `/sharpen` | 把含糊要求逼成可验收标准，重写提示词 |

### 需求打磨

| 技能 | 干什么 |
|---|---|
| `/grilling` | 交互卡片连环追问，压测你的方案 |
| `/to-spec` | 把聊透的对话沉淀成规格文档 |
| `/to-tickets` | 拆成能单独开工、单独验收的工单 |
| `/setup-matt-pocock-skills` | 给仓库配工单位置、标签、领域文档布局 |

### 验证与质量

| 技能 | 干什么 |
|---|---|
| `/create-verification-skill` | 给项目生成专属验证技能（启动、驱动、留证据） |
| `/tdd` | 先写会失败的测试，再改代码 |

### 交接与纠错

| 技能 | 干什么 |
|---|---|
| `/handoff` | 把对话压成交接文档，新会话接着干 |
| `/correct` | 找出反复犯的错，用结构让它再犯不了 |
| `/retro` | 会话复盘，改的是 agent 的工作环境 |

### 约束与架构

| 技能 | 干什么 |
|---|---|
| `/no-prose` | 审计散文规则，用代码/类型/lint/测试替代 |
| `/improve-codebase-architecture` | 扫代码库找「加深」机会，出 HTML 报告 |
| `/codebase-design` | 模块、接口、深度、接缝的架构词汇 |
| `/domain-modeling` | 领域概念命名，维护 GLOSSARY 和 ADR |

### 支撑

| 技能 | 干什么 |
|---|---|
| `/poteto-mode` | 自主循环框架，带各种 playbook |
| `/principle-encode-lessons-in-structure` | 把踩过的坑写进结构而非提醒文字 |
| `/writing-for-agents` | 怎么给 agent 写文档和技能 |

## 本地化改动

上游来自 [cursor/plugins](https://github.com/cursor/plugins) 的 pstack 和 [mattpocock/skills](https://github.com/mattpocock/skills)。做了这几处适配：

- `description` 全部改写成中文：一句话概括 + 适合什么场景
- 全部加 `disable-model-invocation: true`，改为手工 `/名字` 触发
- `.cursor/skills/` → `.dsh/skills/`，`xdg-open` → Windows 打开方式，`Skill tool` → `skill 工具`
- `to-spec` / `to-tickets` / `setup-matt-pocock-skills` 末尾注明本机走本地 markdown 工单模式

## 注意

- 仓库**不含**任何 API key、凭据或 `.credentials.yaml`
- 皮肤编译产物 `skins/*/lib/client.js`（9.7 MB）已排除，需要时从 `src/` 重建
- `profiles/` 下的 `node_modules`、`*.bak`、`.dsh-market` 日志均已排除
