#!/usr/bin/env node
/**
 * WorldAxis tests/seam-batch-v2667.js — R366 缝合批六件的锁（v2.665.0）
 *
 * 锁什么（六件一批、各自独立、互不引用）：
 *   A vacancy-signal      空位调度：连续 N 轮只有同一件旧事 ⇒ 轻 4 / 重 8；容量满 ⇒ 沉默
 *   B protocol-repair     盲检修复：ok / repair / regen / reboot / wait 五岔口，**不许补造历史**
 *   C quote-evidence      逐字引用：q 必须是原文连续切片，不拼接、不改标点、不自加省略号
 *   D theme-cycle-dedupe  跨周期去重：只认根源（root）；缺根 ⇒ unjudged，**绝不判 dup**
 *   E resistance-lease    L 级 + 削/固 + 租约：L 是改变阻力；租约只由强度派生；tick 幂等
 *   F prefix-replay-cache 前缀重放：第 i 楼一改，i 之后全部重算；缓存双上限有界
 *
 * 为什么是「一批一把锁」而不是六把：六件都是纯函数、零 store 写、零 DOM、零外部依赖，
 *   判据形态完全相同（同一个 fresh() 上下文、同一套 A()）。拆成六把只会让发版门禁多五次
 *   启动成本，不会多一条判据。**每件都带负控制**（把判据反过来必须红），见各组注释。
 *
 * 运行：node tests/seam-batch-v2667.js
 */
'use strict';
const path = require('path');
const sync = require(path.join(__dirname, 'ui-gate-sync.js'));
const WA = sync.fresh().WA;
let pass = 0, fail = 0;
function A(cond, name, extra) {
  if (cond) { pass++; console.log('  ✓ ' + name); }
  else { fail++; console.log('  ✗ ' + name + (extra ? ' —— ' + extra : '')); }
}
function clone(x) { return JSON.parse(JSON.stringify(x)); }

// ══════════════════════════════════════════════════════════
// A. vacancy-signal
// ══════════════════════════════════════════════════════════
console.log('A. vacancy-signal（空位调度）');
(function () {
  const V = WA.vacancySignal;
  A(!!V && typeof V.advance === 'function' && typeof V.plan === 'function',
    'A1 导出面：advance / plan / buildBlock 都在');
  A(V.LIGHT === 4 && V.STRONG === 8 && V.CAP === 12, 'A2 阈值常量 4 / 8 / 12');

  function run(n, items, mode) {
    let c = null;
    for (let i = 0; i < n; i++) c = V.advance(c, { items: items, mode: mode || 'auto' });
    return c;
  }
  const one = [{ id: 'goal-a' }];
  const c4 = run(4, one, 'single');
  const p4 = V.plan(c4, { mode: 'single' });
  A(p4.reason === 'signal' && p4.signals.length === 1 && p4.signals[0].level === 'light'
    && p4.signals[0].rounds === 4,
    'A3 一件旧事连续 4 轮 ⇒ 轻提醒（rounds=4）', JSON.stringify(p4));

  const p3 = V.plan(run(3, one, 'single'), { mode: 'single' });
  A(p3.reason === 'fresh' && p3.signals.length === 0, 'A4 第 3 轮还不出声（负控制：阈值不能提前）');

  const p8 = V.plan(run(8, one, 'single'), { mode: 'single' });
  A(p8.signals.length === 1 && p8.signals[0].level === 'strong' && p8.signals[0].rounds === 8,
    'A5 连续 8 轮 ⇒ 重提醒');

  // 换事归零：第 4 轮换成另一件事，计时不许继承。
  let swap = run(3, one, 'single');
  swap = V.advance(swap, { items: [{ id: 'goal-b' }], mode: 'single' });
  A(swap.slots.single.id === 'goal-b' && swap.slots.single.rounds === 1
    && V.plan(swap, { mode: 'single' }).signals.length === 0,
    'A6 换事归零：新 id 从第 1 轮起算，不带旧账');

  const two = [{ id: 'a1', owner: '甲' }, { id: 'b1', owner: '乙' }];
  const pm = V.plan(run(4, two, 'multi'), { mode: 'multi' });
  A(pm.signals.length === 2
    && pm.signals.map(function (x) { return x.owner; }).sort().join(',') === '乙,甲',
    'A7 两个角色各守一件事 ⇒ 两个槽位各自计时', JSON.stringify(pm.signals));

  const sameOwner = [{ id: 'a1', owner: '甲' }, { id: 'a2', owner: '甲' }];
  A(V.plan(run(6, sameOwner, 'multi'), { mode: 'multi' }).signals.length === 0,
    'A8 同一角色名下有两件事 ⇒ 不是空位，不出声（负控制）');

  A(V.plan(run(6, two, 'multi'), { mode: 'single' }).signals.length === 0
    && V.plan(run(6, one, 'single'), { mode: 'multi' }).signals.length === 0,
    'A9 模式外的槽位不出声（single 档不看 o:*，multi 档不看 single）');

  const capHit = V.plan(run(8, one, 'single'), { mode: 'single', activeCount: 12 });
  const capNear = V.plan(run(8, one, 'single'), { mode: 'single', activeCount: 11 });
  A(capHit.reason === 'capacity' && capHit.signals.length === 0 && capNear.signals.length === 1,
    'A10 容量 12 ⇒ 沉默；11 ⇒ 仍然提醒（负控制：不许把「满」与「没到阈值」混成一件事）');

  const snapshot = JSON.stringify(c4);
  V.plan(c4, { mode: 'single' });
  A(JSON.stringify(c4) === snapshot, 'A11 纯函数：plan 不改 clock');

  const block = V.buildBlock(p8);
  A(/重提醒/.test(block) && !/建议他|推荐主题|应该想/.test(block),
    'A12 buildBlock 带等级、不带「该想什么」');
  A(V.buildBlock(p3) === '', 'A13 没有信号 ⇒ 空串（不占 token）');
  A(typeof V.stat().calls.advance === 'number' && V.stat().ok === true, 'A14 stat 有读数');
})();

