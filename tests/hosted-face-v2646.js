'use strict';
/**
 * WorldAxis tests/hosted-face-v2646.js (v2.646.0 / R339) — 真宿主验收入口专锁
 *
 * 锁什么：`tools/host-boot.js` 的三态体检是不是真的三态。
 *   本仓有两条真宿主锁，由 run.js 的 `__hostReachable` 守卫挂载；最近一整趟回归里
 *   **两条都跳过了**。跳过是诚实的，但一个 100% 不执行的验收在功能上等于没有。
 *   本锁不假装能起 SillyTavern（那要装它自己的 npm 依赖，与本仓零依赖硬约束冲突），
 *   只锁「这个入口有没有把『差哪一样』说清楚」。
 *
 * 四段：
 *   A 结构：两条锁与 run.js 挂载点同源；三样缺一样 ⇒ 退 3；齐了 ⇒ 退 0（**正反两向**）。
 *   B 行为：TCP 可达性判据双向自证（死端口 ⇒ 不可达；真监听 ⇒ 可达），且都不抛。
 *   C 口径：不把「缺一样」说成「通过」；--how 给的是可执行的人工步骤，不是幻觉。
 *   D 负控制：把挂载点判据 / 退出码语义破坏，判据必须红。
 *
 * ── 一条实测教训（写进锁里，别再犯）──────────────────────────────────
 *   本锁的每个「异步判据」都必须**在子进程里跑**：`tools/host-boot.js` 的
 *   `reachable()` 是 Promise，而父进程若用 `spawnSync` 轮询等待，会把这个进程的
 *   事件循环一起阻塞 ⇒ Promise 永不 resolve ⇒ 判据超时假红（首版就是这么错的）。
 *   故 B 段与 A3 正控制全部改走 `runNode()`：子进程做异步、父进程读退出码与输出。
 */
