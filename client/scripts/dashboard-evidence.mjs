/**
 * 数据概览（仪表盘统计卡片）证据采集脚本
 *
 * 运行：node client/scripts/dashboard-evidence.mjs
 * 前提：npm run dev 已启动（前端 4200 / 后端 3000）
 * 产出：docs/evidence/dashboard-teacher.png、dashboard-student.png、dashboard-walkthrough.json
 *
 * 做法：分别以教师、学生账号登录，读取页面上 .stat-card[data-stat] 渲染的标签/数值/说明，
 * 再调用 GET /api/dashboard/stats 核对接口口径与界面显示一致。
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
const PORT = 9338;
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

async function readCards(cdp) {
  return evalJs(cdp, `Array.from(document.querySelectorAll('.stat-card[data-stat]')).map(card => ({
    key: card.getAttribute('data-stat'),
    label: card.querySelector('.stat-label')?.textContent.trim() ?? null,
    value: card.querySelector('.stat-value')?.textContent.trim() ?? null,
    hint: card.querySelector('.stat-hint')?.textContent.trim() ?? null,
  }))`);
}

async function main() {
  const userDataDir = mkdtempSync(join(tmpdir(), 'edge-dashboard-'));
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
    cdp = cdpClient(target.webSocketDebuggerUrl);
    await cdp.ready;
    await cdp.send('Page.enable');
    await cdp.send('Runtime.enable');
    await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false });
    await waitFor(cdp, `!!document.querySelector('#username')`);

    const roles = [
      { username: 'teacher', file: 'dashboard-teacher.png' },
      { username: 'student', file: 'dashboard-student.png' },
    ];
    const results = [];
    for (const role of roles) {
      await evalJs(cdp, `(async () => {
        const r = await fetch('/api/auth/login', {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ username: ${JSON.stringify(role.username)}, password: '123456' }),
        });
        const data = await r.json();
        localStorage.setItem('currentUser', JSON.stringify(data));
        return true;
      })()`);
      await cdp.send('Page.navigate', { url: BASE + '/assignments' });
      await waitFor(cdp, `document.querySelectorAll('.stat-card[data-stat]').length === 4 && !!document.querySelector('#assignment-results article.card')`);
      await sleep(300);

      const cards = await readCards(cdp);
      const api = await evalJs(cdp, `(async () => {
        const r = await fetch('/api/dashboard/stats', {
          headers: { Authorization: 'Bearer ' + JSON.parse(localStorage.getItem('currentUser')).token },
        });
        return await r.json();
      })()`);
      results.push({ role: role.username, screenshot: role.file, cards, api });

      const { data } = await cdp.send('Page.captureScreenshot', { format: 'png' });
      writeFileSync(join(OUT, role.file), Buffer.from(data, 'base64'));
      // 回到登录页，切换下一个角色前清空会话
      await evalJs(cdp, `localStorage.clear(), true`);
      await cdp.send('Page.navigate', { url: BASE + '/login' });
      await waitFor(cdp, `!!document.querySelector('#username')`);
    }

    writeFileSync(join(OUT, 'dashboard-walkthrough.json'), JSON.stringify({
      url: BASE + '/assignments',
      capturedAt: new Date().toISOString(),
      note: 'GET /api/dashboard/stats 按登录角色返回不同统计口径；界面由 DashboardComponent 的 computed 派生为 4 张 stat-card',
      results,
    }, null, 2));

    for (const r of results) {
      console.log(`  [${r.role}] ` + r.cards.map((c) => `${c.label}=${c.value}`).join(' | '));
    }
    console.log('数据概览证据生成完成。');
  } finally {
    cdp?.close();
    if (edge) edge.kill('SIGKILL');
    await sleep(500);
    try { rmSync(userDataDir, { recursive: true, force: true }); } catch { /* 忽略占用 */ }
  }
}

main().catch((err) => { console.error('数据概览证据生成失败:', err); process.exit(1); });