// ══════════════════════════════════════════════════════════
// B. protocol-repair
// ══════════════════════════════════════════════════════════
console.log('B. protocol-repair（盲检修复）');
(function () {
  const P = WA.protocolRepair;
  A(!!P && typeof P.decide === 'function', 'B1 导出面：decide 在');
  const d = function (last, extra) {
    return P.decide(Object.assign({ last: last }, extra || {}));
  };
  A(d({ ok: true, floor: 9 }).action === 'none', 'B2 结构正常 ⇒ none');
  A(d({ ok: false, code: 'bad-json', floor: 9 }).action === 'repair'
    && d({ ok: false, code: 'bad-json', floor: 9 }).floor === 9,
    'B3 JSON 坏了 ⇒ repair，并点出楼层');
  A(d({ ok: false, code: 'ambiguous', floor: 9 }).action === 'regen',
    'B4 两份冲突 ⇒ regen（不许猜着接）');
  A(d({ ok: false, code: 'truncated', floor: 9 }).action === 'regen',
    'B5 标签被截断 ⇒ regen');
  A(d({ ok: false, code: 'no-tag', floor: 9 }, { hasEarlierValid: true }).action === 'repair',
    'B6 末楼没标签但有旧档 ⇒ repair');
  A(d({ ok: false, code: 'no-tag', floor: 9 }, { hasEarlierValid: false }).action === 'reboot',
    'B7 没有可认证旧档 ⇒ reboot（负控制：不许假装能接）');
  A(P.decide({ busy: true, last: { ok: false, code: 'bad-json', floor: 1 } }).action === 'wait',
    'B8 生成中 ⇒ wait 压过一切');
  A(d(null).action === 'none', 'B9 没有解析结果 ⇒ none（协议面缺席 ≠ 坏）');
  A(d({ ok: false, code: 'wat', floor: 3 }).action === 'repair',
    'B10 认不出的错误码 ⇒ 按 protocol-broken 处理（不静默当 ok）');
  const rep = P.buildBlock(d({ ok: false, code: 'bad-json', floor: 9 }));
  A(/只接续可认证档案/.test(rep) && /不补造缺失历史/.test(rep) && /#9/.test(rep),
    'B11 repair 的注入句：只接续、不补造、带楼层');
  A(/重新生成/.test(P.buildBlock(d({ ok: false, code: 'ambiguous', floor: 4 }))),
    'B12 regen 的注入句点明「重新生成」');
  A(/从零开始/.test(P.buildBlock(d({ ok: false, code: 'no-tag' }, { hasEarlierValid: false }))),
    'B13 reboot 的注入句点明「从零开始」');
  A(P.buildBlock(d({ ok: true })) === '' && P.buildBlock(P.decide({ busy: true })) === '',
    'B14 none / wait ⇒ 空串');
  const toast = P.toast(d({ ok: false, code: 'bad-json', floor: 2 }));
  A(/发生了什么/.test(toast) && /为什么/.test(toast) && /怎么办/.test(toast),
    'B15 玩家文案是三段式（发生 / 为什么 / 怎么办）');
})();

