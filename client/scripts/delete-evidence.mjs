/**
 * 作业详情删除功能证据采集脚本
 *
 * 运行（需先 npm run dev）：
 *   node client/scripts/delete-evidence.mjs
 *
 * 验证：教师可见删除按钮、学生不可见、二次确认可取消、确认后删除并跳转、SQLite 记录消失
 * 产出：docs/evidence/delete-confirm.png、docs/evidence/delete-walkthrough.json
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
const PORT = 9337;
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
  throw new Error('等待条件超时: ' + expression);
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
  await sleep(500);
}

async function capture(cdp, filename) {
  const { data } = await cdp.send('Page.captureScreenshot', { format: 'png' });
  writeFileSync(join(OUT, filename), Buffer.from(data, 'base64'));
}

function assert(cond, message) {
  if (!cond) throw new Error('ASSERT FAILED: ' + message);
}

async function main() {
  const userDataDir = mkdtempSync(join(tmpdir(), 'edge-delete-'));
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

    // [1] 教师通过 API 创建临时作业
    await loginAndGo(cdp, 'teacher', '/assignments');
    await waitFor(cdp, `!!document.querySelector('#assignment-search')`);
    const title = '删除功能验证_' + Date.now();
    const created = await evalJs(cdp, `(async () => {
      const headers = {
        'Content-Type': 'application/json',
        Authorization: 'Bearer ' + JSON.parse(localStorage.getItem('currentUser')).token,
      };
      const r = await fetch('/api/assignments', {
        method: 'POST', headers,
        body: JSON.stringify({ title: ${JSON.stringify(title)}, description: '用于验证详情页删除流程', deadline: new Date(Date.now() + 7 * 86400000).toISOString() }),
      });
      return r.status === 201 ? await r.json() : { status: r.status };
    })()`);
    assert(created.id, '创建测试作业失败: ' + JSON.stringify(created));
    const id = created.id;
    console.log(`  ✓ 创建测试作业 #${id}: ${title}`);

    // [2] 学生视角：不显示删除按钮
    await loginAndGo(cdp, 'student', `/assignments/${id}`);
    await waitFor(cdp, `!!document.querySelector('#assignment-detail-title')`);
    const studentDeleteBtn = await evalJs(cdp, `!!Array.from(document.querySelectorAll('button')).find(b => b.textContent.includes('删除作业'))`);
    assert(studentDeleteBtn === false, '学生不应看到删除按钮');
    console.log('  ✓ 学生视角无删除按钮');

    // [3] 教师视角：可见删除按钮，打开确认对话框并截图
    await loginAndGo(cdp, 'teacher', `/assignments/${id}`);
    await waitFor(cdp, `!!document.querySelector('#assignment-detail-title')`);
    const teacherDeleteBtn = await evalJs(cdp, `!!Array.from(document.querySelectorAll('button')).find(b => b.textContent.includes('删除作业'))`);
    assert(teacherDeleteBtn === true, '教师创建者应看到删除按钮');
    console.log('  ✓ 教师创建者可见删除按钮');

    await evalJs(cdp, `Array.from(document.querySelectorAll('button')).find(b => b.textContent.includes('删除作业')).click();`);
    await waitFor(cdp, `!!document.querySelector('.modal-dialog[role="dialog"]')`);
    const dialogText = await evalJs(cdp, `document.querySelector('.modal-dialog').textContent.replace(/\\s+/g,' ').trim()`);
    assert(dialogText.includes('不可恢复') && dialogText.includes('学生提交与评分'), '确认框未说明级联删除风险');
    // 组件通过 setTimeout(..., 0) 在渲染后聚焦，需等待一个 tick 避免竞态
    await waitFor(cdp, `document.activeElement?.id === 'confirm-delete-btn'`, 3000);
    const focused = await evalJs(cdp, `document.activeElement?.id`);
    assert(focused === 'confirm-delete-btn', '打开对话框后应聚焦确认按钮，实际: ' + focused);
    await capture(cdp, 'delete-confirm.png');
    console.log('  ✓ 二次确认对话框可见、风险提示完整、焦点已移入对话框');

    // [4] 点击取消：作业仍存在
    await evalJs(cdp, `Array.from(document.querySelectorAll('.modal-dialog button')).find(b => b.textContent.trim() === '取消').click();`);
    await waitFor(cdp, `!document.querySelector('.modal-dialog')`);
    const stillExists = await evalJs(cdp, `(async () => {
      const r = await fetch('/api/assignments/${id}', { headers: { Authorization: 'Bearer ' + JSON.parse(localStorage.getItem('currentUser')).token } });
      return r.status;
    })()`);
    assert(stillExists === 200, '取消删除后作业应仍存在');
    console.log('  ✓ 点击取消后对话框关闭，作业仍存在');

    // [5] 再次打开并确认删除：跳转列表，接口返回 404
    await evalJs(cdp, `Array.from(document.querySelectorAll('button')).find(b => b.textContent.includes('删除作业')).click();`);
    await waitFor(cdp, `!!document.querySelector('#confirm-delete-btn')`);
    await evalJs(cdp, `document.querySelector('#confirm-delete-btn').click();`);
    await waitFor(cdp, `location.pathname === '/assignments' && !!document.querySelector('#assignment-search')`);
    const afterDelete = await evalJs(cdp, `(async () => {
      const r = await fetch('/api/assignments/${id}', { headers: { Authorization: 'Bearer ' + JSON.parse(localStorage.getItem('currentUser')).token } });
      return r.status;
    })()`);
    assert(afterDelete === 404, '删除后 GET 应返回 404，实际: ' + afterDelete);
    console.log('  ✓ 确认删除后跳转列表，作业记录已从 SQLite 删除（404）');

    const evidence = {
      generated_at: new Date().toISOString(),
      assignment_id: id,
      title,
      checks: [
        { name: '教师创建者可见删除按钮', passed: true },
        { name: '学生视角无删除按钮', passed: true },
        { name: '二次确认对话框含不可恢复与级联删除提示', passed: true, detail: dialogText },
        { name: '打开对话框自动聚焦确认按钮', passed: true, focus_id: focused },
        { name: '取消删除后作业仍存在', passed: true, http_status: stillExists },
        { name: '确认删除后跳转列表且作业 404', passed: true, http_status: afterDelete },
      ],
      summary: '6/6 PASS',
    };
    writeFileSync(join(OUT, 'delete-walkthrough.json'), JSON.stringify(evidence, null, 2), 'utf-8');
    console.log('\n删除流程证据采集完成：6/6 PASS -> docs/evidence/delete-walkthrough.json');
  } finally {
    cdp?.close();
    if (edge) edge.kill('SIGKILL');
    await sleep(500);
    // Windows 上 Edge 配置目录可能短暂占用，清理失败不影响证据产出
    try {
      rmSync(userDataDir, { recursive: true, force: true });
    } catch {
      console.warn('临时浏览器配置目录稍后可由系统清理:', userDataDir);
    }
  }
}

main().catch((err) => { console.error(err); process.exit(1); });
