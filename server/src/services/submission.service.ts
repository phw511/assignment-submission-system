import type { Submission, CreateSubmissionDto, GradeSubmissionDto } from '@assignment-app/shared';
import { submissionRepository } from '../repositories/submission.repository.js';
import { assignmentRepository } from '../repositories/assignment.repository.js';
import { Errors } from '../utils/errors.js';
import type { AuthUser } from '../types.js';

export class SubmissionService {
  async submit(assignmentId: number, dto: CreateSubmissionDto, user: AuthUser): Promise<Submission> {
    // 权限检查：仅学生可提交
    if (user.role !== 'student') {
      throw Errors.forbidden('仅学生可以提交作业');
    }

    // 作业必须存在
    const assignment = await assignmentRepository.findById(assignmentId);
    if (!assignment) {
      throw Errors.notFound('作业不存在');
    }

    // 检查是否已截止
    if (new Date(assignment.deadline).getTime() < Date.now()) {
      throw Errors.conflict('作业已截止，无法提交');
    }

    // 检查是否重复提交
    const existing = await submissionRepository.findByStudentAndAssignment(user.id, assignmentId);
    if (existing) {
      throw Errors.conflict('已经提交过该作业，不可重复提交');
    }

    return submissionRepository.create({
      ...dto,
      assignment_id: assignmentId,
      student_id: user.id,
    });
  }

  async listByAssignment(assignmentId: number, user: AuthUser): Promise<Submission[]> {
    const assignment = await assignmentRepository.findById(assignmentId);
    if (!assignment) {
      throw Errors.notFound('作业不存在');
    }

    const submissions = await submissionRepository.findByAssignment(assignmentId);

    // 学生只能看到自己的提交
    if (user.role === 'student') {
      return submissions.filter((s) => s.student_id === user.id);
    }

    return submissions;
  }

  async grade(submissionId: number, dto: GradeSubmissionDto, user: AuthUser): Promise<Submission> {
    if (user.role !== 'teacher') {
      throw Errors.forbidden('仅教师可以评分');
    }

    const submission = await submissionRepository.findById(submissionId);
    if (!submission) {
      throw Errors.notFound('提交记录不存在');
    }

    if (dto.grade < 0 || dto.grade > 100) {
      throw Errors.validation('分数必须在 0-100 之间');
    }

    const graded = await submissionRepository.grade(submissionId, dto);
    if (!graded) {
      throw Errors.internal('评分失败');
    }
    return graded;
  }
}

export const submissionService = new SubmissionService();
