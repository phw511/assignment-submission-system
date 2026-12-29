# 实践 3：项目过滤器 — 执行流程说明

> 对应文件：`client/src/app/components/assignment-list/assignment-list.component.ts`、`client/src/app/services/assignment.service.ts`
> 证据：`docs/evidence/filter-walkthrough.json`、`docs/evidence/filter-result.png`
> 复现命令：`npm run dev` 后执行 `node client/scripts/filter-evidence.mjs`

## 1. 实现要点

关键词检索与分页、排序一起由后端完成（`GET /api/assignments?keyword=&page=&pageSize=&sort=`），前端负责防抖、状态与渲染：

| 要求 | 实现 |
|------|------|
| 关键词过滤 | 输入框 `(input)` 事件写入 `_keyword` signal，停止输入 250ms（防抖）后调用 `AssignmentService.load({ page: 1, keyword })`，服务端对 `title` / `description` 做不区分大小写的 `LIKE` 匹配（`% _ \` 已转义） |
| 显示结果数量 | 无关键词时显示「共 N 项作业」；有关键词时显示「筛选出 M 项作业」（`total` 为服务端命中总数），使用 `role="status" aria-live="polite"` 播报变化 |
| 无结果提示 | 服务端返回 `total = 0` 时 `state` 仍为 `success`，由 `@for … @empty` 显示「未找到匹配的作业 / 试试其他关键词」，与请求成功但一条作业都没有时的「暂无作业」（`@case ('empty')`）区分 |
| Event → State → Render | 输入事件 → `_keyword` signal（输入框即时值）→ 防抖 → `service.load()` 更新 `assignments / total / state` signal → `@for` / `@empty` 重新渲染 |

## 2. Event → State → Render 断点观察

在 Chrome / Edge DevTools 的 Sources 面板中，打开编译后的 `assignment-list.component.ts` / `assignment.service.ts`，按以下顺序打断点并观察：

| 阶段 | 断点位置 | 观察对象 | 说明 |
|------|----------|----------|------|
| **Event** | 模板 `(input)="onSearch($event)"` / `onSearch()` | `$event.target.value` | 每次按键触发 `input` 事件，读取输入框当前字符串 |
| **State** | `this._keyword.set(value)` → 防抖回调 `service.load({ page: 1, keyword: value })` | `_keyword()`、`service.keyword()` | Signal 值更新并通知依赖；`keyword()` 为只读对外暴露 |
| **Request** | `AssignmentService.load()` → `http.get<PaginatedResponse<Assignment>>(apiUrl, { params })` | `params`、`res.total`、`res.data` | 每次请求带递增序号 `requestSeq`，过期响应直接丢弃，避免快速输入时旧结果覆盖新结果 |
| **Render** | 模板 `.result-count`、`@case ('empty')`、`@case ('success')`（`@for` / `@empty`） | `service.total()`、渲染卡片数 | Angular 根据 signal 更新计数文本、当前页列表或「未找到匹配的作业」提示 |

**为什么这样拆**：输入框状态与列表状态分离——`_keyword` 只保存输入框的即时值，`service.assignments() / total() / state()` 是唯一渲染数据源；检索、分页、排序统一走同一个 `load()`，不会出现「客户端过滤结果」与「服务端分页总数」不一致的问题。

## 3. 真实浏览器实测证据

`docs/evidence/filter-walkthrough.json` 记录（教师账号，采集时共 30 条作业，每页 10 条；数据量随测试运行增加，以 JSON 为准）：

| 阶段 | 输入关键词 | 计数文本 | 渲染卡片数 | 空状态提示 |
|------|-----------|----------|-----------|-----------|
| 初始加载 | `""` | 共 30 项作业 | 10（第 1 页） | — |
| 命中过滤 | `"Web "` | 筛选出 13 项作业 | 10（第 1 页） | — |
| 无匹配 | `"不存在的关键词ZZZ"` | 筛选出 0 项作业 | 0 | 未找到匹配的作业（`@empty` 块） |
| 清空恢复 | `""` | 共 30 项作业 | 10（第 1 页） | — |

命中时计数 13 为服务端命中总数，卡片 10 为第 1 页条数（共 2 页）；无匹配时计数 0 与卡片 0 一致并出现 `@empty` 提示，确认 Event → State → Render 链路正确。过滤态截图见 `docs/evidence/filter-result.png`。