---
phase: 04-skill-integration
plan: "01"
type: execute
wave: 1
depends_on: []
files_modified:
  - .claude/commands/cache-stats/stats.md
autonomous: true
requirements:
  - (integration constraint)

must_haves:
  truths:
    - "User can invoke the tool via /cache-stats:stats command in Kscc"
    - "Kscc discovers and loads the Skill based on its metadata"
    - "Skill body stays within 3000-word limit"
    - "allowed-tools declared: Read, Bash, Write, Grep, Glob"
    - "description triggers on cache stats related queries, not generic cache mentions"
  artifacts:
    - path: ".claude/commands/cache-stats/stats.md"
      provides: "Kscc command definition with YAML frontmatter and execution body"
---

# Phase 4 Plan 01: Skill Integration

## Objective

Package the cache-stats tool as a Kscc Skill so users can invoke it via `/cache-stats:stats`.

## Task

Create `.claude/commands/cache-stats/stats.md`:

```yaml
---
name: cache-stats:stats
description: |
  当用户明确要求查看 Claude API 缓存命中情况时触发。
  触发场景：用户说"查看缓存统计"、"cache stats"、"缓存命中率"。
  不触发：普通对话中偶尔提到"缓存"一词时不触发。
allowed-tools: Read, Bash, Write, Grep, Glob
---
```

Body: 简洁指令，调用 `node bin/cache-stats.js` 并传递参数。保留本地上下文路径引用。

## Verification

1. 文件存在且 YAML frontmatter 格式正确
2. body 词数 < 3000
3. `node bin/cache-stats.js --help` 正常运行
