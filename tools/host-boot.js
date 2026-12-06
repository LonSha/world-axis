#!/usr/bin/env node
/**
 * WorldAxis tools/host-boot.js (v2.646.0) — 真宿主验收的**入口与体检**
 *
 * ── 它治什么（缺口，现场实测）────────────────────────────────────────────
 *   本仓有 10 个 `tests/v10-*.js`，其中两项是**真宿主验收**（`v10-ui-pills.js` /
 *   `v10-r3-persist-hosted.js`），由 `tests/run.js` 的两个 `__hostReachable` 守卫挂载。
 *   最近一趟整趟回归（R338，480 节）：**这两项都跳过了，跳过率 100%**。
 *   跳过是诚实的（run.js 明写「这不是通过，是真宿主验收本次未执行」），但一个
 *   100% 不执行的验收，在功能上等于没有 —— 而它守的正是沙箱**结构性看不见**的那一类：
 *   真 DOM（NodeList vs 数组）、真 CSS 层叠、真 localStorage 配额、宿主宏替换时机、
 *   `generate_interceptor` 的调用时序。清单见 `docs/HOSTED_DIFF.md`。
 *
 * ── 三条口径（否定式）──────────────────────────────────────────────────
 *   ① **不假装能起宿主**：起 SillyTavern 需要装它自己那一整套 npm 依赖，而本仓的硬约束是
 *      零依赖。故本工具**不** clone / 不 npm install / 不改别人的目录 —— 它只做三件事：
 *      体检、报告「差哪一样」、在齐了之后把两条锁按 `WA_HOSTED_URL` 跑起来。
 *      `--how` 打的是**人工步骤**，不是「点一下就好」的幻觉。
 *   ② **三样缺一样就如实退 3**：驱动/浏览器（委托 `tests/ui-live.js` 的 `probe()`，不另写
 *      一份探测）、宿主可达（TCP 连一下，不是 GET 一下 —— 免得把 4xx 当成「不可达」）、
 *      两条锁在 run.js 上有挂载点。**不把「齐了两样」说成「差不多能跑」**。
 *   ③ **只读**：`--check` 不写任何文件、不启动浏览器、不联网发请求（只有一次 TCP 连接）。
 *
 * ── 用法 ──────────────────────────────────────────────────────────────
 *   node tools/host-boot.js            # = --check
 *   node tools/host-boot.js --check    # 三样逐条报，缺哪样退 3
 *   node tools/host-boot.js --run      # 三样齐了就跑那两条锁（缺则退 3，不静默跳过）
 *   node tools/host-boot.js --how      # 打印把宿主弄起来的人工步骤
 */
'use strict';
const fs = require('fs');
const net = require('net');
const path = require('path');
const cp = require('child_process');
const BASE = path.join(__dirname, '..');
const DEFAULT_HOST = 'http://127.0.0.1:8000';
/** 两条真宿主锁（与 tests/run.js 的挂载点同源；漂了由 tests/hosted-face-v2646.js 现形）。 */
const HOSTED_LOCKS = ['tests/v10-ui-pills.js', 'tests/v10-r3-persist-hosted.js'];

function hostUrl() { return process.env.WA_HOSTED_URL || DEFAULT_HOST; }
function read(rel) { try { return fs.readFileSync(path.join(BASE, rel), 'utf8'); } catch (e) { return ''; } }
/** TCP 可达性（不是 HTTP 状态：宿主起来时 `/` 可能 302/401，那也叫可达）。 */
function reachable(url, ms) {
  return new Promise(function (resolve) {
    let u;
    try { u = new URL(url); } catch (e) { resolve({ ok: false, why: 'URL 解析失败：' + url }); return; }
    const port = Number(u.port) || (u.protocol === 'https:' ? 443 : 80);
    const sock = net.connect({ host: u.hostname, port: port });
    let done = false;
    const finish = function (ok, why) {
      if (done) return; done = true;
      try { sock.destroy(); } catch (e) {}
      resolve({ ok: ok, why: why || '' });
    };
    sock.setTimeout(ms || 1500, function () { finish(false, '连接超时（' + (ms || 1500) + 'ms）'); });
    sock.once('connect', function () { finish(true); });
    sock.once('error', function (e) { finish(false, '连接失败：' + (e && e.code ? e.code : e)); });
  });
}
/** 驱动/浏览器：委托 ui-live 的 probe（单一真源，不另写探测）。 */
function driverFace() {
  try {
    const live = require(path.join(BASE, 'tests', 'ui-live.js'));
    const p = live.probe();
    return { ok: !!p.available, tier: p.tier, driver: p.driver, exe: p.exe, why: p.why };
  } catch (e) {
    return { ok: false, tier: 'missing', driver: null, exe: null, why: 'ui-live.js 不可读：' + (e && e.message) };
  }
}
/** 两条锁是否都在 run.js 上有挂载点（跳过可以是环境缺席，但不能是「根本没接」）。 */
//   v2.646.0（R339）修正：首版是**纯文本 indexOf**，于是 `// runScript('./x')`
//     ——注释掉的挂载点——照样判「已挂载」。这是「看起来接了、其实没跑」的最小形态，
//    而且它正是本工具要防的那一类。改为先剥注释再找（`tests/hosted-face-v2646.js`
//    的 D2 专锁这一点：把挂载点挪进注释，判据必须红）。
//   只剥注释不剥字符串：本判据查的是一个**可执行调用**，字符串里出现的同形文本不算接线。
function stripComments(src) {
  return String(src || '')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .split('\n').map(function (l) { return l.replace(/\/\/.*$/, ''); }).join('\n');
}
function mountFace(runSrc) {
  const run = stripComments(runSrc == null ? read('tests/run.js') : runSrc);
  const rows = HOSTED_LOCKS.map(function (rel) {
    const base = path.basename(rel);
    return { rel: rel, mounted: run.indexOf("runScript('./" + base + "')") >= 0 };
  });
  return { ok: rows.every(function (r) { return r.mounted; }), rows: rows };
}

