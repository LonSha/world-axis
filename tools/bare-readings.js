#!/usr/bin/env node
// WorldAxis tools/bare-readings.js (v2.667.0) — EXV43-05 裸数字清单
//
// 治什么：跟位税的载体是「测试里直接写死的整数」。此前没人知道这份税有多重 ——
//   于是每次真实增长都被当成「判据过时」，而不是「判据不该写死」。
//   本工具把 `tests/*.js` 里与**读数形标识符**比较的整数字面量逐条列出来（带文件与行号），
//   回答两个问题：① 有多少处；② 集中在哪几个文件（那才是先该迁移的地方）。
//
// 口径（否定式，三条）：
//   ① **不判对错**：裸数字不一定是错的（版本号对比、年份、状态码都合法）。它只是**税基**。
//   ② **只认比较**：`=== / !== / == / !=` 右侧的整数。`slice(0, 20)` 这类参数不算。
//   ③ **读数形才算读数**：标识符里含 count/total/len/length/size/refs/members/namespaces/
//      dead/ui/files/ns/edges/sites/rows/items/visible/invisible 才算「读数形」，
//      其余只报不含糊（避免把 `mode === 2` 也算成读数）。
//
// 用法：node tools/bare-readings.js [--json] [--top=20]
'use strict';
const fs = require('fs');
const path = require('path');
const BASE = path.join(__dirname, '..');
const TEST_DIR = path.join(BASE, 'tests');
const FIELD = /(count|total|len|length|size|refs|members|namespaces|dead|ui|files|ns|edges|sites|rows|items|visible|invisible|ordinal|pass|fail)/i;
const CMP = /([A-Za-z_$][\w$.\[\]()'"]*)\s*(?:===|!==|==|!=)\s*(\d{2,})/g;
function scan() {
  const files = fs.readdirSync(TEST_DIR).filter(function (f) { return /\.js$/.test(f); }).sort();
  const rows = [];
  let all = 0;
  files.forEach(function (f) {
    const src = fs.readFileSync(path.join(TEST_DIR, f), 'utf8');
    const lines = src.split('\n');
    lines.forEach(function (line, i) {
      // 跳过注释行（首字符 // 或 *）：注释里的历史读数不是判据
      const t = line.trim();
      if (t.indexOf('//') === 0 || t.indexOf('*') === 0) return;
      let m;
      CMP.lastIndex = 0;
      while ((m = CMP.exec(line))) {
        all++;
        const ident = m[1];
        if (!FIELD.test(ident)) continue;
        rows.push({ file: 'tests/' + f, line: i + 1, ident: ident, value: Number(m[2]) });
      }
    });
  });
  const byFile = {};
  rows.forEach(function (r) { byFile[r.file] = (byFile[r.file] || 0) + 1; });
  const top = Object.keys(byFile).sort(function (a, b) { return byFile[b] - byFile[a]; })
    .map(function (k) { return { file: k, sites: byFile[k] }; });
  return { comparisons: all, readingLike: rows.length, files: files.length, byFile: top, rows: rows };
}
const r = scan();
if (process.argv.indexOf('--json') >= 0) { console.log(JSON.stringify(r, null, 1)); process.exit(0); }
const topN = Number((process.argv.find(function (a) { return a.indexOf('--top=') === 0; }) || '--top=15').slice(6)) || 15;
console.log('■ 裸数字清单（v2.667.0 · EXV43-05）');
console.log('  测试文件 ' + r.files + ' 个 · 整数比较 ' + r.comparisons + ' 处 · 读数形 ' + r.readingLike + ' 处');
console.log('  集中在（前 ' + topN + '）：');
r.byFile.slice(0, topN).forEach(function (x) { console.log('    ' + x.sites + ' 处  ' + x.file); });