/**
 * 实践 6：表单 201 / 400 / 409 处理证据采集脚本
 *
 * 运行：node client/scripts/form-error-evidence.mjs
 * 前提：npm run dev 已启动，且学生账号已在作业 #2 提交过（用于真实 409）
 * 产出：docs/evidence/form-error-{400,409}.png、form-error-walkthrough.json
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
const PORT = 9335;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function cdpClient(wsUrl) {
  const ws = new WebSocket(wsUrl);
  let seq = 0;
  const pending = new Map();
  const listeners = new Map();
  ws.addEventListener('message', (e) => {
    const msg = JSON.parse(e.data);
    if (msg.id && pending.has(msg.id)) {
      const { resolve: res, reject: rej } = pending.get(msg.id);
      pending.delete(msg.id);
      msg.error ? rej(new Error(msg.error.message)) : res(msg.result);
    } else if (msg.method && listeners.has(msg.method)) {
      listeners.get(msg.method).forEach((fn) => fn(msg.params));
    }
  });
  return {
    ready: new Promise((res, rej) => {
      ws.addEventListener('open', res, { once: true });
      ws.addEventListener('error', rej, { once: true });
    }),
    on(method, fn) {
      if (!listeners.has(method)) listeners.set(method, []);
      listeners.get(method).push(fn);
    },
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
      if (r.ok) return;
    } catch { /* 等待浏览器 */ }
    await sleep(200);
  }
  throw new Error('Edge 调试端口未就绪');
}

async function evalJs(cdp, expression) {
  const r = await cdp.send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.text);
  return r.result.value;
}

async function waitFor(cdp, expression, timeout = 10000) {
  const start = Date.now();
  while (Date.now() - start < timeout) {
    if (await evalJs(cdp, expression)) return;
    await sleep(150);
  }
  const diag = await evalJs(cdp, `({ url: location.href, text: document.body.innerText.slice(0, 200) })`).catch(() => null);
  throw new Error('等待条件超时: ' + expression + ' | 当前页面: ' + JSON.stringify(diag));
}

async function loginAndGo(cdp, username, path) {
  await evalJs(cdp, `(async () => {
    const r = await fetch('/api/auth/login', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: ${JSON.stringify(username)}, password: '123456' }),
    });
    localStorage.setItem('currentUser', JSON.stringify(await r.json()));
    location.href = ${JSON.stringify(path)};
    return true;
  })()`);
  await sleep(600);
}

async function readErrorBox(cdp) {
  return evalJs(cdp, `(() => {
    const box = document.querySelector('.error-box[data-error-status]');
    if (!box) return null;
    return {
      status: box.getAttribute('data-error-status'),
      text: box.textContent.replace(/\\s+/g, ' ').trim(),
    };
  })()`);
}

async function capture(cdp, filename) {
  const { data } = await cdp.send('Page.captureScreenshot', { format: 'png' });
  writeFileSync(join(OUT, filename), Buffer.from(data, 'base64'));
}

