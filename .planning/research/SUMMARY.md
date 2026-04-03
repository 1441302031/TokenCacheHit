# Project Research Summary

**Project:** Kscc Cache Stats Skill
**Domain:** Claude API 缓存命中率查看工具 (CLI/Skill)
**Researched:** 2026-04-03
**Confidence:** HIGH

## Executive Summary

本项目是一个 Kscc 本地 Skill，用于查看 Claude API 请求的缓存命中情况。它读取 `~/.claude/projects/` 下已有的 JSONL 会话日志，提取 `cache_read_input_tokens`、`cache_creation_input_tokens` 等字段，提供按项目、日期、模型的筛选和统计。Cache Read 价格仅为 Input 的 10%，命中率直接决定成本，因此这个工具对频繁使用 Claude Code 的开发者有明确价值。

技术方案高度确定：纯 Node.js、零外部依赖、CommonJS 模块，完全复用 Kscc 现有基础设施。架构采用经典的分层管道模式——Scanner（文件发现） -> Analyzer（聚合计算） -> Formatter（输出渲染），每层职责单一、可独立测试。数据流清晰：JSONL 流式逐行读取 -> 过滤 `type === 'assistant'` 的记录 -> 按维度聚合 token 统计 -> 输出表格或 JSON。

主要风险集中在数据解析层：JSONL 中缓存字段可能为 `null`（非 `0`），只有 `type: 'assistant'` 行有 usage 数据，目录名是哈希编码而非项目名，并发写入可能导致截断行。这些风险已有明确的预防策略（nullish coalescing、类型过滤、sessions-index.json 读取、try/catch 跳过），且都在 ARCHITECTURE.md 和 PITFALLS.md 中详细记录，实施风险可控。

## Key Findings

### Recommended Stack

纯 Node.js v24 + CommonJS，零外部依赖。仅使用 `fs`、`path`、`os`、`readline`、`crypto` 内置模块。命令通过 `.claude/commands/cache-stats/stats.md` 定义，核心逻辑放在 `.claude/get-shit-done/bin/cache-stats.cjs`。所有现有 Kscc hook 和工具链都使用相同模式，一致性强。

**Core technologies:**
- **Node.js v24** (已安装 v24.14.0)：运行环境，零额外安装成本
- **CommonJS (`require`)**：与 Kscc `package.json` 的 `"type":"commonjs"` 保持一致
- **`readline` + `fs.createReadStream`**：流式逐行读取 JSONL，内存占用恒定
- **Markdown + YAML Frontmatter**：命令定义格式，与 50+ 现有 GSD 命令一致
- **Node.js stdin/stdout JSON 协议**：Hook 通信标准，从现有 hook 源码验证

### Expected Features

**Must have (table stakes):**
- 缓存 Token 统计（cache_read / cache_creation / input / output）— 工具存在的唯一理由
- 缓存命中率计算 `hit_rate = cache_read / (cache_read + input)` — 用户最关心的数字
- 按项目 / 日期范围 / 模型筛选 — 基本可用性
- 终端表格输出 + JSON 输出 (`--json`) — 人类可读 + 机器可读
- Token 总量汇总 — 全局概览

**Should have (v1 建议加入，低成本高价值):**
- 成本节省估算 — 将命中率转化为金钱，用户感知强烈
- 自动摘要模式 — 无参数运行即看到关键数据，最佳默认体验

**Defer (v2+):**
- 按 Session 细粒度统计 + Top 低命中率排名
- 命中率趋势（按天 ASCII 折线图）
- 缓存类型细分（ephemeral 1h vs 5m）
- 增量扫描（性能优化，非功能缺失）

### Architecture Approach

分层管道架构：CLI Entry -> Command -> Scanner -> Analyzer -> Formatter，辅以 Store 做 JSON 缓存和 File Reader 做流式读取。Scanner 只负责"找到文件 -> 逐行解析 -> yield 对象"，过滤和聚合在 Analyzer 中进行，职责分离清晰。

