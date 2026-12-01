'use strict';
// Shared saved-state fixture; inspect reads either the selector or all host slots.
async function matrix(W, inspect) {
  const m='墨工', a='纸商', b='过客', place='纸坊', rows=[];
  const tx=fn=>W.store.transact(d=>{fn(d);return true;},'test:livelihood');
  const check=async(label,who,yes,no)=>{const v=await inspect(who,place), missing=yes.filter(x=>!v.text.includes(x)), leaked=no.filter(x=>v.text.includes(x));rows.push({label,who,missing,leaked,...v.meta,pass:!missing.length&&!leaked.length&&v.meta?.valid!==false});};
  for(const k of ['memory','survey','stall','research','commission'])W.render.setVisibility(k,true);
  tx(d=>{d.region.currentPlace=place;
    d.production.jobs=[];d.customLax.favors=[];
    for(const name of [m,a,b])d.people['p_'+name]={id:'p_'+name,name,location:place,status:'active',resources:{},life:{}};
    d.training={abilities:[{name:'拓碑',mode:'stage',stageNames:['入门','稳腕']}],rows:[{who:m,ability:'拓碑',mode:'stage',stage:1,sessions:0,cancelled:3}]};
    d.research={projects:[{id:'ink_trial',by:m,hypothesis:'松烟试墨',scope:'secret',result:'绀墨方',phase:0,phases:3,status:'hypothesis'}],discoveries:[]};
    d.survey={views:[{who:m,place,know:'heard'},{who:m,place:'窄石渡',know:'heard'}],spots:[],scouts:[]};d.commission={contracts:[]};d.stalls={rows:[]};});
  const priv=['松烟试墨','拓碑','窄石渡','绀墨方','ink_trial'];
  await check('耳闻与假设',m,['勘察簿还没有本人的确认','还只是假设'],['实练过','绀墨方','没去过']);
  tx(d=>{d.training.rows[0].sessions=2;d.survey.views[0].know='confirmed';Object.assign(d.research.projects[0],{status:'experimenting',phase:1});});
  await check('实练与确认',m,['此地已有本人确认','已做完3步中的1步','实练过2次','稳腕'],['实练过5次','绀墨方']);
  await check('同场旁观',b,[],priv.concat('此地已有本人确认'));
  tx(d=>Object.assign(d.research.projects[0],{status:'failed',clues:[{kind:'prerequisite-missing',missing:['胶液']}]}));
  await check('失败',m,['试验未成','当时缺「胶液」'],['绀墨方']);
  tx(d=>Object.assign(d.research.projects[0],{status:'hypothesis',phase:0,clues:[{from:'旧试',kind:'prerequisite-missing',missing:['胶液']}]}));
  await check('重试',m,['带着上次留下的线索再试'],['已做完','当时缺','绀墨方']);
  tx(d=>{d.research.projects[0].status='confirmed';d.research.discoveries=[{projectId:'另案',by:m,result:'绀墨方'}];});
  await check('错案',m,['试验已验证'],['绀墨方']);
  tx(d=>{d.research.discoveries[0].projectId='ink_trial';});
  await check('成果',m,['所得是「绀墨方」'],[]);
  const share=(scope,to)=>tx(d=>{for(const row of [d.research.projects[0],d.research.discoveries[0]])Object.assign(row,{scope,transferredTo:to});});
  share('transferred',a);
  await check('具名接收',a,['已转让给你的成果：「绀墨方」'],['ink_trial','松烟试墨','胶液']);
  await check('非接收者',b,[],priv);
  share('public',null);
  await check('公开成果',b,['已公开的成果：「绀墨方」'],['ink_trial','松烟试墨','胶液']);
  share('secret',null);
  tx(d=>{d.commission.contracts=[{id:'ink_order',title:'蓝纸校样',principalKind:'person',principal:m,agentKind:'person',agent:a,status:'active',currentStage:1,stages:[{label:'刻版',status:'done'},{label:'验纸',status:'active'}]}];d.stalls.rows=[{id:'ink_stall',owner:a,place,away:false,listings:[],ledger:[]}];});
  await check('无回执',a,['眼下要办「验纸」'],['已有回执','买走了','税后入账']);
  tx(d=>{d.commission.contracts[0].stages[0].receiptId='rc1';d.stalls.rows[0].ledger.push({at:2,buyer:m,resource:'赭纸',qty:2,total:17,sellerNet:15,currency:'银'});});
  await check('买方',m,['「刻版」已有回执','实付17银'],['税后入账15银','已付款']);
  await check('卖方',a,['眼下要办「验纸」','税后入账15银'],priv.concat('实付17银'));
  await check('成交旁观',b,[],priv.concat('蓝纸校样','赭纸'));
  tx(d=>{d.commission.contracts[0].status='completed';Object.assign(d.commission.contracts[0].stages[1],{status:'done',receiptId:'rc2'});d.stalls.rows[0].away=true;});
  await check('末段与离摊',a,['末段「验纸」已有回执'],['税后入账','已付款']);
  tx(d=>{d.production.jobs=[{by:m,place,recipe:'装帧',status:'paused'}];d.customLax.favors=[{fromWho:m,toWho:a,task:'刷印',status:'active'}];});
  await check('新旧争用',m,['装帧','刷印','末段「验纸」已有回执','实付17银'],['实练过','所得是','勘察簿上，此地']);
  for(const k of ['commission','stall','survey','research'])W.render.setVisibility(k,false);
  await check('来源关闭',m,['实练过2次'],['绀墨方','蓝纸校样','赭纸','窄石渡','此地已有本人确认']);
  W.render.setVisibility('memory',false);
  await check('关记忆',m,[],['眼前的旧事','拓碑','松烟试墨']);
  return rows;
}
module.exports=matrix;
if(require.main===module){
  require('./mock.js'); const W=require('./ui-gate-sync.js').fresh().WA; W.store.init();
  W.research.setSettings({enabled:true});
  matrix(W,who=>{const vis=W.render.getVisibility();return {text:W.sceneNarrative.encounterMemory(who,vis)+(vis.research?W.research.buildBlock(who):'')};}).then(rows=>{const failed=rows.filter(r=>!r.pass);console.log(JSON.stringify({total:rows.length,failed}));if(failed.length)process.exitCode=1;});
}
