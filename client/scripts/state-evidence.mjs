/**
 * 实践 4：异步列表四种 UI 状态（loading / success / empty / error）证据采集脚本
 *
 * 运行：node client/scripts/state-evidence.mjs
 * 前提：npm run dev 已启动（前端 4200 / 后端 3000）
 * 产出：docs/evidence/state-*.png、docs/evidence/state-walkthrough.json
 *
 * 做法：用 CDP 的 Fetch 域拦截浏览器发出的 GET /api/assignments 请求，
 * 分别「挂起（观察 loading）」「返回 { data: [], total: 0 }（观察 empty）」「返回 500（观察 error）」
 * 「正常放行（观察 success）」，再在真实页面里读取 DOM 验证界面渲染结果。
 * 这样不改业务代码、不依赖手工断网，四种状态都可重复复现。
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
const PORT = 9336;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const b64 = (s) => Buffer.from(s, 'utf8').toString('base64');

function cdpClient(wsUrl, onEvent) {
  const ws = new WebSocket(wsUrl);
  let seq = 0;
  const pending = new Map();
  ws.addEventListener('message', (e) => {
    const msg = JSON.parse(e.data);
    if (msg.id && pending.has(msg.id)) {
      const { resolve: res, reject: rej } = pending.get(msg.id);
      pending.delete(msg.id);
      msg.error ? rej(new Error(msg.error.message)) : res(msg.result);
    } else if (msg.method && onEvent) {
      onEvent(msg);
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
    await sleep(120);
  }
  throw new Error('等待条件超时: ' + expression);
}

/** 读取当前页面上「结果区」的渲染状态 */
async function snapshot(cdp, name, note) {
  return evalJs(cdp, `(() => {
    const box = document.querySelector('#assignment-results .state-box');
    const title = box?.querySelector('.state-title')?.textContent.trim() ?? null;
    const desc = box?.querySelector('.state-desc')?.textContent.trim() ?? null;
    return {
      scenario: ${JSON.stringify(name)},
      note: ${JSON.stringify(note)},
      shownTitle: title,
      shownDesc: desc,
      ariaRole: box ? (box.getAttribute('role') ?? null) : null,
      isErrorAlert: box ? (box.getAttribute('role') === 'alert') : false,
      hasRetryButton: box ? !!box.querySelector('button') : false,
      renderedCards: document.querySelectorAll('#assignment-results article.card').length,
      countText: document.querySelector('.result-count')?.textContent.trim() ?? null,
    };
  })()`);
}

async function screenshot(cdp, filename) {
  const { data } = await cdp.send('Page.captureScreenshot', { format: 'png' });
  writeFileSync(join(OUT, filename), Buffer.from(data, 'base64'));
}

