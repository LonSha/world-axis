#!/usr/bin/env node
/**
 * WorldAxis tools/git-store-guard.js (V33 OP8) — 仓库对象防护
 *
 * ── 病灶 ──────────────────────────────────────────────────────────────
 *   2026-11-30 ～ 12-01，proot 的 link2symlink 把一批新写入的 loose object 留成了
 *   **指向不存在文件的符号链接**（`objects/xx/<hash> -> objects/xx/.l2s.tmp_obj_…`）。
 *   git 读它报 "could not get object info"，写同一个对象报 "Operation not permitted"。
 *   结果是 master 丢 1 个、feat/reality-engine 丢 11 个提交的对象，只能靠工作区重建。
 *   `core.createObject=rename` 之后仍会生成 `.l2s` 链接（链接本身无害，悬空才致命）。
 *
 * ── 子命令 ────────────────────────────────────────────────────────────
 *   check        只读。报告：占着对象路径的悬空链接数、每个分支可达对象里读不到的个数。
 *                任何一项非零 ⇒ 退出码 1。悬空的 proot `.l2s.*` 记账链接只计数不判红（git 视为 garbage）。
 *   heal         删除**占着对象路径、目标不存在**的悬空链接（只删链接，从不删真文件；目标存在的链接不动），
 *                然后重跑 check。删掉的链接本来就读不出内容，删后 git 才能重新写入同一对象。
 *                `--prune-l2s` 额外清掉悬空的 `.l2s.*` 记账链接。
 *   bundle       把全部分支写成一个 bundle 放到仓外（默认 ~/.worldaxis-bundles/<仓名>/），
 *                写前先 check（坏仓不打包，免得把缺对象的历史当成备份），保留最近 N 个（默认 5）。
 *   post-commit  hook 入口：check；有悬空就 heal；健康才 bundle。只打印，不阻断提交
 *                （提交已经发生，阻断无意义；要紧的是当场发现、当场留备份）。
 *   install      显式安装 post-commit hook（已有非本工具的同名 hook ⇒ 拒绝，不覆盖）。
 *
 * ── 口径 ──────────────────────────────────────────────────────────────
 *   ① 只读子命令不写任何东西；heal 只删悬空链接，删除前逐个复核「目标确实不存在」。
 *   ② bundle 目录在仓外：仓内对象坏了，仓内的备份也会一起坏。
 *   ③ 环境变量 WA_BUNDLE_DIR 覆盖备份目录；WA_BUNDLE_KEEP 覆盖保留个数。
 */
'use strict';
const fs = require('fs');
const path = require('path');
const os = require('os');
const cp = require('child_process');

const SIGN = '# @managed-by tools/git-store-guard.js';

function git(repo, args, opts) {
  const r = cp.spawnSync('git', ['-C', repo].concat(args), Object.assign({ encoding: 'utf8', maxBuffer: 1 << 28 }, opts || {}));
  return { code: r.status, out: (r.stdout || '').trim(), err: (r.stderr || '').trim() };
}

function commonDir(repo) {
  const r = git(repo, ['rev-parse', '--path-format=absolute', '--git-common-dir']);
  if (r.code !== 0) throw new Error('不是 git 仓库：' + repo);
  return r.out;
}

/** objects/ 下的符号链接分三类：目标存在 / 悬空且占着对象路径（致命：git 读不出、写不进）/
 *  悬空的 proot `.l2s.*` 记账链接（git 视为 garbage，不影响读写）。只读。 */
const OBJ_NAME = /^[0-9a-f]{38}$/;
function scanLinks(objDir) {
  const dangling = [], live = [], garbage = [];
  let names;
  try { names = fs.readdirSync(objDir); } catch (e) { return { dangling: dangling, live: live, garbage: garbage }; }
  names.forEach(function (sub) {
    if (!/^[0-9a-f]{2}$/.test(sub)) return;
    const d = path.join(objDir, sub);
    let entries;
    try { if (!fs.lstatSync(d).isDirectory()) return; entries = fs.readdirSync(d); } catch (e) { return; }
    entries.forEach(function (n) {
      const p = path.join(d, n);
      let st;
      try { st = fs.lstatSync(p); } catch (e) { return; }
      if (!st.isSymbolicLink()) return;
      let ok = true;
      try { fs.statSync(p); } catch (e) { ok = false; }
      if (ok) live.push(p);
      else if (OBJ_NAME.test(n)) dangling.push(p);
      else garbage.push(p);
    });
  });
  return { dangling: dangling, live: live, garbage: garbage };
}

