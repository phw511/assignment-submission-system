# 变更记录（CHANGES）

本项目版本分两条线：

- **应用版本**（本文件，`v主.次.修订`）：随功能与工程改动递增；
- **API Contract 版本**（`docs/api-contract.md` 内的 v1.0 → v1.3）：只描述接口契约本身的演进，独立于应用版本。

格式参考 [Keep a Changelog](https://keepachangelog.com/zh-CN/1.1.0/)，按「新增 / 修复 / 变更 / 文档 / 验证」归类。

---

## [未发布] - 工程化补强（待发布 v1.4.0）

### 新增
- 测试：`server/test/submission.test.ts`（提交 / 重复提交 / 已截止 / 越权评分 / 分数越界 / 提交列表可见性等 12 个 inject 用例）；`server/test/repository.test.ts`（SQLite 与 JSON 双驱动同一夹具快照对比：分页不重复、排序、`%` `_` 转义、状态筛选、作业计数、平均分舍入）。
- 测试隔离：5 个测试文件全部改为自建临时库（`DB_FILE`）与空 JSON 目录（`DATA_DIR`），并行执行互不干扰，不再触碰开发库 `server/data/assignment.db`。
- 配置：`server/src/utils/storage.util.ts` 支持 `DATA_DIR` 环境变量覆盖 JSON 数据目录（默认仍为 `server/data`）。
- CI：`.github/workflows/ci.yml`（Node 24 → `npm ci` → `tsc --noEmit` → `npm run test:server` → `npm run build`）。
- 容器化：`Dockerfile`、`docker-compose.yml`、`.dockerignore`（单镜像单端口 3000，数据卷挂载 `/app/server/data`）。
- 工程约束：根 `package.json` 增加 `engines`（node ≥ 22.5、npm ≥ 10）与 `npm test` 别名；新增 `.nvmrc`（24）。
- 文档：`CONTRIBUTING.md`（分支、提交格式、检查清单、评审要求）、本 `CHANGES.md`。

### 变更
- 测试口径：`node --test` 共 42 项（32 个真实用例 + 10 个 setup / teardown），较上一版 24 项增加 18 项。

### 验证
- `cd server && npx tsc --noEmit` → 0 错误
- `npm run test:server`（不设任何 `DB_FILE` 环境变量）→ 42 passed / 0 failed

---

## [v1.3.0] - 2026-12-30

### 新增
- 作业列表接口升级为服务端能力：`page` / `pageSize` / `sort`（4 种）/ `keyword`，统一返回 `{ data, total, page, pageSize }`；SQLite 与 JSON 仓储同步实现 `findPage`、`countAssignments`。
- 数据概览：`GET /api/dashboard/stats`，按角色返回作业与提交统计，学生额外含 `mine`；前端 `DashboardComponent` 四张统计卡片、排序下拉、分页导航、250ms 防抖检索。
- 新增浏览器证据脚本 `dashboard-evidence.mjs`、`pagination-evidence.mjs` 及对应截图 / JSON。
- `docs/api-contract.md` 升至 v1.3（11 个接口 / 8 份 Schema）；新增 `AGENT.md` 项目约定。

### 修复
- 令牌失效（401）时自动清除本地会话并跳回登录页，避免停留在空壳页面。

### 验证
- `cd server && npm test` → 24/24（本次改为 42/42 见未发布）
- 证据脚本全量重采：pagination / dashboard / state / filter / visual / repository 均 PASS

---

## [v1.2.0] - 2026-12-26 ~ 2026-12-28

### 新增
- 列表补齐显式 `empty` 状态，空结果与「筛选无命中」分别由状态机与 `@for … @empty` 承担。
- 补齐 API Contract v1.1 与 v1.2 入库；新增 `docs/backend-review.md`（五维度自评清单）。
- 新增实践 1 请求观察报告和本人 DevTools 截图证据；四态证据链入库。

### 变更
- 样式层迁移到 Tailwind CSS 3.4（令牌 + `@layer components` + 少量工具类）。
- 列表接口补 `listAssignmentsQuerySchema`（`status` 枚举 + `additionalProperties: false`）。

### 修复
- 删除确认对话框打开后焦点未移入取消按钮 → 改用 `afterNextRender`。
- pino 日志 `redact` 脱敏认证头、密码与邀请码。
- 重新采集全量浏览器与仓储证据，保证截图与最新代码一致。

### 验证
- `cd server && npm test` → 18/18（当时口径）

---

## [v1.1.0] - 2026-12-23 ~ 2026-12-24

### 新增
- 统一 Repository 层：`interfaces.ts` + SQLite（默认）/ JSON 两套适配器 + `mappers/api.model.ts` 白名单映射。
- 自助注册：`POST /api/auth/register`，教师角色需与 `TEACHER_INVITE_CODE` 一致的邀请码；新增 `/register` 页面与 403 / 409 / 400 分状态提示。
- 教师删除作业二次确认对话框；删除权限口径明确为「所有教师均可删除任意作业」。
- 生产模式单端口部署：`@fastify/static` 托管前端 + SPA 路由回退 + `index.html` 不缓存。
- 启动时自动加载 `server/.env`（`process.loadEnvFile`）。

### 修复
- 深层路由刷新时静态资源 404：`index.html` 补 `<base href="/">`。

### 验证
- `cd server && npm test` → 15/15（当时口径）；新增删除流程证据脚本与仓储证据脚本（18/18）

---

## [v1.0.0] - 2026-12-23

### 新增
- 项目脚手架：Angular 19 + Fastify 5 + TypeScript，npm workspaces（shared / server / client）。
- 第二章可访问性与响应式：语义化结构、ARIA 状态播报、`:focus-visible` 焦点轮廓、对比度与指针目标、三视口断点（tab 768 / desk 1024），附 `docs/accessibility-review.md`。
- 实践 3 关键词过滤与结果计数、实践 4 四态 UI、实践 5 组件拆分（`AssignmentCard` signal input）、实践 6 表单 400 / 409 分状态错误提示。
- 实践 1 网络请求报告、实践 7 inject 测试、实践 8 Repository 与持久化重启验证脚本。

### 验证
- 三视口截图 + 键盘走查；持久化重启验证 12/12

---

## 关联文档

- API 接口契约与版本历史：`docs/api-contract.md`
- 后端五维度自评：`docs/backend-review.md`
- 各课程实践报告：`docs/practice-*.md`
- 证据目录：`docs/evidence/`