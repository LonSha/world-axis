'use strict';
// Standalone integration check: Node >= 20, jsdom + fake-indexeddb on NODE_PATH.
// Only the loopback fixture is contacted. No browser profile or provider key.
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const { JSDOM } = require('jsdom');
const { indexedDB } = require('fake-indexeddb');
const read = rel => fs.readFileSync(path.join(__dirname, '..', rel), 'utf8');
const { eager } = require('./production-load.js').production();
const required = ['core/settings-bus.js', 'core/api-router.js', 'engines/api-vault.js', 'engines/model-catalog.js', 'ui/pages/panel-seg-pages3.js'];
for (const f of required) assert.ok(eager.includes(f), f);
const files = eager.filter(f => required.includes(f));
const panel = read('ui/panel.js');
const start = panel.indexOf("panelEl.querySelectorAll('.wa-chan').forEach");
const end = panel.indexOf('\n    });', start);
assert.ok(start >= 0 && end > start);
const bind = new Function('panelEl', 'WA', 'renderBody', 'esc', panel.slice(start, end + 8));
const store = new Map();
const esc = v => String(v).replace(/&/g,'&amp;').replace(/"/g,'&#34;').replace(/</g,'&lt;');
function boot(db = indexedDB) {
  const WA = { log() {}, emit() {} }; const localStorage = {getItem:k=>store.get(k) ?? null,setItem:(k,v)=>store.set(k,String(v)),removeItem:k=>store.delete(k)};
  const window = { WorldAxis: WA, localStorage, indexedDB: db, crypto: require('node:crypto').webcrypto, isSecureContext: true };
  const ctx = vm.createContext({ window, TextEncoder, TextDecoder, setTimeout, clearTimeout, AbortController, fetch });
  for (const f of files) vm.runInContext(read(f), ctx, {filename:f});
  const doc = new JSDOM('<main></main>').window.document;
  const root = doc.querySelector('main');
  WA.panelSegPages3.bind({esc});
  function render() { root.innerHTML = WA.panelSegPages3.renderConnect(); bind(root, WA, render, esc); }
  render();
  return { WA, el: cls => root.querySelector('[data-chan="default"] .wa-' + cls) };
}
let reply = 'ok';
const seen = [];
const server = require('node:http').createServer(async (req,res) => {
  let body = ''; for await (const c of req) body += c;
  seen.push(req.method + ' ' + req.url);
  res.setHeader('Content-Type', 'application/json');
  if (req.headers.authorization !== 'Bearer fixture-only' || reply === 'deny') {
    res.writeHead(401); res.end('denied'); return;
  }
  if (req.url === '/v1/models') {
    res.end(JSON.stringify(reply === 'bad' ? {error:'invalid response'} : {data:[{id:'local-test'}]})); return;
  }
  if (req.url === '/v1/chat/completions' && JSON.parse(body).model === 'local-test') {
    res.end(JSON.stringify({choices:[{message:{content:'fixture reply'}}]})); return;
  }
  res.writeHead(404); res.end();
});
async function check() {
  const url = 'http://127.0.0.1:' + server.address().port + '/v1';
  const {WA,el} = boot();
  const cfg = {baseUrl:url,apiKey:'fixture-only',model:'local-test'};
  el('ch-base').value = url;
  el('ch-key').value = cfg.apiKey;
  await el('ch-fetch').onclick();
  const draft = !!el('ch-cands') && el('ch-cands').options[1]?.value === cfg.model;
  console.log('draft list:', draft, 'requests:', seen.length);
  assert.equal(store.has('worldaxis_api_channels_v1'), false);
  if (draft) {
    assert.equal(el('ch-base').value, url);
    assert.equal(el('ch-key').value, cfg.apiKey);
    el('ch-cands').value = cfg.model; el('ch-cands').onchange();
    assert.equal(el('ch-model').value, cfg.model);
    el('ch-save').onclick();
  } else WA.apiRouter.setChannel('default', cfg); // also diagnose cold boot on old builds
  const immediate = await WA.modelCatalog.refresh({channel:'default'});
  console.log('immediate saved list:', immediate.ok);
  for (let i=0; i<100 && !WA.apiVault.stat().saves; i++) await new Promise(r=>setTimeout(r,10));
  assert.equal(JSON.parse(store.get('worldaxis_api_channels_v1')).default.apiKey, '@vault');
  const next = boot();
  const cold = await next.WA.modelCatalog.refresh({channel:'default'});
  console.log('cold list:', cold.ok, 'vault:', next.WA.apiRouter.cfgStat().vault.boot);
  assert.ok(draft && immediate.ok && cold.ok);
  assert.equal(await next.WA.apiRouter.call('inference',[{role:'user',content:'hi'}],{}),'fixture reply');
  await next.el('ch-fetch').onclick();
  assert.equal(next.el('ch-cands').options[1].value, cfg.model);
  reply = 'deny'; await next.el('ch-fetch').onclick();
  assert.match(next.el('cat-hint').textContent,/401/);
  assert.equal(next.el('ch-fetch').disabled,false);
  reply = 'bad'; await next.el('ch-fetch').onclick();
  assert.match(next.el('cat-hint').textContent,/格式|结构/);
  assert.equal(next.WA.modelCatalog.list({channel:'default'}).models[0],cfg.model);
  const count = seen.length;
  next.el('ch-base').value = url + '/other'; await next.el('ch-fetch').onclick();
  assert.equal(seen.length, count, 'never forward saved key to an edited URL');
  // 能力检测通过不等于真实存储能打开。这里仍走生产 vault 和 router。
  const blocked = boot({open() { throw new Error('fixture storage unavailable'); }}).WA;
  const failed = await Promise.allSettled([blocked.apiRouter.fetchModels('default'), blocked.apiRouter.call('inference', [])]);
  assert.equal(seen.length, count, 'no HTTP request when storage is unavailable');
  assert.ok(blocked.apiVault.stat().decryptFail > 0);
  assert.equal(blocked.apiRouter.cfgStat().vault.boot, 'prime-failed');
  assert.ok(failed.every(r => r.status === 'rejected' && r.reason.kind === 'vault-not-ready' && r.reason.vaultBoot === 'prime-failed'));
  console.log('PASS:',seen.join(', '));
}
server.listen(0,'127.0.0.1',()=>check().catch(e=>{ console.error(e); process.exitCode=1; }).finally(()=>server.close()));
