import { Component } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { NavbarComponent } from './components/navbar/navbar.component';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [RouterOutlet, NavbarComponent],
  template: `
    <a class="skip-link" href="#main-content">跳到主要内容</a>
    <app-navbar />
    <main id="main-content" class="container" tabindex="-1">
      <router-outlet />
    </main>
    <footer class="site-footer">
      <p>作业提交系统 · 《Web 应用技术》课程大作业 · 语义化结构与键盘可操作</p>
    </footer>
  `,
})
export class AppComponent {}
