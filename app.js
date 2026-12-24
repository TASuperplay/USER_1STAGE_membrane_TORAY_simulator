'use strict';
const $=id=>document.getElementById(id),G=['H₂O','CO₂','O₂','CH₄'],CONV=3600/44.6150334;let worker=null,last=null;
const val=id=>Number($(id).value),fmt=(x,d=6)=>x===null||!Number.isFinite(x)?'評価不可':x.toLocaleString('ja-JP',{maximumFractionDigits:d});
function config(){const c={flow:val('flow'),pf:val('pf'),pp:val('pp'),comp:[0,1,2,3].map(i=>val('c'+i)),target:val('target'),side:$('side').value,basis:$('basis').value,purity:val('purity'),recovery:val('recovery'),size:$('size').value,min:val('min'),max:val('max')};
 const fields=['flow','pf','pp','c0','c1','c2','c3','purity','recovery','min','max'];if(fields.some(id=>!$(id).value.trim())||[c.flow,c.pf,c.pp,c.purity,c.recovery,c.min,c.max,...c.comp].some(v=>!Number.isFinite(v)))throw Error('数値をすべて入力してください。');
 if(c.flow<=0||c.pp<=0||c.pf<=c.pp)throw Error('流量・圧力は正とし、供給側圧力を透過側より高くしてください。');
 if(c.comp.some(v=>v<0||v>100)||Math.abs(c.comp.reduce((a,b)=>a+b,0)-100)>1e-5||c.comp[c.target]<=0)throw Error('供給組成の合計を100%とし、対象ガスを0%より大きくしてください。');
 if(c.purity<0||c.purity>100||c.recovery<0||c.recovery>100)throw Error('純度・回収率は0～100%で入力してください。');
 if(!Number.isInteger(c.min)||!Number.isInteger(c.max)||c.min<1||c.max>10000||c.min>c.max)throw Error('探索範囲は1～10,000本、下限≦上限の整数で設定してください。');
 if(c.target===0&&c.basis==='dry')throw Error('H₂Oを対象とする場合はWet基準を選択してください。');return c;}
function busy(b){$('run').disabled=b;$('stop').disabled=!b;}
$('run').addEventListener('click',()=>{let c;try{c=config();}catch(e){$('status').textContent=e.message;return;}
 worker?.terminate();last=null;$('csv').disabled=true;$('result').classList.add('hidden');$('progress').value=0;busy(true);$('status').textContent='探索開始';
 const w=new Worker('./worker.js?v=6.0');worker=w;w.onmessage=e=>{if(worker!==w)return;const m=e.data;
 if(m.type==='progress'){$('progress').value=100*(m.n-c.min+1)/(c.max-c.min+1);$('status').textContent=`探索中：${m.n}本（${c.min}～${c.max}本、経過${(m.elapsed/1000).toFixed(1)}秒）`;return;}
 if(m.type==='done'&&Number.isInteger(m.checked)&&m.result&&Array.isArray(m.result.feed)){last={c,...m};busy(false);$('csv').disabled=false;$('progress').value=100;show(last);w.terminate();worker=null;return;}
 $('status').textContent=m.type==='error'?'計算エラー：'+m.message:'計算プログラムの不一致です。ページを再読み込みしてください。';busy(false);w.terminate();worker=null;};
 w.onerror=()=>{if(worker!==w)return;$('status').textContent='探索プログラムの実行エラー';busy(false);w.terminate();worker=null;};w.postMessage({type:'run',cfg:c});});
$('stop').addEventListener('click',()=>{worker?.terminate();worker=null;busy(false);$('status').textContent='探索を中止しました。';});
function show(d){const {c,result:r,found,checked}=d;$('result').classList.remove('hidden');$('status').textContent=found?`目標達成：${c.min}～${checked}本を評価`:`${c.min}～${checked}本を評価しましたが、両条件を満たす候補はありません。以下は参考値です。`;
 $('summary').replaceChildren();const entries=[['判定',found?'達成':'未達成'],['モジュールサイズ',c.size==='medium'?'中型':'大型'],['探索範囲',`${c.min}～${c.max}本`],['モジュール本数',r.n+'本'],['対象ガス Wet純度',fmt(r.wet)+'%'],['対象ガス Dry純度',fmt(r.dryPur)+(r.dryPur===null?'':'%')],['評価純度',fmt(r.purity)+'%'],['対象ガス回収率',fmt(r.recovery)+'%']];for(const [a,b]of entries){const el=document.createElement('p');el.textContent=`${a}：${b}`;$('summary').append(el);}
 $('balance').replaceChildren();for(let i=0;i<5;i++){const arr=i<4?[G[i],r.feed[i],r.r[i],r.p[i],r.feed[i]>0?100*r.p[i]/r.feed[i]:null]:['合計',r.feed.reduce((a,b)=>a+b,0),r.r.reduce((a,b)=>a+b,0),r.p.reduce((a,b)=>a+b,0),null];const tr=document.createElement('tr');arr.forEach((v,j)=>{const td=document.createElement('td');td.textContent=j===0?v:j===4?(v===null?'－':fmt(v)+'%'):fmt(v*CONV,9);tr.append(td);});$('balance').append(tr);}
 const err=Math.max(...r.feed.map((v,i)=>Math.abs(v-r.r[i]-r.p[i])))*CONV;$('masscheck').textContent='成分別物質収支の最大誤差：'+fmt(err,12)+' Nm³/h';}
$('csv').addEventListener('click',()=>{if(!last)return;const {c,result:r,found}=last;const rows=[['項目','値'],['判定',found?'達成':'未達成'],['モジュールサイズ',c.size==='medium'?'中型':'大型'],['探索下限_本',c.min],['探索上限_本',c.max],['モジュール本数',r.n],['対象ガス',G[c.target]],['製品側',c.side==='ret'?'非透過':'透過'],['純度基準',c.basis],['目標純度_pct',c.purity],['目標回収率_pct',c.recovery],['Wet純度_pct',r.wet],['Dry純度_pct',r.dryPur??'N/A'],['回収率_pct',r.recovery],['供給流量_Nm3_h',c.flow],['供給圧力_bar_abs',c.pf],['透過圧力_bar_abs',c.pp],[],['成分','供給組成_mol_pct','供給_Nm3_h','非透過_Nm3_h','透過_Nm3_h','透過回収率_pct']];for(let i=0;i<4;i++)rows.push([G[i],c.comp[i],r.feed[i]*CONV,r.r[i]*CONV,r.p[i]*CONV,r.feed[i]>0?100*r.p[i]/r.feed[i]:'N/A']);rows.push([],['注記','研究用気相モデル。凝縮は考慮しない。無断使用・転載を禁ず。']);const csv='\ufeff'+rows.map(row=>row.map(v=>'"'+String(v??'').replaceAll('"','""')+'"').join(',')).join('\r\n');const url=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'})),a=document.createElement('a');a.href=url;a.download='membrane_1stage_result.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);});
if('serviceWorker'in navigator&&location.protocol!=='file:')navigator.serviceWorker.register('./sw.js').catch(()=>{});
