# 实践 4：异步项目列表 — 四种 UI 状态与证据链

> 对应要求：async / await 加载 API、检查响应是否成功、loading / success / empty / error 四种 UI 状态、Network 验证请求与响应，交付「代码 + 状态截图 + 证据链」。
> 对应代码：`client/src/app/services/assignment.service.ts`、`client/src/app/components/assignment-list/assignment-list.component.ts`
> 证据：`docs/evidence/state-walkthrough.json`、`state-loading.png`、`state-success.png`、`state-empty.png`、`state-error.png`、`state-filter-empty.png`
> 复现：`npm run dev` 后执行 `node client/scripts/state-evidence.mjs`

## 1. 状态从哪来（State → Render）

`AssignmentService` 用一个 Signal 承载请求状态，取值 `idle | loading | success | empty | error`。列表接口返回统一分页结构 `{ data, total, page, pageSize }`：

| 阶段 | 代码 | 说明 |
|------|------|------|
| 发起请求 | `this._state.set('loading')`；`const seq = ++this.requestSeq` | 每次 `load()` 先把状态置为 loading，同时清空上次错误；序号用于丢弃过期响应 |
| 请求成功但总数为 0 | `this._state.set(res.total > 0 \|\| trimmed.length > 0 ? 'success' : 'empty')` | 200 且 `total = 0`、无关键词时进入 empty，而不是把「空列表」伪装成 success；带关键词且 `total = 0` 时为 success，由 `@empty` 渲染无结果提示 |
| 请求失败 | `this._error.set(err.error?.message ?? '加载失败'); this._state.set('error')` | 后端统一 Error Model 的 `message` 直接作为提示；无响应体时兜底文案 |

模板用 `@switch (service.state())` 渲染，四种状态各有独立界面：

| 状态 | 界面 | 无障碍语义 |
|------|------|------------|
| loading | 旋转图标 + 「加载中 / 正在获取作业列表...」 | `role="status" aria-live="polite"` |
| success | 结果计数 + `@for` 渲染当前页 `app-assignment-card`（每页 10 条）+ 分页条 | 计数 `role="status"`，列表 `<section aria-label="作业列表">`，分页 `<nav aria-label="分页导航">` |
| empty | 「暂无作业」+ 角色化引导文案（教师：发布第一份作业；学生：等待老师发布） | `role="status" aria-live="polite"` |
| error | 错误信息 + 「重试」按钮 | `role="alert"` |

另外两层「空」要区分清楚：

- **empty 状态**：请求成功，但后端一条作业都没有（整体空，`total = 0` 且无关键词）。
- **筛选无结果**：带关键词检索命中 0 条（`total = 0` 且有关键词），`state` 保持 `success`。列表循环为 `@for (item of service.assignments(); track item.id) { ... } @empty { 未找到匹配的作业 }`，由 `@empty` 块渲染（实践 6 要求），并配合「筛选出 0 项作业」计数。

## 2. 关于「检查 response.ok」的说明

本项目前端使用 Angular 的 `HttpClient`（基于 `fetch` 二次封装并返回 RxJS Observable），**非 2xx 状态码会直接进入 `error` 回调**，等价于手写 `if (!response.ok) throw new Error(...)`，因此没有字面上的 `response.ok` 判断：

- 200/201 且响应体合法 → `next` 回调，按 `total` 与关键词是否为空切到 success 或 empty；
- 400/401/403/404/409/500 或断网 → `error` 回调，读取后端统一错误模型 `{ error, message, details? }` 的 `message` 展示，并进入 error 状态。

`docs/practice-05-06-form.md` 中的 `mapFormError()` 进一步按状态码把 400 / 409 / 403 映射成可操作的修复建议，与这里的四态是同一套错误处理思路。

## 3. 证据链（真实浏览器采集）

`state-evidence.mjs` 用 Edge 无头模式 + CDP 的 `Fetch` 域拦截浏览器发出的 `GET /api/assignments`，不改业务代码即可分别制造四种响应，再读取页面 DOM 并截图：