/** 每个分支可达对象里读不到的个数。只读。
 *  用 --missing=print：缺对象时 rev-list 不中断，而是以 `?<hash>` 列出（否则缺一个 blob 整条就退出非零）。 */
function missingByRef(repo) {
  const refs = git(repo, ['for-each-ref', '--format=%(refname)', 'refs/heads']).out.split('\n').filter(Boolean);
  return refs.map(function (ref) {
    const list = cp.spawnSync('git', ['-C', repo, 'rev-list', '--objects', '--missing=print', ref], { encoding: 'utf8', maxBuffer: 1 << 28 });
    if (list.status !== 0) return { ref: ref, missing: -1, note: '分支顶端本身读不到' };
    const lines = list.stdout.split('\n').filter(Boolean);
    const printed = lines.filter(function (l) { return l.charAt(0) === '?'; }).length;
    const ids = lines.filter(function (l) { return l.charAt(0) !== '?'; }).map(function (l) { return l.split(' ')[0]; }).join('\n') + '\n';
    const chk = cp.spawnSync('git', ['-C', repo, 'cat-file', '--batch-check'], { input: ids, encoding: 'utf8', maxBuffer: 1 << 28 });
    const unreadable = (chk.stdout || '').split('\n').filter(function (l) { return / missing$/.test(l); }).length;
    return { ref: ref, missing: printed + unreadable };
  });
}

function check(repo) {
  const cd = commonDir(repo);
  const links = scanLinks(path.join(cd, 'objects'));
  const refs = missingByRef(repo);
  const bad = refs.filter(function (r) { return r.missing !== 0; });
  return { ok: links.dangling.length === 0 && bad.length === 0, commonDir: cd,
    dangling: links.dangling.length, liveLinks: links.live.length, l2sGarbage: links.garbage.length,
    danglingPaths: links.dangling.slice(0, 20), refs: refs, badRefs: bad };
}

/** 删除占着对象路径的悬空链接；pruneGarbage 为真时连悬空的 `.l2s.*` 记账链接一起删。 */
function heal(repo, opts) {
  const o = opts || {};
  const cd = commonDir(repo);
  const links = scanLinks(path.join(cd, 'objects'));
  let removed = 0, prunedGarbage = 0;
  function drop(p) {
    // 删除前复核：仍是符号链接、目标仍不存在
    let st; try { st = fs.lstatSync(p); } catch (e) { return false; }
    if (!st.isSymbolicLink()) return false;
    try { fs.statSync(p); return false; } catch (e) { /* 目标确实不存在 */ }
    try { fs.unlinkSync(p); return true; } catch (e) { return false; }
  }
  links.dangling.forEach(function (p) { if (drop(p)) removed++; });
  if (o.pruneGarbage) links.garbage.forEach(function (p) { if (drop(p)) prunedGarbage++; });
  return { removed: removed, prunedGarbage: prunedGarbage, after: check(repo) };
}

function bundleDir(repo) {
  const name = path.basename(path.dirname(commonDir(repo))) || 'repo';
  return process.env.WA_BUNDLE_DIR || path.join(os.homedir(), '.worldaxis-bundles', name);
}

function bundle(repo) {
  const c = check(repo);
  if (!c.ok) return { ok: false, reason: 'unhealthy', check: c };
  const dir = bundleDir(repo);
  fs.mkdirSync(dir, { recursive: true });
  const head = git(repo, ['rev-parse', '--short', 'HEAD']).out || 'nohead';
  const stamp = new Date().toISOString().replace(/[:.]/g, '').replace('T', '-').slice(0, 15);
  const file = path.join(dir, stamp + '-' + head + '.bundle');
  const tmp = file + '.part';
  const mk = git(repo, ['bundle', 'create', tmp, '--branches']);
  if (mk.code !== 0) { try { fs.unlinkSync(tmp); } catch (e) { /* 无 */ } return { ok: false, reason: 'bundle-failed', err: mk.err }; }
  const ver = git(repo, ['bundle', 'verify', tmp]);
  if (ver.code !== 0) { try { fs.unlinkSync(tmp); } catch (e) { /* 无 */ } return { ok: false, reason: 'verify-failed', err: ver.err }; }
  fs.renameSync(tmp, file);
  const keep = Math.max(1, parseInt(process.env.WA_BUNDLE_KEEP || '5', 10) || 5);
  const all = fs.readdirSync(dir).filter(function (n) { return /\.bundle$/.test(n); }).sort();
  const drop = all.slice(0, Math.max(0, all.length - keep));
  drop.forEach(function (n) { try { fs.unlinkSync(path.join(dir, n)); } catch (e) { /* 无 */ } });
  return { ok: true, file: file, bytes: fs.statSync(file).size, kept: all.length - drop.length, dropped: drop.length };
}

