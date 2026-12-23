# 作业提交系统 (Assignment Submission System)

《Web 应用技术》课程大作业项目 — 一个完整的作业提交与评分系统。

## 项目结构

```
assignment-submission-system/
├── shared/                  # 前后端共享类型定义（API Contract）
│   ├── types.ts             # User / Assignment / Submission 等接口与 DTO
│   └── package.json
├── server/                  # Fastify 后端（REST API）
│   ├── src/
│   │   ├── server.ts        # 应用入口：Fastify 实例 + 插件注册 + 路由挂载
│   │   ├── types.ts         # AuthUser / RouteConfig 类型声明
│   │   ├── routes/          # 路由层（Contract 对齐）
│   │   │   ├── auth.routes.ts        # POST /api/auth/login
│   │   │   ├── assignment.routes.ts  # GET/POST/PUT/DELETE /api/assignments
│   │   │   └── submission.routes.ts  # POST/GET submissions + PUT grade
│   │   ├── services/        # 业务逻辑层（权限检查、业务校验）
│   │   │   ├── auth.service.ts
│   │   │   ├── assignment.service.ts
│   │   │   └── submission.service.ts
│   │   ├── repositories/    # 数据访问层（内存实现，实践 8 替换为 SQLite）
│   │   │   ├── user.repository.ts        # 含 seed 测试账号 + bcrypt
│   │   │   ├── assignment.repository.ts
│   │   │   └── submission.repository.ts
│   │   ├── schemas/         # Fastify JSON Schema 验证
│   │   │   └── index.ts     # createAssignment / updateAssignment / submission / grade / idParam
│   │   ├── plugins/         # Fastify 插件
│   │   │   ├── auth.plugin.ts    # JWT 解析 + requireAuth 路由配置
│   │   │   └── error.plugin.ts   # 统一 Error Model（400/401/403/404/409/500）
│   │   └── utils/
│   │       └── errors.ts    # Errors 工厂：unauthorized / forbidden / notFound / validation / conflict
│   ├── test/
│   │   └── assignment.test.ts  # inject 测试（1 成功 + 2 失败场景）
│   ├── .env.example
│   ├── package.json
│   └── tsconfig.json
├── client/                  # Angular 前端
│   ├── src/
│   │   ├── index.html
│   │   ├── main.ts          # bootstrapApplication
│   │   ├── styles.css       # 全局样式 + CSS 变量
│   │   └── app/
│   │       ├── app.component.ts     # 根组件（navbar + router-outlet）
│   │       ├── app.config.ts        # provideRouter + provideHttpClient + 拦截器
│   │       ├── app.routes.ts        # 路由表（含 authGuard / teacherGuard）
│   │       ├── components/
│   │       │   ├── navbar/              # 顶部导航栏
│   │       │   ├── login/               # 登录页
│   │       │   ├── assignment-list/     # 作业列表（signal + computed 过滤）
│   │       │   ├── assignment-detail/   # 作业详情 + 学生提交 + 教师查看
│   │       │   ├── assignment-form/     # 发布作业表单（教师）
│   │       │   └── submission-list/     # 提交列表 + 评分（教师）
│   │       ├── services/
│   │       │   ├── auth.service.ts        # signal 状态管理 + localStorage
│   │       │   ├── assignment.service.ts  # 四种请求状态
│   │       │   └── submission.service.ts
│   │       ├── models/
│   │       │   └── index.ts              # 前端模型（与 shared/types.ts 对齐）
│   │       ├── guards/
│   │       │   ├── auth.guard.ts         # 登录守卫
│   │       │   └── teacher.guard.ts      # 教师角色守卫
│   │       └── interceptors/
│   │           └── auth.interceptor.ts   # 自动附加 JWT Bearer Token
│   ├── angular.json
│   ├── proxy.conf.json      # /api → http://localhost:3000
│   ├── package.json
│   └── tsconfig.json
└── package.json             # Workspace 根配置
```

## 技术栈

| 层级 | 技术 | 版本 |
|------|------|------|
| 前端 | Angular | 19+ |
| 后端 | Fastify | 5.x |
| 运行时 | Node.js | 24 LTS |
| 语言 | TypeScript | 5.x |
| 数据库 | SQLite（开发期） | - |

