# 更新日志

本项目的所有重要变更都记录在此文件中。格式参考 [Keep a Changelog](https://keepachangelog.com/zh-CN/1.1.0/)，版本号遵循 [Semantic Versioning](https://semver.org/lang/zh-CN/)。

## [0.14.0] — 2026-12-16

### 新增

- **侧栏「任务」任务栏**：桌面端侧边栏新增任务区，实时列出正在运行（含阶段与旋转指示）、排队中、已完成（绿点 + 时间）与失败（红点）的任务；点击任意任务可切换主区域查看其实时过程或最终结果；「清空已完成」一键清理已结束的任务记录（不影响报告文件）
- **异步任务系统**（`src/tasks.js` `TaskManager` + HTTP API）：
  - `POST /api/tasks`（请求体与 `/api/review` 相同，立即返回 202 + 任务，后台执行评审）、`GET /api/tasks`（列表；活动任务附带实时事件，已完成任务给摘要）、`GET /api/tasks/:id`（完整任务：事件 + 结果）、`POST /api/tasks/clear`（清空已结束任务）；同步 `POST /api/review` 保持兼容
  - 任务记录持久化到 `<数据目录>/tasks/<id>.json`（保留最近 60 条）：已完成/失败任务重启后仍在任务栏；运行中的任务在重启后标记为「已中断」；内存队列并发上限 3，超出自动排队
  - 每个任务记录 `agents`（本次评审团与主席）、`options`、`progress`、`events`（逐阶段 / 逐 AI 的 result 事件，含评审正文与思考过程）与 `result`（完成后完整结果）
- **主页面逐 AI 评审与思考过程（实时）**：
  - 提交评审改为创建后台任务并轮询；「新建评审」主区域在评审进行中显示阶段步骤条（① 独立评审 → ② 交叉质疑 → ③ 主席汇总）与每位 AI 的卡片：等待中 / 思考中…（骨架屏）/ ✓ 完成·耗时 / ✗ 失败；每个 AI 一完成即可展开查看其**思考过程**与**评审意见 / 交叉质疑 / 汇总意见**
  - 评审完成后，结果卡片在统计卡与操作按钮下方内嵌「评审与思考过程（逐 AI）」区域（同一套卡片，可逐条展开）；失败任务展示错误信息与已执行的评审过程
- **思考过程（reasoning）采集**：`providers.js` 解析 `reasoning_content` / `reasoning` 字段（DeepSeek / Qwen / OpenRouter 等思考模型）；演示模式 mock 也内置演示思考过程；`council.js` 将每位评审、交叉质疑、主席的 reasoning 写入 `meta.stages[].reasoning`、`result` 事件（实时任务）与缓存，超长裁剪至 2 万字
- **历史报告「过程」视图**：`GET /api/reports/<run>/details` 读取报告目录，返回每位评审 / 交叉质疑 / 主席的正文与 reasoning；历史列表新增「过程」按钮，在主页面以同一「逐 AI 过程」界面回看（旧报告同样可用）
- 库导出：`TaskManager`、`isActiveTaskStatus`

### 变更

- `server.js` 将 `handleReview` 拆分为 `prepareReview` / `executeReview`（同步接口与异步任务共用校验与执行）；数据目录新增 `tasks\`（`paths.js` 的 `dataPaths().tasks`，`ensureDataHome` 自动创建）
- 文档：中英文 README（桌面端特性、数据目录 `tasks\`、新增「界面预览 / Screenshots」实际截图章节）、`desktop/README.md`、`docs/http-api.md`（`/api/tasks*`、`/api/reports/<run>/details`）；新增 `docs/screenshots/`（6 张桌面端真实截图：新建评审 / 逐 AI 实时过程 / 结果过程 / 深色模式 / 历史报告 / 模型与接入）与 `docs/social-preview.png`（1280×640）；桌面端重新打包（v0.14.0）

### 测试

- 测试数量由 150 增至 155：新增 `tests/tasks.test.js`（providers 三种 reasoning 形态与正文兜底；council 的 meta / 事件 / 缓存 reasoning；TaskManager 排队、实时事件、持久化、重启中断与清空；`/api/tasks` HTTP 生命周期、`/details` 端点、400/404、同步 `/api/review` 兼容；桌面 UI 任务栏与过程视图断言）
- 用慢速 mock LLM（带 `reasoning_content`）在无头 Edge 中完整验证实时流程：独立评审逐位完成 → 交叉质疑 → 主席汇总 → 完成，逐步截图核对实时卡片、思考过程、任务栏状态与历史「过程」回看

## [0.13.0] — 2026-12-16

### 新增

- **文件夹与压缩包输入**（`src/collection.js` + `src/input.js`，CLI / HTTP / MCP / 桌面端 / Web 控制台全部生效）：
  - 传一个**文件夹**：递归收集其中的 Markdown / 纯文本 / 代码文件 / `.docx` / HTML（转纯文本），按相对路径排序，合并为一份带标题、来源、文件清单与分节标题的「文档集合」再交给评审团；跳过 `node_modules`、`.git`、`dist`、`build` 等依赖/构建目录、隐藏文件与二进制文件；符号链接不跟随
  - 传一个 **`.zip` 压缩包**：直接读取压缩包（无需解压到磁盘），按同样规则筛选条目；防 zip-slip（忽略绝对路径与 `..`）、忽略 `__MACOSX` 与隐藏文件；`.rar / .7z / .tar` 等会提示先解压或改打包为 `.zip`
  - **图片自动多模态**：文件夹 / 压缩包内的 png / jpg / webp / gif 自动作为图片附件（受 `maxImages` / `maxImageBytes` 限制），`.docx` 内嵌图片在 `--docx-images` / `docxImages` 时同样附带
  - **限额与安全**：默认最多 300 个文件、单文件 2MB、正文合计 8MB、压缩包本体 64MB；`readZip` 新增 `filter` 与 `maxEntryBytes` 选项——被过滤的条目**不会解压**（防压缩炸弹），解压使用 `maxOutputLength` 上限；超限文件跳过并在「已忽略」统计与 warnings 中说明
  - 桌面端：拖放区支持拖入文件夹 / `.zip`；新增原生「文件夹…」选择按钮（`preload.pickFolder` → `ps:pick-folder`，`openDirectory`）与文件选择器 `.zip` 过滤；Web 控制台同步更新输入提示
- 库导出：`COLLECTION_LIMITS`、`COLLECTION_TEXT_EXTS`、`collectFolder`、`collectZip`、`htmlToText`、`isArchiveExt`

### 变更

- `loadReviewInput` 的 `kind` 新增 `"folder"` / `"zip"`；MCP `review_document` / `compare_documents` 的 `path` 说明同步为支持文件夹与 `.zip`；CLI 帮助与中英文 README、`docs/http-api.md`、`desktop/README.md` 更新
- 桌面端重新打包（v0.13.0）

### 测试

- 测试数量由 143 增至 150：新增 `tests/collection.test.js`（文件夹收集与跳过规则、HTML 转文本、docx、图片附件；zip 收集与 zip-slip/隐藏/二进制过滤；超限跳过与 `readZip` 过滤/`maxEntryBytes` 防护；`.rar`/损坏 zip/空文件夹报错；HTTP `/api/review` 文件夹评审与空文件夹 400；CLI 文件夹演示评审；界面与 preload/main 接线断言）

## [0.12.0] — 2026-12-16

### 变更（界面重设计）

- **桌面端（`/app`，`src/desktop-ui.js`）整体视觉重做**：
  - 深墨蓝渐变侧边栏：品牌标识光晕、分组标签「工作台」、胶囊活跃态 + 左侧光条、计数徽章、底部「本地运行 · 数据在本机」与毛玻璃状态卡
  - 主画布：极光渐变（蓝 / 紫 / 青三层径向光晕）+ 细颗粒噪点纹理；玻璃质感卡片（半透明 + 模糊 + 顶部高光 + 双层阴影，24px 圆角）
  - 版式重排：左侧文档卡新增拖放区（渐变图标 + 提示 + 路径输入）、「本次评审」摘要卡（评审头像叠放 + 评审名 + 轮次 / 模板 / 主席）与「评审流程」三步图示；右侧评审设置更紧凑（轮次 / 语言并排、评审团胶囊带渐变头像点、自定义下拉箭头）；左右卡片等高对齐；文本模式输入框自动撑满
  - 结果卡片：评审团逐位胶囊（✓/✗ + 耗时）、渐变主席胶囊、带光晕的统计卡、渐变主按钮与胶囊次按钮、代码风格折叠区；结果出现后自动滚动到可视区
  - 历史报告 / 模型与接入页同步统一样式；字体栈加入 Segoe UI Variable 与 Cascadia Code；新增 `#history` / `#settings` 哈希路由（刷新或深链直达页面）
  - 修复：`[hidden]` 被 `.followup-banner{display:flex}` 覆盖导致复审横幅在未复审时也显示的问题（重设计同时全局加 `[hidden]{display:none!important}`）
  - 健壮性：`/api/models` 加载失败时评审团区域显示明确提示，不再停留在「加载模型…」
- **Web 控制台（`src/dashboard.js`）同步换肤**：极光背景 + 玻璃卡片 + 渐变主按钮 + 胶囊控件 + 深色模式适配；修复「历史报告」标题被搜索框挤压换行
- 桌面端重新打包（v0.12.0）

### 验证

- 测试 143/143 保持通过；用 Edge headless 截图逐轮核对浅色 / 深色、缺 Key 状态、文本模式、结果卡、历史与设置页、Web 控制台

## [0.11.0] — 2026-12-16

### 新增

- **评审界面自选评审团与主席**（对照成熟评审产品的「按次路由」能力）：
  - 桌面端「新建评审 → 评审设置」新增 **评审团**（多选胶囊，显示每位已配置模型 / Agent 的名称与模型名，缺 Key 的以虚线「缺 Key」标注）+ **主席**下拉（可选任意已配置模型，不必是本次勾选的评审）
  - 默认勾选已配置 Key 的模型（演示模式全选）；至少保留 1 位评审；仅选 1 位时自动退化为单评审 + 主席汇总
  - Web 控制台（`pingshentuan ui`）同步新增「评审模型（多选）/ 主席模型」
  - 提交时透传 `only` / `chair` 给 `POST /api/review`（后端原有能力，现全界面可用）
- **复审进入界面与 API**：
  - `POST /api/review` 新增 `followUp` 字段（报告目录名 / 相对或绝对路径，自动在 outDir、数据目录 `reports/` 下查找并校验）
  - MCP `review_document` 新增 `followUp` 参数
  - 桌面端：评审结果卡片新增「用修改稿复审」、历史报告新增「复审」按钮，顶部蓝色横幅提示当前复审对象，可随时取消；复审完成后自动退出复审态
- **评审明细更透明**：`/api/review` 响应 `meta.stages` 返回各阶段明细；桌面端结果卡片在结论下方展示「评审团」胶囊（每位评审 ✓/✗ + 耗时 + 模型提示，主席单独标注）；历史列表显示「主席 X · N 位评审」
- **桌面端评审体验**：把文档直接拖进「新建评审」卡片（桌面端经 `webUtils.getPathForFile` 取真实路径；浏览器版 /app 自动回退为读入文本或作为图片附件）；`Ctrl/⌘ + Enter` 快速开始；上次使用的模板 / 轮次 / 语言 / 维度 / 提示词 / 评审团 / 主席自动记忆（`localStorage`，恢复时校验模型仍存在）

### 变更

- `desktop/preload.js` 增加 `getPathForFile`（Electron 32+ 已移除 `File.path`，拖拽取路径必须经 `webUtils`）
- 文档：README（中 / 英）与 `desktop/README.md` 更新界面能力；`docs/http-api.md` `/api/review` 增加 `followUp` 与 `meta.stages` 说明；桌面端重新打包（v0.11.0）

### 测试

- 测试数量由 139 增至 143：新增 `tests/selection.test.js`（`/api/review` 的 `only` + `chair` 子集与独立主席、非法参数 400；HTTP `followUp` 闭环与 400 校验；MCP `review_document` 的 `followUp` / `only` / `chair`；桌面端与 Web 控制台选择器、复审入口、`preload` 的 `webUtils.getPathForFile` 断言与脚本语法校验）

## [0.10.0] — 2026-12-16

### 新增

- **国内 Agent 客户端直连**：`agent install` 新增三个目标，自动检测 + 安全合并 + 备份 + 卸载
  - `qoder-cn`：Qoder CN IDE 用户级 `~/.qoder-cn/mcp.json`（官方文档：「我的服务 → 添加」即打开该文件，`mcpServers` 格式；不改动 `~/.qoder-cn/settings.json`）
  - `workbuddy`：腾讯 WorkBuddy 用户级 `~/.workbuddy/mcp.json`（写入后需在 WorkBuddy「连接器」页点一次「信任」）
  - `codebuddy`：腾讯 CodeBuddy 用户级 `~/.codebuddy/mcp.json`
  - `agent list` / `install` 默认 `auto` 会自动包含这三个客户端；`--target qoder-cn,workbuddy,codebuddy` 可单独指定
- **MCP over HTTP（Streamable HTTP，无状态）**：`pingshentuan serve` 与桌面端新增 `POST /mcp` 端点
  - 复用同一套 MCP 处理器暴露全部 5 个工具（`review_document`、`compare_documents`、`list_models`、`list_reports`、`get_report`）；`initialize` / `tools/list` / `tools/call` / `ping` 直接返回 `application/json`，通知返回 `202`，非 `POST` 返回 `405`；启用 `--token` 时同样要求 `Authorization: Bearer`
  - 供 **豆包 / 千问办公** 等只能在应用内添加「自定义连接器」的客户端接入：连接器类型选 HTTP（Streamable HTTP），URL 填 `http://127.0.0.1:8787/mcp`（桌面端或 `pingshentuan serve` 运行时可用）；也可选 STDIO，按 `agent prompt` 输出的命令 / 参数 / 环境变量填写
  - `pingshentuan serve` 启动横幅列出该地址；`docs/http-api.md` 新增「MCP over HTTP」章节
- `GET /api/agent/clients` 返回 `mcpHttpUrl`；`buildAgentPrompt` 新增「方式三：远程 MCP / 应用内手动连接器」（含 HTTP URL 与 STDIO 命令 / 参数 / 环境变量）
- 桌面端「Agent 直接接入」卡片：展示 HTTP MCP 地址与豆包 / 千问办公接入说明，新增「复制 MCP 地址」按钮

### 变更

- `qoder` 目标标签明确为「Qoder CLI（国际版 · 用户级）」；`agent prompt` 原「方式三：OpenAI 兼容接口」顺延为方式四。
- 文档：中英文 README 的「Agent 直接接入」、`docs/http-api.md`、`desktop/README.md` 同步更新；桌面端重新打包（v0.10.0）。

### 测试

- 测试数量由 137 增至 139：新增「国内客户端（Qoder CN / WorkBuddy / CodeBuddy）检测、合并、幂等与卸载」测试，以及 `/mcp` HTTP 端点测试（`initialize` / `tools/list` / `tools/call` / `202` 通知 / `405` / `-32700` 解析错误 / Bearer 鉴权）。

## [0.9.0] — 2026-12-16

### 新增

- **Agent 直接接入**（`src/agent.js` + CLI `pingshentuan agent`）：不再需要手动合并 `mcp.json`，一条命令把评审团直接写进本机 Agent 客户端
  - `pingshentuan agent list`：检测并列出本机 Agent 客户端与接入状态
  - `pingshentuan agent install [--target auto|all|<ids>] [--project <dir>] [-c <config>] [--env <path>] [--json]`：自动写入 MCP 配置（原文件首次备份为 `*.pingshentuan.bak`，合并时保留你已有的其它条目，重复执行幂等）
  - `pingshentuan agent uninstall`：只移除 `pingshentuan` 条目；`pingshentuan agent prompt [--lang zh|en]`：打印可粘贴给任意 Agent（或加入 AGENTS.md）的通用提示词，不依赖 MCP 也能通过 CLI / HTTP 调用评审团
  - 支持目标：`qoder`（`~/.qoder/settings.json`）、`claude-code`（`~/.claude.json`）、`cursor`、`codex`（`~/.codex/config.toml`，TOML 段托管）、`opencode`（`opencode.json` 的 `mcp` 本地格式）、`windsurf`、`claude-desktop`、`gemini`（仅当 `settings.json` 存在）、`project`（项目级 `.mcp.json`，Qoder / Claude Code 等自动读取）、`vscode`（`.vscode/mcp.json` 的 `servers` 格式）
  - `setup` 新增 `--install-agent`（交互式向导会列出检测到的客户端并询问）：保存配置后直接写入已检测客户端，没有检测到时回退写入 `<out>/.mcp.json`；接入模板新增 `agent-prompt.md`（通用提示词）与 README「直接接入 Agent」章节
  - `pingshentuan mcp --print-config` 与生成模板统一改用 `buildMcpServerEntry()`：普通 Node 用当前 `node` 可执行文件绝对路径；桌面端（Electron）用内置运行时 `ELECTRON_RUN_AS_NODE=1` 启动内置 `app/bin/pingshentuan.js`，用户机器**无需安装 Node**
- **HTTP API**：`GET /api/agent/clients`（检测结果 + MCP entry + 提示词）、`POST /api/agent/install`、`POST /api/agent/uninstall`
- **桌面端「Agent 直接接入」卡片**（模型与接入页）：列出检测到 / 已接入的客户端，支持「一键接入已检测的客户端」「移除已接入」「复制给 Agent 的提示词」并内嵌提示词预览
- 库导出：`AGENT_TARGET_IDS`、`MCP_SERVER_NAME`、`agentContext`、`buildAgentPrompt`、`buildMcpServerEntry`、`installAgents`、`listAgentTargets`、`resolveTargetIds`、`uninstallAgents`

### 修复

- 打包版桌面端生成的 `mcp.json` 原先指向未被纳入安装包的 `bin/pingshentuan.js`；`desktop/build.js` 现将 `bin/` 一并打包，桌面端生成的 MCP 配置可直接被 Agent 启动（已用打包后的 v0.9.0 实测 MCP `initialize` + `tools/list` 握手）

### 变更

- 文档：中英文 README 新增「Agent 直接接入」章节与命令表条目；`docs/http-api.md` 新增 `/api/agent/*`；`docs/api-access.html`、`desktop/README.md` 同步说明；桌面端重新打包（v0.9.0）。

### 测试

- 测试数量由 127 增至 137：新增 `agent.test.js`（检测、JSON/TOML/OpenCode/VS Code 各格式写入与备份、幂等、卸载、非法 JSON 不覆盖、提示词中英文、CLI `agent` 与 `setup --install-agent`、HTTP 接口、由生成配置真实拉起 MCP stdio 服务完成握手）。

## [0.8.0] — 2026-12-16

### 新增

- **一键接入向导 `pingshentuan setup`**：新增 `src/setup.js` 与 CLI 子命令。选模板 / 填字段后自动生成并合并配置：
  - 接入模板：`--profile starter`（DeepSeek + Qwen + Kimi）、`lean`（DeepSeek + Qwen）、`local`（Ollama + vLLM，无需 Key）、`overseas`（OpenAI + OpenRouter）；也可 `--providers deepseek,qwen,…` 自选
  - 字段：`--key <preset=key>`（可重复，或直接写环境变量名如 `DEEPSEEK_API_KEY=sk-xxx`）、`--model <preset=model>`、`--chair`、`-o/--out`、`--env`、`--no-agent`、`--check`（保存后立即连通性测试）
  - 自动写出 `council.config.json`（合并已有 `options` / `prompts`）与 `.env`（只更新/追加所填 Key，保留注释与其它行，不覆盖其它 Key）
  - 自动生成 **Agent 接入模板** `pingshentuan-integrations/`：`mcp.json`（按本机绝对路径填好的 MCP 客户端 `mcpServers` 片段）、`review-docs.yml`（GitHub Action 工作流，含所需 Secrets 名）、`README.md`（合并步骤）
  - 无参数且为交互终端时进入逐步向导；非交互环境给出明确参数提示
- **图形化接入向导（Web 控制台 / 桌面端）**：新增 `GET /api/setup`（返回接入模板与可选服务商清单）与 `POST /api/setup`（保存 `providers / models / keys / chairman`，写入服务器工作目录的配置与 `.env`，即时更新进程环境变量，并生成 `pingshentuan-integrations/` 模板；演示模式返回 409 提示）。桌面端「模型与接入」页新增「快速接入向导」卡片：勾选服务商 → 填 Key → 保存即生效
- 库导出：`SETUP_PROFILES`、`SETUP_PROVIDERS`、`buildSetupConfig`、`resolveEnvUpdates`、`mergeEnvText`、`writeSetupFiles`、`generateAgentTemplates`。

### 变更

- CLI 帮助新增 `setup` 命令、选项与示例；`init` 仍保留为最简方式。
- 文档：中英文 README 新增「一键接入（setup）」、`docs/http-api.md` 新增 `/api/setup`、`docs/api-access.html` 增加 setup 提示、`desktop/README.md` 说明快速接入向导；桌面端重新打包（v0.8.0）。

### 测试

- 测试数量由 121 增至 127：新增 `setup.test.js`（配置构建与校验、.env 合并、模板生成、CLI `setup` 各参数与错误、`/api/setup` 读写与模型热更新、演示模式拒绝、桌面端向导渲染与脚本语法）。

## [0.7.0] — 2026-12-16

### 新增

- **自定义提示词（用户自主输入）**：用户可附加自己的评审要求（如「请以投资人视角评审，重点看商业模式与壁垒」），上限 8000 字。同一段提示词会以「【用户附加要求】」附在独立评审、复审、主席汇总（以及双稿对比的综合判断）的提示词末尾；**不会注入交叉质疑**（保持匿名互评的中立性）；不影响缓存语义（提示词参与缓存键）。
  - CLI：`review` / `compare` 新增 `--prompt <text>` 与 `--prompt-file <path>`（两者可同时使用，按顺序拼入）；`--dry-run` 计划与提示词预览会展示
  - 配置：`options.customPrompt`（默认 `""`，校验类型与长度）
  - MCP：`review_document` / `compare_documents` 新增 `prompt` 参数
  - HTTP：`POST /api/review` 请求体新增 `prompt`（字符串，≤8000 字）
  - Web 控制台与桌面端界面：新增「自定义提示词（可选）」输入框
  - 报告：`meta.json → options.customPrompt` 记录原文；`report.html` 标题区显示「自定义提示词」标签（悬停可看全文）
- 库导出：`buildMessages` 新增 `customPrompt` 参数（供直接使用提示词层的代码调用）。

### 变更

- `options` 新增 `customPrompt`；`compare.md` 综合对比结论的提示词同步附带用户附加要求。
- 桌面端重新打包（v0.7.0），界面加入自定义提示词输入框。

### 测试

- 测试数量由 113 增至 121：新增 `custom-prompt.test.js`（提示词拼接中英文、配置校验与超长拒绝、评审/主席收到而交叉质疑不收、meta 与报告记录、MCP/HTTP/CLI `--prompt`/`--prompt-file`/`compare --prompt`、控制台与桌面界面输入框）。

## [0.6.0] — 2026-12-16

### 新增

- **统一数据目录（默认 `D:\Pingshentuan\`）**：新增 `src/paths.js`（`resolveDataHome / dataPaths / ensureDataHome`）。评审报告、双稿对比、缓存、临时文件与桌面端配置统一落在默认数据目录下：
  - `D:\Pingshentuan\reports\`（`review` / `compare` / `history` / MCP / HTTP / 控制台 / 桌面端的默认输出）
  - `D:\Pingshentuan\cache\`（跨运行缓存的默认位置，`options.cacheDir: null`）
  - `D:\Pingshentuan\tmp\`（临时文件；桌面端打包的临时组装目录也放在这里）
  - 桌面端工作目录（`council.config.json` / `.env`）也改为该目录，不再使用 `%APPDATA%`
  - 非 Windows 或没有 D 盘时回退 `~/Pingshentuan`；可用环境变量 `PINGSHENTUAN_HOME`（或 `PINGSHENTUAN_DATA_DIR`）整体覆盖；单次仍可用 `--out` / `outDir` 指定
  - 第一次评审 / 对比 / 启动桌面端时自动创建目录结构，不再在当前工作目录散落 `reports/`、`.pingshentuan-cache/`；`--dry-run`、`history` 等只读操作不会创建目录
- **库导出**：`resolveDataHome`、`dataPaths`、`ensureDataHome`、`APP_FOLDER_NAME`。

### 变更

- `runCouncil` / `runCompare` 的 `outRoot` 默认值由 `"reports"` 改为 `null`（解析为数据目录 `reports/`）；`options.cacheDir` 默认由 `".pingshentuan-cache"` 改为 `null`（解析为数据目录 `cache/`）。
- CLI `review` / `compare` / `history` 默认输出目录、MCP `resolveOutRoot`、HTTP `/api/review`、`/api/reports*`、`/v1/chat/completions` 的默认输出均指向数据目录；`init` / `serve` 启动信息提示默认数据目录。
- `desktop/main.js` 工作目录改为数据目录（`D:\Pingshentuan`）；`desktop/build.js` 打包临时组装目录改到 `<数据目录>/tmp/desktop-build`。
- 文档：中英文 README、`docs/http-api.md`、`desktop/README.md` 更新默认输出目录与数据目录说明。

### 测试

- 测试数量由 109 增至 113：新增 `paths.test.js`（覆盖环境变量覆盖、默认目录命名与 D 盘优先、目录创建、`runCouncil` 默认落盘且不污染当前目录）；测试进程统一设置 `PINGSHENTUAN_HOME` 隔离，避免写入真实 `D:\Pingshentuan`。

## [0.5.0] — 2026-12-16

### 新增

- **独立桌面端（Electron）**：`desktop/` 目录提供独立桌面应用外壳 —— 无边框窗口（自绘标题栏与最小化/最大化/关闭按钮）、半透明侧边栏、原生菜单（打开配置目录 / 报告目录 / 演示模式开关 / 重启应用 / API 接入指南）、原生「选择本地文件」对话框；主进程直接 `import` 本地 `src/server.js` 启动评审服务并加载界面，没有后端、账号或额外费用。`npm run build` 生成 Windows 便携版（`desktop/dist/Pingshentuan-win32-x64/Pingshentuan.exe`，`build.js` 自动组装 `src/templates/docs`）。
- **桌面端专属重设计界面**：新增 `src/desktop-ui.js`（服务路由 `GET /app`、`/desktop`），三页式布局 —— 「新建评审」（路径/粘贴文本、图片附件、模板/轮次/语言/关注维度胶囊、渐变主按钮、加载动效与结果卡片）、「历史报告」（搜索/查看/下载）、「模型与接入」（运行状态、模型与 Key 状态、三步接入指引）；深浅色自适应、无边框拖拽区、桌面桥接 `pingshentuanDesktop`（`pickDocument / windowControl / openWorkspace / openReports / openGuide`）。
- **Web 控制台**（`/`）保持原样，与桌面端界面并存；`/app` 同样在 `--token` 下作为公开外壳加载。

### 变更

- `src/server.js` 新增 `/app` 与 `/desktop` 路由；`desktop/preload.js`、`desktop/main.js` 配套桌面桥接、窗口控制、菜单与快捷键（F12 / Ctrl+R）。
- 文档：README 中英文新增「独立桌面端」说明；`desktop/README.md` 更新为重新设计后的界面与打包说明。

### 测试

- 测试数量由 106 增至 109：新增桌面 UI 渲染与客户端脚本语法、桌面外壳文件与 `node --check`、`/app` 路由（含 token 场景）测试；并用内置浏览器对桌面界面的导航、历史、设置与表单评审做了 E2E 验证。

## [0.4.0] — 2026-12-16

### 新增

- **成本预估与预算闸门**：新增 `src/pricing.js`（内置参考价表 + 自定义 `options.pricing` + `options.currency`）。`--dry-run` 显示「预估费用上限」；运行后 `meta.json → cost` 记录 `total / saved / byStage / byModel / unknownModels` 与每次调用明细；终端速览与 `report.html` 标题区展示「费用估算」；`--budget <金额>`（或 `options.budget`）在每阶段完成后校验累计估算费用，超支即中止并保留现场；最终阶段完成后超支仅警告。
- **本地规则检查（Lint）**：新增 `src/lint.js`，零 token 的确定性检查（标题跳级、多个 H1、重复标题、空章节、无序列表符号混用、有序列表起始/编号断号、占位词、表格列不一致、超长段落、未闭合代码块），输出 `lint.md`、`meta.json → lint`，渲染到 `report.html`「本地规则检查」卡片并在终端速览显示；`--no-lint` / `options.lint: false` 可关闭。
- **双稿对比 `compare`**：`pingshentuan compare <A> <B>` / `runCompare()` / MCP `compare_documents`。两稿各自完整评审后由主席模型给出综合对比结论（winner A/B/tie、置信度、理由、关键差异、共同问题、下一步），产出 `compare.md`、`compare.json`、`a/`、`b/`；综合评审失败不影响两稿各自报告。演示模式新增 `compare` 模拟输出（中英双语）。
- **Web 控制台**：`GET /`（`/ui`、`/dashboard`）提供内嵌单页控制台（`src/dashboard.js`）：发起评审（路径/粘贴文本/图片上传、模板/轮次/语言/关注维度）、状态与模型展示、结果卡片（打开报告、下载 Word/Markdown/HTML、原文预览）、历史报告搜索与下载；`--token` 启用时控制台外壳公开加载、API 仍鉴权，页面右上角可填访问令牌。
- **`ui` 子命令**（`serve` 别名）、**`export` 子命令**（导出指定报告为 `docx|md|html`，可 `-o` 指定输出文件）、**`history` 子命令**（列出/搜索历史报告，支持 `--json`/`--limit`）；导出逻辑抽为 `src/exporter.js`，`serve` 导出端点复用。
- **Obsidian 插件** `integrations/obsidian/pingshentuan/`（命令：评审当前笔记、复审当前笔记、打开最近报告；结果写入新笔记并可选在浏览器打开报告；设置项含脚本路径、配置路径、输出目录、额外参数等）。
- **VS Code 扩展（最小版）** `integrations/vscode/`（命令：评审当前文件、复审、打开最近报告；编辑器右键菜单；设置项同 Obsidian）。
- **库导出**：`runCompare`、`exportReport`、`renderDashboardHtml`、`runLint`、`renderLintMarkdown`、`computeCost`、`estimateCost`、`formatCost`、`normalizePricing`、`priceFor`、`DEFAULT_PRICING`、`EXPORT_FORMATS`。

### 变更

- `options` 新增 `lint`、`pricing`、`currency`、`budget`；`meta` 新增 `lint`、`cost`；`options` 记录 `lint/currency/budget`；`review` 返回 `cost`。
- CLI：`review --budget / --no-lint`；`--dry-run` 增加费用上限预估；「评审团速览」增加机器检查、费用估算与缓存节省；产物列表增加 `lint.md`；`serve` 启动信息增加 Web 控制台地址。
- `serve` 的 `/api/review` 响应 `meta` 增加 `lint`、`cost`；`startApiServer` 的端口顺延/自动分配行为保持不变。
- 文档：中英文 README 新增「双稿对比 / 本地规则检查 / 成本预估与预算 / Web 控制台、export 与 history / 编辑器集成」章节；`docs/http-api.md` 增加 Web 控制台说明；示例报告重新生成到 v0.4.0（含 `lint.md` 与规则检查区块）。

### 测试

- 测试数量由 95 增至 106，全部离线运行；新增定价与费用估算、预算中止、Lint 规则与集成、双稿对比（中英 + CLI + MCP）、`export`/`history` CLI、Web 控制台路由与鉴权、报告费用/规则卡片等测试；并用内置浏览器对控制台完成了一次真实的表单评审 E2E 验证。

## [0.3.0] — 2026-12-16

### 新增

- **多模态图片输入**：`review 设计稿.png` 可直接把图片作为评审对象；`--image <path|url|data-url>`（可重复）支持与文档一起附带图片（png / jpg / webp / gif，魔数校验；默认最多 6 张、单张 4MB，`options.maxImages` / `options.maxImageBytes` 可调）。图片以 OpenAI 兼容的 `image_url` content parts 发送给视觉模型（评审、交叉质疑、主席、复审全流程）；评审配置 `"vision": false` 时该评审改收纯文本并附带说明；报告目录保存 `inputs/` 副本，`meta.json` 记录图片 sha256/类型/字节数，`report.html` 展示缩略图，缓存键按图片内容哈希计算去重。MCP `review_document` 与 HTTP `POST /api/review` 同步支持 `images`。
- **`.docx` 输入**：零依赖 ZIP 读取 + OOXML 文本提取（段落、制表符、换行、表格单元格），自动识别 `.docx` 输入并提取正文；`--docx-images` 可同时提取文档内嵌图片作为多模态输入（CLI / MCP `docxImages` / HTTP `docxImages`）。`.pdf` / `.doc` 给出明确提示。
- **`.docx` 导出**：零依赖 ZIP 写入 + OOXML 生成，每次评审默认输出 `final-review.docx`（标题、副标题信息行、Heading1-3、加粗/斜体/删除线/行内代码、列表与任务清单 ☐/☑、表格、引用、代码块、分隔线），带文档元数据 core properties；`--no-docx` 或 `options.docx: false` 可关闭。
- **HTTP 下载端点**：`GET /api/reports/<run>/export?format=md|html|docx`（`Content-Disposition: attachment`，UTF-8 文件名；docx 缺失时按需即时生成并写回）；`/api/review` 响应新增 `docxPath`。
- **端口自动分配**：`serve` 指定端口被占用时自动顺延尝试后续端口（默认最多 20 个，再回退系统分配），打印实际地址与顺延提示；`--port auto` / `--port 0` 由系统分配；全部失败时给出可读错误。
- **报告目录防冲突**：同一秒内多次运行同一文档时自动追加 `-2`、`-3` 后缀，不再互相覆盖。
- **库导出扩展**：新增 `createZip`、`readZip`、`crc32`、`readDocx`、`exportDocx`、`extractWordText`、`loadReviewInput`、`loadImageArg`、`bufferToImage`、`sniffImageMime`、`isImagePath`、`InputError`、`IMAGE_MIME_BY_EXT`、`IMAGE_EXT_BY_MIME`。

### 变更

- `parseFlags` 支持 `multiple` 选项（可重复参数，如 `--image a.png --image b.png`）。
- `meta.document` 新增 `images[]`；`meta.options` 新增 `docx`；评审配置支持 `vision` 字段。
- 输出目录新增 `final-review.docx` 与 `inputs/`；终端产物列表同步展示。
- 文档：中英文 README 新增「输入格式」「导出与下载」章节；`docs/http-api.md` 补充图片、`.docx`、导出端点与端口回退说明；新增可视化「API 接入指南」页面 [docs/api-access.html](docs/api-access.html)（含推荐通道链接与标语），并在 README「填 Key」步骤旁展示推荐链接。

### 测试

- 测试数量由 78 增至 95，全部离线运行；新增 ZIP/DOCX 读写与往返、DOCX 导出结构与安全转义、图片加载校验、多模态 content parts 与 `vision: false` 降级、图片缓存、续跑时从 `inputs/` 恢复图片、MCP 图片输入、HTTP 导出端点与按需生成、`/api/review` 图片/docx、端口占用回退、CLI 图片与 DOCX 全流程等测试。

## [0.2.0] — 2026-12-16

### 新增

- **复审模式（Follow-up）**：`review <新文档> --follow-up <上轮报告目录>`。自动从上轮报告提取待核销清单，每个评审逐条核销（已解决 / 部分解决 / 未解决）并找出新问题，主席输出《上轮问题核销总表》与复审解决率；兼容 v0.1 报告的 Markdown 行动清单与内联 JSON。
- **评审模板与关注维度**：`--template general|prd|paper|pitch|resume|report` 与 `--focus logic,facts,compliance,metrics,structure,feasibility,competitive,writing`（支持 `all`），也可在配置的 `options.template / options.focus` 中设置。
- **结构化结果与共识度统计**：评审与主席按约定输出结构化 JSON 块；程序据此生成 `meta.json` 中的 `stats`（各评审 P0/P1/P2 分布、共识问题、共识率、分歧数、行动项、复审核销统计），并在终端展示「评审团速览」。`final-review.md` 会自动剥离 JSON 块，保持正文干净。
- **断点续跑**：`--resume <报告目录>` 复用该目录中已成功的评审 / 质疑 / 主席结果，只补失败或缺失的调用；校验文档 sha256，防止混用不同文档。
- **跨运行缓存**：相同模型 + 提示词 + 参数的结果默认缓存到 `.pingshentuan-cache/`（可用 `--no-cache` 或 `options.cache: false` 关闭），演示模式不写缓存。
- **超长文档分块评审**：超过 `maxInputChars` 时按标题拆块分别评审并合并（`chunkLongDocs`，默认开启），交叉质疑与主席阶段改用文档大纲；关闭后回退为截断加警告。
- **可视化报告 `report.html`**：单文件、零外部资源。Apple 风格卡片布局、深浅色自动适配与手动切换、响应式布局、打印样式、响应式表格与折叠的评审原文、完整 XSS 转义（`--no-html` 可关闭）。
- **英文支持**：`--lang en`（或 `options.lang: "en"`）切换全部提示词与示例输出，并生成英文 HTML 报告和英文示例。
- **新模型预设**：`hunyuan`（腾讯混元）、`siliconflow`（硅基流动）、`modelscope`（ModelScope）、`ollama` / `vllm`（本地模型，`apiKeyOptional` 无需 Key）。
- **MCP 增强**：新增工具 `list_reports`、`get_report`；`review_document` 支持 `template` / `focus` / `lang`，返回共识度统计与 HTML 报告路径；`pingshentuan mcp --print-config` 一键生成客户端配置。
- **本地 HTTP API（`pingshentuan serve`）**：零依赖 REST 接口（`POST /api/review`、`GET /api/reports`、`GET /api/reports/<run>`、`/html`、`/api/models`、`/health`）+ **OpenAI 兼容 shim**（`POST /v1/chat/completions`、`GET /v1/models`）；默认仅监听 `127.0.0.1`，支持 `--token` Bearer 鉴权与 `--demo`；详见 [docs/http-api.md](docs/http-api.md)。
- **GitHub Action**：仓库根目录 `action.yml`（Composite Action），把 `final-review.md` 写入 Job Summary 并上传报告 artifact，用法见 [docs/github-action.md](docs/github-action.md)。
- **文档与示例**：中文 / 英文 README、`docs/why-council.md`（单模型 vs 评审团实测对比）、`docs/github-action.md`、`docs/http-api.md`、三份演示示例报告（中文 / 英文 / 复审）与一份真实模型评审示例、终端示意图与社交预览图源文件、Issue / PR 模板。
- **库导出扩展**：新增导出 `splitDocument`、`buildOutline`、`normalizeFocus`、`buildBrief`、`DOC_TEMPLATES`、`FOCUS_DIMENSIONS`、`DEFAULT_TEMPLATES_BY_LANG`、`STAGES`、`parseStructured`、`parseAllStructured`、`extractJsonBlocks`、`stripStructuredBlock`、`stripGeneratedHeader`、`computeStats`、`countSeverities`、`loadPreviousReport`、`formatChecklist`、`renderMarkdown`、`renderInline`、`renderReportHtml`、`TOOLS`、`createMcpHandler`、`serveStdio`、`createApiServer`、`startApiServer`、`listReportRuns`、`resolveReportRun`、`normalizeOptions`。

### 改进

- 终端输出：区分「缓存命中」「已复用」标记，评审结束打印「评审团速览」，列出 `report.html`。
- `meta.json` 记录 `lang / template / focus / chunked / followUp / cache / stats / resumedAt` 等字段。
- `models` 命令展示模板、语言、缓存状态，并对无需 Key 的本地预设显示「无需 Key」。
- `--dry-run` 展示模板、维度、语言、复审与续跑信息。

### 测试

- 测试数量由 35 增至 78，全部离线运行（本地 mock OpenAI 服务 + 内置演示模型），覆盖 MCP 新工具、HTTP API（含鉴权与 OpenAI 兼容 shim）、复审、续跑、缓存、分块、HTML 安全转义、Markdown 渲染、双语提示词、无 Key 本地预设等。

## [0.1.0] — 2026-12-16

### 新增

- 首个版本：`init` / `models` / `doctor` / `mcp` / `review` 子命令，零第三方依赖的 Node.js CLI。
- 三轮评审流程：独立评审 → 匿名交叉质疑 → 主席汇总，支持 `--rounds 1|2`、`--only`、`--chair`、`--out`、`--env`、`--demo`、`--dry-run`。
- OpenAI 兼容接口调用：并发控制、超时、429/5xx/网络错误重试退避、单模型失败隔离、全部失败保留现场。
- 结构化落盘：`final-review.md`、`reviews/`、`critiques/`、`00-input.md`、`meta.json`。
- MCP Server（stdio）：`review_document`、`list_models`。
- Node 库导出（`package.json` `exports`），演示模式 `--demo`，示例文档与示例报告，GitHub Actions 测试工作流。
