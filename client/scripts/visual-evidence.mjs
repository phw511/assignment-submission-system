/**
 * 三视口 + 键盘走查证据生成脚本（第二章 Verify 步骤）
 *
 * 运行：node client/scripts/visual-evidence.mjs
 * 依赖：本机 Microsoft Edge（无头模式）+ 已启动的前端 http://localhost:4200
 *
 * 产出 docs/evidence/：
 *  - login-{desktop,tablet,mobile}.png       三视口登录页
 *  - assignments-{desktop,tablet,mobile}.png 三视口作业列表页（登录后）
 *  - keyboard-focus.png                      键盘 Tab 到达用户名输入框时的焦点可见截图
 *  - keyboard-walkthrough.json               Tab 路径与焦点样式记录
 */
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, '../..');
const OUT = join(ROOT, 'docs/evidence');
const BASE = 'http://localhost:4200';
const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const PORT = 9333;
const VIEWPORTS = [
  { name: 'desktop', width: 1280, height: 800 },
  { name: 'tablet', width: 834, height: 1112 },
  { name: 'mobile', width: 390, height: 844 },
];

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function cdpClient(wsUrl) {
  const ws = new WebSocket(wsUrl);
  let seq = 0;
  const pending = new Map();
  ws.addEventListener('message', (e) => {
    const msg = JSON.parse(e.data);
    if (msg.id && pending.has(msg.id)) {
      const { resolve: res, reject: rej } = pending.get(msg.id);
      pending.delete(msg.id);
      msg.error ? rej(new Error(msg.error.message)) : res(msg.result);
    }
  });
  return {
    ready: new Promise((res, rej) => {
      ws.addEventListener('open', res, { once: true });
      ws.addEventListener('error', rej, { once: true });
    }),
    send(method, params = {}) {
      const id = ++seq;
      return new Promise((res, rej) => {
        pending.set(id, { resolve: res, reject: rej });
        ws.send(JSON.stringify({ id, method, params }));
      });
    },
    close: () => ws.close(),
  };
}

async function waitForEndpoint() {
  for (let i = 0; i < 60; i++) {
    try {
      const r = await fetch(`http://127.0.0.1:${PORT}/json/version`);
      if (r.ok) return await r.json();
    } catch { /* 等待浏览器启动 */ }
    await sleep(200);
  }
  throw new Error('Edge 调试端口未就绪');
}

async function evalJs(cdp, expression) {
  const r = await cdp.send('Runtime.evaluate', {
    expression,
    returnByValue: true,
    awaitPromise: true,
  });
  if (r.exceptionDetails) {
    throw new Error(r.exceptionDetails.text + ' ' + (r.exceptionDetails.exception?.description ?? ''));
  }
  return r.result.value;
}

async function waitFor(cdp, expression, timeout = 10000) {
  const start = Date.now();
  while (Date.now() - start < timeout) {
    if (await evalJs(cdp, expression)) return;
    await sleep(150);
  }
  throw new Error('等待条件超时: ' + expression);
}

async function screenshot(cdp, filename) {
  const { data } = await cdp.send('Page.captureScreenshot', { format: 'png' });
  writeFileSync(join(OUT, filename), Buffer.from(data, 'base64'));
  console.log('  ✓', filename);
}

async function setViewport(cdp, width, height) {
  await cdp.send('Emulation.setDeviceMetricsOverride', {
    width,
    height,
    deviceScaleFactor: 1,
    mobile: false,
  });
}

async function tapTab(cdp) {
  await cdp.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9 });
  await cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9 });
  await sleep(120);
  return evalJs(cdp, `(() => {
    const el = document.activeElement;
    if (!el) return null;
    const cs = getComputedStyle(el);
    return {
      tag: el.tagName.toLowerCase(),
      id: el.id || null,
      text: (el.textContent || '').trim().slice(0, 40),
      ariaLabel: el.getAttribute('aria-label'),
      outline: cs.outlineWidth + ' ' + cs.outlineStyle + ' ' + cs.outlineColor,
      minHeight: cs.minHeight,
    };
  })()`);
}

async function main() {
  const userDataDir = mkdtempSync(join(tmpdir(), 'edge-a11y-'));
  let edge;
  let cdp;
  try {
    edge = spawn(EDGE, [
      '--headless=new',
      '--disable-gpu',
      '--no-sandbox',
      '--hide-scrollbars',
      `--remote-debugging-port=${PORT}`,
      `--user-data-dir=${userDataDir}`,
      'about:blank',
    ], { stdio: 'ignore' });

    const version = await waitForEndpoint();
    const target = await (await fetch(`http://127.0.0.1:${PORT}/json/new?${encodeURIComponent(BASE + '/login')}`, { method: 'PUT' })).json();
    cdp = cdpClient(target.webSocketDebuggerUrl);
    await cdp.ready;
    await cdp.send('Page.enable');
    await cdp.send('Runtime.enable');
    await waitFor(cdp, `!!document.querySelector('#username')`);
    console.log('使用浏览器:', version.Browser);

    // 1. 三视口登录页截图
    console.log('[1/3] 三视口登录页');
    for (const vp of VIEWPORTS) {
      await setViewport(cdp, vp.width, vp.height);
      await sleep(250);
      await screenshot(cdp, `login-${vp.name}.png`);
    }

    // 2. 键盘走查（在桌面视口从页面顶部开始按 Tab）
    console.log('[2/3] 键盘 Tab 走查');
    await setViewport(cdp, 1280, 800);
    await evalJs(cdp, `document.body.focus(); window.scrollTo(0, 0);`);
    const steps = [];
    for (let i = 1; i <= 6; i++) {
      const state = await tapTab(cdp);
      steps.push({ step: i, ...state });
      console.log(`  Tab ${i}: <${state.tag}> id=${state.id ?? '-'} aria-label=${state.ariaLabel ?? '-'} outline=${state.outline}`);
      if (state.id === 'username') {
        await screenshot(cdp, 'keyboard-focus.png');
      }
    }
    writeFileSync(join(OUT, 'keyboard-walkthrough.json'), JSON.stringify({
      url: BASE + '/login',
      viewport: '1280x800',
      note: 'Tab 路径覆盖跳过导航链接、主导航、登录表单控件；outline 为 computed style',
      steps,
    }, null, 2));

    // 3. 登录态下三视口作业列表页截图
    console.log('[3/3] 三视口作业列表页（教师登录态）');
    await evalJs(cdp, `(async () => {
      const r = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: 'teacher', password: '123456' }),
      });
      const data = await r.json();
      localStorage.setItem('currentUser', JSON.stringify(data));
      location.href = '/assignments';
      return true;
    })()`);
    await waitFor(cdp, `!!document.querySelector('#assignment-search') && document.querySelectorAll('#assignment-results article.card').length > 0 && document.querySelectorAll('.stat-card[data-stat]').length > 0`);
    for (const vp of VIEWPORTS) {
      await setViewport(cdp, vp.width, vp.height);
      await sleep(250);
      await screenshot(cdp, `assignments-${vp.name}.png`);
    }
    console.log('证据生成完成。');
  } finally {
    cdp?.close();
    if (edge) edge.kill('SIGKILL');
    await sleep(500);
    // Windows 上 Crashpad 文件可能短暂占用，清理失败不影响证据产出
    try {
      rmSync(userDataDir, { recursive: true, force: true });
    } catch {
      console.warn('临时浏览器配置目录稍后可由系统清理:', userDataDir);
    }
  }
}

main().catch((err) => {
  console.error('证据生成失败:', err);
  process.exit(1);
});
