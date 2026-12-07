#!/usr/bin/env node
// WorldAxis tests/v38-ex08-v2651.js (v2.651.0) — EXV38-08 场所承载专锁
//   咬三件事：① 把 cap 说成人数上限；② 缺口只写「服务不足」不点名；
//   ③ 两个 owner 都缺席却说「这里空的」。
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const BASE = path.join(__dirname, '..');
let pass = 0, fail = 0;
function a(c, m) { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ ' + m); } }
const REL = 'engines/capacity-read.js';
const SRC = fs.readFileSync(path.join(BASE, REL), 'utf8');
const IDX = fs.readFileSync(path.join(BASE, 'index.js'), 'utf8');
const RUN = fs.readFileSync(path.join(BASE, 'tests/run.js'), 'utf8');
const DIAG = fs.readFileSync(path.join(BASE, 'engines/tool-diag-tables.js'), 'utf8');
console.log('=== v38-ex08-v2651: EXV38-08 场所承载 ===');

a(SRC.indexOf('WA.capacityRead') >= 0, 'A1: 自述命名空间 WA.capacityRead');
a(SRC.indexOf("registerModule('engines/capacity-read.js'") >= 0, 'A2: 尾部 registerModule');
a(SRC.indexOf('transact(') < 0 && SRC.indexOf('draft.') < 0, 'A3: 零 transact / 零 draft');
a(IDX.indexOf("'engines/capacity-read.js'") >= 0 && RUN.indexOf("'engines/capacity-read.js'") >= 0
  && DIAG.indexOf("'engines/capacity-read.js': 'capacityRead'") >= 0, 'A4: 三处装载登记齐');

function mk(src, opt) {
  const o = opt || {};
  const WA = {
    registerModule: function () {},
    settingsBus: { read: function () { return o.settings || {}; }, normalize: function (r, v) { return Object.assign({}, v); }, saveOrThrow: function () {} },
    __settingsRegs: []
  };
  if (o.services !== null) {
    WA.serviceNetwork = { servicesAt: function (pid) {
      if (o.servicesThrows) throw new Error('boom');
      return { ok: true, facilities: o.services || [
        { id: 'f1', serviceType: '药铺', status: 'operational', placeId: pid },
        { id: 'f2', serviceType: '米行', status: 'degraded', placeId: pid }
      ] };
    } };
  }
  if (o.env !== null) {
    WA.envCapacity = { regionStatus: function (rid) {
      return { ok: true, regionId: rid, resources: o.res || [
        { resourceId: 'grain', resourceType: '粮', stock: 10, maxStock: 100, strain: 'high', ratio: '0.10' }
      ] };
    } };
  }
  const ctx = { window: { WorldAxis: WA }, console: { log: function () {} }, Object: Object, Array: Array, Math: Math, String: String, Number: Number, isFinite: isFinite };
  vm.createContext(ctx); vm.runInContext(src, ctx, { filename: REL });
  return WA;
}
{
  const WA = mk(SRC);
  const r = WA.capacityRead.view('广场');
  a(r.ok === true && r.cap === 2 && r.used === 1, 'D1: 服务位总数与在运转数分开数（2 位 / 1 运转）');
  a(r.note.indexOf('服务位') >= 0, 'D2: 明写 cap/used 是服务位，不是人数上限');
  a(r.shortOf.length === 1 && r.shortOf[0].indexOf('米行（degraded）') === 0, 'D3: 缺口点名到服务与原因，不写「服务不足」了事');
  a(r.tight.length === 1 && r.tight[0].indexOf('粮') === 0, 'D4: 余量见底的资源点名（余 0.10）');
  a(r.levels.indexOf('high') >= 0, 'D5: 压力档直接念 owner 的 strain（不重算阈值）');
}
{
  const WA = mk(SRC, { services: [], res: [] });
  const r = WA.capacityRead.view('空地');
  a(r.ok === true && r.cap === 0 && r.used === 0 && r.text.indexOf('服务位 0 个') >= 0, 'D6: owner 在场但零登记 ⇒ 服务位 0（不是「读不到」）');
}
{
  const WA = mk(SRC, { services: null, env: null });
  const r = WA.capacityRead.view('广场');
  a(r.text.indexOf('接线缺口') >= 0 && r.absentOwners.length === 2, 'D7: 两个 owner 都缺席 ⇒ 点名 + 说接线缺口');
}
{
  const WA = mk(SRC);
  a(WA.capacityRead.view('').reason === 'missing-place', 'D8: 不给地名 ⇒ missing-place（不猜一个地方）');
}
{
  const WA = mk(SRC, { servicesThrows: true });
  const r = WA.capacityRead.view('广场');
  a(r.ok === true && r.cap === null, 'D9: 服务读口抛错 ⇒ 该侧留空，不整块塌');
}
function cut(src, from, to, tag) { const n = src.split(from).length - 1; a(n === 1, 'N0-' + tag + ': 锚点恰中 1 次'); return src.split(from).join(to); }
function shortOf(src) { const WA = mk(src); const r = WA.capacityRead.view('广场'); return r.shortOf; }
{
  const s = cut(SRC, "const item = name + '（' + clean(f.status, 20) + '）';", 'const item = name;', 'short');
  a(shortOf(s)[0] === '米行', 'N1: 缺口不写原因 ⇒ 只剩名字（玩家不知道为什么缺）→ 判据变红');
  a(shortOf(SRC)[0].indexOf('（degraded）') > 0, 'N1b: 原版上同款判据为真');
}
console.log('---------------------------------------------');
console.log('pass=' + pass + ' fail=' + fail);
process.exit(fail ? 1 : 0);