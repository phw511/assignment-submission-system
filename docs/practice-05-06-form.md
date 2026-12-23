# 实践 5 / 6：组件拆分与表单错误处理

## 1. Component + Signal 拆分（实践 5）

- 新增 `client/src/app/components/assignment-card/assignment-card.component.ts`：通过 `input.required<Assignment>()` 接收单条作业，负责卡片渲染、日期格式化与状态徽章
- `AssignmentListComponent` 只保留「加载状态 + 关键词 Signal + computed 过滤 + 结果计数」，模板用 `@for` 渲染 `<app-assignment-card [assignment]="item" />`
- 状态来源清晰：`AuthService.currentUser`（signal）、`AssignmentService.assignments`（signal）、`AssignmentListComponent._keyword`（signal）→ `filteredAssignments`（computed）

## 2. 表单 201 / 400 / 409 处理（实践 6）

统一错误映射工具 `client/src/app/utils/form-error.util.ts::mapFormError()` 按 HTTP 状态码解析后端统一错误模型 `{ error, message, details? }`，返回「后端 message + 可操作 hint」，并在错误框标记 `data-error-status` 便于验证。

| 状态码 | 含义 | 前端处理 |
|--------|------|----------|
| 201 | 创建成功 | 发布作业跳转列表；学生提交更新为「已提交」卡片 |
| 400 | `VALIDATION_ERROR`（Schema 或业务校验失败） | 显示后端 message + 字段范围/未来时间提示；`aria-invalid="true"` 与 `aria-describedby="form-error"` |
| 409 | `CONFLICT`（重复提交 / 作业已截止） | 显示冲突 message + 返回详情页查看状态的建议 |
| 其他 / 网络异常 | 401 / 403 / 500 / 断网 | 显示兜底提示，引导查看 Network 面板 |

- 发布作业表单额外做前端截止时间校验（未来时间 + 合法日期），与后端 Schema / 业务校验形成双重检查
- 学生提交表单的 409 为真实后端分支（`submission.service.ts`：重复提交或已截止）

## 3. 证据与复现

`docs/evidence/form-error-walkthrough.json` 记录真实浏览器采集结果：

| 场景 | 实际状态码 | 错误提示 |
|------|-----------|----------|
| 学生重复提交（前置并发提交 201） | 409 | 已经提交过该作业，不可重复提交；该作业可能已提交或已截止，请返回详情页查看提交状态 |
| 教师发布作业校验失败 | 400 | 截止时间必须为未来时间；请检查标题（1-100 字）、作业要求（1-2000 字）及截止时间（必须为未来时间） |

截图：`docs/evidence/form-error-409.png`、`docs/evidence/form-error-400.png`
复现命令：`node client/scripts/form-error-evidence.mjs`（需先运行 `npm run dev`）

## 4. 顺带修复：深层路由刷新 404

采集证据时发现直接打开 `/assignments/:id` 会因相对路径把 `/styles.css` 解析为 `/assignments/styles.css`，导致资源 404。已在 `client/src/index.html` 增加 `<base href="/">`，SPA 深层路由刷新恢复正常。
