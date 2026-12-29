# 作业提交系统 API Contract

> API CONTRACT · v1.3
> 项目名称：Assignment Submission System
> 技术栈：Angular 19 + Fastify 5 + TypeScript
> 接口数量：11 个 REST API　|　Schema 数量：8 份 JSON Schema
> 文档版本：v1.3　|　文档日期：2026-12-30

## 目录

- 一、文档概述（1.1 文档目的　1.2 系统简介　1.3 版本信息）
- 二、通用约定（2.1 Base URL 与请求格式　2.2 认证机制　2.3 角色权限模型　2.4 统一错误响应　2.5 状态码约定）
- 三、资源模型（3.1 User　3.2 Assignment　3.3 Submission）
- 四、接口详细定义（4.1 用户登录　4.2 获取作业列表　4.3 获取作业详情　4.4 创建作业　4.5 修改作业　4.6 删除作业　4.7 学生提交作业　4.8 获取提交列表　4.9 教师评分　4.10 用户注册）
- 五、JSON Schema 定义（5.1 登录 Schema　5.2 创建作业 Schema　5.3 修改作业 Schema　5.4 提交作业 Schema　5.5 评分 Schema　5.6 ID 参数 Schema　5.7 注册 Schema　5.8 作业列表 Query Schema）
- 六、状态码与错误码对照表
- 七、AI 使用与 Review 说明

---

# 一、文档概述

## 1.1 文档目的

本文档定义"作业提交系统"（Assignment Submission System）前后端之间的 API 契约。契约是系统协作的唯一真相来源：前端按契约调用接口，后端按契约实现验证与响应，测试按契约编写断言。任何一方变更接口前，须先修订本文档并同步代码。

本契约满足《Web 应用技术》第四章实践任务要求：至少设计 6 个接口、每个接口包含 Method / URI / 功能说明 / Auth / 参数 / Success 与 Error Response，且至少 2 个接口附 Schema。本系统实际提供 11 个接口与 8 份 JSON Schema，全面覆盖课程要求。

## 1.2 系统简介

作业提交系统面向高校课程作业的发布、提交与评分场景，包含两类用户角色与三类核心资源。教师创建并管理作业，学生在线提交作业，教师对提交进行评分并给予反馈，新用户可自助注册（教师角色需邀请码）。系统通过 JWT 实现无状态认证，通过角色与所有权双重校验保障数据隔离。

| 维度 | 说明 |
|------|------|
| 前端 | Angular 19（Standalone + Signal），通过 HTTP 拦截器自动附加 Bearer Token |
| 后端 | Fastify 5 + TypeScript，三层架构（Route → Service → Repository） |
| 认证 | JWT（HS256），有效期 24 小时，Bearer Token 方式传递 |
| 数据格式 | 请求与响应均为 application/json |
| 角色 | student（学生）、teacher（教师） |

## 1.3 版本信息

| 项目 | 内容 |
|------|------|
| 文档版本 | v1.3 |
| 基线代码 | assignment-submission-system（2026-12-26） |
| API 前缀 | /api |
| 接口总数 | 10 |
| Schema 总数 | 8 |

**版本变更记录**

| 版本 | 日期 | 变更内容 |
|------|------|----------|
| v1.0 | 2026-12-23 | 初版：9 个接口、6 份 Schema |
| v1.1 | 2026-12-26 | 新增 `POST /api/auth/register`（4.10）与 `registerSchema`（5.7）；修正 2.2「除登录、注册外均需 Token」；修正 2.3 所有权口径：修改仅创建者本人，删除所有教师均可、学生不可；3.1 username 补充注册长度约束；状态码矩阵新增「注册」列；7.1/7.2 补充注册相关的 AI 使用与人工 Review 说明 |
| v1.2 | 2026-12-27 | 补齐 Query Schema：新增 `listAssignmentsQuerySchema`（5.8），`GET /api/assignments` 对 `status` 查询参数做枚举校验（非法值 400 VALIDATION_ERROR），覆盖实践 7「Params / Query / Body Schema」三项要求；状态码矩阵「作业列表」补 400 列 |
| v1.3 | 2026-12-30 | `GET /api/assignments` 升级为分页 / 排序 / 关键词查询，响应改为 `{ data, total, page, pageSize }`（`listAssignmentsQuerySchema` 扩展 `keyword / sort / page / pageSize`）；新增 `GET /api/dashboard/stats`（4.11）数据概览接口 |

---

# 二、通用约定

## 2.1 Base URL 与请求格式

所有 API 以 `/api` 为前缀。开发环境下前端通过 `proxy.conf.json` 将 `/api` 代理到后端 `http://localhost:3000`。请求体与响应体统一使用 JSON 格式，请求头须携带 `Content-Type: application/json`。

```
GET    /api/assignments            # 获取作业列表
POST   /api/assignments            # 创建作业
GET    /api/assignments/:id        # 获取作业详情
PUT    /api/assignments/:id        # 修改作业
DELETE /api/assignments/:id        # 删除作业
POST   /api/assignments/:id/submissions   # 提交作业
GET    /api/assignments/:id/submissions   # 获取提交列表
PUT    /api/submissions/:id/grade          # 教师评分
POST   /api/auth/login             # 用户登录
POST   /api/auth/register          # 用户注册
```

