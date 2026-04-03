---
name: cache-stats:stats
description: |
  当用户明确要求查看 Claude API 缓存命中情况时触发。
  触发场景：
  1. 用户说"查看缓存统计"、"cache stats"、"缓存命中率"
  2. 用户询问"哪些请求没命中缓存"
  3. 用户要求"分析缓存使用情况"
  不触发：普通对话中偶尔提到"缓存"一词时不触发。
allowed-tools: Bash, Read, Write, Grep, Glob
---
<objective>
运行 cache-stats CLI 工具，输出 Claude API 缓存命中率统计。
</objective>

<execution_context>
@H:/EasyProject/bin/cache-stats.js
</execution_context>

<process>
1. 从用户输入中提取参数：
   - 项目筛选：--project <name>
   - 日期范围：--from <YYYY-MM-DD> --to <YYYY-MM-DD>
   - 模型筛选：--model <name>
   - JSON 输出：--json

2. 构建命令：
```bash
node "H:/EasyProject/bin/cache-stats.js" [提取的参数]
```

3. 执行并输出结果。

4. 如果用户没有提供参数，直接运行（自动概览模式）：
```bash
node "H:/EasyProject/bin/cache-stats.js"
```
</process>
