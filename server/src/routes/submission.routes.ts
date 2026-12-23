import type { FastifyInstance, FastifyPluginOptions } from 'fastify';
import { submissionService } from '../services/submission.service.js';
import { authenticate } from '../plugins/auth.plugin.js';
import {
  createSubmissionSchema,
  gradeSubmissionSchema,
  idParamSchema,
} from '../schemas/index.js';
import type { CreateSubmissionDto, GradeSubmissionDto } from '@assignment-app/shared';
import type { AuthUser } from '../types.js';

export async function submissionRoutes(
  app: FastifyInstance,
  _opts: FastifyPluginOptions,
) {
  // POST /api/assignments/:id/submissions - 学生提交作业（仅学生）
  app.post('/assignments/:id/submissions', {
    schema: { ...idParamSchema, ...createSubmissionSchema },
    preHandler: [authenticate],
  }, async (req, reply) => {
    const { id } = req.params as { id: number };
    const dto = req.body as CreateSubmissionDto;
    const result = await submissionService.submit(id, dto, req.user as AuthUser);
    return reply.status(201).send(result);
  });

  // GET /api/assignments/:id/submissions - 获取提交列表
  // 教师查看全部，学生只看自己的
  app.get('/assignments/:id/submissions', {
    schema: idParamSchema,
    preHandler: [authenticate],
  }, async (req) => {
    const { id } = req.params as { id: number };
    return submissionService.listByAssignment(id, req.user as AuthUser);
  });

  // PUT /api/submissions/:id/grade - 教师评分（仅教师）
  app.put('/submissions/:id/grade', {
    schema: { ...idParamSchema, ...gradeSubmissionSchema },
    preHandler: [authenticate],
  }, async (req) => {
    const { id } = req.params as { id: number };
    const dto = req.body as GradeSubmissionDto;
    return submissionService.grade(id, dto, req.user as AuthUser);
  });
}
