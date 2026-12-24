'use strict';
const $=id=>document.getElementById(id), gases=['H₂O','CO₂','O₂','CH₄'];let worker=null,last=null;
const num=id=>Number($(id).value);
function fmt(x,d=4){return Number.isFinite(x)?x.toLocaleString('ja-JP',{maximumFractionDigits:d}):'評価不可';}
function sumUpdate(){let a=[0,1,2,3].map(i=>num('c'+i));$('sum').textContent='組成合計：'+fmt(a.reduce((x,y)=>x+y,0),5)+'%';}
[0,1,2,3].forEach(i=>$('c'+i).addEventListener('input',sumUpdate));
function config(){let comp=[0,1,2,3].map(i=>num('c'+i)),cfg={comp,flow:num('flow'),pf:num('pf'),pp:num('pp'),target:num('target'),side:$('side').value,basis:$('basis').value,purity:num('purity'),recovery:num('recovery'),maxModules:num('maxModules')};
 const fields=['flow','pf','pp','purity','recovery','maxModules',...comp.map((_,i)=>'c'+i)];if(fields.some(id=>!$(id).value.trim()||!Number.isFinite(num(id))))throw Error('すべての数値を入力してください。');
 if(comp.some(v=>v<0||v>100)||Math.abs(comp.reduce((a,b)=>a+b,0)-100)>0.0001)throw Error('組成を0～100%で入力し、合計を100%にしてください。');
 if(cfg.flow<=0||cfg.pf<=cfg.pp||cfg.pp<=0)throw Error('流量・圧力を正とし、供給側圧力を透過側より高くしてください。');
 if(cfg.purity<0||cfg.purity>100||cfg.recovery<0||cfg.recovery>100)throw Error('純度・回収率は0～100%で設定してください。');
 if(!Number.isInteger(cfg.maxModules)||cfg.maxModules<1||cfg.maxModules>5000)throw Error('探索上限は1～5000の整数にしてください。');
 if(comp[cfg.target]===0)throw Error('対象成分の供給組成が0%です。');
 if(cfg.target===0&&cfg.basis==='dry')throw Error('H₂Oを対象とする場合はWet基準を選択してください。');return cfg;
}
function setBusy(b){$('run').disabled=b;$('stop').disabled=!b;}
$('run').addEventListener('click',()=>{let cfg;try{cfg=config();}catch(e){$('status').textContent=e.message;return;}
 if(worker)worker.terminate();last=null;$('csv').disabled=true;$('results').classList.add('hidden');$('progress').value=0;setBusy(true);$('status').textContent='探索中…';worker=new Worker('worker.js');
 worker.onmessage=e=>{const m=e.data;if(m.type==='progress'){$('progress').value=m.n/cfg.maxModules*100;$('status').textContent=`探索中：${fmt(m.n,0)} / ${fmt(cfg.maxModules,0)} 本`;}
 if(m.type==='done'){setBusy(false);$('progress').value=100;last={cfg,...m};showResult(last);worker.terminate();worker=null;}
 if(m.type==='cancelled'){setBusy(false);$('status').textContent='探索を中止しました。';worker.terminate();worker=null;}};
 worker.onerror=()=>{setBusy(false);$('status').textContent='計算処理でエラーが発生しました。';worker?.terminate();worker=null;};worker.postMessage({type:'run',cfg});});
$('stop').addEventListener('click',()=>{if(worker){worker.terminate();worker=null;setBusy(false);$('status').textContent='探索を中止しました。';}});
function showResult(data){const {cfg,result:r,found,checked}=data;$('results').classList.remove('hidden');$('csv').disabled=false;
 $('status').textContent=found?`条件を満たす最小本数候補を発見（1～${checked}本を逐次評価）。`:`探索上限${checked}本まで条件を同時に満たす解は見つかりませんでした。以下は参考候補であり、目標達成を意味しません。`;
 const product=cfg.side==='ret'?'非透過側':'透過側';const prod=cfg.side==='ret'?r.r:r.p;const flow=prod.reduce((a,b)=>a+b,0)*3600/44.6150334;
 const values=[['判定',found?'目標達成':'未達成'],['モジュール本数',fmt(r.n,0)+' 本'],['製品側',product],['製品流量',fmt(flow)+' Nm³/h'],['対象ガス Wet純度',fmt(r.wet,5)+' %'],['対象ガス Dry純度',r.dryPur===null?'評価不可':fmt(r.dryPur,5)+' %'],['評価純度',fmt(r.purity,5)+' %'],['対象ガス回収率',fmt(r.recovery,5)+' %']];
 $('metrics').replaceChildren(...values.map(([k,v])=>{const box=document.createElement('div');box.className='metric';const s=document.createElement('span');s.textContent=k;const b=document.createElement('strong');b.textContent=v;box.append(s,b);return box;}));
 const tbody=$('balance').querySelector('tbody');tbody.replaceChildren();for(let i=0;i<5;i++){const vals=i<4?[gases[i],r.feed[i],r.r[i],r.p[i]]:['合計',r.feed.reduce((a,b)=>a+b,0),r.r.reduce((a,b)=>a+b,0),r.p.reduce((a,b)=>a+b,0)];const tr=document.createElement('tr');vals.forEach((v,j)=>{const td=document.createElement('td');td.textContent=j===0?v:fmt(v*3600/44.6150334,6);tr.append(td);});tbody.append(tr);}
 const error=Math.max(...r.feed.map((v,i)=>Math.abs(v-r.r[i]-r.p[i])))*3600/44.6150334;$('check').textContent='成分別物質収支の最大絶対誤差：'+fmt(error,9)+' Nm³/h（数値丸め前）';}
$('csv').addEventListener('click',()=>{if(!last)return;const {cfg,result:r,found}=last;const rows=[['項目','値'],['判定',found?'達成':'未達成'],['モデル','一定圧力・等温・理想気体・局所透過組成自己整合・逆透過なし'],['供給流量_Nm3_h',cfg.flow],['供給側圧力_bar_abs',cfg.pf],['透過側圧力_bar_abs',cfg.pp],['対象ガス',gases[cfg.target]],['製品側',cfg.side==='ret'?'非透過':'透過'],['評価基準',cfg.basis],['目標純度_pct',cfg.purity],['目標回収率_pct',cfg.recovery],['モジュール本数',r.n],['製品Wet純度_pct',r.wet],['製品Dry純度_pct',r.dryPur??'N/A'],['評価純度_pct',r.purity??'N/A'],['回収率_pct',r.recovery],[],['成分','供給組成_mol_pct','供給_Nm3_h','非透過_Nm3_h','透過_Nm3_h']];for(let i=0;i<4;i++)rows.push([gases[i],cfg.comp[i],...[r.feed[i],r.r[i],r.p[i]].map(x=>x*3600/44.6150334)]);rows.push([],['注意','研究用試算。計算結果は無保証・利用者責任。無断使用・転載を禁ず。']);const csv='\ufeff'+rows.map(row=>row.map(x=>'"'+String(x??'').replaceAll('"','""')+'"').join(',')).join('\r\n');const url=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));const a=document.createElement('a');a.href=url;a.download='single_stage_membrane_result.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);});
if('serviceWorker'in navigator&&location.protocol!=='file:')navigator.serviceWorker.register('./sw.js').catch(()=>{});
