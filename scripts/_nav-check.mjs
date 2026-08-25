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

const EMAIL = `e2e-nav-${Date.now()}@arthouse.test`;
const PASSWORD = 'E2E-test-pass-123';
const { data: created } = await service.auth.admin.createUser({ email: EMAIL, password: PASSWORD, email_confirm: true });
const { data: signIn } = await anon.auth.signInWithPassword({ email: EMAIL, password: PASSWORD });
const sess = {
  access_token: signIn.session.access_token,
  refresh_token: signIn.session.refresh_token,
  expires_in: 3600,
  expires_at: Math.floor(Date.now() / 1000) + 3600,
  token_type: 'bearer',
  user: signIn.session.user,
};
const cookieValue = `base64-${Buffer.from(JSON.stringify(sess)).toString('base64url')}`;

const profile = mkdtempSync(join(tmpdir(), 'cdp-nav-'));
const chrome = spawn('C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', [
  '--headless=new', '--remote-debugging-port=9336', '--user-data-dir=' + profile,
  '--no-first-run', '--disable-gpu', '--no-sandbox', 'about:blank',
], { stdio: 'ignore' });
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
try {
  await sleep(2500);
  const created = await (await fetch('http://127.0.0.1:9336/json/new?about:blank', { method: 'PUT' })).json();
  const ws = new WebSocket(created.webSocketDebuggerUrl);
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
  let id = 0; const pending = new Map();
  ws.onmessage = (ev) => { const m = JSON.parse(ev.data); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } };
  const send = (method, params = {}) => new Promise((res) => { const i = ++id; pending.set(i, res); ws.send(JSON.stringify({ id: i, method, params })); });
  const evalJs = async (expr) => (await send('Runtime.evaluate', { expression: expr, returnByValue: true })).result.result.value;

  await send('Network.enable'); await send('Page.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false });
  await send('Network.setCookie', { name: `sb-${ref}-auth-token`, value: cookieValue, domain: 'localhost', path: '/' });
  await service.from('watch_history').insert({ user_id: signIn.session.user.id, film_id: 312, progress: 35 });

  await send('Page.navigate', { url: 'http://localhost:3000/dashboard' });
  await sleep(7000);
  const homeTop = JSON.parse(await evalJs(`JSON.stringify({
    headerBg: getComputedStyle(document.querySelector('header')).backgroundColor,
    headerBlur: getComputedStyle(document.querySelector('header')).backdropFilter,
    headerDisplay: getComputedStyle(document.querySelector('header')).display,
    headerCols: getComputedStyle(document.querySelector('header')).gridTemplateColumns,
    mainPadTop: getComputedStyle(document.querySelector('main')).paddingTop,
    heroHeight: getComputedStyle(document.querySelector('section')).height,
    viewportH: window.innerHeight,
    navLabels: [...document.querySelectorAll('header a')].map(a => a.textContent.trim()),
    hasNumber: document.body.innerText.includes('01'),
    hasEditorial: document.body.innerText.includes('EDITORIAL'),
    hasComma: [...document.querySelectorAll('header a')].some(a => a.textContent.includes('ARTHOUSE,')),
    wordmarkText: [...document.querySelectorAll('header a')].find(a => a.textContent.includes('ARTHOUSE'))?.textContent.trim(),
    coverflowSlides: document.querySelectorAll('.coverflow-slide').length,
    hasFrenchNewWave: [...document.querySelectorAll('.coverflow-slide')].some(s => s.textContent.includes('French New Wave')),
    paginationBullets: document.querySelectorAll('.swiper-pagination-bullet').length,
    paginationBottom: document.querySelector('.coverflow-wrap .swiper-pagination') ? getComputedStyle(document.querySelector('.coverflow-wrap .swiper-pagination')).bottom : null,
    slideWidth: document.querySelector('.coverflow-wrap .swiper-slide') ? getComputedStyle(document.querySelector('.coverflow-wrap .swiper-slide')).width : null,
    navCentered: (() => {
      const h = document.querySelector('header');
      const nav = document.querySelector('header nav');
      if (!h || !nav) return null;
      const hr = h.getBoundingClientRect();
      const nr = nav.getBoundingClientRect();
      const navCenter = nr.left + nr.width / 2;
      const headerCenter = hr.left + hr.width / 2;
      return Math.abs(navCenter - headerCenter) < 8;
    })()
  })`));

  await evalJs(`window.scrollTo(0, 200)`);
  await sleep(1500);
  const homeScrolled = JSON.parse(await evalJs(`JSON.stringify({
    headerBg: getComputedStyle(document.querySelector('header')).backgroundColor,
    headerBlur: getComputedStyle(document.querySelector('header')).backdropFilter
  })`));

  await send('Page.navigate', { url: 'http://localhost:3000/browse' });
  await sleep(5000);
  const browseTop = JSON.parse(await evalJs(`JSON.stringify({
    headerBg: getComputedStyle(document.querySelector('header')).backgroundColor,
    mainPadTop: getComputedStyle(document.querySelector('main')).paddingTop,
    continueRow: document.body.innerText.includes('CONTINUE WATCHING'),
    pct: document.body.innerText.includes('35%'),
    barW35: [...document.querySelectorAll('div')].some(d => d.style.width === '35%')
  })`));

  console.log(JSON.stringify({ homeTop, homeScrolled, browseTop }, null, 1));
  ws.close();
} catch (e) { console.error('ERR:', e.message); } finally {
  chrome.kill();
  try { await service.from('watch_history').delete().eq('user_id', signIn.session.user.id); } catch {}
  try { await service.auth.admin.deleteUser(created.user.id); } catch {}
  process.exit(0);
}
