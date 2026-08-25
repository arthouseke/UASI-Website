import { spawn } from 'child_process';
import { mkdtempSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';

const profile = mkdtempSync(join(tmpdir(), 'cdp-fil-'));
const chrome = spawn('C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', [
  '--headless=new', '--remote-debugging-port=9344', '--user-data-dir=' + profile,
  '--no-first-run', '--disable-gpu', '--no-sandbox', 'about:blank',
], { stdio: 'ignore' });
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
try {
  await sleep(2500);
  const created = await (await fetch('http://127.0.0.1:9344/json/new?about:blank', { method: 'PUT' })).json();
  const ws = new WebSocket(created.webSocketDebuggerUrl);
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
  let id = 0; const pending = new Map();
  ws.onmessage = (ev) => { const m = JSON.parse(ev.data); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } };
  const send = (method, params = {}) => new Promise((res) => { const i = ++id; pending.set(i, res); ws.send(JSON.stringify({ id: i, method, params })); });
  const evalJs = async (expr) => (await send('Runtime.evaluate', { expression: expr, returnByValue: true })).result.result.value;

  await send('Network.enable'); await send('Page.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false });
  await send('Page.navigate', { url: 'http://localhost:3000/film/287' });
  await sleep(8000);
  const info = JSON.parse(await evalJs(`JSON.stringify({
    title: document.title,
    h1: document.querySelector('h1')?.textContent || null,
    hasPoster: !!document.querySelector('img[alt*="Schindler"]') || !!document.querySelector('img'),
    hasSynopsis: document.body.innerText.includes('Oskar Schindler'),
    hasWatch: [...document.querySelectorAll('button')].some(b => /watch|play/i.test(b.textContent)),
    textHead: document.body.innerText.slice(0, 400)
  })`));
  console.log(JSON.stringify(info, null, 1));
  ws.close();
} catch (e) { console.error('ERR:', e.message); } finally {
  chrome.kill();
  process.exit(0);
}
