# AGENT.md

本文件面向在本仓库中工作的 AI 编码代理（Claude Code / Codex / Cursor 等），说明项目结构、命令、约定与易错点。修改前请先读完本文件与 `README.md`。

## 项目是什么

《Web 应用技术》课程大作业「作业提交系统」：教师发布/修改/删除作业、查看并批改学生提交；学生浏览作业、提交作业、查看评分。单人独立完成，作者蒲黄伟（学号 20241120329），仓库中所有提交的作者信息必须保持为 `蒲黄伟 20241120329 <275858025+phw511@users.noreply.github.com>`。

## 技术栈

- 前端：Angular 19（standalone components + signals + 控制流 `@if/@switch/@for`）、Tailwind CSS 3.4、TypeScript 5.6
- 后端：Fastify 5 + TypeScript 5.7、`@fastify/jwt`、`@fastify/static`、bcryptjs、AJV（Fastify JSON Schema）
- 数据：Node 内置 `node:sqlite`（默认驱动，需 Node ≥ 22.5）；可用 `DB_DRIVER=json` 切换为 JSON 文件驱动
- 包管理：npm workspaces（`shared` / `server` / `client`）

## 常用命令

在仓库根目录执行：

| 目的 | 命令 |
| --- | --- |
| 安装依赖 | `npm install` |
| 同时启动后端 3000 + 前端 4200（开发） | `npm run dev`（浏览器访问 http://localhost:4200 ） |
| 只启动后端 / 前端 | `npm run dev:server` / `npm run dev:client` |
| 类型检查（后端） | `cd server && npx tsc --noEmit` |
| 构建 shared / server / client | `npm run build:shared` / `npm run build:server` / `npm run build:client` |
| 生产模式单端口 3000 | `npm start`（构建后启动）或 `npm run serve`（不重新构建） |
| 后端测试 | `npm run test:server`（42 项 = 32 个真实用例 + 10 个 setup/teardown；测试自隔离临时库） |
| 持久化重启验证 | `npm run test:persistence`（bash 脚本） |
| 仓储 / 映射证据 | `node server/scripts/repository-evidence.mjs`（18/18） |
| 容器构建与启动 | `docker compose up --build`（或 `docker build -t assignment-submission-system .`） |

## 目录与分层

```
shared/types.ts                 前后端共享类型（API Contract 的 TypeScript 表达，改接口先改这里）
server/src/
  server.ts                     入口：插件注册 + 路由挂载（dashboardRoutes 挂在 /api 前缀下）
  routes/                       路由层：只做 Schema 绑定与调用 Service，不写业务判断
  services/                     业务层：权限、状态、截止时间、重复提交、分数范围、分页口径
  repositories/                 仓储层：interfaces.ts 定义接口；sqlite/ 与 json/ 两套实现必须语义一致
  mappers/api.model.ts          数据库行 → API Model 白名单映射（永不返回 password_hash）
  schemas/index.ts              8 份 JSON Schema（Body / Params / Query）
  plugins/                      auth / error / static 插件
client/src/app/
  components/                   9 个独立组件（navbar / login / register / dashboard / assignment-list / assignment-card / assignment-detail / assignment-form / submission-list）
  services/                     4 个 Service（auth / assignment / submission / dashboard），全部 providedIn: 'root'
  models/index.ts               与 shared/types.ts 一一对应
docs/                           契约、Review、实践报告与 evidence/ 证据目录
```

调用链固定为：`route → service → repository → mapper`。路由不直接访问数据库，组件不直接 `HttpClient`，一律经 Service。

## 必须遵守的约定

