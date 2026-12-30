# CONTRIBUTING.md — 开发与协作规范

本文件写给要参与本项目开发或评审的人；AI 编码代理的约定见 [`AGENT.md`](./AGENT.md)，版本变更记录见 [`CHANGES.md`](./CHANGES.md)。

## 1. 环境

| 项 | 要求 |
| --- | --- |
| Node.js | ≥ 22.5（`node:sqlite` 所需）；推荐 24 LTS（`.nvmrc` 已锁定 24）；`package.json` 的 `engines` 会校验 |
| 依赖安装 | 在仓库根目录执行 `npm install`（npm workspaces 一次装齐 shared / server / client） |
| 开发启动 | `npm run dev`，浏览器访问 http://localhost:4200 （前端 4200 代理 `/api` 到 3000） |
| 生产/演示 | `npm start`（构建后单端口 3000）或 `npm run serve`（只启动已构建产物） |
| 容器运行 | `docker compose up --build`（首次构建镜像较慢，需本机已装 Docker） |
| 不需要 | 外部数据库服务、消息队列、外部模型 API |

## 2. 分支与提交

```
master          ← 可交付状态：类型检查、后端测试、前端构建全部通过
feat/<topic>    ← 功能
fix/<topic>     ← 修复
docs/<topic>    ← 仅文档
test/<topic>    ← 仅测试 / 证据脚本
```

提交信息格式（一句话说清「做了什么 + 为什么」，正文写要点与验证结果）：

```
feat(assignments): 列表接口支持服务端分页 / 排序 / 关键词

- 新增 page / pageSize / sort / keyword 四个 Query 参数与对应 Schema 约束
- SQLite 与 JSON 两套仓储同步实现 findPage，ORDER BY 走白名单
- 前端改用统一分页结构 { data, total, page, pageSize } 并丢弃过期响应

验证：cd server && npm test → 42 passed；npm run build:client → 成功
```

- `type` 取值：`feat` / `fix` / `docs` / `test` / `refactor` / `style` / `chore` / `evidence` / `ci`。
- `scope` 可选，常用：`auth` `assignments` `submissions` `dashboard` `client` `repository` `a11y` `security`。
- 中文摘要，一行不超过约 72 个汉字；正文用 `-` 列要点；**必须有一行「验证：… → …」写明跑过的命令和结果**。
- 小步提交，一次提交只做一件事；提交里不夹带无关格式化或自动生成文件。

## 3. 改动前先改契约

接口路径、参数、字段、错误码有任何变化，按这个顺序同步，缺一项不算完成：

1. `docs/api-contract.md`（升级版本号并在「版本历史」记录）
2. `shared/types.ts`
3. `server/src/schemas/index.ts`
4. `server/src/repositories/interfaces.ts` 与 `sqlite/`、`json/` 两个实现
5. `client/src/app/models/index.ts` 及调用方

## 4. 代码约定（摘要）

- 调用链固定 `route → service → repository → mapper`：路由只做 Schema 绑定与状态码，权限与业务规则只在 Service，仓储不出 API Model。
- 错误统一 `{ error, message, details? }`，状态码 400 / 401 / 403 / 404 / 409 / 500 含义见契约第 2.4、2.5 节。
- SQL 值一律 `?` 绑定；`ORDER BY` 只能来自白名单映射；`LIKE` 关键词必须 `ESCAPE '\'` 并转义 `% _ \`。
- 双驱动语义一致：新增仓储方法时 SQLite 与 JSON 两边都改，`server/test/repository.test.ts` 的快照对比必须继续相等。
- 响应永不包含 `password_hash`；日志中密码、邀请码、Authorization 头由 pino `redact` 输出 `[REDACTED]`。
- 前端状态放 Service 的 signal，派生值用 `computed`；`AssignmentService` 四态 `idle / loading / success / empty / error`，带关键词 `total=0` 保持 `success` 交给 `@for … @empty`。
- Tailwind 类名必须字面量完整出现（不能拼接），样式只改 `client/src/styles.css` 与 `tailwind.config.js`。
- 自动化证据脚本依赖的 DOM 选择器（`#assignment-search`、`.result-count`、`#assignment-results article.card`、`#assignment-sort`、`nav.pagination`、`.stat-card[data-stat]`、`data-error-status`）改名需同步脚本。

## 5. 提交前检查

| 改动范围 | 必须执行 | 通过标准 |
| --- | --- | --- |
| 任何后端代码 | `cd server && npx tsc --noEmit` | 0 错误 |
| 任何后端代码 | `npm run test:server` | 42 项全部通过（inject + 仓储双驱动，测试自隔离临时库） |
| 前端代码 | `npm run build:client` | 构建成功，无新增告警 |
| 影响页面渲染 / 交互 | 启动 `npm run dev` 后重跑对应 `client/scripts/*-evidence.mjs` 并提交新截图与 JSON | 脚本全部 PASS |
| 改了仓储或映射 | `node server/scripts/repository-evidence.mjs` | 18/18 通过 |
| 发了新版本 | 更新 `CHANGES.md` 对应版本条目 | 条目含变更与验证 |

> 测试隔离说明：`server/test/*.test.ts` 每个文件都在 `os.tmpdir()` 下创建自己的临时库（`DB_FILE`）与空 JSON 目录（`DATA_DIR`），并行运行互不干扰，也不会改动 `server/data/assignment.db` 开发数据。证据脚本里 `form-error-evidence.mjs`、`delete-evidence.mjs` 会真实写库，非必要不重跑；`server/scripts/persistence-test.sh` 需要 Git Bash 或 WSL。

## 6. 评审

- 合并到 `master` 前对照 `.github/workflows/ci.yml` 的步骤自查（类型检查 → 测试 → 构建），CI 绿灯是硬门槛。
- 涉及安全边界的改动（认证、授权、输入校验、响应字段）至少写一条失败用例证明拒绝路径，并在 PR / 提交正文里说明威胁是什么、为什么这样拦。
- 使用 AI 工具生成或修改代码时，遵循 `AGENT.md` 与 README「AI 使用说明」：AI 可以起草，人工必须核对并用自己的话解释每一处核心逻辑，验证结果必须真实跑过再写进提交信息。

## 7. 不要提交

`node_modules`、`dist`、`.angular`、`.env`、`*.db` 及日志、真实密码 / 令牌 / 邀请码、任何含个人隐私的数据文件。详见 `.gitignore` 与 `.dockerignore`。