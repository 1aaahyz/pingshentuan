# 评审团 · pingshentuan

**把一份文档同时交给多个大模型独立评审、匿名交叉质疑，再由主席模型汇总成一份可执行的修改清单。**

[![tests](https://github.com/1aaahyz/pingshentuan/actions/workflows/tests.yml/badge.svg)](https://github.com/1aaahyz/pingshentuan/actions/workflows/tests.yml)
[![Node](https://img.shields.io/badge/node-%3E%3D18-brightgreen)](https://nodejs.org)
[![dependencies](https://img.shields.io/badge/dependencies-0-blue)](package.json)
[![license](https://img.shields.io/badge/license-MIT-green)](LICENSE)
[![docs](https://img.shields.io/badge/docs-%E4%B8%AD%E6%96%87%20%7C%20English-blue)](README.en.md)

简体中文 | [English](README.en.md)

![评审团终端演示](docs/terminal.svg)

> Pingshentuan (评审团) is a zero-dependency Node.js CLI that sends one document to multiple LLMs for independent review, anonymized cross-critique, and a chairman-merged final revision checklist — with follow-up verification, consensus stats, a polished dark/light HTML report, MCP server, GitHub Action and a programmatic API. Works with any OpenAI-compatible endpoint (DeepSeek, Qwen, Kimi, GLM, Doubao, Hunyuan, OpenAI, OpenRouter, Ollama/vLLM local models, ...).

---

## 为什么做这个

只问一个模型，评审结果很容易带上有偏见的盲区；同时问五六个模型，结果又是几份格式各异的长文，汇总本身就要花掉一小时。

「评审团」把这件事变成一条命令——而且能**追踪修改**：

```text
                    ┌─ 评审 A（独立评审） ─┐
 你的文档 ─────────┼─ 评审 B（独立评审） ─┼─→ 匿名交叉质疑 ─→ 主席汇总 ─→ final-review.md / report.html
                    └─ 评审 C（独立评审） ─┘
                                                    │
 修改稿.md ──( --follow-up 上轮报告 )──→ 逐条核销：已解决 / 部分解决 / 未解决 + 新问题
```

- **独立评审**：每个模型各写各的，避免互相影响（P0 / P1 / P2 分级 + 位置 + 建议 + 结构化 JSON）。
- **交叉质疑**：每个模型拿到**匿名化**的其他评审意见，指出同意什么、反对什么、还漏了什么。
- **主席汇总**：主席模型合并重复观点、仲裁分歧，输出唯一一份带优先级和行动清单的终审意见。
- **复审**：把修改稿交给同一套流程，自动核销上一轮的每一条问题并给出解决率。
- **看得见**：`report.html` 单文件可视化报告 + `meta.json` 里的共识度统计 + 全程原文留痕。

适合评审：需求文档 / PRD、论文与开题报告、比赛方案与计划书、路演材料、简历、复盘报告……任何 Markdown 或纯文本文档。

## 界面预览

桌面端（Electron，`desktop/`，v0.14.0 实际运行截图；示例内容来自本地 mock 模型）：

| 新建评审（浅色） | 逐 AI 实时过程与思考过程 |
| --- | --- |
| ![新建评审](docs/screenshots/compose.png) | ![逐 AI 实时过程](docs/screenshots/live-process.png) |
| **评审结果与逐 AI 过程回看** | **深色模式** |
| ![评审结果](docs/screenshots/result.png) | ![深色模式](docs/screenshots/dark.png) |
| **历史报告（含「过程」回看）** | **模型与接入（快速接入向导 / Agent 直接接入）** |
| ![历史报告](docs/screenshots/history.png) | ![模型与接入](docs/screenshots/settings.png) |

## 特性

- **零第三方依赖**：纯 Node.js 原生实现（`fetch` + `node:test`），不装任何 npm 包
- **任意 OpenAI 兼容接口**：内置 13 个预设（DeepSeek / Qwen / Kimi / GLM / 豆包 / 混元 / MiniMax / 硅基流动 / ModelScope / OpenAI / OpenRouter / Ollama / vLLM），也可填任意自定义 `baseUrl`；Ollama / vLLM 本地模型无需 API Key
- **三轮评审 + 复审**：独立评审 → 匿名交叉质疑 → 主席汇总；`--follow-up` 逐条核销上一轮问题并计算解决率
- **模板与维度**：6 种文档模板（`general / prd / paper / pitch / resume / report`）× 8 个关注维度（逻辑、事实、合规、指标、结构、可行性、竞争、文风）
- **结构化结果与共识度**：自动解析评审与主席输出的 JSON，统计共识问题、共识率、分歧、行动项、P0/P1/P2 分布
- **断点续跑 + 跨运行缓存**：`--resume` 只补失败/缺失的调用；相同提示词与参数的调用默认命中本地缓存（`--no-cache` 可关闭）
- **超长文档分块评审**：超过 `maxInputChars` 时按标题切块分别评审再合并，不再直接截断
- **多模态图片输入**：图片可直接作为评审对象，或用 `--image` 与文档一起附带（png / jpg / webp / gif，本地路径 / URL / data URL）；按 OpenAI 兼容的 `image_url` content parts 发送给视觉模型，`vision: false` 的评审自动降级为纯文本并注明
- **Word 输入与导出**：`.docx` 自动提取正文（可选 `--docx-images` 同时提取内嵌图片作为多模态输入）；评审结束自动生成 `final-review.docx`；`serve` 提供 md / html / docx 下载端点
- **文件夹与压缩包输入**：直接评审整个文件夹或 `.zip`——自动收集其中的 Markdown / 纯文本 / 代码文件 / `.docx` / HTML（转纯文本），跳过依赖目录（`node_modules` / `.git` / `dist` 等）、隐藏文件与二进制，合并为一份「文档集合」；其中的图片自动作为多模态附件（受 `maxImages` 限制）；防 zip-slip 与压缩炸弹（先过滤再解压）
- **端口自动分配**：`serve` 端口被占用时自动顺延到下一个可用端口并打印实际地址；`--port auto` 由系统分配空闲端口
- **成本预估与预算闸门**：内置参考价 + 可配置价格表；`--dry-run` 打印费用上限预估，运行后 `meta.json → cost` 记录分阶段 / 分模型估算与缓存节省，`--budget` 预计超支时在阶段间中止
- **本地规则检查（Lint）**：不消耗模型调用的确定性检查（标题跳级 / 重复 / 空章节、列表符号混用、编号断号、占位词、表格列不一致、超长段落、未闭合代码块），写入 `lint.md` 并展示在报告里
- **双稿对比**：`pingshentuan compare a.md b.md` 分别评审两稿，并由主席模型给出综合对比结论与胜负判断
- **Web 控制台**：`pingshentuan ui` 在浏览器里发起评审（含图片上传、自选评审模型与主席）、查看历史、一键下载 Word / MD / HTML；配套 `export`、`history` 命令行
- **独立桌面端（Electron）**：[desktop/](desktop/README.md) —— 无边框窗口 + 侧边栏三页式重设计界面（新建评审 / 历史报告 / 模型与接入）、原生文件选择与菜单；`npm run build` 生成 Windows 便携版 exe，用户下载双击即用
- **桌面端任务栏 + 逐 AI 过程可视化**：侧栏「任务」实时列出进行中 / 排队 / 已完成 / 失败的任务（点击切换查看、可清空已完成）；主页面按阶段展示每位 AI 的卡片（等待中 → 思考中 → 完成·耗时），每个 AI 一完成即可看到其**思考过程（reasoning）与评审意见**（独立评审 / 交叉质疑 / 主席汇总），历史报告也支持「过程」一键回看
- **统一数据目录**：评审报告、对比结果、缓存与临时文件默认全部落在 `D:\Pingshentuan\`（`reports\` / `cache\` / `tmp\`），不在当前工作目录散落；用 `--out` 或 `PINGSHENTUAN_HOME` 可改
- **编辑器集成**：内置 Obsidian 插件与 VS Code 扩展（[integrations/](integrations/)），在笔记 / 编辑器里直接评审与复审
- **精致的 HTML 报告**：单文件 `report.html`，Apple 风格卡片、深浅色自适应、响应式、打印友好、零外部资源、完整 XSS 转义
- **中英双语**：`--lang en` 切换提示词、示例与报告语言
- **可接入智能体**：内置零依赖 MCP Server（5 个工具）、本地 HTTP API（REST + OpenAI 兼容 shim + Web 控制台）、CLI、Node 库、GitHub Action
- **可靠**：并发控制、超时、429/5xx/网络错误自动重试退避、单模型失败隔离、全失败保留现场
- **不配 Key 也能试**：`--demo` 用本地模拟模型跑通完整流程（含复审、英文、HTML 报告）

## 快速开始

要求：Node.js >= 18（无其他依赖）。

```bash
# 方式一：克隆后直接运行
git clone https://github.com/1aaahyz/pingshentuan.git
cd pingshentuan
node bin/pingshentuan.js --help

# 方式二：安装为全局命令（npm link 用于本地仓库，npm install -g 用于已发布版本）
npm link
pingshentuan --help
```

### 一键接入（推荐）

不想手动改两个文件：一条命令选模板、填 Key，配置与 Agent 接入模板全部自动生成。

```bash
pingshentuan setup                                    # 交互式向导：选模板 → 填 API Key
pingshentuan setup --profile starter --key deepseek=sk-xxx
pingshentuan setup --providers deepseek,qwen --key deepseek=sk-xxx --key qwen=sk-yyy --check
```

- **接入模板**：`starter`（DeepSeek + Qwen + Kimi）、`lean`（DeepSeek + Qwen）、`local`（Ollama + vLLM，无需 Key）、`overseas`（OpenAI + OpenRouter），或用 `--providers` 自选；`--model deepseek=deepseek-reasoner` 可覆盖模型名，`--chair Qwen` 指定主席
- **自动写出 / 合并**：`council.config.json`（保留已有 `options` / `prompts`）、`.env`（只更新/追加所填 Key，保留其它行与注释；Key 不会写进配置）
- **自动生成 Agent 接入模板** `pingshentuan-integrations/`：
  - `mcp.json`：MCP 客户端配置（本机绝对路径已填好，合并进 Qoder / Claude Code / OpenCode 的 `mcpServers` 即可）
  - `review-docs.yml`：GitHub Action 工作流（复制到 `.github/workflows/`，按 README 配 Secrets）
  - `README.md`：合并步骤说明
- 选项：`-o/--out <目录>`、`--env <路径>`、`--no-agent`（不生成模板）、`--install-agent`（保存后直接写入本机 Agent 的 MCP 配置）、`--check`（保存后立即连通性测试）
- **图形化向导**：桌面端「模型与接入 → 快速接入向导」勾选服务商、填 Key 保存即可（Web 控制台同源接口 `GET/POST /api/setup`；演示模式下会提示先退出演示模式）

### Agent 直接接入（MCP / 提示词）

让 Qoder、Claude Code、Codex、OpenCode 等 Agent 在对话里直接用评审团——不用手动合并 `mcp.json`：

```bash
pingshentuan agent list                       # 检测本机已安装的 Agent 客户端与接入状态
pingshentuan agent install                    # 写入已检测客户端的 MCP 配置（auto）
pingshentuan agent install --target project   # 或写当前项目 .mcp.json（Qoder / Claude Code 等自动读取）
pingshentuan agent install --target all       # 已检测客户端 + 当前项目 .mcp.json
pingshentuan agent prompt                     # 打印可粘贴给任意 Agent 的提示词
pingshentuan agent uninstall                  # 一键撤销（只移除 pingshentuan 自身）
```

- **支持目标**：`qoder-cn`（Qoder CN IDE → `~/.qoder-cn/mcp.json`）、`workbuddy`（腾讯 WorkBuddy → `~/.workbuddy/mcp.json`）、`codebuddy`（腾讯 CodeBuddy → `~/.codebuddy/mcp.json`）、`qoder`（Qoder 国际版 CLI → `~/.qoder/settings.json`）、`claude-code`（`~/.claude.json`）、`cursor`、`codex`（`~/.codex/config.toml`）、`opencode`、`windsurf`、`claude-desktop`、`gemini`、`project`（项目级 `.mcp.json`）、`vscode`（`.vscode/mcp.json`）
- **国内客户端说明**：Qoder CN 保存后回到「MCP 服务 → 我的服务」即可看到 `pingshentuan`；WorkBuddy 写入后需在「连接器」页点一次「信任」；**豆包 / 千问办公** 等只能在应用内添加连接器的客户端：启动桌面端或 `pingshentuan serve`，新建自定义连接器选 **HTTP（Streamable HTTP）**，URL 填 `http://127.0.0.1:8787/mcp`（也可选 STDIO，命令 / 参数 / 环境变量见 `pingshentuan agent prompt` 的「方式三」）
- **安全合并**：写入前原文件首次备份为 `*.pingshentuan.bak`，保留你已有的其它 MCP 条目；重复执行幂等；现有 JSON 解析失败时跳过并报错，绝不覆盖
- **接入后**：重启 / 重载 Agent（Qoder CLI 可 `/mcp reload`），即可直接调用 `review_document`、`compare_documents`、`list_models`、`list_reports`、`get_report`
- **不想配 MCP**：把 `pingshentuan agent prompt`（或 `pingshentuan-integrations/agent-prompt.md`）的内容粘贴给任意 Agent，它会通过命令行 / OpenAI 兼容接口调用评审团
- **桌面端**：「模型与接入 → Agent 直接接入」可一键写入 / 移除 / 复制提示词；打包版内置 Node 运行时（`ELECTRON_RUN_AS_NODE=1`），用户机器无需安装 Node
- 一条命令完成「配置 + 接入」：`pingshentuan setup --profile lean --key deepseek=sk-xxx --install-agent`

### 第一步：生成配置

```bash
pingshentuan init
```

会在当前目录生成 `council.config.json`（默认评审 DeepSeek / Qwen / Kimi，主席 DeepSeek）和 `.env.example`。

### 第二步：填 Key 并自检

```bash
cp .env.example .env    # Windows PowerShell: Copy-Item .env.example .env
# 编辑 .env，填入至少一个模型的 API Key（如 DEEPSEEK_API_KEY=sk-xxx）
pingshentuan doctor
```

也可以把变量直接加到系统环境变量里（本地 Ollama 等预设无需 Key）。

> **API 接入推荐** ——「稳定的中转 + 顺畅的网络，让每一位评审准时到场。」
>
> <a href="https://api.yhlxj.ai/8eB196" target="_blank" rel="noopener noreferrer" style="color:#86868b;text-decoration:underline">中转站推荐</a>　·　<a href="https://maomaoyun.org/#/register?code=Rl2kdIof" target="_blank" rel="noopener noreferrer" style="color:#86868b;text-decoration:underline">梯子推荐</a>
>
> 第三方推荐链接（含邀请码），仅供参考。也可以打开可视化接入指南：[docs/api-access.html](docs/api-access.html)（本地用浏览器打开）。

### 第三步：评审你的文档

```bash
pingshentuan review 我的方案.md
```

终端会实时显示每个环节的进度、最终速览与产物位置：

```text
评审团 v0.3.0
文档：我的方案.md（4,120 字）　标题：《XX 项目方案》
评审：DeepSeek、Qwen、Kimi　主席：DeepSeek　轮次：2　语言：zh

① 独立评审（3 个模型）
  ✓ DeepSeek (deepseek-chat) · 21.4s
  ✓ Qwen (qwen-plus) · 9.8s
  ✓ Kimi (moonshot-v1-auto) · 14.2s
② 交叉质疑（匿名互评）
  ...
③ 主席汇总（DeepSeek）
  ✓ DeepSeek (deepseek-chat) · 26.7s

评审团速览
  评审发现  DeepSeek P0×2 P1×3 P2×1　Qwen P0×1 P1×4 P2×2　Kimi P0×2 P1×2 P2×2
  主席结论  revise　共识问题 3/5（共识率 60%）　分歧 1　行动项 5　P0×2 P1×2 P2×1

报告已生成：.../reports/我的方案-20261216-183000/final-review.md
  ├─ report.html       可视化报告（浏览器打开）
  ├─ final-review.docx Word 文档
  ├─ final-review.md     合并评审意见
  ├─ reviews/            各评审独立输出
  ├─ critiques/          交叉质疑输出
  ├─ 00-input.md         本次评审的文档副本
  └─ meta.json           运行元数据（耗时、用量、状态、共识度统计）
```

### 不想配 Key？先看演示

```bash
pingshentuan review examples/demo-doc.md --demo
```

`--demo` 不读取配置、不联网、不需要任何 API Key，用三个模拟评审 + 模拟主席跑通完整流程。

示例报告（浏览器打开 `report.html` 效果最佳）：

| 示例 | 说明 |
| --- | --- |
| [examples/sample-report](examples/sample-report/report.html) | 中文演示报告（含 `report.html`） |
| [examples/sample-report-en](examples/sample-report-en/report.html) | 英文演示报告（`--lang en`） |
| [examples/sample-followup-report](examples/sample-followup-report/report.html) | 复审演示报告：对 [demo-doc-v2.md](examples/demo-doc-v2.md) 的逐条核销 |
| [examples/qwen-council-sample](examples/qwen-council-sample/report.html) | 真实模型评审示例（qwen-plus + qwen-max，`--template prd --focus metrics,feasibility`） |

> 前三份由演示模式生成，内容为本地模拟输出，仅用于展示结构与格式；最后一份为真实模型调用结果。

## 评审模板与关注维度

按文档类型切换评审口径，并聚焦你关心的维度：

```bash
pingshentuan review 开题报告.md --template paper --focus logic,facts
pingshentuan review 路演稿.md --template pitch --focus competitive,feasibility
```

| `--template` | 适用文档 | 重点 |
| --- | --- | --- |
| `general`（默认） | 任意文档 | 通用严格评审 |
| `prd` | 需求文档 / PRD | 用户与场景、可量化目标、范围与优先级、核心流程、验收标准、风险合规 |
| `paper` | 论文 / 研究报告 | 研究问题与贡献、方法与数据、论证链条、引用、创新点、过度外推、图表一致 |
| `pitch` | 路演 / 商业计划 | 痛点真实性、差异化、商业模式、市场规模可信度、壁垒、团队可行性 |
| `resume` | 简历 / 个人陈述 | 岗位匹配、量化成果（STAR）、空话与夸大、信息密度、时间线 |
| `report` | 总结 / 复盘报告 | 事实与数据、归因逻辑、现象与原因、经验可迁移、下一步计划 |

| `--focus` | 维度 | 说明 |
| --- | --- | --- |
| `logic` | 逻辑 | 论证链条、因果推断、前后一致性、以偏概全 |
| `facts` | 事实 | 数据、时间、人名、引用、法条等可核查信息是否准确 |
| `compliance` | 合规与风险 | 隐私、数据安全、法律与资质、伦理风险 |
| `metrics` | 目标与指标 | 目标是否可量化、指标口径、验收标准 |
| `structure` | 结构与表达 | 层次、详略、术语一致、冗余与歧义 |
| `feasibility` | 可行性与成本 | 排期、资源、预算、依赖与落地风险 |
| `competitive` | 市场与竞争 | 用户、替代方案、差异化、壁垒 |
| `writing` | 文风与可读性 | 空话套话、翻译腔、清晰度 |

`--focus all` 选中全部维度。也可以在配置里设置 `options.template` 与 `options.focus`（字符串或数组）。

## 自定义提示词

想按自己的视角或关注点评审，直接给评审团一段「附加要求」即可（上限 8000 字）：

```bash
pingshentuan review 方案.md --prompt "请以投资人视角评审，重点看商业模式与壁垒"
pingshentuan review 论文.md --prompt-file 我的评审要求.md
pingshentuan compare 旧版.md 新版.md --prompt "对比时重点看目标与指标"
```

- **作用范围**：同一段提示词会以「【用户附加要求】」附在**独立评审、复审、主席汇总**（以及双稿对比的综合判断）的提示词末尾；**不会注入交叉质疑**，保持匿名互评的中立性
- **其他入口**：配置 `options.customPrompt`；MCP `review_document` / `compare_documents` 的 `prompt` 参数；HTTP `POST /api/review` 的 `prompt` 字段；Web 控制台与桌面端界面的「自定义提示词（可选）」输入框
- 与配置里的 `prompts` 不同：`prompts` 是**完整替换**某阶段的提示词模板文件；`--prompt` 是**追加要求**，不影响内置结构（分级、JSON 汇总、匿名互评等）
- 记录在 `meta.json → options.customPrompt`，`report.html` 标题区有「自定义提示词」标签（悬停看全文）；`--dry-run` 的提示词预览也会展示

## 输入格式：文本 / Word / 图片 / 文件夹 / 压缩包

| 输入 | 用法 |
| --- | --- |
| Markdown / 纯文本 | `pingshentuan review 方案.md`（任何 UTF-8 文本文件） |
| Word（`.docx`） | `pingshentuan review 方案.docx` —— 自动提取正文、段落与表格文本；加 `--docx-images` 会同时提取文档内嵌图片作为多模态输入 |
| 图片（被评审对象） | `pingshentuan review 设计稿.png` —— 直接把图片作为评审对象（png / jpg / webp / gif） |
| 文档 + 图片附件 | `pingshentuan review 方案.md --image 原型图.png --image 首页.jpg` —— `--image` 可重复，接受本地路径、`http(s)://` URL 或 `data:image/...` |
| 文件夹 | `pingshentuan review ./docs` —— 递归收集文档 / 代码 / `.docx` / HTML，合并为「文档集合：docs」再评审；文件夹里的图片作为多模态附件（最多 `maxImages` 张） |
| 压缩包（`.zip`） | `pingshentuan review 资料.zip` —— 无需解压，直接读取 zip 并收集；`__MACOSX`、隐藏文件、`..` 等不安全路径自动跳过（`.rar` / `.7z` / `.tar` 请先解压或改打包为 `.zip`） |

- **文档集合**：文件夹 / 压缩包会被整理成一份 Markdown——开头是来源、收录数量、忽略统计与文件清单，随后每个文件独立一节（`## 文件 i / N：路径`），之后照常走独立评审 → 交叉质疑 → 主席汇总；`meta.json → document.name` 记录文件夹名 / 压缩包名，`title` 为「文档集合：xxx」。
- **收集规则**：纳入 `.md / .markdown / .mdx / .txt / .rst / .tex / .csv / .json / .yaml / .yml / .xml / .html / .htm`（HTML 去标签转纯文本）、常见代码文件（`.js / .ts / .py / .go / .java / .vue / .sql` 等）、`.docx`、图片；跳过 `node_modules` / `.git` / `dist` / `build` / `target` / `__pycache__` / `.venv` 等目录、以 `.` 开头的隐藏文件、Office 锁文件（`~$*`）与二进制文件。
- **限额与安全**：默认最多 300 个文件、单文件 2MB、正文合计 8MB、zip 本体 64MB；超限文件会被跳过并在「已忽略」与 warnings 中提示；zip 条目先按路径 / 扩展名 / 大小过滤再解压（不解压无关大文件，防压缩炸弹），`.docx` 内嵌图片在开启 `--docx-images` 时一并附带。
- 图片以 OpenAI 兼容的 `content: [{type:"text"...}, {type:"image_url", image_url:{url:"data:image/...;base64,..."}}]` 形式发送给**视觉模型**（如 Qwen-VL 系列等 — 把评审的 `model` 换成你账号可用的视觉模型即可）；主席与复审同样会收到图片。
- 某个评审不想/不能看图？在 `council.config.json` 对应评审里加 `"vision": false`：该评审只收文本，并收到一条「附带了 N 张图片但未发送」的说明。
- 默认限制：最多 **6 张**图片、单张 **4MB**（`options.maxImages` / `options.maxImageBytes` 可调）；超出会给出明确错误或被忽略并警告。
- 图片副本保存在报告目录 `inputs/`；`meta.json` 记录每张图的名称、类型、字节数与 sha256；`report.html` 会展示图片缩略图。
- 暂不支持 `.pdf` / `.doc`（会提示先导出为 `.docx` / Markdown / 纯文本）。

## 导出与下载：Markdown / HTML / Word / PDF

每次评审自动生成：

| 文件 | 说明 |
| --- | --- |
| `final-review.md` | 合并评审意见（Markdown 源文件，可自由复制/版本管理） |
| `report.html` | 单文件可视化报告（`--no-html` 关闭） |
| `final-review.docx` | **Word 文档**（`--no-docx` 或 `options.docx: false` 关闭）：标题/小标题、加粗斜体、行内代码、列表、任务清单（☐/☑）、表格、引用、代码块、分隔线，标题页含文档标题与评审信息 |
| `report.html` → PDF | 当前不直接生成 PDF 文件；用浏览器打开 `report.html` 后「打印 → 另存为 PDF」即可得到排版完整的 PDF（报告自带打印样式） |

HTTP 服务提供统一的下载端点（`Content-Disposition: attachment`，带 UTF-8 文件名）：

```bash
curl -OJ "http://127.0.0.1:8787/api/reports/<run>/export?format=md"     # Markdown
curl -OJ "http://127.0.0.1:8787/api/reports/<run>/export?format=html"   # HTML
curl -OJ "http://127.0.0.1:8787/api/reports/<run>/export?format=docx"   # Word（文件缺失时按需即时生成）
```

## 复审模式（Follow-up）

改完一稿，想确认「上一轮的问题到底解决了没有」：

```bash
pingshentuan review 修改稿.md --follow-up reports/我的方案-20261216-183000
```

- 自动从上轮报告提取**待核销清单**（优先 `meta.json` 中的结构化问题，其次内联 JSON，最后回退到 Markdown 行动清单 `- [ ]`；兼容 v0.1 报告）
- 每个评审逐条核销：**已解决 / 部分解决 / 未解决** + 依据，同时找出新引入的问题
- 主席输出《上轮问题核销总表》与复审结论，`meta.json` 记录 `stats.followUp`（解决率、各项数量）
- 终端「评审团速览」显示：`复审核销  已解决 x · 部分解决 y · 未解决 z（解决率 N%）`
- 支持任意组合：`--rounds 1|2`、`--only`、`--chair`、`--template`、`--focus`、`--lang`

`--follow-up` 可接受上一轮的报告目录或其中的 `final-review.md`。示例见 [examples/sample-followup-report](examples/sample-followup-report/report.html)。

## 结构化结果与共识度

评审与主席被要求以 `json` 代码块输出结构化结果（如 `findings[]`、`issues[].raisedBy`、`disputes[]`、`actions[]`、复审的 `checklist[]`）。程序会：

- 把各评审的 P0 / P1 / P2 数量、主席的共识问题 / 个别问题 / 共识率 / 分歧 / 行动项写入 `meta.json` 的 `stats`
- 在 `final-review.md` 中**剥离** JSON 块，保持正文干净可读（各评审原文 `reviews/*.md` 保留原始完整输出）
- 主席没有按格式输出时不会报错，`stats.chairman.parsed` 为 `false`，报告正文照常生成

## 断点续跑与缓存

- **续跑**：某次运行有模型超时 / 限流导致失败？重新运行同一条命令并加上 `--resume`：

  ```bash
  pingshentuan review 我的方案.md --resume reports/我的方案-20261216-183000
  ```

  已成功的评审、质疑、主席结果直接复用（`↺ 已复用`），只补失败或缺失的调用。会校验文档 sha256，避免把不同文档混进同一报告；轮次等设置默认继承上次运行。

- **缓存**：相同模型 + 提示词 + 参数（temperature / maxTokens）的调用结果会缓存到 `.pingshentuan-cache/`，重复运行或微调参数重跑时直接命中（`✓（缓存）`），省钱省时。用 `--no-cache` 或配置 `options.cache: false` 关闭，缓存目录可用 `options.cacheDir` 修改。演示模式不写缓存。

## 超长文档分块

文档超过 `maxInputChars`（默认 60000 字）时，默认按 Markdown 标题拆成多块（`options.chunkLongDocs: true`）：

- 每个评审对每一块分别评审，再合并为该评审的完整输出（`reviews/<n>-<name>.md` 中标注「第 k 部分」）
- 交叉质疑与主席阶段不再重复发送全文，而是发送文档标题大纲 + 各评审意见，避免上下文超限
- `meta.json` 记录 `document.chunked: true` 与 `chunks` 列表
- 若设置 `chunkLongDocs: false`（或复审模式），超出部分仍按旧行为截断并在终端警告

## 双稿对比（compare）

两版方案拿不定主意，或者想横向比较两份不同文档：

```bash
pingshentuan compare 旧版.md 新版.md
pingshentuan compare 方案A.md 方案B.md --template prd --focus metrics,feasibility
```

- 用同一套配置与参数分别完整评审 A、B 两稿（各自都有 `report.html` / `final-review.docx` / `stats`）
- 再由主席模型对比两份评审摘要，输出《双稿对比结论》：综合判断（谁更成熟）、关键差异、共同问题、下一步建议，并在末尾给出 `{"winner":"A|B|tie","confidence":...,"reason":...}`
- 产出目录 `reports/compare-<A>-vs-<B>-<时间>/`：`compare.md`、`compare.json`、`a/`、`b/`；终端打印「双稿对比速览」表格
- 综合对比若调用失败不会影响两稿各自的报告，`compare.md` 仍会给出客观指标对比

## 本地规则检查（Lint）

每次评审（输入含文本时）会自动跑一层**确定性规则检查**，不消耗模型调用，仅作结构提示：

- 检查项：标题层级跳级、多个 H1、重复标题、空章节、无序列表符号混用、有序列表起始 / 断号、占位词（TODO / TDD / 待定 / 待补充…）、表格列数与表头不一致、超长段落（>600 字）、未闭合代码块
- 结果写入报告目录 `lint.md`，存进 `meta.json → lint`，渲染进 `report.html` 的「本地规则检查」卡片，并在终端「评审团速览」显示条数
- 用 `--no-lint` 或配置 `options.lint: false` 可关闭

## 成本预估与预算

- **参考价**：内置一张近似参考价表（美元 / 百万 tokens：`deepseek-chat`、`qwen-plus/max/turbo`、`qwen3-vl-plus`、`gpt-4o-mini`、`gpt-4.1-mini`、`moonshot`、`glm-4-plus/flash` 等，**仅用于量级估算，以官方账单为准**）；可用 `options.pricing`（数组 `{match,input,output}` 或对象 `{ "模型名": {input,output} }`，匹配为不区分大小写的子串）覆盖或补充；`options.currency` 默认 `USD`（`CNY` 显示 ¥）
- **`--dry-run`**：在评审计划中显示 `预估费用上限`（按文档长度与 `maxTokens` 估算的调用上限）
- **运行后**：`meta.json → cost` 记录 `total`、缓存/复用节省 `saved`、`byStage`、`byModel`、逐次调用明细与未计价模型；终端速览与 `report.html` 标题区展示「费用估算」
- **预算闸门**：`--budget <金额>`（或 `options.budget`）会在每个阶段完成后检查累计估算费用，超支即在进入下一阶段前中止（已完成部分与 `meta.json` 保留）；最终阶段完成后若略超预算只给出警告

## Web 控制台（ui / serve）、export 与 history

```bash
pingshentuan ui --port 8787          # 等价于 serve；浏览器打开 http://127.0.0.1:8787/
```

- **控制台**（`/`、`/ui`、`/dashboard`）：发起评审（路径 / 粘贴文本 / 上传图片附件，模板、维度、轮次、语言）、加载模型与服务状态、历史报告列表（搜索 / 查看 / 下载 Word / MD）、结果区一键打开可视化报告或下载
- 启动 `--token` 时：控制台页面本身可打开，右上角填访问令牌后所有 API 请求自动带 `Authorization: Bearer …`
- **`pingshentuan export <报告目录> [--format docx|md|html] [-o <输出文件>]`**：本地导出指定报告（`docx` 缺失时按需即时生成）
- **`pingshentuan history [--out reports] [--search 关键词] [--limit n] [--json]`**：列出历史报告（时间、结论、复审/demo 标记），支持搜索与 JSON 输出

## 独立桌面端（Electron）

想要"像普通软件一样双击打开"的体验，仓库的 `desktop/` 提供独立桌面应用（Windows / macOS / Linux）：

```bash
cd desktop
npm install          # 仅安装 Electron 与打包器（devDependencies，不影响根项目的"零依赖"）
npm start            # 开发运行（真实模型模式）
npm run start:demo   # 演示模式：不调用真实 API
npm run build        # 生成便携版：desktop/dist/Pingshentuan-win32-x64/Pingshentuan.exe
```

- **界面**：无边框窗口 + 自绘标题栏/窗口按钮；深墨蓝渐变侧边栏（分组导航 / 状态卡）+ 极光渐变画布 + 玻璃卡片；新建评审页含文档拖放区、「本次评审」摘要（评审头像 + 轮次 / 模板 / 主席）与「评审流程」三步图示；原生「选择本地文件…」与原生菜单（打开配置目录 / 报告目录 / 演示模式开关 / 重启应用 / API 接入指南）
- **评审界面**：**自选本次评审团与主席**（多选已配置的模型 / Agent，缺 Key 有标注；主席可选任意已配置模型）、拖拽文档进卡片、`Ctrl/⌘+Enter` 快速开始、自动记住上次设置；结果卡片展示结论、评审团每位耗时（✓/✗）、统计卡与「用修改稿复审」入口；历史报告支持一键「复审」
- **任务栏与逐 AI 过程**：侧栏「任务」显示正在运行（阶段 + 计时）与已完成 / 失败的任务，可点击切换查看；评审中主区域实时展示阶段步骤条与每位 AI 的卡片——**思考过程**（模型返回的 `reasoning_content`，演示模式也带演示思考）与**评审意见 / 交叉质疑 / 汇总意见**随各 AI 完成逐个出现；完成后结果卡片保留完整「评审与思考过程（逐 AI）」；历史报告「过程」按钮可回看逐 AI 过程
- **运行方式**：Electron 主进程直接 `import` 本地 `src/server.js` 启动本机服务，再加载重设计后的桌面界面（`/app`）；**没有后端、账号或费用**，模型 Key 填在本机配置目录的 `.env` 里
- **数据目录**：默认 `D:\Pingshentuan\`（`reports\` / `cache\` / `tmp\` 以及 `council.config.json` / `.env`）；首次启动自动创建，非 Windows / 无 D 盘时回退 `~/Pingshentuan`，可用 `PINGSHENTUAN_HOME` 覆盖
- **对作者"没影响"**：把 `desktop/dist/Pingshentuan-win32-x64/` 打成 zip 传到 GitHub Releases 即可；GitHub Releases 免费、无服务器成本，你不再更新旧版本也能一直用。注意未签名的 exe 首次运行会有 SmartScreen 提示；便携版约 200+ MB（Electron 固有体积）
- 不想打包也没关系：浏览器控制台 `pingshentuan ui`、Obsidian / VS Code 集成、CLI 都在

## 编辑器集成：Obsidian / VS Code

- **Obsidian 插件**：[integrations/obsidian/pingshentuan](integrations/obsidian/pingshentuan/README.md) —— 命令面板执行「评审当前笔记 / 复审当前笔记（对比最近一次报告）/ 打开最近报告」，结果写入新笔记并可在浏览器打开 `report.html`
- **VS Code 扩展（最小版）**：[integrations/vscode](integrations/vscode/README.md) —— 编辑器右键「评审团：评审当前文件」，完成后一键打开 HTML 报告 / Word
- 两者都通过调用本地 `pingshentuan` CLI 工作（在设置里填 `bin/pingshentuan.js` 的绝对路径最稳），配置与 Key 复用 CLI 的 `council.config.json` / `.env`

## 可视化报告 `report.html`

每次评审默认在报告目录生成单文件 `report.html`（`--no-html` 或 `options.html: false` 可关闭）：

- **零外部资源**：CSS / JS / 图标全部内联，离线可看、可直接分享
- **默认自动深浅色**：跟随系统 `prefers-color-scheme`，右上角可手动切换并记住偏好
- **信息结构**：标题与结论标签 → 四张统计卡（共识问题 / 分歧 / 行动项 / 共识率，复审时为解决率）→ 评审团构成表 → 输入图片缩略图（如有）→ 本地规则检查 → 渲染后的合并评审意见 → 可折叠的各评审独立输出与交叉质疑原文
- **安全**：所有用户与模型内容先转义再渲染（自带的零依赖 Markdown 渲染器不会输出原始 HTML），不会执行文档里的脚本
- **响应式与打印样式**：手机可读，打印/导出 PDF 时隐藏导航与阴影

## 接入智能体与代码调用

### 方式一：MCP Server（推荐给智能体）

```bash
pingshentuan mcp -c /abs/path/council.config.json --env /abs/path/.env
```

通过 **stdio** 提供 MCP 协议（JSON-RPC，按行分隔）：stdout 只输出协议消息，日志走 stderr。用 `--print-config` 可直接生成客户端配置片段：

```bash
$ pingshentuan mcp --print-config
{
  "mcpServers": {
    "pingshentuan": {
      "command": "node",
      "args": ["/abs/path/to/bin/pingshentuan.js", "mcp", "-c", "/abs/path/to/council.config.json", "--env", "/abs/path/to/.env"]
    }
  }
}
```

提供的工具：

| 工具 | 参数 | 说明 |
| --- | --- | --- |
| `review_document` | `path` 或 `text`（二选一）、`name`、`rounds`、`only`、`chair`、`template`、`focus`、`lang`、`prompt`、`followUp`、`outDir` | 运行完整评审，返回最终意见、报告路径、共识度统计与 HTML 报告路径；`followUp` 传上一轮报告目录名 / 路径即进入复审 |
| `list_models` | 无 | 列出配置的评审、主席与 Key 状态 |
| `list_reports` | `outDir`（可选） | 列出已生成的报告（按时间倒序，含结论与是否复审） |
| `get_report` | `run`、`outDir`（可选） | 读取某次报告的 `final-review.md` 全文（防目录穿越） |
| `compare_documents` | `pathA`/`pathB` 或 `textA`/`textB`、`rounds`、`only`、`chair`、`template`、`focus`、`lang`、`prompt`、`outDir` | 双稿对比评审，返回 `compare.md` 全文与胜负判断 |

### 方式二：命令行（任何能执行 shell 的智能体）

```bash
pingshentuan review 文档.md --out 报告目录
```

从 stdout 读取「报告已生成：<路径>」，再读取 `final-review.md`、`report.html`、`meta.json`；退出码 `0/1/2` 可用于判断结果。

### 方式三：Node 库

```js
import { runCouncil, loadConfig } from "pingshentuan";

const config = loadConfig("./council.config.json");
const result = await runCouncil({
  docText: "# 我的方案\n...",
  docName: "我的方案.md",
  config,
  outRoot: "reports",
  overrides: { options: { rounds: 1, template: "prd", focus: ["logic", "metrics"] } },
  followUpTarget: null, // 复审时传上一轮报告目录
  resumeDir: null,      // 续跑时传报告目录
});
console.log(result.finalPath, result.htmlPath, result.stats.chairman.consensusRate);
```

完整导出列表见 [src/index.js](src/index.js)（配置、评审编排、MCP、Markdown 渲染、HTML 报告、统计等）。

### 方式四：HTTP API（REST + OpenAI 兼容 shim）

```bash
pingshentuan serve --port 8787          # 端口被占用会自动顺延并打印实际地址
pingshentuan serve --port auto          # 由系统分配空闲端口
```

- REST：`POST /api/review`（支持 `text`/`path`/`.docx`/`images`/`docxImages`）、`GET /api/reports`、`GET /api/reports/<run>`、`GET /api/reports/<run>/html`、`GET /api/reports/<run>/export?format=md|html|docx`、`GET /api/models`、`GET /health`
- OpenAI 兼容：`POST /v1/chat/completions`（取最后一条 user 消息作为文档，返回 `chat.completion` 格式的合并评审意见）、`GET /v1/models`
- 默认只监听 `127.0.0.1`；用 `--token` 或环境变量 `PINGSHENTUAN_TOKEN` 可启用 Bearer 鉴权；`--demo` 供联调
- 请求/响应字段、curl 示例与错误码见 [docs/http-api.md](docs/http-api.md)

```bash
curl -s http://127.0.0.1:8787/api/review \
  -H "content-type: application/json" \
  -d '{"path":"docs/design.md","template":"prd","focus":["logic","metrics"]}'
```

### 方式五：GitHub Action

把评审放进 PR 的 CI：Job Summary 直接展示最终评审意见，完整报告作为 artifact 上传。详见 [docs/github-action.md](docs/github-action.md)。

```yaml
- uses: actions/checkout@v4
- uses: 1aaahyz/pingshentuan@main
  with:
    doc: docs/design.md
    template: prd
    focus: logic,metrics
  env:
    DEEPSEEK_API_KEY: ${{ secrets.DEEPSEEK_API_KEY }}
    DASHSCOPE_API_KEY: ${{ secrets.DASHSCOPE_API_KEY }}
```

## 配置说明

`council.config.json`：

```json
{
  "reviewers": [
    { "preset": "deepseek" },
    { "preset": "qwen", "name": "千问", "model": "qwen-max" },
    { "name": "Custom", "baseUrl": "https://your-endpoint/v1", "model": "your-model", "apiKeyEnv": "CUSTOM_API_KEY" }
  ],
  "chairman": "DeepSeek",
  "options": {
    "rounds": 2,
    "temperature": 0.3,
    "maxTokens": 4096,
    "timeoutMs": 180000,
    "retries": 2,
    "concurrency": 4,
    "maxInputChars": 60000,
    "chunkLongDocs": true,
    "lang": "zh",
    "template": "general",
    "focus": [],
    "cache": true,
    "cacheDir": null,
    "html": true,
    "docx": true,
    "lint": true,
    "currency": "USD",
    "pricing": null,
    "budget": null,
    "customPrompt": ""
  },
  "prompts": {
    "review": "prompts/review.md"
  }
}
```

- **`reviewers`**（必填）：评审列表，每项可以是 `{ "preset": "..." }` 或手写 `name / baseUrl / model / apiKeyEnv / apiKeyOptional / vision`（`"vision": false` 表示该评审不接收图片、只评文本；直接写 `apiKey` 也支持但不建议——容易误提交；`extraHeaders` 可给特殊网关加请求头）。
- **`chairman`**（选填）：写评审的 `name` 表示该评审兼任主席（大小写不敏感）；不写默认第一位评审；也可写完整模型对象（例如单独用更强的模型当主席）。`--only` 把配置的主席过滤掉时自动改由当前第一位评审担任。
- **`options`**（选填）：
  - `rounds`：`1` = 独立评审 → 主席汇总；`2` = 再加匿名交叉质疑（默认 2）
  - `temperature` / `maxTokens` / `timeoutMs` / `retries` / `concurrency`：调用与并发参数
  - `maxInputChars` / `chunkLongDocs`：超长文档截断阈值与是否启用分块评审
  - `lang`：`zh`（默认）或 `en`
  - `template`：默认评审模板；`focus`：默认关注维度（字符串或数组）
  - `cache` / `cacheDir`：跨运行缓存开关与目录；`cacheDir` 为 `null`（默认）时使用数据目录下的 `cache\`，显式填写字符串则相对当前工作目录解析
  - `html`：是否生成 `report.html`（默认 `true`）
  - `docx`：是否生成 `final-review.docx`（默认 `true`）
  - `lint`：是否进行本地规则检查（默认 `true`）
  - `currency` / `pricing` / `budget`：费用估算的货币（默认 `USD`）、自定义价格表（数组或对象）与预算上限（默认 `null`）
  - `customPrompt`：自定义附加提示词（默认 `""`，上限 8000 字；效果同 `--prompt`）
  - `maxImages` / `maxImageBytes`：图片输入的数量上限（默认 6）与单张字节上限（默认 4MB）
- **`prompts`**（选填）：覆盖默认提示词模板，值为相对配置文件目录的文件路径。可用阶段：`review`、`critique`、`chairman`、`followup`、`chairmanFollowup`。可用占位符：`{{title}}`、`{{document}}`、`{{brief}}`、`{{reviews}}`、`{{critiques}}`、`{{checklist}}`。

### 内置预设

| preset | 默认评审名 | 默认模型 | API Key 环境变量 | 接口 |
| --- | --- | --- | --- | --- |
| `deepseek` | DeepSeek | deepseek-chat | `DEEPSEEK_API_KEY` | api.deepseek.com/v1 |
| `qwen` | Qwen | qwen-plus | `DASHSCOPE_API_KEY` | dashscope.aliyuncs.com/compatible-mode/v1 |
| `kimi` | Kimi | moonshot-v1-auto | `MOONSHOT_API_KEY` | api.moonshot.cn/v1 |
| `glm` | GLM | glm-4-plus | `ZHIPU_API_KEY` | open.bigmodel.cn/api/paas/v4 |
| `doubao` | 豆包 | doubao-seed-1-6 | `ARK_API_KEY` | ark.cn-beijing.volces.com/api/v3 |
| `hunyuan` | 腾讯混元 | hunyuan-turbos-latest | `HUNYUAN_API_KEY` | api.hunyuan.cloud.tencent.com/v1 |
| `minimax` | MiniMax | MiniMax-Text-01 | `MINIMAX_API_KEY` | api.minimax.chat/v1 |
| `siliconflow` | 硅基流动 | deepseek-ai/DeepSeek-V3 | `SILICONFLOW_API_KEY` | api.siliconflow.cn/v1 |
| `modelscope` | ModelScope | Qwen/Qwen3-235B-A22B | `MODELSCOPE_API_KEY` | api-inference.modelscope.cn/v1 |
| `openai` | OpenAI | gpt-4.1-mini | `OPENAI_API_KEY` | api.openai.com/v1 |
| `openrouter` | OpenRouter | openai/gpt-4o-mini | `OPENROUTER_API_KEY` | openrouter.ai/api/v1 |
| `ollama` | Ollama | qwen3:8b | 无需 Key | 127.0.0.1:11434/v1 |
| `vllm` | vLLM | your-model | 无需 Key | 127.0.0.1:8000/v1 |

> 各家模型名称更新很快，预设里的默认模型只是起点——请按你账号实际可用的模型名修改 `model`（豆包等平台可能需要填写推理接入点 ID；Ollama 需要先 `ollama pull <模型>`）。

## 输出目录与数据目录

所有产物默认集中在一个**数据目录**里，不在当前工作目录散落文件：

```text
D:\Pingshentuan\                # 默认数据目录（非 Windows / 无 D 盘时回退 ~/Pingshentuan）
├─ reports\                     # 评审 / 对比报告（review / compare / history / MCP / HTTP / 控制台 / 桌面端默认输出）
│  └─ 我的方案-20261216-183000\
│     ├─ report.html            可视化报告（单文件，深/浅色自适应）
│     ├─ final-review.md        主席汇总后的最终评审意见（已剥离结构化 JSON 块）
│     ├─ final-review.docx      Word 文档（标题、列表、表格、任务清单等）
│     ├─ inputs\                图片输入副本（仅当有图片输入时）
│     ├─ lint.md                本地规则检查结果（按模板语言）
│     ├─ reviews\               各评审独立输出
│     ├─ critiques\             交叉质疑原文（输入是匿名化的其他评审）
│     ├─ 00-input.md            本次评审的文档副本（纯图片输入时为说明与图片清单）
│     └─ meta.json              运行元数据：模型、耗时、token 用量、状态、sha256、图片 sha256、统计 stats
├─ cache\                       # 跨运行结果缓存（默认 options.cacheDir: null）
├─ tasks\                       # 桌面端任务记录：进行中 / 已完成任务与逐 AI 过程事件（保留最近 60 条，重启后仍可见）
└─ tmp\                         # 临时文件（桌面端打包临时目录等）
```

- 覆盖方式：单次用 `--out <目录>`（或 MCP / HTTP 的 `outDir`）；整体改到别处用环境变量 `PINGSHENTUAN_HOME=<目录>`（例如 `D:\Pingshentuan` 可换成你想放的位置）
- 桌面端还会把 `council.config.json` 与 `.env` 放在该数据目录里（菜单「打开配置目录」即打开它）
- 目录在第一次评审 / 对比 / 启动桌面端时自动创建；`--dry-run`、`history` 等只读操作不会创建目录
- 缓存目录若在配置里显式写了 `options.cacheDir`，则按该路径（相对当前工作目录）使用

## 命令参考

| 命令 | 说明 |
| --- | --- |
| `pingshentuan setup [--profile starter\|lean\|local\|overseas] [--providers a,b] [--key preset=key] [--model preset=model] [--chair name] [--install-agent] [--check]` | 一键接入向导：自动生成 / 合并配置、`.env` 与 Agent 接入模板（MCP / Action） |
| `pingshentuan agent list\|install\|uninstall\|prompt [--target auto\|all\|<ids>] [--project <dir>] [--lang zh\|en]` | Agent 直接接入：检测并写入 MCP 配置（自动备份、幂等）/ 移除 / 打印通用提示词 |
| `pingshentuan init [--force]` | 在当前目录生成 `council.config.json` 与 `.env.example` |
| `pingshentuan models [-c config]` | 查看已配置的评审、主席、Key 状态、模板与语言 |
| `pingshentuan doctor [--demo]` | 并发测试每个模型的连通性（短请求，`max_tokens=16`） |
| `pingshentuan mcp [-c config] [--env path] [--demo] [--print-config]` | 以 MCP Server（stdio）运行；`--print-config` 输出客户端配置片段 |
| `pingshentuan ui [--port 8787] [--token token] [--demo]` | 启动 Web 控制台（`serve` 的别名，浏览器打开 `http://127.0.0.1:8787/`） |
| `pingshentuan serve [-p port\|auto] [--host host] [--token token] [--demo]` | 启动本地 HTTP API（REST + OpenAI 兼容 shim + 控制台）；端口被占用自动顺延 |
| `pingshentuan review <file\|image> [选项]` | 评审一份 Markdown / 纯文本 / `.docx` / 图片 |
| `pingshentuan compare <A> <B> [选项]` | 双稿对比评审：A、B 各评一遍 + 主席综合对比结论 |
| `pingshentuan export <报告目录> [--format docx\|md\|html] [-o 文件]` | 导出指定报告 |
| `pingshentuan history [--out 目录] [--search 词] [--limit n] [--json]` | 列出历史报告 |
| `pingshentuan help` / `--version` | 帮助 / 版本号 |

### `review` 选项

| 选项 | 说明 |
| --- | --- |
| `-c, --config <path>` | 配置文件路径（默认 `council.config.json`） |
| `-o, --out <dir>` | 报告输出根目录（默认 `reports`） |
| `--rounds <1\|2>` | 覆盖配置中的轮次 |
| `--only <a,b>` | 只用指定的评审（按名称，逗号分隔） |
| `--chair <name>` | 指定主席模型（评审名称；也可以是未被 `--only` 选中的已配置评审） |
| `--template <name>` | 评审模板：`general\|prd\|paper\|pitch\|resume\|report` |
| `--focus <a,b>` | 关注维度：`logic,facts,compliance,metrics,structure,feasibility,competitive,writing` 或 `all` |
| `--lang <zh\|en>` | 提示词与报告语言（默认 `zh`） |
| `--image <path\|url>` | 附加图片作为多模态输入（可重复；png/jpg/webp/gif，本地路径 / URL / data URL） |
| `--docx-images` | 输入为 `.docx` 时，同时把文档内嵌图片作为多模态输入 |
| `--follow-up <path>` | 复审模式：传入上一轮报告目录（或 `final-review.md`） |
| `--resume <dir>` | 断点续跑：复用该报告目录中已成功的调用，只补失败/缺失部分 |
| `--no-cache` | 关闭跨运行缓存 |
| `--no-html` | 不生成 `report.html` |
| `--no-docx` | 不生成 `final-review.docx` |
| `--no-lint` | 关闭本地规则检查 |
| `--budget <金额>` | 预算上限；预计超支时在阶段间中止 |
| `--prompt <text>` | 自定义附加提示词（作用于评审、复审、主席汇总） |
| `--prompt-file <path>` | 从文件读取自定义提示词（可与 `--prompt` 同时使用） |
| `--env <path>` | 指定 `.env` 文件路径（默认当前目录 `.env`） |
| `--demo` | 演示模式：不联网、不需要 Key，用本地模拟模型跑通全流程（忽略配置文件） |
| `--dry-run` | 只打印评审计划、调用次数与第一条提示词预览，不调用模型、不写文件 |
| `-h, --help` | 显示帮助 |

退出码：`0` 成功（允许部分评审失败，终端与 `meta.json` 会标明）；`1` 运行失败（全部评审失败、主席失败、文档不一致、找不到上轮报告等）；`2` 参数或配置错误。

## 开发与测试

```bash
node --test tests/      # 或 npm test
```

测试完全离线：用本地 `127.0.0.1` 的 mock OpenAI 服务与内置演示模型验证重试、超时、并发、匿名化、部分失败隔离、复审、续跑、缓存、分块、MCP、Markdown 渲染安全、HTML 转义等行为，不消耗任何 API 费用。

```text
pingshentuan/
├─ bin/pingshentuan.js   命令行入口
├─ src/
│  ├─ index.js           Node 库导出入口（package exports）
│  ├─ cli.js             子命令与终端输出
│  ├─ mcp.js             MCP Server（stdio JSON-RPC）
│  ├─ server.js          HTTP API（REST + OpenAI 兼容 shim + 控制台 / 桌面界面路由）
│  ├─ dashboard.js       Web 控制台单页（发起评审 / 历史 / 下载）
│  ├─ desktop-ui.js      桌面端专属重设计界面（/app）
│  ├─ compare.js         双稿对比评审（compare 命令）
│  ├─ exporter.js        报告导出（md / html / docx，按需即时生成）
│  ├─ pricing.js         费用估算（参考价表 / 自定义价格 / 预算）
│  ├─ lint.js            本地规则检查
│  ├─ reports.js         报告目录的公共读取 / 安全校验
│  ├─ paths.js           统一数据目录（D:\Pingshentuan / PINGSHENTUAN_HOME）
│  ├─ config.js          配置解析、预设、校验
│  ├─ templates.js       文档模板与关注维度
│  ├─ prompts.js         中英双语提示词模板（支持多模态 content parts）
│  ├─ council.js         评审编排：三轮 / 复审 / 续跑 / 缓存 / 分块 / 图片
│  ├─ providers.js       OpenAI 兼容请求、重试、超时
│  ├─ parse.js           结构化 JSON 解析与剥离
│  ├─ stats.js           共识度 / 复审统计
│  ├─ followup.js        上轮报告读取与待核销清单
│  ├─ input.js           输入加载：文本 / .docx / 图片（校验、限流、去重）
│  ├─ zip.js             零依赖 ZIP 读写（DOCX 的基础）
│  ├─ docx.js            DOCX 读取（正文 + 内嵌图片）与 Markdown→DOCX 导出
│  ├─ markdown.js        零依赖 Markdown 渲染器（安全转义）
│  ├─ html.js            Apple 风格单文件 HTML 报告
│  ├─ mock.js            --demo 模拟模型（中英双语、全阶段）
│  ├─ env.js             .env 读取
│  └─ utils.js           并发池、参数解析等小工具
├─ templates/            init 使用的模板
├─ examples/             演示文档与示例报告
├─ docs/                 GitHub Action、HTTP API、为什么要评审团、API 接入页、终端图、社交预览图
├─ desktop/              独立桌面端（Electron 外壳 + 打包脚本 + 说明）
├─ integrations/         Obsidian 插件与 VS Code 扩展
├─ action.yml            GitHub Composite Action
└─ tests/                node:test 测试
```

更多文档：[docs/why-council.md](docs/why-council.md)（单模型 vs 评审团）· [docs/github-action.md](docs/github-action.md) · [docs/http-api.md](docs/http-api.md) · [CHANGELOG.md](CHANGELOG.md)

## 路线图

- [ ] 支持 `.pdf` 输入与原生 PDF 导出（当前：HTML 可在浏览器打印为 PDF；`.docx` 输入/导出、双稿对比、Web 控制台均已支持）
- [ ] 自定义评审模板 / 维度（配置文件扩展内置模板库）
- [ ] 更多语言（目前支持 `zh` / `en`）
- [ ] 事实核查模式（抽取可核查断言并标注 / 检索验证）
- [ ] 主席复议轮（对主席草案提异议的 meta-review）

欢迎 Issue / PR（模板已就绪）。

## 注意事项

- **隐私**：文档正文会发送给你配置的模型服务商，请确认其隐私政策；不要把机密文档交给你不信任的接口。
- **费用**：轮次 2 + 3 个评审 + 独立主席 = 7 次模型调用；`meta.json` 记录每次调用的 token 用量，缓存与 `--rounds 1` / `--only` 可降低成本。
- **模型输出仅供参考**：评审质量取决于所选模型，最终判断请自行把关。

## License

[MIT](LICENSE)
