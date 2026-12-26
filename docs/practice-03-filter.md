# 实践 3：项目过滤器 — 执行流程说明

> 对应文件：`client/src/app/components/assignment-list/assignment-list.component.ts`
> 证据：`docs/evidence/filter-walkthrough.json`、`docs/evidence/filter-result.png`
> 复现命令：`npm run dev` 后执行 `node client/scripts/filter-evidence.mjs`

## 1. 实现要点

| 要求 | 实现 |
|------|------|
| 关键词过滤 | `computed()` 对 `title` 与 `description` 做不区分大小写、去首尾空格的 `includes` 匹配 |
| 显示结果数量 | 无关键词时显示「共 N 项作业」；有关键词时显示「筛选出 M / N 项结果」，使用 `role="status" aria-live="polite"` 播报变化 |
| 无结果提示 | 匹配数为 0 时由 `@for … @empty` 显示「未找到匹配的作业 / 试试其他关键词」，与请求成功但一条作业都没有时的「暂无作业」（`@case ('empty')`）区分 |
| Event → State → Render | 输入事件 → `_keyword` Signal → `filteredAssignments` computed → `@for` / `@empty` 重新渲染 |

## 2. Event → State → Render 断点观察

在 Chrome / Edge DevTools 的 Sources 面板中，打开编译后的 `assignment-list.component.ts`，按以下顺序打断点并观察（行号对应 `client/src/app/components/assignment-list/assignment-list.component.ts`，共 125 行）：

| 阶段 | 断点位置 | 观察对象 | 说明 |
|------|----------|----------|------|
| **Event** | 模板第 33 行 `(input)="onSearch($event)"` / 第 121–124 行 `onSearch()` | `$event.target.value` | 每次按键触发 `input` 事件，读取输入框当前字符串 |
| **State** | 第 123 行 `this._keyword.set(value)` | `this._keyword()` | Signal 值更新并通知依赖；`keyword()`（第 100 行 `asReadonly()`）为只读对外暴露 |
| **Compute** | 第 102–111 行 `filteredAssignments = computed(...)` | `kw`、`list`、返回值 | 依赖 `_keyword` 与 `service.assignments()`，仅当依赖变化才重算 |
| **Render** | 第 40–46 行 `.result-count`、第 68–77 行 `@case ('empty')`、第 78–89 行 `@case ('success')`（第 80 行 `@for`、第 82 行 `@empty`） | `filteredAssignments().length`、渲染卡片数 | Angular 根据新 computed 结果更新计数文本、列表或「未找到匹配的作业」提示 |

**为什么这样拆**：`_keyword` 是唯一可变状态源，`filteredAssignments` 是纯派生值，不额外维护「过滤结果数组」状态，避免状态同步错误；列表渲染直接消费 computed，失败时也不会污染用户输入。

## 3. 真实浏览器实测证据

`docs/evidence/filter-walkthrough.json` 记录（教师账号，采集时共 22 条作业；数据量随测试运行增加，以 JSON 为准）：

| 阶段 | 输入关键词 | 计数文本 | 渲染卡片数 | 空状态提示 |
|------|-----------|----------|-----------|-----------|
| 初始加载 | `""` | 共 22 项作业 | 22 | — |
| 命中过滤 | `"Web "` | 筛选出 8 / 22 项结果 | 8 | — |
| 无匹配 | `"不存在的关键词ZZZ"` | 筛选出 0 / 22 项结果 | 0 | 未找到匹配的作业（`@empty` 块） |
| 清空恢复 | `""` | 共 22 项作业 | 22 | — |

计数文本与 DOM 卡片数量在四个阶段完全一致，确认 Event → State → Render 链路正确（拆分 `AssignmentCardComponent` 后复测仍一致）。过滤态截图见 `docs/evidence/filter-result.png`。