async function check() {
  const d = driverFace();
  const m = mountFace();
  const url = hostUrl();
  const h = await reachable(url, 1500);
  const lines = [];
  lines.push('■ 真宿主验收体检 · ' + url);
  lines.push('  ' + (d.ok ? '●' : '○') + ' 驱动/浏览器：' + (d.ok ? '可用（' + d.tier + ' · ' + d.driver + '）'
    : '不可用 —— ' + d.why));
  if (d.ok && d.exe) lines.push('      可执行文件：' + d.exe);
  lines.push('  ' + (h.ok ? '●' : '○') + ' 宿主可达：' + (h.ok ? '是（TCP 连上了）'
    : '否 —— ' + h.why + '（起宿主的人工步骤见 --how）'));
  lines.push('  ' + (m.ok ? '●' : '○') + ' 挂载点：' + m.rows.map(function (r) {
    return path.basename(r.rel) + (r.mounted ? ' ✓' : ' ✗');
  }).join(' / '));
  const allOk = d.ok && h.ok && m.ok;
  if (!allOk) {
    const missing = [];
    if (!d.ok) missing.push('驱动/浏览器');
    if (!h.ok) missing.push('宿主');
    if (!m.ok) missing.push('挂载点');
    lines.push('  → 缺：' + missing.join(' / ') + '。**这不是通过，是真宿主验收未执行**'
      + '（tests/run.js 会把这类跳过显式登记，且不打印「全部通过」）。');
  } else {
    lines.push('  → 三样齐了：`node tools/host-boot.js --run` 可以跑那两条锁。');
  }
  console.log(lines.join('\n'));
  return allOk ? 0 : 3;
}

function run() {
  const url = hostUrl();
  return check().then(function (rc) {
    if (rc !== 0) {
      console.log('■ 拒绝执行：三样不齐时不跑（把「跑不了」说成「跑了」是本仓最贵的一类假绿）。');
      return rc;
    }
    let bad = 0;
    HOSTED_LOCKS.forEach(function (rel) {
      console.log('■ ' + rel);
      const r = cp.spawnSync(process.execPath, [path.join(BASE, rel)], {
        cwd: BASE, encoding: 'utf8', timeout: 600000,
        env: Object.assign({}, process.env, { WA_HOSTED_URL: url })
      });
      const out = String((r.stdout || '') + (r.stderr || ''));
      if (r.status !== 0) { bad += 1; console.log(out.slice(-1200)); }
      console.log('  rc=' + (r.status === null ? -1 : r.status));
    });
    return bad ? 1 : 0;
  });
}

function how() {
  console.log([
    '■ 把真宿主弄起来（人工步骤，本工具不代做）',
    '',
    '  为什么不代做：起 SillyTavern 要装它自己那一整套 npm 依赖，而本仓的硬约束是零依赖',
    '  （不引入 package.json / node_modules）。工具能做的只有体检与报告，代做就等于往本仓里塞依赖。',
    '',
    '  1) 拿一份 SillyTavern（放在本仓**之外**）：',
    '       git clone https://github.com/SillyTavern/SillyTavern.git ~/SillyTavern',
    '  2) 把它自己的依赖装上并起在 8000 端口：',
    '       cd ~/SillyTavern && npm install && node server.js --port 8000',
    '  3) 把本仓放进它的第三方扩展目录（名字必须是 WorldAxis）：',
    '       ln -s "$(pwd)" ~/SillyTavern/public/scripts/extensions/third-party/WorldAxis',
    '  4) 体检 → 跑：',
    '       node tools/host-boot.js --check',
    '       WA_HOSTED_URL=http://127.0.0.1:8000 node tools/host-boot.js --run',
    '',
    '  若浏览器那一样是缺的：本仓有**零依赖内置 CDP 驱动**（tests/ui-live.js），',
    '  只差一枚 Chromium 可执行文件 —— 用 WORLD_AXIS_CHROMIUM=/path/to/chrome 指给它，',
    '  或让它扫 Playwright 的浏览器缓存（默认会扫）。'
  ].join('\n'));
  return 0;
}

if (require.main === module) {
  const cmd = process.argv[2] || '--check';
  if (cmd === '--how') { process.exit(how()); }
  if (cmd === '--run') { run().then(function (rc) { process.exit(rc); }); }
  else if (cmd === '--check') { check().then(function (rc) { process.exit(rc); }); }
  else { console.log('用法: node tools/host-boot.js [--check|--run|--how]'); process.exit(2); }
}
module.exports = { DEFAULT_HOST: DEFAULT_HOST, HOSTED_LOCKS: HOSTED_LOCKS, hostUrl: hostUrl,
  reachable: reachable, driverFace: driverFace, mountFace: mountFace, stripComments: stripComments,
  check: check, how: how, run: run };