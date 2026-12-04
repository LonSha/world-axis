/** V9: opt-in five-stage scheduling. Stage writes remain owned by backstage.
 *
 *  v2.625.0（R305 SNS-3 / EX-1→EX-3）：**阶段推进必须留下玩家能发现的东西**。
 *    缺口现场：tick() 把 stage 从 A 推到 B，只在 `buildBlock()` 里给自己的推演提示
 *    写一行「仅阶段推进，具体事件尚待叙事确认」—— 玩家侧一个字都看不到（tracePost 零调用）。
 *    于是「世界在动」与「世界没动」在正文里长得一样。
 *    本批只推进**可见**暗流（known/direct/public）才留痕：hidden/private 的推进不得
 *    被玩家发现，留痕就等于剧透。同一轮同一暗流只留一次（tracedRound 幂等）。
 *  Never copy hidden titles, summaries or public_trace into this general prompt source.
 */
(function () {
  'use strict';
  const WA = window.WorldAxis = window.WorldAxis || {};
  const REG = {key:'worldaxis_storyline_advance_settings_v1',module:'storylineAdvance',def:{enabled: true,turnsPerStage:3},bounds:{turnsPerStage:[1,30]}};
  WA.__settingsRegs = (WA.__settingsRegs || []).concat([REG]);
  function settings(){return WA.settingsBus.normalize(REG,Object.assign({},REG.def,WA.settingsBus.read(REG)));}
  const stats={runs:0,moved:0,skipped:0,failed:0,traced:0};
  const VISIBLE = ['known','direct','public'];
  function emitTraces(round){
    if(!WA.tracePost||typeof WA.tracePost.post!=='function') return 0;
    let rows=[];
    try{ rows=(WA.store.get().currents||[]).filter(function(c){
      return c && c.autoAdvance===true && c.advanceLast && c.advanceLast.round===round
        && VISIBLE.indexOf(c.visibility)>=0 && c.advanceLast.tracedRound!==round; }); }catch(e){ return 0; }
    if(!rows.length) return 0;
    let n=0;
    // 先写痕迹（在事务外：tracePost 自己有写路径），再单独回收幂等标记。
    rows.forEach(function(c){
      try{ WA.tracePost.post({ what: String(c.title||'').slice(0,40)+'：'+c.advanceLast.from+'→'+c.advanceLast.to,
        kind:'暗流', place:'', life:6, source:'storyline-advance' }); n++; }catch(e){ /* 留痕失败不伪造 */ }
    });
    if(n>0){ try{ WA.store.transact(function(d){
      rows.forEach(function(c){ const t=(d.currents||[]).find(function(x){ return x&&x.id===c.id; });
        if(t&&t.advanceLast) t.advanceLast.tracedRound=round; });
      return true;
    },'storyline-advance:trace'); }catch(e){ /* 标记失败下轮重试 */ } }
    return n;
  }
  function tick(){
    const c=settings();if(!c.enabled)return {ok:false,reason:'disabled'};
    stats.runs++;
    if(!WA.backstage || !WA.backstage.advanceManagedCurrents){stats.failed++;return {ok:false,reason:'owner-missing'};}
    const r=WA.backstage.advanceManagedCurrents({round:WA.evolution.roundOf(),turnsPerStage:c.turnsPerStage});
    if(r&&r.ok){stats.moved+=r.moved;stats.skipped+=r.skipped;}else stats.failed++;
    if(r&&r.ok&&r.moved>0){ const t=emitTraces(WA.evolution.roundOf()); stats.traced+=t; r.traced=t; }
    return r;
  }
  function buildBlock(){
    if(!settings().enabled)return '';
    const round=WA.evolution.roundOf(),rows=(WA.store.get().currents||[]).filter(c=>c&&c.autoAdvance===true&&c.advanceLast&&c.advanceLast.round===round);
    const lines=rows.filter(c=>c.visibility==='known'||c.visibility==='direct'||c.visibility==='public').map(c=>'- '+String(c.title).slice(0,100)+'：'+c.advanceLast.from+'→'+c.advanceLast.to+'（仅阶段推进，具体事件尚待叙事确认）');
    // Never copy hidden titles, summaries or public_trace into this general prompt source.
    return lines.length?'[暗流阶段推进]\n'+lines.join('\n'):'';
  }
  WA.storylineAdvance={getSettings:settings,setSettings:p=>WA.settingsBus.saveOrThrow(REG,WA.settingsBus.normalize(REG,Object.assign({},settings(),p||{}))),tick,buildBlock,stat:()=>Object.assign({},stats)};
  if(WA.registerModule)WA.registerModule('engines/storyline-advance.js',{kind:'engine',ver:'2.625.0'});
})();