async function main() {
  const userDataDir = mkdtempSync(join(tmpdir(), 'edge-state-'));
  let edge, cdp;
  try {
    edge = spawn(EDGE, [
      '--headless=new', '--disable-gpu', '--no-sandbox', '--hide-scrollbars',
      `--remote-debugging-port=${PORT}`, `--user-data-dir=${userDataDir}`, 'about:blank',
    ], { stdio: 'ignore' });
    await waitForEndpoint();
    const target = await (await fetch(
      `http://127.0.0.1:${PORT}/json/new?${encodeURIComponent(BASE + '/login')}`, { method: 'PUT' },
    )).json();

    // 拦截模式：normal 正常放行 | hold 挂起 GET（观察 loading）| empty 返回 [] | error 返回 500
    const mode = { current: 'normal', held: null };
    let heldWaiter = null;

    cdp = cdpClient(target.webSocketDebuggerUrl, (msg) => {
      if (msg.method !== 'Fetch.requestPaused') return;
      const { requestId, request } = msg.params;
      const isListGet = request.method === 'GET' && /api\/assignments(\?|$)/.test(request.url);
      if (!isListGet || mode.current === 'normal') {
        cdp.send('Fetch.continueRequest', { requestId }).catch(() => {});
        return;
      }
      if (mode.current === 'hold') {
        mode.held = requestId;
        heldWaiter?.();
        return;
      }
      if (mode.current === 'empty') {
        cdp.send('Fetch.fulfillRequest', {
          requestId,
          responseCode: 200,
          responseHeaders: [{ name: 'Content-Type', value: 'application/json; charset=utf-8' }],
          body: b64(JSON.stringify({ data: [], total: 0, page: 1, pageSize: 10 })),
        }).catch(() => {});
        return;
      }
      if (mode.current === 'error') {
        cdp.send('Fetch.fulfillRequest', {
          requestId,
          responseCode: 500,
          responseHeaders: [{ name: 'Content-Type', value: 'application/json; charset=utf-8' }],
          body: b64(JSON.stringify({ error: 'INTERNAL_ERROR', message: '服务器内部错误' })),
        }).catch(() => {});
      }
    });

    await cdp.ready;
    await cdp.send('Page.enable');
    await cdp.send('Runtime.enable');
    await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false });
    await waitFor(cdp, `!!document.querySelector('#username')`);

    // 先以教师账号登录并写入会话（GET 列表的拦截稍后才开启，登录不受影响）
    await evalJs(cdp, `(async () => {
      const r = await fetch('/api/auth/login', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: 'teacher', password: '123456' }),
      });
      const data = await r.json();
      localStorage.setItem('currentUser', JSON.stringify(data));
      return true;
    })()`);

    await cdp.send('Fetch.enable', {
      patterns: [{ urlPattern: '*api/assignments*', requestStage: 'Request' }],
    });

    const steps = [];

    // ===== 1. loading：把 GET 请求挂起，页面停在「加载中」 =====
    mode.current = 'hold';
    mode.held = null;
    await cdp.send('Page.navigate', { url: BASE + '/assignments' });
    if (!mode.held) {
      await new Promise((res) => { heldWaiter = res; setTimeout(res, 8000); });
    }
    await waitFor(cdp, `(document.querySelector('#assignment-results .state-title')?.textContent ?? '').includes('加载中')`);
    steps.push(await snapshot(cdp, 'loading', 'GET /api/assignments 挂起未返回'));
    await screenshot(cdp, 'state-loading.png');

    // 放行被挂起的请求，进入 success
    mode.current = 'normal';
    if (mode.held) {
      await cdp.send('Fetch.continueRequest', { requestId: mode.held }).catch(() => {});
      mode.held = null;
    }
    await waitFor(cdp, `document.querySelectorAll('#assignment-results article.card').length > 0`);
    steps.push(await snapshot(cdp, 'success', 'GET /api/assignments 返回 200 + 分页结构（当前页 10 条）'));
    await screenshot(cdp, 'state-success.png');

    // ===== 2. empty：返回 200 + [] =====
    mode.current = 'empty';
    await cdp.send('Page.navigate', { url: BASE + '/assignments' });
    await waitFor(cdp, `(document.querySelector('#assignment-results .state-title')?.textContent ?? '') === '暂无作业'`);
    steps.push(await snapshot(cdp, 'empty', 'GET /api/assignments 返回 200 + { data: [], total: 0, page: 1, pageSize: 10 }'));
    await screenshot(cdp, 'state-empty.png');

    // ===== 3. error：返回 500 + 统一 Error Model =====
    mode.current = 'error';
    await cdp.send('Page.navigate', { url: BASE + '/assignments' });
    await waitFor(cdp, `document.querySelector('#assignment-results .state-box[role="alert"]') !== null`);
    steps.push(await snapshot(cdp, 'error', 'GET /api/assignments 返回 500 INTERNAL_ERROR'));
    await screenshot(cdp, 'state-error.png');

    // 点击「重试」，后端恢复正常后应回到 success
    mode.current = 'normal';
    await evalJs(cdp, `document.querySelector('#assignment-results .state-box button').click(), true`);
    await waitFor(cdp, `document.querySelectorAll('#assignment-results article.card').length > 0`);
    steps.push(await snapshot(cdp, 'error→重试成功', '点击重试按钮，GET /api/assignments 返回 200 + 分页结构'));

    // ===== 4. success 下筛选无结果：@for ... @empty 渲染 =====
    await evalJs(cdp, `(() => { const i = document.querySelector('#assignment-search'); i.focus(); i.select(); return true; })()`);
    await cdp.send('Input.insertText', { text: '不存在的关键词ZZZ' });
    await waitFor(cdp, `(document.querySelector('#assignment-results .state-title')?.textContent ?? '') === '未找到匹配的作业'`);
    steps.push(await snapshot(cdp, 'success 筛选无结果（@empty）', '关键词「不存在的关键词ZZZ」服务端检索 total=0，@for … @empty 渲染'));
    await screenshot(cdp, 'state-filter-empty.png');

    writeFileSync(join(OUT, 'state-walkthrough.json'), JSON.stringify({
      url: BASE + '/assignments',
      capturedAt: new Date().toISOString(),
      mechanism: 'AssignmentService.state signal: idle → loading → success | empty | error；模板 @switch 渲染四态，@for … @empty 渲染筛选无结果',
      steps,
    }, null, 2));

    for (const s of steps) {
      console.log(`  [${s.scenario}] title=${JSON.stringify(s.shownTitle)}, role=${s.ariaRole}, retry=${s.hasRetryButton}, cards=${s.renderedCards}, count=${s.countText}`);
    }
    console.log('四种状态证据生成完成。');
  } finally {
    cdp?.close();
    if (edge) edge.kill('SIGKILL');
    await sleep(500);
    try { rmSync(userDataDir, { recursive: true, force: true }); } catch { /* 忽略占用 */ }
  }
}

main().catch((err) => { console.error('状态证据生成失败:', err); process.exit(1); });