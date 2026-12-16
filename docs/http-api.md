# HTTP API（`pingshentuan serve`）

不想用 CLI 或 MCP 的场景（脚本、CI、其他语言的程序、把「评审团」伪装成一个聊天接口），可以启动本地 HTTP 服务：

```bash
pingshentuan serve --port 8787
```

```text
评审团 HTTP API 已启动：http://127.0.0.1:8787
  健康检查      GET  http://127.0.0.1:8787/health
  模型列表      GET  http://127.0.0.1:8787/api/models
  评审文档      POST http://127.0.0.1:8787/api/review
  报告列表      GET  http://127.0.0.1:8787/api/reports
  读取报告      GET  http://127.0.0.1:8787/api/reports/<run>
  可视化报告    GET  http://127.0.0.1:8787/api/reports/<run>/html
  下载导出      GET  http://127.0.0.1:8787/api/reports/<run>/export?format=md|html|docx
  OpenAI 兼容   POST http://127.0.0.1:8787/v1/chat/completions
```

## 选项

| 选项 | 默认值 | 说明 |
| --- | --- | --- |
| `-c, --config <path>` | `council.config.json` | 配置文件路径 |
| `--env <path>` | `.env` | API Key 来源文件 |
| `-p, --port <port\|auto>` | `8787` | 监听端口；`auto` 或 `0` 由系统分配空闲端口；**指定端口被占用时自动顺延尝试后续端口**（默认最多 20 个，再退到系统分配），启动时打印实际地址与顺延提示 |
| `--host <host>` | `127.0.0.1` | 监听地址；默认仅本机可访问 |
| `--token <token>` | 环境变量 `PINGSHENTUAN_TOKEN` | 设置后所有请求需带 `Authorization: Bearer <token>` |
| `--demo` | 关 | 使用本地模拟模型，不调用真实 API（适合联调） |

> 绑定到非本机地址且未设置 token 时，启动会给出警告。请自行做好访问控制。

## Web 控制台（浏览器打开 `/`）

```bash
pingshentuan ui --port 8787      # 等价于 pingshentuan serve --port 8787
```

启动后浏览器打开 `http://127.0.0.1:8787/`（`/ui`、`/dashboard` 同样可用）即为单页控制台：

