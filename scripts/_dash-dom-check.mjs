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

const EMAIL = `e2e-dom-${Date.now()}@arthouse.test`;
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

const profile = mkdtempSync(join(tmpdir(), 'cdp-dash-'));
const chrome = spawn('C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', [
  '--headless=new',
  '--remote-debugging-port=9334',
  '--user-data-dir=' + profile,
  '--no-first-run',
  '--disable-gpu',
  '--no-sandbox',
  'about:blank',
], { stdio: 'ignore' });
const sleep = (ms) => new Promise(r => setTimeout(r, ms));

try {
  await sleep(2500);
  const created = await (await fetch('http://127.0.0.1:9334/json/new?about:blank', { method: 'PUT' })).json();
  const ws = new WebSocket(created.webSocketDebuggerUrl);
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
  let id = 0;
  const pending = new Map();
  ws.onmessage = (ev) => {
    const m = JSON.parse(ev.data);
    if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); }
  };
  const send = (method, params = {}) => new Promise((res) => {
    const i = ++id;
    pending.set(i, res);
    ws.send(JSON.stringify({ id: i, method, params }));
  });

  await send('Network.enable');
  await send('Page.enable');
  await send('Network.setCookie', {
    name: `sb-${ref}-auth-token`,
    value: cookieValue,
    domain: 'localhost',
    path: '/',
  });

  // Seed watch history so the continue slide + row render
  await service.from('watch_history').insert([
    { user_id: signIn.session.user.id, film_id: 312, progress: 60 },
    { user_id: signIn.session.user.id, film_id: 287, progress: 35 },
  ]);

  await send('Page.navigate', { url: 'http://localhost:3000/dashboard' });
  await sleep(7000);

  const { result } = await send('Runtime.evaluate', {
    expression: `JSON.stringify({
      text: document.body.innerText.slice(0, 1200),
      counter: document.querySelector('[style*="IBM Plex Mono"]')?.textContent || null,
      slideButtons: document.querySelectorAll('section button[aria-label*="Slide"]').length,
      h1: document.querySelector('h1')?.textContent || null,
      hasResume: document.body.innerText.includes('RESUME'),
      hasContinuePct: document.body.innerText.includes('CONTINUE FROM 60%'),
      hasContinueRow: document.body.innerText.includes('CONTINUE WATCHING'),
      hasFilmmaker: document.body.innerText.includes('FILMMAKER HIGHLIGHT'),
      hasInterview: document.body.innerText.includes('INTERVIEW COMING SOON'),
      hasVault: document.body.innerText.includes('FROM THE VAULT'),
      hasFrenchNewWave: document.body.innerText.includes('French New Wave'),
      hasBrowseLib: document.body.innerText.includes('BROWSE THE FULL LIBRARY'),
      hasJustArrived: document.body.innerText.includes('JUST ARRIVED'),
      hasOriginals: document.body.innerText.includes('ARTHOUSE ORIGINALS'),
      hasFirstDraft: document.body.innerText.includes('THE FIRST DRAFT'),
      hasWeekRow: document.body.innerText.includes('THIS WEEK AT ARTHOUSE'),
      wordmark: document.body.innerText.includes('ARTHOUSE,'),
      progressBar: [...document.querySelectorAll('div')].some(d => d.style.width === '60%')
    })`,
    returnByValue: true,
  });
  console.log(result.result.value);
  ws.close();
} catch (e) {
  console.error('ERR:', e.message);
} finally {
  chrome.kill();
  try { await service.from('watch_history').delete().eq('user_id', signIn.session.user.id); } catch {}
  try { await service.auth.admin.deleteUser(created.user.id); } catch {}
  process.exit(0);
}
