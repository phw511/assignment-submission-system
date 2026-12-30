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
│   │   │   ├── submission.routes.ts  # POST/GET submissions + PUT grade
│   │   │   └── dashboard.routes.ts   # GET /api/dashboard/stats（数据概览）
│   │   ├── services/        # 业务逻辑层（权限检查、业务校验）
│   │   │   ├── auth.service.ts
│   │   │   ├── assignment.service.ts   # 分页 / 排序 / 关键词查询
│   │   │   ├── submission.service.ts
│   │   │   └── dashboard.service.ts    # 按角色汇总统计口径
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
│   │   ├── assignment.test.ts  # inject 测试（作业接口：创建/分页/排序/关键词/校验失败）
│   │   ├── dashboard.test.ts   # inject 测试（数据概览：教师 / 学生 / 401）
│   │   └── auth.test.ts        # inject 测试（注册接口，独立临时库）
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
│   │       │   ├── dashboard/           # 数据概览（统计卡片：教师 / 学生不同口径）
│   │       │   ├── assignment-list/     # 作业列表（四态 + 防抖检索 + 排序 + 分页）
│   │       │   ├── assignment-card/     # 作业卡片（signal input）
│   │       │   ├── assignment-detail/   # 作业详情 + 学生提交 + 教师查看
│   │       │   ├── assignment-form/     # 发布作业表单（教师）
│   │       │   └── submission-list/     # 提交列表 + 评分（教师）
│   │       ├── services/
│   │       │   ├── auth.service.ts        # signal 状态管理 + localStorage
│   │       │   ├── assignment.service.ts  # 请求状态机 + 分页/排序/关键词状态（totalPages computed）
│   │       │   ├── submission.service.ts
│   │       │   └── dashboard.service.ts   # 数据概览加载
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
| `docs/api-contract.md` | API Contract v1.3（11 个接口 / 8 份 Schema，含注册接口、列表分页排序查询与数据概览） |
| `docs/backend-review.md` | 后端 Review 五维度自评清单（Contract / Validation / Architecture / Security / Evidence） |
| `docs/practice-01-network.md` | 实践 1：登录请求观察报告（五要素、原文、白话解释、DevTools 复现步骤） |
| `docs/practice-03-filter.md` | 实践 3：关键词过滤 Event → State → Render |
| `docs/practice-04-states.md` | 实践 4：loading / success / empty / error 四态与证据链 |
| `docs/practice-05-06-form.md` | 实践 5/6：组件拆分、路由、表单 400/409/403 错误处理 |
| `docs/practice-08-repository.md` | 实践 8：统一 Repository、SQLite、API Model 映射 |
| `docs/accessibility-review.md` | 第二章：三视口响应式与 WCAG 2.2 走查 |
| `docs/evidence/` | 各实践的截图与 JSON 证据（均由 `client/scripts/*-evidence.mjs` 用真实浏览器采集） |
| `CONTRIBUTING.md` | 开发与协作规范：分支、提交格式（含「验证」行）、检查清单、评审要求 |
| `CHANGES.md` | 版本变更记录（v1.0.0 → 未发布），按新增 / 修复 / 变更 / 验证归类 |
| `AGENT.md` | 给 AI 编码代理的项目约定：命令、分层、硬规则、测试隔离与证据脚本注意事项 |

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

### 容器化运行

```bash
docker compose up --build        # 构建镜像并启动，浏览器访问 http://localhost:3000
# 或
docker build -t assignment-submission-system .
docker run -d -p 3000:3000 -v asb-data:/app/server/data \
  -e JWT_SECRET=change-me -e TEACHER_INVITE_CODE=TEACHER-2026 assignment-submission-system
```

镜像基于 `node:24-bookworm-slim`，单阶段完成 `npm ci` → `npm run build` → `node server/dist/index.js`；SQLite 数据目录 `/app/server/data` 以卷挂载持久化。`JWT_SECRET` 与 `TEACHER_INVITE_CODE` 请在生产部署时替换为强随机值。

### 持续集成