## 2.2 认证机制

系统采用 JWT 无状态认证。**除登录（`POST /api/auth/login`）与注册（`POST /api/auth/register`）两个公开接口外**，所有接口均需在请求头携带有效的 Bearer Token。Token 由后端 `@fastify/jwt` 插件签发与校验，签名算法为 HS256，有效期 24 小时。

认证流程如下：

- 客户端调用 `POST /api/auth/login` 提交用户名与密码（或调用 `POST /api/auth/register` 完成注册）；
- 后端校验通过后签发 JWT，响应体中返回 `token` 字段；
- 客户端将 token 存储于本地（如 localStorage），后续请求在 Header 中携带 `Authorization: Bearer <token>`；
- 后端通过 `preHandler: [authenticate]` 在路由级校验 token，解析后将用户身份挂载到 `req.user`。

Token 载荷（Payload）结构：

```
{
  "id": 1,
  "username": "teacher",
  "role": "teacher",
  "iat": 1734969600,
  "exp": 1735056000
}
```

## 2.3 角色权限模型

系统区分两种角色，权限在 Service 层强制校验（而非仅依赖前端隐藏按钮），确保任何直接 API 调用都受到约束。

| 角色 | 可执行操作 | 不可执行操作 |
|------|-----------|-------------|
| student（学生） | 查看作业列表与详情；提交作业；查看自己的提交记录与成绩 | 创建/修改/删除作业；查看他人提交；评分 |
| teacher（教师） | 创建作业；修改**自己创建的**作业；删除**任意**作业；查看某作业的全部提交；对提交评分 | 提交作业；修改他人创建的作业 |

注（v1.1 修订）：
- **修改**作业：仅创建者本人可改（`existing.teacher_id !== user.id` 时返回 403），他人无权操作。
- **删除**作业：任意教师均可删除任意作业（便于教学协作管理，见 `assignment.service.ts` 的 `delete` 注释）；学生删除返回 403。删除会连带移除该作业下所有提交记录，属于不可恢复操作，前端须二次确认。
- **角色获取**：教师角色注册时必须提供正确的邀请码（`invite_code`），否则返回 403；学生注册无需邀请码。这是防止任意用户自助获取教师权限的唯一入口约束。

## 2.4 统一错误响应模型

所有错误响应遵循统一的 Error Model，确保前端可用同一套逻辑解析任意接口的错误。错误体包含机器可读的 `error` 错误码与人类可读的 `message` 描述，可选 `details` 字段提供验证细节。

```
{
  "error": "FORBIDDEN",
  "message": "仅教师可以创建作业"
}
```

Schema 定义（TypeScript）：

```ts
interface ApiError {
  error: string;       // 机器可读错误码，如 UNAUTHORIZED
  message: string;     // 人类可读描述
  details?: unknown[]; // 可选，验证失败时的字段级详情
}
```

## 2.5 HTTP 状态码约定

系统使用以下 HTTP 状态码语义，状态码与错误码一一对应：

| 状态码 | 含义 | 错误码 | 触发场景 |
|--------|------|--------|----------|
| 200 | 成功 | — | GET 查询成功、PUT 修改/评分成功、登录成功 |
| 201 | 创建成功 | — | POST 创建作业 / 提交作业 / 注册成功 |
| 204 | 无内容 | — | DELETE 删除成功，响应体为空 |
| 400 | 请求错误 | VALIDATION_ERROR | Schema 验证失败、业务校验失败（如截止时间已过） |
| 401 | 未认证 | UNAUTHORIZED | 缺少 Token、Token 无效或过期、用户名密码错误 |
| 403 | 无权限 | FORBIDDEN | 角色不符或无权操作他人资源；教师注册时邀请码缺失或错误 |
| 404 | 不存在 | NOT_FOUND | 指定 ID 的资源不存在 |
| 409 | 冲突 | CONFLICT | 重复提交、作业已截止；注册时用户名已被占用 |
| 500 | 服务器错误 | INTERNAL_ERROR | 未捕获的内部异常（不泄露细节） |

---

# 三、资源模型

系统包含三类核心资源。所有资源以 JSON 对象表示，时间字段统一采用 ISO 8601 格式。以下为各资源的字段定义。

## 3.1 User 资源

用户资源，代表系统的使用者。登录或注册成功后返回的用户对象附带 `token` 字段；任何响应都不返回 `password_hash`。

| 字段 | 类型 | 约束 | 说明 |
|------|------|------|------|
| id | number | 主键，自增 | 用户唯一标识 |
| username | string | 唯一；登录 1-50 字符，注册 3-50 字符 | 登录用户名 |
| name | string | 非空（注册时 1-50 字符） | 显示姓名 |
| role | string | 枚举：student \| teacher | 用户角色 |
| created_at | string | ISO 8601 | 创建时间 |
| token | string | 仅登录/注册响应 | JWT（UserWithToken 扩展字段） |

## 3.2 Assignment 资源

作业资源，由教师创建。包含标题、描述、截止时间与状态。状态可在 draft / active / closed 间流转。