function postCommit(repo) {
  let c = check(repo);
  const out = { check: c };
  if (c.dangling > 0) { out.heal = heal(repo); c = out.heal.after; }
  out.bundle = c.ok ? bundle(repo) : { ok: false, reason: 'unhealthy' };
  return out;
}

function install(repo) {
  const hooksDir = git(repo, ['rev-parse', '--path-format=absolute', '--git-path', 'hooks']).out;
  const hp = path.join(hooksDir, 'post-commit');
  if (fs.existsSync(hp) && fs.readFileSync(hp, 'utf8').indexOf(SIGN) < 0) {
    return { ok: false, reason: 'foreign-hook', path: hp };
  }
  const body = '#!/bin/sh\n' + SIGN + '\n'
    + '# 提交后查仓库对象：悬空链接就地清掉，健康才在仓外留 bundle。只打印，不阻断。\n'
    + 'node "$(git rev-parse --show-toplevel)/tools/git-store-guard.js" post-commit || true\n';
  fs.mkdirSync(hooksDir, { recursive: true });
  fs.writeFileSync(hp, body, { mode: 0o755 });
  return { ok: true, path: hp };
}

function summary(c) {
  const lines = ['占对象路径的悬空链接 ' + c.dangling + ' · 有效链接 ' + c.liveLinks + ' · 悬空 .l2s 记账链接 ' + c.l2sGarbage + '（不影响读写，heal --prune-l2s 可清）'];
  c.refs.forEach(function (r) { lines.push('  ' + r.ref + '：读不到 ' + (r.missing < 0 ? '顶端' : r.missing + ' 个对象')); });
  lines.push(c.ok ? '✓ 仓库对象完整' : '✗ 仓库对象有缺口（先 heal；缺对象需从远端或 bundle 取回）');
  return lines.join('\n');
}

if (require.main === module) {
  const argv = process.argv.slice(2);
  const cmd = argv[0] || 'check';
  const asJson = argv.indexOf('--json') >= 0;
  const repoArg = argv.filter(function (a) { return /^--repo=/.test(a); })[0];
  const repo = repoArg ? repoArg.slice(7) : process.cwd();
  let res, code = 0;
  try {
    if (cmd === 'check') { res = check(repo); code = res.ok ? 0 : 1; if (!asJson) console.log(summary(res)); }
    else if (cmd === 'heal') { res = heal(repo, { pruneGarbage: argv.indexOf('--prune-l2s') >= 0 }); code = res.after.ok ? 0 : 1; if (!asJson) console.log('清掉占对象路径的悬空链接 ' + res.removed + ' 个、.l2s 记账链接 ' + res.prunedGarbage + ' 个\n' + summary(res.after)); }
    else if (cmd === 'bundle') { res = bundle(repo); code = res.ok ? 0 : 1; if (!asJson) console.log(res.ok ? '✓ bundle ' + res.file + '（' + res.bytes + ' 字节，保留 ' + res.kept + ' 个）' : '✗ 未打包：' + res.reason); }
    else if (cmd === 'post-commit') {
      res = postCommit(repo); code = 0;
      if (!asJson) console.log('[git-store-guard] ' + (res.heal ? '清掉悬空链接 ' + res.heal.removed + ' 个；' : '')
        + (res.bundle.ok ? '备份 ' + path.basename(res.bundle.file) : '未备份（' + res.bundle.reason + '）——跑 node tools/git-store-guard.js check 看明细'));
    }
    else if (cmd === 'install') { res = install(repo); code = res.ok ? 0 : 1; if (!asJson) console.log(res.ok ? '✓ 已安装 ' + res.path : '✗ 拒绝覆盖他人 hook：' + res.path); }
    else { console.log('用法：node tools/git-store-guard.js check|heal|bundle|post-commit|install [--json] [--repo=路径]'); code = 2; }
  } catch (e) { console.log('✗ ' + e.message); code = 2; }
  if (asJson && res) console.log(JSON.stringify(res));
  process.exit(code);
}

module.exports = { scanLinks: scanLinks, check: check, heal: heal, bundle: bundle, postCommit: postCommit, install: install, SIGN: SIGN };