function runAll() {
  const assert = require('assert');
  const fs = require('fs');
  const path = require('path');
  const cp = require('child_process');
  const BASE = path.join(__dirname, '..');
  const TOOL = path.join(BASE, 'tools/host-boot.js');
  let pass = 0, fail = 0;
  function ok(name, fn) {
    try { fn(); pass++; console.log('  \u2713 ' + name); }
    catch (e) { fail++; console.log('  X ' + name + '\n      ' + (e && e.message)); }
  }
  function rd(rel) { return fs.readFileSync(path.join(BASE, rel), 'utf8'); }
  function runTool(args, env) {
    const r = cp.spawnSync(process.execPath, [TOOL].concat(args || []), {
      cwd: BASE, encoding: 'utf8', timeout: 240000,
      env: Object.assign({}, process.env, env || {})
    });
    return { rc: r.status === null ? -1 : r.status, out: String((r.stdout || '') + (r.stderr || '')) };
  }
  /** 在**子进程**里跑一段异步代码（父进程只读退出码与 stdout —— 见文件头教训）。 */
  function runNode(code) {
    const r = cp.spawnSync(process.execPath, ['-e', code], {
      cwd: BASE, encoding: 'utf8', timeout: 60000
    });
    return { rc: r.status === null ? -1 : r.status, out: String((r.stdout || '') + (r.stderr || '')) };
  }
  function nap(ms) { runNode('setTimeout(function(){},' + ms + ')'); }
  /** 起一个只接受连接就断开的临时 TCP 服务（当「宿主可达」的正样本）。 */
  function spawnEcho(port) {
    return cp.spawn(process.execPath, ['-e',
      "var net=require('net');var s=net.createServer(function(c){c.destroy()});"
      + "s.listen(" + port + ",'127.0.0.1');setTimeout(function(){},600000);"
    ], { cwd: BASE, stdio: 'ignore' });
  }
  function waitListening(port) {
    const probe = "var net=require('net');var c=net.connect(" + port + ",'127.0.0.1');"
      + "c.once('connect',function(){console.log('UP');process.exit(0)});"
      + "c.once('error',function(e){console.log('DOWN '+e.code);process.exit(1)});";
    for (let i = 0; i < 60; i++) {
      if (/UP/.test(runNode(probe).out)) return true;
      nap(40);
    }
    return false;
  }
  const TOOLSRC = rd('tools/host-boot.js');
  const RUNSRC = rd('tests/run.js');
  const ST = require(TOOL);

  // ══ A 结构 ═════════════════════════════════════════════════════════════
  console.log('\n■ A 结构（三样体检与挂载点同源）');

  /**
   * 挂载点判据**直接用工具自己的实现**（`mountFace(src)` 可挂源码文本）。
   *   不在锁里照抄一遍：两份实现必然漂移，而这条判据的全部价值就在于「锁的是真接线」。
   *   v2.646.0：首版本锁自抄了一份 indexOf 谓词，D2 当场暴露它是「纯文本」——
   *   工具那边已改成先剥注释，锁这边改为直接调用，从此没有第二份。
   */
  function mountAllOk(runSrc) { return ST.mountFace(runSrc).ok; }

  ok('A1 两条真宿主锁在 run.js 上都有挂载点（挂载点判据与 run.js 同源）', function () {
    const rows = ST.mountFace(RUNSRC).rows;
    assert.deepStrictEqual(rows.filter(function (r) { return !r.mounted; }).map(function (r) { return r.rel; }), [],
      '这些锁没有挂载点（跳过可以是环境缺席，但不能是「根本没接」）');
    assert.ok(ST.HOSTED_LOCKS.length >= 2, 'HOSTED_LOCKS 少于两条，本工具就没什么可跑的');
  });

  ok('A2 三样缺一样 ⇒ 退出码 3，且点名缺的是哪一样', function () {
    const r = runTool(['--check'], { WA_HOSTED_URL: 'http://127.0.0.1:59983' });
    assert.strictEqual(r.rc, 3, '退出码不是 3（实 ' + r.rc + '）—— 「缺一样」与「跑不成」必须同一个码');
    assert.ok(/缺：/.test(r.out), '没有点名缺哪一样：\n' + r.out.slice(-400));
  });

  ok('A3 正控制：真有东西在那端口上监听时退 0 —— 否则 A2 的 3 可能只是「永远退 3」', function () {
    const port = 59984;
    const srv = spawnEcho(port);
    try {
      assert.ok(waitListening(port), '正控制没起来（临时监听在 2.4s 内没就绪）—— 不能只验「退 3」而不验「能退 0」');
      const r = runTool(['--check'], { WA_HOSTED_URL: 'http://127.0.0.1:' + port });
      assert.strictEqual(r.rc, 0, '三样齐全却没退 0（实 ' + r.rc + '）：\n' + r.out.slice(-500));
      assert.ok(/三样齐了/.test(r.out), '没有报「三样齐了」：\n' + r.out.slice(-400));
    } finally {
      try { srv.kill('SIGKILL'); } catch (e) { /* 杀不掉不影响判据 */ }
    }
  });

  ok('A4 --run 在三样不齐时**拒绝执行**（rc=3），且没有先跑一条锁', function () {
    const r = runTool(['--run'], { WA_HOSTED_URL: 'http://127.0.0.1:59985' });
    assert.strictEqual(r.rc, 3, 'rc 不是 3（实 ' + r.rc + '）');
    assert.ok(/拒绝执行/.test(r.out), '没有明说拒绝执行：\n' + r.out.slice(-400));
    assert.ok(!/rc=/.test(r.out), '三样不齐却已经开始跑锁了（输出里出现了 rc= 行）');
  });

  ok('A5 未知参数退 2（用法错误与「缺一样」不许同码）', function () {
    const r = runTool(['--nonsense'], { WA_HOSTED_URL: 'http://127.0.0.1:59986' });
    assert.strictEqual(r.rc, 2, 'rc 不是 2（实 ' + r.rc + '）');
  });

  // ══ B 行为 ═════════════════════════════════════════════════════════════
  console.log('\n■ B 行为（TCP 可达性双向自证，全部在子进程里跑）');

  ok('B1 reachable() 对死端口判不可达、给出原因、且不抛', function () {
    const r = runNode("var ST=require('./tools/host-boot.js');"
      + "ST.reachable('http://127.0.0.1:59987',400).then(function(v){"
      + "console.log('RESULT '+JSON.stringify(v));process.exit(0);})"
      + ".catch(function(e){console.log('THREW '+(e&&e.message));process.exit(9);});");
    assert.strictEqual(r.rc, 0, 'reachable 抛了或超时：' + r.out.slice(-300));
    const m = r.out.match(/RESULT (\{.*\})/);
    assert.ok(m, '没有拿到结构化结果：' + r.out.slice(-300));
    const v = JSON.parse(m[1]);
    assert.strictEqual(v.ok, false, '死端口被判成可达');
    assert.ok(/ECONNREFUSED|超时|失败/.test(String(v.why)), '没有给出原因：' + JSON.stringify(v));
  });

  ok('B2 可达性判据咬得动：真监听时同一个调用必须判可达（否则 B1 的 false 可能恒真）', function () {
    const port = 59989;
    const srv = spawnEcho(port);
    try {
      assert.ok(waitListening(port), '临时监听没起来');
      const r = runNode("var ST=require('./tools/host-boot.js');"
        + "ST.reachable('http://127.0.0.1:" + port + "',1500).then(function(v){"
        + "console.log('RESULT '+JSON.stringify(v));process.exit(0);});");
      const m = r.out.match(/RESULT (\{.*\})/);
      assert.ok(m && JSON.parse(m[1]).ok === true, '真监听却被判不可达 —— B1 的 false 是恒真：' + r.out.slice(-300));
    } finally {
      try { srv.kill('SIGKILL'); } catch (e) { /* 杀不掉不影响判据 */ }
    }
  });

  ok('B3 坏 URL 判不可达而不是抛（URL 解析失败也要有话说）', function () {
    const r = runNode("var ST=require('./tools/host-boot.js');"
      + "ST.reachable('not-a-url',200).then(function(v){"
      + "console.log('RESULT '+JSON.stringify(v));process.exit(0);})"
      + ".catch(function(e){console.log('THREW '+(e&&e.message));process.exit(9);});");
    assert.strictEqual(r.rc, 0, '坏 URL 让 reachable 抛了：' + r.out.slice(-300));
    const m = r.out.match(/RESULT (\{.*\})/);
    assert.ok(m && JSON.parse(m[1]).ok === false && /URL/.test(JSON.parse(m[1]).why),
      '坏 URL 没有如实报：' + r.out.slice(-300));
  });

  // ══ C 口径 ═════════════════════════════════════════════════════════════
  console.log('\n■ C 口径（不把缺一样说成通过）');

  /**
   * C1 的口径要精确：判的是「**没有成功横幅**」，不是「全文不许出现那四个字」。
   *   首版写成 `!/全部通过/.test(out)`，结果被工具自己的否定句「且不打印「全部通过」」
   *   判红 —— 一条把「明说我不是通过」也判成「宣称通过」的判据，只会教人删掉那句话。
   *   故改判「行首的成功标记」：✓ / √ / PASS / 全部通过 出现在**行首**才算宣称通过。
   */
  function claimsPass(out) {
    return /(^|\n)[ \t]*(✓|√|PASS|PASSED|全部通过)/.test(out);
  }
  ok('C1 --check 在缺一样时**没有成功横幅**（行首 ✓ / PASS / 全部通过），并明说「这不是通过」', function () {
    const r = runTool(['--check'], { WA_HOSTED_URL: 'http://127.0.0.1:59988' });
    assert.ok(!claimsPass(r.out), '缺一样时出现了成功横幅：\n' + r.out.slice(-400));
    assert.ok(/这不是通过/.test(r.out), '没有把「未执行」与「通过」区分开');
  });

  ok('C2 --how 给的是可执行的人工步骤（clone / install / 软链 / 环境变量 四样都在）', function () {
    const r = runTool(['--how'], {});
    assert.strictEqual(r.rc, 0);
    ['git clone', 'npm install', 'ln -s', 'WA_HOSTED_URL'].forEach(function (k) {
      assert.ok(r.out.indexOf(k) >= 0, '--how 缺了 ' + k);
    });
    assert.ok(/不代做/.test(r.out), '--how 没有说明为什么不让工具代做');
  });

  ok('C3 驱动面委托 tests/ui-live.js 的 probe（单一真源，不另写一份探测）', function () {
    assert.ok(/require\([\s\S]{0,60}ui-live\.js[\s\S]{0,80}\.probe\(\)/.test(TOOLSRC),
      'driverFace 没有委托 ui-live.probe() —— 两份探测必然漂移');
  });

  ok('C4 工具是只读的：不写文件、不自己拉起浏览器', function () {
    assert.ok(!/writeFileSync|appendFileSync/.test(TOOLSRC), '工具会写文件 —— 体检不该有副作用');
    assert.ok(!/spawn(Sync)?\([\s\S]{0,40}chrom/i.test(TOOLSRC), '工具自己拉起了浏览器（应委托 ui-live）');
  });

  // ══ D 负控制 ═══════════════════════════════════════════════════════════
  console.log('\n■ D 负控制（判据必须咬得动）');

  ok('D1 挂载点判据咬得动：删掉 run.js 里的一条挂载点，A1 的谓词必须判红', function () {
    assert.ok(mountAllOk(RUNSRC), '现状应判绿（前置条件）');
    const base = path.basename(ST.HOSTED_LOCKS[0]);
    const broken = RUNSRC.replace("runScript('./" + base + "')", '');
    assert.notStrictEqual(broken, RUNSRC, '挂载点字面量没找到（run.js 形态变了，请同步本锁）');
    assert.strictEqual(mountAllOk(broken), false, '删掉挂载点仍判绿 —— 这条判据是形式判据');
  });

  ok('D2 挂载点判据咬得动：把锁「挪进注释」也算没有挂载点', function () {
    const base = path.basename(ST.HOSTED_LOCKS[0]);
    const commented = RUNSRC.replace("runScript('./" + base + "')", "// runScript('./" + base + "')");
    assert.strictEqual(mountAllOk(commented), false,
      '注释掉的挂载点仍判绿 —— 那正是「看起来接了、其实没跑」的形态');
  });

  ok('D3 退出码不是常量：由 allOk 决定，且 --run 的失败码与成功码分开', function () {
    assert.ok(/allOk \? 0 : 3/.test(TOOLSRC), '退出码不是由 allOk 决定 —— 那 A2 的 3 就可能是常量');
    assert.ok(/return bad \? 1 : 0;/.test(TOOLSRC), '--run 的失败码没有区分（跑挂了与跑通了同码）');
  });

  ok('D4 C1 的横幅判据双向：真横幅判真、否定句判假（否则它可能是恒假的一条）', function () {
    assert.strictEqual(claimsPass('\u2713 全部通过：3 项'), true, '真横幅没被判出来 —— C1 恒假');
    assert.strictEqual(claimsPass('PASS\nall good'), true, 'PASS 横幅没被判出来');
    assert.strictEqual(claimsPass('  → 缺：宿主。**这不是通过**，且不打印「全部通过」。'), false,
      '否定句被判成了横幅 —— 那会逼人删掉「这不是通过」这句话');
  });

  console.log('\n' + (fail ? ('X 真宿主入口专锁：' + pass + ' 通过 / ' + fail + ' 失败') : ('\u2713 真宿主入口专锁全绿：' + pass + ' 项')));
  // v2.653.0：被 run.js 的 runLock require 时不许杀宿主进程 —— 那会让全量在第 188 节
  //   静默结束（result 记 passed，实际只跑了 187/484 节）。失败时抛给挂载点，
  //   成功时静默返回；只有当主模块直接跑才由自己决定退出码。
  if (fail) throw new Error('真宿主入口专锁：' + fail + ' 项失败');
}
if (require.main === module) runAll();
module.exports = { runAll: runAll };