| 字段 | 类型 | 约束 | 说明 |
|------|------|------|------|
| id | number | 主键，自增 | 作业唯一标识 |
| title | string | 1-100 字符 | 作业标题 |
| description | string | 1-2000 字符 | 作业描述与要求 |
| deadline | string | ISO 8601，须为未来 | 截止时间 |
| teacher_id | number | 外键 → User.id | 创建者（教师）ID |
| teacher_name | string? | 可空 | 创建者姓名（冗余字段） |
| status | string | 枚举：draft \| active \| closed | 作业状态 |
| created_at | string | ISO 8601 | 创建时间 |
| updated_at | string | ISO 8601 | 最后修改时间 |

## 3.3 Submission 资源

提交资源，由学生创建。每位学生对同一作业仅能提交一次，提交后教师可评分。评分后状态从 pending 转为 graded。

| 字段 | 类型 | 约束 | 说明 |
|------|------|------|------|
| id | number | 主键，自增 | 提交唯一标识 |
| assignment_id | number | 外键 → Assignment.id | 所属作业 ID |
| student_id | number | 外键 → User.id | 提交学生 ID |
| student_name | string? | 可空 | 提交学生姓名（冗余字段） |
| content | string | 1-5000 字符 | 提交内容 |
| status | string | 枚举：pending \| graded | 提交状态 |
| grade | number? | 0-100，可空 | 评分（评分后才有） |
| feedback | string? | ≤1000 字符，可空 | 教师反馈 |
| submitted_at | string | ISO 8601 | 提交时间 |
| graded_at | string? | ISO 8601，可空 | 评分时间 |

---

# 四、接口详细定义

本章逐一定义 11 个接口的请求与响应契约。每个接口包含：功能说明、认证要求、请求参数（Path / Query / Body）、成功响应（状态码与响应体示例）、错误响应（状态码与触发场景）。

## 4.1 `POST /api/auth/login` — 用户登录

| 项 | 内容 |
|----|------|
| 功能 | 用户提交用户名与密码，验证通过后签发 JWT，返回用户信息与 token |
| 认证 | 无需认证（公开接口） |
| Schema | loginSchema（见 5.1） |

### 请求 Body

| 字段 | 类型 | 必填 | 约束 | 说明 |
|------|------|------|------|------|
| username | string | 是 | 1-50 字符 | 登录用户名 |
| password | string | 是 | 1-100 字符 | 明文密码（后端用 bcrypt 校验） |

```
POST /api/auth/login
Content-Type: application/json

{
  "username": "teacher",
  "password": "123456"
}
```

### 成功响应 200

```
{
  "id": 1,
  "username": "teacher",
  "name": "张老师",
  "role": "teacher",
  "created_at": "2026-12-23T10:00:00.000Z",
  "token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..."
}
```

### 错误响应

| 状态码 | 错误码 | 触发场景 |
|--------|--------|----------|
| 400 | VALIDATION_ERROR | username 或 password 缺失 / 为空 / 超长 |
| 401 | UNAUTHORIZED | 用户名不存在或密码错误（统一提示"用户名或密码错误"，不区分二者） |

## 4.2 `GET /api/assignments` — 获取作业列表（v1.3 分页 / 排序 / 关键词）

| 项 | 内容 |
|----|------|
| 功能 | 按状态 / 关键词筛选，按指定字段排序并分页返回作业；响应为统一分页结构 `{ data, total, page, pageSize }` |
| 认证 | 需登录（任意角色） |
| Schema | listAssignmentsQuerySchema（见 5.8） |

### 请求 Query 参数