| 场景 | 如何制造 | 页面渲染（实测） | 截图 |
|------|----------|------------------|------|
| loading | 挂起 GET 请求不返回 | 标题「加载中」，描述「正在获取作业列表...」，`role=status`，卡片 0 | `state-loading.png` |
| success | 正常放行，后端返回 200 + 分页结构 | 计数「共 30 项作业」，渲染第 1 页 10 张卡片 | `state-success.png` |
| empty | 拦截并返回 `200 {"data":[],"total":0,"page":1,"pageSize":10}` | 计数「共 0 项作业」，标题「暂无作业」，描述「点击右上角发布第一份作业」，`role=status` | `state-empty.png` |
| error | 拦截并返回 `500 {"error":"INTERNAL_ERROR","message":"服务器内部错误"}` | 标题「服务器内部错误」，`role=alert`，出现「重试」按钮 | `state-error.png` |
| error → 重试成功 | 恢复放行后点击「重试」 | 重新进入 success，渲染第 1 页 10 张卡片 | — |
| 筛选无结果（`@empty`） | success 状态下输入「不存在的关键词ZZZ」 | 计数「筛选出 0 项作业」，标题「未找到匹配的作业」，描述「试试其他关键词」 | `state-filter-empty.png` |

数据条数（30）随开发库变化，以 `state-walkthrough.json` 的 `capturedAt` 与数值为准。每个场景的 `shownTitle / ariaRole / hasRetryButton / renderedCards / countText` 均记录在 JSON 中，断言要点：

1. 四态的标题文案互不相同，且同一时刻只渲染其中一种；
2. loading 与 empty 使用 `role=status`（非播报式、不打断），error 使用 `role=alert`（立即播报）；
3. 只有 error 状态出现重试按钮，点击后状态能回到 success；
4. empty 状态计数为 0，筛选无结果时计数也为 0，但前者标题为「暂无作业」、后者为「未找到匹配的作业」——两种「空」在界面上可区分。

## 4. Network 面板手工验证（答辩演示步骤）

1. 打开 DevTools → Network，筛选 `Fetch/XHR`，刷新 `/assignments`，点开 `assignments?page=1&pageSize=10&sort=created_desc` 请求：
   - Request：`GET http://localhost:4200/api/assignments?page=1&pageSize=10&sort=created_desc`，Header 带 `Authorization: Bearer ...`；
   - Response：200，`Content-Type: application/json; charset=utf-8`，响应体为分页结构 `{ data: [...], total: 30, page: 1, pageSize: 10 }`。
2. 右键该请求 → **Block request URL**，刷新 → 页面显示 error 状态与「重试」按钮；取消屏蔽后点「重试」恢复。
3. Network 面板把 `assignments` 请求的 throttling 调成 Slow 3G 或加延迟，刷新可看到 loading 状态。
4. empty 状态需后端返回空数据：可临时把 `DB_FILE` 指向一个空库启动后端，或直接看 `state-empty.png` / 脚本拦截结果。

## 5. AI 使用说明（实践 4 要求）

- **AI 生成内容**：初版的 `AssignmentService` 四态骨架、`@switch` 模板结构、`state-evidence.mjs` 的 CDP 脚本初稿；分页改造后拦截脚本中 empty 场景的模拟响应体同步改为分页结构。
- **人工 Review 与最终修改**：
  - 发现 AI 初版把「空列表」和「成功」合并在一个 `'success' : 'success'` 三元里（等价于没有 empty 状态），人工改为显式 `'empty'` 状态，并同步模板的 `@case ('empty')`，使状态机与界面一一对应；
  - 把筛选无结果的 `@if / @else` 改为 `@for … @empty`，保证「整体空」和「筛选空」由两种不同机制表达；
  - 引入服务端分页后补充 `requestSeq` 过期响应保护与「有关键词且 total=0 仍为 success」的判断，并用真实浏览器回放四态脚本确认全部场景通过。