async function main() {
  const userDataDir = mkdtempSync(join(tmpdir(), 'edge-form-'));
  let edge, cdp;
  try {
    edge = spawn(EDGE, [
      '--headless=new', '--disable-gpu', '--no-sandbox', '--hide-scrollbars',
      `--remote-debugging-port=${PORT}`, `--user-data-dir=${userDataDir}`, 'about:blank',
    ], { stdio: 'ignore' });
    await waitForEndpoint();
    const target = await (await fetch(`http://127.0.0.1:${PORT}/json/new?${encodeURIComponent(BASE + '/login')}`, { method: 'PUT' })).json();
    cdp = cdpClient(target.webSocketDebuggerUrl);
    await cdp.ready;
    await cdp.send('Page.enable');
    await cdp.send('Runtime.enable');
    await cdp.send('Log.enable');
    cdp.on('Runtime.exceptionThrown', (p) => console.error('[页面异常]', p.exceptionDetails.text, p.exceptionDetails.exception?.description ?? ''));
    cdp.on('Log.entryAdded', (p) => { if (p.entry.level === 'error') console.error('[控制台]', p.entry.text); });
    await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false });
    await waitFor(cdp, `!!document.querySelector('#username')`);

    const steps = [];

    // 场景 A：学生重复提交 → 真实后端 409 CONFLICT
    // 由教师创建一条测试作业，学生先静默提交一次（模拟另一标签页并发提交），再在 UI 提交
    await loginAndGo(cdp, 'teacher', '/assignments');
    const targetId = await evalJs(cdp, `(async () => {
      const headers = {
        'Content-Type': 'application/json',
        Authorization: 'Bearer ' + JSON.parse(localStorage.getItem('currentUser')).token,
      };
      const r = await fetch('/api/assignments', {
        method: 'POST', headers,
        body: JSON.stringify({
          title: '表单错误处理验证_' + Date.now(),
          description: '用于验证 409 重复提交冲突提示',
          deadline: new Date(Date.now() + 7 * 86400000).toISOString(),
        }),
      });
      const data = await r.json();
      return r.status === 201 ? data.id : null;
    })()`);
    if (!targetId) throw new Error('创建 409 验证作业失败');
    await loginAndGo(cdp, 'student', '/assignments');
    await waitFor(cdp, `!!document.querySelector('#assignment-search')`);
    await cdp.send('Page.navigate', { url: `${BASE}/assignments/${targetId}` });
    await waitFor(cdp, `!!document.querySelector('#content')`);
    const silentRes = await evalJs(cdp, `(async () => {
      const r = await fetch('/api/assignments/${targetId}/submissions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer ' + JSON.parse(localStorage.getItem('currentUser')).token,
        },
        body: JSON.stringify({ content: '并发提交（模拟另一标签页）' }),
      });
      return r.status;
    })()`);
    await evalJs(cdp, `(() => { const ta = document.querySelector('#content'); ta.focus(); return true; })()`);
    await cdp.send('Input.insertText', { text: '再次提交以触发 409 冲突提示' });
    await sleep(150);
    const clickInfo = await evalJs(cdp, `(() => {
      const b = document.querySelector('button[type="submit"]');
      if (!b) return { ok: false, text: document.body.innerText.slice(0, 300) };
      b.click();
      return { ok: true, disabled: b.disabled };
    })()`);
    console.log('  409 提交按钮:', clickInfo);
    await waitFor(cdp, `!!document.querySelector('.error-box[data-error-status="409"]')`);
    const err409 = await readErrorBox(cdp);
    steps.push({
      scenario: '学生重复提交（真实后端响应，前置并发提交状态 ' + silentRes + '）',
      assignmentId: targetId,
      expected: 409,
      ...err409,
    });
    await capture(cdp, 'form-error-409.png');
    console.log('  ✓ 409:', err409.text);

    // 场景 B：教师发布作业 → 拦截返回 400 VALIDATION_ERROR（前端已有未来时间校验）
    await cdp.send('Fetch.enable', {
      patterns: [{ urlPattern: '*/api/assignments', requestStage: 'Request' }],
    });
    cdp.on('Fetch.requestPaused', async (params) => {
      if (params.request.method === 'POST') {
        const body = JSON.stringify({ error: 'VALIDATION_ERROR', message: '截止时间必须为未来时间' });
        await cdp.send('Fetch.fulfillRequest', {
          requestId: params.requestId,
          responseCode: 400,
          responseHeaders: [{ name: 'Content-Type', value: 'application/json' }],
          body: Buffer.from(body).toString('base64'),
        });
      } else {
        await cdp.send('Fetch.continueRequest', { requestId: params.requestId });
      }
    });
    await loginAndGo(cdp, 'teacher', '/assignments/new');
    await waitFor(cdp, `!!document.querySelector('#title')`);
    const future = new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 16);
    await evalJs(cdp, `(() => {
      const set = (sel, val) => {
        const el = document.querySelector(sel);
        el.value = val;
        el.dispatchEvent(new Event('input', { bubbles: true }));
      };
      set('#title', '表单 400 校验测试');
      set('#description', '验证 VALIDATION_ERROR 的友好提示');
      set('#deadline', ${JSON.stringify(future)});
      return true;
    })()`);
    await sleep(150);
    const click400 = await evalJs(cdp, `(() => {
      const b = document.querySelector('button[type="submit"]');
      if (!b) return { ok: false, text: document.body.innerText.slice(0, 300) };
      b.click();
      return { ok: true, disabled: b.disabled };
    })()`);
    console.log('  400 提交按钮:', click400);
    await waitFor(cdp, `!!document.querySelector('.error-box[data-error-status="400"]')`);
    const err400 = await readErrorBox(cdp);
    steps.push({ scenario: '教师发布作业校验失败（400 响应）', expected: 400, ...err400 });
    await capture(cdp, 'form-error-400.png');
    console.log('  ✓ 400:', err400.text);

    writeFileSync(join(OUT, 'form-error-walkthrough.json'), JSON.stringify({
      note: '201 成功走列表跳转；400 与 409 由 mapFormError 映射为 message + hint 并标记 data-error-status',
      steps,
    }, null, 2));
    console.log('表单错误证据生成完成。');
  } finally {
    cdp?.close();
    if (edge) edge.kill('SIGKILL');
    await sleep(500);
    try { rmSync(userDataDir, { recursive: true, force: true }); } catch { /* 忽略占用 */ }
  }
}

main().catch((err) => { console.error('表单错误证据生成失败:', err); process.exit(1); });