| 参数 | 类型 | 必填 | 默认 | 说明 |
|------|------|------|------|------|
| status | string | 否 | — | 按状态筛选：draft \| active \| closed；不传则返回全部 |
| keyword | string | 否 | — | 标题或描述包含该关键词（≤100 字符，不区分大小写；`% _ \` 按字面量匹配） |
| sort | string | 否 | created_desc | 排序：created_desc（最新发布）\| created_asc（最早发布）\| deadline_asc（截止最近）\| deadline_desc（截止最远） |
| page | integer | 否 | 1 | 页码，≥ 1；超出总页数时 `data` 为空数组但 `total` 不变 |
| pageSize | integer | 否 | 10 | 每页条数，1–50 |

```
GET /api/assignments?status=active&keyword=Web&sort=deadline_asc&page=1&pageSize=10
Authorization: Bearer <token>
```

### 成功响应 200

```
{
  "data": [
    {
      "id": 1,
      "title": "Web 大作业",
      "description": "完成作业提交系统",
      "deadline": "2027-01-15T23:59:00.000Z",
      "teacher_id": 1,
      "status": "active",
      "created_at": "2026-12-23T10:00:00.000Z",
      "updated_at": "2026-12-23T10:00:00.000Z"
    }
  ],
  "total": 30,
  "page": 1,
  "pageSize": 10
}
```

### 错误响应

| 状态码 | 错误码 | 触发场景 |
|--------|--------|----------|
| 400 | VALIDATION_ERROR | `status` 不在枚举内、`sort` 不在枚举内、`page < 1`、`pageSize` 不在 1–50、`keyword` 超过 100 字符或出现未声明参数，由 Query Schema 在 Handler 前拒绝 |
| 401 | UNAUTHORIZED | 缺少 Token 或 Token 无效 |

## 4.3 `GET /api/assignments/:id` — 获取作业详情

| 项 | 内容 |
|----|------|
| 功能 | 返回指定 ID 的作业完整信息 |
| 认证 | 需登录（任意角色） |
| Schema | idParamSchema（见 5.6） |

### 请求 Path 参数

| 参数 | 类型 | 必填 | 约束 |
|------|------|------|------|
| id | integer | 是 | ≥ 1 |

```
GET /api/assignments/1
Authorization: Bearer <token>
```

### 成功响应 200

```
{
  "id": 1,
  "title": "Web 大作业",
  "description": "完成作业提交系统",
  "deadline": "2027-01-15T23:59:00.000Z",
  "teacher_id": 1,
  "status": "active",
  "created_at": "2026-12-23T10:00:00.000Z",
  "updated_at": "2026-12-23T10:00:00.000Z"
}
```

### 错误响应

| 状态码 | 错误码 | 触发场景 |
|--------|--------|----------|
| 400 | VALIDATION_ERROR | id 非整数或小于 1 |
| 401 | UNAUTHORIZED | 缺少 Token 或 Token 无效 |
| 404 | NOT_FOUND | 指定 ID 的作业不存在 |

## 4.4 `POST /api/assignments` — 创建作业

| 项 | 内容 |
|----|------|
| 功能 | 教师创建新作业，返回创建后的完整资源 |
| 认证 | 仅教师（role = teacher） |
| Schema | createAssignmentSchema（见 5.2） |

### 请求 Body

| 字段 | 类型 | 必填 | 约束 | 说明 |
|------|------|------|------|------|
| title | string | 是 | 1-100 字符 | 作业标题 |
| description | string | 是 | 1-2000 字符 | 作业描述 |
| deadline | string | 是 | ISO 8601，须为未来时间 | 截止时间 |

```
POST /api/assignments
Authorization: Bearer <token>
Content-Type: application/json

{
  "title": "Web 大作业",
  "description": "完成作业提交系统",
  "deadline": "2027-01-15T23:59:00.000Z"
}
```

### 成功响应 201

```
{
  "id": 2,
  "title": "Web 大作业",
  "description": "完成作业提交系统",
  "deadline": "2027-01-15T23:59:00.000Z",
  "teacher_id": 1,
  "status": "active",
  "created_at": "2026-12-23T11:00:00.000Z",
  "updated_at": "2026-12-23T11:00:00.000Z"
}
```

### 错误响应

| 状态码 | 错误码 | 触发场景 |
|--------|--------|----------|
| 400 | VALIDATION_ERROR | 字段缺失、类型错误、长度越界；或截止时间不晚于当前时间 |
| 401 | UNAUTHORIZED | 缺少 Token 或 Token 无效 |
| 403 | FORBIDDEN | 当前用户角色为 student（仅教师可创建） |

## 4.5 `PUT /api/assignments/:id` — 修改作业

| 项 | 内容 |
|----|------|
| 功能 | 教师修改**自己创建的**作业，支持部分更新 |
| 认证 | 教师 + 创建者（所有权校验） |
| Schema | idParamSchema + updateAssignmentSchema（见 5.6、5.3） |

### 请求参数

| 位置 | 字段 | 类型 | 必填 | 约束 |
|------|------|------|------|------|
| Path | id | integer | 是 | ≥ 1 |
| Body | title | string | 否 | 1-100 字符 |
| Body | description | string | 否 | 1-2000 字符 |
| Body | deadline | string | 否 | ISO 8601，须为未来 |
| Body | status | string | 否 | 枚举：draft \| active \| closed |

```
PUT /api/assignments/1
Authorization: Bearer <token>
Content-Type: application/json

{
  "title": "Web 大作业（修订）",
  "status": "closed"
}
```

### 成功响应 200

```
{
  "id": 1,
  "title": "Web 大作业（修订）",
  "description": "完成作业提交系统",
  "deadline": "2027-01-15T23:59:00.000Z",
  "teacher_id": 1,
  "status": "closed",
  "created_at": "2026-12-23T10:00:00.000Z",
  "updated_at": "2026-12-23T12:00:00.000Z"
}
```

### 错误响应

| 状态码 | 错误码 | 触发场景 |
|--------|--------|----------|
| 400 | VALIDATION_ERROR | id 非法、字段类型错误、截止时间为过去 |
| 401 | UNAUTHORIZED | 缺少 Token 或 Token 无效 |
| 403 | FORBIDDEN | 非教师角色，或教师操作他人创建的作业 |
| 404 | NOT_FOUND | 指定 ID 的作业不存在 |

## 4.6 `DELETE /api/assignments/:id` — 删除作业

| 项 | 内容 |
|----|------|
| 功能 | 教师删除作业（**任意教师均可删除任意作业**，不限创建者），连带删除其下所有提交 |
| 认证 | 仅教师（role = teacher）；不校验创建者 |
| Schema | idParamSchema（见 5.6） |

### 请求 Path 参数

| 参数 | 类型 | 必填 | 约束 |
|------|------|------|------|
| id | integer | 是 | ≥ 1 |

```
DELETE /api/assignments/1
Authorization: Bearer <token>
```

### 成功响应 204

响应体为空。删除成功后该作业及其所有提交记录一并移除。

### 错误响应

| 状态码 | 错误码 | 触发场景 |
|--------|--------|----------|
| 400 | VALIDATION_ERROR | id 非整数或小于 1 |
| 401 | UNAUTHORIZED | 缺少 Token 或 Token 无效 |
| 403 | FORBIDDEN | 非教师角色（学生不可删除） |
| 404 | NOT_FOUND | 指定 ID 的作业不存在 |

## 4.7 `POST /api/assignments/:id/submissions` — 学生提交作业

| 项 | 内容 |
|----|------|
| 功能 | 学生对指定作业提交内容，每位学生同一作业仅可提交一次 |
| 认证 | 仅学生（role = student） |
| Schema | idParamSchema + createSubmissionSchema（见 5.6、5.4） |

### 请求参数

| 位置 | 字段 | 类型 | 必填 | 约束 |
|------|------|------|------|------|
| Path | id | integer | 是 | ≥ 1，作业 ID |
| Body | content | string | 是 | 1-5000 字符 |

```
POST /api/assignments/1/submissions
Authorization: Bearer <token>
Content-Type: application/json

