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
│   │   │   ├── auth.routes.ts        # POST /api/auth/login、POST /api/auth/register
│   │   │   ├── assignment.routes.ts  # GET/POST/PUT/DELETE /api/assignments
│   │   │   └── submission.routes.ts  # POST/GET submissions + PUT grade
│   │   ├── services/        # 业务逻辑层（权限检查、业务校验）
│   │   │   ├── auth.service.ts
│   │   │   ├── assignment.service.ts
│   │   │   └── submission.service.ts
│   │   ├── repositories/    # 统一 Repository 层（接口隔离 + SQLite/JSON 可切换）
│   │   │   ├── interfaces.ts             # 三个仓储接口 + RepositorySet 契约
│   │   │   ├── index.ts                  # 工厂：DB_DRIVER=sqlite(默认)|json
│   │   │   ├── database.ts               # SQLite 建表 / 参数化查询 / 事务 / JSON 迁移
│   │   │   ├── sqlite/                   # SQLite 实现（默认驱动）
│   │   │   └── json/                     # JSON 文件实现（可切换后端）
│   │   ├── mappers/
│   │   │   └── api.model.ts             # DB Row → API Model 白名单映射（剔除 password_hash）
│   │   ├── schemas/         # Fastify JSON Schema 验证（8 份，含 Params / Query / Body）
│   │   │   └── index.ts     # login / register / createAssignment / updateAssignment / createSubmission / gradeSubmission / idParam
│   │   ├── plugins/         # Fastify 插件
│   │   │   ├── auth.plugin.ts    # JWT 解析 + requireAuth 路由配置
│   │   │   ├── error.plugin.ts   # 统一 Error Model（400/401/403/404/409/500）
│   │   │   └── static.plugin.ts  # 生产模式：托管前端构建产物 + SPA 路由回退
│   │   └── utils/
│   │       └── errors.ts    # Errors 工厂：unauthorized / forbidden / notFound / validation / conflict
│   ├── test/
│   │   ├── assignment.test.ts  # inject 测试（作业接口：1 成功 + 2 失败场景，含 setup/teardown）
│   │   └── auth.test.ts        # inject 测试（注册接口：3 成功 + 3 失败场景，独立临时库）
│   ├── .env.example
│   ├── package.json
│   └── tsconfig.json
├── client/                  # Angular 前端
│   ├── src/
│   │   ├── index.html
│   │   ├── main.ts          # bootstrapApplication
│   │   ├── styles.css       # Tailwind 入口：@tailwind 三层 + @layer components（@apply）+ :root 变量
│   │   └── app/
│   │       ├── app.component.ts     # 根组件（navbar + router-outlet）
│   │       ├── app.config.ts        # provideRouter + provideHttpClient + 拦截器
│   │       ├── app.routes.ts        # 路由表（含 authGuard / teacherGuard）
│   │       ├── components/
│   │       │   ├── navbar/              # 顶部导航栏
│   │       │   ├── login/               # 登录页
│   │       │   ├── register/            # 注册页（角色选择 + 教师邀请码 + 分状态错误）
│   │       │   ├── assignment-list/     # 作业列表（signal + computed 过滤）
│   │       │   ├── assignment-card/     # 作业卡片（signal input）
│   │       │   ├── assignment-detail/   # 作业详情 + 学生提交 + 教师查看
│   │       │   ├── assignment-form/     # 发布作业表单（教师）
│   │       │   └── submission-list/     # 提交列表 + 评分（教师）
│   │       ├── services/
│   │       │   ├── auth.service.ts        # signal 状态管理 + localStorage
│   │       │   ├── assignment.service.ts  # 请求状态机 idle/loading/success/empty/error
│   │       │   └── submission.service.ts
│   │       ├── models/
│   │       │   └── index.ts              # 前端模型（与 shared/types.ts 对齐）
│   │       ├── utils/
│   │       │   └── form-error.util.ts    # 表单 400/409 错误映射
│   │       ├── guards/
│   │       │   ├── auth.guard.ts         # 登录守卫
│   │       │   └── teacher.guard.ts      # 教师角色守卫
│   │       └── interceptors/
│   │           └── auth.interceptor.ts   # 自动附加 JWT Bearer Token
│   ├── angular.json
│   ├── tailwind.config.js   # Tailwind 主题：设计令牌（颜色/阴影/圆角）+ 断点 tab 768 / desk 1024
│   ├── postcss.config.js    # PostCSS：tailwindcss + autoprefixer
│   ├── proxy.conf.json      # /api → http://localhost:3000
│   ├── package.json
│   └── tsconfig.json
└── package.json             # Workspace 根配置
```

## 文档与证据索引

| 文档 | 内容 |
|------|------|
| `docs/api-contract.md` | API Contract v1.2（10 个接口 / 8 份 Schema，含注册接口与 Query Schema） |
| `docs/backend-review.md` | 后端 Review 五维度自评清单（Contract / Validation / Architecture / Security / Evidence） |
| `docs/practice-01-network.md` | 实践 1：登录请求观察报告（五要素、原文、白话解释、DevTools 复现步骤） |
| `docs/practice-03-filter.md` | 实践 3：关键词过滤 Event → State → Render |
| `docs/practice-04-states.md` | 实践 4：loading / success / empty / error 四态与证据链 |
| `docs/practice-05-06-form.md` | 实践 5/6：组件拆分、路由、表单 400/409/403 错误处理 |
| `docs/practice-08-repository.md` | 实践 8：统一 Repository、SQLite、API Model 映射 |
| `docs/accessibility-review.md` | 第二章：三视口响应式与 WCAG 2.2 走查 |
| `docs/evidence/` | 各实践的截图与 JSON 证据（均由 `client/scripts/*-evidence.mjs` 用真实浏览器采集） |

## 技术栈

| 层级 | 技术 | 版本 |
|------|------|------|
| 前端 | Angular | 19+ |
| 样式 | Tailwind CSS（PostCSS + autoprefixer；语义组件类在 `@layer components` 用 `@apply` 实现） | 3.4 |
| 后端 | Fastify | 5.x |
| 运行时 | Node.js | ≥ 22.5（实测 22.23.2；推荐 24 LTS） |
| 语言 | TypeScript | 5.x |
| 数据持久化 | SQLite（`server/data/assignment.db`，Node 内置 `node:sqlite`） | - |
| 可切换后端 | `DB_DRIVER=json`（原 `server/data/*.json`） | - |
| 静态托管 | `@fastify/static`（生产模式单端口部署） | 11.x |

## 快速开始

### 环境要求

- Node.js >= 22.5（`node:sqlite` 所需；推荐 24 LTS）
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

开发模式访问 **http://localhost:4200**（前端 dev server，`/api` 由 `proxy.conf.json` 代理到 3000）。

### 生产模式（单端口，演示/答辩用）

```bash
npm start     # 等价于 npm run build + 启动后端
# 浏览器访问 http://localhost:3000
```

构建产物 `client/dist/client/browser` 由 Fastify 经 `@fastify/static` 一并托管：`/api/*`、`/health` 保持 JSON（未匹配的接口返回 JSON 404），其余路径回退到 `index.html` 交给 Angular Router，所以刷新 `/assignments/12` 这类深层路由不会 404。已构建过、只想重启服务时用 `npm run serve`。

### 环境变量

复制 `server/.env.example` 为 `server/.env` 后按需修改；后端启动时（`src/index.ts`）会用 `process.loadEnvFile` 读取该文件，修改后重启进程生效（开发模式 `tsx watch` 会自动重启）。

### 默认测试账号

| 角色 | 用户名 | 密码 |
|------|--------|------|
| 教师 | teacher | 123456 |
| 学生 | student | 123456 |

除内置账号外，也可在 `/register` 页自助注册：学生可直接注册并自动登录；教师注册需在 `server/.env` 中配置 `TEACHER_INVITE_CODE`（默认 `TEACHER-2026`）并在表单填入同样的邀请码，避免任意用户自助获得教师权限。

## API 概览

| Method | URI | 权限 | 功能 |
|--------|-----|------|------|
| POST | /api/auth/login | 无需认证 | 登录 |
| POST | /api/auth/register | 无需认证 | 注册（学生直接注册；教师需邀请码） |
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
| 实践 1 | Git 仓库 + DevTools 请求观察 | ✅ 仓库已初始化并小步提交；请求观察报告见 `docs/practice-01-network.md`（记录 `docs/evidence/practice-01-network.json`） |
| 第二章 | 响应式页面 + 可访问性 | ✅ 三视口响应式 + WCAG 2.2 基线与证据，见 `docs/accessibility-review.md` |
| 实践 3 | 关键词过滤（signal + computed）+ 结果计数 + 无结果提示 | ✅ assignment-list 组件，流程说明见 `docs/practice-03-filter.md` |
| 实践 4 | 异步加载 + 四种 UI 状态 | ✅ loading/error/success/empty 四态 + 三态截图与证据链，见 `docs/practice-04-states.md` |
| 实践 5 | Component + Signal 拆分 | ✅ 8 个独立组件（含 AssignmentCard），说明见 `docs/practice-05-06-form.md` |
| 实践 6 | Router + Service + Form（201/400/409） | ✅ 路由 + 3 个 Service + 表单分状态错误处理，列表空状态用 `@for … @empty`，证据见 `docs/practice-05-06-form.md` |
| 实践 7 | Fastify REST API + Schema + inject 测试 | ✅ 10 个接口 + 8 份 Schema（Params/Query/Body）+ 11 个 inject 用例（`node --test` 共 15 项，含 4 项 setup/teardown） |
| 实践 8 | 统一 Repository + SQLite + 前后端集成 | ✅ 接口隔离 + SQLite 适配器 + Map to API Model，见 `docs/practice-08-repository.md` |
| 扩展 | 自助注册（角色选择 + 邀请码 + 400/409/403 分状态提示） | ✅ `/register` + 6 个 inject 用例，证据见 `docs/evidence/register-error-403.png` |

**账号注册**：`/register` 页支持自助注册，表单按角色切换字段（教师才显示邀请码），字段级校验在提交时给出提示；服务端错误按状态码分别呈现——400 参数不合法、409 用户名已被占用、403 邀请码错误，并附带错误码与可操作建议。注册成功后直接写入 JWT 会话并跳转作业列表。教师邀请码由 `TEACHER_INVITE_CODE` 控制，密码统一 bcrypt 哈希入库，任何响应都不返回 `password_hash`。

**教师删除作业**：所有教师均可在作业详情页看到「删除作业」按钮（不限创建者），点击后弹出二次确认对话框（提示不可恢复并级联删除学生提交与评分）；取消不产生任何变更，确认后调用 `DELETE /api/assignments/:id` 并返回作业列表。证据见 `docs/evidence/delete-walkthrough.json`。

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
- **Repository**：纯数据访问，通过统一接口隔离持久化细节，默认 SQLite（`DB_DRIVER=json` 可切回 JSON），输出经 `mappers/api.model.ts` 映射为 API Model

**前端状态管理（Signal + Computed）：**

- `AuthService`：`currentUser` signal → `isLoggedIn` / `isTeacher` / `isStudent` computed
- `AssignmentService`：请求状态机 signal（`idle / loading / success / empty / error`），空列表进入 `empty` 而不是伪装成 `success`
- 组件使用 `@switch` 控制流渲染加载 / 错误 / 空 / 正常四种界面；列表用 `@for … @empty` 呈现「有数据但筛选无结果」

## 运行测试

```bash
# 后端 inject 测试（node --test 共 15 项 = 11 个真实用例 + 4 个 setup/teardown；满足实践 7 要求：1 成功 + 2 失败场景）
cd server
npm test

# 测试覆盖（9 个真实用例）：
# 作业接口（server/test/assignment.test.ts）：
# ✅ 教师登录后创建作业 → 201
# ❌ 未登录创建作业 → 401 UNAUTHORIZED
# ❌ 学生创建作业 → 403 FORBIDDEN
#
# 注册接口（server/test/auth.test.ts，使用 DB_FILE 指向临时库，不污染开发数据）：
# ✅ 学生注册 → 201 + token，响应不含 password_hash
# ✅ 新注册账号可直接登录
# ✅ 教师凭正确邀请码注册 → 201
# ❌ 重复用户名 → 409 CONFLICT
# ❌ 教师邀请码错误 → 403 FORBIDDEN
# ❌ 密码过短 → 400 VALIDATION_ERROR

# 持久化重启验证（创建数据 → tsx watch 重启 → 恢复校验）
# 脚本是 bash（Git Bash / WSL 中运行）；Windows 的 cmd / PowerShell 直接跑 npm run test:persistence 会找不到 bash
npm run test:persistence

# 三视口 + 键盘走查证据生成（需已启动 npm run dev）
node client/scripts/visual-evidence.mjs
# 产物见 docs/evidence/，说明见 docs/accessibility-review.md

# 实践 3 过滤器 Event -> State -> Render 证据生成
node client/scripts/filter-evidence.mjs
# 产物见 docs/evidence/filter-walkthrough.json，说明见 docs/practice-03-filter.md

# 实践 6 表单 400/409 错误处理证据生成
node client/scripts/form-error-evidence.mjs
# 产物见 docs/evidence/form-error-*.png，说明见 docs/practice-05-06-form.md

# 实践 4 四态（loading / success / empty / error）+ 筛选无结果证据生成（Edge 无头 + CDP 拦截 GET /api/assignments）
node client/scripts/state-evidence.mjs
# 产物见 docs/evidence/state-*.png、state-walkthrough.json，说明见 docs/practice-04-states.md

# 实践 1 登录请求抓取（真实浏览器输入 → CDP Network 记录 /api/* 请求，密码与 token 脱敏）
node client/scripts/network-evidence.mjs
# 产物见 docs/evidence/practice-01-network.json，说明见 docs/practice-01-network.md

# 实践 8 统一 Repository / SQLite / Map to API Model 证据生成
node server/scripts/repository-evidence.mjs
# 产物见 docs/evidence/repository-walkthrough.json，说明见 docs/practice-08-repository.md

# 教师删除作业流程证据生成（详情页二次确认 + 取消 + 确认删除）
node client/scripts/delete-evidence.mjs
# 产物见 docs/evidence/delete-confirm.png、delete-walkthrough.json
```

## 开发纪律

- **小步提交**：完成一个小功能就 commit 一次
- **commit message**：说明做了什么（如"完成作业列表 API"）
- **禁止提交**：node_modules、.env、密码/Token
- **AI 使用**：README 中说明 AI 用于哪些部分，人工 Review 了什么

## AI 使用说明

- 本次作业是否使用 AI：使用
- 主要用于：项目脚手架生成、初始类型定义、测试用例初稿、可访问性与响应式修复建议、证据采集脚本初版
- 人工 Review 与修改：
  - 逐条核对 API Contract（v1.2：10 个接口 / 8 份 Schema，入库版本见 `docs/api-contract.md`）、权限模型（角色 + 所有权；修改仅创建者、删除所有教师均可）、错误模型与安全边界（教师注册邀请码、响应不含 password_hash），修正认证钩子与错误处理作用域
  - 按第二章四类问题清单（Structure / Layout / Accessibility / Maintainability）审查页面，调整对比度色值、断点策略与焦点样式，而非直接套用 AI 给出的样式
  - 用真实浏览器采集三视口截图与键盘 Tab 路径（`docs/evidence/`），核对结果与修复说明一致后才提交
  - 设计统一 Repository 接口与 SQLite 参数化查询/事务，审查 JSON→SQLite 数据迁移与 `sqlite_sequence` 同步，确认 `password_hash` 不随任何 API 响应返回
- 所有提交均为小步提交，可通过 `git log` 查看每步改动；最终理解、验证与提交责任由本人承担（AI Allowed · Human Owned · Evidence Verified）
