# Architecture Patterns

**Domain:** JSONL 日志解析与缓存统计 CLI 工具
**Researched:** 2026-04-03

## Recommended Architecture

### 整体架构图

```
                    +------------------+
                    |    CLI Entry     |  <-- bin/cli (#!/usr/bin/env node)
                    |  (参数解析 & 路由) |
                    +--------+---------+
                             |
                   +---------+---------+
                   |                   |
          +--------v-------+  +--------v--------+
          |  Command:      |  |  Command:        |
          |  cache-stats   |  |  (future cmds)   |
          +--------+-------+  +-----------------+
                   |
    +--------------+--------------+
    |              |              |
+---v----+   +-----v----+   +----v-----+
| Scanner |   | Analyzer |   | Formatter|
| (数据源) |   | (聚合计算) |   | (输出渲染) |
+---+-----+   +-----+----+   +----+-----+
    |               |              |
+---v----+   +------v----+   +----v-----+
|  File  |   |  Store    |   | Console  |
| Reader |   | (JSON缓存) |   | / JSON   |
+--------+   +-----------+   +----------+
```

### Component Boundaries

| Component | Responsibility | Communicates With | Details |
|-----------|---------------|-------------------|---------|
| **CLI Entry** | 解析命令行参数，路由到对应 command | Command 层 | 手写参数解析（零依赖），处理 `--project`, `--from`, `--to`, `--model` 等选项 |
| **Command** | 编排 Scanner -> Analyzer -> Formatter 的调用流程 | Scanner, Analyzer, Formatter | 命令组合层，负责流程控制和错误传播 |
| **Scanner** | 发现并读取 JSONL 文件，逐行解析为 JS 对象 | File Reader | 遍历 `~/.claude/projects/` 目录结构，按条件筛选文件路径 |
| **File Reader** | 流式读取单个 JSONL 文件，逐行 yield JSON 对象 | Scanner（被调用） | 使用 `fs.createReadStream` + `readline.createInterface`，处理大文件不爆内存 |
| **Analyzer** | 对解析后的数据对象执行聚合计算 | Store | 按项目/日期/模型维度聚合 cache_read/cache_creation/input/output tokens，计算命中率 |
| **Store** | 读写本地 JSON 缓存文件 | Analyzer（被读写） | 管理 `~/.claude/cache-stats/` 目录下的统计结果文件 |
| **Formatter** | 将分析结果格式化为终端输出或 JSON 文件 | Console | 支持表格输出（终端）和 JSON 输出（管道/文件），可扩展趋势图 |

### Data Flow

```
1. 用户输入: cli cache-stats --project myapp --from 2026-04-01
                          |
                          v
2. CLI Entry 解析参数，构造 Filter 对象
                          |
                          v
3. Scanner 根据 Filter 扫描 ~/.claude/projects/myapp/*.jsonl
                          |
                          v
4. File Reader 对每个匹配文件:
   - fs.createReadStream(file)
   - readline.createInterface(stream)
   - for await (const line of rl) { yield JSON.parse(line) }
                          |
                          v
5. Analyzer 收集所有 record 对象:
   - 过滤: 检查 record.usage 是否存在，检查时间范围
   - 聚合: 按维度分组，累加 tokens
   - 计算: 命中率 = cache_read / (cache_read + input)
                          |
                          v
6. Store 将聚合结果写入 ~/.claude/cache-stats/{project}.json
                          |
                          v
7. Formatter 将结果渲染:
   - 终端: 表格 + 颜色
   - JSON: --json flag 时输出结构化 JSON
```

## Patterns to Follow

### Pattern 1: 流式逐行解析（Stream-based Line Parsing）

**What:** 使用 Node.js 内置 `readline.createInterface` 配合 `fs.createReadStream`，逐行读取 JSONL 文件并解析。

**When:** 处理大型日志文件（可能几十 MB），不适合一次性 `readFile` 全部加载到内存。

**Why (对本项目):** Claude Code 的会话日志可能持续增长，逐行流式处理确保内存占用恒定，无论文件多大。

```javascript
// 核心模式 — 零外部依赖
const fs = require('fs');
const readline = require('readline');
const path = require('path');

async function* readJsonl(filePath) {
  const stream = fs.createReadStream(filePath, { encoding: 'utf-8' });
  const rl = readline.createInterface({ input: stream, crlfDelay: Infinity });
  let lineNum = 0;
  for await (const line of rl) {
    lineNum++;
    if (!line.trim()) continue;
    try {
      yield { data: JSON.parse(line), line: lineNum, file: filePath };
    } catch (e) {
      // 跳过损坏的行，记录警告但不中断
      console.warn(`Malformed JSON at ${filePath}:${lineNum}`);
    }
  }
}
```

**Confidence:** HIGH — 这是 Node.js 官方文档推荐的方式，且满足零依赖要求。

### Pattern 2: 命令组合模式（Command Composition）

**What:** 每个 CLI 命令是一个独立的函数/类，接收 parsed options，内部编排 Scanner → Analyzer → Formatter 流程。

**When:** 工具可能扩展多个命令（v1 只有 cache-stats，v2 可能有 trend、export）。

**Why (对本项目):** 保持零依赖的同时实现可扩展的命令结构，新增命令只需注册新的 handler。

```javascript
// 命令注册
const commands = {
  'cache-stats': require('./commands/cache-stats'),
};

const cmd = commands[process.argv[2]];
if (!cmd) { printHelp(); process.exit(1); }
cmd.execute(parseArgs(process.argv.slice(3)));
```

**Confidence:** HIGH — 标准 CLI 模式，Commander/Yargs 等库底层也是这个模式，零依赖时手动实现同样清晰。

### Pattern 3: 聚合-分组模式（Group-Aggregate）