{
  "content": "这是我的作业提交内容"
}
```

### 成功响应 201

```
{
  "id": 1,
  "assignment_id": 1,
  "student_id": 2,
  "content": "这是我的作业提交内容",
  "status": "pending",
  "grade": null,
  "feedback": null,
  "submitted_at": "2026-12-23T14:00:00.000Z",
  "graded_at": null
}
```

### 错误响应

| 状态码 | 错误码 | 触发场景 |
|--------|--------|----------|
| 400 | VALIDATION_ERROR | id 非法、content 缺失或超长 |
| 401 | UNAUTHORIZED | 缺少 Token 或 Token 无效 |
| 403 | FORBIDDEN | 当前用户角色为 teacher（仅学生可提交） |
| 404 | NOT_FOUND | 指定 ID 的作业不存在 |
| 409 | CONFLICT | 作业已过截止时间，或该学生已提交过此作业 |

## 4.8 `GET /api/assignments/:id/submissions` — 获取提交列表

| 项 | 内容 |
|----|------|
| 功能 | 获取指定作业下的提交列表。教师可见全部提交，学生仅可见自己的提交 |
| 认证 | 需登录（任意角色，按角色过滤结果） |
| Schema | idParamSchema（见 5.6） |

### 请求 Path 参数

| 参数 | 类型 | 必填 | 约束 |
|------|------|------|------|
| id | integer | 是 | ≥ 1，作业 ID |

```
GET /api/assignments/1/submissions
Authorization: Bearer <token>
```

### 成功响应 200

```
[
  {
    "id": 1,
    "assignment_id": 1,
    "student_id": 2,
    "content": "这是我的作业提交内容",
    "status": "graded",
    "grade": 90,
    "feedback": "完成得很好",
    "submitted_at": "2026-12-23T14:00:00.000Z",
    "graded_at": "2026-12-23T16:00:00.000Z"
  }
]
```

注：学生调用此接口时，返回结果经过 Service 层过滤，仅包含 `student_id` 等于当前用户的提交记录。教师调用时返回该作业的全部提交。

### 错误响应

| 状态码 | 错误码 | 触发场景 |
|--------|--------|----------|
| 400 | VALIDATION_ERROR | id 非整数或小于 1 |
| 401 | UNAUTHORIZED | 缺少 Token 或 Token 无效 |
| 404 | NOT_FOUND | 指定 ID 的作业不存在 |

## 4.9 `PUT /api/submissions/:id/grade` — 教师评分

| 项 | 内容 |
|----|------|
| 功能 | 教师对指定提交评分并给予反馈，评分后提交状态转为 graded |
| 认证 | 仅教师（role = teacher） |
| Schema | idParamSchema + gradeSubmissionSchema（见 5.6、5.5） |

### 请求参数

| 位置 | 字段 | 类型 | 必填 | 约束 |
|------|------|------|------|------|
| Path | id | integer | 是 | ≥ 1，提交 ID |
| Body | grade | number | 是 | 0-100 |
| Body | feedback | string | 否 | ≤ 1000 字符 |

```
PUT /api/submissions/1/grade
Authorization: Bearer <token>
Content-Type: application/json

