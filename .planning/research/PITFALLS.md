# Domain Pitfalls

**Domain:** Claude Code Skill 开发与会话日志解析
**Researched:** 2026-04-03

## Critical Pitfalls

### Pitfall 1: 缓存字段为 null 导致计算崩溃

**What goes wrong:** `cache_creation_input_tokens` 和 `cache_read_input_tokens` 在 API 响应中是 `number | null`（来自 sdk-tools.d.ts 第 69-70 行确认）。当没有缓存命中或模型不支持缓存时，这些字段返回 `null` 而非 `0`。如果解析代码做 `usage.cache_read_input_tokens / usage.input_tokens` 算术运算，`null / number` 在 JS 中得到 `0`（不会崩溃），但 `null.toString()` 或与 `undefined` 的判断混淆会导致意外行为。

**Why it happens:** Anthropic API 设计选择——`null` 表示"不适用"与 `0` 表示"适用但为零"是语义不同的。Claude Code 日志忠实记录 API 响应。

**Consequences:**
- 缓存命中率计算分母为 0 时出现 NaN 或 Infinity
- 汇总统计时 null 值被当作 0，但实际可能是"此请求不参与缓存计算"
- 趋势图中出现异常数据点

**Prevention:**
```javascript
// 安全的缓存 token 提取
function safeGetCacheTokens(usage) {
  return {
    cacheRead: usage.cache_read_input_tokens ?? 0,
    cacheCreation: usage.cache_creation_input_tokens ?? 0,
    // cache_creation 也是可选嵌套对象
    ephemeral1h: usage.cache_creation?.ephemeral_1h_input_tokens ?? 0,
    ephemeral5m: usage.cache_creation?.ephemeral_5m_input_tokens ?? 0,
  };
}

// 安全的命中率计算
function calcHitRate(usage) {
  const read = usage.cache_read_input_tokens ?? 0;
  const creation = usage.cache_creation_input_tokens ?? 0;
  const input = usage.input_tokens ?? 0;
  const total = read + creation + input;
  if (total === 0) return null; // 明确返回 null，不是 0 或 NaN
  return read / total;
}
```

**Detection:** 写入测试数据后发现结果中出现 `NaN`、`Infinity` 或 `undefined` 字符串。

**Phase:** Phase 1（数据解析层），必须在最早阶段处理，因为所有后续功能依赖这些计算。

---

### Pitfall 2: JSONL 行类型混杂——不是每行都有 usage 数据

**What goes wrong:** Claude Code 会话 JSONL 文件中每行是一个 JSON 对象，但 `type` 字段值有多种：`user`、`assistant`、`system` 等。只有 `type: "assistant"` 的行包含 `usage` 对象。遍历所有行并访问 `record.usage.cache_read_input_tokens` 会在 `type: "user"` 行上得到 `undefined`。

**Why it happens:** 开发者误以为每行 JSON 都有完整结构，实际上 JSONL 是对话流，只有 AI 响应行才附带 usage 元数据。

**Consequences:**
- 访问 `undefined.cache_read_input_tokens` 抛出 TypeError
- 统计结果包含大量无意义的零值或错误

**Prevention:**
```javascript
// 在 streamExtractMessages 中添加 usage 过滤器
function hasUsageData(record) {
  return record.type === 'assistant'
    && record.usage
    && typeof record.usage === 'object';
}
```

**Detection:** 首次对真实 JSONL 文件运行解析，立即看到 TypeError 堆栈。

**Phase:** Phase 1（数据解析层）。

---

### Pitfall 3: 项目目录名是哈希编码，不是项目名

**What goes wrong:** `~/.claude/projects/` 下的目录名是原始项目路径的哈希值（如 `H--DemoWorkSpace-kscc-4f8a2b`），而非项目名本身。在 profile-pipeline.cjs 第 47-62 行可以看到，需要读取 `sessions-index.json` 中的 `originalPath` 字段才能还原项目名。