## 快速开始

### 环境要求

- Node.js >= 20（推荐 24 LTS）
- npm >= 10

### 安装与运行

```bash
# 安装所有依赖
npm install

# 同时启动前后端开发服务器
npm run dev

# 或分别启动
npm run dev:server   # 后端 http://localhost:3000
npm run dev:client   # 前端 http://localhost:4200
```

### 默认测试账号

| 角色 | 用户名 | 密码 |
|------|--------|------|
| 教师 | teacher | 123456 |
| 学生 | student | 123456 |

## API 概览

| Method | URI | 权限 | 功能 |
|--------|-----|------|------|
| POST | /api/auth/login | 无需认证 | 登录 |
| GET | /api/assignments | 已登录 | 作业列表 |
| GET | /api/assignments/:id | 已登录 | 作业详情 |
| POST | /api/assignments | 教师 | 创建作业 |
| PUT | /api/assignments/:id | 教师 | 修改作业 |
| DELETE | /api/assignments/:id | 教师 | 删除作业 |
| POST | /api/assignments/:id/submissions | 学生 | 提交作业 |
| GET | /api/assignments/:id/submissions | 已登录 | 提交列表 |
| PUT | /api/submissions/:id/grade | 教师 | 评分 |

## 功能清单（对齐课程实践任务）

| 实践 | 对应功能 | 完成状态 |
|------|----------|----------|
| 实践 1 | Git 仓库 + DevTools 请求观察 | ✅ 仓库已初始化，API 可观察 |
| 第二章 | 响应式页面 + 可访问性 | ✅ 语义化 HTML + 键盘可操作 |
| 实践 3 | 关键词过滤（signal + computed） | ✅ assignment-list 组件 |
| 实践 4 | 异步加载 + 四种 UI 状态 | ✅ loading/error/success/empty |
| 实践 5 | Component + Signal 拆分 | ✅ 6 个独立组件 |
| 实践 6 | Router + Service + Form | ✅ 路由 + 3 个 Service + 表单 |
| 实践 7 | Fastify REST API + Schema + inject 测试 | ✅ 9 个接口 + 5 份 Schema + 测试 |
| 实践 8 | Repository 模式 + 前后端集成 | ✅ 三层架构（内存仓储，可替换 SQLite） |

## 架构说明

**后端三层架构（Route → Service → Repository）：**

```
Request → Route（Schema 验证 + Auth 插件）
       → Service（权限检查 + 业务校验）
       → Repository（数据访问）
       → Response（统一 Error Model）
```

- **Route**：只做参数解析和响应状态码设置，不含业务逻辑
- **Service**：权限检查（角色 + 所有权）、业务校验（截止时间、重复提交等）
- **Repository**：纯数据访问，当前内存实现，实践 8 替换为 SQLite

**前端状态管理（Signal + Computed）：**

- `AuthService`：`currentUser` signal → `isLoggedIn` / `isTeacher` / `isStudent` computed
- `AssignmentService`：四种请求状态（idle/loading/success/error）signal
- 组件使用 `@switch` 控制流渲染四种 UI 状态

## 运行测试

```bash
# 后端 inject 测试（满足实践 7 要求：1 成功 + 2 失败场景）
cd server
npm test

# 测试覆盖：
# ✅ 教师登录后创建作业 → 201
# ❌ 未登录创建作业 → 401 UNAUTHORIZED
# ❌ 学生创建作业 → 403 FORBIDDEN
```

## 开发纪律

- **小步提交**：完成一个小功能就 commit 一次
- **commit message**：说明做了什么（如"完成作业列表 API"）
- **禁止提交**：node_modules、.env、密码/Token
- **AI 使用**：README 中说明 AI 用于哪些部分，人工 Review 了什么

## AI 使用说明

- 本次作业是否使用 AI：使用
- 主要用于：项目脚手架生成、初始类型定义、测试用例初稿
- 人工确认内容：API 设计、权限模型、业务逻辑、安全边界均由本人审查确认
