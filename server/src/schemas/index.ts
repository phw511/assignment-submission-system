/**
 * Fastify Schema 定义
 * 用于路由的 request/response 验证
 * 满足课程要求：至少 2 份 Schema
 */

// ===== 登录 Schema =====
export const loginSchema = {
  body: {
    type: 'object',
    required: ['username', 'password'],
    properties: {
      username: { type: 'string', minLength: 1, maxLength: 50 },
      password: { type: 'string', minLength: 1, maxLength: 100 },
    },
  },
};

// ===== 注册 Schema =====
export const registerSchema = {
  body: {
    type: 'object',
    required: ['username', 'name', 'password', 'role'],
    properties: {
      username: { type: 'string', minLength: 3, maxLength: 50 },
      name: { type: 'string', minLength: 1, maxLength: 50 },
      password: { type: 'string', minLength: 6, maxLength: 100 },
      role: { type: 'string', enum: ['student', 'teacher'] },
      invite_code: { type: 'string', maxLength: 100 },
    },
  },
};

// ===== 作业列表 Query Schema（status / keyword / sort / page / pageSize）=====
export const listAssignmentsQuerySchema = {
  querystring: {
    type: 'object',
    properties: {
      status: { type: 'string', enum: ['draft', 'active', 'closed'] },
      keyword: { type: 'string', maxLength: 100 },
      sort: {
        type: 'string',
        enum: ['created_desc', 'created_asc', 'deadline_asc', 'deadline_desc'],
        default: 'created_desc',
      },
      page: { type: 'integer', minimum: 1, default: 1 },
      pageSize: { type: 'integer', minimum: 1, maximum: 50, default: 10 },
    },
    additionalProperties: false,
  },
};

// ===== 创建作业 Schema（核心 Schema 1）=====
export const createAssignmentSchema = {
  body: {
    type: 'object',
    required: ['title', 'description', 'deadline'],
    properties: {
      title: { type: 'string', minLength: 1, maxLength: 100 },
      description: { type: 'string', minLength: 1, maxLength: 2000 },
      deadline: { type: 'string', format: 'date-time' },
    },
  },
};

// ===== 修改作业 Schema =====
export const updateAssignmentSchema = {
  body: {
    type: 'object',
    properties: {
      title: { type: 'string', minLength: 1, maxLength: 100 },
      description: { type: 'string', minLength: 1, maxLength: 2000 },
      deadline: { type: 'string', format: 'date-time' },
      status: { type: 'string', enum: ['draft', 'active', 'closed'] },
    },
  },
};

// ===== 提交作业 Schema（核心 Schema 2）=====
export const createSubmissionSchema = {
  body: {
    type: 'object',
    required: ['content'],
    properties: {
      content: { type: 'string', minLength: 1, maxLength: 5000 },
    },
  },
};

// ===== 评分 Schema =====
export const gradeSubmissionSchema = {
  body: {
    type: 'object',
    required: ['grade'],
    properties: {
      grade: { type: 'number', minimum: 0, maximum: 100 },
      feedback: { type: 'string', maxLength: 1000 },
    },
  },
};

// ===== 通用 ID 参数 Schema =====
export const idParamSchema = {
  params: {
    type: 'object',
    required: ['id'],
    properties: {
      id: { type: 'integer', minimum: 1 },
    },
  },
};