**Why it happens:** Claude Code 对包含特殊字符的路径做编码处理。直接用目录名作为项目筛选依据会得到不可读的哈希串。

**Consequences:**
- 用户选择项目时看到 `H--DemoWorkSpace-kscc-4f8a2b` 而非 `kscc`
- 项目关联逻辑错误

**Prevention:**
```javascript
// 优先从 sessions-index.json 获取真实项目名
function getProjectName(dirPath) {
  try {
    const idx = JSON.parse(
      fs.readFileSync(path.join(dirPath, 'sessions-index.json'), 'utf8')
    );
    if (idx.originalPath) return path.basename(idx.originalPath);
  } catch {}
  // fallback: 从第一个 session 的 cwd 字段读取
  return dirPath;
}
```

**Phase:** Phase 1（项目发现和路径解析）。

---

### Pitfall 4: SKILL.md 渐进式加载被忽视——上下文爆炸

**What goes wrong:** 将所有解析逻辑、配置说明、输出格式定义全部写入 SKILL.md。Skill 的 frontmatter（name、description）始终加载到上下文中（约 100 tokens），但 body 只在触发时加载。如果 body 超过 5000 词，会严重挤占对话上下文。

**Why it happens:** 把 SKILL.md 当 README 写，把所有细节塞进去。

**Consequences:**
- Skill 触发后可用上下文急剧减少
- 复杂任务执行到一半上下文耗尽
- 用户体验比不用 Skill 还差

**Prevention:**
- SKILL.md body 控制在 3000 词以内
- 解析脚本逻辑放 `scripts/` 子目录，按需通过 Read 工具加载
- 参考数据放 `references/` 子目录
- frontmatter 中只写触发条件，不写实现细节

**Detection:** Skill 触发后对话响应明显变慢，或频繁出现上下文警告。

**Phase:** Phase 1（Skill 结构设计）。

---

### Pitfall 5: description 字段不精确导致 Skill 不触发或误触发

**What goes wrong:** Skill 的 description 写成模糊的描述（如"查看缓存信息"），Claude 无法准确判断何时自动调用此 Skill。或者 description 覆盖面太广，频繁误触发干扰正常对话。

**Why it happens:** 低估 description 的作用——它是 Claude 判断是否调用 Skill 的唯一依据。

**Consequences:**
- Skill 被创建但用户需要手动 `/skill-name` 才能触发
- 或者每次提到"缓存"相关词汇都会触发，干扰效率

**Prevention:**
```yaml
description: |
  当用户明确要求查看 Claude API 缓存命中情况时触发。
  触发场景：
  1. 用户说"查看缓存统计"、"cache stats"、"缓存命中率"
  2. 用户询问"哪些请求没命中缓存"
  3. 用户要求"分析缓存使用情况"
  不触发：普通对话中偶尔提到"缓存"一词时不触发。
```

**Phase:** Phase 1（Skill 结构设计）。

## Moderate Pitfalls

### Pitfall 6: JSONL 文件可能被 Claude Code 并发写入

**What goes wrong:** 当用户正在 Claude Code 中进行对话时，会话 JSONL 文件正被活跃写入。Skill 读取该文件时可能读到不完整的最后一行（截断的 JSON），导致 `JSON.parse` 失败。

**Why it happens:** 没有文件锁机制，JSONL 是 append-only 流式写入。

**Consequences:**
- 解析最后一行时报 SyntaxError
- 如果不处理此错误，整个解析流程中断

**Prevention:**
```javascript
// 在 readline 解析中 always 跳过解析失败的行
for await (const line of rl) {
  if (!line.trim()) continue;
  try {
    const record = JSON.parse(line);
    // 处理 record
  } catch {
    // 记录但不中断：可能是截断行或非 JSON 内容
    skippedLines++;
    continue;
  }
}
```

**Phase:** Phase 1（数据解析层）。

---

### Pitfall 7: ephemeral 缓存类型的误解