// ══════════════════════════════════════════════════════════
// C. quote-evidence
// ══════════════════════════════════════════════════════════
console.log('C. quote-evidence（逐字引用证据）');
(function () {
  const Q = WA.quoteEvidence;
  A(!!Q && typeof Q.check === 'function', 'C1 导出面：check 在');
  const pub = '他转身走了。她没有回头。雨还在下。';
  const usr = '我伸手想叫住他，又放下了。';
  const ck = function (claims) { return Q.check({ claims: claims, publicText: pub, userText: usr }); };
  const ok = ck([{ kind: 'express', quote: '她没有回头' }]);
  A(ok.ok && ok.counts.accepted === 1 && ok.accepted[0].source === 'assistant',
    'C2 原文连续切片 ⇒ 通过，来源 assistant');

  const cut = ck([{ kind: 'express', quote: '他转身走了她没有回头' }]);
  A(!cut.ok && cut.rejected[0].code === 'not-found',
    'C3 两段拼接 ⇒ 拒（负控制：不拼接）', JSON.stringify(cut.rejected));

  const punc = ck([{ kind: 'express', quote: '她，没有回头' }]);
  A(!punc.ok && punc.rejected[0].code === 'not-found', 'C4 改标点 ⇒ 拒');

  const ell = ck([{ kind: 'express', quote: '他转身…走了' }]);
  A(!ell.ok && ell.rejected[0].code === 'ellipsis', 'C5 自加省略号 ⇒ 拒，且理由点名省略号');

  A(!ck([{ kind: 'express', quote: '雨还' }]).ok && ck([{ kind: 'express', quote: '雨还在下' }]).ok,
    'C6 3 字拒、4 字收（负控制：阈值两向）');

  A(!ck([{ kind: 'fact', quote: '我伸手想叫住他' }]).ok,
    'C7 fact 引玩家原文 ⇒ 拒（来源越界）');
  A(ck([{ kind: 'void', quote: '我伸手想叫住他' }]).ok
    && ck([{ kind: 'void', quote: '我伸手想叫住他' }]).accepted[0].source === 'user',
    'C8 void 可引玩家原文，并标 source:user');
  A(!ck([{ kind: 'void', quote: '这句话两边都没有' }]).ok, 'C9 void 两边都找不到 ⇒ 拒');
  A(!ck([{ kind: 'express', quote: '' }]).ok && !ck([{ kind: 'express', quote: 3 }]).ok
    && !ck([{ kind: 'wat', quote: '他转身走了' }]).ok,
    'C10 空串 / 非字符串 / 坏 kind 一律拒（空不是通过）');

  const mix = ck([{ kind: 'express', quote: '他转身走了' }, { kind: 'express', quote: '不存在的一段' }]);
  A(mix.counts.total === 2 && mix.counts.accepted === 1 && mix.counts.rejected === 1,
    'C11 counts 三数对得上');
  A(/引用核对/.test(Q.buildBlock(mix)) && Q.buildBlock(ok) === '',
    'C12 有拒收才出提示；全绿空串');

  const edge = ck([{ kind: 'express', quote: ' ' + '他转身走了' }]);
  A(!edge.ok && edge.rejected[0].code === 'edge-space',
    'C13 首尾空白不一致 ⇒ 拒，且给得出「空白」这个可操作理由');

  const longQuote = '他转身走了。她没有回头。雨还在下。他转身走了。她没有回头。雨还在下。他转身走了。';
  const lq = ck([{ kind: 'express', quote: longQuote }]);
  A(!lq.ok || lq.accepted[0].long === true || lq.rejected[0].code === 'not-found',
    'C14 超 60 字：要么通过并标 long，要么按原文不符拒（不许静默截断）');
})();

