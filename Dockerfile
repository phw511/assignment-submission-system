# 作业提交系统 - 单镜像部署（Fastify 托管 Angular 构建产物，单端口 3000）
#
# 构建并启动：
#   docker build -t assignment-submission-system .
#   docker run -d -p 3000:3000 -v asb-data:/app/server/data \
#     -e JWT_SECRET=change-me -e TEACHER_INVITE_CODE=TEACHER-2026 assignment-submission-system
# 或直接：docker compose up --build
FROM node:24-bookworm-slim

WORKDIR /app

# 先拷贝各 workspace 的清单，利用镜像层缓存安装依赖
COPY package.json package-lock.json ./
COPY shared/package.json ./shared/
COPY server/package.json ./server/
COPY client/package.json ./client/
RUN npm ci

# 拷贝源码并构建：server（tsc）→ server/dist，client（ng build）→ client/dist/client/browser
COPY . .
RUN npm run build

ENV NODE_ENV=production \
    PORT=3000 \
    HOST=0.0.0.0 \
    DB_DRIVER=sqlite

EXPOSE 3000
VOLUME ["/app/server/data"]

# 生产入口：Fastify 同时提供 /api/* 与静态前端（SPA 回退）
CMD ["node", "server/dist/index.js"]