# 实践 8：替换统一 Repository，并完成 Angular 前后端集成

> 对应第六章 PPT 第 42 页（Repository 接口隔离持久化细节）与第 63 页（实践 8）。
> 核心原则：**在同一 API Contract 上演进实现，避免重写前端请求结构；替换实现不应改变业务规则。**

## 1. 引入课程统一 Repository 实现

PPT 未附带固定代码包，明确"具体 ORM / Query Builder 以实验环境为准"。本项目按接口隔离原则建立统一 Repository 契约，并落地 **SQLite（Node 22 内置 `node:sqlite`）** 适配器，同时保留原 JSON 实现作为可切换驱动。

```
server/src/repositories/
├── interfaces.ts          # IUserRepository / IAssignmentRepository / ISubmissionRepository / RepositorySet
├── index.ts               # 统一工厂：DB_DRIVER=sqlite(默认) | json
├── database.ts            # SQLite 连接、建表 DDL、参数化查询、事务、JSON 数据迁移
├── sqlite/                # SQLite 实现（当前默认驱动）
│   ├── user.repository.ts
│   ├── assignment.repository.ts
│   └── submission.repository.ts
└── json/                  # 原 JSON 实现（可切换后端，DB_DRIVER=json）
    ├── user.repository.ts
    ├── assignment.repository.ts
    └── submission.repository.ts
```

**Service 层只依赖统一接口**，切换驱动无需改动任何业务规则与路由：

```ts
// server/src/services/assignment.service.ts
import { repositories } from '../repositories/index.js';
const assignment = await repositories.assignments.findById(id);
```

**SQLite 表结构要点**（`server/src/repositories/database.ts`）：
- `users`：用户名唯一约束，`role` CHECK 约束，`password_hash` 仅存于数据库
- `assignments`：`teacher_id` 外键引用 `users(id)`
- `submissions`：`assignment_id` 外键 + `ON DELETE CASCADE`，`UNIQUE (assignment_id, student_id)` 在数据库层兜底防重复提交
- 全部写操作使用 `?` 参数化查询；关联写操作用 `transaction(db, fn)` 包裹（`BEGIN IMMEDIATE` / `COMMIT` / `ROLLBACK`）

**数据平滑迁移**：首次以 SQLite 启动时，若表为空则自动从 `server/data/*.json` 迁移，保留原始 `id` 与 `created_at`，并同步 `sqlite_sequence` 自增值；若既无数据库记录也无 JSON 文件，则 seed `teacher` / `student` 测试账号。迁移实测：2 用户、14 作业、7 提交全部完整转入 `server/data/assignment.db`。

## 2. Angular 调用 Fastify，完成查询与创建

前端请求结构完全未变（遵循同一 API Contract）：

| 前端动作 | 接口 | 仓储调用 |
|---|---|---|
| 登录 | `POST /api/auth/login` | `repositories.users.findByUsername` + `verifyPassword` |
| 注册 | `POST /api/auth/register` | `repositories.users.findByUsername`（查重）+ `repositories.users.create`（密码 bcrypt 哈希后入库） |
| 作业列表 / 详情 | `GET /api/assignments[/:id]` | `repositories.assignments.findPage`（分页/关键词/排序）/ `findById`；数据概览 `GET /api/dashboard/stats` 用 `countAssignments` + `submissions.stats/statsByStudent` |
| 教师发布作业 | `POST /api/assignments` | `repositories.assignments.create` |
| 学生提交作业 | `POST /api/assignments/:id/submissions` | `repositories.submissions.create`（事务） |
| 教师评分 | `PUT /api/submissions/:id/grade` | `repositories.submissions.grade`（事务） |

## 3. 处理 loading / error

- 前端 `AssignmentService` / 各组件用 Signal 管理 `idle | loading | success | empty | error` 五态，通过 `@switch` 渲染加载动画、错误重试、空状态与正常列表；列表用 `@for … @empty` 呈现「有数据但筛选无结果」，详见 `docs/practice-04-states.md`
- 表单侧 `form-error.util.ts` 将后端统一错误模型按 400 / 409 映射为可操作提示
- 后端 `error.plugin.ts` 统一处理校验、认证、授权、冲突与 500 错误

## 4. 验证前后端均有数据检查

| 层 | 检查方式 | 位置 |
|---|---|---|
| 前端输入 | `<form>` + `required` / `maxlength` / 未来时间校验 / 表单错误映射 | `assignment-form`、`assignment-detail`、`form-error.util.ts` |
| 后端输入 | Fastify JSON Schema（Params / Query / Body）+ Service 权限与业务校验 | `schemas/index.ts`、`services/*.ts` |
| 数据库约束 | NOT NULL / UNIQUE / CHECK / FOREIGN KEY / 参数化查询 | `repositories/database.ts` |
| 后端输出 | 显式字段白名单 mapper + 枚举校验 | `mappers/api.model.ts` |

## 5. Map to API Model（不直接返回数据库行）

`server/src/mappers/api.model.ts` 定义 `UserDbRow` / `AssignmentDbRow` / `SubmissionDbRow` 与三个映射函数：

- `mapUserRowToApi`：显式挑选 `id / username / name / role / created_at`，**剔除 `password_hash`**
- `mapAssignmentRowToApi`、`mapSubmissionRowToApi`：白名单字段构造 + 枚举合法性校验
- SQLite 与 JSON 两个驱动共用同一组 mapper，保证输出契约一致

## 验证证据

运行 `node server/scripts/repository-evidence.mjs`（需先 `npm run dev`），产物 `docs/evidence/repository-walkthrough.json`，**18/18 PASS**：

- SQLite 三张表存在、外键级联与唯一约束生效、表内均有真实数据
- 数据库 `users` 行确实含 `password_hash`，但登录 API 响应不含该字段且字段白名单严格匹配
- API Model 与 SQLite 行逐字段一致，作业与提交响应字段白名单通过
- SQL 注入探测：`username="teacher' OR '1'='1"` → `401 UNAUTHORIZED`；非法 id 参数与非法创建体 → `400 VALIDATION_ERROR`
- 驱动可替换性：`DB_DRIVER=json` 只读实例化后，输出字段与 SQLite 驱动一致

其他回归：`npx tsc --noEmit` 0 错误、inject 9/9（`node --test` 共 13 项，含 4 项 setup/teardown：作业接口 3 项 + 注册接口 6 项）、`npm run test:persistence` 12/12（bash 脚本，SQLite 下 tsx watch 重启后 `created_at`、评分、反馈完整恢复）、`npm run build` 成功。
