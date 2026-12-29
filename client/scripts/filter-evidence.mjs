/**
 * 实践 3：关键词过滤器 Event → State → Render 证据采集脚本
 *
 * 运行：node client/scripts/filter-evidence.mjs
 * 前提：npm run dev 已启动（前端 4200 / 后端 3000）
 * 产出：docs/evidence/filter-walkthrough.json、filter-result.png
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
const PORT = 9334;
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
    } catch { /* 等待浏览器 */ }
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
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.text);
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

async function snapshot(cdp, label) {
  return evalJs(cdp, `(() => ({
    phase: ${JSON.stringify(label)},
    keyword: document.querySelector('#assignment-search')?.value ?? null,
    countText: document.querySelector('.result-count')?.textContent.trim() ?? null,
    renderedCards: document.querySelectorAll('#assignment-results article.card').length,
    emptyHint: document.querySelector('#assignment-results .state-title')?.textContent.trim() ?? null,
    titles: Array.from(document.querySelectorAll('#assignment-results .assignment-item-title a')).map(a => a.textContent.trim()),
  }))()`);
}

async function typeKeyword(cdp, text) {
  await evalJs(cdp, `(() => {
    const input = document.querySelector('#assignment-search');
    input.focus();
    input.select();
    return true;
  })()`);
  // 发送真实 input 事件，模拟用户输入
  if (text.length > 0) {
    await cdp.send('Input.insertText', { text });
  } else {
    await cdp.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Backspace', code: 'Backspace', windowsVirtualKeyCode: 8 });
    await cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Backspace', code: 'Backspace', windowsVirtualKeyCode: 8 });
  }
  // 关键词检索走服务端：输入防抖 250ms + 一次 HTTP 往返，等待结果稳定
  await sleep(700);
}

async function main() {
  const userDataDir = mkdtempSync(join(tmpdir(), 'edge-filter-'));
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
    await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false });
    await waitFor(cdp, `!!document.querySelector('#username')`);

    await evalJs(cdp, `(async () => {
      const r = await fetch('/api/auth/login', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: 'teacher', password: '123456' }),
      });
      const data = await r.json();
      localStorage.setItem('currentUser', JSON.stringify(data));
      location.href = '/assignments';
      return true;
    })()`);
    await waitFor(cdp, `!!document.querySelector('#assignment-search') && document.querySelectorAll('#assignment-results article.card').length > 0`);

    const steps = [];
    steps.push(await snapshot(cdp, '初始加载'));

    // 选择一个真实存在的标题片段作为关键词
    const firstTitle = steps[0].titles[0];
    const keyword = firstTitle.slice(0, 4);
    await typeKeyword(cdp, keyword);
    steps.push(await snapshot(cdp, `输入关键词「${keyword}」`));
    const { data } = await cdp.send('Page.captureScreenshot', { format: 'png' });
    writeFileSync(join(OUT, 'filter-result.png'), Buffer.from(data, 'base64'));

    await typeKeyword(cdp, '不存在的关键词ZZZ');
    steps.push(await snapshot(cdp, '输入无匹配关键词'));

    await typeKeyword(cdp, '');
    steps.push(await snapshot(cdp, '清空搜索框'));

    writeFileSync(join(OUT, 'filter-walkthrough.json'), JSON.stringify({
      url: BASE + '/assignments',
      mechanism: 'Event(input) -> State(_keyword signal) -> 防抖 250ms -> GET /api/assignments?keyword=...（服务端检索）-> Render(@for / @empty)',
      steps,
    }, null, 2));
    for (const s of steps) {
      console.log(`  ${s.phase}: keyword=${JSON.stringify(s.keyword)}, count=${s.countText}, cards=${s.renderedCards}, empty=${s.emptyHint ?? '-'}`);
    }
    console.log('过滤器证据生成完成。');
  } finally {
    cdp?.close();
    if (edge) edge.kill('SIGKILL');
    await sleep(500);
    try { rmSync(userDataDir, { recursive: true, force: true }); } catch { /* 忽略占用 */ }
  }
}

main().catch((err) => { console.error('过滤器证据生成失败:', err); process.exit(1); });