{
  "grade": 90,
  "feedback": "完成得很好"
}
```

### 成功响应 200

```
{
  "id": 1,
  "assignment_id": 1,
  "student_id": 2,
  "content": "这是我的作业提交内容",
  "status": "graded",
  "grade": 90,
  "feedback": "完成得很好",
  "submitted_at": "2026-12-23T14:00:00.000Z",
  "graded_at": "2026-12-23T16:00:00.000Z"
}
```

### 错误响应

| 状态码 | 错误码 | 触发场景 |
|--------|--------|----------|
| 400 | VALIDATION_ERROR | id 非法、grade 缺失、grade 不在 0-100 范围 |
| 401 | UNAUTHORIZED | 缺少 Token 或 Token 无效 |
| 403 | FORBIDDEN | 当前用户角色为 student（仅教师可评分） |
| 404 | NOT_FOUND | 指定 ID 的提交记录不存在 |

## 4.10 `POST /api/auth/register` — 用户注册（v1.1 新增）

| 项 | 内容 |
|----|------|
| 功能 | 新用户自助注册。学生直接注册成功；教师需在请求体提供正确的邀请码。注册成功即签发 JWT 并返回用户信息与 token |
| 认证 | 无需认证（公开接口） |
| Schema | registerSchema（见 5.7） |

### 请求 Body

| 字段 | 类型 | 必填 | 约束 | 说明 |
|------|------|------|------|------|
| username | string | 是 | 3-50 字符，全局唯一 | 登录用户名 |
| name | string | 是 | 1-50 字符 | 显示姓名 |
| password | string | 是 | 6-100 字符 | 明文密码（后端 bcrypt 哈希后入库，salt rounds = 10） |
| role | string | 是 | 枚举：student \| teacher | 注册角色 |
| invite_code | string | 教师必填 | ≤ 100 字符 | 教师注册邀请码，与后端环境变量 `TEACHER_INVITE_CODE` 比对；学生注册可省略 |

```
POST /api/auth/register
Content-Type: application/json

{
  "username": "student01",
  "name": "王同学",
  "password": "secret123",
  "role": "student"
}
```

教师注册示例：

```
POST /api/auth/register
Content-Type: application/json