**Major components:**
1. **Scanner** — 遍历 `~/.claude/projects/` 目录结构，按条件筛选文件路径，调用 File Reader
2. **File Reader** — `fs.createReadStream` + `readline.createInterface` 流式读取单个 JSONL，逐行 yield JSON 对象
3. **Analyzer** — 过滤有效记录（type=assistant, 非 meta/sidechain），按维度聚合 tokens，计算命中率
4. **Store** — 读写 `~/.claude/cache-stats/` 下的统计结果 JSON 文件
5. **Formatter** — 表格输出（终端）或 JSON 输出（管道），处理中文字符宽度对齐
6. **CLI Entry + Command** — 手写 `process.argv` 参数解析，命令组合编排 Scanner -> Analyzer -> Formatter

### Critical Pitfalls

1. **缓存字段为 null 导致计算异常** — `cache_read_input_tokens` 在无缓存命中时为 `null` 而非 `0`，必须全部使用 `?? 0` 默认值，命中率计算需处理分母为 0 的情况
2. **JSONL 行类型混杂** — 只有 `type: "assistant"` 行有 usage 数据，`user`/`system` 行访问 usage 会得到 `undefined`，必须严格过滤
3. **项目目录名是哈希编码** — `~/.claude/projects/` 下是编码后的目录名，需读取 `sessions-index.json` 的 `originalPath` 还原真实项目名
4. **JSONL 并发写入导致截断行** — 活跃会话的 JSONL 文件可能被 Claude Code 同时写入，最后一行可能不完整，必须 try/catch 跳过解析失败的行
5. **SKILL.md 上下文爆炸** — Skill body 必须控制在 3000 词以内，解析逻辑放 scripts/ 子目录按需加载

## Implications for Roadmap

基于研究，建议分为 4 个阶段：

### Phase 1: 数据解析引擎 (JSONL Parser)
**Rationale:** 所有后续功能依赖数据解析，且 PITFALLS.md 中 13 个 pitfall 有 7 个集中在这一层（null 字段、行类型过滤、截断行、子代理消息污染、路径处理、大文件内存、ephemeral 字段语义），必须先稳固这一层。
**Delivers:** 可靠的 JSONL 流式读取器 + 记录过滤器 + 安全的字段提取
**Addresses:** 缓存 Token 统计（核心数据提取部分）
**Avoids:** Pitfall 1 (null 字段), Pitfall 2 (行类型混杂), Pitfall 6 (截断行), Pitfall 7 (ephemeral 混淆), Pitfall 8 (Windows 路径), Pitfall 9 (大文件内存), Pitfall 12 (子代理消息污染)

### Phase 2: 分析与存储 (Analyzer + Store)
**Rationale:** 依赖 Phase 1 的干净数据流，实现聚合计算和结果持久化。这是核心业务逻辑层。
**Delivers:** 按项目/日期/模型维度的 token 聚合、命中率计算、成本节省估算、结果 JSON 缓存
**Addresses:** 缓存命中率计算、Token 总量汇总、成本节省估算、按项目/日期/模型筛选（计算部分）
**Avoids:** Pitfall 3 (哈希目录名 — 通过 sessions-index.json), Pitfall 11 (sessions-index 缺失 — fallback), Pitfall 13 (`.claude.json` 过时 — 只从 JSONL 聚合)

### Phase 3: 输出与命令层 (Formatter + CLI)
**Rationale:** 依赖 Phase 2 的分析结果，实现用户交互层。终端表格和 JSON 输出相对独立，可在分析层稳定后并行开发。
**Delivers:** 终端表格输出（中文对齐）、JSON 输出、自动摘要模式、CLI 参数解析与命令路由
**Addresses:** 终端表格输出、JSON 输出、自动摘要模式、按项目/日期/模型筛选（参数解析部分）

### Phase 4: Skill 集成与文档
**Rationale:** 将完成的功能包装为 Kscc Skill，处理 SKILL.md 结构、description 精确性、allowed-tools 声明等 Skill 特有问题。
**Delivers:** 完整的 Skill 包（SKILL.md + command markdown + 可选 hook），可被 Kscc 识别和调用
**Addresses:** `/cache-stats:stats` 命令入口
**Avoids:** Pitfall 4 (上下文爆炸 — body < 3000 词), Pitfall 5 (不触发/误触发 — 精确 description), Pitfall 10 (工具权限缺失 — 声明 allowed-tools)

