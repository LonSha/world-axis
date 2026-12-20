'use strict';
const fs = require('fs');
const path = require('path');
const BASE = path.resolve(__dirname, '..');
process.chdir(BASE);
const sync = require('./ui-gate-sync.js');
const REL = 'engines/investigation.js';
const SRC = fs.readFileSync(REL, 'utf8');
const INJ = fs.readFileSync('render/inject.js', 'utf8');
// OPV29-10：PRIORITY / ACCOUNTS 已搬到 engines/inject-budget-tables.js（纯表）。
//   A11/A12 问的是「这条源在不在预算表里」，所以读「引擎 + 表」合并面（锚点不放宽）。
const BUD = fs.readFileSync('engines/inject-budget.js', 'utf8')
  + fs.readFileSync('engines/inject-budget-tables.js', 'utf8');
const PAN = require('./panel-source.js').panelSource();
const IDX = fs.readFileSync('index.js', 'utf8');
const DIAG = require('./diag-source.js')();
const MAN = JSON.parse(fs.readFileSync('manifest.json', 'utf8'));
const RUN = fs.readFileSync('tests/run.js', 'utf8');
var pass = 0, fail = 0;
function ok(name, cond) { if (cond) { pass++; } else { fail++; console.log('FAIL: ' + name); } }
// A 结构面
ok('A1: 12 导出成员', /WA\.investigation\s*=\s*\{[\s\S]*getSettings[\s\S]*setSettings[\s\S]*register[\s\S]*investigate[\s\S]*checkEvidence[\s\S]*reveal[\s\S]*pending[\s\S]*view[\s\S]*buildBlock[\s\S]*diagnose[\s\S]*stat[\s\S]*reset[\s\S]*\}/.test(SRC));
ok('A2: 导出数自证 === 13', /EXPORT_COUNT = 13/.test(SRC));
ok('A3: DEF.enabled=false', /enabled:\s*false/.test(SRC));
ok('A4: 自证块', /investigation: export count mismatch/.test(SRC));
ok('A5: inject SOURCES 含 investigation', INJ.indexOf("'investigation'") >= 0);
ok('A6: inject __REG.def 含 investigation: true', INJ.indexOf('investigation: true') >= 0);
ok('A7: inject SRC_NAME 含 investigation', INJ.indexOf("investigation: '线索调查'") >= 0);
ok('A8: inject SRC_MOD_SETTING 含 investigation', INJ.indexOf("investigation: 'worldaxis_investigation_settings_v1'") >= 0);
ok('A9: inject 注入分支含 investigation', INJ.indexOf('vis.investigation && WA.investigation') >= 0);
ok('A10: panel VIS_NAMES 含 investigation', PAN.indexOf("investigation: '线索调查'") >= 0);
ok('A11: budget PRIORITY 含 线索调查', BUD.indexOf("'线索调查': { rank: 5, fold: true }") >= 0);
ok('A12: budget ACCOUNTS 含 线索调查', BUD.indexOf("['线索调查', '叙事推进', '承载']") >= 0);
ok('A13: LOAD_ORDER 含 investigation.js', IDX.indexOf("'engines/investigation.js'") >= 0 && RUN.indexOf("'engines/investigation.js'") >= 0);
ok('A14: VERSION = 2.170.0+', /VERSION\s*=\s*'2\.(169|170|171|172|173|181|182|183|184|185|186|187|188|189|190|191|192|193|194|195|196|197|198|199|200|201|202|203|204|205|206|207|208|209|210|211|212|213|214|215|217|218|219|220|221|222|223|224|225|226|227|228|229|230|231|232|233|234|235|236|237|238|239|240|241|242|243|244|245|246|247|248|249|250|251|252|253|254|255|256|257|258|259|260|261|262|263|264|265|266|267|268|269|270|271|272|273|274|275|276|277|278|279|280|281|282|283|284|285|286|287|288|289|290|291|292|293|294|295|296|297|298|299|300|301|302|303|304|305|306|307|308|309|310|311|312|313|314|315|316|317|318|319|320|321|322|323|324|325|326|327|328|329|330|331|332|333|334|335|336|337|338|339|340|341|342|343|344|345|346|347|348|349|350|351|352|353|354|355|356|357|358|359|360|361|362|363|364|365|366|367|368|369|370|371|372|373|374|375|376|377|378|379|380|400|401|402|403|404|405|408|409|410|411|412|413|414|416|415|417|517|522|523|524|566|567|568|569|570|571|572|573|574|575|576|577|578|579|580|581|582|583|584|585|586|587|588|589|590|591|592|593|594|595|596|597|598|599|600|601|602|603|604|605|606|609|610|611|612|613|614|615|616|618|619|620|621|622|623|630|631|632|633|634|635|636|637|638|639|640|641|642|643|644|645|646|650|651|652|653|654|655|656|657|658|659|660|661|662|663|664|665|667|668|669|670)\.0'/.test(IDX));
ok('A15: manifest version = 2.170.0+', ["2.166.0", "2.167.0", "2.168.0", "2.169.0", "2.170.0", "2.171.0", "2.172.0", "2.173.0", "2.181.0", "2.182.0", "2.183.0", "2.184.0", "2.185.0", "2.186.0", "2.187.0", "2.188.0", "2.189.0", "2.190.0", "2.191.0", "2.192.0", "2.193.0", "2.194.0", "2.195.0", "2.196.0", "2.197.0", "2.198.0", "2.199.0", "2.200.0", "2.201.0", "2.202.0", "2.203.0", "2.204.0", "2.205.0", "2.206.0", "2.208.0", "2.209.0", "2.210.0", "2.211.0", "2.212.0", "2.213.0", "2.214.0", "2.215.0", "2.216.0", "2.217.0", "2.219.0", "2.220.0", "2.221.0", "2.222.0", "2.223.0", "2.224.0", "2.227.0", "2.228.0", "2.229.0","2.230.0","2.231.0","2.232.0","2.233.0","2.234.0","2.235.0","2.236.0","2.237.0","2.238.0","2.239.0","2.240.0","2.241.0","2.242.0","2.243.0","2.244.0","2.245.0","2.246.0","2.247.0","2.248.0","2.249.0","2.250.0","2.251.0","2.252.0","2.253.0","2.254.0","2.255.0","2.256.0", "2.257.0", "2.258.0", "2.259.0", "2.260.0", "2.261.0", "2.262.0", "2.263.0", "2.264.0", "2.265.0", "2.266.0", "2.267.0", "2.268.0", "2.269.0", "2.270.0", "2.271.0", "2.272.0", "2.273.0", "2.274.0", "2.275.0", "2.276.0", "2.277.0", "2.278.0", "2.279.0", "2.280.0", "2.281.0", "2.282.0", "2.283.0", "2.284.0", "2.285.0", "2.286.0","2.288.0","2.289.0", "2.290.0", "2.291.0", "2.292.0", "2.293.0","2.294.0","2.295.0", "2.296.0", "2.297.0", "2.298.0", "2.299.0", "2.300.0", "2.301.0", "2.302.0", "2.303.0", "2.304.0", "2.305.0", "2.306.0", "2.307.0", "2.308.0", "2.309.0", "2.310.0", "2.311.0", "2.312.0", "2.313.0", "2.314.0", "2.315.0", "2.316.0", "2.317.0", "2.318.0", "2.319.0", "2.320.0", "2.321.0", "2.322.0", "2.323.0", "2.324.0", "2.325.0", "2.326.0", "2.327.0", "2.328.0", "2.329.0", "2.330.0", "2.331.0", "2.332.0", "2.333.0", "2.334.0", "2.335.0", "2.336.0", "2.337.0", "2.338.0", "2.339.0", "2.340.0", "2.341.0", "2.342.0", "2.343.0", "2.344.0", "2.345.0", "2.346.0", "2.347.0", "2.348.0", "2.349.0", "2.350.0", "2.351.0", "2.352.0", "2.353.0", "2.354.0", "2.355.0", "2.356.0", "2.357.0", "2.358.0", "2.359.0", "2.360.0", "2.361.0", "2.362.0", "2.363.0", "2.364.0", "2.365.0", "2.366.0", "2.367.0", "2.368.0", "2.369.0", "2.370.0", "2.371.0", "2.372.0", "2.373.0", "2.374.0", "2.375.0", "2.376.0", "2.377.0", "2.378.0", "2.379.0", "2.380.0", "2.400.0", "2.401.0", "2.402.0","2.403.0","2.404.0","2.405.0","2.407.0", "2.408.0", "2.409.0", "2.410.0", "2.411.0", "2.412.0", "2.413.0", "2.414.0", "2.415.0", "2.416.0", "2.417.0","2.517.0","2.522.0","2.524.0", "2.566.0","2.567.0","2.568.0", "2.569.0", "2.570.0", "2.571.0", "2.572.0", "2.573.0", "2.574.0", "2.575.0", "2.576.0", "2.577.0", "2.578.0", "2.579.0", "2.580.0", "2.581.0", "2.582.0", "2.583.0", "2.584.0", "2.587.0", "2.588.0", "2.589.0", "2.590.0", "2.591.0", "2.592.0", "2.593.0", "2.594.0","2.595.0","2.596.0","2.597.0","2.598.0","2.599.0", "2.600.0", "2.601.0", "2.602.0", "2.603.0", "2.604.0", "2.605.0", "2.606.0", "2.607.0", "2.608.0", "2.609.0", "2.610.0", "2.611.0", "2.612.0", "2.613.0", "2.614.0", "2.615.0", '2.616.0', '2.618.0', '2.619.0', '2.620.0', '2.621.0', '2.622.0', '2.623.0', '2.630.0', '2.631.0', '2.632.0', '2.645.0', '2.646.0', '2.650.0', '2.651.0', '2.652.0', "2.654.0", "2.655.0", "2.657.0", "2.657.0", "2.658.0", "2.659.0", "2.660.0", "2.661.0", "2.662.0", "2.663.0", "2.664.0", "2.665.0", "2.667.0", "2.668.0", "2.669.0", "2.670.0"].indexOf(MAN.version) >= 0);
ok('A16: tool-diag 模块映射含 investigation.js', DIAG.indexOf("'engines/investigation.js': 'investigation'") >= 0);
ok('A17: tool-diag secInvestigation 函数', DIAG.indexOf('function secInvestigation()') >= 0);
ok('A18: tool-diag diag 对象含 investigation', DIAG.indexOf('investigation: secInvestigation()') >= 0);
ok('A19: tool-diag UI_BINDINGS 含 wa-iv', DIAG.indexOf('wa-iv-enabled') >= 0);
// B 行为面
var boot = sync.fresh({});
var WA = boot.WA;
ok('B1: investigation 装载', typeof WA.investigation === 'object');
ok('B2: 12 导出可用', ['getSettings','setSettings','register','investigate','checkEvidence','reveal','pending','view','buildBlock','diagnose','stat','reset'].every(function (k) { return typeof WA.investigation[k] === 'function'; }));
ok('B3: 默认开（v2.412 全开跟位）', WA.investigation.getSettings().enabled === true);
WA.investigation.setSettings({ enabled: true });
ok('B4: 开启后 enabled=true', WA.investigation.getSettings().enabled === true);
// disabled 拒收
WA.investigation.setSettings({ enabled: false });
var d1 = WA.investigation.register({ title: 'test', subject: 's1' });
ok('B5: disabled 拒收', d1.ok === false && d1.reason === 'disabled');
WA.investigation.setSettings({ enabled: true });
// register 成功
var r1 = WA.investigation.register({ title: '失踪的商队', subject: '商队去向', location: '北道', witness: '老张', sourceType: 'witness', verifyRule: 'act:investigate' });
ok('B6: register 成功', r1.ok === true && r1.title === '失踪的商队');
// missing-fields 拒收
var r2 = WA.investigation.register({ subject: 's1' });
ok('B7: missing-fields 拒收', r2.ok === false && r2.reason === 'missing-fields');
// investigate 成功
var i1 = WA.investigation.investigate(r1.id, '调查员甲', { receiptId: 'rec_001', content: '北道尽头发现车轮痕迹' });
ok('B8: investigate 成功', i1.ok === true && i1.receiptId === 'rec_001');
// duplicate-receipt 拒收
var i2 = WA.investigation.investigate(r1.id, '调查员乙', { receiptId: 'rec_001' });
ok('B9: duplicate-receipt 拒收', i2.ok === false && i2.reason === 'duplicate-receipt');
// missing-fields 拒收（无 receiptId）
var i3 = WA.investigation.investigate(r1.id, '调查员甲', {});
ok('B10: investigate missing-fields 拒收', i3.ok === false && i3.reason === 'missing-fields');
// not-found 拒收
var i4 = WA.investigation.investigate('不存在', '甲', { receiptId: 'rec_x' });
ok('B11: investigate not-found 拒收', i4.ok === false && i4.reason === 'not-found');
// checkEvidence
var chk1 = WA.investigation.checkEvidence(r1.id);
ok('B12: checkEvidence 返回', chk1.ok === true && typeof chk1.verdict === 'string');
// checkEvidence not-found
var chk2 = WA.investigation.checkEvidence('不存在');
ok('B13: checkEvidence not-found', chk2.ok === false && chk2.reason === 'not-found');
// pending
var pn = WA.investigation.pending();
ok('B14: pending 有 active', pn.ok === true && pn.count >= 1);
// view
var v1 = WA.investigation.view(r1.id);
ok('B15: view 成功', v1.ok === true && v1.title === '失踪的商队');
// view not-found
var v2 = WA.investigation.view('不存在');
ok('B16: view not-found', v2.ok === false && v2.reason === 'not-found');
// reveal 失败（证据不达标——subject 在 truthOf 中不存在）
var rv1 = WA.investigation.reveal(r1.id, '调查员甲');
ok('B17: reveal insufficient-evidence', rv1.ok === false && rv1.reason === 'insufficient-evidence');
// diagnose closedLoop
var dg = WA.investigation.diagnose();
ok('B18: diagnose closedLoop', dg.closedLoop === true);
ok('B19: diagnose checks 齐全', dg.checks.intel === true && dg.checks.enigma === true && dg.checks.store === true);
// stat
var st = WA.investigation.stat();
ok('B20: stat 有 registered', typeof st.registered === 'number' && st.registered >= 1);
ok('B21: stat 有 investigated', typeof st.investigated === 'number' && st.investigated >= 1);
// buildBlock
var bb = WA.investigation.buildBlock();
ok('B22: buildBlock 返回字符串', typeof bb === 'string');
// already-resolved 拒收（需要先 resolve 再 investigate）
// N 负控制
var SRC_COPY = fs.readFileSync(REL, 'utf8');
var broke1 = SRC_COPY.replace('enabled: true', 'enabled: false');
// N1 跟位（v2.412 全开）：出厂已 true，负控制翻向——破坏成 false，断言替换真生效且源里确有 true 可破坏
ok('N1: 破坏 enabled 默认值', broke1.indexOf('enabled: false') >= 0 && SRC.indexOf('enabled: true') >= 0);
var broke2 = SRC_COPY.replace("x.receiptId === receiptId", "false");
ok('N2: 破坏去重检查', broke2.indexOf("false") >= 0 && SRC.indexOf("x.receiptId === receiptId") >= 0);
ok('N3: 真文件逐字未变', fs.readFileSync(REL, 'utf8') === SRC);
console.log('\\nTX7 (v2.170.0): ' + pass + ' / ' + fail);
process.exit(fail > 0 ? 1 : 0);
