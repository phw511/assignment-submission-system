import { Routes } from '@angular/router';
import { authGuard } from './guards/auth.guard';
import { teacherGuard } from './guards/teacher.guard';
import { LoginComponent } from './components/login/login.component';
import { RegisterComponent } from './components/register/register.component';
import { AssignmentListComponent } from './components/assignment-list/assignment-list.component';
import { AssignmentDetailComponent } from './components/assignment-detail/assignment-detail.component';
import { AssignmentFormComponent } from './components/assignment-form/assignment-form.component';
import { SubmissionListComponent } from './components/submission-list/submission-list.component';

export const routes: Routes = [
  { path: '', redirectTo: '/assignments', pathMatch: 'full' },
  { path: 'login', component: LoginComponent },
  { path: 'register', component: RegisterComponent },
  {
    path: 'assignments',
    component: AssignmentListComponent,
    canActivate: [authGuard],
  },
  {
    path: 'assignments/new',
    component: AssignmentFormComponent,
    canActivate: [authGuard, teacherGuard],
  },
  {
    path: 'assignments/:id',
    component: AssignmentDetailComponent,
    canActivate: [authGuard],
  },
  {
    path: 'assignments/:id/submissions',
    component: SubmissionListComponent,
    canActivate: [authGuard, teacherGuard],
  },
  { path: '**', redirectTo: '/assignments' },
];