**What:** 遍历数据流，按 key（project/date/model）分组，在每个组内累加指标。

**When:** 任何统计汇总场景，数据无法全部加载到内存做一次性 groupBy 时。

**Why (对本项目):** 逐条处理 JSONL 记录时，边读边聚合，无需存储原始记录。

```javascript
// 聚合核心逻辑
const stats = {}; // { "project/date/model": { hit, miss, creation, total } }

function accumulate(record, key) {
  if (!stats[key]) stats[key] = { cacheRead: 0, input: 0, output: 0, creation: 0 };
  const u = record.usage || {};
  stats[key].cacheRead += u.cache_read_input_tokens || 0;
  stats[key].input += u.input_tokens || 0;
  stats[key].output += u.output_tokens || 0;
  stats[key].creation += u.cache_creation_input_tokens || 0;
}
```

**Confidence:** HIGH — 这是流式聚合的标准做法，适用于所有 ETL-like 场景。

### Pattern 4: 条件格式化输出（Conditional Output Formatting）

**What:** 同一份分析结果，根据 `--json` flag 输出 JSON 或终端表格。

**When:** CLI 工具需要同时支持人类可读和机器可读输出。

**Why (对本项目):** 终端查看方便调试，JSON 输出方便管道组合和其他工具消费。

```javascript
function format(result, options) {
  if (options.json) {
    process.stdout.write(JSON.stringify(result, null, 2));
  } else {
    printTable(result); // 手动对齐的表格输出
  }
}
```

**Confidence:** HIGH — 标准 CLI 实践。

## Anti-Patterns to Avoid

### Anti-Pattern 1: 一次性读取整个 JSONL 文件

**What:** 使用 `fs.readFileSync` 或 `fs.promises.readFile` 一次性加载整个文件到内存，再 split('\n') 解析。

**Why bad:** JSONL 文件可能很大（几十 MB 到上百 MB），全量加载会导致内存峰值过高，不符合 CLI 工具的轻量要求。

**Instead:** 使用流式 readline（见 Pattern 1），内存占用恒定在单行大小。

### Anti-Pattern 2: 在 Scanner 中做业务逻辑

**What:** 在文件读取过程中直接嵌入过滤/聚合逻辑，Scanner 和 Analyzer 职责耦合。

**Why bad:** 无法单独测试解析逻辑，无法复用 Scanner 做其他分析（如 v2 的趋势分析），修改筛选条件要改读取代码。

**Instead:** Scanner 只负责 "找到文件 → 逐行解析 → yield 对象"，过滤和聚合在 Analyzer 中进行。

### Anti-Pattern 3: 手写字符串拼接做终端表格

**What:** 用空格拼接字符串模拟表格，不处理列宽动态计算。

**Why bad:** 列宽不一致、中文字符宽度问题、终端缩小时错位。

**Instead:** 计算每列最大宽度，使用 `padEnd` 对齐。中文需要特殊处理（一个中文字符占 2 个终端宽度），但零依赖条件下手动实现即可，不需要引入 table 库。

## Scalability Considerations

| Concern | At 10 Projects | At 100 Projects | At 1000+ Sessions |
|---------|---------------|-----------------|-------------------|
| 内存占用 | < 50MB | < 50MB（流式） | < 50MB（流式） |
| 扫描耗时 | < 2s | < 10s | < 30s，可考虑增量扫描 |
| 存储结果 | 单 JSON 文件 | 按项目分文件 | 按项目分文件 + 索引 |
| 输出长度 | 终端可读 | 需分页或过滤 | 必须分页 |

## Build Order (组件构建顺序)

基于依赖关系，建议的构建顺序：

```
Phase 1: 数据源层（无外部依赖，可独立测试）
  1a. FileReader — 流式 JSONL 读取器
  1b. Scanner — 目录发现 + 文件筛选 + 调用 FileReader

Phase 2: 分析层（依赖 Phase 1 的数据结构）
  2a. Analyzer — token 聚合、命中率计算
  2b. Store — JSON 缓存读写

Phase 3: 输出层（依赖 Phase 2 的结果结构）
  3a. Formatter — 表格格式化 + JSON 输出

Phase 4: 命令层（依赖所有下层）
  4a. CLI Entry — 参数解析 + 命令路由
  4b. Command: cache-stats — 组装 Scanner → Analyzer → Formatter

Phase 5: 集成测试
  5a. 端到端测试：真实 JSONL 文件 → 输出验证
```

**依赖关系图:**

```
FileReader ←── Scanner
                    ↓
               Analyzer ←── Store
                    ↓
               Formatter
                    ↓
            CLI Entry + Command
```

每层可以独立单元测试，上层依赖下层的接口而非实现。

## Sources

- [Node.js readline 官方文档](https://nodejs.org/api/readline.html) — 流式逐行读取的权威参考
- [Node.js fs.createReadStream](https://nodejs.org/api/fs.html#fscreatereadstreampath-options) — 流式文件读取
- [CLI 工具分层架构模式](https://blog.csdn.net/gitblog_00037/article/details/141841969) — GitHub CLI 架构参考
- [零依赖 Node.js CLI 架构](https://blog.csdn.net/weixin_123456789/article/details/zero-dep-cli) — 零依赖模式实践

**Confidence notes:**
- 流式 readline + createReadStream: HIGH — Node.js 官方 API，文档明确
- 命令组合模式: HIGH — 所有主流 CLI 框架的底层模式
- 零依赖可行性: HIGH — 本项目数据流简单（JSONL → 聚合 → 输出），不涉及网络、数据库、复杂 UI，零依赖完全可行
- 中文字符宽度处理: MEDIUM — `String.prototype.length` 对中文返回 1，但终端显示占 2 列，需要 `wcwidth` 等价逻辑，零依赖下可用简单启发式处理
