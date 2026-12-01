// WorldAxis tests/git-store-guard-v33.js —— V33 OP8 仓库对象防护专锁
//
// 在临时仓里复现 12-01 的事故形态：把一个 loose object 换成指向不存在文件的符号链接。
//   A  check 能发现：悬空链接数 > 0，且该对象所在分支报「读不到」。
//   B  heal 只删悬空链接：同目录里一个目标存在的链接、一个普通文件都原样保留。
//   C  heal 之后重新写入同一内容，分支恢复完整（check 转绿）。
//   D  bundle 写在仓外、能 verify；坏仓拒绝打包；保留个数生效。
//   N  负控制：没有悬空时 heal 不删任何东西；install 不覆盖他人 hook。
//   单独跑：node tests/git-store-guard-v33.js
'use strict';
const fs = require('fs');
const path = require('path');
const os = require('os');
const cp = require('child_process');
const G = require('../tools/git-store-guard.js');

let pass = 0, fail = 0;
function a(cond, name) { if (cond) pass++; else { fail++; console.log('  ✗ ' + name); } }
function sh(cwd, args, input) {
  const r = cp.spawnSync('git', args, { cwd: cwd, encoding: 'utf8', input: input });
  return (r.stdout || '').trim();
}

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'wa-gsg-'));
const repo = path.join(root, 'repo');
const bdir = path.join(root, 'bundles');
process.env.WA_BUNDLE_DIR = bdir;
process.env.WA_BUNDLE_KEEP = '2';
try {
  fs.mkdirSync(repo);
  sh(repo, ['init', '-q', '-b', 'main']);
  sh(repo, ['config', 'user.email', 't@t']); sh(repo, ['config', 'user.name', 't']);
  fs.writeFileSync(path.join(repo, 'a.txt'), 'alpha\n');
  sh(repo, ['add', 'a.txt']); sh(repo, ['commit', '-q', '-m', 'one']);
  a(G.check(repo).ok === true, 'A0 新仓 check 为绿');

  // 复现事故：把 a.txt 的 blob 换成悬空链接
  const blob = sh(repo, ['hash-object', 'a.txt']);
  const objDir = path.join(repo, '.git', 'objects', blob.slice(0, 2));
  const objPath = path.join(objDir, blob.slice(2));
  fs.unlinkSync(objPath);
  fs.symlinkSync(path.join(objDir, '.l2s.tmp_obj_GONE0001'), objPath);
  // 同目录放一个目标存在的链接、一个普通文件、一个悬空的 .l2s 记账链接，验证 heal 不误删
  const liveTarget = path.join(objDir, '.l2s.keep0001');
  fs.writeFileSync(liveTarget, 'x');
  const liveLink = path.join(objDir, '.l2s.keep');
  fs.symlinkSync(liveTarget, liveLink);
  const deadL2s = path.join(objDir, '.l2s.tmp_obj_DEAD0001');
  fs.symlinkSync(deadL2s + '.0001', deadL2s);

  const c1 = G.check(repo);
  a(c1.ok === false && c1.dangling === 1, 'A1 check 发现 1 个占对象路径的悬空链接（实 ' + c1.dangling + '）');
  a(c1.l2sGarbage === 1, 'A3 悬空的 .l2s 记账链接单独计数（实 ' + c1.l2sGarbage + '）');
  a(c1.badRefs.length === 1 && c1.badRefs[0].missing >= 1, 'A2 main 分支报读不到对象（实 ' + JSON.stringify(c1.badRefs) + '）');
  const b0 = G.bundle(repo);
  a(b0.ok === false && b0.reason === 'unhealthy', 'D1 坏仓拒绝打包');

  const h = G.heal(repo);
  a(h.removed === 1, 'B1 heal 只删 1 个悬空链接（实 ' + h.removed + '）');
  a(fs.existsSync(liveLink) && fs.existsSync(liveTarget), 'B2 目标存在的链接与普通文件原样保留');
  a(fs.lstatSync(deadL2s).isSymbolicLink(), 'B4 不带 --prune-l2s 时 .l2s 记账链接不动');
  a(h.after.dangling === 0 && h.after.ok === false, 'B3 heal 后无悬空，但对象仍缺（heal 不伪造内容）');

  sh(repo, ['hash-object', '-w', 'a.txt']);
  a(G.check(repo).ok === true, 'C1 重新写入同一内容后分支完整（.l2s 记账链接不判红）');
  const hg = G.heal(repo, { pruneGarbage: true });
  a(hg.prunedGarbage === 1 && !fs.existsSync(deadL2s) && fs.existsSync(liveLink), 'B5 --prune-l2s 只清悬空记账链接');

  const b1 = G.bundle(repo);
  a(b1.ok === true && b1.file.indexOf(bdir) === 0, 'D2 bundle 写在仓外目录');
  a(b1.ok && sh(repo, ['bundle', 'verify', b1.file]) !== null, 'D3 bundle 可 verify');
  G.bundle(repo); G.bundle(repo);
  const n = fs.readdirSync(bdir).filter(function (x) { return /\.bundle$/.test(x); }).length;
  a(n <= 2, 'D4 只保留最近 2 个 bundle（实 ' + n + '）');

  const h2 = G.heal(repo);
  a(h2.removed === 0, 'N1 没有悬空时 heal 不删任何东西');
  const hp = path.join(repo, '.git', 'hooks', 'post-commit');
  fs.writeFileSync(hp, '#!/bin/sh\necho mine\n', { mode: 0o755 });
  const ins = G.install(repo);
  a(ins.ok === false && fs.readFileSync(hp, 'utf8').indexOf('echo mine') >= 0, 'N2 install 不覆盖他人 hook');
  fs.unlinkSync(hp);
  const ins2 = G.install(repo);
  a(ins2.ok === true && fs.readFileSync(hp, 'utf8').indexOf(G.SIGN) >= 0, 'N3 无他人 hook 时 install 成功且带签名');
} finally {
  fs.rmSync(root, { recursive: true, force: true });
}

if (fail) { console.log('GIT-STORE-GUARD-V33: FAIL ' + fail + ' / ' + (pass + fail)); process.exit(1); }
console.log('GIT-STORE-GUARD-V33: pass（' + pass + ' 项）');