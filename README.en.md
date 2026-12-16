# Pingshentuan (评审团) · Multi-Model Document Review Council

**Send one document to multiple LLMs for independent review, anonymized cross-critique, and a chairman-merged, actionable revision checklist — then verify the revision with a follow-up round.**

[![tests](https://github.com/1aaahyz/pingshentuan/actions/workflows/tests.yml/badge.svg)](https://github.com/1aaahyz/pingshentuan/actions/workflows/tests.yml)
[![Node](https://img.shields.io/badge/node-%3E%3D18-brightgreen)](https://nodejs.org)
[![dependencies](https://img.shields.io/badge/dependencies-0-blue)](package.json)
[![license](https://img.shields.io/badge/license-MIT-green)](LICENSE)

[简体中文](README.md) | English

![terminal demo](docs/terminal.svg)

---

## Why

Asking a single model for a review gives you one opinion with one set of blind spots. Asking five models gives you five long, inconsistent essays and a headache merging them.

Pingshentuan turns that into one command — and lets you **track revisions**:

```text
                    ┌─ Reviewer A (independent) ─┐
 your document ─────┼─ Reviewer B (independent) ─┼─→ anonymized cross-critique ─→ chairman merge ─→ final-review.md / report.html
                    └─ Reviewer C (independent) ─┘
                                                                                              │
 revised.md ──( --follow-up previous report )──→ per-item verdicts: resolved / partial / unresolved + new issues
```

- **Independent reviews**: each model writes on its own, rated P0 / P1 / P2 with location + problem + actionable fix, plus a structured JSON block.
- **Anonymized cross-critique**: each model sees the other reviews labelled Reviewer A/B/C and points out what it agrees with, disagrees with, and what's still missing.
- **Chairman merge**: one model deduplicates, arbitrates disagreements, and writes a single prioritized verdict with an action list.
- **Follow-up**: feed a revised draft back and get a resolution table for every previous issue, with a resolution rate.
- **Visible results**: a polished single-file `report.html` (light/dark, responsive, print-friendly) and consensus stats in `meta.json`.

Works for PRDs, papers, proposals, pitch decks, resumes, retrospectives — any Markdown or plain-text document.

## Screenshots

Desktop app (Electron, `desktop/`, actual v0.14.0 screenshots; sample content comes from a local mock model):

| New review (light) | Live per-AI process & thinking |
| --- | --- |
| ![New review](docs/screenshots/compose.png) | ![Live per-AI process](docs/screenshots/live-process.png) |
| **Result with per-AI process replay** | **Dark mode** |
| ![Result](docs/screenshots/result.png) | ![Dark mode](docs/screenshots/dark.png) |
| **History (with process replay)** | **Models & access (quick setup / direct agent connect)** |
| ![History](docs/screenshots/history.png) | ![Models & access](docs/screenshots/settings.png) |

## Features

- **Zero third-party dependencies** — pure Node.js (`fetch` + `node:test`)
- **Any OpenAI-compatible endpoint** — 13 built-in presets (DeepSeek, Qwen, Kimi, GLM, Doubao, Hunyuan, MiniMax, SiliconFlow, ModelScope, OpenAI, OpenRouter, Ollama, vLLM); local Ollama/vLLM need no API key
- **Three rounds + follow-up** — independent review → anonymized cross-critique → chairman merge; `--follow-up` verifies previous issues item by item
- **Templates & focus dimensions** — 6 document templates (`general / prd / paper / pitch / resume / report`) × 8 focus dimensions (`logic, facts, compliance, metrics, structure, feasibility, competitive, writing`)
- **Structured results & consensus stats** — consensus issues, consensus rate, disputes, actions, P0/P1/P2 distribution
- **Resume & cache** — `--resume <runDir>` retries only failed/missing calls; identical model + prompt + parameters hit a local cache (`.pingshentuan-cache/`, disable with `--no-cache`)
- **Long documents** — split by headings into chunks and reviewed per chunk (`chunkLongDocs`), instead of plain truncation
- **Multimodal image input** — review an image directly (`pingshentuan review design.png`) or attach images to a document (`--image a.png --image b.jpg`; png/jpg/webp/gif from local paths, URLs or data URLs). Images are sent as OpenAI-compatible `image_url` content parts to vision models; reviewers with `"vision": false` fall back to text-only with a clear note
- **Word input & export** — `.docx` files are parsed automatically (text, headings, tables; `--docx-images` also extracts embedded pictures); every run writes `final-review.docx`; `serve` exposes md / html / docx download endpoints
- **Folder & archive input** — review a whole folder or `.zip`: collects Markdown / plain text / code files / `.docx` / HTML (tags stripped), skips dependency dirs (`node_modules`, `.git`, `dist`, …), hidden files and binaries, and merges everything into one "document bundle"; images inside are attached as multimodal inputs (up to `maxImages`); zip-slip and zip bombs are guarded (entries are filtered before inflating)
- **Auto port allocation** — `serve` walks to the next free port when the requested one is busy and prints the actual URL; `--port auto` lets the OS pick one
- **Cost estimation & budget gate** — built-in reference pricing + configurable `options.pricing`; `--dry-run` shows an upper-bound estimate; `meta.json → cost` records per-stage / per-model estimates and cache savings; `--budget` aborts between stages when the estimate exceeds the limit
- **Local rule checks (lint)** — deterministic checks that cost no model calls (heading skips, duplicates, empty sections, mixed list markers, numbering gaps, placeholders, table column mismatches, long paragraphs, unclosed code fences), saved to `lint.md` and shown in the report
- **Two-draft comparison** — `pingshentuan compare a.md b.md` reviews both drafts and asks the chairman for a comparative verdict
- **Web console** — `pingshentuan ui` opens a browser console to launch reviews (with image uploads and per-run reviewer / chairman selection), browse history and download Word / MD / HTML; plus `export` and `history` commands
- **Standalone desktop app (Electron)** — [desktop/](desktop/README.md): frameless window with a redesigned three-page UI (New Review / History / Models & Access), native file picker and menus; `npm run build` produces a portable Windows exe users can simply double-click
- **Central data directory** — reports, comparisons, cache and temp files land in `D:\Pingshentuan\` (`reports\` / `cache\` / `tmp\`) by default instead of scattering into the current working directory; override with `--out` or `PINGSHENTUAN_HOME`
- **Editor integrations** — Obsidian plugin and a minimal VS Code extension under [integrations/](integrations/)
- **Polished HTML report** — single-file `report.html`, Apple-style cards, auto dark/light with manual toggle, responsive, print-friendly, zero external assets, full XSS escaping
- **Bilingual** — `--lang zh|en` switches prompts, mock outputs and report language
- **Agent-ready** — zero-dependency MCP server (4 tools), local HTTP API (REST + OpenAI-compatible shim), CLI, Node API, GitHub Action
- **Reliable** — concurrency control, timeouts, retry/backoff for 429/5xx/network errors, per-reviewer failure isolation, run records preserved on failure
- **Try without keys** — `--demo` runs the full pipeline (including follow-up, English, HTML report) with local mock models

## Quick start

Requires Node.js >= 18. No other dependencies.

```bash
git clone https://github.com/1aaahyz/pingshentuan.git
cd pingshentuan
node bin/pingshentuan.js --help
# or: npm link  →  pingshentuan --help
```

```bash
pingshentuan init             # creates council.config.json + .env.example
cp .env.example .env          # fill in at least one API key
pingshentuan doctor           # connectivity check
pingshentuan review my-plan.md
```

Try it without any API key:

```bash
pingshentuan review examples/demo-doc.md --demo
```

Sample reports (open `report.html` in a browser):

| Sample | Notes |
| --- | --- |
| [examples/sample-report](examples/sample-report/report.html) | Chinese demo report |
| [examples/sample-report-en](examples/sample-report-en/report.html) | English demo report (`--lang en`) |
| [examples/sample-followup-report](examples/sample-followup-report/report.html) | Follow-up demo against [demo-doc-v2.md](examples/demo-doc-v2.md) |
| [examples/qwen-council-sample](examples/qwen-council-sample/report.html) | Real-model run (qwen-plus + qwen-max, `--template prd --focus metrics,feasibility`) |

> The first three come from `--demo` (local mock models, structure only); the last one is a real API run.

### One-command setup (recommended)

Pick a template, fill in keys, and let the tool generate config + agent templates automatically:

```bash
pingshentuan setup                                    # interactive wizard
pingshentuan setup --profile starter --key deepseek=sk-xxx
pingshentuan setup --providers deepseek,qwen --key deepseek=sk-xxx --key qwen=sk-yyy --check
```

- **Profiles**: `starter` (DeepSeek + Qwen + Kimi), `lean` (DeepSeek + Qwen), `local` (Ollama + vLLM, no keys), `overseas` (OpenAI + OpenRouter), or pick with `--providers`; override models with `--model preset=model`, pick a chairman with `--chair`
- **Writes / merges**: `council.config.json` (keeps existing `options` / `prompts`) and `.env` (updates/appends only the keys you provide; keys never go into the config)
- **Generates agent templates** in `pingshentuan-integrations/`: `mcp.json` (ready-to-paste `mcpServers` snippet with absolute paths), `review-docs.yml` (GitHub Action workflow) and `README.md` with merge steps
- Options: `-o/--out <dir>`, `--env <path>`, `--no-agent`, `--install-agent` (also write the MCP config into detected local agents), `--check` (probe connectivity right after saving)
- **GUI wizard**: desktop app → "模型与接入 → 快速接入向导" (same backend: `GET/POST /api/setup`)

### Direct agent access (MCP / prompt)

Let Qoder, Claude Code, Codex, OpenCode and friends use the council right from chat — no hand-merging of `mcp.json`:

```bash
pingshentuan agent list                       # detect installed agent clients + install status
pingshentuan agent install                    # write MCP config into detected clients (auto)
pingshentuan agent install --target project   # or write <project>/.mcp.json (auto-read by Qoder / Claude Code)
pingshentuan agent install --target all       # detected clients + project .mcp.json
pingshentuan agent prompt                     # print a paste-ready prompt for any agent
pingshentuan agent uninstall                  # undo (removes only pingshentuan entries)
```

- **Targets**: `qoder-cn` (Qoder CN IDE → `~/.qoder-cn/mcp.json`), `workbuddy` (Tencent WorkBuddy → `~/.workbuddy/mcp.json`), `codebuddy` (Tencent CodeBuddy → `~/.codebuddy/mcp.json`), `qoder` (Qoder CLI intl → `~/.qoder/settings.json`), `claude-code` (`~/.claude.json`), `cursor`, `codex` (`~/.codex/config.toml`), `opencode`, `windsurf`, `claude-desktop`, `gemini`, `project` (`.mcp.json`), `vscode` (`.vscode/mcp.json`)
- **China desktop clients**: after installing into Qoder CN, open "MCP 服务 → 我的服务" to see `pingshentuan`; WorkBuddy requires clicking "信任" once on the connector page; **Doubao / QwenWork (千问办公)** only accept in-app connectors — start the desktop app or `pingshentuan serve`, add a custom connector of type HTTP (Streamable HTTP) with URL `http://127.0.0.1:8787/mcp` (or pick STDIO with the command / args / env printed by `pingshentuan agent prompt`)
- **Safe merging**: existing files are backed up once to `*.pingshentuan.bak`, other MCP entries are preserved, repeated runs are idempotent, and unparsable JSON is skipped with an error — never overwritten
- **After install**: restart / reload your agent (Qoder CLI: `/mcp reload`) to get `review_document`, `compare_documents`, `list_models`, `list_reports`, `get_report`
- **No MCP?** Paste the output of `pingshentuan agent prompt` (or `pingshentuan-integrations/agent-prompt.md`) into any agent; it will call the council via CLI / OpenAI-compatible endpoint
- **Desktop app**: "模型与接入 → Agent 直接接入" offers one-click install / uninstall / copy prompt; the packaged app ships its own Node runtime (`ELECTRON_RUN_AS_NODE=1`), so users do not need Node installed
- One command for config + agent: `pingshentuan setup --profile lean --key deepseek=sk-xxx --install-agent`

## Templates & focus dimensions

```bash
pingshentuan review proposal.md --template paper --focus logic,facts
pingshentuan review deck.md --template pitch --focus competitive,feasibility
pingshentuan review my.md --lang en --template prd
```

- **Templates**: `general`, `prd`, `paper`, `pitch`, `resume`, `report`
- **Focus**: `logic`, `facts`, `compliance`, `metrics`, `structure`, `feasibility`, `competitive`, `writing` (or `all`)
- Also configurable via `options.template` / `options.focus`.

## Follow-up review

```bash
pingshentuan review revised.md --follow-up reports/my-plan-20261216-183000
```

- Extracts the previous checklist from `meta.json` stats (falling back to inline JSON, then Markdown `- [ ]` items; v0.1 reports supported)
- Every reviewer verifies each item as **resolved / partial / unresolved** with evidence and reports newly introduced issues
- The chairman produces a resolution table and verdict; `meta.json` stores `stats.followUp` (resolution rate etc.)

## Consensus stats

Reviewers and the chairman end their answers with a fenced `json` block (`findings[]`, `issues[].raisedBy`, `disputes[]`, `actions[]`, follow-up `checklist[]`). Pingshentuan parses it to compute per-reviewer P0/P1/P2 counts, consensus issues, consensus rate, disputes and actions, stores them in `meta.json` → `stats`, and **strips the JSON block** from `final-review.md` so the final document stays clean. If the chairman doesn't follow the format, nothing breaks: `stats.chairman.parsed` is `false`.

## Resume & cache

```bash
pingshentuan review my-plan.md --resume reports/my-plan-20261216-183000
```

- Reuses successful reviews / critiques / chairman output (`↺ reused`), re-runs only failed or missing calls
- Verifies the document sha256 so different documents can't be mixed; inherited rounds are kept
- Successful calls are cached in `.pingshentuan-cache/` keyed by model + messages + temperature + maxTokens (`--no-cache` disables)

## Long documents

When a document exceeds `maxInputChars` (default 60000 chars), it is split by headings (or hard-split when needed) and reviewed chunk by chunk, then merged per reviewer. Cross-critique and chairman stages receive the document outline instead of the full text. `meta.json` records `document.chunked` and the chunk list. Set `chunkLongDocs: false` to fall back to truncation.

## Inputs: text, Word, images, folders, archives

| Input | How |
| --- | --- |
| Markdown / plain text | `pingshentuan review plan.md` (any UTF-8 text file) |
| Word (`.docx`) | `pingshentuan review plan.docx` — extracts paragraphs and table text; add `--docx-images` to also send embedded pictures as multimodal input |
| Image as the subject | `pingshentuan review mockup.png` (png / jpg / webp / gif) |
| Document + images | `pingshentuan review plan.md --image wireframe.png --image home.jpg` — repeatable; local paths, `http(s)://` URLs or `data:image/...` |
| Folder | `pingshentuan review ./docs` — recursively collects docs / code / `.docx` / HTML and merges them into a "document bundle" before reviewing; images inside are attached (up to `maxImages`) |
| Archive (`.zip`) | `pingshentuan review bundle.zip` — reads the zip in place; `__MACOSX`, hidden files, binary files and unsafe paths (`..`, absolute) are skipped (`.rar` / `.7z` / `.tar`: extract first or repack as `.zip`) |

- **Document bundle**: the collected files become one Markdown document — header with source, counts, ignored stats and a file list, then one section per file (`## 文件 i / N: path`); the normal pipeline runs on it. `meta.json → document.name` is the folder / archive name and the title is "文档集合：xxx".
- **Collection rules**: includes `.md / .txt / .rst / .tex / .csv / .json / .yaml / .yml / .xml / .html / .htm` (HTML → text), common code files (`.js / .ts / .py / .go / .java / .vue / .sql`, …), `.docx` and images; skips `node_modules` / `.git` / `dist` / `build` / `target` / `__pycache__` / `.venv` etc., dotfiles, Office lock files (`~$*`) and binaries.
- **Limits & safety**: up to 300 files, 2MB per file, 8MB text total, 64MB zip; over-limit files are skipped and reported in the "ignored" line and warnings; zip entries are filtered by path / extension / size before inflating (no inflating irrelevant large entries, zip-bomb guard); embedded `.docx` images are attached when `--docx-images` is on.
- Images are sent as `content: [{type:"text"...}, {type:"image_url", image_url:{url:"data:image/...;base64,..."}}]` to **vision-capable models** (switch the reviewer's `model` to e.g. a Qwen-VL model). The chairman and follow-up rounds receive the images too.
- Add `"vision": false` to a reviewer in `council.config.json` to keep it text-only; it gets a note that N images were attached but not sent.
- Defaults: up to **6 images**, **4MB** each (`options.maxImages` / `options.maxImageBytes`).
- Image copies are stored in `inputs/`; `meta.json` records name, MIME type, bytes and sha256 per image; `report.html` shows thumbnails.
- `.pdf` / `.doc` are not supported — export to `.docx`, Markdown or plain text first.

## Exports & downloads: Markdown / HTML / Word / PDF

Every run writes:

| File | Notes |
| --- | --- |
| `final-review.md` | The merged verdict as Markdown |
| `report.html` | Single-file visual report (`--no-html` to disable) |
| `final-review.docx` | **Word document** (`--no-docx` / `options.docx: false` to disable): headings, bold/italic, inline code, lists, task lists (☐/☑), tables, quotes, code blocks, horizontal rules |
| `report.html` → PDF | No native PDF writer yet — open `report.html` in a browser and use Print → Save as PDF (print styles included) |

HTTP download endpoint (`Content-Disposition: attachment`, UTF-8 filenames):

```bash
curl -OJ "http://127.0.0.1:8787/api/reports/<run>/export?format=md"
curl -OJ "http://127.0.0.1:8787/api/reports/<run>/export?format=html"
curl -OJ "http://127.0.0.1:8787/api/reports/<run>/export?format=docx"   # generated on demand if missing
```

## Custom prompt

Add your own instructions to steer the review (up to 8000 chars):

```bash
pingshentuan review plan.md --prompt "Review from an investor's perspective: business model and moat first"
pingshentuan review paper.md --prompt-file my-review-notes.md
pingshentuan compare old.md new.md --prompt "Focus the comparison on goals and metrics"
```

- The text is appended as 【User's additional instructions】 to the **independent review, follow-up and chairman** prompts (and the compare verdict), but **not** to the anonymized cross-critique stage
- Also available via `options.customPrompt`, MCP `prompt` (review_document / compare_documents), HTTP `POST /api/review` `prompt`, and the "自定义提示词" textarea in the Web console and desktop app
- Recorded in `meta.json → options.customPrompt`; `report.html` shows a "Custom prompt" pill (hover for the full text)

## Compare, lint, cost, console & editors

- **Compare two drafts**: `pingshentuan compare old.md new.md` runs the full council on both, then the chairman writes `compare.md` / `compare.json` (verdict, key differences, shared issues, next steps, `winner: A|B|tie`) plus `a/` and `b/` report folders.
- **Local lint**: deterministic structural hints (`lint.md`, `meta.json → lint`, rendered in `report.html`); disable with `--no-lint`.
- **Cost & budget**: reference prices in USD per 1M tokens (approximate — override via `options.pricing`), `options.currency`, `meta.json → cost` with cache savings and unknown models; `--dry-run` prints an upper-bound estimate; `--budget` stops before the next stage when exceeded.
- **Web console**: `pingshentuan ui` (= `serve`); open `http://127.0.0.1:8787/` for a single-page console (start reviews with path/text/images, template/focus/rounds/lang, per-run reviewer checkboxes + chairman select, live result with download buttons, searchable history). With `--token`, the shell loads publicly and API calls use the token entered in the top bar.
- **Export & history commands**: `pingshentuan export <runDir> [--format docx|md|html] [-o file]`, `pingshentuan history [--out dir] [--search kw] [--limit n] [--json]`.
- **Editors**: Obsidian plugin ([integrations/obsidian/pingshentuan](integrations/obsidian/pingshentuan/README.md)) and VS Code extension ([integrations/vscode](integrations/vscode/README.md)) — both shell out to the local CLI; configure the absolute path of `bin/pingshentuan.js`.
- **MCP**: five tools now — `review_document`, `list_models`, `list_reports`, `get_report`, `compare_documents`.

## Desktop app (Electron)

For a "double-click to open" experience, `desktop/` provides a standalone desktop app:

```bash
cd desktop
npm install          # Electron + packager (devDependencies only; the core stays zero-dependency)
npm start            # real-model mode
npm run start:demo   # offline demo mode
npm run build        # portable build → desktop/dist/Pingshentuan-win32-x64/Pingshentuan.exe
```

The Electron main process starts the local review server from `src/server.js` in-process and loads a desktop-specific redesigned UI served at `/app` (frameless window, translucent sidebar, New Review / History / Models & Access pages, native file picker and menus). In the review UI you can **pick the reviewers for this run (multi-select of configured models / agents, missing keys flagged) and the chairman (any configured model)**, drag & drop a document onto the card, hit `Ctrl/⌘+Enter` to start, and the app remembers your last-used settings. Reviews run as **background tasks**: the sidebar "任务" rail lists running / queued / finished / failed tasks (click to switch, clear finished), and the main page shows a live stage stepper plus one card per AI — **thinking (model `reasoning_content`) and review / critique / chairman output appear as soon as each AI finishes**; finished results keep the full per-AI "评审与思考过程" section, and history items have a "过程" button to replay it. No backend, accounts or fees; config and reports live in the central data directory `D:\Pingshentuan\` (`council.config.json`, `.env`, `reports\`, `cache\`, `tasks\`, `tmp\`; falls back to `~/Pingshentuan` without a D: drive, override with `PINGSHENTUAN_HOME`). Publish the built folder as a zip in GitHub Releases — free to host, and old builds keep working without any server of yours.

## HTML report

Each run writes `report.html` (disable with `--no-html`): hero with verdict pills, four stat cards (consensus / disputes / actions / consensus rate — or resolution rate for follow-ups), council scorecard, rendered final review, collapsible raw reviews and critiques. Auto dark/light via `prefers-color-scheme` plus a manual toggle persisted in `localStorage`. Everything is escaped before rendering; the bundled Markdown renderer never passes raw HTML through.

## Agent & code integration

### MCP server (stdio)

```bash
pingshentuan mcp -c /abs/path/council.config.json --env /abs/path/.env
pingshentuan mcp --print-config      # prints a paste-ready mcpServers snippet
```

| Tool | Arguments | Description |
| --- | --- | --- |
| `review_document` | `path` or `text`, `name`, `rounds`, `only`, `chair`, `template`, `focus`, `lang`, `prompt`, `followUp`, `outDir` | Runs the council and returns the final review, paths, consensus stats; pass `followUp` (previous run name / dir) for a re-review |
| `list_models` | — | Lists configured reviewers, chairman and key status |
| `list_reports` | `outDir` (optional) | Lists generated reports, newest first |
| `get_report` | `run`, `outDir` (optional) | Returns a report's `final-review.md` (path-traversal safe) |

### CLI

Any shell-capable agent can run `pingshentuan review doc.md --out reports`, parse the `报告已生成：<path>` line and read `final-review.md` / `report.html` / `meta.json`. Exit codes: `0` ok, `1` runtime failure, `2` usage/config error.

### Node API

```js
import { runCouncil, loadConfig } from "pingshentuan";

const config = loadConfig("./council.config.json");
const result = await runCouncil({
  docText: "# My plan\n...",
  docName: "my-plan.md",
  config,
  outRoot: "reports",
  overrides: { options: { rounds: 1, template: "prd", focus: ["logic", "metrics"] } },
  followUpTarget: null,
  resumeDir: null,
});
console.log(result.finalPath, result.htmlPath, result.stats.chairman.consensusRate);
```

See [src/index.js](src/index.js) for the full export list.

### HTTP API (REST + OpenAI-compatible shim)

```bash
pingshentuan serve --port 8787          # falls forward to a free port if busy
pingshentuan serve --port auto          # OS-assigned free port
```

- REST: `POST /api/review` (`text` / `path` / `.docx` / `images` / `docxImages`), `GET /api/reports`, `GET /api/reports/<run>`, `GET /api/reports/<run>/html`, `GET /api/reports/<run>/export?format=md|html|docx`, `GET /api/models`, `GET /health`
- OpenAI-compatible: `POST /v1/chat/completions` (treats the last user message as the document and returns the merged review as a standard `chat.completion`), `GET /v1/models`
- Binds to `127.0.0.1` by default; enable bearer auth with `--token` or `PINGSHENTUAN_TOKEN`; `--demo` for local testing
- Fields, curl examples and status codes: [docs/http-api.md](docs/http-api.md)

### GitHub Action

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

The final review is appended to the job summary and the full report is uploaded as an artifact. Details: [docs/github-action.md](docs/github-action.md).

## Configuration

```json
{
  "reviewers": [
    { "preset": "deepseek" },
    { "preset": "qwen", "name": "Qwen", "model": "qwen-max" },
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
    "customPrompt": "",
    "maxImages": 6,
    "maxImageBytes": 4194304
  },
  "prompts": { "review": "prompts/review.md" }
}
```

- `reviewers` (required): preset references or custom `name / baseUrl / model / apiKeyEnv / apiKeyOptional / vision / extraHeaders` (`"vision": false` = text-only reviewer)
- `chairman` (optional): a reviewer name, a standalone model object, or omitted (first reviewer)
- `prompts` (optional): override templates with files relative to the config dir; stages `review`, `critique`, `chairman`, `followup`, `chairmanFollowup`; placeholders `{{title}} {{document}} {{brief}} {{reviews}} {{critiques}} {{checklist}}`

### Built-in presets

| preset | default name | default model | key env | endpoint |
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
| `ollama` | Ollama | qwen3:8b | no key | 127.0.0.1:11434/v1 |
| `vllm` | vLLM | your-model | no key | 127.0.0.1:8000/v1 |

> Model names change quickly — adjust `model` to what your account actually offers (Doubao may need an endpoint ID; Ollama requires `ollama pull <model>` first).

## Output layout & data directory

All artifacts live under one **data directory** by default — nothing is scattered into the current working directory:

```text
D:\Pingshentuan\                  # default data directory (~/Pingshentuan on non-Windows or without a D: drive)
├─ reports\                       # review / compare reports (default for CLI, MCP, HTTP, console and desktop app)
│  └─ my-plan-20261216-183000\
│     ├─ report.html              visual report (single file, light/dark)
│     ├─ final-review.md          merged verdict (structured JSON block stripped)
│     ├─ final-review.docx        Word document
│     ├─ lint.md                  local rule-check results
│     ├─ inputs\                  copies of image inputs (when any)
│     ├─ reviews\ · critiques\    raw reviews and cross-critiques
│     ├─ 00-input.md              copy of the reviewed document (or image manifest)
│     └─ meta.json                metadata: models, timings, usage, status, sha256, stats
├─ cache\                         # cross-run cache (default options.cacheDir: null)
├─ tasks\                         # desktop task records: running / finished tasks and per-AI process events (last 60 kept)
└─ tmp\                           # temp files (e.g. desktop packaging staging)
```

- Override per run with `--out <dir>` (or MCP/HTTP `outDir`); override the whole data directory with `PINGSHENTUAN_HOME=<dir>`
- The desktop app also keeps `council.config.json` and `.env` in this directory (menu "打开配置目录")
- Directories are created on first review / comparison / desktop launch; read-only commands (`--dry-run`, `history`) do not create anything

## CLI reference

| Command | Description |
| --- | --- |
| `setup [--profile starter\|lean\|local\|overseas] [--providers a,b] [--key preset=key] [--model preset=model] [--chair name] [--install-agent] [--check]` | One-command onboarding: generates/merges config, `.env` and agent templates (MCP / Action) |
| `agent list\|install\|uninstall\|prompt [--target auto\|all\|<ids>] [--project <dir>] [--lang zh\|en]` | Direct agent access: detect + write MCP configs (backed up, idempotent) / remove / print a universal prompt |
| `init [--force]` | Create `council.config.json` and `.env.example` |
| `models [-c config]` | Show reviewers, chairman, key status, template & language defaults |
| `doctor [--demo]` | Probe every model with a tiny request |
| `mcp [-c config] [--env path] [--demo] [--print-config]` | Run the MCP server (stdio) |
| `ui [--port 8787] [--token token] [--demo]` | Start the Web console (alias of `serve`, open `http://127.0.0.1:8787/`) |
| `serve [-p port\|auto] [--host host] [--token token] [--demo]` | Start the local HTTP API (REST + OpenAI-compatible shim + console); busy ports fall forward automatically |
| `review <file\|image> [options]` | Review a Markdown / plain-text / `.docx` / image input |
| `compare <A> <B> [options]` | Two-draft comparison (full review of both + chairman verdict) |
| `export <runDir> [--format docx\|md\|html] [-o file]` | Export a report |
| `history [--out dir] [--search kw] [--limit n] [--json]` | List historical reports |
| `help` / `--version` | Help / version |

`review` options: `-c/--config`, `-o/--out`, `--rounds 1|2`, `--only a,b`, `--chair name`, `--template name`, `--focus a,b`, `--lang zh|en`, `--prompt "text"`, `--prompt-file path`, `--image path|url` (repeatable), `--docx-images`, `--follow-up path`, `--resume dir`, `--no-cache`, `--no-html`, `--no-docx`, `--no-lint`, `--budget <amount>`, `--env path`, `--demo`, `--dry-run`, `-h/--help`.

## Development

```bash
node --test tests/     # fully offline: local mock OpenAI server + built-in demo models
```

More: [docs/why-council.md](docs/why-council.md) (single model vs. council) · [docs/github-action.md](docs/github-action.md) · [docs/http-api.md](docs/http-api.md) · [CHANGELOG.md](CHANGELOG.md)

## Notes

- **Privacy**: document text is sent to the model providers you configure.
- **Cost**: rounds 2 + 3 reviewers + separate chairman = 7 calls; token usage is recorded in `meta.json`; use cache, `--rounds 1` or `--only` to cut cost.
- **Use judgement**: review quality depends on the models you pick.

## License

[MIT](LICENSE)
