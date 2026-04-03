# Feature Landscape: 缓存监控 Skill

**Domain:** Claude API 缓存命中率查看工具 (CLI)
**Researched:** 2026-04-03

## 背景

本工具读取 Kscc 已有的 JSONL 会话日志，提取 `usage.cache_read_input_tokens`、`usage.cache_creation_input_tokens` 等字段，提供缓存命中情况的筛选和统计。

**定价参考（直接影响功能价值判断）：**

| 模型 | Input | Cache Write | Cache Read | Output |
|------|-------|-------------|------------|--------|
| 3.5 Sonnet | $3/MTok | $3.75/MTok | $0.30/MTok | $15/MTok |
| 3 Opus | $15/MTok | $18.75/MTok | $1.50/MTok | $75/MTok |
| 3 Haiku | $0.25/MTok | $0.30/MTok | $0.03/MTok | $1.25/MTok |

Cache Read 仅需 10% 的 input 价格，命中率直接决定成本。

---

## Table Stakes (基础必备)

没有这些功能，工具无法完成基本使命，用户会直接手动查看 JSONL。

| Feature | Why Expected | Complexity | Notes |
|---------|--------------|------------|-------|
| **缓存 Token 统计** | 核心数据：`cache_read_input_tokens`(命中)、`cache_creation_input_tokens`(写入)、`input_tokens`(总输入)、`output_tokens`(输出) | Low | 这是工具存在的唯一理由 |
| **缓存命中率计算** | `hit_rate = cache_read / (cache_read + input)` | Low | 一个公式，但用户最关心的数字 |
| **按项目筛选** | 用户有多项目，只关心当前调试的 | Low | Scanner 遍历 `~/.claude/projects/{project}/` |
| **按日期范围筛选** | 调试特定时间段的缓存行为 | Low | `--from` / `--to` 参数 |
| **按模型筛选** | 不同模型的缓存价格差异大，需要分开看 | Low | 每条 JSONL 记录包含 model 信息 |
| **终端表格输出** | CLI 工具的基本输出形式 | Medium | 需处理中文字符宽度对齐 |
| **JSON 输出 (`--json`)** | 管道组合，其他工具消费 | Low | `--json` flag，直接 stringify |
| **Token 总量汇总** | 总 cache_read、总 input、总 output、总 creation | Low | Analyzer 聚合 |

---

## Differentiators (差异化特性)

这些功能让用户选择本工具而非手动 grep JSONL，或与其他方案拉开差距。

| Feature | Value Proposition | Complexity | Notes |
|---------|-------------------|------------|-------|
| **成本节省估算** | 直接显示"因为缓存命中节省了 $X"，将命中率转化为用户能理解的钱 | Medium | 需要按模型查价格表，计算 `cache_read * (input_price - cache_read_price)` |
| **按 Session 细粒度统计** | 不只看项目级别，能到单次会话粒度，定位哪个 session 缓存行为异常 | Medium | JSONL 文件名即 session ID，需按 session 维度聚合 |
| **命中率趋势 (按天)** | 缓存命中率是否在改善还是恶化，一目了然 | High | 需要按日期分组后计算每天的命中率，终端 ASCII 折线图 |
| **Top 低命中率 Session 排名** | 快速找到"缓存最差"的会话，优先优化 | Medium | 对 session 做排序，列出命中率最低的 N 个 |
| **缓存类型细分** | 区分 5 分钟 ephemeral vs 1 小时 ephemeral 缓存的使用比例 | Medium | 解析 `ephemeral_1h_input_tokens` 和 `ephemeral_5m_input_tokens` |
| **增量扫描 (缓存统计结果)** | 不重复扫描已处理的 JSONL，只处理新增数据 | High | Store 层记录已扫描文件的最后行号或修改时间 |
| **自动摘要模式 (无参数)** | 无参数运行时自动输出全局概览：总命中率、总成本节省、最活跃项目 | Medium | 最佳默认体验，降低使用门槛 |

---

## Anti-Features (反特性)

明确不做的功能，防止范围蔓延。

