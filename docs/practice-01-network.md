# 实践 1：开发环境、Git 与 Web 请求观察

> 观察对象：作业提交系统登录页发出的登录请求
> 观察页面：`http://localhost:4200/login`
> 机器记录：`docs/evidence/practice-01-network.json`（由 `node client/scripts/network-evidence.mjs` 用真实浏览器采集，token 与密码已脱敏）
> 本人截图：`docs/evidence/practice-01-devtools.png`（Edge DevTools → 网络面板，选中 `login` 请求查看标头）
> 观察时间：2026-12-26

## 1. 环境与 Git

- 运行环境：Node.js 22.23.2（满足 `node:sqlite` 所需 ≥ 22.5；课程推荐 24 LTS）、npm 10.9.8、Windows 11。
- 启动方式：`npm run dev` 同时起后端 Fastify（3000）与前端 Angular 开发服务器（4200），浏览器访问 4200。
- 仓库：`git init` 后按功能小步提交，`git log --oneline` 可看到每一步（脚手架 → 可访问性修复 → 过滤器 → 表单错误处理 → Repository → 注册 → 静态托管等），每次只做一个可验证的小功能。
- 说明：目前只有本地提交，尚未配置课程仓库的 remote，push 到课程仓库前需要先 `git remote add origin <课程仓库地址>`。

## 2. 请求记录五要素

场景：打开登录页 → 输入用户名 `student`、密码 `123456` → 点击「登录」→ 页面跳转到 `/assignments`。

| 要素 | 观察结果 |
|------|----------|
| URL | `http://localhost:4200/api/auth/login`（浏览器看到的是前端 4200，`proxy.conf.json` 把 `/api` 代理到后端 3000） |
| Method | `POST` |
| Status Code | `200 OK` |
| Content-Type | 响应头 `content-type: application/json; charset=utf-8`；请求头 `Content-Type: application/json` |
| Response 简要内容 | 一个 JSON 对象：`id`、`username`、`name`、`role`、`created_at`，以及 `token`（JWT 字符串） |

请求原文（密码已打码）：

```http
POST /api/auth/login HTTP/1.1
Host: localhost:4200
Content-Type: application/json

{"username":"student","password":"******"}
```

响应原文（token 中段已截断）：

```http
HTTP/1.1 200 OK
content-type: application/json; charset=utf-8
content-length: 304
access-control-allow-origin: http://localhost:4200
access-control-allow-credentials: true

{"id":2,"username":"student","name":"李同学","role":"student","created_at":"2026-12-22T16:14:00.777Z","token":"eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..."}
```

同一条 URL 换成错误密码再发一次（用 curl 经 4200 代理实测，用于对照）：

```http
HTTP/1.1 401 Unauthorized
content-type: application/json; charset=utf-8
content-length: 61

{"error":"UNAUTHORIZED","message":"用户名或密码错误"}
```

## 3. 用自己的话解释这个请求做了什么

1. **为什么是 POST**：登录要把账号密码放进请求体交给后端，属于「提交数据让服务器处理」，不是单纯取资源，所以用 `POST /api/auth/login`；`Content-Type: application/json` 告诉后端请求体是 JSON，后端才能按 JSON 解析 body。
2. **浏览器把请求发给了谁**：地址栏是 4200，所以请求先到 Angular 开发服务器；它按 `proxy.conf.json` 的规则把 `/api/auth/login` 原样转发给 3000 端口的 Fastify。这就是为什么 Network 面板里 URL 是 4200 而不是 3000，但真正处理它的是后端。
3. **后端做了什么**：
   - 路由层先用 `loginSchema` 校验请求体（username、password 都是必填字符串），不合法直接 400，不会进业务代码；
   - `AuthService.login()` 用 `findByUsername` 查用户，再用 bcrypt 比对密码；
   - 只要「用户不存在」或「密码不对」其中之一成立，都返回同一个 `401 {"error":"UNAUTHORIZED","message":"用户名或密码错误"}`——故意不区分是哪一种，防止别人拿错误提示去枚举系统里有哪些用户名；
   - 校验通过后用 `@fastify/jwt` 签发有效期 24 小时的 JWT（载荷里带 `id`、`username`、`role`），并把用户信息和 token 一起放进响应体返回 `200`。
