'use strict';
// Internal-only model constants. Values are deliberately absent from UI and CSV.
const PERM=[500,14,2,0.3].map(v=>v*1e-9),SIZE={medium:3.1,large:150},CONV=44.6150334;
function calc(c,n,precision=1){
 const feed=c.comp.map(v=>v/100*c.flow*CONV/3600),r=feed.slice(),p=[0,0,0,0];
 const area=n*SIZE[c.size],segments=Math.ceil(120*precision),base=area/segments;
 let used=0,iterations=0;
 while(used<area-1e-12){
  if(++iterations>20000) return {n,valid:false,reason:'積分ステップ上限'};
  const total=r[0]+r[1]+r[2]+r[3];if(total<1e-13)break;
  const x=r.map(v=>v/total);
  // Local permeate composition by damped self-consistent iteration.
  let y=x.map((v,i)=>PERM[i]*v),ys=y.reduce((a,b)=>a+b,0);
  y=ys>0?y.map(v=>v/ys):[0,0,0,0];
  for(let j=0;j<45;j++){
   const f=x.map((v,i)=>Math.max(0,PERM[i]*1e5*(c.pf*v-c.pp*y[i])));
   const s=f[0]+f[1]+f[2]+f[3];if(s<1e-25){y=[0,0,0,0];break;}
   const yn=f.map(v=>v/s),err=Math.max(...yn.map((v,i)=>Math.abs(v-y[i])));
   y=y.map((v,i)=>(v+yn[i])/2);if(err<1e-10)break;
  }
  const f=x.map((v,i)=>Math.max(0,PERM[i]*1e5*(c.pf*v-c.pp*y[i])));
  let da=Math.min(base,area-used);
  // Adaptive step: limit depletion of any nonzero species to 5% per step.
  for(let i=0;i<4;i++)if(f[i]>0&&r[i]>0)da=Math.min(da,.05*r[i]/f[i]);
  if(da<=0||!Number.isFinite(da))return {n,valid:false,reason:'数値積分が停止'};
  for(let i=0;i<4;i++){let v=Math.min(r[i],f[i]*da);r[i]-=v;p[i]+=v;}
  used+=da;
 }
 const prod=c.side==='ret'?r:p,total=prod.reduce((a,b)=>a+b,0),dry=total-prod[0];
 const wet=total>1e-14?100*prod[c.target]/total:null;
 const dryPur=c.target!==0&&dry>1e-14?100*prod[c.target]/dry:null;
 const purity=c.basis==='dry'?dryPur:wet,recovery=100*prod[c.target]/feed[c.target];
 const valid=Number.isFinite(recovery)&&purity!==null&&Number.isFinite(purity);
 return {n,feed,r,p,wet,dryPur,purity,recovery,valid,ok:valid&&purity>=c.purity&&recovery>=c.recovery};
}
onmessage=async e=>{
 if(e.data.type!=='run')return;
 const c=e.data.cfg;if(!c||!Array.isArray(c.comp)||!SIZE[c.size]||!Number.isInteger(c.min)||c.min<1||c.min>c.max){postMessage({type:'error',message:'入力条件の形式が不正です。'});return;}let best=null,reference=null,checked=0;const start=Date.now();
 for(let n=c.min;n<=c.max;n++){
  let v=calc(c,n);checked=n;
  if(v.valid){
   const score=Math.min((v.purity-c.purity)/Math.max(1,c.purity),(v.recovery-c.recovery)/Math.max(1,c.recovery));
   if(!reference||score>reference.score)reference={...v,score};
   if(v.ok){
    // Recheck boundary candidate at finer resolution before accepting.
    const verified=calc(c,n,3);
    if(verified.valid&&verified.ok){best=verified;break;}
   }
  }
  if(n===c.min||(n-c.min+1)%5===0||n===c.max){postMessage({type:'progress',n,max:c.max,elapsed:Date.now()-start});await new Promise(resolve=>setTimeout(resolve,0));}
 }
 postMessage({type:'done',found:!!best,result:best||reference,checked,elapsed:Date.now()-start});
};