| Anti-Feature | Why Avoid | What to Do Instead |
|--------------|-----------|-------------------|
| **实时监控 / Watch 模式** | JSONL 是日志文件不是流式 API，轮询文件变化是过度工程 | 用户手动运行命令查看最新数据，或在 v2 考虑 |
| **Web UI / Dashboard** | 违反 CLI 轻量定位，引入前后端复杂度 | 输出 JSON，用户可自行用其他工具可视化 |
| **修改 JSONL 数据** | 只读分析是核心约束，写入可能导致数据损坏 | 严格只读，不提供任何写操作 |
| **网络请求 / 远程 API** | 零外部依赖约束，本地数据足够 | 所有数据都在本地文件系统 |
| **通用缓存监控** | 本工具只关心 Claude API 的 prompt caching，不涉及 Redis/CDN/浏览器缓存 | 专注 Claude 缓存这一单一领域 |
| **AI 优化建议** | "你的 prompt 应该怎样写" 是主观建议，超出数据工具范围 | v1 只呈现数据，v2 可考虑但需谨慎 |
| **报告导出 (PDF/HTML)** | CLI 工具用户更喜欢 `--json` 输出再自行处理 | 提供 JSON 即可满足导出需求 |
| **多用户 / 权限控制** | 这是个人开发工具，不存在多用户场景 | 不实现 |

---

## Feature Dependencies

```
缓存 Token 统计
    ├── 缓存命中率计算
    ├── 成本节省估算 (需要价格表 + 统计数据)
    └── 缓存类型细分 (需要解析 ephemeral 字段)

按项目筛选
    ├── 按日期范围筛选 (组合筛选)
    └── 按模型筛选 (组合筛选)

终端表格输出
    └── 自动摘要模式 (需要表格 + 汇总数据)

Session 细粒度统计
    ├── Top 低命中率排名 (需要 session 维度聚合)
    └── 增量扫描 (需要 session/file 粒度的状态追踪)

按天分组统计
    └── 命中率趋势 (需要按天聚合后可视化)
```

---

## MVP Recommendation (v1)

按优先级排列：

### 必须包含
1. **缓存 Token 统计** — 核心数据提取
2. **缓存命中率计算** — 核心指标
3. **按项目/日期/模型筛选** — 基本可用性
4. **终端表格输出** — 人类可读
5. **JSON 输出** — 机器可读
6. **Token 总量汇总** — 全局概览

### 建议加入 v1（低成本高价值）
7. **成本节省估算** — 将命中率转化为金钱，用户感知强烈，且只需价格查表
8. **自动摘要模式** — 最佳默认体验，无参数运行即看到关键数据

### 延后到 v2
- **按 Session 细粒度统计** — 需要聚合维度扩展
- **Top 低命中率排名** — 依赖 session 维度
- **命中率趋势** — 需要日期分组 + ASCII 图
- **缓存类型细分** — 需要解析 ephemeral 子字段
- **增量扫描** — 性能优化，不是功能缺失

---

## Sources

- [Anthropic Prompt Caching 定价](https://docs.anthropic.com/en/docs/build-with-claude/prompt-caching) — Cache Read/Write 定价，ephemeral TTL 机制
- [Anthropic Prompt Caching 博客](https://claude.com/blog/prompt-caching) — 使用场景、性能基准、最佳实践
- [Helicone](https://www.helicone.ai) — LLM 可观测性平台功能参考（token 级成本分析、缓存、请求日志）
- [Langfuse](https://langfuse.com) — 开源 LLM 工程平台参考（traces、cost tracking、prompt management）
- [PROJECT.md](H:/EasyProject/.planning/PROJECT.md) — 项目定义、数据字段、版本规划
- [ARCHITECTURE.md](H:/EasyProject/.planning/research/ARCHITECTURE.md) — 组件架构、数据流

**Confidence notes:**
- Anthropic 缓存定价: HIGH — 来自 Anthropic 官方文档
- Feature 分类判断: HIGH — 基于项目明确的需求范围和技术约束
- 成本节省计算方式: MEDIUM — 简化模型（未考虑 cache write 的额外 25% 费用），实际计算需更精确
- 行业工具对比: MEDIUM — WebSearch 信息有限，Helicone/Langfuse 的功能描述来自搜索结果摘要
