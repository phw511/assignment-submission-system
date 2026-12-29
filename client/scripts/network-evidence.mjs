/**
 * 实践 1：浏览器 Network 请求观察记录采集脚本
 *
 * 运行：node client/scripts/network-evidence.mjs
 * 前提：npm run dev 已启动（前端 4200 / 后端 3000）
 * 产出：docs/evidence/practice-01-network.json
 *
 * 做法：Edge 无头模式打开登录页，像用户一样输入账号密码并点击「登录」，
 * 用 CDP Network 域记录浏览器真实发出的请求（URL / Method / Status / Content-Type / 响应体）。
 * 报告文档：docs/practice-01-network.md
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

/** 隐藏 JWT 中段，避免把可用令牌写进证据文件 */
const maskToken = (s) => s.replace(/(eyJ[\w-]{10})[\w.-]+/g, '$1...<已截断>');

async function main() {
  const userDataDir = mkdtempSync(join(tmpdir(), 'edge-net-'));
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

    /** @type {Map<string, any>} */
    const records = new Map();
    cdp = cdpClient(target.webSocketDebuggerUrl, (msg) => {
      const p = msg.params;
      if (msg.method === 'Network.requestWillBeSent') {
        const r = records.get(p.requestId) ?? {};
        r.requestId = p.requestId;
        r.url = p.request.url;
        r.method = p.request.method;
        r.requestHeaders = p.request.headers;
        r.postData = p.request.postData ?? null;
        r.type = p.type;
        records.set(p.requestId, r);
      } else if (msg.method === 'Network.responseReceived') {
        const r = records.get(p.requestId);
        if (!r) return;
        r.status = p.response.status;
        r.statusText = p.response.statusText;
        r.mimeType = p.response.mimeType;
        r.responseHeaders = p.response.headers;
        r.protocol = p.response.protocol;
        r.remoteIPAddress = p.response.remoteIPAddress;
        r.remotePort = p.response.remotePort;
        r.encodedDataLength = p.response.encodedDataLength;
      } else if (msg.method === 'Network.loadingFinished') {
        const r = records.get(p.requestId);
        if (r) r.loadingFinished = true;
      }
    });

    await cdp.ready;
    await cdp.send('Page.enable');
    await cdp.send('Runtime.enable');
    await cdp.send('Network.enable');
    await cdp.send('Network.setCacheDisabled', { cacheDisabled: true });
    await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false });

    await cdp.send('Page.navigate', { url: BASE + '/login' });
    await waitFor(cdp, `!!document.querySelector('#username')`);

    // 像用户一样输入并点击登录
    await evalJs(cdp, `document.querySelector('#username').focus(), true`);
    await cdp.send('Input.insertText', { text: 'student' });
    await evalJs(cdp, `document.querySelector('#password').focus(), true`);
    await cdp.send('Input.insertText', { text: '123456' });
    await evalJs(cdp, `document.querySelector('button[type="submit"]').click(), true`);

    await waitFor(cdp, `location.pathname === '/assignments' && document.querySelectorAll('#assignment-results article.card').length > 0`);
    await sleep(400); // 等 loadingFinished 事件收尾

    // 取 API 请求的响应体（页面会话仍然存活，可以调用 getResponseBody）
    const keep = [];
    for (const r of records.values()) {
      if (!/\/api\//.test(r.url)) continue;
      let body = null;
      try {
        const res = await cdp.send('Network.getResponseBody', { requestId: r.requestId });
        body = res.base64Encoded ? Buffer.from(res.body, 'base64').toString('utf8') : res.body;
      } catch { /* 个别请求可能已回收响应体，忽略 */ }
      let responseBody = body ? maskToken(body) : null;
      // 列表响应体较大：分页结构只保留摘要与首条示例，避免把整张作业表写进证据文件
      if (body && body.length > 400) {
        try {
          const parsed = JSON.parse(body);
          if (Array.isArray(parsed)) {
            responseBody = JSON.stringify({
              说明: `响应体为数组，共 ${parsed.length} 条，此处保留第 1 条示例`,
              示例: parsed[0] ?? null,
            });
          } else if (parsed && Array.isArray(parsed.data)) {
            responseBody = JSON.stringify({
              说明: `响应体为分页结构：共 ${parsed.total} 条，当前第 ${parsed.page} 页，每页 ${parsed.pageSize} 条，本页 ${parsed.data.length} 条，此处保留第 1 条示例`,
              示例: parsed.data[0] ?? null,
            });
          }
        } catch { /* 非 JSON 则原样保留 */ }
      }
      keep.push({
        url: r.url,
        method: r.method,
        status: r.status ?? null,
        statusText: r.statusText ?? null,
        mimeType: r.mimeType ?? null,
        contentTypeHeader: r.responseHeaders?.['content-type'] ?? r.responseHeaders?.['Content-Type'] ?? null,
        requestContentType: r.requestHeaders?.['Content-Type'] ?? r.requestHeaders?.['content-type'] ?? null,
        requestBody: r.postData ? maskToken(r.postData.replace(/"password"\s*:\s*"[^"]*"/, '"password":"******"')) : null,
        responseHeaders: r.responseHeaders ?? null,
        responseBody,
        protocol: r.protocol ?? null,
        remoteIPAddress: r.remoteIPAddress ?? null,
        remotePort: r.remotePort ?? null,
      });
    }

    const doc = {
      capturedAt: new Date().toISOString(),
      page: BASE + '/login',
      scenario: '打开登录页 → 输入 student / 123456 → 点击「登录」→ 跳转 /assignments',
      note: '由 Edge 无头浏览器 + CDP Network 域采集的真实请求；token 与密码已脱敏',
      requests: keep,
    };
    writeFileSync(join(OUT, 'practice-01-network.json'), JSON.stringify(doc, null, 2));

    for (const r of keep) {
      console.log(`${r.method} ${r.url} → ${r.status} ${r.mimeType}`);
    }
    console.log('Network 观察记录生成完成。');
  } finally {
    cdp?.close();
    if (edge) edge.kill('SIGKILL');
    await sleep(500);
    try { rmSync(userDataDir, { recursive: true, force: true }); } catch { /* 忽略占用 */ }
  }
}

main().catch((err) => { console.error('Network 证据生成失败:', err); process.exit(1); });