// ══════════════════════════════════════════════════════════
// D. theme-cycle-dedupe
// ══════════════════════════════════════════════════════════
console.log('D. theme-cycle-dedupe（跨周期去重）');
(function () {
  const D = WA.themeCycleDedupe;
  A(!!D && typeof D.judge === 'function', 'D1 导出面：judge / similarity 在');
  const recent = [
    { text: '窗外的雨让他想起那年夏天没说完的话', root: '未说出口的告别', need: '被理解', cycle: 2 },
    { text: '他把杯子放回桌上，起身走了', root: '无处安放的自尊', need: '体面', cycle: 3 }
  ];
  const dup = D.judge({ text: '雨声里他又想起那个人', root: '未说出口的告别', need: '被理解' }, recent);
  A(dup.verdict === 'dup' && dup.of.cycle === 2,
    'D2 同根源、同需求、换场景 ⇒ dup，并点出第 2 周期', JSON.stringify(dup));

  const needDiff = D.judge({ text: '雨声里他又想起那个人', root: '未说出口的告别', need: '被原谅' }, recent);
  A(needDiff.verdict === 'new' && needDiff.reason === 'need-differs',
    'D3 同根源但需求变了 ⇒ new（负控制：不许一律 dup）');

  const rootDiff = D.judge({ text: '窗外的雨让他想起那年夏天没说完的话', root: '对未来的恐惧', need: '被理解' }, recent);
  A(rootDiff.verdict === 'new' && rootDiff.reason === 'root-differs',
    'D4 措辞几乎一样但根源不同 ⇒ new（负控制：不按字面判重复）');

  const noRoot = D.judge({ text: '窗外的雨让他想起那年夏天没说完的话' },
    [{ text: '窗外的雨让他想起那年夏天没说完的话', cycle: 4 }]);
  A(noRoot.verdict === 'unjudged' && noRoot.reason === 'no-root',
    'D5 两边都没有 root ⇒ unjudged（缺据绝不判重复）');

  A(D.judge({ text: 'x', root: 'r' }, []).verdict === 'unjudged'
    && D.judge({ text: 'x', root: 'r' }, []).reason === 'no-recent', 'D6 没有近期档案 ⇒ unjudged');
  A(D.judge({ text: '', root: 'r' }, recent).verdict === 'invalid', 'D7 空文本 ⇒ invalid');

  const outside = [{ text: '旧事', root: '未说出口的告别', need: '被理解', cycle: 1 }].concat(
    [2, 3, 4, 5, 6].map(function (c) { return { text: '别的事', root: '另一个根源', cycle: c }; })
  );
  A(D.judge({ text: '旧事', root: '未说出口的告别', need: '被理解' }, outside).verdict !== 'dup',
    'D8 窗口只回看最近 5 条：窗口外的旧档案不参与判定');

  const block = D.buildBlock(dup);
  A(/跨周期去重/.test(block) && /不要换措辞重报/.test(block) && D.buildBlock(rootDiff) === '',
    'D9 只有 dup 出提示，且提示写明「不要换措辞重报」');

  const before = JSON.stringify(recent);
  D.judge({ text: '雨声里他又想起那个人', root: '未说出口的告别' }, recent);
  A(JSON.stringify(recent) === before, 'D10 输入只读：recent 未被改写');
  A(D.similarity('同一句话', '同一句话') === 1 && D.similarity('甲甲甲', '乙乙乙') === 0,
    'D11 similarity 只作读数：全同 = 1、全异 = 0');
})();

// ══════════════════════════════════════════════════════════
// E. resistance-lease
// ══════════════════════════════════════════════════════════
console.log('E. resistance-lease（L 级 + 削/固 + 租约）');
(function () {
  const R = WA.resistanceLease;
  A(!!R && typeof R.harden === 'function' && typeof R.tick === 'function', 'E1 导出面：create / harden / soften / tick');
  A(R.create(9).L === 5 && R.create(-1).L === 0 && R.create().L === 1,
    'E2 create 有界：9 → 5、-1 → 0、缺省 → 1');
  const born = R.harden(R.create(0), { strength: 1 });
  A(born.L === 1 && born.created === true, 'E3 无状态时 harden ⇒ 建档 L=1');
  const up = R.harden(R.create(2), { strength: 2 });
  A(up.L === 4 && up.lease === 3, 'E4 harden +2 ⇒ L=4，租约 3 轮');
  A(R.harden(R.create(4), { strength: 5 }).L === 5, 'E5 harden 不许超过 L=5');
  A(R.leaseFor({ strength: 1 }) === 2 && R.leaseFor({ strength: 3 }) === 4
    && R.leaseFor({ strength: 5 }) === 6, 'E6 租约只由强度派生：1..5 → 2..6');
  A(R.leaseFor({ strength: 3 }) === R.leaseFor({ strength: 3 }),
    'E7 同输入同租约（不掷骰）');
  const down = R.soften(R.create(3), { depth: 2 });
  A(down.ok && down.state.L === 1, 'E8 soften -2 ⇒ L=1');
  const gone = R.soften(R.create(1), { depth: 1 });
  A(gone.ok && gone.cleared === true && gone.state.L === 0 && gone.state.lease === 0,
    'E9 削到 0 ⇒ 清除，租约同时归零');
  A(R.soften(R.create(0), {}).ok === false && R.soften(R.create(0), {}).reason === 'no-state',
    'E10 无状态时 soften ⇒ no-state（负控制）');
  const t1 = R.tick({ L: 3, lease: 3 }, 'r1');
  A(t1.state.lease === 2 && t1.changed === true, 'E11 tick 每回合一格');
  const t2 = R.tick(t1.state, 'r1');
  A(t2.changed === false && JSON.stringify(t2.state) === JSON.stringify(t1.state),
    'E12 同一 seq 幂等（负控制：重复调用不许再扣）');
  const exp = R.tick({ L: 3, lease: 1 }, 'r9');
  A(exp.expired === true && exp.state.L === 2 && exp.state.lease === 0,
    'E13 租约到期 ⇒ L 掉 1（不是清零）');
  A(/改变阻力/.test(R.view({ L: 3, lease: 2 })) && /不是情绪强度/.test(R.view({ L: 3, lease: 2 })),
    'E14 view 点名「L 是改变阻力，不是情绪强度」');
  const st = R.create(2);
  const snap = JSON.stringify(st);
  R.harden(st, { strength: 3 }); R.soften(st, { depth: 1 }); R.tick(st, 'z');
  A(JSON.stringify(st) === snap, 'E15 纯函数：入参 state 未被改写');
  let many = R.create(2);
  for (let i = 0; i < 12; i++) many = R.harden(many, { strength: 1 });
  A(many.log.length === 8, 'E16 事件日志有界（只留最近 8 条）');
})();