1. **先改契约再改代码**：接口路径、参数、字段、错误码变更时，同步更新 `docs/api-contract.md`（当前 v1.3）、`shared/types.ts`、`server/src/schemas/index.ts`、`client/src/app/models/index.ts`。
2. **错误模型统一**：错误响应体为 `{ error: { code, message } }`（400 VALIDATION_ERROR / 401 UNAUTHORIZED / 403 FORBIDDEN / 404 NOT_FOUND / 409 CONFLICT / 500 INTERNAL_ERROR），前端由 `utils/form-error.util.ts` 映射为中文提示。
3. **列表接口返回分页结构** `{ data, total, page, pageSize }`，`page ≥ 1`（默认 1），`pageSize` 1–50（默认 10），`sort` 只允许 `created_desc | created_asc | deadline_asc | deadline_desc`。
4. **SQL 全部参数化**：值一律 `?` 绑定；`ORDER BY` 只能来自白名单映射；关键词 `LIKE` 必须 `ESCAPE '\'` 并转义 `%` `_` `\`。
5. **双驱动同步**：新增或修改仓储方法时，`sqlite/` 与 `json/` 两个实现都要改，并保持默认排序、计数、平均分（两位小数）口径一致。
6. **不泄露敏感字段**：任何响应不得包含 `password_hash`；日志中密码、令牌、Authorization 头输出 `[REDACTED]`。
7. **权限口径**：学生只能看自己的提交；修改作业仅创建者；删除作业所有教师均可；评分仅教师；截止后或重复提交返回 409。
8. **前端状态**：状态放 Service 的 signal，派生值用 `computed`，不要另建可变数组。`AssignmentService` 状态机为 `idle | loading | success | empty | error`；带关键词且 `total = 0` 时保持 `success`，由 `@for … @empty` 显示「未找到匹配的作业」。并发请求用递增 `requestSeq` 丢弃过期响应。
9. **Tailwind 类名必须字面量完整出现**：禁止 `'stat-value-' + tone` 这类拼接，否则会被内容扫描裁掉（项目已踩过此坑，需用映射表返回完整类名）。
10. **保留自动化证据选择器**：`#assignment-search`、`.result-count`、`#assignment-results article.card`、`#assignment-sort`、`nav.pagination`、`.stat-card[data-stat]`、`data-error-status` 等被 `client/scripts/*.mjs` 和 `server/scripts/*.mjs` 断言，改名需同步脚本并重跑。
11. **样式只改 `client/src/styles.css` 与 `tailwind.config.js`**：令牌（颜色、断点 tab 768 / desk 1024）两处一一对应；组件类写在 `@layer components` 用 `@apply`，不要退回手写 `@media`。

## 测试与数据注意

- `server/test/` 下 5 个文件（assignment / auth / dashboard / submission / repository）都在 `os.tmpdir()` 自建临时库（`DB_FILE`）和空 JSON 目录（`DATA_DIR`），并行执行互不干扰，**不会改动** `server/data/assignment.db` 开发库；直接 `npm run test:server` 即可，无需手动复制库。
- 新增测试照此模式：在文件顶部先 `process.env.DB_FILE = ...`、`process.env.DATA_DIR = ...`，再 `await import('../src/server.js')`（仓储是模块级单例，必须在 import 前设好环境变量），teardown 里 `app.close()` → `repositories.close()` → 删除临时目录。
- `DATA_DIR` 同时控制 JSON 驱动数据目录与 SQLite 首次启动的 JSON 迁移来源；不设时默认 `server/data`。
- 开发库现状（用于核对报告数据，勿污染）：30 条作业、11 条提交、已批改 6 条、平均分 88.0。
- 证据脚本（`client/scripts/` 下 8 个：visual / state / filter / pagination / dashboard / network / form-error / delete）需要 4200 与 3000 正在运行且已加载最新代码；各自用独立 CDP 端口。`form-error-evidence.mjs` 与 `delete-evidence.mjs` 会真实写库，非必要不要重跑。
- 环境变量见 `server/.env.example`（端口、数据库文件、驱动、JWT 密钥、教师注册邀请码）。`.env`、`*.db`、`node_modules`、`dist`、`.angular` 不入库。

## 提交规范

- 小步提交，信息用 `<type>: <中文摘要>`（`feat:` / `fix:` / `docs:` / `test:` / `refactor:` / `chore:`），例如 `feat: 作业列表服务端分页/排序/关键词检索 + 数据概览统计接口`。
- **正文要有要点列表和一行「验证：… → …」**写明实际跑过的命令与结果，规范见 `CONTRIBUTING.md`。
- 提交前至少跑一遍 `cd server && npx tsc --noEmit` 与 `npm run test:server`；改了前端则 `npm run build:client`；发版同步更新 `CHANGES.md`。
- CI（`.github/workflows/ci.yml`）会重复以上步骤，绿灯是合并门槛。
- 不要提交任何包含真实密码、令牌、邀请码或本地数据库的文件。