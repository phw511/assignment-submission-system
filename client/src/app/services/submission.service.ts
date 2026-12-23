import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import type {
  Submission,
  CreateSubmissionDto,
  GradeSubmissionDto,
} from '../models';

@Injectable({ providedIn: 'root' })
export class SubmissionService {
  private apiUrl = '/api';

  constructor(private http: HttpClient) {}

  /** 学生提交作业 */
  submit(assignmentId: number, dto: CreateSubmissionDto) {
    return this.http.post<Submission>(
      `${this.apiUrl}/assignments/${assignmentId}/submissions`,
      dto,
    );
  }

  /** 获取某作业的提交列表（教师看全部，学生看自己的） */
  listByAssignment(assignmentId: number) {
    return this.http.get<Submission[]>(
      `${this.apiUrl}/assignments/${assignmentId}/submissions`,
    );
  }

  /** 教师评分 */
  grade(submissionId: number, dto: GradeSubmissionDto) {
    return this.http.put<Submission>(
      `${this.apiUrl}/submissions/${submissionId}/grade`,
      dto,
    );
  }
}
