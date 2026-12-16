#!/usr/bin/env node
/**
 * WorldAxis tools/release-gate.js (v2.665.0 / R351 EV-2) — 发版门禁的唯一入口
 *
 * ── 它治什么（起因是现场）──────────────────────────────────────────────
 *   此前每次发版，我是**手写一串** `setsid nohup sh -c '…九条测试…'`。
 *   清单活在命令行历史里，不在仓库里。后果三条：
 *     ① 漏跑一条没有任何东西会红 —— v2.663.0 那轮就漏了 `release-manifest`，
 *        直到下一版它报出「三处版本载体停在 2.657.0」才被发现；
 *     ② 换个人（或换个 AI）发版，他不知道该跑哪几条；
 *     ③ 「哪些算发版门禁」与 `docs/gates.md` 的九道门禁是**两份说法**，谁也不是判据。
 *
 * ── 口径（否定式）─────────────────────────────────────────────────
 *   · **不做自动发现**：`tests/` 有 890 个文件，自动全跑那是 `tests/run.js` 的事。
 *     自动发现会把新测试悄悄塞进发版路径，也会把废弃测试悄悄留在里面 ——
 *     加项/减项必须是一次可 review 的改动。
 *   · **清单里写了但文件不在 ⇒ 记红**，不静默跳过（「算不出来不得当作算过」）。
 *   · **任一项非零 ⇒ 整体不可发**，退出码 1。不做「九项过了八项也不错」这种汇总。
 *   · 不做「重试」：失败就是失败，重试只会把不稳定的判据洗成绿的。
 *
 * 用法：
 *   node tools/release-gate.js           # 全量（发版前跑这个）
 *   node tools/release-gate.js --fast    # 只跑版本面四项（升版时自查用）
 *   node tools/release-gate.js --list    # 只打印清单，不跑
 */
'use strict';
const fs = require('fs');
const path = require('path');
const cp = require('child_process');

const BASE = path.join(__dirname, '..');

/** 清单。`file` 相对仓库根；`args` 追加参数；`why` 说明它守的是哪一面。 */
const CHECKS = [
  { file: 'tools/version-consistency.js', why: '版本锚点（含 BUILD_ID=tag 与 tag 真能解析）', ver: true },
  { file: 'tools/release-manifest.js', why: '发版面：manifest / 台账 / 文档版本载体', ver: true },
  { file: 'tools/evidence-index.js', args: ['--check'], why: '证据索引与现场一致（不写，只对账）', ver: true },
  { file: 'tools/version-carrier-scan.js', args: ['--strict'], why: '版本载体**发现**：清单外不许有停在旧版本的盲区', ver: true },
  { file: 'tools/engine-header-scan.js', args: ['--strict'], why: '引擎头自述版本一律 ≤ 产品版本（头部记的是「改到哪一版为止」）', ver: true },
  { file: 'tests/bump-version-tool.js', why: '升版脚本：改写面逐项校验，条目级「首见版本」不许被改写' },
  { file: 'tests/offstage-mood-v2665.js', why: '退场角色「心里」那一层的出处（禁用位/模板/节律/零钱三态/世界线）' },
  { file: 'tests/self-running-world-v2657.js', why: '世界自运转：推进 → 结算 → 落账 → 外供' },
  { file: 'tests/scenario-v38-stage-presence-offstage-living.js', why: '在场与幕后生活的全链路场景' },
  { file: 'tests/readings-v2106.js', why: '读数族 7 态与命名空间成员面' },
  { file: 'tests/opt8-lexicon-v2231.js', why: '词表面' },
  { file: 'tests/o8-consumer-gate-v2187.js', why: '消费面门禁' },
  { file: 'tests/q9-evidence-ledger-v2226.js', why: '证据台账' },
  { file: 'tests/u4-export-lifecycle-v2191.js', why: '导出面生命周期与复查窗（含到期欠账读数）' },
  { file: 'tests/review-window-calendar.js', why: '复查窗是日历窗：三个不同 VERSION 下到期条数必须相同' },
  { file: 'tests/engine-header-version.js', why: '引擎头自述版本：≤ 产品版本、遗留只许减（负控制走夹具树）' },
  { file: 'tools/worldline-suite.js', why: '世界线/平行世界套件：10 条锁一次跑完（不再「挂着没人跑」）' },
  { file: 'tests/worldline-suite-tool.js', why: '套件自身：七种汇总形态都读得对、名单唯一真源、端到端 10/10' },
  { file: 'tests/selfrun-worldline-v2665.js', why: '世界自转带上这两面：平行世界时间轴 + 世界自长岔口（origin:world）' },
  { file: 'tests/section-mem-v2666.js', why: 'OOM 定位：节边界内存读数（默认沉默 / 可强制 GC）与按序号切段探测（21 项）' },
  { file: 'tests/heap-retainer-v2666.js', why: '堆快照持有链定位器：跳过 weak 与 Stack roots 的负控制（9 项）' },
  { file: 'tests/version-surface-gate-v2185.js', why: '版本面：源码里不许留旧版本字面量' },
  { file: 'tests/q1-load-integrity-v2211.js', why: '装载完整性（九个载体读得到）' },
  { file: 'tools/clock-source-scan.js', args: ['--check'], why: '产品面零裸调 Date.now() / Math.random（唯一出口各一处，能单跑）' },
  { file: 'tests/host-listener-leak-v2665.js', why: '宿主监听表泄漏：清表口 + 斜率（修好 ≈0，负控制 0.499）' },
  { file: 'tests/seam-batch-v2667.js', why: '缝合批六件：空位调度 / 盲检修复 / 逐字引用 / 跨周期去重 / 阻力租约 / 前缀重放（82 项，含负控制）' },
  { file: 'tests/seam-consume-v2668.js', why: '缝合批的叙事消费点：五段进注入链（五处同批）+ 零驱动即零 token（52 项，含负控制）' },
  { file: 'tests/marketing-v2669.js', why: '营销层三件：一键开始卡 / 纯正则渲染条（真正则 match 真示例）/ 三段式错误文案（25 项）' },
  { file: 'tests/iteration-log-v2595.js', why: '迭代日志与提交面对账（末节版本必须等于 VERSION）' }
];