- 顶部：服务状态、模型列表；右上角可填访问令牌（存在 localStorage，API 请求自动带 `Authorization: Bearer …`）
- **发起评审**：本地路径 / 粘贴文本（可切 tab）、附加图片（最多 6 张，转 data URL 发送）、模板 / 轮次 / 语言 / 关注维度 → 结果区显示结论、统计卡与「打开可视化报告 / 下载 Word / Markdown / HTML」
- **历史报告**：列出默认数据目录的 `reports/`（Windows 下为 `D:\Pingshentuan\reports\`，可用 `?outDir=` 指定其他目录）下全部报告，支持搜索、查看报告、下载 Word / MD

> 启用 `--token` 时：`GET /`、`/ui`、`/dashboard` 作为控制台外壳无需鉴权即可加载，其余所有 `/api/*`、`/v1/*`、`/health` 仍要求 Bearer Token。

## REST 接口

### `GET /health`

```json
{ "ok": true, "service": "pingshentuan", "version": "0.2.0", "demo": false }
```

### `GET /api/models`

列出评审模型、主席与 Key 状态（`set` / `missing` / `not-required` / `mock`），不会返回 Key 内容。

### `GET /api/setup` 与 `POST /api/setup`（接入向导）

- `GET /api/setup`：返回可用接入模板（`profiles`）与可选服务商（`providers`，含默认模型与 Key 环境变量名）以及当前是否演示模式（`demo`）
- `POST /api/setup`：提交即自动写入并生效（服务器工作目录的 `council.config.json` 与 `.env`，并生成 `pingshentuan-integrations/` 模板）：

```bash
curl -s http://127.0.0.1:8787/api/setup \
  -H "content-type: application/json" \
  -d '{"providers":["deepseek","qwen"],"keys":{"deepseek":"sk-xxx","qwen":"sk-yyy"},"models":{"qwen":"qwen-max"},"chairman":"Qwen"}'
```

| 字段 | 说明 |
| --- | --- |
| `providers` | 必填，预设名数组（`deepseek` / `qwen` / `kimi` / `glm` / `doubao` / `hunyuan` / `openrouter` / `openai` / `ollama` / `vllm` …） |
| `keys` | 对象：`{ 预设名或 ENV 名: Key }`；空值忽略；写入 `.env` 并立即注入当前进程 |
| `models` | 对象：`{ 预设名: 模型名 }` 可选覆盖 |
| `chairman` | 主席名称（需在所选评审中），缺省为第一个 |
| `agent` | 可选，`false` 时不生成 `pingshentuan-integrations/` |

响应包含 `configPath / envPath / reviewers（含 keyReady）/ files`。演示模式（`--demo`）下返回 `409` 并提示先退出演示模式。

### Agent 直接接入：`/api/agent/*`

- `GET /api/agent/clients`：返回本机检测到的 Agent 客户端（`targets`: `id / label / scope / path / detected / installed`）、对应的 MCP 启动配置 `entry`，以及可直接粘贴给任意 Agent 的提示词 `prompt`
- `POST /api/agent/install`：`{ "targets": "auto" | "all" | ["project"] | ["codex","opencode"], "project": "可选，默认服务器工作目录" }`。`auto` = 已检测到的用户级客户端，`project` = 工作目录的 `.mcp.json`；返回每个目标的结果 `{ id, label, ok, action: created|updated|unchanged, path, backup? }`
- `POST /api/agent/uninstall`：`{ "targets": "auto" | "all" | [...] }`，只移除 `pingshentuan` 自身条目（`action: removed|absent`）

```bash
curl -s http://127.0.0.1:8787/api/agent/clients
curl -s http://127.0.0.1:8787/api/agent/install \
  -H "content-type: application/json" \
  -d '{"targets":["project"]}'
```

> 支持的客户端：`qoder-cn`、`workbuddy`、`codebuddy`、`qoder`、`claude-code`、`cursor`、`codex`、`opencode`、`windsurf`、`claude-desktop`、`gemini`、`project`、`vscode`。写入前原文件首次备份为 `*.pingshentuan.bak`；现有 JSON 解析失败的客户端会被跳过并在结果里报错，不会覆盖。响应还包含 `mcpHttpUrl`（见下节）。

## MCP over HTTP（Streamable HTTP，无状态）

`pingshentuan serve` / 桌面端在 `POST /mcp` 同时提供 MCP 服务（无状态模式，无需 `Mcp-Session-Id`），工具与 stdio 模式完全一致（`review_document`、`compare_documents`、`list_models`、`list_reports`、`get_report`）：

- `POST /mcp`：JSON-RPC 2.0 请求（`initialize`、`tools/list`、`tools/call`、`ping`…），响应 `application/json`；通知（无 `id`）返回 `202`
- `GET /mcp`、`DELETE /mcp`：`405`（`Allow: POST`）
- 启用 `--token` 时同样需要 `Authorization: Bearer <token>` 请求头
- 解析失败返回 HTTP 400 + JSON-RPC `-32700`

```bash
curl -s http://127.0.0.1:8787/mcp -H "content-type: application/json" -d '{"jsonrpc":"2.0","id":1,"method":"tools/list"}'
```

**用途**：豆包、千问办公（QwenWork）、WorkBuddy 等支持「HTTP / Streamable HTTP 自定义连接器」的客户端，在「自定义连接器 / 添加 MCP」里选 HTTP 类型、URL 填 `http://127.0.0.1:8787/mcp` 即可（需要桌面端处于真实模型模式或终端运行 `pingshentuan serve`）。只接受本地命令的客户端可选 STDIO，命令 / 参数 / 环境变量见 `pingshentuan agent prompt` 输出的「方式三」。

### `POST /api/review`

请求体（JSON）：

| 字段 | 说明 |
| --- | --- |
| `text` 或 `path` | 二选一：直接传文档正文，或传服务器工作目录下的路径（支持 `.md` / `.txt` / `.docx` / 图片文件 / **文件夹** / **`.zip` 压缩包**；文件夹与压缩包会自动收集其中的文档、代码、`.docx`、HTML 与图片并合并为「文档集合」） |
| `name` | 配合 `text` 的文档名（默认 `api-document.md`） |
| `images` | 字符串数组：附加图片（本地路径 / `http(s)://` URL / `data:image/...`；png/jpg/webp/gif；默认最多 6 张、单张 4MB） |
| `docxImages` | 布尔：`path` 为 `.docx` 时，是否同时提取内嵌图片作为多模态输入 |
| `rounds` | `1` 或 `2` |
| `only` | 字符串数组：只使用指定评审 |
| `chair` | 指定主席（评审名称） |
| `template` | `general / prd / paper / pitch / resume / report` |
| `focus` | 字符串数组：关注维度 |
| `lang` | `zh` 或 `en` |
| `prompt` | 自定义附加提示词（字符串，≤8000 字；作用于独立评审、复审与主席汇总；同时记入 `meta.options.customPrompt`） |
| `followUp` | 复审模式：上一轮报告目录名（位于 `outDir` 或默认数据目录 `reports/` 下）或其路径；提交修改后的文档，逐条核销上轮问题 |
| `outDir` | 报告输出根目录；省略时使用统一数据目录的 `reports`（Windows 默认 `D:\Pingshentuan\reports`，可用 `PINGSHENTUAN_HOME` 覆盖）；填写时相对服务器工作目录解析 |

> `only` / `chair` 用于本次评审自选评审团与主席（`chair` 可以是未包含在 `only` 里的任意已配置模型）；响应中的 `meta.stages` 给出每位评审与主席阶段的状态、模型与耗时，`meta.followUp` 给出复审来源。

```bash
# 纯文本 / Markdown
curl -s http://127.0.0.1:8787/api/review \
  -H "content-type: application/json" \
  -d '{"path":"docs/design.md","template":"prd","focus":["logic","metrics"]}'

# 图片附件（URL 或 data URL）或纯图片评审
curl -s http://127.0.0.1:8787/api/review \
  -H "content-type: application/json" \
  -d '{"text":"# 方案\n正文…","images":["mockup.png","https://example.com/a.png"]}'
curl -s http://127.0.0.1:8787/api/review \
  -H "content-type: application/json" \
  -d '{"images":["mockup.png"]}'
```

响应（节选）：

```json
{
  "ok": true,
  "run": "design-20261216-183000",
  "runDir": "…/reports/design-20261216-183000",
  "finalPath": "…/reports/design-20261216-183000/final-review.md",
  "htmlPath": "…/reports/design-20261216-183000/report.html",
  "docxPath": "…/reports/design-20261216-183000/final-review.docx",
  "title": "…",
  "finalReview": "# 合并评审意见\n…",
  "stats": { "chairman": { "verdict": "revise", "consensusRate": 63, "…": "…" } },
  "meta": { "…": "…" }
}
```

参数或输入错误返回 `400`；所有模型调用失败 / 主席失败返回 `502`；配置错误返回 `500`。

### `GET /api/reports`

列出报告（按时间倒序）。支持 `?outDir=` 指定根目录。每项包含 `run / title / startedAt / verdict / followUp / demo / hasHtml`。

### `GET /api/reports/<run>`

返回 `finalReview`、`stats` 与完整 `meta`。`<run>` 为目录名，做了目录穿越校验；不存在返回 `404`。

### `GET /api/reports/<run>/html`

直接返回单文件 `report.html`（`text/html`），可在浏览器中打开或嵌入 iframe。

### `GET /api/reports/<run>/export?format=md|html|docx`

以附件形式下载报告（`Content-Disposition: attachment`，同时提供 ASCII 与 UTF-8 文件名）：

| format | 返回 | Content-Type |
| --- | --- | --- |
| `md`（默认） | `final-review.md` | `text/markdown; charset=utf-8` |
| `html` | `report.html`（若生成时用了 `--no-html` 则 404） | `text/html; charset=utf-8` |
| `docx` | `final-review.docx`；磁盘上不存在时**按需即时生成**并写回 | `application/vnd.openxmlformats-officedocument.wordprocessingml.document` |

```bash
curl -OJ "http://127.0.0.1:8787/api/reports/<run>/export?format=docx"
```

> 不直接提供 PDF 导出：请下载 `html` 后在浏览器中「打印 → 另存为 PDF」。

## 异步任务（任务栏与实时过程）

桌面端「任务」栏与逐 AI 实时过程由异步任务 API 驱动（同步的 `POST /api/review` 仍保留）：

| 方法与路径 | 说明 |
| --- | --- |
| `POST /api/tasks` | 请求体与 `POST /api/review` 相同；立即返回 `202` 与任务对象，评审在后台执行（内存队列并发上限 3，超出自动排队） |
| `GET /api/tasks` | 任务列表：进行中 / 排队中在前（附带实时 `events`），其后为已完成 / 失败（摘要字段 `id / status / title / stage / progress / run / verdict / error / agents / options / createdAt / finishedAt`） |
| `GET /api/tasks/<id>` | 完整任务：`events`（逐阶段 / 逐 AI 的 `result`：`stage、name、model、ok、durationMs、content、reasoning、cached、error`）与 `result`（完成后与 `/api/review` 相同的结果对象） |
| `POST /api/tasks/clear` | 清空已结束的任务记录（不删除报告文件），返回 `{ removed, tasks }` |
| `GET /api/reports/<run>/details` | 读取报告目录，返回 `stages.reviews / critiques / final` 的正文与 `reasoning`（桌面端历史报告「过程」视图使用） |

```bash
# 创建任务并轮询
curl -s http://127.0.0.1:8787/api/tasks -H "content-type: application/json" -d '{"path":"docs/design.md","rounds":2}'
curl -s http://127.0.0.1:8787/api/tasks
curl -s http://127.0.0.1:8787/api/tasks/<task-id>
```

- 任务记录持久化在数据目录 `tasks/<id>.json`（保留最近 60 条）：重启后已完成 / 失败任务仍在；重启前未完成的任务会被标记为 `error`（已中断）。
- 评审进行中每个 AI 完成即产生一条 `result` 事件（包含评审正文与 `reasoning` 思考过程，来自模型返回的 `reasoning_content` / `reasoning` 字段），前端轮询 `GET /api/tasks` 即可逐 AI 实时展示。

## OpenAI 兼容 shim

```bash
curl -s http://127.0.0.1:8787/v1/chat/completions \
  -H "content-type: application/json" \
  -d '{"model":"pingshentuan/DeepSeek","messages":[{"role":"user","content":"# 我的方案\n…"}]}'
```

- 取**最后一条 `user` 消息**作为被评审文档（支持字符串或 `[{"type":"text","text":"…"}]` 数组形式）
- 返回标准 `chat.completion` 对象，`choices[0].message.content` 为合并后的评审意见（Markdown），`usage` 为本次评审各阶段 token 之和
- 不支持 `stream: true`（返回 400）
- `GET /v1/models` 返回 `pingshentuan/<评审名称>` 形式的模型列表

因此任何支持「自定义 OpenAI 兼容接口」的客户端（SDK、聊天工具、Agent 框架）都可以把 `base_url` 指向 `http://127.0.0.1:8787/v1`、`api_key` 随便填一个非空值，把「一次对话」变成「一次评审团评审」。

## 注意

- 每次调用 `/api/review` 或 `/v1/chat/completions` 都会真实调用你配置的模型并产生费用（`--demo` 除外）。
- `images` 支持 `http(s)://` URL：服务端会主动下载（上限 `options.maxImageBytes`，超时 15s）。若服务暴露给不可信客户端，请配合 `--token` 使用或只传本地路径/data URL。
- 图片只会发送给未标记 `"vision": false` 的评审与主席；标记了 `vision: false` 的评审收到纯文本与提示说明。
- 服务为无状态单进程，适合本机 / 内网使用；长耗时请求请自行设置客户端超时（默认 `timeoutMs` 180s/模型）。
- 不要在公网直接暴露未设 token 的服务。