`.github/workflows/ci.yml` 在每次推送到 `master` 与 Pull Request 时执行：`npm ci` → 后端 `tsc --noEmit` → `npm run test:server`（42 项，测试自隔离临时库）→ `npm run build`（shared / server / client）。本地复现同样三步命令即可。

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
| GET | /api/assignments | 已登录 | 作业列表（分页 / 排序 / 关键词，返回 `{ data, total, page, pageSize }`） |
| GET | /api/assignments/:id | 已登录 | 作业详情 |
| POST | /api/assignments | 教师 | 创建作业 |
| PUT | /api/assignments/:id | 教师 | 修改作业 |
| DELETE | /api/assignments/:id | 教师 | 删除作业 |
| POST | /api/assignments/:id/submissions | 学生 | 提交作业 |
| GET | /api/assignments/:id/submissions | 已登录 | 提交列表 |
| PUT | /api/submissions/:id/grade | 教师 | 评分 |
| GET | /api/dashboard/stats | 已登录 | 数据概览（按角色返回作业 / 提交 / 个人统计） |

## 功能清单（对齐课程实践任务）

| 实践 | 对应功能 | 完成状态 |
|------|----------|----------|
| 实践 1 | Git 仓库 + DevTools 请求观察 | ✅ 仓库已初始化并小步提交；请求观察报告见 `docs/practice-01-network.md`（记录 `docs/evidence/practice-01-network.json`） |
| 第二章 | 响应式页面 + 可访问性 | ✅ 三视口响应式 + WCAG 2.2 基线与证据，见 `docs/accessibility-review.md` |
| 实践 3 | 关键词过滤 + 结果计数 + 无结果提示 | ✅ 输入防抖 250ms → 服务端 `keyword` 检索 → `@for … @empty`，流程说明见 `docs/practice-03-filter.md` |
| 实践 4 | 异步加载 + 四种 UI 状态 | ✅ loading/error/success/empty 四态 + 三态截图与证据链，见 `docs/practice-04-states.md` |
| 实践 5 | Component + Signal 拆分 | ✅ 9 个独立组件（含 AssignmentCard 与 Dashboard），说明见 `docs/practice-05-06-form.md` |
| 实践 6 | Router + Service + Form（201/400/409） | ✅ 路由 + 4 个 Service + 表单分状态错误处理，列表空状态用 `@for … @empty`，证据见 `docs/practice-05-06-form.md` |
| 实践 7 | Fastify REST API + Schema + inject 测试 | ✅ 11 个接口 + 8 份 Schema（Params/Query/Body）+ 32 个真实用例（`node --test` 共 42 项，含 10 项 setup/teardown；inject 与仓储双驱动测试各自使用临时库） |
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
- `AssignmentService`：请求状态机 signal（`idle / loading / success / empty / error`），空列表进入 `empty` 而不是伪装成 `success`；分页/排序/关键词状态 + `totalPages` computed
- `DashboardService`：数据概览状态；`DashboardComponent` 用 `computed` 把统计对象派生为 4 张卡片（教师 / 学生不同口径）
- 组件使用 `@switch` 控制流渲染加载 / 错误 / 空 / 正常四种界面；列表用 `@for … @empty` 呈现「关键词无命中」

## 运行测试

