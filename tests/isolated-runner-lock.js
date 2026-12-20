'use strict';
const fs = require('fs');
const path = require('path');
const os = require('os');
const cp = require('child_process');
const runner = require('./isolated-runner.js');
/** 一个确定不存在的 pid：用于伪造「锁主人已死」与「worker 已死」。 */
function freePid(from) {
  for (let p = from || 65000; p < 70000; p += 1) if (!fs.existsSync('/proc/' + p)) return p;
  throw new Error('no free pid');
}
function runAll(a) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'wa-isolation-lock-'));
  const lockDir = path.join(root, 'lock');
  try {
    const progress = require('./section-progress');
    const entry = fs.readFileSync(path.join(__dirname, 'run.js'), 'utf8');
    const guard = entry.indexOf('if (require.main !== module) return;');
    a(guard > 0 && guard < entry.indexOf('__isolatedRunner.launch('),
      'isolation: importing the entry during an audit cannot launch a nested regression');
    const begin = entry.indexOf("__sectionProgress.start('index.js / loadScript");
    const end = entry.indexOf('__sectionProgress.complete(');
    a(begin > 0 && begin < entry.indexOf('assert(_fnStart') && end > entry.lastIndexOf('await runScript(')
      && end === entry.lastIndexOf('__sectionProgress.complete(') && end < entry.lastIndexOf('（末节）'),
      'isolation: journal spans loader assertions through the final script, closing once');
    const rec = progress.recorder(root);
    rec.start('A', 0, 0, []);
    rec.start('B', 1, 0, []);
    fs.appendFileSync(path.join(root, 'completed-sections.jsonl'), '{"ordinal":2');
    const interrupted = progress.interruptionProgress('■ A\n■ nested\n■ B\n⏱ 154.62s', progress.completed(root));
    a(interrupted === '跑到「B」· 已完成节 1 · 日志可见标题 3',
      'isolation: extra log headings, timing and a partial journal row do not advance completed count');
    const lock = runner.acquireLock(lockDir);
    a(runner.inspectLock(lockDir).state === 'active', 'isolation: owned lock has live process identity');
    let rejected = false;
    try { runner.acquireLock(lockDir); } catch (e) { rejected = e.code === 'EEXIST'; }
    a(rejected, 'isolation: concurrent acquisition rejected');
    const ownerPath = path.join(lockDir, 'owner.json');
    const owner = JSON.parse(fs.readFileSync(ownerPath, 'utf8'));
    fs.writeFileSync(ownerPath, JSON.stringify({ ...owner, token: 'replacement' }));
    rejected = false;
    try { lock.release(); } catch (e) { rejected = /ownership/.test(e.message); }
    a(rejected && fs.existsSync(ownerPath), 'isolation: changed token prevents deleting replacement owner');
    fs.writeFileSync(ownerPath, JSON.stringify(owner));
    fs.writeFileSync(ownerPath, JSON.stringify({ ...owner, start: String(BigInt(owner.start) + 1n) }));
    a(runner.inspectLock(lockDir).state === 'stale', 'isolation: reused PID with different start is stale');
    fs.writeFileSync(ownerPath, 'broken');
    a(runner.inspectLock(lockDir).state === 'unknown', 'isolation: unreadable identity never treated as stale');
    fs.writeFileSync(ownerPath, JSON.stringify(owner));
    lock.release();
    a(!fs.existsSync(lockDir), 'isolation: owner releases own empty lock');
    const src = path.join(root, 'source'); fs.mkdirSync(src);
    fs.writeFileSync(path.join(src, 'item'), 'before');
    const first = runner.snapshot(src);
    fs.writeFileSync(path.join(src, 'item'), 'after');
    a(first.item !== runner.snapshot(src).item, 'isolation: source hash detects mutation');
    fs.symlinkSync(path.join(src, 'item'), path.join(src, 'link'));
    rejected = false;
    try { runner.snapshot(src); } catch (e) { rejected = /symlink/.test(e.message); }
    a(rejected, 'isolation: symlink cannot redirect candidate writes into source');
    const oldToken = process.env.WA_ISOLATED_TOKEN, oldWork = process.env.WA_ISOLATED_WORK;
    try {
      process.env.WA_ISOLATED_TOKEN = 'forged'; process.env.WA_ISOLATED_WORK = src;
      a(!runner.isWorker(src), 'isolation: environment flags alone cannot bypass isolation');
      const env = runner.cleanEnv(root);
      a(!env.WA_ISOLATED_TOKEN && !env.WA_ISOLATED_WORK, 'isolation: inherited bypass flags stripped');
      a(env.HOME === root && env.GIT_CONFIG_NOSYSTEM === '1', 'isolation: Git config uses independent home');
    } finally {
      if (oldToken === undefined) delete process.env.WA_ISOLATED_TOKEN; else process.env.WA_ISOLATED_TOKEN = oldToken;
      if (oldWork === undefined) delete process.env.WA_ISOLATED_WORK; else process.env.WA_ISOLATED_WORK = oldWork;
    }
    const clean = fs.readFileSync(path.join(__dirname, 'isolated-runner.js'), 'utf8');
    const anchor = "if (entry.isSymbolicLink()) throw new Error('symlink rejected: ' + path.relative(root, abs));";
    a(clean.split(anchor).length === 2, 'isolation: mutation anchor unique');
    const broken = clean.replace(anchor, 'if (entry.isSymbolicLink()) continue;');
    const vm = require('vm');
    const box = { module: { exports: {} }, exports: {}, require, process, console, setTimeout, clearTimeout };
    vm.runInNewContext(broken, box, { filename: 'isolated-runner-broken.js' });
    rejected = false;
    try { box.module.exports.snapshot(src); } catch (e) { rejected = /symlink/.test(e.message); }
    a(!rejected, 'isolation: same symlink criterion fails on real weakened source');
    // v2.253.0：**审计行必须落在 run.log 首行**。父进程先前用 appendFileSync 另开 fd 追加，
    //   而 logFile 是以 'wx' 打开的、子进程共用同一 fd 且偏移在 0 —— 父写的内容随后被子进程
    //   从 0 覆盖（现场实证：修前所有 run.log 里 `wrap 裁剪` 一条都查不到）。故本处直接钉
    //   「源码上写的是 writeSync(fd, …)」+「不再出现 appendFileSync(logFile, pruneNote…)」。
    const noteAnchor = 'fs.appendFileSync(logFile, pruneNote + String.fromCharCode(10));';
    a(clean.indexOf('fs.writeSync(fd, pruneNote + String.fromCharCode(10));') >= 0,
      'isolation: prune audit line is written through the shared log fd (not clobbered by worker)');
    a(clean.indexOf(noteAnchor) < 0, 'isolation: the clobbering appendFileSync on the prune note is gone');
    // v2.253.0：**外壳不给内存参数时必须有默认值**。v2.230.0 只修了「给了要转发」，
    //   没修「没给」，而 `node tests/run.js` 的常态就是没给 ⇒ worker 按 V8 默认值涨到 2 GB
    //   即 SIGABRT（沙箱 GfsZHM 现场：该节 49/0 全过却被记成 RC 3）。判据两向：
    //   缺省补值在位 + 调用方显式给值时不被覆盖。
    const hasDefault = /if \(!memArgv\.some\([\s\S]{0,120}--max-old-space-size[\s\S]{0,80}memArgv\.push\('--max-old-space-size=\d+'\)/.test(clean);
    a(hasDefault, 'isolation: worker gets a default heap cap when the shell passes none');
    const memSrc = clean.slice(clean.indexOf('const memArgv'), clean.indexOf('child = cp.spawn(process.execPath, memArgv'));
    a(/!memArgv\.some\(/.test(memSrc) && /--max-old-space-size\(=\|\$\)/.test(memSrc),
      'isolation: the default is gated on the caller not having passed --max-old-space-size (no override)');
    // v2.253.0：**节名写错要显式点名**（沙箱 UKFBEG 现场：传「…不再取决于开关」而真名是
    //   「…不再取决于开发机装没装 npm 包」⇒ 每节都 skip、裸语句节体照跑 ⇒ 119 条假失败
    //   且 1700s 跑不完；旧日志只说「未命中任何节」，读起来像「这节没事」）。
    //   判据：拒裁分支里必须尝试列出候选名，且候选为空时也要说「一个候选都没找到」。
    const rej = clean.slice(clean.indexOf('const runPath = path.join(prepared.work'),
      clean.indexOf('wrap 裁剪失败（拒裁兜底'));
    a(/P\.scan\(/.test(rej) && /near\.length \?/.test(rej) && /一个候选都没找到/.test(rej),
      'isolation: a non-matching selector names the closest candidates instead of one vague line');

    // v2.253.0：**两态必须分开判**。旧实现把「没有 owner.json」与「owner.json 读不出」都塌成
  //   unknown，于是 acquireLock 在 mkdir 与写 owner 之间猝死留下的空锁目录永远回收不了，
  //   现场两次都是人肉 rm -rf。判据两向：no-owner 可回收、unknown 仍拒（并带出 why 便于人工查）。
  const noOwner = path.join(root, 'no-owner'); fs.mkdirSync(noOwner);
  a(runner.inspectLock(noOwner).state === 'no-owner',
    'isolation: lock dir without owner.json reads as no-owner (not unknown)');
  a(runner.recoverLock(noOwner) === true && !fs.existsSync(noOwner),
    'isolation: no-owner lock (died between mkdir and write) is reclaimed');
  const unknownDir = path.join(root, 'unknowable'); fs.mkdirSync(unknownDir);
  fs.writeFileSync(path.join(unknownDir, 'owner.json'), 'broken');
  const unk = runner.inspectLock(unknownDir);
  a(unk.state === 'unknown' && !!unk.why,
    'isolation: unreadable owner.json stays unknown and reports why (' + unk.why + ')');
  rejected = false;
  try { runner.recoverLock(unknownDir); } catch (e) { rejected = /not recoverable: unknown/.test(e.message) && /broken/.test(e.message); }
  a(rejected && fs.existsSync(unknownDir),
    'isolation: unknown lock is refused with the reason, not silently reclaimed');

  // ── 陈旧锁回收：只有「主人确死 + 该任务没有活着的 worker」两条同时成立才允许 ──
    const rDir = path.join(root, 'recover'); fs.mkdirSync(rDir);
    const rTask = path.join(root, 'recover-task'); fs.mkdirSync(rTask);
    fs.writeFileSync(path.join(rTask, 'result.json'), JSON.stringify({ status: 'running', childPid: freePid(66000) }));
    fs.mkdirSync(rDir, { recursive: true });
    const deadPid = freePid(67000);
    fs.writeFileSync(path.join(rDir, 'owner.json'),
      JSON.stringify({ pid: deadPid, start: '1', token: 't', task: rTask }));
    a(runner.inspectLock(rDir).state === 'stale', 'isolation: dead-owner lock is stale');
    a(runner.recoverLock(rDir) === true && !fs.existsSync(rDir), 'isolation: stale lock with dead worker is reclaimed');
    // 回收后目录已不存在：再回收必须抛（不可判定），不能静默返回成功
    rejected = false;
    try { runner.recoverLock(rDir); } catch (e) { rejected = /not recoverable/.test(e.message); }
    a(rejected, 'isolation: recovery on absent lock throws instead of silently succeeding');

    // 活着的 worker 挡住回收：主人死了但 worker 还在跑时，回收会让第二个任务与残留 worker 同时写
    const live = cp.spawn(process.execPath, ['-e', 'setInterval(function(){},1000);'], { stdio: 'ignore' });
    try {
      const rDir2 = path.join(root, 'recover2'); fs.mkdirSync(rDir2);
      const rTask2 = path.join(root, 'recover-task2'); fs.mkdirSync(rTask2);
      fs.writeFileSync(path.join(rTask2, 'result.json'), JSON.stringify({ status: 'running', childPid: live.pid }));
      fs.writeFileSync(path.join(rDir2, 'owner.json'),
        JSON.stringify({ pid: freePid(68000), start: '1', token: 't', task: rTask2 }));
      rejected = false;
      try { runner.recoverLock(rDir2); } catch (e) { rejected = /live worker/.test(e.message); }
      a(rejected && fs.existsSync(rDir2), 'isolation: live worker blocks stale-lock reclamation');
      a(runner.liveChild(rTask2) === live.pid, 'isolation: liveChild reports the surviving worker pid');
      // 活锁主人不得被回收（不能只按「pid 存在」判断 stale）
      const held = runner.acquireLock(path.join(root, 'recover3'), rTask2);
      rejected = false;
      try { runner.recoverLock(path.join(root, 'recover3')); } catch (e) { rejected = /not recoverable/.test(e.message); }
      a(rejected, 'isolation: active lock is never recoverable');
      held.release();
    } finally { live.kill('SIGKILL'); }
  } finally { fs.rmSync(root, { recursive: true, force: true }); }
}
async function runIntegration(a) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'wa-isolation-integration-'));
  const source = path.join(root, 'source'), task = path.join(root, 'task');
  fs.mkdirSync(source); fs.mkdirSync(task);
  const log = fs.openSync(path.join(root, 'setup.log'), 'w');
  const env = runner.cleanEnv(root);
  function git(args) {
    const r = cp.spawnSync('git', args, { cwd: source, env, stdio: ['ignore', log, log] });
    if (r.status !== 0 || r.error) throw new Error('fixture git failed');
  }
  try {
    git(['-c', 'init.templateDir=', 'init', '--quiet']);
    fs.writeFileSync(path.join(source, 'baseline.txt'), 'historical');
    fs.writeFileSync(path.join(source, 'removed.txt'), 'remove in candidate');
    git(['add', '-A']);
    git(['-c', 'user.name=Fixture', '-c', 'user.email=fixture@invalid', '-c', 'commit.gpgsign=false', 'commit', '--quiet', '-m', 'baseline']);
    git(['config', 'remote.origin.url', 'https://fixture-user:DO-NOT-COPY@example.invalid/repo']);
    const sourceGitBefore = fs.readFileSync(path.join(source, '.git/config'));
    fs.writeFileSync(path.join(source, 'baseline.txt'), 'uncommitted');
    fs.unlinkSync(path.join(source, 'removed.txt'));
    fs.writeFileSync(path.join(source, 'untracked.txt'), 'new file');
    const prepared = runner.prepare(source, task, log);
    a(fs.readFileSync(path.join(prepared.work, 'baseline.txt'), 'utf8') === 'uncommitted', 'isolation E2E: uncommitted candidate is tested');
    a(fs.existsSync(path.join(prepared.work, 'untracked.txt')) && !fs.existsSync(path.join(prepared.work, 'removed.txt')), 'isolation E2E: untracked additions and deletions preserved');
    const outPath = path.join(root, 'git-show.txt'), fd = fs.openSync(outPath, 'w');
    const show = cp.spawnSync('git', ['show', 'HEAD:baseline.txt'], { cwd: prepared.work, env: prepared.env, stdio: ['ignore', fd, log] });
    fs.closeSync(fd);
    a(show.status === 0 && fs.readFileSync(outPath, 'utf8') === 'historical', 'isolation E2E: independent historical HEAD not candidate baseline');
    a(!fs.readFileSync(path.join(prepared.work, '.git/config'), 'utf8').includes('DO-NOT-COPY'), 'isolation E2E: origin credential absent from independent Git');
    const marker = path.join(root, 'mutated');
    const script = 'const fs=require("fs");fs.writeFileSync("baseline.txt","polluted");fs.writeFileSync(process.argv[1],"ready");setInterval(()=>{},1000);';
    const child = cp.spawn(process.execPath, ['-e', script, marker], { cwd: prepared.work, env: prepared.env, stdio: ['ignore', log, log] });
    let childError;
    child.once('error', e => { childError = e; });
    const exited = new Promise(resolve => child.once('exit', (code, signal) => resolve({ code, signal })));
    try {
      for (let i = 0; i < 100 && !fs.existsSync(marker) && !childError; i++) await new Promise(r => setTimeout(r, 20));
      if (childError) throw childError;
      a(fs.existsSync(marker), 'isolation E2E: real worker reached mutation window');
      child.kill('SIGKILL');
      const exit = await exited;
      a(exit.signal === 'SIGKILL', 'isolation E2E: worker interrupted without finally');
      a(fs.readFileSync(path.join(prepared.work, 'baseline.txt'), 'utf8') === 'polluted', 'isolation E2E: interruption actually left candidate residue');
      a(JSON.stringify(runner.snapshot(source)) === JSON.stringify(prepared.before), 'isolation E2E: main source unchanged after forced interruption');
      a(fs.readFileSync(path.join(source, '.git/config')).equals(sourceGitBefore), 'isolation E2E: source Git config unchanged');
    } finally { if (child.exitCode === null && child.signalCode === null) child.kill('SIGKILL'); }
  } finally { fs.closeSync(log); fs.rmSync(root, { recursive: true, force: true }); }
}
async function runGuard(a) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'wa-isolation-guard-'));
  const taskOf = n => { const d = path.join(root, n); fs.mkdirSync(d); return d; };
  const MARK = '.wa-run-owner.json';
  const childCode = [
    "const r = require(process.argv[1]);",
    "r.watchParent(process.argv[2], 120);",
    "setInterval(function(){}, 1000);"
  ].join('\n');
  const spawnGuard = task => cp.spawn(process.execPath, ['-e', childCode, path.join(__dirname, 'isolated-runner.js'), task],
    { stdio: 'ignore' });
  const waitExit = (child, ms) => new Promise(resolve => {
    const t = setTimeout(() => resolve(null), ms);
    child.once('exit', (code, signal) => { clearTimeout(t); resolve({ code, signal }); });
  });
  try {
    // ① 父已消失 → worker 必须自杀并留下孤儿证据（而不是被 init 收养后继续跑）
    const t1 = taskOf('orphan');
    fs.writeFileSync(path.join(t1, MARK), JSON.stringify({ token: 'x', work: 'y', source: 'z', parent: freePid(69000), start: '1' }));
    const c1 = spawnGuard(t1);
    let exit = await waitExit(c1, 6000);
    a(exit !== null && exit.signal === 'SIGKILL', 'isolation guard: orphan worker kills itself when parent is gone (实 '
      + JSON.stringify(exit) + ')');
    let evidence = null;
    try { evidence = JSON.parse(fs.readFileSync(path.join(t1, 'orphan.json'), 'utf8')); } catch (e) {}
    a(evidence && evidence.reason === 'parent-gone',
      'isolation guard: orphan evidence written before self-kill (实 ' + JSON.stringify(evidence) + ')');

    // ② 父活着 → 看护必须零副作用（不能把正常任务当孤儿杀掉）
    const t2 = taskOf('alive');
    fs.writeFileSync(path.join(t2, MARK), JSON.stringify({ token: 'x', work: 'y', source: 'z', parent: process.pid, start: runner.identity(process.pid) }));
    const c2 = spawnGuard(t2);
    const still = await waitExit(c2, 900);
    a(still === null && c2.exitCode === null && c2.signalCode === null,
      'isolation guard: live parent leaves worker untouched (实 ' + JSON.stringify(still) + ')');
    a(!fs.existsSync(path.join(t2, 'orphan.json')), 'isolation guard: no orphan evidence while parent is alive');
    c2.kill('SIGKILL'); await waitExit(c2, 2000);

    // ①b v2.582.0 收口：**孤儿证据之外，还必须把盘上的 running 收成终态**。
    //   病根（现场 /tmp/worldaxis-regression-D9FOP2）：外壳被 SIGKILL（不可捕获）后
    //   result.json 永久停在 running —— 轮询方永远等下去，日志停在某节不动又读起来
    //   像「那节卡死」。两句都是读数撒谎。本条钉的就是那一半。
    const t1b = taskOf('orphan-finish');
    fs.writeFileSync(path.join(t1b, MARK), JSON.stringify({ token: 'x', work: 'y', source: 'z', parent: freePid(69000), start: '1' }));
    fs.writeFileSync(path.join(t1b, 'result.json'), JSON.stringify({ status: 'running', task: t1b, startedAt: 1, childPid: 999 }));
    const c1b = spawnGuard(t1b);
    await waitExit(c1b, 6000);
    let fin = null;
    try { fin = JSON.parse(fs.readFileSync(path.join(t1b, 'result.json'), 'utf8')); } catch (e) {}
    a(fin && fin.status === 'runner-failed' && fin.stopping === 'detached' && !!fin.finishedAt,
      'isolation guard: orphan worker closes a still-running result as runner-failed/detached (实 ' + JSON.stringify(fin) + ')');
    a(fin && fin.detached && fin.detached.why === 'parent-gone',
      'isolation guard: detached evidence names the cause (实 ' + JSON.stringify(fin && fin.detached) + ')');
    // 已写终态时**不许覆盖**（正常收尾过的结果逐字不动）
    const t1c = taskOf('orphan-finished');
    fs.writeFileSync(path.join(t1c, MARK), JSON.stringify({ token: 'x', work: 'y', source: 'z', parent: freePid(69000), start: '1' }));
    const doneRec = JSON.stringify({ status: 'passed', summary: '通过 1 / 失败 0', startedAt: 1, finishedAt: 2 });
    fs.writeFileSync(path.join(t1c, 'result.json'), doneRec);
    const c1c = spawnGuard(t1c);
    await waitExit(c1c, 6000);
    a(fs.readFileSync(path.join(t1c, 'result.json'), 'utf8') === doneRec,
      'isolation guard: an already-finished result is not overwritten');
    // 同步探测（每节边界用）：孤儿 ⇒ true / 父在 ⇒ false；未武装（无 mark）⇒ armed:false
    const t1d = taskOf('probe');
    fs.writeFileSync(path.join(t1d, MARK), JSON.stringify({ token: 'x', work: 'y', source: 'z', parent: freePid(69000), start: '1' }));
    a(runner.probeOrphan(t1d).orphan === true, 'isolation guard: probeOrphan reports orphan synchronously (no timer needed)');
    fs.writeFileSync(path.join(t1d, MARK), JSON.stringify({ token: 'x', work: 'y', source: 'z', parent: process.pid, start: runner.identity(process.pid) }));
    a(runner.probeOrphan(t1d).orphan === false, 'isolation guard: probeOrphan stays quiet while parent is alive');
    const t1e = taskOf('nomark2');
    a(runner.probeOrphan(t1e).armed === false, 'isolation guard: probeOrphan is unarmed without a mark (零副作用)');

    // ③ pid 被复用（同 pid、不同 starttime）也算父已死 —— 只看「进程存在」会漏
    const t3 = taskOf('reused');
    fs.writeFileSync(path.join(t3, MARK), JSON.stringify({ token: 'x', work: 'y', source: 'z', parent: process.pid, start: String(BigInt(runner.identity(process.pid)) + 1n) }));
    const c3 = spawnGuard(t3);
    exit = await waitExit(c3, 6000);
    a(exit !== null && exit.signal === 'SIGKILL',
      'isolation guard: reused pid (same pid, different start) treated as gone (实 ' + JSON.stringify(exit) + ')');

    // ④ 标记缺失/不可读时不得误杀：看护未武装，进程继续活着
    const t4 = taskOf('nomark');
    const c4 = spawnGuard(t4);
    const alive4 = await waitExit(c4, 700);
    a(alive4 === null, 'isolation guard: unreadable mark does not arm the watcher (实 ' + JSON.stringify(alive4) + ')');
    c4.kill('SIGKILL'); await waitExit(c4, 2000);
  } finally { fs.rmSync(root, { recursive: true, force: true }); }
}
module.exports = { runAll, runIntegration, runGuard };
if (require.main === module) {
  let pass = 0, fail = 0;
  const a = (ok, name) => { if (ok) pass++; else fail++; console.log((ok ? 'PASS ' : 'FAIL ') + name); };
  Promise.resolve().then(() => runAll(a)).then(() => runIntegration(a)).then(() => runGuard(a))
    .then(() => { console.log('isolation ' + pass + '/' + fail); process.exitCode = fail ? 1 : 0; })
    .catch(e => { console.error(e); process.exitCode = 2; });
}
