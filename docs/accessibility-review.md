# 第二章最终任务：Review → Repair → Verify → Explain

> 对象：作业提交系统前端页面（`client/src/`）
> 依据：第二章「把'能显示'提升为'可交付'」与 WCAG 2.2 基线
> 证据目录：`docs/evidence/`（由 `node client/scripts/visual-evidence.mjs` 可重复生成）

## 1. Review：四类问题清单

| 类别 | 修复前发现的问题 | 影响 |
|------|------------------|------|
| STRUCTURE（地标·标题·控件语义） | 全站仅有 `<main>`、`<nav>`；无页脚、无跳过导航；各页面首个标题为 `<h2>`，缺少 `<h1>`；列表项用 `<div>`；表单用 `<div>` + 点击按钮而非 `<form>` | 屏幕阅读器无法快速定位地标与标题层级；Enter 不能提交表单 |
| LAYOUT（盒模型·Flex/Grid·溢出） | `styles.css` 无 `@media` 断点；窄屏时头部、卡片与徽章不能重排；`.assignment-item-desc` 强制 `nowrap` 截断文本 | 平板/手机视口出现挤压与横向滚动风险 |
| ACCESSIBILITY（键盘·焦点·标签） | `.form-control:focus`、`.search-box input:focus` 设 `outline: none`；未定义全局 `:focus-visible`；搜索框无 `<label>`；装饰性 emoji 无 `aria-hidden`；状态提示无 `role="status"` / `role="alert"`；`--color-muted: #888` 与 `--color-warning: #F57F17` 对比度不足；按钮与输入框无最小点击高度 | 键盘焦点不可见；辅助技术读不出搜索框与动态结果；对比度与指针目标不达 WCAG 2.2 AA |
| MAINTAINABILITY（重复规则·维护风险） | 详情页头部布局写在多行内联 flex 样式中，无法在媒体查询中统一适配 | 响应式修改需逐处改内联样式，易产生重复与遗漏 |

## 2. Repair：最小 HTML / CSS 修复

- **结构**：`app.component.ts` 增加 `.skip-link`（跳到主要内容）、`<main id="main-content" tabindex="-1">`、`<footer>`；6 个组件补齐 `<h1>`、`<section>`、`<article>` 与 `<form (ngSubmit)>`；登录框补 `autocomplete`。
- **标签与状态**：搜索框补 `.sr-only` 标签与 `aria-controls`；结果计数用 `role="status" aria-live="polite"`；错误提示用 `role="alert"`；装饰图标统一 `aria-hidden="true"`；评分按钮补 `aria-label`。
- **焦点与对比度**：新增全局 `:focus-visible`（3px 实线轮廓，深色导航栏改白色）；移除 `outline: none`；`--color-muted` 调整为 `#5F6368`、`--color-warning` 调整为 `#A65D00`；按钮最小高度 32–40px、输入框 44px。
- **响应式**：新增平板（768–1023px）与手机（≤767px）两档 `@media`，导航栏允许换行、页头纵向堆叠、作业卡片纵向排列、徽章 `align-self: flex-start`，并加入 `prefers-reduced-motion` 支持。
- **可维护性**：将详情页内联 flex 抽为 `.detail-header`、`.panel-header`、`.form-actions` 类，统一由样式表控制。

## 3. Verify：三视口 + 键盘证据

| 视口 | 尺寸 | 登录页 | 作业列表页（教师登录态） | 结论 |
|------|------|--------|--------------------------|------|
| 宽视口（桌面） | 1280 × 800 | `login-desktop.png` | `assignments-desktop.png` | 无横向滚动，标题与表单居中 |
| 中视口（平板） | 834 × 1112 | `login-tablet.png` | `assignments-tablet.png` | 间距收紧，控件完整可见 |
| 窄视口（手机） | 390 × 844 | `login-mobile.png` | `assignments-mobile.png` | 导航栏换行、卡片纵向堆叠、徽章不拉伸 |

**键盘走查**（`keyboard-walkthrough.json`、`keyboard-focus.png`）：从页面顶部连续按 Tab：

1. 跳过导航链接 → `3px solid rgb(13, 71, 161)`
2. 品牌首页链接 → `3px solid rgb(255, 255, 255)`
3. 登录链接 → `3px solid rgb(255, 255, 255)`
4. 用户名输入框 `#username` → 蓝色 3px 轮廓（见 `keyboard-focus.png`）
5. 密码输入框 `#password` → 蓝色 3px 轮廓
6. 登录提交按钮 → 蓝色 3px 轮廓

结论：所有核心控件可仅用键盘到达，焦点清晰可见，无键盘陷阱，顺序与视觉顺序一致。

## 4. Explain：200 字反思

这次修复让我意识到，界面"看起来完整"并不等于"可交付"。按四类清单逐项审查后，语义、布局、交互与维护问题集中暴露：只有 div 没有地标与表单、去掉 outline 后键盘用户找不到焦点、缺少媒体查询导致窄屏挤压、内联样式让响应式无法统一调整。修复时先补结构与标签，再谈视觉与断点，避免继续在错误结构上美化。验证阶段用真实浏览器生成三视口截图与 Tab 路径记录，比主观判断更有说服力，也确认了焦点可见性与对比度确实生效。今后应把语义与可访问性写进第一行代码，而不是交付前的补丁。