**What goes wrong:** `cache_creation` 对象包含 `ephemeral_1h_input_tokens` 和 `ephemeral_5m_input_tokens`。开发者可能将它们与 `cache_creation_input_tokens` 混淆，导致重复计算缓存创建 token。

**Why it happens:** 字段命名相似且 API 文档对这些字段的语义说明分散。

**Consequences:**
- 缓存创建 token 被计算两次
- 缓存成本估算错误

**Prevention:**
- `cache_creation_input_tokens` = 本次请求中用于创建缓存的总 token 数
- `cache_creation.ephemeral_1h_input_tokens` = 其中 1 小时过期的部分
- `cache_creation.ephemeral_5m_input_tokens` = 其中 5 分钟过期的部分
- 关系：`cache_creation_input_tokens >= ephemeral_1h + ephemeral_5m`（可能有非 ephemeral 部分）

只使用 `cache_creation_input_tokens` 做总计算，`ephemeral_*` 用于细分分析。

**Phase:** Phase 1（数据解析层，字段定义注释）。

---

### Pitfall 8: 路径分隔符和 Windows 兼容性

**What goes wrong:** `~/.claude/projects/` 的实际路径在 Windows 上是 `C:\Users\{name}\.claude\projects\`。如果硬编码路径分隔符或使用 Unix 特定路径操作，Skill 在 Windows 上失败。

**Why it happens:** 开发者在 macOS/Linux 上测试，忘记 Windows 路径差异。

**Consequences:**
- `path.join` 与字符串拼接混用导致路径错误
- `~` 在 Windows CMD 中不展开

**Prevention:**
```javascript
// 始终使用 path.join 和 os.homedir()
const sessionsDir = path.join(os.homedir(), '.claude', 'projects');
// 不要：'~/.claude/projects' 或 '.claude/projects'
```

**Phase:** Phase 1（路径解析模块）。

---

### Pitfall 9: 大会话文件的内存问题

**What goes wrong:** 长时间运行的 Claude Code 会话可能产生几十 MB 的 JSONL 文件。如果用 `fs.readFileSync` 一次性读取，会消耗大量内存并可能阻塞事件循环。

**Why it happens:** 小文件上用 `readFileSync` 没问题，但大会话文件会暴露此问题。

**Consequences:**
- Node.js 进程内存飙升
- Skill 执行超时
- 系统响应变慢

**Prevention:**
- 使用 `readline.createInterface` + `fs.createReadStream` 逐行流式处理（参考 profile-pipeline.cjs 第 127-155 行的实现）
- 设置行数上限（如 `maxMessages = 500`）
- 用 `for await (const line of rl)` 异步迭代

**Phase:** Phase 1（数据解析层）。

---

### Pitfall 10: Tool 权限未声明导致 Skill 无法读写文件

**What goes wrong:** Skill 需要读取 JSONL 文件和写入统计结果，但 SKILL.md frontmatter 中未声明 `allowed-tools`，导致 Claude 在执行 Skill 时被权限系统阻止。

**Why it happens:** 新手不熟悉 frontmatter 的 `allowed-tools` 字段。

**Consequences:**
- Skill 触发后 Claude 尝试读取文件被拒
- 用户看到权限提示但不清楚原因
- Skill 看起来"什么都没做"

**Prevention:**
```yaml
---
name: cache-stats
description: ...
allowed-tools: Read, Bash, Write, Grep, Glob
---
```

**Phase:** Phase 1（Skill 结构设计）。

## Minor Pitfalls

### Pitfall 11: sessions-index.json 可能不存在

**What goes wrong:** 并非所有项目目录都有 `sessions-index.json`。profile-pipeline.cjs 中用 try/catch 包裹读取（第 59-60 行），但如果 Skill 代码直接假设该文件存在，会抛出异常。

**Prevention:**
- 始终用 `fs.existsSync` 检查或用 try/catch 包裹
- fallback 到扫描目录中的 `.jsonl` 文件

**Phase:** Phase 1（项目发现逻辑）。

---

### Pitfall 12: `isMeta` 和 `isSidechain` 消息污染统计

**What goes wrong:** JSONL 中包含 `isMeta: true`（系统元消息）和 `isSidechain: true`（子代理消息）的记录。如果不过滤，子代理的 usage 数据会与主会话混在一起，导致 token 统计翻倍。

**Prevention:**
```javascript
// 参考 profile-pipeline.cjs 第 107-120 行的过滤逻辑
function shouldIncludeRecord(record) {
  if (record.type !== 'assistant') return false;
  if (record.isMeta === true) return false;
  if (record.isSidechain === true) return false;
  return true;
}
```

**Phase:** Phase 1（数据过滤层）。

---

### Pitfall 13: `.claude.json` 中的汇总数据可能过时

**What goes wrong:** `.claude.json` 包含按项目的全局缓存统计（`lastTotalCacheReadInputTokens` 等），但这些字段只反映"最近一次会话"的数据，不是历史累积。如果误以为这是全量统计，会得到错误结论。

**Prevention:**
- 将 `.claude.json` 视为"最新快照"而非"历史总计"
- 全量统计必须从 JSONL 文件逐行聚合

**Phase:** Phase 2（聚合统计功能）。

## Phase-Specific Warnings

| Phase Topic | Likely Pitfall | Mitigation |
|-------------|---------------|------------|
| JSONL 解析引擎 | null 字段导致 NaN（Pitfall 1） | 全部使用 `?? 0` 默认值 |
| JSONL 解析引擎 | 混入 user/system 行（Pitfall 2） | 严格过滤 `type === 'assistant'` |
| JSONL 解析引擎 | 截断的最后一行（Pitfall 6） | try/catch 跳过解析失败行 |
| JSONL 解析引擎 | 子代理消息污染（Pitfall 12） | 过滤 `isSidechain` |
| 项目路径发现 | 哈希目录名不可读（Pitfall 3） | 读 `sessions-index.json` |
| 项目路径发现 | sessions-index 缺失（Pitfall 11） | fallback 到扫描目录 |
| Skill 结构设计 | 上下文爆炸（Pitfall 4） | body < 3000 词 |
| Skill 结构设计 | 不触发/误触发（Pitfall 5） | 精确 description |
| Skill 结构设计 | 工具权限缺失（Pitfall 10） | 声明 allowed-tools |
| 缓存字段语义 | ephemeral 重复计算（Pitfall 7） | 只用 cache_creation_input_tokens |
| Windows 兼容 | 路径分隔符（Pitfall 8） | 用 path.join + os.homedir() |
| 性能 | 大文件内存溢出（Pitfall 9） | 流式逐行读取 |

## Sources

- [Claude Code sdk-tools.d.ts](file:///C:/Users/KSG/AppData/Roaming/npm/node_modules/@anthropic-ai/claude-code/sdk-tools.d.ts) - Usage 对象的权威类型定义（HIGH confidence）
- [GSD profile-pipeline.cjs](file:///H:/DemoWorkSpace/kscc/.claude/get-shit-done/bin/lib/profile-pipeline.cjs) - JSONL 解析的参考实现（HIGH confidence）
- [GSD context-monitor.js](file:///H:/DemoWorkSpace/kscc/.claude/hooks/gsd-context-monitor.js) - Hook 输入格式和 stdin 处理模式（HIGH confidence）
- [Claude Code Settings](file:///H:/DemoWorkSpace/kscc/.claude/settings.json) - Hook 配置格式参考（HIGH confidence）
- [Claude Code Skill 开发最佳实践](https://www.google.com/search?q=Claude+Code+skill+development+common+mistakes+SKILL.md+frontmatter+best+practices) - SKILL.md 结构和陷阱（MEDIUM confidence，WebSearch 验证）
- [Anthropic API cache tokens 文档](https://docs.anthropic.com/en/api/rate-limits) - 缓存 token 语义和 ITPM 影响（MEDIUM confidence，WebSearch 验证）
