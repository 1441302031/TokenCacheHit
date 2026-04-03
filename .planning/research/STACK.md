# Technology Stack

**Project:** Kscc Cache Stats Skill
**Researched:** 2026-04-03

## Recommended Stack

### Runtime

| Technology | Version | Purpose | Why |
|------------|---------|---------|-----|
| Node.js | v24.x (已安装 v24.14.0) | Skill 运行环境 | Kscc 所有 hook 和工具链都基于 Node.js，零额外安装成本。项目约束明确要求 "零外部依赖"。 |

### 模块系统

| Technology | Version | Purpose | Why |
|------------|---------|---------|-----|
| CommonJS (`require`) | — | 模块格式 | Kscc 的 `package.json` 设置了 `"type":"commonjs"`，所有现有 hook（`gsd-statusline.js`、`gsd-prompt-guard.js` 等）和 `gsd-tools.cjs` 都使用 `require`。Skill 必须与之保持一致。 |

**信心等级：HIGH** — 直接从 Kscc 代码库验证。

### 命令格式

| Technology | Version | Purpose | Why |
|------------|---------|---------|-----|
| Markdown + YAML Frontmatter | — | 命令定义 | Kscc 自定义命令使用 `.claude/commands/{namespace}/{name}.md` 格式，前置 YAML 包含 `name`、`description`、`argument-hint`、`allowed-tools` 字段。 |

**信心等级：HIGH** — 从 50+ 个现有 GSD 命令文件验证。

### Hook 脚本

| Technology | Version | Purpose | Why |
|------------|---------|---------|-----|
| Node.js stdin/stdout JSON 协议 | — | Hook 通信 | Kscc hooks 通过 stdin 读取 JSON（包含 `tool_name`、`tool_input`、`session_id` 等），通过 stdout 返回 JSON（`hookSpecificOutput`）。这是 Claude Code 的标准 hook 协议。 |

**信心等级：HIGH** — 从 `gsd-prompt-guard.js`、`gsd-statusline.js`、`gsd-context-monitor.js` 源码验证。

### 内置 Node.js 模块（零外部依赖）

| 模块 | 用途 | 使用场景 |
|------|------|----------|
| `fs` (fs/promises) | 读取 JSONL 文件，写入 JSON 输出 | 读 `~/.claude/projects/{project}/{session}.jsonl` |
| `path` | 跨平台路径拼接 | 处理 Windows/Unix 路径差异 |
| `os` | 获取 `os.homedir()` | 定位 `~/.claude/` 目录 |
| `readline` | 逐行读取大文件 | JSONL 流式解析 |
| `crypto` | 文件哈希（如需要） | 缓存数据指纹 |

**信心等级：HIGH** — 这些是 Kscc 现有 hook 中已使用的模式，且符合项目 "零外部依赖" 约束。

### 文件/数据格式

| 格式 | 用途 | 结构 |
|------|------|------|
| JSONL | 输入：会话日志 | 每行一个 JSON 对象，包含 `type: "assistant"`、`message.model`、`message.usage.*` 字段 |
| JSON | 输出：统计数据 | 写入 `~/.claude/cache-stats/{project}.json` |

**JSONL 关键字段（已验证实际数据结构）：**
```
message.usage.input_tokens          — 总输入 token
message.usage.cache_read_input_tokens     — 缓存命中 token
message.usage.cache_creation_input_tokens — 缓存创建 token
message.usage.cache_creation.ephemeral_1h_input_tokens — 1h 缓存
message.usage.cache_creation.ephemeral_5m_input_tokens — 5m 缓存
message.usage.output_tokens               — 输出 token
message.model                             — 模型名称
```

**信心等级：HIGH** — 从实际 JSONL 文件验证数据结构。

## 具体文件结构

基于 GSD 的命令和 agent 模式，Cache Stats Skill 的文件布局应为：

```
.claude/
  commands/
    cache-stats/
      stats.md          ← /cache-stats:stats 主命令
  hooks/
    cache-stats-collector.js  ← (可选) PostToolUse hook
  get-shit-done/
    bin/
      cache-stats.cjs   ← 核心逻辑（CLI 工具）
```

**为什么这个结构：**
- 命令放在 `commands/cache-stats/` 命名空间下，避免与 `commands/gsd/` 冲突
- 核心逻辑在独立 `.cjs` 文件中，命令 `.md` 文件只做路由（与 GSD 的 `stats.md` → `workflows/stats.md` 模式一致）
- Hook 放在 `hooks/` 目录与现有 hook 并列

**信心等级：MEDIUM** — 这是从 GSD 模式推断的结构，未经官方 "Skill" 文档验证（Claude Code 官方文档无法访问）。

## 不要用什么以及为什么

| 不用 | 原因 |
|------|------|
| **ESM (`import`)** | Kscc 的 `package.json` 是 `"type":"commonjs"`，所有现有代码都用 `require`。混用会导致兼容问题。 |
| **TypeScript** | 零外部依赖约束排除了编译步骤。Kscc 所有 hook 和工具都是纯 JS。 |
| **外部 npm 包（`commander`、`yargs` 等）** | 项目明确要求 "零外部依赖，仅使用 Node.js 内置模块"。GSD 的 `gsd-tools.cjs` 用 `process.argv` 手动解析参数。 |
| **JSON Stream 库** | 内置 `readline` 模块足够逐行读取 JSONL，无需 `JSONStream` 或 `stream-json`。 |
| **`chalk` / `ansi-colors`** | Kscc 现有 hook 直接使用 ANSI 转义码（如 `\x1b[32m`），无需额外库。 |
| **Python / 其他语言** | 必须与 Kscc Node.js 生态一致。 |
| **ESM (.mjs)** | 所有现有 Kscc 文件是 `.js` / `.cjs`。 |

## 依赖安装

```bash
# 无需安装任何东西
# 这是一个纯 Node.js 内置模块项目
npm install  # (无 package.json 依赖)
```

## 开发工具（本地开发用，不打包）

| 工具 | 用途 | 安装 |
|------|------|------|
| Node.js v24+ | 运行时 | 已安装 |
| Git | 版本控制 | 已安装 |

## Sources

- `H:/DemoWorkSpace/kscc/.claude/package.json` — CommonJS 确认
- `H:/DemoWorkSpace/kscc/.claude/hooks/gsd-statusline.js` — Hook 模式参考
- `H:/DemoWorkSpace/kscc/.claude/hooks/gsd-prompt-guard.js` — Hook stdin/stdout JSON 协议
- `H:/DemoWorkSpace/kscc/.claude/commands/gsd/stats.md` — 命令文件格式参考
- `H:/DemoWorkSpace/kscc/.claude/get-shit-done/bin/gsd-tools.cjs` — CLI 工具模式参考
- `~/.claude/projects/H--DemoWorkSpace-kscc/*.jsonl` — JSONL 数据结构验证
- `~/.claude.json` — 全局缓存统计数据验证
