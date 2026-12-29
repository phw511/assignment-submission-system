import type { FastifyInstance, FastifyPluginOptions, FastifyRequest } from 'fastify';
import { assignmentService } from '../services/assignment.service.js';
import { authenticate } from '../plugins/auth.plugin.js';
import {
  createAssignmentSchema,
  updateAssignmentSchema,
  idParamSchema,
  listAssignmentsQuerySchema,
} from '../schemas/index.js';
import type { AssignmentQuery, CreateAssignmentDto, UpdateAssignmentDto } from '@assignment-app/shared';
import type { AuthUser } from '../types.js';

export async function assignmentRoutes(
  app: FastifyInstance,
  _opts: FastifyPluginOptions,
) {
  // GET /api/assignments - 分页获取作业列表（需登录）
  // 支持 ?status=&keyword=&sort=&page=&pageSize=，返回 { data, total, page, pageSize }
  app.get('/assignments', {
    schema: listAssignmentsQuerySchema,
    preHandler: [authenticate],
  }, async (req) => {
    const query = req.query as AssignmentQuery;
    return assignmentService.list(query);
  });

  // GET /api/assignments/:id - 获取作业详情（需登录）
  app.get('/assignments/:id', {
    schema: idParamSchema,
    preHandler: [authenticate],
  }, async (req) => {
    const { id } = req.params as { id: number };
    return assignmentService.getById(id);
  });

  // POST /api/assignments - 创建作业（仅教师）
  app.post('/assignments', {
    schema: createAssignmentSchema,
    preHandler: [authenticate],
  }, async (req, reply) => {
    const dto = req.body as CreateAssignmentDto;
    const result = await assignmentService.create(dto, req.user as AuthUser);
    return reply.status(201).send(result);
  });

  // PUT /api/assignments/:id - 修改作业（仅教师 + 创建者）
  app.put('/assignments/:id', {
    schema: { ...idParamSchema, ...updateAssignmentSchema },
    preHandler: [authenticate],
  }, async (req) => {
    const { id } = req.params as { id: number };
    const dto = req.body as UpdateAssignmentDto;
    return assignmentService.update(id, dto, req.user as AuthUser);
  });

  // DELETE /api/assignments/:id - 删除作业（仅教师 + 创建者）
  app.delete('/assignments/:id', {
    schema: idParamSchema,
    preHandler: [authenticate],
  }, async (req, reply) => {
    const { id } = req.params as { id: number };
    await assignmentService.delete(id, req.user as AuthUser);
    return reply.status(204).send();
  });
}