{
  "username": "teacher02",
  "name": "李老师",
  "password": "secret123",
  "role": "teacher",
  "invite_code": "<教师邀请码>"
}
```

### 成功响应 201

```
{
  "id": 9,
  "username": "regdemo1226",
  "name": "注册演示",
  "role": "student",
  "created_at": "2026-12-26T11:39:06.943Z",
  "token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..."
}
```

注：响应结构与登录一致（`UserWithToken`），不包含 `password_hash`；前端注册成功后与登录一样保存 token 并跳转作业列表。

### 错误响应

| 状态码 | 错误码 | 触发场景 |
|--------|--------|----------|
| 400 | VALIDATION_ERROR | 必填字段缺失；username 不足 3 或超过 50 字符；password 不足 6 或超过 100 字符；role 不在枚举内；invite_code 超长 |
| 403 | FORBIDDEN | role 为 teacher 但 invite_code 缺失或错误（统一提示"教师注册需要正确的邀请码"） |
| 409 | CONFLICT | username 已被占用（提示"用户名已被占用"） |

## 4.11 `GET /api/dashboard/stats` — 数据概览（v1.3 新增）

| 项 | 内容 |
|----|------|
| 功能 | 按当前登录角色返回统计口径：公共的作业 / 提交统计；学生额外返回本人（`mine`）的提交与待办统计 |
| 认证 | 需登录（任意角色） |
| Schema | 无请求参数（无 Query / Body） |

```
GET /api/dashboard/stats
Authorization: Bearer <token>
```

### 成功响应 200（教师视角）

```
{
  "role": "teacher",
  "assignments": { "total": 30, "active": 30, "closed": 0, "draft": 0, "dueSoon": 24 },
  "submissions": { "total": 11, "pending": 5, "graded": 6, "averageGrade": 88 }
}
```

### 成功响应 200（学生视角，额外含 `mine`）

```
{
  "role": "student",
  "assignments": { "total": 30, "active": 30, "closed": 0, "draft": 0, "dueSoon": 24 },
  "submissions": { "total": 11, "pending": 5, "graded": 6, "averageGrade": 88 },
  "mine": { "submitted": 11, "pending": 5, "graded": 6, "averageGrade": 88, "todo": 19 }
}
```

字段口径：`dueSoon` 为进行中且 7 天内截止的作业数；`averageGrade` 为已批改提交的平均分（保留两位小数，无已批改记录时为 `null`）；`mine.submitted` 为学生提交过的作业数（按 assignment 去重），`mine.todo = max(0, assignments.total - mine.submitted)`。

### 错误响应

| 状态码 | 错误码 | 触发场景 |
|--------|--------|----------|
| 401 | UNAUTHORIZED | 缺少 Token 或 Token 无效 |

---

# 五、JSON Schema 定义

本章给出 8 份 JSON Schema 的完整定义，对应后端 `server/src/schemas/index.ts` 中的导出。Schema 基于 JSON Schema draft 标准，由 Fastify 内置的验证器在请求进入 Handler 前执行。验证失败时直接返回 400，不进入 Service 层。课程要求至少 2 份 Schema，本系统提供 8 份，覆盖 Params、Query 与所有写操作的 Body 验证。

## 5.1 登录 Schema（loginSchema）

用于 `POST /api/auth/login` 请求体验证。

```json
{
  "body": {
    "type": "object",
    "required": ["username", "password"],
    "properties": {
      "username": { "type": "string", "minLength": 1, "maxLength": 50 },
      "password": { "type": "string", "minLength": 1, "maxLength": 100 }
    }
  }
}
```

## 5.2 创建作业 Schema（createAssignmentSchema）

用于 `POST /api/assignments` 请求体验证。这是核心 Schema 之一，确保作业标题、描述、截止时间符合约束。

```json
{
  "body": {
    "type": "object",
    "required": ["title", "description", "deadline"],
    "properties": {
      "title": { "type": "string", "minLength": 1, "maxLength": 100 },
      "description": { "type": "string", "minLength": 1, "maxLength": 2000 },
      "deadline": { "type": "string", "format": "date-time" }
    }
  }
}
```

注：Schema 仅校验 deadline 的格式为 date-time，"截止时间须为未来"这一业务规则由 Service 层在 Handler 内补充校验，返回 400 VALIDATION_ERROR。

## 5.3 修改作业 Schema（updateAssignmentSchema）

用于 `PUT /api/assignments/:id` 请求体验证。所有字段可选，支持部分更新。

```json
{
  "body": {
    "type": "object",
    "properties": {
      "title": { "type": "string", "minLength": 1, "maxLength": 100 },
      "description": { "type": "string", "minLength": 1, "maxLength": 2000 },
      "deadline": { "type": "string", "format": "date-time" },
      "status": { "type": "string", "enum": ["draft", "active", "closed"] }
    }
  }
}
```

## 5.4 提交作业 Schema（createSubmissionSchema）

用于 `POST /api/assignments/:id/submissions` 请求体验证。这是核心 Schema 之一，约束提交内容长度。

```json
{
  "body": {
    "type": "object",
    "required": ["content"],
    "properties": {
      "content": { "type": "string", "minLength": 1, "maxLength": 5000 }
    }
  }
}
```

## 5.5 评分 Schema（gradeSubmissionSchema）

用于 `PUT /api/submissions/:id/grade` 请求体验证。grade 字段约束在 0-100 范围。

```json
{
  "body": {
    "type": "object",
    "required": ["grade"],
    "properties": {
      "grade": { "type": "number", "minimum": 0, "maximum": 100 },
      "feedback": { "type": "string", "maxLength": 1000 }
    }
  }
}
```

## 5.6 ID 参数 Schema（idParamSchema）

通用 Path 参数 Schema，用于所有含 `:id` 路径参数的接口，确保 id 为正整数。

```json
{
  "params": {
    "type": "object",
    "required": ["id"],
    "properties": {
      "id": { "type": "integer", "minimum": 1 }
    }
  }
}
```

## 5.7 注册 Schema（registerSchema，v1.1 新增）

用于 `POST /api/auth/register` 请求体验证。`invite_code` 不在 required 中，由 Service 层在 `role === 'teacher'` 时强制校验。

```json
{
  "body": {
    "type": "object",
    "required": ["username", "name", "password", "role"],
    "properties": {
      "username": { "type": "string", "minLength": 3, "maxLength": 50 },
      "name": { "type": "string", "minLength": 1, "maxLength": 50 },
      "password": { "type": "string", "minLength": 6, "maxLength": 100 },
      "role": { "type": "string", "enum": ["student", "teacher"] },
      "invite_code": { "type": "string", "maxLength": 100 }
    }
  }
}
```

## 5.8 作业列表 Query Schema（listAssignmentsQuerySchema，v1.2 新增，v1.3 扩展）

用于 `GET /api/assignments` 查询参数验证，补齐实践 7 的 Query Schema 维度。v1.3 起在 `status` 枚举之外新增 `keyword`（≤100 字符）、`sort`（4 种排序枚举）、`page`（≥1，默认 1）与 `pageSize`（1–50，默认 10）；`additionalProperties: false` 配合 Fastify 默认 Ajv `removeAdditional: true`，未知查询参数在验证阶段被剥离，不会传入 Service 层。

```json
{
  "querystring": {
    "type": "object",
    "properties": {
      "status": { "type": "string", "enum": ["draft", "active", "closed"] },
      "keyword": { "type": "string", "maxLength": 100 },
      "sort": { "type": "string", "enum": ["created_desc", "created_asc", "deadline_asc", "deadline_desc"], "default": "created_desc" },
      "page": { "type": "integer", "minimum": 1, "default": 1 },
      "pageSize": { "type": "integer", "minimum": 1, "maximum": 50, "default": 10 }
    },
    "additionalProperties": false
  }
}
```

实测：`GET /api/assignments?status=INVALID_STATUS` → `400 VALIDATION_ERROR`，`details[0].keyword = "enum"`；`page=0` 或 `sort=title_desc` → `400 VALIDATION_ERROR`；`GET /api/assignments?status=active` → `200` + `{ data, total, page: 1, pageSize: 10 }`。

---

# 六、状态码与错误码对照表

下表汇总全部接口可能返回的状态码、错误码及其在各接口中的分布，便于前端统一处理与测试覆盖。

| 状态码 | 错误码 | 登录 | 作业列表 | 作业详情 | 创建作业 | 修改作业 | 删除作业 | 提交作业 | 提交列表 | 评分 | 注册 |
|--------|--------|------|----------|----------|----------|----------|----------|----------|----------|------|------|
| 200 | — | ✓ | ✓ | ✓ |  | ✓ |  |  | ✓ | ✓ |  |
| 201 | — |  |  |  | ✓ |  |  | ✓ |  |  | ✓ |
| 204 | — |  |  |  |  |  | ✓ |  |  |  |  |
| 400 | VALIDATION_ERROR | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| 401 | UNAUTHORIZED | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |  |
| 403 | FORBIDDEN |  |  |  | ✓ | ✓ | ✓ | ✓ |  | ✓ | ✓ |
| 404 | NOT_FOUND |  |  | ✓ |  | ✓ | ✓ | ✓ | ✓ | ✓ |  |
| 409 | CONFLICT |  |  |  |  |  |  | ✓ |  |  | ✓ |
| 500 | INTERNAL_ERROR | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |

注：500 为兜底状态码，由全局错误处理器捕获未预期异常时返回，正常流程不应出现。所有接口理论上均可能返回 500。注册接口无 401（公开接口）、无 404；403 来自教师邀请码校验，409 来自用户名唯一性校验。

---

# 七、AI 使用与 Review 说明

依据课程"AI Allowed · Human Owned · Evidence Verified"原则，本节如实记录本契约文档及对应代码实现中 AI 工具的使用情况与人工 Review 内容。

## 7.1 AI 工具使用范围

| 环节 | 是否使用 AI | 具体用途 |
|------|-------------|----------|
| 接口清单设计 | 是 | AI 辅助梳理资源与 CRUD 映射，生成接口清单初稿 |
| Schema 字段约束 | 是 | AI 根据业务规则生成 minLength / maxLength / enum 等约束建议 |
| 错误场景枚举 | 是 | AI 辅助枚举每个接口的可能错误场景与对应状态码 |
| 文档排版 | 是 | AI 生成 HTML 与 Word 文档版式 |
| 注册接口初稿（v1.1） | 是 | AI 生成注册路由、registerSchema、错误分支与前端注册表单初稿 |
| 需求理解与系统设计 | 否 | 业务场景、角色权限模型、所有权校验逻辑由人工决策 |
| 安全责任 | 否 | 认证机制选型、密码哈希策略、权限校验位置、教师邀请码机制由人工确定并对提交负责 |

## 7.2 人工 Review 与修改

AI 生成的初稿经以下人工 Review 与修改后定稿：

- **权限校验位置**：AI 初稿将权限校验放在路由层（config.roles），人工 Review 后改为 Service 层强制校验——因为路由层校验可被绕过，Service 层才是业务规则的唯一真相来源，确保任何调用路径都受限。
- **错误响应统一性**：AI 初稿对不同错误返回不同格式，人工统一为 `{ error, message, details? }` 模型，确保前端可用一套逻辑解析所有错误。
- **截止时间双重校验**：Schema 层只校验 deadline 的格式（date-time），"须为未来时间"由 Service 层补充校验——因为 Schema 不便表达"大于当前时间"这种动态约束。
- **登录错误不区分用户名与密码**：AI 初稿对"用户不存在"和"密码错误"返回不同提示，人工统一为"用户名或密码错误"，避免用户名枚举攻击。
- **提交列表按角色过滤**：AI 初稿让学生能看到所有提交，人工 Review 后改为学生仅可见自己的提交，保障数据隔离。
- **重复提交与截止时间合并为 409**：AI 初稿对"已截止"返回 400，人工改为 409 CONFLICT，因其本质是状态冲突而非格式错误。
- **教师注册必须校验邀请码（v1.1）**：AI 初稿允许注册时自由选择 role，人工 Review 后要求 `role === 'teacher'` 必须携带与 `TEACHER_INVITE_CODE` 一致的 `invite_code`，否则 403——否则任何人都能自助注册成教师，绕过全部角色权限设计。邀请码从环境变量读取，不写死在代码里；代码内默认值仅用于本地教学演示，部署时须覆盖。
- **注册响应不回传 password_hash（v1.1）**：Service 层组装响应时只挑选 `id / username / name / role / created_at` 并附加 token，密码仅以 bcrypt 哈希入库；契约和测试都明确断言响应体不含 password_hash。
- **注册与登录共用 UserWithToken（v1.1）**：注册成功直接签发 JWT，字段结构与登录响应完全一致，前端可复用同一套会话写入与拦截器逻辑。
- **删除权限口径修正（v1.1）**：v1.0 文档写"教师只能删除自己创建的作业"，与现行代码（任意教师可删除，便于教学协作）不符；v1.1 按代码实际行为修订 2.3、4.6，并在前端加二次确认降低误删风险。

## 7.3 可解释性承诺

本契约涉及的认证（JWT 签发与校验）、授权（角色与所有权校验）、数据验证（Schema 与业务规则）均为安全相关核心逻辑，提交者能够完整解释每一处的设计依据与实现细节，并能在答辩现场修改与调试。具体可解释项包括但不限于：

- 为何选择 JWT 而非 Session（无状态、易扩展、前后端分离友好）；
- 为何权限校验在 Service 层而非路由层（防绕过、单一真相来源）；
- 为何密码用 bcrypt 哈希而非明文或 MD5（抗彩虹表、自适应计算成本）；
- 为何登录错误不区分用户名与密码（防用户名枚举）；
- 为何 Schema 与 Service 双重校验截止时间（格式与业务规则分层）；
- 为何教师注册需要邀请码（防止任意用户自助获取教师权限，邀请码走环境变量而非硬编码）；
- 为何注册响应不包含 password_hash（最小暴露面，哈希值也不应离开服务端）。