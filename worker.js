'use strict';
const P=[500,14,2,0.3].map(x=>x*1e-9), A=3.1, MOL=44.6150334; // mol per Nm3 at 0 C, 1 atm
let cancelled=false;
function simulate(cfg,n){
 const feed=cfg.comp.map(x=>x/100*cfg.flow*MOL/3600),r=feed.slice(),p=[0,0,0,0];
 const totalArea=n*A,steps=Math.max(100,Math.min(500,Math.ceil(n/5))),da=totalArea/steps;
 for(let k=0;k<steps;k++){
  let rt=r.reduce((a,b)=>a+b,0);if(rt<1e-13)break;
  const x=r.map(v=>v/rt),d=x.map((v,i)=>Math.max(0,P[i]*(cfg.pf*1e5*v)));
  let y=d.map(v=>v/(d.reduce((a,b)=>a+b,0)||1));
  for(let it=0;it<35;it++){
   const f=x.map((v,i)=>Math.max(0,P[i]*1e5*(cfg.pf*v-cfg.pp*y[i])));
   const s=f.reduce((a,b)=>a+b,0);if(s<1e-25){y=[0,0,0,0];break;}
   const next=f.map(v=>v/s);const diff=Math.max(...next.map((v,i)=>Math.abs(v-y[i])));
   y=y.map((v,i)=>.5*v+.5*next[i]);if(diff<1e-9)break;
  }
  const flux=x.map((v,i)=>Math.max(0,P[i]*1e5*(cfg.pf*v-cfg.pp*y[i])));
  let delta=flux.map(v=>v*da),fraction=1;
  for(let i=0;i<4;i++)if(delta[i]>0)fraction=Math.min(fraction, r[i]/delta[i]);
  // Conservative positivity limiter; segment approximation.
  fraction=Math.min(1,Math.max(0,fraction));
  for(let i=0;i<4;i++){let v=delta[i]*fraction;r[i]-=v;p[i]+=v;}
 }
 const prod=cfg.side==='ret'?r:p, sum=prod.reduce((a,b)=>a+b,0),dry=sum-prod[0],t=cfg.target;
 const wet=sum>0?prod[t]/sum*100:0,dryPur=dry>0&&t!==0?prod[t]/dry*100:null;
 const purity=cfg.basis==='dry'?dryPur:wet, recovery=feed[t]>0?prod[t]/feed[t]*100:0;
 return {n,feed,r,p,wet,dryPur,purity,recovery,feasible:purity!==null&&purity+1e-7>=cfg.purity&&recovery+1e-7>=cfg.recovery};
}
onmessage=async e=>{if(e.data.type==='cancel'){cancelled=true;return;}if(e.data.type!=='run')return;cancelled=false;const cfg=e.data.cfg;let best=null,closest=null;const chunk=12;
 for(let n=1;n<=cfg.maxModules;n++){
  if(cancelled){postMessage({type:'cancelled'});return;}
  const v=simulate(cfg,n);if(!closest||Math.min(v.purity??0,v.recovery)>Math.min(closest.purity??0,closest.recovery))closest=v;
  if(v.feasible){best=v;break;}
  if(n%chunk===0||n===cfg.maxModules){postMessage({type:'progress',n,max:cfg.maxModules});await new Promise(resolve=>setTimeout(resolve,0));}
 }
 postMessage({type:'done',result:best||closest,found:!!best,checked:best?best.n:cfg.maxModules});
};
