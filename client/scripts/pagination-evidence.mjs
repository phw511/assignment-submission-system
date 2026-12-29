/**
 * 分页与排序证据采集脚本
 *
 * 运行：node client/scripts/pagination-evidence.mjs
 * 前提：npm run dev 已启动（前端 4200 / 后端 3000）
 * 产出：docs/evidence/pagination-result.png、pagination-walkthrough.json
 *
 * 验证链路：翻页按钮 → GET /api/assignments?page=2... → 列表与页码同步更新；
 *          排序下拉 → GET /api/assignments?sort=deadline_asc... → 首条作业与接口返回一致。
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
const PORT = 9340;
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

async function snapshot(cdp, phase) {
  return evalJs(cdp, `(() => ({
    phase: ${JSON.stringify(phase)},
    countText: document.querySelector('.result-count')?.textContent.trim() ?? null,
    pageInfo: document.querySelector('.pagination-info')?.textContent.trim() ?? null,
    cards: document.querySelectorAll('#assignment-results article.card').length,
    sort: document.querySelector('#assignment-sort')?.value ?? null,
    titles: Array.from(document.querySelectorAll('#assignment-results .assignment-item-title a')).map(a => a.textContent.trim()),
    links: Array.from(document.querySelectorAll('#assignment-results .assignment-item-title a')).map(a => a.getAttribute('href')),
    prevDisabled: document.querySelectorAll('.pagination button')[0]?.disabled ?? null,
    nextDisabled: document.querySelectorAll('.pagination button')[1]?.disabled ?? null,
  }))()`);
}

async function main() {
  const userDataDir = mkdtempSync(join(tmpdir(), 'edge-pagination-'));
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

    await evalJs(cdp, `(async () => {
      const r = await fetch('/api/auth/login', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: 'teacher', password: '123456' }),
      });
      localStorage.setItem('currentUser', JSON.stringify(await r.json()));
      return true;
    })()`);
    await cdp.send('Page.navigate', { url: BASE + '/assignments' });
    await waitFor(cdp, `document.querySelectorAll('#assignment-results article.card').length > 0 && !!document.querySelector('.pagination')`);

    const steps = [];
    steps.push(await snapshot(cdp, '初始加载（第 1 页，默认最新发布）'));

    // 下一页
    await evalJs(cdp, `Array.from(document.querySelectorAll('.pagination button')).find(b => b.textContent.includes('下一页')).click(), true`);
    await waitFor(cdp, `(document.querySelector('.pagination-info')?.textContent ?? '').includes('第 2 /')`);
    steps.push(await snapshot(cdp, '点击「下一页」'));
    if (steps[1].links[0] === steps[0].links[0]) throw new Error('第 2 页内容未变化');
    if (steps[1].links.some((href) => steps[0].links.includes(href))) throw new Error('第 1、2 页存在重复作业');

    // 截图：滚到底部展示分页条与第 2 页卡片
    await evalJs(cdp, `window.scrollTo(0, document.body.scrollHeight), true`);
    await sleep(300);
    const { data } = await cdp.send('Page.captureScreenshot', { format: 'png' });
    writeFileSync(join(OUT, 'pagination-result.png'), Buffer.from(data, 'base64'));

    // 上一页
    await evalJs(cdp, `Array.from(document.querySelectorAll('.pagination button')).find(b => b.textContent.includes('上一页')).click(), true`);
    await waitFor(cdp, `(document.querySelector('.pagination-info')?.textContent ?? '').includes('第 1 /')`);
    steps.push(await snapshot(cdp, '点击「上一页」返回第 1 页'));

    // 切换排序为截止时间最近
    await evalJs(cdp, `(() => {
      const sel = document.querySelector('#assignment-sort');
      sel.value = 'deadline_asc';
      sel.dispatchEvent(new Event('change'));
      return true;
    })()`);
    await waitFor(cdp, `document.querySelector('#assignment-sort')?.value === 'deadline_asc' && document.querySelectorAll('#assignment-results article.card').length > 0`);
    await sleep(300);
    const sorted = await snapshot(cdp, '排序切换为「截止时间最近」');
    const apiFirst = await evalJs(cdp, `(async () => {
      const r = await fetch('/api/assignments?page=1&pageSize=10&sort=deadline_asc', {
        headers: { Authorization: 'Bearer ' + JSON.parse(localStorage.getItem('currentUser')).token },
      });
      const d = await r.json();
      return { title: d.data[0]?.title ?? null, id: d.data[0]?.id ?? null, page: d.page, pageSize: d.pageSize };
    })()`);
    sorted.apiFirstTitle = apiFirst.title;
    sorted.apiFirstLink = '/assignments/' + apiFirst.id;
    if (sorted.links[0] !== sorted.apiFirstLink) throw new Error(`排序后首条与接口返回不一致: DOM=${sorted.links[0]} API=${sorted.apiFirstLink}`);
    steps.push(sorted);

    writeFileSync(join(OUT, 'pagination-walkthrough.json'), JSON.stringify({
      url: BASE + '/assignments',
      capturedAt: new Date().toISOString(),
      mechanism: 'GET /api/assignments?page=&pageSize=&sort= → AssignmentService.totalPages computed → 模板页码与禁用态；排序/翻页/搜索均从第 1 页重新查询',
      steps,
    }, null, 2));

    for (const s of steps) {
      console.log(`  [${s.phase}] count=${s.countText}, page=${s.pageInfo}, cards=${s.cards}, sort=${s.sort}, first=${s.titles[0]}`);
    }
    console.log('分页排序证据生成完成。');
  } finally {
    cdp?.close();
    if (edge) edge.kill('SIGKILL');
    await sleep(500);
    try { rmSync(userDataDir, { recursive: true, force: true }); } catch { /* 忽略占用 */ }
  }
}

main().catch((err) => { console.error('分页排序证据生成失败:', err); process.exit(1); });