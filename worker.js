'use strict';
const PERM=[500,14,2,0.3].map(x=>x*1e-9),SIZE={medium:3.1,large:150},MOL=44.6150334;
// At each location J_i = L_i(Pf*x_i-Pp*y_i), y_i=J_i/sum(J).
// Solve scalar equation sum[L_i*Pf*x_i/(J+L_i*Pp)] = 1 by bisection.
function rates(F,pf,pp){const sum=F.reduce((a,b)=>a+b,0);if(sum<1e-250)return [0,0,0,0];
 const a=F.map((v,i)=>PERM[i]*pf*1e5*v/sum),b=PERM.map(v=>v*pp*1e5);
 let lo=0,hi=a.reduce((s,v)=>s+v,0);for(let k=0;k<48;k++){const mid=(lo+hi)/2;let f=0;for(let i=0;i<4;i++)f+=a[i]/(mid+b[i]);if(f>1)lo=mid;else hi=mid;}
 const j=(lo+hi)/2;return a.map((v,i)=>v*j/(j+b[i]));}
function calc(c,n,precision=1){const feed=c.comp.map(v=>v/100*c.flow*MOL/3600),r=feed.slice();let steps=Math.max(160,Math.ceil(160*precision)),da=n*SIZE[c.size]/steps;
 // Exponential midpoint integrator. Each species is nonnegative and feed = retentate + permeate.
 for(let k=0;k<steps;k++){
  const j0=rates(r,c.pf,c.pp),mid=r.map((v,i)=>v===0?0:v*Math.exp(-Math.min(740,j0[i]/v*da/2)));
  const jm=rates(mid,c.pf,c.pp);
  for(let i=0;i<4;i++)r[i]=r[i]===0?0:r[i]*Math.exp(-Math.min(740,mid[i]>0?jm[i]/mid[i]*da:0));
 }
 const p=feed.map((v,i)=>Math.max(0,v-r[i]));const prod=c.side==='ret'?r:p,total=prod.reduce((a,b)=>a+b,0),dry=total-prod[0];
 const wet=total>0?100*prod[c.target]/total:null,dryPur=c.target!==0&&dry>0?100*prod[c.target]/dry:null,purity=c.basis==='dry'?dryPur:wet,recovery=100*prod[c.target]/feed[c.target];
 const valid=purity!==null&&Number.isFinite(purity)&&Number.isFinite(recovery);
 return {n,feed,r,p,wet,dryPur,purity,recovery,valid,ok:valid&&purity>=c.purity&&recovery>=c.recovery};}
onmessage=async e=>{if(e.data.type!=='run')return;const c=e.data.cfg;if(!c||!Array.isArray(c.comp)||!SIZE[c.size]||!Number.isInteger(c.min)||!Number.isInteger(c.max)||c.min<1||c.max>10000||c.min>c.max){postMessage({type:'error',message:'探索条件が不正です'});return;}
 let best=null,reference=null,checked=0;const start=Date.now();for(let n=c.min;n<=c.max;n++){
  const v=calc(c,n);checked=n;if(v.valid){const score=Math.min((v.purity-c.purity)/Math.max(1,c.purity),(v.recovery-c.recovery)/Math.max(1,c.recovery));if(!reference||score>reference.score)reference={...v,score};if(v.ok){const verified=calc(c,n,4);if(verified.ok){best=verified;break;}}}
  if(n===c.min||(n-c.min+1)%5===0||n===c.max){postMessage({type:'progress',n,max:c.max,elapsed:Date.now()-start});await new Promise(resolve=>setTimeout(resolve,0));}
 }postMessage({type:'done',found:!!best,result:best||reference,checked,elapsed:Date.now()-start});};