### Phase Ordering Rationale

- Phase 1 必须最先：数据解析是所有功能的根基，且集中了最多 pitfall，需要先验证 JSONL 数据结构和边界情况
- Phase 2 紧随其后：分析层依赖 Phase 1 的数据输出格式，且包含核心业务价值（命中率、成本估算）
- Phase 3 可与 Phase 2 部分并行：Formatter 的输出格式可先定义接口，等 Analyzer 结果结构确定后对接
- Phase 4 最后：Skill 集成是包装层，功能未完成前不应处理集成问题
- v2 功能（session 细粒度、趋势图、增量扫描）不在当前路线图中，等 v1 验证价值后再规划

### Research Flags

Phases likely needing deeper research during planning:
- **Phase 1:** 需要验证实际 JSONL 文件的完整字段结构（已从 STACK.md 的数据验证中获得 HIGH 信心，但 ephemeral 字段的边界情况可能需要更多样本）
- **Phase 2:** 成本节省估算的精确计算模型（当前是简化模型，未考虑 cache write 的额外 25% 费用，FEATURES.md 标注为 MEDIUM 信心）

Phases with standard patterns (skip research-phase):
- **Phase 3:** 终端表格输出和 CLI 参数解析是成熟模式，ARCHITECTURE.md 已给出完整代码示例，信心 HIGH
- **Phase 4:** Skill 结构虽未经官方文档验证（MEDIUM 信心），但可从现有 GSD 命令和 hook 模式直接推断

## Confidence Assessment

| Area | Confidence | Notes |
|------|------------|-------|
| Stack | HIGH | 从 Kscc 代码库直接验证，所有技术选型有现成参考实现 |
| Features | HIGH | 基于明确的项目需求范围，定价数据来自 Anthropic 官方文档 |
| Architecture | HIGH | 流式管道模式是 Node.js 标准实践，每层可独立测试 |
| Pitfalls | HIGH | 13 个 pitfall 均有具体代码示例和预防策略，来自实际源码分析 |

**Overall confidence:** HIGH

四项研究的信心均为 HIGH，因为：
- STACK.md 从 Kscc 现有代码和 package.json 直接验证
- FEATURES.md 基于明确的项目定义和 Anthropic 官方定价
- ARCHITECTURE.md 给出了完整的代码模式和构建顺序
- PITFALLS.md 的每个 pitfall 都引用了具体源码位置（sdk-tools.d.ts、profile-pipeline.cjs 等）

### Gaps to Address

- **成本计算精度:** 成本节省估算当前使用简化模型（未考虑 cache write 额外费用）。在 Phase 2 实现时需要决定是否精确计算，或提供"估算"标注。
- **Skill 官方文档:** Skill 的 SKILL.md 结构是从现有 GSD 模式推断的，未经 Claude Code 官方 Skill 开发文档验证。Phase 4 实施前建议确认最新规范。
- **中文字符宽度:** 终端表格的中文字符宽度处理在零依赖条件下需要用启发式方法，具体实现可能需要在不同终端环境中测试。

## Sources

### Primary (HIGH confidence)
- Kscc 代码库（`H:/DemoWorkSpace/kscc/.claude/`）— hook 模式、命令格式、package.json 配置
- `sdk-tools.d.ts` — Usage 对象的权威类型定义
- `profile-pipeline.cjs` — JSONL 解析的参考实现
- Node.js 官方文档（readline, fs）— 流式读取 API
- Anthropic 官方定价文档 — Cache Read/Write 价格
- 实际 JSONL 文件（`~/.claude/projects/`）— 数据结构验证

### Secondary (MEDIUM confidence)
- Claude Code Skill 开发最佳实践（WebSearch）— SKILL.md 结构和陷阱
- Helicone / Langfuse — LLM 可观测性平台功能参考
- 成本节省计算模型 — 简化估算，未考虑全部定价因素

### Tertiary (LOW confidence)
- 无

---
*Research completed: 2026-04-03*
*Ready for roadmap: yes*
