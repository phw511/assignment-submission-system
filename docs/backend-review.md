# 后端 Review 五维度自评清单

> 依据《Web 应用技术》第六章 PPT「后端 Review 五维度」整理：
> **Contract / Validation / Architecture / Security / Evidence**，五项均留下可检查证据。
> 核对日期：2026-12-30　|　对应 API Contract：v1.3（`docs/api-contract.md`）　|　代码版本：`git log --oneline`

## 总览

| 维度 | PPT 检查点 | 结论 | 主要证据 |
|------|-----------|------|----------|
| Contract | Method / URI / Status / Response 是否符合设计 | ✅ 通过 | `docs/api-contract.md` 11 接口全量定义 + 状态码矩阵 |
| Validation | 非法输入是否在 Handler 前被拒绝 | ✅ 通过 | 8 份 Schema（Params/Query/Body）+ 42 项测试（32 个真实用例） |
| Architecture | 业务在 Service，数据访问在 Repository | ✅ 通过 | 三层目录 + `interfaces.ts` + `mappers/api.model.ts` |
| Security | 参数化查询、错误隐藏、日志脱敏 | ✅ 通过 | `database.ts`、`error.plugin.ts`、`server.ts` redact + 18/18 证据 |
| Evidence | 正常与错误路径测试、Network 与日志证据 | ✅ 通过 | 42 项测试（32 个真实用例）、12/12 持久化、18/18 仓储、8 个浏览器脚本 |

---

## 1. Contract（契约一致性）

**检查点**：Method / URI / Status / Response 是否符合设计。

| 检查项 | 实现位置 | 核对结果 |
|--------|----------|----------|
| 接口清单（11 个） | `server/src/routes/{auth,assignment,submission,dashboard}.routes.ts` | 与 `docs/api-contract.md` 第四章 4.1–4.11 一一对应；接口数量超出课程「至少 6 个」 |
| 成功状态码 | 各路由 `reply.status(...)` | 登录 200、列表/详情 200、创建 201、删除 204、评分 200，与契约一致 |
| 错误状态码 | `server/src/utils/errors.ts` + `plugins/error.plugin.ts` | 400 / 401 / 403 / 404 / 409 / 500 全部映射到统一 Error Model `{ error, message, details? }` |
| 响应结构 | `server/src/mappers/api.model.ts` | 按字段白名单输出，不直接返回数据库行；契约 3.1–3.3 与之一致 |
| 契约文档版本 | `docs/api-contract.md` v1.3 | 含 Method、URI、Auth、参数表、成功/错误响应、状态码矩阵、8 份 Schema、AI Review 说明；v1.3 新增列表分页/排序/关键词与数据概览接口 |

**可检查证据**：`docs/api-contract.md` 第六章「状态码与错误码对照表」逐接口列出 9 种状态码分布；`docs/evidence/practice-01-network.json` 记录真实 HTTP 报文的 Method / Status / Content-Type / Response。

---

## 2. Validation（输入校验）

**检查点**：非法输入是否在 Handler 前被拒绝。

**Schema 层（Fastify 内置 Ajv，进入 Handler 前执行）**——`server/src/schemas/index.ts` 共 8 份，覆盖 Params / Query / Body 三类：

| 类别 | Schema | 绑定路由 |
|------|--------|----------|
| Body | `loginSchema`、`registerSchema`、`createAssignmentSchema`、`updateAssignmentSchema`、`createSubmissionSchema`、`gradeSubmissionSchema` | 6 个写接口 |
| Params | `idParamSchema`（正整数） | 全部 `:id` 路由 |
| Query | `listAssignmentsQuerySchema`（`status` / `sort` 枚举、`keyword` ≤100、`page` ≥1、`pageSize` 1–50 + `additionalProperties: false`） | `GET /api/assignments` |

**Service 层（业务规则，需查询数据库或当前时间）**：
- 截止时间必须为未来时间（`assignment.service.ts`）
- 仅教师可创建/修改/删除，修改仅创建者，删除所有教师均可（角色与所有权校验）
- 教师注册需邀请码；用户名唯一性 409（`auth.service.ts`）
- 分数 0–100、每人每份作业只能提交一次、截止时间后禁止提交（`submission.service.ts`）

**实测**：
- `GET /api/assignments?status=INVALID_STATUS` → `400 VALIDATION_ERROR`，`details[0].keyword = "enum"`，未进入 Service
- `GET /api/assignments?foo=bar` → 未知参数被 Fastify 默认 `removeAdditional` 剥离，不传入 Service
- 密码短于 6 位 → `400`；重复用户名 → `409`；教师无/错邀请码 → `403`

---

## 3. Architecture（分层与可替换性）

**检查点**：业务在 Service，数据访问在 Repository。

```
Route（路由 + Schema + preHandler 认证）
  → Service（权限/业务校验、错误抛出）
    → Repository 接口（IUserRepository / IAssignmentRepository / ISubmissionRepository）
      → SqliteUserRepository / JsonUserRepository（可切换驱动）
```

| 层 | 位置 | 职责边界 |
|----|------|----------|
| Route | `server/src/routes/*.ts` | 只做 Schema 绑定、认证挂载、调用 Service 与状态码返回，无业务判断 |
| Service | `server/src/services/*.ts` | 角色权限、所有权、截止时间、重复提交、分数范围等业务规则 |
| Repository 契约 | `server/src/repositories/interfaces.ts` | 接口隔离持久化细节，Service 只依赖 `repositories` 工厂 |
| 适配器 | `server/src/repositories/sqlite/`、`json/` | 两套实现同一契约，`DB_DRIVER=sqlite\|json` 可切换，业务规则零改动 |
| 映射器 | `server/src/mappers/api.model.ts` | DB Row → API Model 白名单，剔除 `password_hash`，校验枚举 |
| 数据库 | `server/src/repositories/database.ts` | DDL、外键级联、唯一约束、CHECK 约束、`transaction()`、JSON→SQLite 迁移 |

