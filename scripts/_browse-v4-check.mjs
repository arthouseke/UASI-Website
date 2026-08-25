import { createClient } from '@supabase/supabase-js';
import { getSecret } from './lib/ingest-core.mjs';
import { spawn } from 'child_process';
import { mkdtempSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';

const url = getSecret('NEXT_PUBLIC_SUPABASE_URL');
const anonKey = getSecret('NEXT_PUBLIC_SUPABASE_ANON_KEY');
const serviceKey = getSecret('SUPABASE_SERVICE_ROLE_KEY');
const ref = new URL(url).hostname.split('.')[0];
const service = createClient(url, serviceKey, { auth: { autoRefreshToken: false, persistSession: false } });
const anon = createClient(url, anonKey, { auth: { autoRefreshToken: false, persistSession: false } });
const EMAIL = `e2e-b4-${Date.now()}@arthouse.test`;
const PASSWORD = 'E2E-test-pass-123';
const { data: created } = await service.auth.admin.createUser({ email: EMAIL, password: PASSWORD, email_confirm: true });
const { data: signIn } = await anon.auth.signInWithPassword({ email: EMAIL, password: PASSWORD });
const sess = { access_token: signIn.session.access_token, refresh_token: signIn.session.refresh_token, expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, token_type: 'bearer', user: signIn.session.user };
const cookieValue = `base64-${Buffer.from(JSON.stringify(sess)).toString('base64url')}`;

const profile = mkdtempSync(join(tmpdir(), 'cdp-b4-'));
const chrome = spawn('C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', [
  '--headless=new', '--remote-debugging-port=9343', '--user-data-dir=' + profile,
  '--no-first-run', '--disable-gpu', '--no-sandbox', 'about:blank',
], { stdio: 'ignore' });
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
try {
  await sleep(2500);
  const created = await (await fetch('http://127.0.0.1:9343/json/new?about:blank', { method: 'PUT' })).json();
  const ws = new WebSocket(created.webSocketDebuggerUrl);
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
  let id = 0; const pending = new Map();
  ws.onmessage = (ev) => { const m = JSON.parse(ev.data); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } };
  const send = (method, params = {}) => new Promise((res) => { const i = ++id; pending.set(i, res); ws.send(JSON.stringify({ id: i, method, params })); });
  const evalJs = async (expr) => (await send('Runtime.evaluate', { expression: expr, returnByValue: true })).result.result.value;

  await send('Network.enable'); await send('Page.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false });
  await send('Network.setCookie', { name: `sb-${ref}-auth-token`, value: cookieValue, domain: 'localhost', path: '/' });

  await send('Page.navigate', { url: 'http://localhost:3000/browse' });
  await sleep(9000);
  const info = JSON.parse(await evalJs(`JSON.stringify({
    rows: ['CURATED COLLECTIONS','NEW ARRIVALS','NEWCOMERS','THE CONTINENT','FROM THE FIRST DRAFT'].map(r => document.body.innerText.includes(r)),
    frameFilter: document.querySelector('.b-frame') ? getComputedStyle(document.querySelector('.b-frame')).filter : null,
    frameW: document.querySelector('.b-frame') ? getComputedStyle(document.querySelector('.b-frame')).width : null,
    frameH: document.querySelector('.b-frame') ? getComputedStyle(document.querySelector('.b-frame')).height : null,
    posterImgs: [...document.querySelectorAll('.b-frame img')].filter(i => (i.src || '').includes('/portraits/')).length,
    heroImgs: [...document.querySelectorAll('.b-frame img')].filter(i => (i.src || '').includes('/hero/')).length,
    hasIronGiant: document.body.innerText.includes('THE IRON GIANT'),
    hasAftersun: document.body.innerText.includes('AFTERSUN'),
    hasToukiBouki: document.body.innerText.includes('TOUKI BOUKI'),
    hasDebutMeta: document.body.innerText.includes('Debut'),
    hasMetStandard: document.body.innerText.includes('MET THE STANDARD'),
    seals: document.querySelectorAll('.b-seal').length,
    blind: document.querySelectorAll('.b-card.blind').length,
    essayCards: document.querySelectorAll('.essay-card').length
  })`));
  console.log(JSON.stringify(info, null, 1));
  ws.close();
} catch (e) { console.error('ERR:', e.message); } finally {
  chrome.kill();
  try { await service.auth.admin.deleteUser(created.user.id); } catch {}
  process.exit(0);
}
