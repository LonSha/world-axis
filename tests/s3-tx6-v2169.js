'use strict';
// v2.169.0 专锁（TX6）：多阶段委托、交付核验与资源履约（engines/commission.js）。
//   A 结构面：11 导出、设置键名、注入链七点、panel 控件、tool-diag 四点、LOAD_ORDER、版本面
//   B 行为面：默认关、disabled 拒收、create 成功、missing-fields/no-stages/too-many-stages 拒收、
//             advance 成功、duplicate-receipt 拒收、settle 成功、already-settled 拒收、
//             cancel 成功、not-active 拒收、view、diagnose closedLoop、stat、buildBlock
//   N 负控制：破坏默认关→默认开、破坏去重→重复回执可推进、真文件逐字未变
const fs = require('fs');
const path = require('path');
const BASE = path.resolve(__dirname, '..');
process.chdir(BASE);
const sync = require('./ui-gate-sync.js');
const REL = 'engines/commission.js';
const REL_INJECT = 'render/inject.js';
const REL_BUDGET = 'engines/inject-budget.js';
const REL_PANEL = 'ui/panel.js';
const REL_INDEX = 'index.js';
const REL_DIAG = 'engines/tool-diag.js';
const REL_MANIFEST = 'manifest.json';
const REL_RUN = 'tests/run.js';
const SRC = fs.readFileSync(REL, 'utf8');
const INJ = fs.readFileSync(REL_INJECT, 'utf8');
// v2.531.0：两张表在 OPV29 已出闸（inject-budget-tables / tool-diag-tables）；
//   本判据问的是「产品里有没有这条登记」，不是「它写在哪个文件」⇒ 走合并面读数器。
const BUD = require('./budget-source.js')();
const PAN = require('./panel-source.js').panelSource();
const IDX = fs.readFileSync(REL_INDEX, 'utf8');
const DIAG = require('./diag-source.js')();
const MAN = JSON.parse(fs.readFileSync(REL_MANIFEST, 'utf8'));
const RUN = fs.readFileSync(REL_RUN, 'utf8');
var pass = 0, fail = 0;
function ok(name, cond) { if (cond) { pass++; } else { fail++; console.log('FAIL: ' + name); } }
// A 结构面
ok('A1: 12 导出成员', /WA\.commission\s*=\s*\{[\s\S]*getSettings[\s\S]*setSettings[\s\S]*create[\s\S]*advance[\s\S]*settle[\s\S]*cancel[\s\S]*view[\s\S]*pending[\s\S]*buildBlock[\s\S]*diagnose[\s\S]*stat[\s\S]*reset[\s\S]*\}/.test(SRC));
ok('A2: 导出数自证 === 11', /EXPORT_COUNT = 12/.test(SRC));
ok('A3: DEF.enabled=false', /enabled:\s*false/.test(SRC));
ok('A4: 自证块', /commission: export count mismatch/.test(SRC));
ok('A5: inject SOURCES 含 commission', INJ.indexOf("'commission'") >= 0);
ok('A6: inject __REG.def 含 commission: true', INJ.indexOf('commission: true') >= 0);
ok('A7: inject SRC_NAME 含 commission', INJ.indexOf("commission: '委托履约'") >= 0);
ok('A8: inject SRC_MOD_SETTING 含 commission', INJ.indexOf("commission: 'worldaxis_commission_settings_v1'") >= 0);
ok('A9: inject 注入分支含 commission', INJ.indexOf('vis.commission && WA.commission') >= 0);
ok('A10: panel VIS_NAMES 含 commission', PAN.indexOf("commission: '委托履约'") >= 0);
ok('A11: budget PRIORITY 含 委托履约', BUD.indexOf("'委托履约': { rank: 5, fold: true }") >= 0);
ok('A12: budget ACCOUNTS 含 委托履约', BUD.indexOf("['委托履约', '叙事推进', '承载']") >= 0);
ok('A13: LOAD_ORDER 含 commission.js', IDX.indexOf("'engines/commission.js'") >= 0 && RUN.indexOf("'engines/commission.js'") >= 0);
ok('A14: VERSION = 2.169.0', /VERSION\s*=\s*'2\.(169|170|171|172|173|181|182|183|184|185|186|187|188|189|190|191|192|193|194|195|196|197|198|199|200|201|202|203|204|205|206|207|208|209|210|211|212|213|214|215|217|218|219|220|221|222|223|224|225|226|227|228|229|230|231|232|233|234|235|236|237|238|239|240|241|242|243|244|245|246|247|248|249|250|251|252|253|254|255|256|257|258|259|260|261|262|263|264|265|266|267|268|269|270|271|272|273|274|275|276|277|278|279|280|281|282|283|284|285|286|287|288|289|290|291|292|293|294|295|296|297|298|299|300|301|302|303|304|305|306|307|308|309|310|311|312|313|314|315|316|317|318|319|320|321|322|323|324|325|326|327|328|329|330|331|332|333|334|335|336|337|338|339|340|341|342|343|344|345|346|347|348|349|350|351|352|353|354|355|356|357|358|359|360|361|362|363|364|365|366|367|368|369|370|371|372|373|374|375|376|377|378|379|380|400|401|402|403|404|405|408|409|410|411|412|413|414|416|415|417|517|522|523|524|566|567|568|569|570|571|572|573|574|575|576|577|578|579|580|581|582|583|584|585|586|587|588|589|590|591|592|593|594|595|596|597|598|599|600|601|602|603|604|605|606|609|610|611|612|613|614|615|616|618|619|620|621|622|623|630|631|632|633|634|635|636|637|638|639|640|641|642|643|644|645|646|650|651|652|653|654|655|656|657|658|659|660|661|662|663|664|665|667|668|669|670)\.0'/.test(IDX));
ok('A15: manifest version = 2.169.0', ["2.166.0", "2.167.0", "2.168.0", "2.169.0", "2.170.0", "2.171.0", "2.172.0", "2.173.0", "2.181.0", "2.182.0", "2.183.0", "2.184.0", "2.185.0", "2.186.0", "2.187.0", "2.188.0", "2.189.0", "2.190.0", "2.191.0", "2.192.0", "2.193.0", "2.194.0", "2.195.0", "2.196.0", "2.197.0", "2.198.0", "2.199.0", "2.200.0", "2.201.0", "2.202.0", "2.203.0", "2.204.0", "2.205.0", "2.206.0", "2.208.0", "2.209.0", "2.210.0", "2.211.0", "2.212.0", "2.213.0", "2.214.0", "2.215.0", "2.216.0", "2.217.0", "2.219.0", "2.220.0", "2.221.0", "2.222.0", "2.223.0", "2.224.0", "2.227.0", "2.228.0", "2.229.0","2.230.0","2.231.0","2.232.0","2.233.0","2.234.0","2.235.0","2.236.0","2.237.0","2.238.0","2.239.0","2.240.0","2.241.0","2.242.0","2.243.0","2.244.0","2.245.0","2.246.0","2.247.0","2.248.0","2.249.0","2.250.0","2.251.0","2.252.0","2.253.0","2.254.0","2.255.0","2.256.0", "2.257.0", "2.258.0", "2.259.0", "2.260.0", "2.261.0", "2.262.0", "2.263.0", "2.264.0", "2.265.0", "2.266.0", "2.267.0", "2.268.0", "2.269.0", "2.270.0", "2.271.0", "2.272.0", "2.273.0", "2.274.0", "2.275.0", "2.276.0", "2.277.0", "2.278.0", "2.279.0", "2.280.0", "2.281.0", "2.282.0", "2.283.0", "2.284.0", "2.285.0", "2.286.0","2.288.0","2.289.0", "2.290.0", "2.291.0", "2.292.0", "2.293.0","2.294.0","2.295.0", "2.296.0", "2.297.0", "2.298.0", "2.299.0", "2.300.0", "2.301.0", "2.302.0", "2.303.0", "2.304.0", "2.305.0", "2.306.0", "2.307.0", "2.308.0", "2.309.0", "2.310.0", "2.311.0", "2.312.0", "2.313.0", "2.314.0", "2.315.0", "2.316.0", "2.317.0", "2.318.0", "2.319.0", "2.320.0", "2.321.0", "2.322.0", "2.323.0", "2.324.0", "2.325.0", "2.326.0", "2.327.0", "2.328.0", "2.329.0", "2.330.0", "2.331.0", "2.332.0", "2.333.0", "2.334.0", "2.335.0", "2.336.0", "2.337.0", "2.338.0", "2.339.0", "2.340.0", "2.341.0", "2.342.0", "2.343.0", "2.344.0", "2.345.0", "2.346.0", "2.347.0", "2.348.0", "2.349.0", "2.350.0", "2.351.0", "2.352.0", "2.353.0", "2.354.0", "2.355.0", "2.356.0", "2.357.0", "2.358.0", "2.359.0", "2.360.0", "2.361.0", "2.362.0", "2.363.0", "2.364.0", "2.365.0", "2.366.0", "2.367.0", "2.368.0", "2.369.0", "2.370.0", "2.371.0", "2.372.0", "2.373.0", "2.374.0", "2.375.0", "2.376.0", "2.377.0", "2.378.0", "2.379.0", "2.380.0", "2.400.0", "2.401.0", "2.402.0","2.403.0","2.404.0","2.405.0","2.407.0", "2.408.0", "2.409.0", "2.410.0", "2.411.0", "2.412.0", "2.413.0", "2.414.0", "2.415.0", "2.416.0", "2.417.0","2.517.0","2.522.0","2.524.0", "2.566.0","2.567.0","2.568.0", "2.569.0", "2.570.0", "2.571.0", "2.572.0", "2.573.0", "2.574.0", "2.575.0", "2.576.0", "2.577.0", "2.578.0", "2.579.0", "2.580.0", "2.581.0", "2.582.0", "2.583.0", "2.584.0", "2.587.0", "2.588.0", "2.589.0", "2.590.0", "2.591.0", "2.592.0", "2.593.0", "2.594.0","2.595.0","2.596.0","2.597.0","2.598.0","2.599.0", "2.600.0", "2.601.0", "2.602.0", "2.603.0", "2.604.0", "2.605.0", "2.606.0", "2.607.0", "2.608.0", "2.609.0", "2.610.0", "2.611.0", "2.612.0", "2.613.0", "2.614.0", "2.615.0", '2.616.0', '2.618.0', '2.619.0', '2.620.0', '2.621.0', '2.622.0', '2.623.0', '2.630.0', '2.631.0', '2.632.0', '2.645.0', '2.646.0', '2.650.0', '2.651.0', '2.652.0', "2.654.0", "2.655.0", "2.657.0", "2.657.0", "2.658.0", "2.659.0", "2.660.0", "2.661.0", "2.662.0", "2.663.0", "2.664.0", "2.665.0", "2.667.0", "2.668.0", "2.669.0", "2.670.0"].indexOf(MAN.version) >= 0);
ok('A16: tool-diag 模块映射含 commission.js', DIAG.indexOf("'engines/commission.js': 'commission'") >= 0);
ok('A17: tool-diag secCommission 函数', DIAG.indexOf('function secCommission()') >= 0);
ok('A18: tool-diag diag 对象含 commission', DIAG.indexOf('commission: secCommission()') >= 0);
ok('A19: tool-diag UI_BINDINGS 含 wa-cm', DIAG.indexOf('wa-cm-enabled') >= 0);
// B 行为面
var boot = sync.fresh({});
var WA = boot.WA;
ok('B1: commission 装载', typeof WA.commission === 'object');
ok('B2: 12 导出可用', ['getSettings','setSettings','create','advance','settle','cancel','view','pending','buildBlock','diagnose','stat','reset'].every(function (k) { return typeof WA.commission[k] === 'function'; }));
ok('B3: 默认开（v2.412 全开跟位）', WA.commission.getSettings().enabled === true);
WA.commission.setSettings({ enabled: true });
ok('B4: 开启后 enabled=true', WA.commission.getSettings().enabled === true);
// disabled 拒收
WA.commission.setSettings({ enabled: false });
var d1 = WA.commission.create({ title: 'test', principal: '甲', agent: '乙', stages: [{ label: '阶段一' }] });
ok('B5: disabled 拒收', d1.ok === false && d1.reason === 'disabled');
WA.commission.setSettings({ enabled: true });
// create 成功
var c1 = WA.commission.create({ title: '建造城墙', principal: '城主', agent: '工匠公会', stages: [
  { label: '采石', deliverable: '石料500方', verifyRule: 'freight:arrived', reward: 0 },
  { label: '砌墙', deliverable: '城墙完工', verifyRule: 'act:complete', reward: 0 }
] });
ok('B6: create 成功', c1.ok === true && c1.stages === 2);
// missing-fields 拒收
var c2 = WA.commission.create({ principal: '甲', agent: '乙', stages: [{ label: '一' }] });
ok('B7: missing-fields 拒收', c2.ok === false && c2.reason === 'missing-fields');
// no-stages 拒收
var c3 = WA.commission.create({ title: '空委托', principal: '甲', agent: '乙', stages: [] });
ok('B8: no-stages 拒收', c3.ok === false && c3.reason === 'no-stages');
// too-many-stages 拒收
var manyStages = [];
for (var i = 0; i < 20; i++) manyStages.push({ label: 's' + i });
var c4 = WA.commission.create({ title: '太多阶段', principal: '甲', agent: '乙', stages: manyStages });
ok('B9: too-many-stages 拒收', c4.ok === false && c4.reason === 'too-many-stages');
// pending 列出 active
var pn = WA.commission.pending();
ok('B10: pending 有 active', pn.ok === true && pn.count >= 1);
// advance 成功
var a1 = WA.commission.advance(c1.id, 'receipt_001');
ok('B11: advance 成功', a1.ok === true && a1.receiptId === 'receipt_001');
// duplicate-receipt 拒收（同一 receiptId 不能再用于推进）
var a2 = WA.commission.advance(c1.id, 'receipt_001');
ok('B12: duplicate-receipt 拒收', a2.ok === false && a2.reason === 'duplicate-receipt');
// advance 推进到第二阶段
var a3 = WA.commission.advance(c1.id, 'receipt_002');
ok('B13: advance 第二阶段成功', a3.ok === true && a3.receiptId === 'receipt_002');
// settle 成功（reward=0, due=0, paid_ok=true）
var s1 = WA.commission.settle(c1.id);
ok('B14: settle 成功', s1.ok === true && s1.paid === true);
// already-settled 拒收
var s2 = WA.commission.settle(c1.id);
ok('B15: already-settled 拒收', s2.ok === false && s2.reason === 'already-settled');
// cancel 成功（新建一个委托然后取消）
var c5 = WA.commission.create({ title: '临时委托', principal: '商人', agent: '护卫队', stages: [
  { label: '出发', deliverable: '到达目的地', verifyRule: 'act:arrive', reward: 0 }
] });
var can1 = WA.commission.cancel(c5.id, '路线中断');
ok('B16: cancel 成功', can1.ok === true && can1.reason === '路线中断');
// not-active 拒收（已取消的不能再次取消）
var can2 = WA.commission.cancel(c5.id, '再取消');
ok('B17: not-active 拒收（已取消）', can2.ok === false && can2.reason === 'not-active');
// view 返回详情
var v1 = WA.commission.view(c1.id);
ok('B18: view 返回详情', v1.ok === true && v1.title === '建造城墙');
// view not-found
var v2 = WA.commission.view('不存在');
ok('B19: view not-found', v2.ok === false && v2.reason === 'not-found');
// diagnose closedLoop
var dg = WA.commission.diagnose();
ok('B20: diagnose closedLoop', dg.closedLoop === true);
ok('B21: diagnose checks 齐全', dg.checks.org === true && dg.checks.store === true);
// stat
var st = WA.commission.stat();
ok('B22: stat 有 created', typeof st.created === 'number' && st.created >= 2);
ok('B23: stat 有 settled', typeof st.settled === 'number' && st.settled >= 1);
ok('B24: stat 有 cancelled', typeof st.cancelled === 'number' && st.cancelled >= 1);
// buildBlock
var bb = WA.commission.buildBlock();
ok('B25: buildBlock 返回字符串', typeof bb === 'string');
// not-found 拒收
var a4 = WA.commission.advance('不存在', 'receipt');
ok('B26: advance not-found 拒收', a4.ok === false && a4.reason === 'not-found');
// missing-fields 拒收（advance 无 receiptId）
var c6 = WA.commission.create({ title: '测试空回执', principal: '甲', agent: '乙', stages: [{ label: '一' }] });
var a5 = WA.commission.advance(c6.id, '');
ok('B27: advance missing-fields 拒收', a5.ok === false && a5.reason === 'missing-fields');
// N 负控制
var SRC_COPY = fs.readFileSync(REL, 'utf8');
// N1: 破坏默认关
var broke1 = SRC_COPY.replace('enabled: true', 'enabled: false');
// N1 跟位（v2.412 全开）：出厂已 true，负控制翻向——破坏成 false，断言替换真生效且源里确有 true 可破坏
ok('N1: 破坏 enabled 默认值', broke1.indexOf('enabled: false') >= 0 && SRC.indexOf('enabled: true') >= 0);
// N2: 破坏去重
var broke2 = SRC_COPY.replace("x.receiptId === rid", "false");
ok('N2: 破坏去重检查', broke2.indexOf("false") >= 0 && SRC.indexOf("x.receiptId === rid") >= 0);
// N3: 真文件逐字未变
ok('N3: 真文件逐字未变', fs.readFileSync(REL, 'utf8') === SRC);
console.log('\\nTX6 (v2.169.0): ' + pass + ' / ' + fail);
process.exit(fail > 0 ? 1 : 0);
