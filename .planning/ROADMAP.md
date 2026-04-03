# ROADMAP: Kscc Cache Stats Skill

**Created:** 2026-04-03
**Granularity:** coarse
**Total v1 Requirements:** 14
**Phases:** 4

## Phases

- [x] **Phase 1: Data Parsing Engine** - JSONL 流式读取、记录过滤与安全字段提取
- [x] **Phase 2: Analysis & Storage** - 按维度筛选聚合、命中率计算、成本估算、结果缓存
- [x] **Phase 3: Output & CLI** - 终端表格输出、JSON 输出、自动摘要模式、CLI 参数解析
- [x] **Phase 4: Skill Integration** - Kscc Skill 包装、SKILL.md、命令入口注册

## Phase Details

### Phase 1: Data Parsing Engine
**Goal**: 可靠地读取 JSONL 会话日志并提取缓存相关字段
**Depends on**: Nothing
**Requirements**: DATA-01, DATA-02, DATA-03, DATA-04
**Success Criteria** (what must be TRUE):
  1. User can run the tool and it successfully reads all JSONL files under `~/.claude/projects/` without crashing on malformed lines
  2. User gets accurate cache token values (cache_read_input_tokens, cache_creation_input_tokens, input_tokens, output_tokens) extracted from assistant records, with null fields safely handled as 0
  3. User sees statistics based only on main conversation records, with sidechain and meta records correctly filtered out
**Plans**: 2 plans
- [ ] 01-data-parsing-engine-01-PLAN.md — FileReader + Filter 模块（流式读取 + 安全字段提取）
- [ ] 01-data-parsing-engine-02-PLAN.md — Scanner 模块（目录发现 + 记录组合管道）

### Phase 2: Analysis & Storage
**Goal**: 用户可以按项目、日期、模型筛选数据并查看缓存命中率和成本节省
**Depends on**: Phase 1
**Requirements**: FILT-01, FILT-02, FILT-03, STAT-01, STAT-02, STAT-03, STOR-01
**Success Criteria** (what must be TRUE):
  1. User can filter cache stats by project name (decoded from hashed directory names via sessions-index.json)
  2. User can filter cache stats by date range using --from and --to parameters
  3. User can filter cache stats by model name extracted from request records
  4. User can see cache hit rate calculated as cache_read / (cache_read + input) with division-by-zero handled
  5. User can see total token counts aggregated across all filtered records (cache_read, input, output, cache_creation)
  6. User can see estimated cost savings based on Anthropic pricing (cache read vs regular input pricing)
  7. User benefits from cached scan results stored as local JSON files under `~/.claude/cache-stats/` for faster subsequent queries
**Plans**: 3 plans
- [ ] 02-analysis-storage-01-PLAN.md — Analyzer 模块（筛选 + 聚合 + 命中率 + 成本估算）
- [ ] 02-analysis-storage-02-PLAN.md — Store 模块（本地 JSON 缓存读写）
- [ ] 02-analysis-storage-03-PLAN.md — 集成层（analyze() 入口 + 项目名解码 + 端到端测试）

### Phase 3: Output & CLI
**Goal**: 用户可以通过命令行参数运行工具并以表格或 JSON 格式查看结果
**Depends on**: Phase 2
**Requirements**: OUT-01, OUT-02, OUT-03
**Success Criteria** (what must be TRUE):
  1. User can view cache stats in a terminal table with proper alignment (including Chinese character width handling)
  2. User can pipe output as machine-readable JSON using the --json flag
  3. User can run the tool with no arguments and immediately see a global overview summary of cache performance
**Plans**: 2 plans
- [ ] 03-output-cli-01-PLAN.md — Formatter 模块（CJK 宽度表格 + JSON 输出 + 颜色）
- [ ] 03-output-cli-02-PLAN.md — CLI 入口 + Command 编排（参数解析 + 自动概览模式）
**UI hint**: yes

### Phase 4: Skill Integration
**Goal**: 工具作为 Kscc Skill 可被发现和调用
**Depends on**: Phase 3
**Requirements**: (no direct v1 requirement - project integration constraint)
**Success Criteria** (what must be TRUE):
  1. User can invoke the tool via `/cache-stats:stats` command in Kscc
  2. Kscc can discover and load the Skill based on its SKILL.md metadata
  3. Skill body stays within 3000-word limit to avoid context explosion
**Plans**: TBD

## Progress Table

| Phase | Plans Complete | Status | Completed |
|-------|----------------|--------|-----------|
| 1. Data Parsing Engine | 2/2 | Complete | 2026-04-03 |
| 2. Analysis & Storage | 3/3 | Complete | 2026-04-03 |
| 3. Output & CLI | 2/2 | Complete | 2026-04-03 |
| 4. Skill Integration | 1/1 | Complete | 2026-04-03 |

## Requirement Coverage

| Requirement | Phase | Status |
|-------------|-------|--------|
| DATA-01 | Phase 1 | Complete |
| DATA-02 | Phase 1 | Complete |
| DATA-03 | Phase 1 | Complete |
| DATA-04 | Phase 1 | Complete |
| FILT-01 | Phase 2 | Complete |
| FILT-02 | Phase 2 | Complete |
| FILT-03 | Phase 2 | Complete |
| STAT-01 | Phase 2 | Complete |
| STAT-02 | Phase 2 | Complete |
| STAT-03 | Phase 2 | Complete |
| OUT-01 | Phase 3 | Complete |
| OUT-02 | Phase 3 | Complete |
| OUT-03 | Phase 3 | Complete |
| STOR-01 | Phase 2 | Complete |

**Coverage:** 14/14 v1 requirements mapped (100%)