**可检查证据**：`server/scripts/repository-evidence.mjs` 18/18 PASS 验证表结构、外键、API 与 SQLite 行字段逐字段一致；`docs/practice-08-repository.md` 记录实践 8 五步流程。

---

## 4. Security（安全边界）

**检查点**：参数化查询、错误隐藏、日志脱敏。

| 检查项 | 实现 | 证据 |
|--------|------|------|
| 参数化查询 | SQLite 层所有 SQL 使用 `?` 占位符 + `.run(...)` 绑定（`assignment` 6 处、`submission` 6 处、`user` 3 处）；动态 `WHERE` / `SET` 片段仅由固定字段白名单拼接，从不插值用户输入 | `server/scripts/repository-evidence.mjs`「SQL 注入登录被拒绝」PASS；注入 payload 实测返回 401 / 400 |
| 错误隐藏 | `error.plugin.ts` 对未预期异常只记录 `req.log.error({ err })`，响应固定 `500 {"error":"INTERNAL_ERROR","message":"服务器内部错误"}`，不泄露堆栈或 SQL | `docs/api-contract.md` 第六章、inject 测试与 400/409 证据 |
| 日志脱敏 | `server.ts` pino `redact` 遮蔽 `req.headers.authorization`、`req.body.password`、`req.body.invite_code`、`*.password`、`*.token`，替换为 `[REDACTED]` | `server/src/server.ts` logger 配置 |
| 认证与授权 | `@fastify/jwt` HS256（24h）、bcrypt 哈希密码、路由级 `preHandler: [authenticate]`、角色与所有权校验 | `plugins/auth.plugin.ts`、`services/*.ts` |
| 数据不泄露 | 任何 API 响应均不含 `password_hash`；登录失败不区分「用户不存在」与「密码错误」，防用户名枚举 | 18/18 证据「登录响应不含 password_hash」「数据库行确实含 password_hash」对照 PASS |
| 提交内容安全 | JSON 文件与 SQLite 数据库均被 `.gitignore` 排除；`.env` 不入库，仅 `.env.example` | `.gitignore`、`git ls-files` |

---

## 5. Evidence（可复现证据）

**检查点**：正常与错误路径测试、Network 与日志证据。

| 证据类型 | 命令 | 结果 | 产物 |
|----------|------|------|------|
| 后端测试（inject + 仓储） | `cd server && npm test` | **42/42 PASS**（32 个真实用例 + 10 个 setup/teardown；每个测试文件自建临时库与空 DATA_DIR，不碰开发库）：作业 / 注册 / 数据概览 / 提交与评分的 Param/Query/Body 非法输入、分页排序关键词、角色口径、401/403/404/409；`repository.test.ts` 用同一夹具对比 SQLite 与 JSON 两套驱动的分页、排序、`%` `_` 转义、计数、平均分快照一致 | `server/test/assignment.test.ts`、`dashboard.test.ts`、`auth.test.ts`、`submission.test.ts`、`repository.test.ts` |
| 持久化重启验证 | `npm run test:persistence` | **12/12 PASS**（创建数据 → tsx watch 重启 → `created_at`、评分、反馈完整恢复） | `server/scripts/persistence-test.sh` |
| 仓储与映射证据 | `node server/scripts/repository-evidence.mjs` | **18/18 PASS**（表结构、外键、唯一约束、字段白名单、SQL 注入拦截） | `docs/evidence/repository-walkthrough.json` |
| Network 请求证据 | `node client/scripts/network-evidence.mjs` | 真实浏览器采集登录与列表请求五要素，密码/token 已脱敏 | `docs/evidence/practice-01-network.json`、`practice-01-devtools.png`、`docs/practice-01-network.md` |
| 状态与错误路径 | `node client/scripts/state-evidence.mjs`、`form-error-evidence.mjs`、`delete-evidence.mjs` | 四态（loading/success/empty/error）+ 重试成功；400/409 表单错误；删除二次确认与取消/确认全通过 | `docs/evidence/state-walkthrough.json`、`form-error-walkthrough.json`、`delete-walkthrough.json` 及对应截图 |
| 可访问性证据 | `node client/scripts/visual-evidence.mjs` | 三视口 × 2 页面 + Tab 1–6 焦点轮廓与无键盘陷阱 | `docs/evidence/keyboard-walkthrough.json`、`docs/accessibility-review.md` |
| 构建与类型 | `npm run build`、`cd server && npx tsc --noEmit` | 全量构建成功、0 类型错误 | 终端输出 |

---

## 复现命令（需先 `npm run dev`）

```bash
cd assignment-submission-system
cd server && npx tsc --noEmit && npm test && cd ..
npm run test:persistence
node server/scripts/repository-evidence.mjs
node client/scripts/network-evidence.mjs
node client/scripts/state-evidence.mjs
node client/scripts/form-error-evidence.mjs
node client/scripts/delete-evidence.mjs
node client/scripts/filter-evidence.mjs
node client/scripts/visual-evidence.mjs
npm run build
```

> 所有证据脚本均使用独立临时测试账号或创建后清理测试作业，不破坏开发数据。