```bash
# 后端测试（node --test 共 42 项 = 32 个真实用例 + 10 个 setup/teardown）
# 直接跑即可：每个测试文件都在系统临时目录自建 SQLite 库（DB_FILE）与空 JSON 目录（DATA_DIR），
# 相互隔离、并行安全，不会改动或污染开发库 server/data/assignment.db
cd server
npm test

# 测试覆盖（32 个真实用例）：
# 作业接口（server/test/assignment.test.ts）：
# ✅ 教师登录后创建作业 → 201
# ❌ 未登录创建作业 → 401 UNAUTHORIZED
# ❌ 学生创建作业 → 403 FORBIDDEN
# ❌ 非法 status 查询参数 → 400 VALIDATION_ERROR
# ✅ 合法 status 查询 → 200 + 分页结构（page=1 / pageSize=10）
# ✅ 分页：pageSize=5 时第 2 页与第 1 页不重复、total 不变
# ✅ 排序：sort=deadline_asc 截止时间升序
# ✅ 关键词：只返回标题或描述命中的作业；无命中 total=0
# ❌ page=0 或非法 sort → 400 VALIDATION_ERROR
#
# 数据概览（server/test/dashboard.test.ts）：
# ✅ 教师视角：作业 / 提交统计（total = pending + graded），不返回 mine
# ✅ 学生视角：额外返回 mine（submitted + todo = total）
# ❌ 未登录 → 401 UNAUTHORIZED
#
# 注册接口（server/test/auth.test.ts）：
# ✅ 学生注册 → 201 + token，响应不含 password_hash
# ✅ 新注册账号可直接登录
# ✅ 教师凭正确邀请码注册 → 201
# ❌ 重复用户名 → 409 CONFLICT
# ❌ 教师邀请码错误 → 403 FORBIDDEN
# ❌ 密码过短 → 400 VALIDATION_ERROR
#
# 提交与评分接口（server/test/submission.test.ts）：
# ✅ 学生提交作业 → 201（pending、未评分）
# ❌ 同一学生重复提交 → 409 CONFLICT
# ❌ 教师提交作业 → 403 FORBIDDEN
# ❌ 提交到不存在的作业 → 404 NOT_FOUND
# ❌ 作业已截止后提交 → 409 CONFLICT
# ❌ 提交内容为空 → 400 VALIDATION_ERROR
# ❌ 未登录提交 → 401 UNAUTHORIZED
# ✅ 提交列表：学生只能看到自己的、教师看到全部
# ❌ 查询不存在作业的提交列表 → 404 NOT_FOUND
# ❌ 学生调用评分 → 403 FORBIDDEN
# ✅ 教师评分 → 200（graded + 评语 + graded_at）
# ❌ 评分越界（150）→ 400 VALIDATION_ERROR
# ❌ 给不存在的提交评分 → 404 NOT_FOUND
#
# 仓储双驱动一致性（server/test/repository.test.ts）：
# ✅ SQLite 驱动：分页不重复 / 排序 / 关键词 % _ 转义 / 状态筛选 / 作业计数 / 提交统计与平均分舍入
# ✅ JSON 驱动：同一夹具快照与 SQLite 完全一致（deepEqual）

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

# 数据概览（教师 / 学生视角统计卡片 + GET /api/dashboard/stats 核对）
node client/scripts/dashboard-evidence.mjs
# 产物见 docs/evidence/dashboard-teacher.png、dashboard-student.png、dashboard-walkthrough.json

# 分页与排序（翻页、上一页、排序切换与接口返回核对）
node client/scripts/pagination-evidence.mjs
# 产物见 docs/evidence/pagination-result.png、pagination-walkthrough.json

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
  - 逐条核对 API Contract（v1.3：11 个接口 / 8 份 Schema，入库版本见 `docs/api-contract.md`）、权限模型（角色 + 所有权；修改仅创建者、删除所有教师均可）、错误模型与安全边界（教师注册邀请码、响应不含 password_hash），修正认证钩子与错误处理作用域；分页 / 排序 / 关键词与数据概览的接口口径由人工确定并用 inject 测试与真实浏览器脚本回归
  - 按第二章四类问题清单（Structure / Layout / Accessibility / Maintainability）审查页面，调整对比度色值、断点策略与焦点样式，而非直接套用 AI 给出的样式
  - 用真实浏览器采集三视口截图与键盘 Tab 路径（`docs/evidence/`），核对结果与修复说明一致后才提交
  - 设计统一 Repository 接口与 SQLite 参数化查询/事务，审查 JSON→SQLite 数据迁移与 `sqlite_sequence` 同步，确认 `password_hash` 不随任何 API 响应返回
- 所有提交均为小步提交，可通过 `git log` 查看每步改动；最终理解、验证与提交责任由本人承担（AI Allowed · Human Owned · Evidence Verified）