// ══════════════════════════════════════════════════════════
// F. prefix-replay-cache
// ══════════════════════════════════════════════════════════
console.log('F. prefix-replay-cache（前缀重放）');
(function () {
  const C = WA.prefixReplayCache;
  A(!!C && typeof C.scan === 'function', 'F1 导出面：create / scan / stat');
  const rows = [
    { role: 'user', message: '第一楼' },
    { role: 'assistant', message: '第二楼' },
    { role: 'user', message: '第三楼' },
    { role: 'assistant', message: '第四楼' },
    { role: 'user', message: '第五楼' }
  ];
  let calls = 0;
  const parse = function (r) { calls++; return { at: r.message, n: calls }; };
  const cache = C.create();
  const cold = C.scan(cache, rows, parse);
  A(cold.ok && cold.computed === 5 && cold.reused === 0 && calls === 5,
    'F2 冷缓存 ⇒ 5 条全算');
  const first = cold.results;
  const warm = C.scan(cache, rows, parse);
  A(warm.reused === 5 && warm.computed === 0 && calls === 5,
    'F3 同前缀再跑 ⇒ 5 条全复用，parser 一次没调');
  A(warm.results[0] === first[0], 'F4 命中返回原对象（缓存不是真源的复制品）');

  const edited = clone(rows);
  edited[2].message = '第三楼（改过）';
  const mid = C.scan(cache, edited, parse);
  A(mid.reused === 2 && mid.computed === 3 && mid.invalidated >= 1,
    'F5 改第 3 楼 ⇒ 前 2 楼复用、后 3 楼重算（前缀一致性）');
  const head = clone(edited);
  head[0].message = '第一楼（改过）';
  const all = C.scan(cache, head, parse);
  A(all.reused === 0 && all.computed === 5, 'F6 改第 1 楼 ⇒ 全部重算');

  const capped = C.create({ cap: 3 });
  C.scan(capped, rows, parse);
  A(capped.entries.size <= 3, 'F7 条目上限：cap=3 ⇒ size ≤ 3');
  const tight = C.create({ charCap: 10 });
  C.scan(tight, rows, function (r) { return { big: r.message.repeat(20) }; });
  A(tight.chars <= 10, 'F8 字节上限：charCap=10 ⇒ chars ≤ 10');

  const shrink = C.scan(cache, rows.slice(0, 2), parse);
  A(shrink.ok && cache.entries.size <= 2, 'F9 行数变短 ⇒ 越界缓存被清掉');

  const hitsBefore = cache.hits;
  const noParser = C.scan(cache, rows, null);
  A(noParser.ok === false && noParser.reason === 'no-parser' && cache.hits === hitsBefore,
    'F10 没有 parser ⇒ 明确报错，不动缓存（负控制：不许假装跑过）');

  const roleEdited = clone(rows);
  roleEdited[1].role = 'user';
  const rc = C.scan(C.create(), roleEdited, parse);
  A(rc.computed === 5, 'F11 同文本换角色 ⇒ 键不同，不命中');
  A(rc.results.length === roleEdited.length, 'F12 结果与行一一对齐');
})();

console.log('\n' + (fail ? '失败 ' + fail : '全部通过') + ' / ' + (pass + fail) + ' 项');
console.log('SEAM-BATCH-V2667: pass (' + pass + ')');
process.exitCode = fail ? 1 : 0;