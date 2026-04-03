# 需求：Kscc Cache Stats Skill

**定义：** 2026-04-03
**核心价值：** 帮助用户快速定位缓存未命中的请求，优化 prompt 结构和缓存策略

## v1 需求

### 数据解析

- [ ] **DATA-01**: 读取 ~/.claude/projects/ 目录下的 JSONL 会话日志文件
- [ ] **DATA-02**: 解析 assistant 类型记录中的 usage 字段（cache_read_input_tokens, cache_creation_input_tokens, input_tokens, output_tokens）
- [ ] **DATA-03**: 处理缓存字段为 null 的情况（空值保护）
- [ ] **DATA-04**: 过滤 isSidechain 和 isMeta 标记的记录，仅统计主对话

### 筛选

- [ ] **FILT-01**: 支持按项目筛选（读取 sessions-index.json 解码项目目录名）
- [ ] **FILT-02**: 支持按日期范围筛选（--from / --to 参数）
- [ ] **FILT-03**: 支持按模型筛选（从记录中提取 model 字段）

### 统计分析

- [ ] **STAT-01**: 计算缓存命中率（cache_read / (cache_read + input)）
- [ ] **STAT-02**: 汇总 token 总量（总 cache_read、总 input、总 output、总 cache_creation）
- [ ] **STAT-03**: 成本节省估算（基于 Anthropic 定价表计算因缓存节省的金额）

### 输出

- [ ] **OUT-01**: 终端表格输出（处理中文字符宽度对齐）
- [ ] **OUT-02**: JSON 输出（--json flag）
- [ ] **OUT-03**: 无参数时自动输出全局概览（自动摘要模式）

### 存储

- [ ] **STOR-01**: 扫描结果缓存为本地 JSON 文件（~/.claude/cache-stats/）

## v2 需求

### 高级分析

- **STAT-04**: 按 Session 细粒度统计缓存命中情况
- **STAT-05**: Top 低命中率 Session 排名
- **STAT-06**: 缓存类型细分（5 分钟 ephemeral vs 1 小时 ephemeral）
- **STAT-07**: 按天的命中率趋势

### 性能优化

- **PERF-01**: 增量扫描（不重复处理已分析的 JSONL 文件）

## 不在范围内

| 特性 | 原因 |
|------|------|
| 实时监控 / Watch 模式 | JSONL 是日志文件，轮询是过度工程 |
| Web UI / Dashboard | 违反 CLI 轻量定位 |
| 修改 JSONL 数据 | 只读分析是核心约束 |
| 网络请求 / 远程 API | 零依赖约束，数据都在本地 |
| 通用缓存监控 | 只关心 Claude API prompt caching |
| AI 优化建议 | 超出数据工具范围，只呈现数据 |
| 报告导出 (PDF/HTML) | --json 输出已满足导出需求 |
| 多用户 / 权限控制 | 个人工具，无多用户场景 |

## 可追溯性

| 需求 | 阶段 | 状态 |
|------|------|------|
| DATA-01 | Phase 1 | 待定 |
| DATA-02 | Phase 1 | 待定 |
| DATA-03 | Phase 1 | 待定 |
| DATA-04 | Phase 1 | 待定 |
| FILT-01 | Phase 2 | 待定 |
| FILT-02 | Phase 2 | 待定 |
| FILT-03 | Phase 2 | 待定 |
| STAT-01 | Phase 2 | 待定 |
| STAT-02 | Phase 2 | 待定 |
| STAT-03 | Phase 2 | 待定 |
| OUT-01 | Phase 3 | 待定 |
| OUT-02 | Phase 3 | 待定 |
| OUT-03 | Phase 3 | 待定 |
| STOR-01 | Phase 2 | 待定 |

**覆盖率：**
- v1 需求：14 个
- 已映射到阶段：14 个
- 未映射：0 个 ✓

---
*需求定义：2026-04-03*
*最后更新：2026-04-03 初始定义*