const argv = process.argv.slice(2);
const FAST = argv.indexOf('--fast') >= 0;
const LIST = argv.indexOf('--list') >= 0;

function shortVer() {
  try {
    const m = /const VERSION = '(\d+\.\d+\.\d+)'/.exec(fs.readFileSync(path.join(BASE, 'index.js'), 'utf8'));
    return m ? m[1] : '(读不到 VERSION)';
  } catch (e) { return '(读不到 index.js)'; }
}
function stripAnsi(s) { return String(s == null ? '' : s).replace(/\u001b\[[0-9;]*m/g, ''); }

function main() {
  const list = FAST ? CHECKS.filter(function (c) { return c.ver; }) : CHECKS;
  console.log('WorldAxis 发版门禁 · 版本 ' + shortVer() + ' · ' + list.length + ' 项'
    + (FAST ? '（--fast：只跑版本面）' : ''));

  if (LIST) {
    list.forEach(function (c, i) {
      console.log('  ' + String(i + 1).padStart(2) + '. ' + c.file + '  —— ' + c.why);
    });
    return 0;
  }

  const rows = [];
  let red = 0;
  list.forEach(function (c, i) {
    const abs = path.join(BASE, c.file);
    const tag = '  ' + String(i + 1).padStart(2) + '. ' + c.file;
    if (!fs.existsSync(abs)) {
      red++;
      rows.push({ file: c.file, ok: false, note: '文件不存在（清单与现场已经脱钩）' });
      console.log(tag + '  ✗ 文件不存在');
      return;
    }
    const t0 = Date.now();
    const r = cp.spawnSync(process.execPath, [abs].concat(c.args || []), {
      cwd: BASE, encoding: 'utf8', timeout: 600000, killSignal: 'SIGKILL',
      maxBuffer: 64 * 1024 * 1024
    });
    const ms = Date.now() - t0;
    const rc = r.status === null ? -1 : r.status;
    const tail = stripAnsi((r.stdout || '') + (r.stderr || '')).split('\n').filter(Boolean).slice(-1)[0] || '';
    const ok = rc === 0;
    if (!ok) red++;
    rows.push({ file: c.file, ok: ok, rc: rc, ms: ms, note: tail.slice(0, 100) });
    console.log(tag + (ok ? '  ✓ ' : '  ✗ ') + 'rc=' + rc + ' · ' + (ms / 1000).toFixed(1) + 's'
      + (ok ? '' : ' · ' + (r.error ? r.error.message : tail.slice(0, 120))));
    if (!ok) console.log('     ↳ 单跑复现：node ' + c.file + (c.args ? ' ' + c.args.join(' ') : ''));
  });

  const total = rows.reduce(function (s, x) { return s + (x.ms || 0); }, 0);
  console.log('\n──────────────');
  console.log('发版门禁：通过 ' + (rows.length - red) + ' / 失败 ' + red
    + ' · 合计 ' + (total / 1000).toFixed(1) + 's');
  if (red) {
    console.log('⇒ **不许发**（未通过：' + rows.filter(function (x) { return !x.ok; })
      .map(function (x) { return x.file; }).join(' · ') + '）');
    return 1;
  }
  console.log('⇒ 可以发（但这只是发版门禁本身；全量回归仍是 node tests/run.js）');
  return 0;
}

process.exitCode = main();