# Kscc Cache Stats Skill

## 项目概述

一个 Kscc 本地 Skill，用于查看 Claude API 每次请求的缓存命中情况。通过读取 Kscc 已有的会话日志数据（JSONL），提取缓存相关指标，提供按项目、日期、模型的筛选和统计功能。

## 核心价值

帮助用户快速定位缓存未命中的请求，优化 prompt 结构和缓存策略，降低 API 调用成本。

## 目标用户

Kscc 用户，特别是需要调试和优化缓存策略的开发者。

## 数据来源

- **主数据源：** `~/.claude/projects/{project}/{session}.jsonl` — 每个 JSON 对象包含一次 API 交互
- **关键字段：**
  - `usage.cache_read_input_tokens` — 从缓存读取的 token 数（命中）
  - `usage.cache_creation_input_tokens` — 创建新缓存的 token 数
  - `usage.cache_creation.ephemeral_1h_input_tokens` — 1 小时缓存 token
  - `usage.cache_creation.ephemeral_5m_input_tokens` — 5 分钟缓存 token
  - `usage.input_tokens` — 总输入 token
  - `usage.output_tokens` — 输出 token
- **汇总数据：** `~/.claude.json` — 按项目的全局缓存统计

## 功能范围

### v1（当前版本）

- 读取会话日志，解析缓存相关字段
- 按项目筛选查看
- 按日期范围筛选
- 按模型筛选
- 缓存 token 统计（命中/未命中/总计）
- 缓存命中率计算
- 结果存储为本地 JSON 文件

### v2（后续版本）

- 缓存命中趋势图
- 未命中原因分析（context 前缀变化检测）
- 优化建议（哪些 prompt 结构可以调整以提高命中率）
- 导出报告

## 技术约束

- **运行环境：** Node.js（与 Kscc 一致）
- **数据格式：** 读取 JSONL，输出 JSON
- **依赖：** 零外部依赖，仅使用 Node.js 内置模块
- **存储：** 本地 JSON 文件（`~/.claude/cache-stats/`）
- **集成方式：** Kscc 独立 Skill，通过 `/kscc:cache-stats` 调用
- **语言：** 中文文档和注释

## 关键决策

| 决策 | 理由 | 状态 |
|------|------|------|
| 读取现有日志而非 Hook 拦截 | 无需侵入 Kscc 运行时，数据已有 | — 待定 |
| 本地 JSON 存储 | 轻量，适合个人调试场景 | — 待定 |
| 独立 Skill 而非 GSD 子命令 | 与 GSD 业务解耦，独立使用 | — 待定 |
| v1 聚焦筛选统计 | 最小可用，快速验证价值 | — 待定 |

## 项目背景

- Kscc（Claude Code CLI）已内置缓存数据采集，但没有提供可视化或统计功能
- 用户需要手动查看 JSONL 文件才能了解缓存命中情况，效率低
- 该 Skill 填补这个工具缺口，让缓存数据可读、可查、可分析

---
*最后更新：2026-04-03 初始化*