4. **前端拿到 200 之后做了什么**：`AuthService` 把返回的用户信息和 token 存进 Signal 和 `localStorage`，然后路由跳转到 `/assignments`。之后每个请求都会经过 `auth.interceptor.ts`，在请求头自动加上 `Authorization: Bearer <token>`。
5. **如果返回 401**：登录页的 `error-box`（`role="alert"`）会显示后端给的 `message`，停留在登录页，不写 localStorage——这是我在 DevTools 里把密码改错后确认过的页面行为。

## 4. 紧接着的第二个请求

登录跳转后，作业列表页会立刻发出第二个请求（同样记录在 `practice-01-network.json` 里）：

| 要素 | 观察结果 |
|------|----------|
| URL | `http://localhost:4200/api/assignments?page=1&pageSize=10&sort=created_desc` |
| Method | `GET` |
| Status Code | `200 OK` |
| Content-Type | `application/json; charset=utf-8` |
| Response 简要内容 | JSON 分页对象 `{ data, total, page, pageSize }`：`data` 为当前页作业数组（每元素含 `id`、`title`、`description`、`deadline`、`teacher_id`、`status`、`created_at`、`updated_at`），采集时 `total = 30`、`page = 1`、`pageSize = 10`（条数随开发库数据变化） |

页面同时发出 `GET /api/dashboard/stats` 获取顶部数据概览（教师 / 学生不同口径），返回 `200` 与统计 JSON。

它和登录请求的区别是：这是一个「取数据」的 GET 请求，没有请求体；请求头里带着上一步拿到的 `Authorization: Bearer <token>`，后端 `auth.plugin.ts` 验证 token 通过后才返回列表；如果没带或带错 token，会得到 `401 缺少认证令牌`，前端就显示错误状态和「重试」按钮。

## 5. 自己用 DevTools 复现并截图（交作业用）

1. `npm run dev`，浏览器打开 `http://localhost:4200/login`，按 `F12` 打开 DevTools，切到 **Network** 面板，勾选 **Preserve log**，类型筛选选 `Fetch/XHR`。
2. 点一下面板左上角的清空按钮，然后在页面输入 `student` / `123456` 点「登录」。
3. 面板里会出现两条请求：先点 `login`，右侧看：
   - **Headers → General/Payload**：Request URL、Request Method 为 POST、Status Code 200、Request Headers 的 Content-Type；
   - **Response**（或 Preview）：返回的 JSON 与 token。
4. 把该请求的 Headers 与 Response 截图，保存为 `docs/evidence/practice-01-devtools.png`，作为「本人观察」的截图证据。
5. 可选：把密码故意改错再点登录，确认 Network 里 `login` 变成 401、页面上出现红色错误提示。

本人截图（`docs/evidence/practice-01-devtools.png`，1083×557）：左侧请求列表选中 `login`（状态 200、类型 xhr），右侧「标头 → 常规」显示请求 URL `http://localhost:4200/api/auth/login`、请求方法 `POST`、状态代码 `200 OK`、远程地址 `[::1]:4200`；「响应标头」显示 `Content-Type: application/json; charset=utf-8`、`Content-Length: 304`。

![DevTools 网络面板观察登录请求](evidence/practice-01-devtools.png)

## 6. 核对说明

本报告的请求数据来自真实浏览器抓到的记录（`client/scripts/network-evidence.mjs` 用 Edge 无头模式打开登录页、真实输入并点击登录，由 Chrome DevTools Protocol 的 Network 域采集），401 对照值由 curl 经 4200 开发代理复测；页面行为（跳转、错误框、后续列表请求）由本人在浏览器 DevTools 网络面板里逐项核对并截图留档（`docs/evidence/practice-01-devtools.png`）。