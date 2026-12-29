/* Compound: views and the calculations behind them.
   startApp() runs once the tables and settings are loaded (see data.js and runtime.js). */

(function(){
 var KEY='rt-acc-v1';
 function secs(){return Array.prototype.slice.call(document.querySelectorAll('details.sec'))}
 function save(){try{var o={};secs().forEach(function(d){o[d.id]=d.open?1:0});localStorage.setItem(KEY,JSON.stringify(o))}catch(e){}}
 function restore(){try{var o=JSON.parse(localStorage.getItem(KEY)||'null');if(!o)return;secs().forEach(function(d){if(o[d.id]===0)d.open=false})}catch(e){}}
 document.addEventListener('click',function(ev){var b=ev.target.closest&&ev.target.closest('[data-acc]');if(!b)return;var open=b.getAttribute('data-acc')==='open';secs().forEach(function(d){d.open=open});save()});
 document.addEventListener('toggle',function(ev){if(ev.target.classList&&ev.target.classList.contains('sec'))save()},true);
 var t=null,done=false,mo=null;
 function settle(){if(done)return;clearTimeout(t);t=setTimeout(function(){done=true;restore();if(mo)mo.disconnect()},900)}
 var root=document.querySelector('.rt');
 if(window.MutationObserver&&root){mo=new MutationObserver(settle);mo.observe(root,{childList:true,subtree:true})}
 settle();
 window.addEventListener('hashchange',function(){var h=location.hash.slice(1);if(!h)return;var e=document.getElementById(h);var d=e&&e.closest&&e.closest('details.sec');if(d&&!d.open)d.open=true});
})();

window.startApp=function(){

dash.calc('swimsTyped',{title:'Swims, typed',description:'Swim master with numbers converted.',inputs:['swims'],fn:(swims)=>swims.map(r=>({date:r.date,start:r.start||'',dist:+r.distance_m,swolf:r.avg_swolf===''||r.avg_swolf==null?null:+r.avg_swolf,hr:+r.avg_hr_bpm,lane:r.lane}))});
dash.calc('weekly',{title:'Weekly run km and efficiency',description:'Run km, run count and watts per bpm by Monday-to-Sunday week .',inputs:['runs'],fn:(runs)=>{
 const day=864e5,D=s=>Date.UTC(+s.slice(0,4),+s.slice(5,7)-1,+s.slice(8,10));
 const mon=t=>t-((new Date(t).getUTCDay()+6)%7)*day;
 const R=runs.map(r=>({t:D(r.date),km:+r.distance_km,hr:+r.avg_hr_bpm,p:+r.avg_power_w})).filter(r=>r.t>=D(CFG.start));
 if(!R.length)return [];
 const last=Math.max(...R.map(r=>r.t)),endW=mon(last),out=[];
 for(let w=mon(D(CFG.start));w<=endW;w+=7*day){
  const sel=R.filter(r=>r.t>=w&&r.t<w+7*day),km=sel.reduce((s,r)=>s+r.km,0);
  const ok=sel.filter(r=>r.hr>0&&r.p>0),sp=ok.reduce((s,r)=>s+r.km*r.p,0),sh=ok.reduce((s,r)=>s+r.km*r.hr,0);
  out.push({week:new Date(w).toISOString().slice(0,10),km:Math.round(km*10)/10,runs:sel.length,eff:sh>0?Math.round(sp/sh*100)/100:null,partial:w===endW&&(last-w)<6*day});
 }
 return out;}});
dash.calc('five',{title:'Runs by distance and effort',description:'Every run with pace and power, its distance class (Settings) and an effort band: the rated effort when there is one, otherwise heart rate as a share of heart-rate reserve.',inputs:['runs'],fn:(runs)=>{
 const D=s=>Date.UTC(+s.slice(0,4),+s.slice(5,7)-1,+s.slice(8,10)),cl=CFG.classOf||(()=>'all'),HM=CFG.hrMax||185,HR=CFG.hrRest||60;
 const F=runs.map(r=>({date:r.date,t:D(r.date),km:+r.distance_km,pace:+r.pace_s_per_km,power:+r.avg_power_w,hr:+r.avg_hr_bpm,eff:+r.effort,shoe:r.shoe})).filter(r=>r.km>0&&r.pace>0);
 F.forEach(r=>{r.cls=cl(r.km);if(r.eff>0){r.band=r.eff<=3?'easy':r.eff<=6?'moderate':'hard';r.by='rating'}else if(r.hr>0){const q=(r.hr-HR)/(HM-HR);r.band=q<.65?'easy':q<.8?'moderate':'hard';r.by='heart rate'}else{r.band=null;r.by=null}});
 const last=Math.max(...F.map(r=>r.t));
 return F.sort((a,b)=>a.t-b.t).map(r=>({date:r.date,km:r.km,cls:r.cls,band:r.band,by:r.by,eff:r.eff>0?r.eff:null,hr:r.hr||null,pace:r.pace,power:r.power,shoe:r.shoe,block:r.t>=D(CFG.cut),latest:r.t===last}));}});
dash.calc('powerTemp',{title:'Runs with a temperature',description:'Runs with a logged temperature: power, watts per bpm, pace and shoe.',inputs:['runs'],fn:(runs)=>runs.filter(r=>r.temp_c!==''&&r.temp_c!=null&&+r.avg_power_w>0&&+r.avg_hr_bpm>0).map(r=>({date:r.date,temp:+r.temp_c,power:+r.avg_power_w,eff:Math.round(+r.avg_power_w/+r.avg_hr_bpm*100)/100,pace:+r.pace_s_per_km,km:+r.distance_km,shoe:r.shoe}))});
dash.calc('tempStats',{title:'Temperature relationships',description:'Straight-line fits of power, watts per bpm and pace against run temperature.',inputs:['powerTemp'],fn:(p)=>{
 const n=p.length;if(n<3)return [];
 const fit=k=>{const mx=p.reduce((s,r)=>s+r.temp,0)/n,my=p.reduce((s,r)=>s+r[k],0)/n;let sxy=0,sxx=0,syy=0;p.forEach(r=>{sxy+=(r.temp-mx)*(r[k]-my);sxx+=(r.temp-mx)**2;syy+=(r[k]-my)**2});const b=sxy/sxx;return {r:sxy/Math.sqrt(sxx*syy),b:b,a:my-b*mx}};
 const a=fit('power'),e=fit('eff'),c=fit('pace'),r2=x=>Math.round(x*100)/100;
 return [{n:n,rPower:r2(a.r),slopePower:r2(a.b),interceptPower:r2(a.a),rEff:r2(e.r),slopeEff:Math.round(e.b*1000)/1000,interceptEff:r2(e.a),rPace:r2(c.r),slopePace:r2(c.b)}];}});
dash.calc('tapestry',{title:'Tapestry runs',description:'Every run with percentile ranks of power, cadence, pace and watts per bpm, plus shoe and temperature, and hold: the watts-per-bpm change across the middle 80% of the run.',inputs:['runs','peaks'],fn:(runs,pk)=>{
 const HM={};pk.forEach(q=>{if(q.low60_w!==''&&q.low60_w!=null&&+q.avg_power_w>0&&Number.isFinite(+q.low60_w))HM[rt.key(q)]=Math.round((+q.p60_w-+q.low60_w)/+q.avg_power_w*1000)/10});const hv=Object.values(HM);
 const D=s=>Date.UTC(+s.slice(0,4),+s.slice(5,7)-1,+s.slice(8,10));
 const R=runs.map(r=>({date:r.date,start:r.start||'',t:D(r.date),km:+r.distance_km,pace:+r.pace_s_per_km,power:+r.avg_power_w,hr:+r.avg_hr_bpm,cad:+r.cadence_spm,shoe:r.shoe||'',temp:r.temp_c===''||r.temp_c==null?null:+r.temp_c})).filter(r=>r.t>=D(CFG.start)&&r.pace>0&&r.power>0&&r.hr>0&&r.cad>0).sort((a,b)=>a.t-b.t);
 const cl=CFG.classOf;
 R.forEach(r=>{r.eff=r.power/r.hr;r.cls=cl(r.km)});const grp={};R.forEach(r=>{(grp[r.cls]=grp[r.cls]||[]).push(r)});
 const pc=(k,sign)=>Object.values(grp).forEach(g=>{const v=g.map(r=>sign*r[k]).sort((a,b)=>a-b);g.forEach(r=>{const x=sign*r[k];r['p_'+k]=g.length<5?null:Math.round(v.filter(y=>y<x).length/(g.length-1)*100)/100})});
 pc('power',1);pc('cad',1);pc('pace',-1);pc('eff',1);
 const last=R.length?R[R.length-1].date:'';
 return R.map(r=>({date:r.date,start:r.start,km:r.km,pace:r.pace,power:r.power,shoe:r.shoe,temp:r.temp,pPower:r.p_power,pCad:r.p_cad,pPace:r.p_pace,pEff:r.p_eff,cls:r.cls,clsN:grp[r.cls].length,cad:r.cad,hr:r.hr,hold:HM[rt.key(r)]==null?null:HM[rt.key(r)],latest:r.date===last}));}});
dash.calc('swimRank',{title:'Swims by stroke mix',description:'Each swim ranked on SWOLF and total time against clear-lane swims of the same distance and stroke mix.',inputs:['swims'],fn:(swims)=>{
 const S=swims.map(r=>({date:r.date,start:r.start||'',dist:+r.distance_m,swolf:r.avg_swolf===''||r.avg_swolf==null?null:+r.avg_swolf,time:+r.duration_min,hr:+r.avg_hr_bpm,lane:r.lane,breast:r.breast_len===''||r.breast_len==null?null:+r.breast_len,free:r.free_len===''||r.free_len==null?null:+r.free_len}));
 S.forEach(r=>{r.bucket=r.dist<900?r.dist:r.dist<1100?1000:r.dist<1400?1250:1500;const tot=(r.breast==null||r.free==null)?0:r.breast+r.free;const f=tot?r.free/tot:null;r.mix=f==null?'mix unknown':f<.15?'mostly breaststroke':f<.4?'mixed':'half freestyle'});
 const grp={};S.forEach(r=>{if(r.lane!=='shared'&&r.lane!=='busy'&&r.swolf!=null&&r.mix!=='mix unknown'){const k=r.bucket+'|'+r.mix;(grp[k]=grp[k]||[]).push(r)}});
 S.forEach(r=>{const g=r.lane!=='shared'&&r.lane!=='busy'&&r.swolf!=null&&r.mix!=='mix unknown'?grp[r.bucket+'|'+r.mix]:null;r.n=g?g.length:0;
  r.pSwolf=g&&g.length>=5?Math.round(g.filter(x=>x.swolf>r.swolf).length/(g.length-1)*100)/100:null;
  r.pTime=g&&g.length>=5?Math.round(g.filter(x=>x.time>r.time).length/(g.length-1)*100)/100:null});
 /* for the mosaic's yellow edge: a shared or busy swim is held to the same clear-lane swims. It can earn the edge, and is never marked down for missing it */
 const md=a=>{const s=a.slice().sort((x,y)=>x-y),m=s.length>>1;return s.length%2?s[m]:(s[m-1]+s[m])/2};
 S.forEach(r=>{const o=r.swolf!=null&&r.mix!=='mix unknown'?(grp[r.bucket+'|'+r.mix]||[]).filter(x=>x!==r):[];r.nOth=o.length;
  const e=k=>o.length>=4&&r[k]>0?o.filter(x=>x[k]>r[k]).length/o.length:null;r.eSwolf=e('swolf');r.eTime=e('time');r.medSwolf=o.length>=4?Math.round(md(o.map(x=>x.swolf))*10)/10:null});
 return S.sort((a,b)=>a.date<b.date?-1:1);}});
dash.calc('strokeRows',{title:'Strokes per swim',description:'Per-stroke averages for each swim with a raw length file.',inputs:['strokes'],fn:(s)=>s.map(r=>({date:r.date,start:r.start||'',stroke:r.stroke,n:+r.lengths,swolf:+r.swolf,time:+r.time_s,strokes:+r.strokes,inMaster:r.in_master==='yes'}))});
dash.calc('strokeText',{title:'Free-length pace by volume',description:'Seconds per freestyle length, grouped by how many freestyle lengths were swum.',inputs:['strokeRows'],fn:(R)=>{
 const med=a=>{a=a.filter(Number.isFinite).sort((x,y)=>x-y);const n=a.length;return n?(n%2?a[(n-1)/2]:(a[n/2-1]+a[n/2])/2):null};
 const q=(a,p)=>{a=a.filter(Number.isFinite).sort((x,y)=>x-y);return a.length?a[Math.min(a.length-1,Math.floor(p*(a.length-1)+.5))]:null};
 const F=R.filter(r=>r.stroke==='free'&&r.n>0&&r.time>0),B=R.filter(r=>r.stroke==='breast'&&r.time>0);
 if(F.length<3||!B.length)return [];
 const bands=[[1,4,'1 to 4'],[5,10,'5 to 10'],[11,1e9,'11 or more']].map(([lo,hi,l])=>{const g=F.filter(r=>r.n>=lo&&r.n<=hi);return {label:l,n:g.length,t:g.length?Math.round(med(g.map(r=>r.time))*10)/10:null}}).filter(b=>b.n);
 const bt=B.map(r=>r.time),r1=x=>x==null?null:Math.round(x*10)/10;
 const first=bands[0],last=bands[bands.length-1];
 return [{bands,breastMed:r1(med(bt)),breastLo:r1(q(bt,.1)),breastHi:r1(q(bt,.9)),rise:bands.length>1?r1(last.t-first.t):null,nSwims:new Set(R.map(r=>r.date)).size}];}});
dash.calc('peakRank',{title:'Burst peaks',description:'Best 1-minute power and pace of each run with second-by-second data, ranked against every run in the log that has that data.',inputs:['peaks'],fn:(pk)=>{
 const P=pk.map(r=>({date:r.date,start:r.start||'',km:+r.km,ap:+r.avg_power_w,apace:+r.avg_pace_s_per_km,p60:+r.p60_w,pace60:+r.pace60_s_per_km})).filter(r=>r.p60>0&&r.pace60>0&&r.ap>0);
 const n=P.length,pc=(k,s)=>r=>n<5?null:Math.round(P.filter(x=>s*x[k]<s*r[k]).length/(n-1)*100)/100;
 const fp=pc('p60',1),fq=pc('pace60',-1);
 return P.sort((a,b)=>a.date<b.date?-1:1).map(r=>({date:r.date,start:r.start,km:r.km,p60:r.p60,pace60:r.pace60,gapW:Math.round((r.p60/r.ap-1)*100),gapPace:Math.round(r.apace-r.pace60),pPow:fp(r),pPace:fq(r),n:n}))}});
dash.calc('peakRuns',{title:'Run peaks',description:'Best minute of power and pace per run with per-second data, beside the run average.',inputs:['peaks'],fn:(pk)=>pk.map(r=>{const nn=v=>v===''||v==null||!Number.isFinite(+v)?null:+v;const o={date:r.date,start:r.start||'',km:+r.km,pPow:+r.p60_w,aPow:+r.avg_power_w,pPace:+r.pace60_s_per_km,aPace:+r.avg_pace_s_per_km,lPow:nn(r.low60_w),lPace:nn(r.lowpace60_s_per_km)};o.gPow=o.lPow==null?null:Math.round(o.pPow-o.lPow);o.gPace=o.lPace==null?null:Math.round(o.lPace-o.pPace);o.hrx=r.hr_excl||'';o.mPowHi=nn(r.p90_w);o.mPowLo=nn(r.p10_w);o.mPaceHi=nn(r.pace10_s_per_km);o.mPaceLo=nn(r.pace90_s_per_km);o.hold=nn(r.hold_pct);o.drift=nn(r.hr_drift_bpm);o.pw=[nn(r.pw1),nn(r.pw2),nn(r.pw3)];o.hr=[nn(r.hr1),nn(r.hr2),nn(r.hr3)];o.gTh=o.pw[0]&&o.pw[2]&&o.hr[0]&&o.hr[2]?Math.round(((o.pw[2]/o.hr[2])/(o.pw[0]/o.hr[0])-1)*1000)/10:null;return o}).filter(r=>r.pPow>0&&r.pPace>0).sort((a,b)=>a.date<b.date?-1:1)});
dash.calc('swimPeakRows',{title:'Swim peaks',description:'Best and worst SWOLF and fastest and slowest length per swim.',inputs:['swimPeaks'],fn:(s)=>{const n=v=>v===''||v==null||!Number.isFinite(+v)?null:+v;return s.map(r=>({date:r.date,start:r.start||'',dist:+r.dist_m,best:n(r.best_swolf),worst:n(r.worst_swolf),fast:n(r.fastest_lap_s),slow:n(r.slowest_lap_s),lane:r.lane,sw:[n(r.sw1),n(r.sw2),n(r.sw3)],sc:[n(r.sc1),n(r.sc2),n(r.sc3)],mSwHi:n(r.swolf10),mSwLo:n(r.swolf90),mLapHi:n(r.time10),mLapLo:n(r.time90)})).map(o=>({...o,gThS:o.sw[0]!=null&&o.sw[2]!=null?Math.round((o.sw[2]-o.sw[0])*10)/10:null,gBest:o.best!=null&&o.worst!=null?Math.round((o.worst-o.best)*10)/10:null,gLap:o.fast!=null&&o.slow!=null?Math.round((o.slow-o.fast)*10)/10:null})).sort((a,b)=>a.date<b.date?-1:1)}});
window.pstats=(R,S)=>{
 if(!R.length&&!S.length)return [];
 const m=a=>a.length?a.reduce((s,x)=>s+x,0)/a.length:null,r1=x=>x==null?null:Math.round(x*10)/10;
 const blk=(rows,k)=>{const v=rows.map(r=>r[k]).filter(x=>x!=null);return {all:m(v),rec:m(v.slice(-5)),old:m(v.slice(0,-5)),n:v.length}};
 const pw=blk(R,'pPow'),ap=blk(R,'aPow'),pc=blk(R,'pPace'),bs=blk(S,'best'),ws=blk(S,'worst'),fl=blk(S,'fast'),sl=blk(S,'slow'),lw=blk(R,'lPow'),gw=blk(R,'gPow'),lp=blk(R,'lPace'),gp=blk(R,'gPace'),sg=blk(S,'gBest'),lg=blk(S,'gLap');
 return [{nRuns:pw.n,pwAll:r1(pw.all),pwRec:r1(pw.rec),pwOld:r1(pw.old),apAll:r1(ap.all),gapPct:Math.round((pw.all/ap.all-1)*100),pcAll:Math.round(pc.all),pcRec:Math.round(pc.rec),pcOld:Math.round(pc.old),
  nBest:bs.n,bsAll:r1(bs.all),bsRec:r1(bs.rec),wsAll:r1(ws.all),wsRec:r1(ws.rec),nSw:fl.n,flAll:r1(fl.all),flRec:r1(fl.rec),slAll:r1(sl.all),slRec:r1(sl.rec),lwAll:r1(lw.all),lwRec:r1(lw.rec),lwOld:r1(lw.old),gwAll:r1(gw.all),gwRec:r1(gw.rec),gwOld:r1(gw.old),lpAll:Math.round(lp.all),lpRec:Math.round(lp.rec),lpOld:Math.round(lp.old),gpAll:Math.round(gp.all),gpRec:Math.round(gp.rec),gpOld:Math.round(gp.old),sgAll:r1(sg.all),sgRec:r1(sg.rec),lgAll:r1(lg.all),lgRec:r1(lg.rec),nValley:lw.n}]};
dash.calc('peakStats',{title:'Average peaks',description:'Average of the per-session peaks, all sessions and the last five, for run power and pace and swim SWOLF and length time.',inputs:['peakRuns','swimPeakRows'],fn:window.pstats});
dash.calc('recent',{title:'Recent sessions',description:'The six most recent runs and swims.',inputs:['runs','swims'],fn:(runs,swims)=>{
 const A=runs.map(r=>({date:r.date,start:r.start||'',kind:'run',km:+r.distance_km,pace:+r.pace_s_per_km,power:+r.avg_power_w,hr:+r.avg_hr_bpm,shoe:r.shoe||'',likely:r.shoe_src==='likely',temp:r.temp_c===''||r.temp_c==null?null:+r.temp_c,swolf:null,lane:''}))
  .concat(swims.map(r=>({date:r.date,start:r.start||'',kind:'swim',km:+r.distance_m/1000,pace:null,power:null,hr:+r.avg_hr_bpm,shoe:'',temp:null,swolf:r.avg_swolf===''?null:+r.avg_swolf,lane:r.lane,clear:r.clear_pct===''||r.clear_pct==null?null:+r.clear_pct,seq:r.lane_seq||'',dur:+r.duration_min,breast:r.breast_len===''||r.breast_len==null?null:+r.breast_len,free:r.free_len===''||r.free_len==null?null:+r.free_len})));
 return A.sort((a,b)=>a.date<b.date?1:a.date>b.date?-1:a.start!==b.start?(a.start<b.start?1:-1):(a.kind<b.kind?1:-1)).slice(0,6);}});
/* one reading of a night, used everywhere: HRV and sleep HR against the median of the 28 logged nights before it (needs 10) */
const readNight=(nights,date)=>{const num=v=>v===''||v==null||!Number.isFinite(+v)?null:+v,med=a=>{const s=a.filter(v=>v!=null).sort((x,y)=>x-y);if(!s.length)return null;const m=s.length>>1;return s.length%2?s[m]:(s[m-1]+s[m])/2};
 const N=nights.map(n=>({date:n.date,hr:num(n.sleep_hr),hrv:num(n.hrv)})).filter(n=>n.hr!=null||n.hrv!=null).sort((a,b)=>a.date<b.date?-1:1);
 const i=N.findIndex(n=>n.date===date);if(i<0)return null;const n=N[i],B=N.slice(Math.max(0,i-28),i);if(B.length<10)return {read:'none',hrv:n.hrv,hr:n.hr,mv:null,mh:null};
 const mh=med(B.map(b=>b.hr)),mv=med(B.map(b=>b.hrv));let v=0,h=0;
 if(n.hrv!=null&&mv){if(n.hrv>=mv*1.15)v=1;else if(n.hrv<=mv*.85)v=-1}
 if(n.hr!=null&&mh!=null){if(n.hr<=mh-1.5)h=1;else if(n.hr>=mh+1.5)h=-1}
 return {read:v+h>=1?'good':v+h<=-1?'poor':'typical',mixed:v*h<0,hrv:n.hrv,mv,hr:n.hr,mh}};
dash.calc('agree',{title:'Recovery against the session',description:'For each run and swim: the night before (sleep HR and HRV against the 28 nights before it) and the session (watts per beat against earlier runs of its distance class, or SWOLF against earlier swims in the same lane tier), and whether the two agreed.',inputs:['runs','swims','nights'],fn:(runs,swims,nights)=>{
 const num=v=>v===''||v==null||!Number.isFinite(+v)?null:+v,med=a=>{const s=a.filter(v=>v!=null).sort((x,y)=>x-y);if(!s.length)return null;const m=s.length>>1;return s.length%2?s[m]:(s[m-1]+s[m])/2};
 const rec=date=>readNight(nights,date)||{read:'none'};
 const out=[],cls=CFG.classOf||(()=>'all');
 const R=runs.map(r=>({date:r.date,start:r.start||'',km:num(r.distance_km),p:num(r.avg_power_w),h:num(r.avg_hr_bpm)})).filter(r=>r.km&&r.p&&r.h).sort((a,b)=>a.date<b.date?-1:1);
 R.forEach((r,i)=>{const c=cls(r.km),prior=R.slice(0,i).filter(q=>cls(q.km)===c).slice(-15);if(prior.length<5)return;const e=r.p/r.h,m=med(prior.map(q=>q.p/q.h)),d=(e/m-1)*100;
  out.push({date:r.date,start:r.start,kind:'run',perf:d>=3?'good':d<=-3?'poor':'typical',perfTxt:'watts per beat '+(d>0?'+':'')+(Math.round(d*10)/10)+'% against '+prior.length+' earlier '+c+' runs',...rec(r.date)})});
 const S=swims.map(r=>({date:r.date,start:r.start||'',m:num(r.distance_m),sw:num(r.avg_swolf),lane:r.lane||'unknown'})).filter(r=>r.sw).sort((a,b)=>a.date<b.date?-1:1);
 const tier=l=>l==='shared'||l==='busy'?'crowded':l==='clear'?'clear':'unknown';
 S.forEach((r,i)=>{const prior=S.slice(0,i).filter(q=>tier(q.lane)===tier(r.lane)&&Math.abs(q.m-r.m)<=100).slice(-15);if(prior.length<4)return;const m=med(prior.map(q=>q.sw)),d=r.sw-m;
  out.push({date:r.date,start:r.start,kind:'swim',perf:d<=-1?'good':d>=1?'poor':'typical',perfTxt:'SWOLF '+(d>0?'+':'')+(Math.round(d*10)/10)+' against '+prior.length+' earlier '+(tier(r.lane)==='crowded'?'shared or busy':tier(r.lane))+'-lane swims',...rec(r.date)})});
 out.forEach(o=>{o.tag=o.read==='none'||o.perf==='typical'||o.read==='typical'?'':o.read===o.perf?'agreed':'split'});
 return out.sort((a,b)=>a.date<b.date?-1:1)}});
dash.calc('sleepStats',{title:'Sleep signals',description:'Latest night against the average of the nights logged: sleep HR, HR floor and HRV.',inputs:['sleep'],fn:(sleep)=>{
 const S=sleep.map(r=>({date:r.date,hr:+r.sleep_hr_avg,floor:+r.sleep_hr_floor,hrv:+r.hrv_ms})).sort((a,b)=>a.date<b.date?-1:1);
 if(!S.length)return [];
 const m=k=>S.reduce((s,r)=>s+r[k],0)/S.length,l=S[S.length-1],r1=x=>Math.round(x*10)/10;
 return [{date:l.date,n:S.length,hr:l.hr,floor:l.floor,hrv:l.hrv,hrMean:r1(m('hr')),floorMean:r1(m('floor')),hrvMean:r1(m('hrv')),hrDelta:r1(l.hr-m('hr')),floorDelta:r1(l.floor-m('floor')),hrvDelta:r1(l.hrv-m('hrv'))}];}});
/* load: one measure for everything (heart-rate load, or your effort rating), last 7 days against the 28-day weekly average.
   Overall is every activity plus walking beyond the usual day; then the same ratio for each main activity on its own. */
dash.calc('loads',{title:'Load',description:'Last 7 days against the 28-day weekly average, overall and for each main activity.',inputs:['runs','swims','other','days'],fn:(runs,swims,other,dayRows)=>{
 const DAY=864e5,D=d=>Date.parse(d+'T00:00:00Z'),iso=t=>new Date(t).toISOString().slice(0,10),num=v=>v===''||v==null||!Number.isFinite(+v)?null:+v;
 const med=a=>{a=a.filter(v=>v!=null).sort((x,y)=>x-y);return a.length?(a.length%2?a[a.length>>1]:(a[a.length/2-1]+a[a.length/2])/2):null};
 const MX=CFG.hrMax,RS=CFG.hrRest,SM=MX-(CFG.swimHrDrop==null?10:CFG.swimHrDrop);
 const tr=(m,h,top)=>{if(!(m>0)||!(h>0))return 0;const x=Math.max(0,Math.min(1,(h-RS)/((top||MX)-RS)));return m*x*.64*Math.exp(1.92*x)};
 const R=runs.map(r=>({date:r.date,km:num(r.distance_km)||0,min:(num(r.distance_km)||0)*(num(r.pace_s_per_km)||0)/60,hr:num(r.avg_hr_bpm),cad:num(r.cadence_spm),eff:num(r.effort)}));
 const S=swims.map(r=>({date:r.date,km:(num(r.distance_m)||0)/1000,min:num(r.duration_min),hr:num(r.avg_hr_bpm),eff:num(r.effort)}));
 const O=other.map(r=>({date:r.date,type:r.type,walk:r.kind==='walk',km:num(r.distance_km),min:num(r.minutes),hr:num(r.avg_hr_bpm),eff:num(r.effort)}));
 const kv=R.filter(r=>r.eff&&r.hr&&r.min).map(r=>tr(r.min,r.hr)/(r.min*r.eff)),K=kv.length>=5?med(kv):.3;
 const hrRun=med(R.map(r=>r.hr)),hrSwim=med(S.map(r=>r.hr));   // a session with no heart rate borrows your median, so it is not counted as zero
 const L=(m,h,e,top)=>e>0&&m>0?m*e*K:tr(m,h,top);
 const ev=[];
 R.forEach(r=>ev.push({t:D(r.date),k:'run',l:L(r.min,r.hr||hrRun,r.eff),km:r.km,min:r.min}));
 S.forEach(r=>ev.push({t:D(r.date),k:'swim',l:L(r.min,r.hr||hrSwim,r.eff,SM),km:r.km,min:r.min||0}));
 O.forEach(r=>ev.push({t:D(r.date),k:r.type,l:L(r.min,r.hr||(r.walk?86:72),r.eff),km:r.km||0,min:r.min||0,walk:r.walk}));
 const OFF={},rs={};R.forEach(r=>{rs[r.date]=(rs[r.date]||0)+(r.cad||160)*r.min});dayRows.forEach(d=>{const v=num(d.steps);if(v>0)OFF[d.date]=Math.max(0,v-(rs[d.date]||0))});
 const all=ev.map(e=>e.t).concat(Object.keys(OFF).map(D));if(!all.length)return [];
 const end=Math.max(...all),first=Math.min(...all);
 const logged=t=>ev.filter(e=>e.walk&&e.t===t).reduce((a,e)=>a+e.l,0);
 const foot=t=>{const d=iso(t);if(OFF[d]==null)return logged(t);
  const b=[];for(let i=1;i<=28;i++){const v=OFF[iso(t-i*DAY)];if(v!=null)b.push(v)}return b.length>=7?tr(Math.max(0,OFF[d]-med(b))/100,86):logged(t)};
 const sum=(n,f)=>ev.filter(e=>e.t>end-n*DAY&&f(e)).reduce((a,e)=>({l:a.l+e.l,km:a.km+e.km,min:a.min+e.min,n:a.n+1}),{l:0,km:0,min:0,n:0});
 const walk=n=>{let a=0;for(let i=0;i<n;i++)a+=foot(end-i*DAY);return a};
 const full=end-first>=27*DAY,ratio=(a,b)=>full&&b>0?Math.round(a/(b/4)*100)/100:null;
 const o7=sum(7,e=>!e.walk).l+walk(7),o28=sum(28,e=>!e.walk).l+walk(28);
 const row=(k,name)=>{const a=sum(7,e=>e.k===k),b=sum(28,e=>e.k===k);return {k,name,ratio:ratio(a.l,b.l),km7:a.km,km28:b.km/4,min7:a.min,min28:b.min/4,n28:b.n}};
 return [{k:'all',name:'Overall',ratio:ratio(o7,o28),end:iso(end),full}].concat([['run','Runs'],['swim','Swims']].concat((CFG.main||[]).map(t=>[t,t])).filter(([k])=>ev.some(e=>e.k===k)).map(([k,n])=>row(k,n)))}});
dash.calc('summary',{title:'Headline numbers',description:'Load, last run and swim SWOLF as of the latest logged date.',inputs:['runs','swims'],fn:(runs,swims)=>{
 const day=864e5,D=s=>Date.UTC(+s.slice(0,4),+s.slice(5,7)-1,+s.slice(8,10));
 const med=a=>{a=a.filter(Number.isFinite).sort((x,y)=>x-y);const n=a.length;return n?(n%2?a[(n-1)/2]:(a[n/2-1]+a[n/2])/2):null};
 const r1=x=>x==null?null:Math.round(x*10)/10;
 const R=runs.map(r=>({t:D(r.date),km:+r.distance_km,pace:+r.pace_s_per_km,power:+r.avg_power_w,hr:+r.avg_hr_bpm,shoe:r.shoe||'',temp:r.temp_c===''||r.temp_c==null?null:+r.temp_c})).filter(r=>Number.isFinite(r.t));
 const S=swims.map(r=>({t:D(r.date),sw:r.avg_swolf===''?NaN:+r.avg_swolf,lane:r.lane,d:+r.distance_m})).filter(r=>Number.isFinite(r.t));
 const asof=Math.max(...R.map(r=>r.t),...S.map(r=>r.t)),lastRun=Math.max(...R.map(r=>r.t)),lr=R.find(r=>r.t===lastRun)||{};
 const mon=t=>t-((new Date(t).getUTCDay()+6)%7)*day,wk=mon(asof);
 const km=(a,b)=>R.filter(r=>r.t>=a&&r.t<b).reduce((s,r)=>s+r.km,0);
 const w7=km(asof-6*day,asof+day),w28=km(asof-27*day,asof+day)/4;
 const cut=D(CFG.cut),sum0=D(CFG.start);
 const K=S.filter(r=>r.d>=950&&r.d<=1100&&Number.isFinite(r.sw)),ls=K.find(r=>r.t===Math.max(...K.map(x=>x.t)))||{};
 const prevBest=Math.max(0,...R.filter(r=>r.t>=cut&&r.t<lastRun).map(r=>r.power));
 return [{asof:new Date(asof).toISOString().slice(0,10),lastRun:Number.isFinite(lastRun)?new Date(lastRun).toISOString().slice(0,10):'',
  lastKm:lr.km,lastPace:lr.pace,lastPower:lr.power,lastHr:lr.hr,lastShoe:lr.shoe,lastTemp:lr.temp,powerBestPrev:prevBest,
  weekKm:r1(km(wk,wk+7*day)),weekRuns:R.filter(r=>r.t>=wk&&r.t<wk+7*day).length,prevWeekKm:r1(km(wk-7*day,wk)),
  w7:r1(w7),w28:r1(w28),ratio:Math.round(w7/w28*100)/100,
  swolfLatest:ls.sw,laneLatest:ls.lane,swims28:S.filter(r=>r.t>asof-28*day).length,
  swolfBlock:r1(med(K.filter(r=>r.t>=cut).map(r=>r.sw))),swolfBefore:r1(med(K.filter(r=>r.t<cut&&r.t>=sum0).map(r=>r.sw)))}];}});


(()=>{const o=d3.selection.prototype.on;d3.selection.prototype.on=function(n,f,c){return o.call(this,(n==='mousemove'&&f)?'mousemove click.tip':n,f,c)}})();
window.rt={
 sum:()=>{const g=dash.data('summary');return g.status==='ok'&&g.data&&g.data[0]?g.data[0]:null},
 pace:s=>{if(!Number.isFinite(s))return '—';s=Math.round(s);return Math.floor(s/60)+':'+String(s%60).padStart(2,'0')},
 tip:el=>{const t=document.createElement('div');t.className='tip';t.hidden=true;el.appendChild(t);el.addEventListener('pointerdown',()=>{t.hidden=true},true);
  return {show:(ev,txt)=>{const r=el.getBoundingClientRect();t.textContent=txt;t.hidden=false;t.style.left=Math.min(Math.max(ev.clientX-r.left+10,4),Math.max(4,r.width-t.offsetWidth-4))+'px';t.style.top=Math.max(ev.clientY-r.top-36,0)+'px'},hide:()=>{t.hidden=true}}},
 laneBand:(seq,lane)=>{const C={C:'#d9473b',S:'#3b82f6',B:'#1e3a8a'};const parts=(seq||'').split(',').map(x=>({k:x.charAt(0),n:+x.slice(1)})).filter(p=>C[p.k]&&p.n>0);if(!parts.length)return lane==='clear'?C.C:lane==='shared'?C.S:lane==='busy'?C.B:'#64748b';if(parts.length===1)return C[parts[0].k];const tot=parts.reduce((a,p)=>a+p.n,0);let acc=0;const st=[];parts.forEach((p,i)=>{const a=acc/tot*100;acc+=p.n;const b=acc/tot*100;const ia=i===0?0:a+4,ib=i===parts.length-1?100:b-4;st.push(C[p.k]+' '+ia.toFixed(1)+'%',C[p.k]+' '+ib.toFixed(1)+'%')});return 'linear-gradient(to bottom,'+st.join(',')+')'},
base:(el,h,label)=>{const W=Math.max(300,el.clientWidth||600);const svg=d3.create('svg').attr('viewBox','0 0 '+W+' '+h).attr('width',W).attr('height',h).attr('role','img').attr('aria-label',label);return {W:W,svg:svg}},
 grid:(svg,y,ticks,W,m,fmt)=>{y.ticks(ticks).forEach(v=>{svg.append('line').attr('x1',m.l).attr('x2',W-m.r).attr('y1',y(v)).attr('y2',y(v)).style('stroke','var(--cds-chart-grid)');svg.append('text').attr('x',m.l-6).attr('y',y(v)+4).attr('text-anchor','end').style('fill','var(--cds-text-secondary)').style('font-size','12px').text(fmt?fmt(v):v)})},
 md:s=>d3.utcFormat('%b %-d')(new Date(s+'T00:00:00Z')),
 shoes:CFG.shoeColors,
 shoeCol:s=>window.rt.shoes[s]||'#9ca3af',
 wx:d3.scaleLinear().domain([-12,0,10,20]).range(['#1e40af','#93c5fd','#fbbf24','#f97316']).clamp(true),
 wxCol:t=>t==null?'transparent':window.rt.wx(t),
 hexp:(cx,cy,r)=>{let d='';for(let i=0;i<6;i++){const a=(-90+60*i)*Math.PI/180;d+=(i?'L':'M')+(cx+r*Math.cos(a)).toFixed(1)+' '+(cy+r*Math.sin(a)).toFixed(1)}return d+'Z'},
 rank:d3.scaleLinear().domain([0,.5,1]).range(['#14275c','#5a7fb8','#16a85a']).clamp(true),
 mmss:m=>{let a=Math.floor(m),b=Math.round((m-a)*60);if(b===60){a++;b=0}return a+':'+String(b).padStart(2,'0')},
 sig:(v,u)=>(v>0?'+':'')+v+(u||''),
 win:'w12',_re:{},
 wins:[['w6','Last 6 weeks'],['w12','Last 12 weeks'],['w24','Last 24 weeks'],['all','All data']].concat(CFG.blocks.map(b=>[b.id,b.name])),
 nowin:new Set(['summary','recent','peakRank','sleepStats','leadStats','tempStats','swimRank','peakStats','strokeText','sleep','runs','swims','peaks']),
 range:()=>{if(rt.win==='all')return null;const s=rt.sum();if(!s)return null;const day=864e5,D=x=>Date.parse(x+'T00:00:00Z'),iso=t=>new Date(t).toISOString().slice(0,10),a=s.asof,n={w6:41,w12:83,w24:167}[rt.win];
  if(n!=null)return {from:iso(D(a)-n*day),to:a};
  const bl=CFG.blocks.find(x=>x.id===rt.win);return bl?{from:bl.from,to:bl.to||a}:null},
 W:(rows,key)=>{const r=rt.range();if(!r)return rows;const k=key||'date',day=864e5;return rows.filter(x=>{const d=x[k];if(!d)return true;const e=k==='week'?new Date(Date.parse(d+'T00:00:00Z')+6*day).toISOString().slice(0,10):d;return e>=r.from&&d<=r.to})},
 fit:(rows,k)=>{const n=rows.length;if(n<3)return null;const mx=d3.mean(rows,r=>r.temp),my=d3.mean(rows,r=>r[k]);let sxy=0,sxx=0,syy=0;rows.forEach(r=>{sxy+=(r.temp-mx)*(r[k]-my);sxx+=(r.temp-mx)**2;syy+=(r[k]-my)**2});if(!sxx||!syy)return null;const b=sxy/sxx;return {a:my-b*mx,b:b,r:sxy/Math.sqrt(sxx*syy)}},
 ps:()=>{const a=dash.data('peakRuns'),b=dash.data('swimPeakRows');if(a.status!=='ok'||b.status!=='ok'||!a.data||!b.data)return null;
  const o=window.pstats(rt.W(a.data),rt.W(b.data))[0];if(!o)return null;
  const old=['pwOld','pcOld','lwOld','gwOld','lpOld','gpOld'],val=['lwAll','lwRec','lwOld','gwAll','gwRec','gwOld','lpAll','lpRec','lpOld','gpAll','gpRec','gpOld'],RK=['pwAll','pwRec','pwOld','apAll','gapPct','pcAll','pcRec','pcOld'].concat(val),SK=['bsAll','bsRec','wsAll','wsRec','flAll','flRec','slAll','slRec','sgAll','sgRec','lgAll','lgRec'];
  if(o.nRuns<3)RK.forEach(k=>o[k]='—');if(o.nRuns<=5)old.forEach(k=>o[k]='—');if(o.nValley<3)val.forEach(k=>o[k]='—');if(o.nBest<3||o.nSw<3)SK.forEach(k=>o[k]='—');
  Object.keys(o).forEach(k=>{if(o[k]==null||Number.isNaN(o[k]))o[k]='—'});return o}
};
(()=>{try{const od=dash.draw,ids=new Set(['winbar','extra','agree','sesskey','sessions','tapestry','weekly','eff','pw','ew','pwtxt','five','swim','lead','pkpow','pkpace','pkswolf','pklap','gpow','gpace','gswolf','glap','gthr','gths','gaptiles','peaktxt','peaktiles','stime','scount']);
 dash.draw=function(id,fn){return ids.has(id)?od.call(dash,id,el=>{rt._re[id]=()=>fn(el);fn(el)}):od.call(dash,id,fn)}}catch(e){}})();
/* main activities beyond runs and swims (Settings, Main activities) */
/* the same session in two tables: date, and start time whenever both have one (two swims in a day are two sessions) */
rt.same=(q,r)=>q.date===r.date&&(!q.start||!r.start||q.start===r.start);
rt.key=r=>r.date+'|'+(r.start||'');
rt.agreeLine=r=>{const g=dash.data('agree');if(g.status!=='ok'||!g.data)return null;const a=g.data.find(q=>rt.same(q,r)&&q.kind===r.kind);if(!a||a.read==='none')return null;
 return 'Session '+a.perf+(a.tag==='agreed'?', and the night called it':a.tag==='split'?', and the night did not call it':'')};
/* the night before a date, in words: read against the 28 nights before it where the agreement calc has it, else the raw numbers */
rt.nightLine=(date)=>{const N=dash.data('nights');if(N.status!=='ok'||!N.data)return null;const n=readNight(N.data,date);if(!n)return null;
 const u=v=>v!=null?' (usual '+Math.round(v)+')':'';
 return {read:n.read,txt:'Night before: '+(n.read==='none'?'':(n.mixed?'mixed, HRV and sleep HR point opposite ways':n.read==='good'?'better than usual':n.read==='poor'?'below usual':'about usual')+' · ')+'HRV '+(n.hrv!=null?Math.round(n.hrv)+' ms':'–')+u(n.mv)+', sleep HR '+(n.hr!=null?Math.round(n.hr)+' bpm':'–')+u(n.mh)}};
/* share of a run whose heart rate was set aside because it followed the step rate; exact from newer imports, else from the excluded minutes */
rt.lockPct=s=>{const R=dash.data('runs'),r=R.status==='ok'&&R.data?R.data.find(q=>rt.same(q,s)):null;if(!r)return null;
 if(r.lock_pct!==''&&r.lock_pct!=null&&Number.isFinite(+r.lock_pct))return {pct:+r.lock_pct,exact:true};
 const P=dash.data('peaks'),p=P.status==='ok'&&P.data?P.data.find(q=>rt.same(q,s)):null;if(!p)return null;if(!p.hr_excl)return {pct:0,exact:false};
 const m=String(p.hr_excl).split(' ').filter(Boolean).reduce((t,x)=>{const [a,b]=x.split('-').map(Number);return t+Math.max(0,b-a)},0),dur=(+r.distance_km)*(+r.pace_s_per_km)/60;
 return dur>0?{pct:Math.min(100,Math.round(m/dur*1000)/10),exact:false}:null};
rt.thirdsLine=r=>{const j=a=>a.every(v=>v!=null)?a.join(' → '):null;
 if(r.kind==='run'){const g=dash.data('peakRuns');if(g.status!=='ok'||!g.data)return null;const p=g.data.find(q=>rt.same(q,r));if(!p)return null;const w=j(p.pw),h=j(p.hr),x=p.hrx?'\nHR left out '+p.hrx.split(' ').map(s=>s.replace('-','–')+' min').join(', ')+' (it followed the step rate)':'';const hd=p.hold!=null?'\nMiddle 80%: watts per beat '+(p.hold>0?'+':'')+p.hold+'%'+(p.drift!=null?', HR '+(p.drift>0?'+':'')+p.drift+' bpm':''):'';return w?'Thirds '+w+' W'+(h?'\nThirds HR '+h:'')+hd+x:((hd+x).slice(1)||null)}
 if(r.kind==='swim'){const g=dash.data('swimPeakRows');if(g.status!=='ok'||!g.data)return null;const p=g.data.find(q=>rt.same(q,r));if(!p||!p.sw)return null;const w=j(p.sw),c=j(p.sc);return w?'Thirds SWOLF '+w+(c?'\nThirds strokes '+c:''):null}
 return null};
rt.exSlug=t=>'x-'+String(t).toLowerCase().replace(/[^a-z0-9]+/g,'-');
rt.exName=t=>/(ing|s|yoga|pilates|tai chi)$/i.test(t)?t:t+'s';
rt.exRows=()=>{const g=dash.data('other');if(g.status!=='ok'||!g.data)return [];const m=new Set(CFG.main||[]);return g.data.filter(r=>m.has(r.type)).map(r=>({date:r.date,type:r.type,slug:rt.exSlug(r.type),min:+r.minutes||0,km:r.distance_km===''||r.distance_km==null?null:+r.distance_km,hr:r.avg_hr_bpm===''||r.avg_hr_bpm==null?null:+r.avg_hr_bpm}))};
rt.exTypes=()=>{const have=new Set(rt.exRows().map(r=>r.type));return (CFG.main||[]).filter(t=>have.has(t))};
rt.dur=m=>{m=Math.round(m);return m>=60?Math.floor(m/60)+' h '+String(m%60).padStart(2,'0')+' min':m+' min'};
rt.exLine=r=>[r.km>0?r.km+' km':null,rt.dur(r.min),r._p||(r.km>0.3&&r.min>0?rt.pace(r.min*60/r.km)+' /km':null),r.hr>0?'HR '+r.hr:null].filter(Boolean).join(' · ');
rt.exCard=r=>{const c=mk('div','sess'),band=mk('div','band'),top=mk('div','top');band.style.background='var(--haze, #d6a24a)';c.append(band,mk('div','wx'),top);
 top.append(mk('div','k',rt.md(r.date)+' · '+r.type),mk('div','v',r.km>0?r.km+' km':rt.dur(r.min)),mk('div','m',rt.exLine(Object.assign({},r,{km:r.km>0?null:r.km,_p:r.km>0&&r.min>0?rt.pace(r.min*60/r.km)+' /km':null}))));c._d=r.date;return c};
rt.stretchWeeks=()=>{let v=6;try{const s=localStorage.getItem('compound-stretch');if(s!=null&&s!=='')v=+s}catch(e){}return Number.isFinite(v)?Math.max(0,Math.min(12,v)):6};
rt.peakFill=()=>{let v='0';try{v=localStorage.getItem('compound-peakfill')||'0'}catch(e){}return v==='1'?'band':v==='2'?'mid':'pts'};
rt.redrawPeaks=()=>['pkpow','pkpace','pkswolf','pklap','gthr','gths'].forEach(k=>{try{if(rt._re[k])rt._re[k]()}catch(e){}});
dash.draw('winbar',el=>{const s=rt.sum();if(!s){el.textContent='—';return}
 const f=document.createDocumentFragment();
 rt.wins.forEach(w=>{const b=document.createElement('button');b.className=w[0]===rt.win?'on':'';b.textContent=w[1];b.type='button';b.setAttribute('aria-pressed',w[0]===rt.win?'true':'false');b.addEventListener('click',()=>{rt.win=w[0];Object.keys(rt._re).forEach(k=>{try{rt._re[k]()}catch(e){}})});f.append(b)});
 const r=rt.range();const cp=document.createElement('span');cp.className='cap';cp.textContent=((r?'Showing '+rt.md(r.from)+' to '+rt.md(r.to)+'. ':'Showing everything logged. ')+'Charts, averages and the hexagons follow the window. Ranks and class medians stay whole-log.');f.append(cp);
 el.replaceChildren(f)});
dash.draw('sportbar',el=>{const root=el.closest('.rt'),st=rt.mo=rt.mo||{focus:'mix',sel:null,op:100,k:1};rt.sport=rt.sport||'both';
 const ex=rt.exTypes(),css=document.getElementById('sport-css')||document.head.appendChild(Object.assign(document.createElement('style'),{id:'sport-css'}));
 if(rt.sport!=='both'&&rt.sport!=='run'&&rt.sport!=='swim'&&!ex.some(t=>rt.exSlug(t)===rt.sport))rt.sport='both';
 /* a sport with no data at all is left out everywhere: no button, no empty tiles */
 const has=k=>{const g=dash.data(k);return g.status==='ok'&&g.data&&g.data.length>0},noRun=!has('runs'),noSwim=!has('swims');
 if((rt.sport==='run'&&noRun)||(rt.sport==='swim'&&noSwim))rt.sport='both';
 const gone=(noRun?'.rt [data-sport-only="run"]{display:none}':'')+(noSwim?'.rt [data-sport-only="swim"]{display:none}':'');
 const paint=()=>{if(root)root.setAttribute('data-sport',rt.sport);css.textContent=gone+(rt.sport==='both'?'':'.rt [data-sport-only]:not([data-sport-only="'+rt.sport+'"]){display:none}'+(rt.sport==='run'||rt.sport==='swim'?' #sec-extra{display:none}':' #sec-peaks,#sec-gap,#sec-leadin,#sec-insights{display:none}'));['sessions','tapestry'].forEach(k=>{try{if(rt._re[k])rt._re[k]()}catch(e){}})};
 const grp=(label,items,get,set)=>{const w=document.createElement('div');w.className='sp-g';const l=document.createElement('span');l.className='sp-l';l.textContent=label;w.append(l);
  const bs=items.map(it=>{const b=document.createElement('button');b.type='button';b.textContent=it[1];b.title=it[2];b.setAttribute('aria-pressed',get()===it[0]);b.onclick=()=>{set(it[0]);bs.forEach((x,i)=>x.setAttribute('aria-pressed',get()===items[i][0]));paint()};return b});w.append(...bs);return w};
 el.replaceChildren(grp('Sport',[['both',ex.length?'All sports':'Both',ex.length?'Every main activity':'Runs and swims'],['run','Runs','Run sections only'],['swim','Swims','Swim sections only']].filter(x=>!(x[0]==='run'&&noRun)&&!(x[0]==='swim'&&noSwim)).concat(ex.map(t=>[rt.exSlug(t),rt.exName(t),t+' sections only'])),()=>rt.sport,v=>{rt.sport=v}),grp('Mosaic also shows',[['main','Main','Runs and swims only'],['mix','Mix','Adds yoga, rolling and strength'],['all','All','Adds walking']],()=>st.focus,v=>{st.focus=v}));paint()});
const need=(el,...ids)=>{const ok=ids.every(i=>{const g=dash.data(i);return g.status==='ok'&&g.data&&g.data.length&&(rt.nowin.has(i)||rt.W(g.data,i==='weekly'?'week':'date').length)})&&window.rt.sum();if(!ok)el.textContent=(dash.data(ids[0]).status==='ok'&&dash.data(ids[0]).data&&dash.data(ids[0]).data.length)?'Nothing in this window.':'—';return ok};
const mk=(tag,cls,txt)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(txt!=null)e.textContent=txt;return e};

dash.draw('lede',el=>{const s=rt.sum();if(!s){el.textContent='—';return}
 const sp=(sport,txt)=>{const x=mk('span',null,txt);x.setAttribute('data-sport-only',sport);return x};
 el.replaceChildren(sp('run','Week so far: '+s.weekKm+' km in '+s.weekRuns+' runs, against '+s.prevWeekKm+' km last week. '),sp('swim','Latest swim SWOLF is '+s.swolfLatest+' ('+(s.laneLatest==='shared'?'shared lane, 2 swimmers':s.laneLatest==='busy'?'busy lane, 3+ swimmers':s.laneLatest==='clear'?'clear lane':'lane not recorded')+').'))});
dash.draw('a1',el=>{const s=rt.sum();el.textContent=s?s.lastPower:'—'});
dash.draw('a1s',el=>{const s=rt.sum();el.textContent=s?rt.pace(s.lastPace)+' /km · '+s.lastKm+' km · HR '+s.lastHr+(s.lastTemp!=null?' · '+s.lastTemp+' °C':'')+(s.lastShoe?' · '+s.lastShoe:''):'—'});
dash.draw('loads',el=>{const g=dash.data('loads'),L=g.status==='ok'?g.data:null;if(!L||!L.length){el.textContent='—';return}
 const a=L[0],big=mk('div','big',a.ratio==null?'–':a.ratio.toFixed(2));big.append(' ',mk('span','unit','× overall'));
 const box=mk('div','loads');L.slice(1).forEach(r=>{const d=mk('div'),km=r.km28>0,f=v=>km?(v>=10?Math.round(v):Math.round(v*10)/10)+' km':Math.round(v)+' min';
  d.append(mk('span',null,r.name),mk('b',null,r.ratio==null?'–':r.ratio.toFixed(2)+'×'),mk('span','n',r.n28?f(km?r.km7:r.min7).replace(/ (km|min)$/,'')+' against '+f(km?r.km28:r.min28)+' a week':'none in 28 days'));box.append(d)});
 el.replaceChildren(big,box);if(!a.full)el.append(mk('div','sub','Needs 28 days of data for a comparison.'))});
dash.draw('a3',el=>{const s=rt.sum();el.textContent=s?s.swolfLatest:'—'});
dash.draw('a3s',el=>{const s=rt.sum();el.textContent=s?'block median '+s.swolfBlock+(s.swolfBefore!=null?' · before '+s.swolfBefore:'')+(s.laneLatest==='shared'||s.laneLatest==='busy'?' · '+s.laneLatest+' lane, comparison suspended':''):'—'});
dash.draw('foot',el=>{const s=rt.sum();el.textContent=s?'Data through '+rt.md(s.asof)+(s.lastRun?' (latest run '+rt.md(s.lastRun)+')':'')+'. Built from the run, swim and sleep logs; notes are not included.':'—'});

dash.draw('sesskey',el=>{const g=dash.data('recent');if(g.status!=='ok'||!g.data){el.textContent='';return}
 const sw=(bg,txt,tall)=>{const w=mk('span','sk-i'),b=mk('span','sk-sw'+(tall?' tall':''));b.style.background=bg;w.append(b,mk('span',null,txt));return w};
 const row=(lab,...items)=>{const r=mk('div','sk-row');r.append(mk('span','sk-l',lab),...items);return r};
 const shoes=Array.from(new Set(g.data.filter(r=>r.kind==='run').map(r=>r.shoe||'')));
 const rs=row('Left edge, runs: shoe',...shoes.map(sh=>sw(rt.shoeCol(sh),sh||'not recorded',true)));rs.setAttribute('data-sport-only','run');
 const ss=row('Left edge, swims: lane',sw(rt.laneBand('C40','clear'),'clear',true),sw(rt.laneBand('S40','shared'),'shared (2 swimmers)',true),sw(rt.laneBand('B40','busy'),'busy (3+)',true),sw(rt.laneBand('','')||'#64748b','not recorded',true),mk('span','sk-n','two colours: the lane changed partway; top is the first length, bottom the last'));ss.setAttribute('data-sport-only','swim');
 const grad='linear-gradient(90deg,'+[-25,-15,-5,5,15,25].map(t=>rt.wxCol(t)).join(',')+')';
 const tr=row('Top strip: temperature',sw(grad,'−25 °C to +25 °C'),mk('span','sk-n','dashed: the watch saved none; open the card, then Shoe and notes, to add it'));
 const rk=row('Right tiles: rank against your runs of the same distance',sw(rt.rank(.9),'top'),sw(rt.rank(.1),'bottom'),sw('var(--color-border-line)','no rank yet'),sw('#f5c518','yellow edge: top 20%'));rk.setAttribute('data-sport-only','run');
 const sl=row('Sleep',mk('span','sk-n','predictive: the night before and the session were both good or both poor; not predictive: they went opposite ways; no call: one of them was about usual. Tap a card for the numbers.'));
 el.replaceChildren(rs,ss,tr,rk,sl)});
dash.draw('sessions',el=>{const g=dash.data('recent');if(g.status!=='ok'||!g.data||!g.data.length){el.textContent='—';return}
 const _rs=g.data.filter(r=>!rt.sport||rt.sport==='both'||r.kind===rt.sport).map(r=>{const c=mk('div','sess'),band=mk('div','band'),wx=mk('div','wx');
  band.style.background=r.kind==='run'?rt.shoeCol(r.shoe):rt.laneBand(r.seq,r.lane);wx.style.background=rt.wxCol(r.temp);if(r.kind==='run'&&r.temp==null)wx.classList.add('none');band.title=r.kind==='run'?'Shoe: '+(r.shoe?r.shoe+(r.likely?' (likely: from your rotation or cold rule)':''):'not recorded'):'Lane: '+(r.lane||'not recorded');wx.title=r.temp!=null?r.temp+' °C':'temperature not recorded';
  const top=mk('div','top');c.append(band,wx,top);top.append(mk('div','k',rt.md(r.date)+' · '+(r.kind==='run'?'Run':'Swim')));
  if(r.kind==='run'){top.append(mk('div','v',rt.pace(r.pace)+' /km'),mk('div','m',r.km+' km · '+r.power+' W · HR '+r.hr+(r.temp!=null?' · '+r.temp+' °C':' · no temperature')),mk('div','m',r.shoe?r.shoe+(r.likely?' (likely)':''):'shoe not recorded'))}
  else{top.append(mk('div','v',(r.swolf!=null?'SWOLF '+r.swolf:'SWOLF n/a')),mk('div','m',rt.mmss(r.dur)+' · '+(r.km*1000)+' m · HR '+r.hr),mk('div','m',(r.breast!=null?r.breast+' breast · '+r.free+' free':'mix not recorded')+' · '+(r.lane==='shared'?'shared lane (2 swimmers)':r.lane==='busy'?'busy lane (3+ swimmers)':r.lane==='clear'?(r.clear!=null&&r.clear<100?'clear lane, '+r.clear+'% of lengths clear (rest shared)':'clear lane'):'lane not recorded')))}
  const chips=mk('div','chips');
  const dets=[];let cnote='';const chip=(lab,p,txt,val,why)=>{const hi=p!=null&&p>=.8,lo=p!=null&&p<=.2,pk=p!=null&&p>=.8,x=mk('div',pk?'chip pk':'chip');
   x.style.background=p==null?'var(--color-border-line)':rt.rank(p);x.style.color=p==null?'var(--color-fg-muted)':'#fff';
   x.append(mk('span','cl',lab),mk('span','cv',txt));dets.push({lab:lab,val:val,txt:txt,pk:pk,cls:hi?'hi':lo?'lo':'',why:why||''});return x};
  const rk=p=>p==null?'no class rank':p>=.5?'top '+Math.max(1,Math.round((1-p)*100))+'%':'bottom '+Math.max(1,Math.round(p*100))+'%';
  const tg=dash.data('tapestry'),sg=dash.data('swimRank');
  const ri=tg.status==='ok'&&tg.data?tg.data.findIndex(x=>rt.same(x,r)):-1;
  const pv=(k,t)=>tg.status==='ok'&&tg.data&&t?tg.data.filter(x=>x.cls===t.cls&&x.date<t.date).slice(-4).map(x=>x[k]):[];
  const why=(p,prev)=>{if(p==null||prev.length<2)return '';const hi=p>=.8,lo=p<=.2;if(!hi&&!lo)return '';const side=prev.filter(q=>q!=null&&(hi?q>=.65:q<=.35)).length,w=hi?'high':'low';
   return side>=2?'Part of a trend: '+side+' of the previous '+prev.length+' also ranked '+w+' on this.':'Outlier: only '+side+' of the previous '+prev.length+' ranked '+w+' on this, so it stands apart from recent form.'};
  if(r.kind==='run'&&tg.status==='ok'&&tg.data){const t=tg.data.find(x=>rt.same(x,r));if(t)cnote=t.clsN<5?'Only '+t.clsN+' runs in the '+t.cls+' class, so no rank yet.':'Ranked within the '+t.cls+' class ('+t.clsN+' runs in your log).';
   if(t)chips.append(chip('Power',t.pPower,rk(t.pPower),'Power '+t.power+' W',why(t.pPower,pv('pPower',t))),chip('Pace',t.pPace,rk(t.pPace),'Pace '+rt.pace(t.pace)+' /km',why(t.pPace,pv('pPace',t))),chip('Cadence',t.pCad,rk(t.pCad),'Cadence '+t.cad+' spm',why(t.pCad,pv('pCad',t))),chip('W/bpm',t.pEff,rk(t.pEff),'Watts per bpm '+(r.hr>0?(r.power/r.hr).toFixed(2):'n/a'),why(t.pEff,pv('pEff',t))));
   const pg=dash.data('peakRank'),pr=pg.status==='ok'&&pg.data?pg.data.find(x=>rt.same(x,r)):null;
   if(pr){const bm=q=>Math.max(q.pPow==null?-1:q.pPow,q.pPace==null?-1:q.pPace),bp=bm(pr)<0?null:bm(pr),prev=pg.data.filter(x=>x.date<pr.date).slice(-4).map(bm);
    chips.append(chip('Best min',bp,pr.p60+' W','Best minute '+pr.p60+' W ('+rt.sig(pr.gapW,'%')+' on the run average) at '+rt.pace(pr.pace60)+' /km ('+pr.gapPace+' s/km faster than the run average). Power '+rk(pr.pPow)+' and pace '+rk(pr.pPace)+' among '+pr.n+' runs with second-by-second data.',why(bp,prev)))}}
  if(r.kind==='swim'&&sg.status==='ok'&&sg.data){const s2=sg.data.find(x=>rt.same(x,r));if(s2){
   const pr=k=>sg.data.filter(x=>x.bucket===s2.bucket&&x.mix===s2.mix&&x.date<s2.date&&x.lane!=='shared'&&x.lane!=='busy'&&x[k]!=null).slice(-4).map(x=>x[k]);
   const sh=s2.lane==='shared'||s2.lane==='busy',rkx=p=>sh?'shared lane':rk(p),pace=(s2.time/(s2.dist/100)).toFixed(2);
   cnote=s2.mix==='mix unknown'?'Stroke mix not recorded, so no rank.':sh?'Shared lane, so not ranked.':s2.n<5?'Only '+s2.n+' clear-lane '+s2.bucket+' m swims that were '+s2.mix+', so no rank yet.':'Ranked against '+s2.n+' clear-lane '+s2.bucket+' m swims that were '+s2.mix+'.';
   chips.append(chip('SWOLF',sh?null:s2.pSwolf,rkx(s2.pSwolf),'SWOLF '+s2.swolf,sh?'':why(s2.pSwolf,pr('pSwolf'))),
    chip('Time',sh?null:s2.pTime,rkx(s2.pTime),'Total time '+rt.mmss(s2.time)+' ('+pace+' min per 100 m)',sh?'':why(s2.pTime,pr('pTime'))),
    chip('Mix',null,s2.breast==null?'not recorded':s2.breast+' B · '+s2.free+' F','Stroke mix '+(s2.breast==null?'not recorded':s2.breast+' breaststroke, '+s2.free+' freestyle lengths ('+Math.round(100*s2.free/(s2.breast+s2.free))+'% free)'),''))}}
  if(chips.childNodes.length){const nc=chips.childNodes.length;chips.childNodes.forEach((x,i)=>{x.style.setProperty('--a',(14*(1-i/nc)).toFixed(1)+'px');x.style.setProperty('--b',(14*(1-(i+1)/nc)).toFixed(1)+'px')});c.append(chips);
   const det=mk('div','det');
   dets.forEach(d=>{const row=mk('div','row');row.append(mk('span',null,(d.pk?'Peak · ':'')+d.val),mk('b',d.cls,d.txt));det.append(row);if(d.why)det.append(mk('div','m',d.why))});
   det.append(mk('div','m',cnote));
   c.append(det)}
  /* card face: two short lines at most. Everything behind them opens with the card. */
  {const full=[],num=v=>v===''||v==null||!Number.isFinite(+v)?null:+v;
   const nl=rt.nightLine(r.date),G=dash.data('agree'),A=G.status==='ok'&&G.data?G.data.find(q=>rt.same(q,r)&&q.kind===r.kind):null;
   const RW=dash.data(r.kind==='run'?'runs':'swims'),raw=RW.status==='ok'&&RW.data?RW.data.find(q=>rt.same(q,r)):null,e=raw?num(raw.effort):null;
   const face=[];if(nl)face.push('Sleep: '+(A&&A.tag==='agreed'?'predictive':A&&A.tag==='split'?'not predictive':'no call'));if(e)face.push('Effort '+e);
   if(face.length)top.append(mk('div','m brief'+(nl?' n-'+nl.read:''),face.join(' · ')));
   const lk=r.kind==='run'?rt.lockPct(r):null;
   if(lk&&lk.pct>=1){top.append(mk('div','m lockflag','Cadence lock '+(lk.exact?'':'~')+lk.pct+'%'));full.push('Heart rate followed the step rate for '+(lk.exact?'':'about ')+lk.pct+'% of the run. That part is left out of the heart-rate figures.')}
   if(nl)full.unshift(nl.txt+'.');
   const ag=rt.agreeLine(r);if(ag)full.push(ag+'.');else if(nl)full.push('Sleep made no call: there is not enough history to compare the night and the session.');
   if(A&&!A.tag&&ag)full.push('Sleep made no call: '+(A.read==='typical'?(A.perf==='typical'?'the night and the session were both close to usual overall.':'the night gave no clear signal either way.'):'the session was about usual.'));
   if(e)full.push('Effort '+e+' of 10, '+(e<=3?'easy':e<=6?'moderate':e<=8?'hard':'all out')+'.');
   const th=rt.thirdsLine(r);if(th)full.push(th);
   let det=c.querySelector('.det');if(!det){det=mk('div','det');c.append(det)}
   const box=mk('div','det-notes');full.forEach(t=>box.append(mk('div','m th',t)));
   if(window.COMPOUND_MINE&&window.CompoundNotes){const nb=mk('button','sess-note',r.kind==='run'?'Shoe and notes':'Lane and notes');nb.type='button';nb.addEventListener('click',ev=>{ev.stopPropagation();CompoundNotes.open({date:r.date,kind:r.kind,start:r.start})});box.append(nb)}
   det.prepend(box);
   c.tabIndex=0;c.setAttribute('role','button');c.setAttribute('aria-expanded','false');
   const tog=()=>{const o=c.classList.toggle('open');c.setAttribute('aria-expanded',o?'true':'false')};
   c.addEventListener('click',tog);c.addEventListener('keydown',ev=>{if(ev.target===c&&(ev.key==='Enter'||ev.key===' ')){ev.preventDefault();tog()}})}
  c._d=r.date;return c});
 const xs=rt.exRows().filter(r=>rt.sport==='both'||r.slug===rt.sport).sort((a,b)=>a.date<b.date?1:-1).slice(0,6).map(rt.exCard);
 const all=_rs.concat(xs).sort((a,b)=>a._d<b._d?1:a._d>b._d?-1:0).slice(0,Math.max(6,_rs.length));
 el.replaceChildren(...all)});

dash.draw('insights',el=>{const s=rt.sum();if(!s){el.textContent='—';return}
 const h=(k,n,t)=>{const c=mk('div','hex');const sport=k==='Swim'?'swim':(k==='Power'||k==='Load')?'run':null;if(sport)c.setAttribute('data-sport-only',sport);c.append(mk('div','k',k),mk('div','n',n),mk('div','t',t));return c};
 const pw=s.lastPower>s.powerBestPrev;
 el.replaceChildren(
  h('Power',s.lastPower+' W',pw?'Highest average power of the current block. The previous best was '+s.powerBestPrev+' W.':'Block best before this run was '+s.powerBestPrev+' W.'),
  s.laneLatest==='shared'||s.laneLatest==='busy'?h('Swim','SWOLF '+s.swolfLatest,(s.laneLatest==='busy'?'Busy lane':'Shared lane')+', so not ranked against clear-lane swims. Block median is '+s.swolfBlock+'.'):h('Swim','SWOLF '+s.swolfLatest,'Block median is '+s.swolfBlock+' and the median before the block was '+s.swolfBefore+'.'))});

dash.draw('agree',el=>{const g=dash.data('agree');if(g.status!=='ok'||!g.data){el.textContent='—';return}
 const tile=(lab,big,unit,sub)=>{const t=mk('div','tile'),b=mk('div','big',big);if(unit)b.append(' ',mk('span','unit',unit));t.append(mk('div','lab',lab),b,mk('div','sub',sub));return t};
 const W=rt.W(g.data),out=[];
 [['run','Runs'],['swim','Swims']].forEach(([k,name])=>{const T=W.filter(r=>r.kind===k&&r.tag);if(!W.some(r=>r.kind===k))return;const ag=T.filter(r=>r.tag==='agreed').length;
  const t=tile(name+': did the night call it?',T.length?ag+' of '+T.length:'–','',T.length?(ag/T.length>=.7?'Mostly agreed: your overnight numbers have been a fair guide to the next session.':ag/T.length<=.5?'No better than a coin toss so far: the night before has not told you much about the session.':'Mixed: the night before has been a rough guide at best.')+' Sessions where either side was typical are left out ('+(W.filter(r=>r.kind===k).length-T.length)+').':'No session yet where both the night and the session stood out.');
  /* the latest session of this kind, counted or not, and the last ten that counted */
  const A=W.filter(r=>r.kind===k),L=A[A.length-1],word={good:'good',poor:'poor',typical:'typical',none:'no reading'};
  if(L)t.append(mk('div','sub','Latest, '+rt.md(L.date)+': night '+word[L.read]+', session '+word[L.perf]+(L.tag?' ('+L.tag+')':' (not counted: one side was typical or missing)')+'.'));
  if(T.length>10){const R10=T.slice(-10),a10=R10.filter(r=>r.tag==='agreed').length;t.append(mk('div','sub','Last 10 counted: '+a10+' of 10 agreed.'))}
  t.setAttribute('data-sport-only',k);out.push(t)});
 el.replaceChildren(...out)});
dash.draw('ready',el=>{const g=dash.data('sleepStats');if(g.status!=='ok'||!g.data||!g.data[0]){el.textContent='—';return}const s=g.data[0];
 const h=(k,n,t,good)=>{const c=mk('div','hex');if(k==='Load')c.setAttribute('data-sport-only','run');c.append(mk('div','k',k),mk('div','n',n),mk('div','t',t));c.firstChild.style.color=good===true?'var(--good)':good===false?'var(--low)':'';return c};
 el.replaceChildren(
  h('Sleep HR, night to '+rt.md(s.date),s.hr+' bpm',rt.sig(s.hrDelta,' bpm')+' against the '+s.n+'-night average of '+s.hrMean+'. Floor '+s.floor+' (average '+s.floorMean+').',s.hrDelta<=0),
  h('HRV',s.hrv+' ms',rt.sig(s.hrvDelta,' ms')+' against the '+s.n+'-night average of '+s.hrvMean+'.',s.hrvDelta>=0))});

dash.draw('tapestry',el=>{
 const S=dash.data('tapestry'),SW=dash.data('swims'),OT=dash.data('other'),NI=dash.data('nights'),sm=rt.sum();
 if([S,SW,OT,NI].some(g=>g.status!=='ok'||!g.data)||!sm){el.textContent='—';return}
 const st=rt.mo=rt.mo||{focus:'mix',sel:null,op:100,k:1},SP=rt.sport||'both';
 const MONTH=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'],DOW=['Mon','Tue','Wed','Thu','Fri','Sat','Sun'];
 const DAY=864e5,D=s=>Date.parse(s+'T12:00:00Z'),iso=t=>new Date(t).toISOString().slice(0,10),dow=t=>(new Date(t).getUTCDay()+6)%7;
 const rg=rt.range(),first=rg?rg.from:S.data[0].date,last=rg?rg.to:sm.asof;
 const t0=D(first)-dow(D(first))*DAY,t1=D(last);
 const by=(rows,f)=>{const m={};rows.forEach(r=>{(m[r.date]=m[r.date]||[]).push(f?f(r):r)});return m};
 const runs=by(S.data),swims=by(SW.data),oth=by(OT.data),nights={};NI.data.forEach(r=>{nights[r.date]=r});
 const STEPS={};{const DY=dash.data('days');if(DY.status==='ok'&&DY.data)DY.data.forEach(r=>{if(+r.steps>0)STEPS[r.date]=+r.steps})}
 const num=v=>v===''||v==null||!Number.isFinite(+v)?null:+v;
 /* every session is its own drawing: one start and one end is one activity, whatever its type */
 const RAW={};{const RR=dash.data('runs');if(RR.status==='ok'&&RR.data)RR.data.forEach(r=>{if(+r.distance_km>0)(RAW[r.date]=RAW[r.date]||[]).push(r)})}
 const SR=(g=>g.status==='ok'&&g.data?g.data:[])(dash.data('swimRank'));
 const early=(a,b)=>(a.start||'')<(b.start||'')?-1:(a.start||'')>(b.start||'')?1:0;
 /* each kind has its home edge; the first of each kind sits there, and any more take a free edge (a second run goes opposite the first), so no two share one until all six are full */
 const PREF={run:['W','E','NE','SE','NW','SW'],swim:['E','NE','SE','W','NW','SW'],mob:['SW','SE','E','NW','NE','W'],walk:['NE','NW','SE','SW','E','W']};
 const place=o=>{const used={},all=o.runs.concat(o.swims,o.mob,o.walks),take=x=>{const p=PREF[x.k],e=p.slice().sort((a,b)=>(used[a]||0)-(used[b]||0)||p.indexOf(a)-p.indexOf(b))[0];x.edge=e;used[e]=(used[e]||0)+1};
  const firsts=[o.runs[0],o.swims[0],o.mob[0],o.walks[0]].filter(Boolean);firsts.forEach(take);all.filter(x=>!firsts.includes(x)).forEach(take)};
 const days=[];
 for(let t=t0,i=0;t<=t1;t+=DAY,i++){
  const d=iso(t),o={d,t,wk:Math.floor(i/7),col:i%7,runs:[],swims:[],mob:[],walks:[],walk:0,sleep:null};
  (RAW[d]||[]).slice().sort(early).forEach(w=>{const rr=(runs[d]||[]).find(q=>rt.same(q,w))||{pPower:null,pCad:null,pEff:null,pPace:null,cls:null},km=+w.distance_km,pc=num(w.pace_s_per_km);
   const ps=[rr.pPower,rr.pCad,rr.pEff].concat(km>=10?[rr.pPace]:[]).filter(v=>v!=null),p={pow:rr.pPower,cad:rr.pCad,pace:km>=10?rr.pPace:null,eff:rr.pEff},pk=[];
   [[0,p.pow],[1,p.cad],[3,p.pace],[4,p.eff]].forEach(a=>{if(a[1]!=null&&a[1]>=.8)pk.push(a[0])});
   o.runs.push({k:'run',start:w.start||'',eff:num(w.effort),km,pace:pc,power:num(w.avg_power_w),hr:num(w.avg_hr_bpm),cad:num(w.cadence_spm),cls:rr.cls,dur:km*(pc||0)/60,p,pk,rank:ps.length?d3.mean(ps):null})});
  (swims[d]||[]).slice().sort(early).forEach(s=>o.swims.push({k:'swim',start:s.start||'',dist:+s.distance_m,dur:num(s.duration_min),swolf:num(s.avg_swolf),breast:num(s.breast_len),free:num(s.free_len),seq:s.lane_seq||'',hr:num(s.avg_hr_bpm),lane:s.lane,eff:num(s.effort),rk:SR.find(q=>rt.same(q,s))||null}));
  (oth[d]||[]).slice().sort(early).forEach(x=>{if(x.kind==='walk'){o.walk+=+x.minutes;o.walks.push({k:'walk',start:x.start||'',min:+x.minutes||0})}else o.mob.push({k:'mob',start:x.start||'',type:x.type==='Session'?'Workout':x.type,min:+x.minutes,hr:num(x.avg_hr_bpm),eff:num(x.effort)})});
  place(o);
  const n=nights[d];if(n)o.sleep={hr:+n.sleep_hr,hrv:num(n.hrv)};
  o.rest=!o.runs.length&&!o.swims.length&&!o.mob.length&&!!o.sleep;
  /* steps: the day's count, less the steps of the run (cadence × minutes), is movement outside training */
  o.steps=STEPS[d]||null;o.off=o.steps==null?null:Math.max(0,o.steps-d3.sum(o.runs,q=>(q.cad>0?q.cad:160)*q.dur));
  days.push(o)}
 /* movement beyond an ordinary day: steps outside runs above the window's median, as walking minutes (100 steps a minute).
    Days without a step count fall back to logged walks. Ordinary days add nothing; a big weekend or holiday on foot counts. */
 /* the usual day moves with you: the baseline is the median of steps outside runs over the 28 days before each day
    (needs 7 days with a count). A new habit counts as extra at first and becomes the usual day within a month or so. */
 {const RS={};{const RR=dash.data('runs');if(RR.status==='ok'&&RR.data)RR.data.forEach(r=>{const km=+r.distance_km,pc=+r.pace_s_per_km,cd=+r.cadence_spm;if(km>0&&pc>0)RS[r.date]=(RS[r.date]||0)+(cd>0?cd:160)*km*pc/60})}
  const OFF={};Object.keys(STEPS).forEach(k=>{OFF[k]=Math.max(0,STEPS[k]-(RS[k]||0))});
  const base=d=>{const t=D(d),v=[];for(let i=1;i<=28;i++){const k=iso(t-i*DAY);if(OFF[k]!=null)v.push(OFF[k])}return v.length>=7?d3.median(v):null};
  days.forEach(d=>{if(OFF[d.d]!=null)d.off=OFF[d.d];d.base=d.off!=null?base(d.d):null;d.base28=d.base!=null?base(iso(D(d.d)-28*DAY)):null;d.extra=d.base!=null?Math.max(0,d.off-d.base):null;d.mv=d.extra!=null?d.extra/100:d.walk;
   if(d.rest&&d.mv>=50)d.rest=false;d.foot=!d.runs.length&&!d.swims.length&&!d.mob.length&&d.mv>=50})}
 const nh=days.filter(d=>d.sleep).map(d=>d.sleep.hr),medHR=nh.length?d3.median(nh):null;
 const wkN=Math.ceil(days.length/7),R=50,PITCH=R*Math.sqrt(3),ROWH=R*1.5,X0=170,Y0=84,VH=Y0+wkN*ROWH+40;
 const rank=d3.scaleLinear().domain([0,.5,1]).range(['#1c2a6b','#2f74d0','#17a05d']).interpolate(d3.interpolateRgb).clamp(true);
 const LANE={C:'#d9473b',S:'#3b82f6',B:'#1e3a8a'};
 const fmt=s=>{const t=D(s);return DOW[dow(t)]+' '+MONTH[new Date(t).getUTCMonth()]+' '+new Date(t).getUTCDate()};
 const ord=p=>p==null?'n/a':Math.round(p*100)+'th',pace=s=>s?Math.floor(s/60)+':'+String(Math.round(s%60)).padStart(2,'0'):'n/a';
 const hexPts=(cx,cy,r)=>d3.range(6).map(v=>{const a=(-90+60*v)*Math.PI/180;return [cx+r*Math.cos(a),cy+r*Math.sin(a)]});
 const poly=p=>'M'+p.map(q=>q[0].toFixed(1)+','+q[1].toFixed(1)).join('L')+'Z';
 const wseam=(s,seed)=>{const n=(s.match(/-?\d+\.?\d*/g)||[]).map(Number);if(n.length<4)return s;const A=[n[0],n[1]],B=[n[n.length-2],n[n.length-1]],dx=B[0]-A[0],dy=B[1]-A[1],ln=Math.hypot(dx,dy)||1,nx=-dy/ln,ny=dx/ln,p1=hash(seed+'w1')*6.28,p2=hash(seed+'w2')*6.28,pts=[];
  for(let k=0;k<=10;k++){const t=k/10,o=Math.sin(Math.PI*t)**.5*(3*Math.sin(t*7+p1)+1.4*Math.sin(t*17+p2))+(hash(seed+k)-.5)*1.6;pts.push([A[0]+dx*t+nx*o,A[1]+dy*t+ny*o])}
  return d3.line().curve(d3.curveBasis)(pts)};
 const wob=(cx,cy,r,seed)=>{const V=hexPts(cx,cy,r).map((p,v)=>[p[0]+(hash(seed+'cx'+v)-.5)*5,p[1]+(hash(seed+'cy'+v)-.5)*5]),pts=[],N=7;
  for(let v=0;v<6;v++){const A=V[v],B=V[(v+1)%6],dx=B[0]-A[0],dy=B[1]-A[1],ln=Math.hypot(dx,dy),nx=-dy/ln,ny=dx/ln,p1=hash(seed+'p'+v)*6.28,p2=hash(seed+'q'+v)*6.28;
   for(let k=0;k<N;k++){const t=k/N,e=Math.sin(Math.PI*t)**.6,o=e*(3.8*Math.sin(t*9.4+p1)+1.2*Math.sin(t*23+p2));pts.push([A[0]+dx*t+nx*o,A[1]+dy*t+ny*o])}}
  return d3.line().curve(d3.curveCatmullRomClosed.alpha(.5))(pts)};
 const mk=(tag,cls,txt)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(txt!=null)e.textContent=txt;return e};
 el.replaceChildren();el.classList.add('mo');
 const bar=mk('div','mo-bar');
 const zg=mk('div','mo-seg'),zb=(t,l,fn)=>{const b=mk('button','',t);b.type='button';b.setAttribute('aria-label',l);b.onclick=fn;zg.append(b);return b};
 const lab=mk('label','mo-op','Opacity '),rng=mk('input');rng.type='range';rng.min=40;rng.max=140;rng.value=st.op;lab.append(rng);
 const help=mk('button','mo-help','How to read this');help.type='button';
 bar.append(zg,lab,help);
 const stage=mk('div','mo-stage'),svg=d3.select(stage).append('svg').attr('viewBox','0 0 880 '+VH).attr('role','group').attr('aria-label','Calendar mosaic of training days').attr('data-lod','mid');
 const key=mk('div','mo-key'),card=mk('div','mo-card'),dlg=mk('dialog','mo-dlg');card.setAttribute('aria-live','polite');
 const caveat=mk('p','mo-note','A coloured or black edge between days pairs a hard day with a poor next day; it is not proof that one caused the other. Swim load is heart-rate based with a ceiling '+(CFG.swimHrDrop==null?10:CFG.swimHrDrop)+' bpm lower than running, so easy swims count as light and hard repeat sets are likely undercounted. How to read this has the detail.');
 el.append(bar,stage,key,caveat,card,dlg);
 const g=svg.append('g'),defs=svg.append('defs');
 const heads=g.append('g');DOW.forEach((n,i)=>heads.append('text').attr('class','mo-ch').attr('x',X0+i*PITCH+PITCH/4).attr('y',34).attr('text-anchor','middle').text(n));
 const wkd=d3.group(days,d=>d.wk);
 wkd.forEach((ds,w)=>{const km=d3.sum(ds,d=>d3.sum(d.runs,q=>q.km)),nr=d3.sum(ds,d=>d.runs.length),ns=d3.sum(ds,d=>d.swims.length),nrest=ds.filter(d=>d.rest).length,d0=new Date(ds[0].t),y=Y0+w*ROWH;
  g.append('text').attr('class','mo-wk').attr('x',14).attr('y',y-8).text(MONTH[d0.getUTCMonth()]+' '+d0.getUTCDate());
  g.append('text').attr('class','mo-wks').attr('x',14).attr('y',y+6).text(SP==='swim'?'':km.toFixed(0)+' km, '+nr+(nr===1?' run':' runs'));
  g.append('text').attr('class','mo-wks').attr('x',14).attr('y',y+19).text((SP==='run'?'':ns+(ns===1?' swim':' swims')+(nrest?', ':''))+(nrest?nrest+' rest':''))});
 const L={ground:g.append('g'),glow:g.append('g'),haze:g.append('g'),cells:g.append('g'),stones:g.append('g'),sat:g.append('g'),knit:g.append('g'),glyph:g.append('g'),top:g.append('g')};
 const slots=[60,120,0,180,300,240].map(a=>a*Math.PI/180);
 const SQ=Math.sqrt(3)/2,HH=R*SQ;
 const hash=s=>{let h=2166136261;for(let i=0;i<s.length;i++){h^=s.charCodeAt(i);h=Math.imul(h,16777619)}return ((h>>>0)%10000)/10000};
 const ANG={W:180,E:0,SW:120,SE:60,NW:240,NE:300};
 const holeD=(x,y,rr,seed)=>{const p1=hash(seed+'a')*6.28,p2=hash(seed+'b')*6.28,pts=[];for(let q=0;q<18;q++){const th=q/18*2*Math.PI,k=1+.22*Math.sin(3*th+p1)+.14*Math.sin(7*th+p2);pts.push([x+Math.cos(th)*rr*k,y+Math.sin(th)*rr*k])}return d3.line().curve(d3.curveBasisClosed)(pts)};
 function blob(c,k,L,Wd,seed,o){o=o||{};const bd=o.bend||0,am=o.amp==null?1:o.amp;Wd*=o.w||1;const r=ANG[k]*Math.PI/180,ux=-Math.cos(r),uy=-Math.sin(r),ax=c.x+HH*Math.cos(r),ay=c.y+HH*Math.sin(r),mx=ax+ux*L*.46,my=ay+uy*L*.46,p1=hash(seed+'a')*6.28,p2=hash(seed+'b')*6.28,pts=[];
  for(let q=0;q<16;q++){const th=q/16*2*Math.PI,f=(1+Math.cos(th))/2,tp=.8+.2*f,nz=1+am*(.14*Math.sin(3*th+p1)+.09*Math.sin(5*th+p2)+(am>1?.07*Math.sin(9*th+p1):0)),s=Math.cos(th)*L/2*nz,n=Math.sin(th)*Wd/2*tp*nz+bd*L*f*f;pts.push([mx+ux*s-uy*n,my+uy*s+ux*n])}
  const s1=[c.x+R*Math.cos(r-Math.PI/6),c.y+R*Math.sin(r-Math.PI/6)],s2=[c.x+R*Math.cos(r+Math.PI/6),c.y+R*Math.sin(r+Math.PI/6)];
  return {d:d3.line().curve(d3.curveBasisClosed)(pts),ax,ay,ex:ax+ux*L,ey:ay+uy*L,mx,my,seam:'M'+s1.map(v=>v.toFixed(1)).join(',')+'L'+s2.map(v=>v.toFixed(1)).join(',')}}
 function grad(id,seq,b){const ps=(seq||'').split(',').map(x=>({k:x.charAt(0),n:+x.slice(1)})).filter(p=>LANE[p.k]&&p.n>0),lg=defs.append('linearGradient').attr('id',id).attr('gradientUnits','userSpaceOnUse').attr('x1',b.ax).attr('y1',b.ay).attr('x2',b.ex).attr('y2',b.ey);
  if(!ps.length){lg.append('stop').attr('offset','0%').attr('stop-color','#64748b');lg.append('stop').attr('offset','100%').attr('stop-color','#64748b');return}
  const tot=d3.sum(ps,p=>p.n);let a=0;ps.forEach((p,i)=>{const s=a/tot*100;a+=p.n;const e=a/tot*100,ia=i===0?0:s+4,ib=i===ps.length-1?100:e-4;lg.append('stop').attr('offset',ia+'%').attr('stop-color',LANE[p.k]);lg.append('stop').attr('offset',ib+'%').attr('stop-color',LANE[p.k])})}
 const clip=defs.append('clipPath').attr('id','moClip'),kp=defs.append('pattern').attr('id','moKnit').attr('width',6).attr('height',6).attr('patternUnits','userSpaceOnUse');
 kp.append('path').attr('d','M0,1.5H6M0,4.5H6').attr('fill','none').attr('stroke-width',1.1).attr('stroke-opacity',.13).style('stroke','var(--color-fg)');
 kp.append('path').attr('d','M1.5,0V6M4.5,0V6').attr('fill','none').attr('stroke-width',1.1).attr('stroke-opacity',.16).style('stroke','var(--color-bg)');
 L.knit.append('rect').attr('x',0).attr('y',0).attr('width',880).attr('height',VH).attr('fill','url(#moKnit)').attr('clip-path','url(#moClip)').style('pointer-events','none');
 const hm=defs.append('mask').attr('id','moHoles').attr('maskUnits','userSpaceOnUse').attr('x',0).attr('y',0).attr('width',880).attr('height',VH);hm.append('rect').attr('width',880).attr('height',VH).attr('fill','#fff');
 [L.ground,L.glow,L.haze,L.stones,L.sat,L.knit].forEach(x=>x.attr('mask','url(#moHoles)'));
 const HRMAX=CFG.hrMax,HRREST=CFG.hrRest,SWMAX=HRMAX-(CFG.swimHrDrop==null?10:CFG.swimHrDrop),trimp=(m,h,hm)=>{if(!(m>0)||!(h>0))return 0;const top=hm||HRMAX,x=Math.max(0,Math.min(1,(h-HRREST)/(top-HRREST)));return m*x*.64*Math.exp(1.92*x)},
 /* a rated session uses its rating (minutes × effort, session RPE), scaled to the heart-rate load of your rated runs so the two mix; unrated sessions keep heart rate */
 KEFF=(()=>{const v=[];days.forEach(d=>d.runs.forEach(q=>{if(q.eff&&q.hr&&q.dur)v.push(trimp(q.dur,q.hr)/(q.dur*q.eff))}));return v.length>=5?d3.median(v):.3})(),
 sLoad=(min,hr,eff,hm)=>eff>0&&min>0?min*eff*KEFF:trimp(min,hr,hm),dayMin=d=>d3.sum(d.runs,q=>sLoad(q.dur,q.hr,q.eff))+d3.sum(d.swims,s=>sLoad(s.dur,s.hr,s.eff,SWMAX))+d3.sum(d.mob,m=>sLoad(m.min,m.hr||72,m.eff))+trimp(d.mv,86),mm=days.map(dayMin).filter(v=>v>0).sort(d3.ascending),P90=d3.quantile(mm,.9)||60;
 const pr=(arr,v)=>arr.filter(x=>x<v).length/Math.max(1,arr.length-1);
 const hrs=days.filter(d=>d.sleep).map(d=>d.sleep.hr),hvs=days.filter(d=>d.sleep&&d.sleep.hrv!=null).map(d=>d.sleep.hrv);
 days.forEach(d=>{if(!d.sleep){d.rec=null;d.ch=null;d.use=0;d.low=0;return}const a=pr(hrs,d.sleep.hr),b=d.sleep.hrv!=null?1-pr(hvs,d.sleep.hrv):a;d.rec=(a+b)/2;d.ch=1-d.rec;d.use=Math.min(1,dayMin(d)/P90)*d.ch;d.low=d.rec>.72?Math.min(1,(d.rec-.72)/.28):0});
 days.forEach((d,i)=>{
  const c={x:X0+d.col*PITCH+(d.wk%2?PITCH/2:0),y:Y0+d.wk*ROWH};d.c=c;
  const gp0=wob(c.x,c.y,R*1.09,d.d);clip.append('path').attr('d',gp0);
  L.ground.append('path').attr('d',gp0).attr('fill',d.rest?'var(--rest)':'var(--ground)').attr('fill-opacity',d.rest?.5:(d.runs.length||d.swims.length||d.mob.length?1:.45)*(.86+.14*hash(d.d+'t'))).attr('stroke','var(--color-bg)').attr('stroke-opacity',.6).attr('stroke-width',1.6).attr('stroke-dasharray','4 3').style('pointer-events','none');
  if(d.ch!=null){const rem=d.ch-d.use,gid='gl'+i,gg=defs.append('radialGradient').attr('id',gid),pk=d.rest?1:.7;
   [['0%',.95],['70%',.7],['100%',0]].forEach(s=>gg.append('stop').attr('offset',s[0]).attr('stop-color','var(--rest)').attr('stop-opacity',s[1]*pk));
   let vx=0,vy=0;const add=a=>{vx-=Math.cos(a*Math.PI/180);vy-=Math.sin(a*Math.PI/180)};
   if(SP!=='swim')d.runs.forEach(q=>add(ANG[q.edge]));if(SP!=='run')d.swims.forEach(q=>add(ANG[q.edge]));if(st.focus!=='main')d.mob.forEach(q=>add(ANG[q.edge]));
   const vl=Math.hypot(vx,vy)||1,sh=R*.45*Math.min(1,d.use/Math.max(.25,d.ch));
   L.glow.append('circle').attr('cx',c.x+vx/vl*sh).attr('cy',c.y+vy/vl*sh).attr('r',R*Math.max(.3,.9+.88*(rem-.5))).attr('fill','url(#'+gid+')').style('pointer-events','none')}
  if(d.low>0){const hd=holeD(c.x+(hash(d.d+'hx')-.5)*22,c.y+(hash(d.d+'hy')-.5)*20,8+22*d.low,d.d+'h');hm.append('path').attr('d',hd).attr('fill','#000');L.top.append('path').attr('d',hd).attr('fill','none').attr('stroke','var(--thread)').attr('stroke-width',2).attr('stroke-dasharray','1.5 2.5').attr('stroke-linecap','round').style('pointer-events','none')}
  const cw=Math.max(0,(SP!=='swim'?d.runs.length:0)+(SP==='run'?0:d.swims.length)+(st.focus==='main'?0:d.mob.length)+(st.focus!=='main'&&d.mv>0?.5:0)-1),oc={bend:.16*Math.min(2,cw),amp:1+1.4*(d.low||0),w:(d.rec!=null&&d.rec<.3?1.1:1)*(1-.05*cw)};
  const gr=L.cells.append('g').attr('class','mo-day').attr('tabindex',0).attr('role','button').attr('aria-label',fmt(d.d)+d.runs.map(q=>', run '+q.km+' km').join('')+d.swims.map(q=>', swim '+q.dist+' m').join('')+d.mob.map(q=>', '+q.type).join('')+d.walks.map(()=>', walk').join('')+(d.rest?', rest day':''));
  const hp=hexPts(c.x,c.y,R);gr.append('path').attr('class','mo-cell').attr('d',poly(hp));
  if(d.mv>0){const L2=Math.min(104,30+d.mv*.5),b=blob(c,'NE',L2,L2*.9,d.d+'w');L.haze.append('path').attr('d',b.d).attr('fill','var(--haze)').attr('fill-opacity',Math.min(.6,.2+d.mv/300)).style('pointer-events','none')}
  if(d.foot)gr.append('text').attr('x',c.x).attr('y',c.y+4).attr('text-anchor','middle').attr('class','mo-dn').style('fill','var(--hazeink)').style('font-weight','600').text('on foot');
  if(d.rest){
   gr.append('text').attr('x',c.x).attr('y',c.y+4).attr('text-anchor','middle').attr('class','mo-dn').style('fill','var(--restink)').text('rest')}
  L.top.append('text').attr('class','mo-dn').style('pointer-events','none').attr('x',c.x-24).attr('y',c.y-22).text(new Date(d.t).getUTCDate());
  d.stones=[];if(SP!=='swim')d.runs.forEach((r,q)=>{const Lr=30+5.6*r.km,Wr=Math.min(98,Lr*.8),b=blob(c,r.edge,Lr*(1-.1*Math.min(3,cw)),Wr,d.d+'r'+(q||''),oc),col=r.rank==null?'#64748b':rank(r.rank),op=Math.max(.35,Math.min(.85,.3+r.dur/150));
   const stone=L.stones.append('path').attr('d',b.d).attr('fill',col).attr('stroke',col).attr('stroke-opacity',.9).style('pointer-events','none').datum({op});d.stones.push(stone);
   L.stones.append('path').attr('d',b.d).attr('fill','none').attr('stroke','#fff').attr('stroke-opacity',.4).attr('stroke-width',1.2).attr('stroke-dasharray','3 2.5').style('pointer-events','none');
   if(r.pk.length){const pa=L.stones.append('path').attr('d',b.d).attr('fill','none').attr('stroke','var(--peak)').attr('stroke-width',4).attr('stroke-linecap','round').style('pointer-events','none'),len=pa.node().getTotalLength(),fr=Math.min(.6,.12*r.pk.length+.06)*len;pa.attr('stroke-dasharray',fr+' '+(len-fr)).attr('stroke-dashoffset',fr/2)}
   const sr=Math.min(Lr,Wr)*.42,pp=r.p,vals=[pp.pow,pp.cad,null,pp.pace,pp.eff,null];
   const gp=d3.range(6).map(v=>{const a=(-90+60*v)*Math.PI/180,rr=vals[v]==null?.35:.25+.75*vals[v];return [b.mx+sr*rr*Math.cos(a),b.my+sr*rr*Math.sin(a)]});
   L.top.append('text').attr('class','mo-lbl').attr('x',b.mx).attr('y',b.my+3).attr('text-anchor','middle').text(r.km.toFixed(1)+' km')});
  d.sats=[];
  (SP==='run'?[]:d.swims).forEach((s,q)=>{const Ls=30+Math.min(2000,s.dist)/1000*25,b=blob(c,s.edge,Ls*(1-.1*Math.min(3,cw)),Ls*.8,d.d+'s'+q,oc),id='msw'+i+'_'+q;grad(id,s.seq,b);
   const gs=L.sat.append('g').attr('class','mo-sat').style('pointer-events','none');gs.append('path').attr('d',b.d).attr('fill','url(#'+id+')').attr('fill-opacity',.9);gs.append('path').attr('d',b.d).attr('fill','none').attr('stroke','#fff').attr('stroke-opacity',.4).attr('stroke-width',1.2).attr('stroke-dasharray','3 2.5');const pn=s.rk?[s.rk.eSwolf,s.rk.eTime].filter(v=>v!=null&&v>=.8).length:0;
   if(pn){const pa=gs.append('path').attr('d',b.d).attr('fill','none').attr('stroke','var(--peak)').attr('stroke-width',4).attr('stroke-linecap','round'),len=pa.node().getTotalLength(),fr=(.12*pn+.06)*len;pa.attr('stroke-dasharray',fr+' '+(len-fr)).attr('stroke-dashoffset',fr/2)}
   d.sats.push({k:'swim',p:gs})});
  d.mob.forEach((m,q)=>{const Lm=Math.min(64,26+m.min*.28),b=blob(c,m.edge,Lm*(1-.1*Math.min(3,cw)),Lm*.8,d.d+'m'+q,oc);
   const gm=L.sat.append('g').attr('class','mo-sat').style('pointer-events','none');gm.append('path').attr('d',b.d).attr('fill','#64748b').attr('fill-opacity',.8);gm.append('path').attr('d',b.d).attr('fill','none').attr('stroke','#fff').attr('stroke-opacity',.4).attr('stroke-width',1.2).attr('stroke-dasharray','3 2.5');d.sats.push({k:'mob',p:gm})});
  /* a logged walk is outlined, not filled: its effort is already in the violet wash (steps beyond your usual day) */
  if(SP==='both')d.walks.forEach((m,q)=>{const Lw=Math.min(64,24+m.min*.3),b=blob(c,m.edge,Lw*(1-.1*Math.min(3,cw)),Lw*.75,d.d+'k'+q,oc);
   const gm=L.sat.append('g').attr('class','mo-sat').style('pointer-events','none');gm.append('path').attr('d',b.d).attr('fill','none').attr('stroke','var(--haze)').attr('stroke-width',2);d.sats.push({k:'walk',p:gm})});
  gr.append('path').attr('d',poly(hp)).attr('fill','transparent');
  gr.on('click',()=>{st.touched=true;pick(i,false,true)}).on('keydown',ev=>{if(ev.key==='Enter'||ev.key===' '){ev.preventDefault();st.touched=true;pick(i,false,true)}});d.grp=gr});
 function apply(){const f=st.focus;L.haze.style('display',f==='main'?'none':null);
  days.forEach(d=>d.sats.forEach(s=>s.p.style('display',(s.k==='swim'||f!=='main')?null:'none')));
  svg.attr('data-focus',f);if(st.sel!=null&&days[st.sel])pick(st.sel,true)}
 function applyOp(){const o=st.op/100;days.forEach(d=>{d.stones.forEach(x=>x.attr('fill-opacity',Math.min(1,x.datum().op*o)))});L.haze.style('opacity',Math.min(1.4,o))}
 rng.oninput=()=>{st.op=+rng.value;applyOp()};
 const line=(t,cl)=>mk('p',cl||'',t);
 function seqText(sq){return (sq||'').split(',').filter(Boolean).map(x=>({C:'clear',S:'shared',B:'busy'}[x.charAt(0)]+' '+x.slice(1))).join(', then ')}
 function pick(i,keep,open){
  const d=days[i];days.forEach(x=>x.grp.classed('mo-sel',false));d.grp.classed('mo-sel',!!st.touched);st.sel=i;
  const f=st.focus,det=[];card.replaceChildren();card.append(mk('h3','',fmt(d.d)));
  /* the night before leads: it is the context for everything else on the day */
  {const nl=rt.nightLine(d.d);if(nl)card.append(mk('p','mo-night n-'+nl.read,nl.txt+'.'+(d.low>0?' Recovery lagged: that is the hole in the fabric.':'')));
   else card.append(line('No sleep record for the night before.','mo-m'))}
  /* every session of the day, by start time, whatever the map is showing */
  {const RW=dash.data('runs'),num=v=>v===''||v==null||!Number.isFinite(+v)?null:+v,hrT=(a,m)=>a?'HR '+a+(num(m)?' (max '+m+')':''):'',effT=e=>num(e)?'effort '+e+'/10':'';
   const acts=[];
   (RW.status==='ok'&&RW.data?RW.data.filter(r=>r.date===d.d):[]).forEach(r=>{const lk=rt.lockPct(r),min=num(r.distance_km)&&num(r.pace_s_per_km)?Math.round(r.distance_km*r.pace_s_per_km/60):null;
    acts.push({t:r.start||'',name:'Run',bits:[r.distance_km+' km',min?min+' min':'',num(r.avg_power_w)?r.avg_power_w+' W':'',hrT(r.avg_hr_bpm,r.max_hr_bpm),num(r.temp_c)!=null?r.temp_c+' °C':'',r.shoe?r.shoe+(r.shoe_src==='likely'?' (likely)':''):'shoe not noted',effT(r.effort),lk&&lk.pct>=1?'⚑ HR locked '+(lk.exact?'':'~')+lk.pct+'%':''],kind:'run'})});
   SW.data.filter(r=>r.date===d.d).forEach(r=>acts.push({t:r.start||'',name:'Swim',bits:[r.distance_m+' m',num(r.duration_min)?Math.round(r.duration_min)+' min':'',num(r.avg_swolf)?'SWOLF '+r.avg_swolf:'',hrT(r.avg_hr_bpm,r.max_hr_bpm),r.lane?r.lane+' lane':'lane not noted',effT(r.effort)],kind:'swim'}));
   OT.data.filter(r=>r.date===d.d).forEach(r=>{const unnamed=r.type==='Session';acts.push({t:r.start||'',name:unnamed?'Workout (unnamed)':r.type,bits:[num(r.minutes)?Math.round(r.minutes)+' min':'',num(r.distance_km)?r.distance_km+' km':'',hrT(r.avg_hr_bpm,r.max_hr_bpm),effT(r.effort)],kind:r.kind,unnamed})});
   acts.sort((a,b)=>a.t<b.t?-1:a.t>b.t?1:0);
   if(acts.length){const ul=mk('ul','mo-acts');acts.forEach(a=>{const li=mk('li');li.append(mk('span','t',a.t||'—'),mk('b','',a.name),mk('span','',a.bits.filter(Boolean).join(' · ')));
     if(window.COMPOUND_MINE&&window.CompoundNotes&&(a.unnamed||a.kind==='run'||a.kind==='swim')){const nb=mk('button','quiet',a.unnamed?'Name it':'Notes');nb.type='button';nb.dataset.date=d.d;nb.dataset.kind=a.kind;nb.dataset.start=a.t||'';nb.onclick=ev=>{ev.stopPropagation();try{dlg.close()}catch(e){}CompoundNotes.open({date:d.d,kind:a.kind,start:a.t})};li.append(nb)}
     ul.append(li)});card.append(ul)}
   if(acts.some(a=>a.unnamed))card.append(line('Your watch saved this as a plain “Workout”, so the export has no name for it. Name it once (Hockey, say) and it shows by name from then on, here and in Settings.','mo-m'))}
  d.runs.forEach(r=>{const at=d.runs.length>1?'Run'+(r.start?' at '+r.start:'')+', '+r.km+' km. ':'';if(!r.cls){det.push(line(at+'No power or heart rate for this run, so it has no rank and is drawn in grey.','mo-m'));return}
   det.push(line(at+'Against your '+r.cls+' runs: power '+ord(r.p.pow)+' percentile, cadence '+ord(r.p.cad)+', watts per bpm '+ord(r.p.eff)+'.'+(r.km>=10?' Pace '+pace(r.pace)+' per km, '+ord(r.p.pace)+' percentile.':' Effort run, so no pace comparison.'),'mo-m'));
   if(r.pk.length)det.push(line('A yellow edge marks a top-fifth measure in its class.','mo-m'))});
  d.swims.forEach(s=>{const at=d.swims.length>1?'Swim'+(s.start?' at '+s.start:'')+', '+s.dist+' m. ':'';if(s.breast!=null)det.push(line(at+'Swim mix: '+s.breast+' breaststroke and '+(s.free||0)+' freestyle lengths.'));
   if(s.rk&&s.rk.medSwolf!=null){const k=s.rk,top=k.eSwolf===1,hi=k.eSwolf>=.8;det.push(line('SWOLF '+k.swolf+', against a usual '+k.medSwolf+' over your '+k.nOth+' other '+k.bucket+' m swims that were '+k.mix+', shared lanes left out'+(top?': the best of them all.':hi?': in the top fifth.':'.')+(hi||k.eTime>=.8?' That earns the yellow edge.':''),'mo-m'))}
   const q=seqText(s.seq);det.push(line((s.breast==null?at:'')+(q?'Lane by length: '+q+'. The shape runs from the first length (at the edge of the day) to the last (the far tip): red is clear, blue is shared or busy.':'Lane was not recorded for this swim.'),'mo-m'))});
  if(d.steps!=null){const k=v=>Math.round(v/100)*100,t='Steps: '+d.steps.toLocaleString()+(d.runs.length?', about '+k(d.off).toLocaleString()+' outside the run'+(d.runs.length>1?'s':''):'')+(d.extra>0?'; '+k(d.extra).toLocaleString()+' more than your usual day, shown as the violet wash and counted in the day’s load':d.extra!=null?'; an ordinary day on foot':'')+'.';card.append(line(t,'mo-m'));
   if(d.base!=null)card.append(line('Your usual day: about '+k(d.base).toLocaleString()+' steps outside runs (median of the 28 days before)'+(d.base28!=null?', against '+k(d.base28).toLocaleString()+' a month earlier'+(Math.abs(d.base-d.base28)>=1000?(d.base>d.base28?': you have been moving more, so the bar has risen':': you have been moving less, so the bar has dropped'):'')+'.':'.'),'mo-m'))}
  if(d.ch!=null)card.append(line('Overnight charge '+Math.round(d.ch*100)+'%'+(d.use>.005?'. The day’s activity used about '+Math.round(d.use*100)+' points of it, leaving '+Math.round((d.ch-d.use)*100)+'%. This is heart-rate weighted (TRIMP, against your busiest days in this window), so long easy sessions count for less than short hard ones.':', and the day was left open.'),'mo-m'));
  if(d.rest)card.append(line('Rest day, and earned.'));
  else if(!d.sleep&&!d.runs.length&&!d.swims.length&&!d.mob.length&&!(d.steps>0))card.append(line('Not logged. No sleep record or activity for this day.','mo-m'));
  if(det.length){const b=mk('button','mo-more','Details');b.type='button';b.onclick=()=>{dlg.replaceChildren(mk('h3','',fmt(d.d)),...det,mk('button','mo-close','Close'));dlg.lastChild.onclick=()=>dlg.close();dlg.showModal()};card.append(b)}
  if(open)showDay(d,det)}
 function showDay(d,det){const v=svg.node().cloneNode(true),p=d.c,hw=R*1.7,hh=R*1.5;
  v.setAttribute('viewBox',(p.x-hw)+' '+(p.y-hh)+' '+(2*hw)+' '+(2*hh));v.setAttribute('data-lod','near');v.removeAttribute('role');v.removeAttribute('aria-label');v.setAttribute('aria-hidden','true');v.querySelectorAll('[tabindex]').forEach(n=>n.removeAttribute('tabindex'));v.style.cssText='display:block;width:100%;height:auto;max-width:none';
  const wrap=mk('div','mo-dayview');wrap.append(v);
  const body=Array.from(card.children).filter(n=>n.tagName!=='H3'&&!n.classList.contains('mo-more')).map(n=>n.cloneNode(true));
  body.forEach(n=>n.querySelectorAll&&n.querySelectorAll('button[data-kind]').forEach(b=>{b.onclick=ev=>{ev.stopPropagation();try{dlg.close()}catch(e){}CompoundNotes.open({date:b.dataset.date,kind:b.dataset.kind,start:b.dataset.start})}}));
  dlg.replaceChildren(mk('h3','',fmt(d.d)),wrap,...body,...(det.length?[mk('h4','mo-h4','Details'),...det]:[]),mk('button','mo-close','Close'));dlg.lastChild.onclick=()=>dlg.close();dlg.showModal()}
 help.onclick=()=>{const t=['Calendar view: weeks wrap like lines of text, Monday first. Each activity is anchored to an edge of its day and grows out from it: runs from the left edge, swims from the right, other activities (yoga, strength, hockey, anything your exports name) from the lower edges, walking from the upper right. Every session is its own shape: a second one of the same kind takes a free edge, opposite the first where it can. A logged walk is a violet outline. Longer sessions grow past the day. Rest days are warm glows that fill the day on an average night and spill over on a strongest one.',
  'Run stones: size is distance, colour is the average percentile of power, cadence, watts per bpm (and pace on runs of 10 km or more) against your runs in the same distance class, and opacity is time on feet. A class with fewer than five runs stays neutral.',
  'Yellow edge: a measure in the top fifth of its class. For runs that is power, cadence, watts per bpm, or pace from 10 km; for swims, SWOLF or total time against swims of the same distance and stroke mix. A longer edge means more of them. Swim shapes: lane by length from the first (at the edge) to the last (the far tip), red clear, blue shared, deep blue busy, grey not recorded.',
  'Rest glows: the glow fills the day on an average night and spills past it when that night’s sleep heart rate was lower than your usual for this window. Rest is a result, never a gap. A day with no sleep record and no activity is not logged.',
  'Steps: where your exports carry a daily step count, steps outside runs above your usual day (the median of the 28 days before) become the violet wash in the upper right and count toward the day’s load as easy walking (100 steps a minute). An ordinary day adds nothing; a big day on foot, like a weekend out or a holiday, does. A new habit counts at first and becomes the usual day within about a month, and a day with no training but plenty of walking reads on foot, not rest. Without a step count, logged walks are used instead.','Main shows runs and swims. Mix adds yoga, rolling and strength, and walking beyond your usual day as a violet wash: effort, not rest. All also lists logged walks in the day panel. The day panel always keeps load and recovery beside the activity.',
  'Glow: the warm light in each day is last night’s recovery, ranked against the other nights in this window (sleep heart rate and HRV). A rest day shows it whole. On a day with activity the glow is spent: it shrinks by the share of your busiest days that the activity used, measured as heart-rate-weighted load (TRIMP: duration scaled by how hard the heart worked, with max '+HRMAX+' and resting '+HRREST+' bpm; swims use a ceiling '+(HRMAX-SWMAX)+' bpm lower, because heart rate runs lower in the water for the same effort; yoga and rolling use a typical 72 bpm), and is pushed away from the activity, which sits on top of it. This replaced a minutes-only version, which overstated long easy sessions. Tap a day to open a close-up with the details.','Holes: where recovery lagged (sleep heart rate high or HRV low against the rest of this window, the worst quarter of nights) the fabric has a hole, bigger the further behind. Activities also change shape with the day around them: a crowded day squeezes and bends each activity around the others, a poorly recovered day frays the edges, and a well recovered day plumps them.','Shared edges: the edge between two days is drawn when a hard day (top 30% of load in this window) was followed by a day that went badly (when the week wraps, it is the left edge of the next day): coloured by the hard day’s main sport when the next session came out poor against your earlier sessions of its kind, black when the next night was among the worst quarter (a possible recovery deficit). An edge pairs two days; it does not prove the first caused the second. Late meals, stress or a short night can do the same.','Swims and load: heart rate is a weak gauge in the water. It runs about 10 bpm lower than on land for the same effort, so swims are scored against a lower ceiling here. Even so, heart-rate load treats a swim by its average, so an easy recovery swim reads as light (as it should) but a set of hard repeats with rest between them reads lighter than it was. Studies of swimmers suggest rating each session’s effort (session RPE) as a steadier measure; that is not in the app yet.','Zoom with the + and − buttons (they hold the selected day), pinch, or hold Ctrl and scroll. Once zoomed, scroll or drag to move around; Fit shows the whole calendar. Opacity thins the layers so dense days stay readable.'];
  dlg.replaceChildren(mk('h3','','How to read the mosaic'),...t.map(x=>line(x)),mk('button','mo-close','Close'));dlg.lastChild.onclick=()=>dlg.close();dlg.showModal()};
 const kk=(inner,t)=>{const s=mk('span');const v=document.createElementNS('http://www.w3.org/2000/svg','svg');v.setAttribute('width',26);v.setAttribute('height',22);v.setAttribute('viewBox','0 0 26 22');v.setAttribute('aria-hidden','true');v.innerHTML=inner;s.append(v,document.createTextNode(t));key.append(s)};
 kk('<path d="M4,12 C3,6 9,2 15,3 C21,4 24,9 22,14 C20,19 12,21 7,19 C4,17 4,14 4,12Z" fill="url(#mkr)"/><defs><linearGradient id="mkr" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="'+rt.rank(.95)+'"/><stop offset=".5" stop-color="'+rt.rank(.5)+'"/><stop offset="1" stop-color="'+rt.rank(.05)+'"/></linearGradient></defs>','Run: size is distance; colour is rank against runs of the same distance, green near the top, dark blue near the bottom');
 kk('<path d="M13,1 L23,6.5" stroke="#f5c518" stroke-width="4" stroke-linecap="round" fill="none"/><path d="M4,12 C3,6 9,2 15,3 C21,4 24,9 22,14 C20,19 12,21 7,19 C4,17 4,14 4,12Z" fill="none" stroke="#2f74d0"/>','Yellow edge: peak');
 kk('<defs><linearGradient id="mkg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#d9473b"/><stop offset=".55" stop-color="#d9473b"/><stop offset=".75" stop-color="#3b82f6"/><stop offset="1" stop-color="#3b82f6"/></linearGradient></defs><path d="M6,12 C6,8 10,5 15,6 C20,7 21,12 19,15 C16,18 9,18 7,15 C6,14 6,13 6,12Z" fill="url(#mkg)"/>','Swim: lane colour, red clear, blue shared (2), dark blue busy (3+), grey not recorded; a swim that changed lane shows both, first length at the anchored edge');
 kk('<path d="M6,12 C6,8 10,5 15,6 C20,7 21,12 19,15 C16,18 9,18 7,15 C6,14 6,13 6,12Z" fill="#64748b"/>','Other activities (yoga, strength, hockey and the rest): named in the day panel');
 kk('<path d="M13,2 C10,6 16,9 13,12 C10,15 16,18 13,21" stroke="#2f74d0" stroke-width="3.5" stroke-linecap="round" fill="none"/>','Shared edge: a hard day followed by a poor session the next day, in the colour of the hard day: blue run, teal swim, grey yoga or rolling');
 kk('<path d="M13,2 C10,6 16,9 13,12 C10,15 16,18 13,21" stroke="#fff" stroke-opacity=".6" stroke-width="6" stroke-linecap="round" fill="none"/><path d="M13,2 C10,6 16,9 13,12 C10,15 16,18 13,21" stroke="#000" stroke-width="3.5" stroke-linecap="round" fill="none"/>','Black edge: a hard day followed by a poor night (a possible recovery deficit)');
 kk('<circle cx="13" cy="11" r="10" fill="#9333ea" fill-opacity=".5"/>','Walking (effort, not rest): steps beyond your usual day (or logged walks)');
 kk('<path d="M4,12 C3,6 9,2 15,3 C21,4 24,9 22,14 C20,19 12,21 7,19 C4,17 4,14 4,12Z" fill="var(--rest)"/><circle cx="13" cy="13" r="2.5" fill="var(--restink)"/>','Rest: the glow widens with recovery');
 kk('<circle cx="13" cy="11" r="10" fill="var(--rest)" fill-opacity=".35"/><circle cx="9" cy="11" r="5" fill="#2f74d0" fill-opacity=".75"/>','Glow: last night’s recovery, spent by the day');
 kk('<path d="M2,2H24V20H2Z" fill="var(--ground)"/><circle cx="13" cy="11" r="5" fill="var(--color-panel)" stroke="var(--thread)" stroke-width="1.6" stroke-dasharray="1.5 2.5"/>','Hole: recovery lagged');
 /* links: a hard day that was followed by a poor next day. Coloured by the hard day's main sport when the
    next session came out poor against its kind; black when the next night was a poor one (a possible recovery deficit). */
 {const ld=days.map(dayMin),hardCut=d3.quantile(ld.filter(v=>v>0).sort(d3.ascending),.7)||Infinity,ag=dash.data('agree'),AG=ag.status==='ok'&&ag.data?ag.data:[];
  const mainOf=d=>{const r=d3.sum(d.runs,q=>sLoad(q.dur,q.hr,q.eff)),w=d3.sum(d.swims,s=>sLoad(s.dur,s.hr,s.eff,SWMAX)),m=d3.sum(d.mob,x=>sLoad(x.min,x.hr||72,x.eff));return r>=w&&r>=m?'run':w>=m?'swim':'mob'};
  const LC={run:'#2f74d0',swim:'#14b8a6',mob:'#94a3b8'},LN={run:'run',swim:'swim',mob:'yoga or rolling'};
  for(let k=1;k<days.length;k++){const a=days[k-1],b=days[k];if(!(ld[k-1]>=hardCut)||!a.c||!b.c)continue;
   const deficit=b.low>0,poorNext=AG.some(q=>q.date===b.d&&q.perf==='poor');if(!deficit&&!poorNext)continue;
   /* the link is the edge the two days share: the vertical hex edge between them, or, when the week wraps, the left edge of the next day */
   const col=deficit?'#000':LC[mainOf(a)],ex=a.c.y===b.c.y?a.c.x+PITCH/2:b.c.x-PITCH/2,ey=b.c.y,dpath=wseam('M'+ex.toFixed(1)+','+(ey-R/2).toFixed(1)+'L'+ex.toFixed(1)+','+(ey+R/2).toFixed(1),b.d+'lk');
   const why=fmt(a.d)+': a hard day ('+LN[mainOf(a)]+'), then '+(deficit?'a poor night before '+fmt(b.d)+' (possible recovery deficit)':'a poor session on '+fmt(b.d)+' against its kind');
   L.top.append('path').attr('d',dpath).attr('fill','none').attr('stroke','#fff').attr('stroke-opacity',deficit?.6:.35).attr('stroke-width',8).attr('stroke-linecap','round').style('pointer-events','none');
   L.top.append('path').attr('d',dpath).attr('fill','none').attr('stroke',col).attr('stroke-width',5).attr('stroke-linecap','round').append('title').text(why)}}
 const sel=()=>st.sel!=null?days[st.sel]:null;st.k=st.k||1;
 const lod=()=>{const s=svg.node().clientWidth/880;svg.attr('data-lod',s<.3?'far':s<1.5?'mid':'near')};
 function setK(k,px,py){k=Math.max(1,Math.min(4,k));const n=svg.node(),w0=n.clientWidth,h0=n.clientHeight;st.k=k;
  if(!w0||!h0){svg.style('width',(k*100)+'%');return}
  if(px==null){px=stage.clientWidth/2;py=stage.clientHeight/2}
  const fx=(stage.scrollLeft+px)/w0,fy=(stage.scrollTop+py)/h0;svg.style('width',(k*100)+'%');
  stage.scrollLeft=fx*n.clientWidth-px;stage.scrollTop=fy*n.clientHeight-py;lod()}
 function show(d){const n=svg.node();stage.scrollLeft=d.c.x/880*n.clientWidth-stage.clientWidth/2;stage.scrollTop=d.c.y/VH*n.clientHeight-stage.clientHeight/2}
 const zc=f=>{const d=sel(),n=svg.node();let px,py;if(d){px=d.c.x/880*n.clientWidth-stage.scrollLeft;py=d.c.y/VH*n.clientHeight-stage.scrollTop;if(px<0||py<0||px>stage.clientWidth||py>stage.clientHeight){show(d);px=stage.clientWidth/2;py=stage.clientHeight/2}}setK(st.k*f,px,py)};
 zb('+','Zoom in on the selected day',()=>zc(1.4));zb('−','Zoom out',()=>zc(1/1.4));zb('Fit','Show the whole calendar',()=>{setK(1,0,0);stage.scrollLeft=0;stage.scrollTop=0});
 let pd=0,pk=1;
 stage.addEventListener('touchstart',ev=>{if(ev.touches.length===2){pd=Math.hypot(ev.touches[0].clientX-ev.touches[1].clientX,ev.touches[0].clientY-ev.touches[1].clientY);pk=st.k}},{passive:true});
 stage.addEventListener('touchmove',ev=>{if(ev.touches.length===2&&pd){ev.preventDefault();const t=ev.touches,dd=Math.hypot(t[0].clientX-t[1].clientX,t[0].clientY-t[1].clientY),r=stage.getBoundingClientRect();setK(pk*dd/pd,(t[0].clientX+t[1].clientX)/2-r.left,(t[0].clientY+t[1].clientY)/2-r.top)}},{passive:false});
 stage.addEventListener('touchend',()=>{pd=0});
 stage.addEventListener('wheel',ev=>{if(ev.ctrlKey||ev.metaKey){ev.preventDefault();const r=stage.getBoundingClientRect();setK(st.k*Math.exp(-ev.deltaY*.01),ev.clientX-r.left,ev.clientY-r.top)}},{passive:false});
 setK(st.k>1?st.k:Math.max(1,Math.min(3,640/Math.max(300,stage.clientWidth||600))));
 apply();applyOp();
 const lastRun=days.map((x,i)=>[x,i]).filter(x=>x[0].runs.length).slice(-1)[0];pick(st.sel!=null&&days[st.sel]?st.sel:(lastRun?lastRun[1]:days.length-1));
 {const d0=sel();if(d0){show(d0);lod()}}
});
dash.draw('extra',el=>{const sec=el.closest('details'),types=rt.exTypes(),s=rt.sum();if(sec)sec.hidden=!types.length;if(!types.length||!s){el.textContent='—';return}
 const DAY=864e5,D=x=>Date.parse(x+'T00:00:00Z'),iso=t=>new Date(t).toISOString().slice(0,10),mon=x=>iso(D(x)-((new Date(D(x)).getUTCDay()+6)%7)*DAY);
 const all=rt.exRows(),out=[];
 types.forEach(t=>{const box=mk('div','ex');box.setAttribute('data-sport-only',rt.exSlug(t));
  const rows=all.filter(r=>r.type===t),win=rt.W(rows),useKm=rows.filter(r=>r.km>0).length>=rows.length/2,unit=useKm?'km':'min',val=r=>useKm?(r.km||0):r.min;
  box.append(mk('h3',null,rt.exName(t)));
  if(!win.length){box.append(mk('p','note','No '+t.toLowerCase()+' sessions in this window.'));out.push(box);return}
  const last=rows.slice().sort((a,b)=>a.date<b.date?1:-1)[0],wk0=mon(s.asof);
  const weeks={};rows.forEach(r=>{const w=mon(r.date);(weeks[w]=weeks[w]||{n:0,v:0,min:0});weeks[w].n++;weeks[w].v+=val(r);weeks[w].min+=r.min});
  const prev=[1,2,3,4].map(i=>(weeks[iso(D(wk0)-7*i*DAY)]||{v:0}).v),avg4=d3.mean(prev),now=(weeks[wk0]||{v:0,n:0});
  const f=v=>useKm?(Math.round(v*10)/10):Math.round(v);
  const strip=mk('div','strip');const tile=(lab,big,u,sub)=>{const x=mk('div','tile'),b=mk('div','big');b.append(document.createTextNode(big));if(u)b.append(document.createTextNode(' '),mk('span','unit',u));x.append(mk('div','lab',lab),b,mk('div','sub',sub));return x};
  strip.append(tile('Latest session, '+rt.md(last.date),last.km>0?String(last.km):String(Math.round(last.min)),last.km>0?'km':'min',rt.exLine(last)),
   tile('This week so far',String(f(now.v)),unit,(now.n||0)+' session'+(now.n===1?'':'s')+' · average of the 4 weeks before: '+f(avg4)+' '+unit),
   tile('In this window',String(win.length),'sessions',f(d3.sum(win,val))+' '+unit+' · '+Math.round(d3.sum(win,r=>r.min)/60)+' h'+(d3.mean(win.filter(r=>r.hr>0),r=>r.hr)?' · average HR '+Math.round(d3.mean(win.filter(r=>r.hr>0),r=>r.hr)):'')));
  box.append(strip);
  const ch=mk('div','chart');box.append(mk('p','note','Weekly '+(useKm?'distance, km':'time, minutes')+'. The last bar is the week so far.'),ch);out.push(box);
  const first=mon(win.map(r=>r.date).sort()[0]),wr=[];for(let t2=D(first);t2<=D(wk0);t2+=7*DAY){const w=iso(t2),o=weeks[w]||{n:0,v:0};wr.push({week:w,v:f(o.v),n:o.n,partial:w===wk0})}
  ch._draw=()=>{const H=240,m={l:36,r:10,t:22,b:30},b=rt.base(ch,H,'Weekly '+t.toLowerCase()+' '+unit),W=b.W,svg=b.svg;
   const x=d3.scaleBand().domain(wr.map(r=>r.week)).range([m.l,W-m.r]).padding(.2),y=d3.scaleLinear().domain([0,(d3.max(wr,r=>r.v)||1)*1.15]).range([H-m.b,m.t]);
   rt.grid(svg,y,4,W,m);const step=Math.max(1,Math.ceil(wr.length/Math.floor((W-m.l)/58)));
   wr.forEach((r,i)=>{if(i%step===0||i===wr.length-1)svg.append('text').attr('x',x(r.week)+x.bandwidth()/2).attr('y',H-10).attr('text-anchor','middle').style('fill','var(--cds-text-secondary)').style('font-size','12px').text(rt.md(r.week))});
   svg.selectAll('rect').data(wr).join('rect').attr('x',r=>x(r.week)).attr('width',x.bandwidth()).attr('y',r=>y(r.v)).attr('height',r=>y(0)-y(r.v)).attr('rx',2).style('fill',dash.colors[2]||dash.colors[0]).style('opacity',r=>r.partial?.5:1);
   ch.replaceChildren(svg.node());const tp=rt.tip(ch);svg.selectAll('rect').on('mousemove',(ev,r)=>tp.show(ev,rt.md(r.week)+': '+r.v+' '+unit+', '+r.n+' session'+(r.n===1?'':'s')+(r.partial?' (so far)':''))).on('mouseleave',tp.hide)}});
 el.replaceChildren(...out);out.forEach(b=>{const c=b.querySelector('.chart');if(c&&c._draw)c._draw()})});
dash.draw('weekly',el=>{if(!need(el,'weekly'))return;const s=rt.sum(),rows=rt.W(dash.data('weekly').data,'week'),H=300,m={l:36,r:10,t:22,b:30};
 const b=rt.base(el,H,'Weekly run kilometres'),W=b.W,svg=b.svg;
 const x=d3.scaleBand().domain(rows.map(r=>r.week)).range([m.l,W-m.r]).padding(.2);
 const y=d3.scaleLinear().domain([0,Math.max(d3.max(rows,r=>r.km),s.w28)*1.15]).range([H-m.b,m.t]);
 rt.grid(svg,y,4,W,m);
 const step=Math.max(1,Math.ceil(rows.length/Math.floor((W-m.l)/58)));
 rows.forEach((r,i)=>{if(i%step===0||i===rows.length-1)svg.append('text').attr('x',x(r.week)+x.bandwidth()/2).attr('y',H-10).attr('text-anchor','middle').style('fill','var(--cds-text-secondary)').style('font-size','12px').text(rt.md(r.week))});
 svg.selectAll('rect').data(rows).join('rect').attr('x',r=>x(r.week)).attr('width',x.bandwidth()).attr('y',r=>y(r.km)).attr('height',r=>y(0)-y(r.km)).attr('rx',2).style('fill',dash.colors[0]).style('opacity',r=>r.partial?.5:1);
 svg.selectAll('.v').data(rows.filter(r=>r.km>0)).join('text').attr('x',r=>x(r.week)+x.bandwidth()/2).attr('y',r=>y(r.km)-5).attr('text-anchor','middle').style('fill','var(--color-fg)').style('font-size','12px').style('font-variant-numeric','tabular-nums').text(r=>r.km);
 svg.append('line').attr('x1',m.l).attr('x2',W-m.r).attr('y1',y(s.w28)).attr('y2',y(s.w28)).style('stroke','var(--cds-chart-reference)').style('stroke-dasharray','5 4').style('stroke-width',1.5);
 svg.append('text').attr('x',m.l+4).attr('y',y(s.w28)-5).style('fill','var(--cds-text-secondary)').style('font-size','12px').text('28-day weekly avg '+s.w28);
 el.replaceChildren(svg.node());const t=rt.tip(el);
 svg.selectAll('rect').on('mousemove',(ev,r)=>t.show(ev,rt.md(r.week)+': '+r.km+' km, '+r.runs+' runs'+(r.partial?' (so far)':''))).on('mouseleave',t.hide)});

dash.draw('eff',el=>{if(!need(el,'weekly'))return;const rows=rt.W(dash.data('weekly').data,'week'),H=280,m={l:40,r:14,t:16,b:30};
 const pts=rows.filter(r=>r.eff!=null);if(!pts.length){el.textContent='—';return}
 const b=rt.base(el,H,'Weekly run efficiency in watts per heartbeat'),W=b.W,svg=b.svg;
 const x=d3.scalePoint().domain(rows.map(r=>r.week)).range([m.l,W-m.r]);
 const lo=Math.floor(d3.min(pts,r=>r.eff)*10-1)/10,hi=Math.ceil(d3.max(pts,r=>r.eff)*10+1)/10;
 const y=d3.scaleLinear().domain([lo,hi]).range([H-m.b,m.t]);
 rt.grid(svg,y,4,W,m,v=>v.toFixed(2));
 const step=Math.max(1,Math.ceil(rows.length/Math.floor((W-m.l)/58)));
 rows.forEach((r,i)=>{if(i%step===0||i===rows.length-1)svg.append('text').attr('x',x(r.week)).attr('y',H-10).attr('text-anchor','middle').style('fill','var(--cds-text-secondary)').style('font-size','12px').text(rt.md(r.week))});
 svg.append('path').datum(rows).attr('d',d3.line().defined(r=>r.eff!=null).x(r=>x(r.week)).y(r=>y(r.eff))).style('fill','none').style('stroke',dash.colors[0]).style('stroke-width',2);
 svg.selectAll('circle').data(pts).join('circle').attr('cx',r=>x(r.week)).attr('cy',r=>y(r.eff)).attr('r',5).style('fill',dash.colors[0]).style('opacity',r=>r.partial?.5:1);
 el.replaceChildren(svg.node());const t=rt.tip(el);
 svg.selectAll('circle').on('mousemove',(ev,r)=>t.show(ev,rt.md(r.week)+': '+r.eff.toFixed(2)+' W per bpm'+(r.partial?' (so far)':''))).on('mouseleave',t.hide)});

window.rt.scatterT=(el,rows,st,yk,ak,bk,label,yfmt,tipfn)=>{
 const H=300,m={l:48,r:18,t:16,b:44},b=rt.base(el,H,label),W=b.W,svg=b.svg;
 const x=d3.scaleLinear().domain([d3.min(rows,r=>r.temp)-1,d3.max(rows,r=>r.temp)+1]).range([m.l,W-m.r-8]);
 const lo=d3.min(rows,r=>r[yk]),hi=d3.max(rows,r=>r[yk]),pad=(hi-lo)*.15||1;
 const y=d3.scaleLinear().domain([lo-pad,hi+pad]).range([H-m.b,m.t]);
 rt.grid(svg,y,5,W,m,yfmt);
 x.ticks(Math.max(3,Math.floor(W/70))).forEach(v=>svg.append('text').attr('x',x(v)).attr('y',H-24).attr('text-anchor','middle').style('fill','var(--cds-text-secondary)').style('font-size','12px').text(v));
 svg.append('text').attr('x',(m.l+W-m.r)/2).attr('y',H-6).attr('text-anchor','middle').style('fill','var(--cds-text-secondary)').style('font-size','12px').text('Run temperature, °C');
 const x0=x.domain()[0],x1=x.domain()[1];
 const fl=rt.fit(rows,yk);if(fl)svg.append('line').attr('x1',x(x0)).attr('x2',x(x1)).attr('y1',y(fl.a+fl.b*x0)).attr('y2',y(fl.a+fl.b*x1)).style('stroke','var(--cds-chart-reference)').style('stroke-dasharray','5 4').style('stroke-width',1.5);
 const last=d3.max(rows,r=>r.date);
 svg.selectAll('path.h').data(rows).join('path').attr('class','h').attr('d',r=>rt.hexp(x(r.temp),y(r[yk]),r.date===last?13:10)).style('fill',r=>rt.shoeCol(r.shoe)).style('fill-opacity',.9).style('stroke',r=>r.date===last?'var(--color-fg)':'none').style('stroke-width',2);
 el.replaceChildren(svg.node());const t=rt.tip(el);
 svg.selectAll('path.h').on('mousemove',(ev,r)=>t.show(ev,rt.md(r.date)+': '+tipfn(r)+', '+r.temp+' °C, '+r.km+' km, '+r.shoe)).on('mouseleave',t.hide)};
dash.draw('pw',el=>{if(!need(el,'powerTemp','tempStats'))return;const st=dash.data('tempStats').data[0];
 rt.scatterT(el,rt.W(dash.data('powerTemp').data),st,'power','interceptPower','slopePower','Average run power against run temperature',v=>v+' W',r=>r.power+' W')});
dash.draw('ew',el=>{if(!need(el,'powerTemp','tempStats'))return;const st=dash.data('tempStats').data[0];
 rt.scatterT(el,rt.W(dash.data('powerTemp').data),st,'eff','interceptEff','slopeEff','Watts per bpm against run temperature',v=>v.toFixed(2),r=>r.eff.toFixed(2)+' W per bpm')});
dash.draw('pwtxt',el=>{const g=dash.data('powerTemp');if(g.status!=='ok'||!g.data){el.textContent='—';return}const P=rt.W(g.data),fp=rt.fit(P,'power'),fe=rt.fit(P,'eff'),fc=rt.fit(P,'pace');if(!fp||!fe||!fc){el.textContent='Too few runs with a logged temperature in this window ('+P.length+').';return}
 const r2=x=>Math.round(x*100)/100,s={n:P.length,slopePower:r2(fp.b),rPower:r2(fp.r),slopeEff:Math.round(fe.b*1000)/1000,rEff:r2(fe.r),slopePace:r2(fc.b),rPace:r2(fc.r)};
 const link=r=>Math.abs(r)<.2?'no real link':Math.abs(r)<.4?'a weak link':'a clear link',dir=(v,up,down)=>v>0?up:down;
 el.textContent='Across '+s.n+' runs with a logged temperature: each degree warmer goes with '+(Math.round(Math.abs(s.slopePower)*10)/10)+' W '+dir(s.slopePower,'more','less')+' power ('+link(s.rPower)+'), '+(Math.abs(s.rEff)<.2?'no real change in watts per beat':(Math.round(Math.abs(s.slopeEff)*1000)/1000)+' '+dir(s.slopeEff,'more','fewer')+' watts per beat ('+link(s.rEff)+')')+' and pace '+(Math.round(Math.abs(s.slopePace)*10)/10)+' s/km '+dir(s.slopePace,'slower','faster')+' ('+link(s.rPace)+').'});

rt.paceSel=()=>{let c='',e='all';try{c=localStorage.getItem('compound-pace-cls')||'';e=localStorage.getItem('compound-pace-eff')||'all'}catch(x){}return {cls:c,eff:e}};
dash.draw('five',el=>{if(!need(el,'five'))return;const all=rt.W(dash.data('five').data),H=320,m={l:44,r:14,t:16,b:30};
 /* classes present in this window, shortest first; default is the class holding 5 km */
 const byCls={};all.forEach(r=>{(byCls[r.cls]=byCls[r.cls]||[]).push(r.km)});
 const classes=Object.keys(byCls).sort((a,b)=>d3.min(byCls[a])-d3.min(byCls[b]));
 const sel=rt.paceSel(),def=(CFG.classOf?CFG.classOf(5):classes[0]);
 const cls=(sel.cls==='all'||classes.includes(sel.cls))?sel.cls:classes.includes(def)?def:classes[0],eff=['all','easy','moderate','hard'].includes(sel.eff)?sel.eff:'all';
 const inC=r=>cls==='all'||r.cls===cls,rows=all.filter(r=>inC(r)&&(eff==='all'||r.band===eff));
 const save=(k,v)=>{try{localStorage.setItem(k,v)}catch(x){}if(rt._re.five)rt._re.five()};
 const ctl=mk('div','pk-ctl');
 const seg=(label,opts,cur,key)=>{const g=mk('div','pk-seg');opts.forEach(([v,t])=>{const n=(key==='compound-pace-cls'?all.filter(r=>(v==='all'||r.cls===v)&&(eff==='all'||r.band===eff)):all.filter(r=>inC(r)&&(v==='all'||r.band===v))).length;const b=mk('button',null,t+' ('+n+')');b.type='button';b.setAttribute('aria-pressed',String(v===cur));b.addEventListener('click',()=>save(key,v));g.append(b)});const w=mk('span','pk-sl');w.append(mk('span',null,label),g);return w};
 const sh=c=>c.replace('under ','<').replace(' to ','–').replace(' km','');ctl.append(seg('Distance, km',[['all','All'],...classes.map(c=>[c,sh(c)])],cls,'compound-pace-cls'),seg('Effort',[['all','All'],['easy','Easy'],['moderate','Moderate'],['hard','Hard']],eff,'compound-pace-eff'));
 const what=(eff==='all'?'':eff+' ')+(cls==='all'?'':cls+' ')+'runs';
 if(rows.length<2){const p=mk('p','note',rows.length?'Only one '+what+' in this window.':'No '+what+' in this window.');el.replaceChildren(ctl,p);return}
 const b=rt.base(el,H,'Pace of every '+what+' over time'),W=b.W,svg=b.svg;
 const T=r=>new Date(r.date+'T00:00:00Z');
 const x=d3.scaleUtc().domain(d3.extent(rows,T)).nice().range([m.l,W-m.r-8]);
 const y=d3.scaleLinear().domain([d3.max(rows,r=>r.pace)+12,d3.min(rows,r=>r.pace)-12]).range([H-m.b,m.t]);
 rt.grid(svg,y,5,W,m,v=>rt.pace(v));
 const span=(x.domain()[1]-x.domain()[0])/864e5,tf=d3.utcFormat(span<150?'%b %-d':'%b %Y');
 x.ticks(Math.max(2,Math.floor(W/110))).forEach(v=>svg.append('text').attr('x',x(v)).attr('y',H-10).attr('text-anchor','middle').style('fill','var(--cds-text-secondary)').style('font-size','12px').text(tf(v)));
 const cut=new Date(CFG.cut+'T00:00:00Z'),xs=x.range(),med=a=>a.length?d3.median(a):null;
 [[med(rows.filter(r=>!r.block).map(r=>r.pace)),xs[0],x(cut)-4,0],[med(rows.filter(r=>r.block).map(r=>r.pace)),Math.max(xs[0],x(cut)),xs[1],1]].forEach(a=>{if(a[0]!=null&&a[2]>a[1]+2){svg.append('line').attr('x1',a[1]).attr('x2',a[2]).attr('y1',y(a[0])).attr('y2',y(a[0])).style('stroke',dash.colors[a[3]]).style('stroke-dasharray','5 4').style('stroke-width',1.5);svg.append('text').attr('x',a[1]+4).attr('y',y(a[0])-5).style('fill','var(--cds-text-secondary)').style('font-size','12px').text('median '+rt.pace(Math.round(a[0])))}});
 let trendTxt=''; if(rows.length>=3){const P=rows.map(r=>[+T(r)/864e5,r.pace]),n=P.length,mx=d3.mean(P,q=>q[0]),my=d3.mean(P,q=>q[1]);let sxy=0,sxx=0,syy=0;P.forEach(q=>{sxy+=(q[0]-mx)*(q[1]-my);sxx+=(q[0]-mx)**2;syy+=(q[1]-my)**2});
  if(sxx>0){const bb=sxy/sxx,rr=syy>0?sxy/Math.sqrt(sxx*syy):0,d0=d3.min(P,q=>q[0]),d1=d3.max(P,q=>q[0]),f=d=>my+bb*(d-mx),X=d=>x(new Date(d*864e5));
   svg.append('line').attr('x1',X(d0)).attr('x2',X(d1)).attr('y1',y(f(d0))).attr('y2',y(f(d1))).style('stroke','var(--color-fg)').style('stroke-opacity',.35).style('stroke-width',1.25).style('stroke-dasharray','2 4').style('stroke-linecap','round');
   const m30=Math.round(Math.abs(bb*30)),txt=Math.abs(rr)<.2||m30<1?'trend: no clear change':'trend: '+m30+' s/km '+(bb<0?'faster':'slower')+' a month'+(Math.abs(rr)<.4?' (weak)':'');
   trendTxt=txt[0].toUpperCase()+txt.slice(1)+', across '+n+' runs (dotted line).'}}
 const lt=d3.max(rows,r=>+T(r));
 svg.selectAll('circle').data(rows).join('circle').attr('cx',r=>x(T(r))).attr('cy',r=>y(r.pace)).attr('r',r=>+T(r)===lt?9:6).style('fill',r=>dash.colors[r.block?1:0]).style('fill-opacity',.85).style('stroke',r=>+T(r)===lt?'var(--color-fg)':'none').style('stroke-width',2);
 const l=rows.find(r=>+T(r)===lt);if(l)svg.append('text').attr('x',x(T(l))-12).attr('y',y(l.pace)-12).attr('text-anchor','end').style('fill','var(--color-fg)').style('font-size','13px').text('Latest '+rt.pace(l.pace));
 el.replaceChildren(ctl,...(trendTxt?[mk('p','note',trendTxt)]:[]),svg.node());const t=rt.tip(el);
 const effTxt=r=>r.band==null?'effort unknown':r.by==='rating'?r.band+' (rated '+r.eff+')':r.band+' (by heart rate, '+r.hr+' bpm)';
 svg.selectAll('circle').on('mousemove',(ev,r)=>t.show(ev,rt.md(r.date)+': '+r.km.toFixed(1)+' km, '+rt.pace(r.pace)+' /km'+(r.power>0?', '+r.power+' W':'')+(r.shoe?', '+r.shoe:'')+'; '+effTxt(r))).on('mouseleave',t.hide)});

dash.draw('shoes',el=>{if(!need(el,'runs'))return;
 /* shoe tracker over the whole log (not the window): the km entered in Settings on its date, plus noted and likely km from runs after it, and the retire line from Settings */
 const info=CFG.shoeInfo||{},S={};let none=0,noneKm=0;const asof=Date.parse(CFG.asof+'T00:00:00Z');
 dash.data('runs').data.forEach(r=>{const km=+r.distance_km||0;if(!r.shoe){none++;noneKm+=km;return}const o=S[r.shoe]=S[r.shoe]||{n:0,since:0,had:0,noted:0,likely:0,first:r.date,last:r.date,recent:0};
  const as=(info[r.shoe]||{}).asOf,counted=as&&(r.start?r.date+'T'+r.start<=as:r.date<=as.slice(0,10));o.n++;
  if(counted){if(r.shoe_src!=='likely')o.had+=km}else{o.since++;o[r.shoe_src==='likely'?'likely':'noted']+=km}if(r.date<o.first)o.first=r.date;if(r.date>o.last)o.last=r.date;if(Date.parse(r.date+'T00:00:00Z')>asof-28*864e5)o.recent+=km});
 Object.keys(info).forEach(n=>{if(!S[n])S[n]={n:0,since:0,had:0,noted:0,likely:0,first:null,last:null,recent:0}});
 const names=Object.keys(S).sort((a,b)=>((info[a]||{}).retired?1:0)-((info[b]||{}).retired?1:0)||(S[b].last||'').localeCompare(S[a].last||''));
 if(!names.length){el.replaceChildren(mk('p','note','No shoes yet. Note a shoe on a run (Notes), or add shoes in Settings.'));return}
 const wrap=mk('div','shoe-list'),scale=Math.max(1,...names.map(n=>{const i=info[n]||{};return Math.max(+i.retireKm||0,(+i.before||0)+S[n].noted+S[n].likely)}));
 names.forEach(n=>{const o=S[n],i=info[n]||{},before=+i.before||0,tot=before+o.noted+o.likely,cap=+i.retireKm||0,row=mk('div','shoe-row'+(i.retired?' retired':''));
  const roles=[i.rot?'rotation':'',i.cold?'cold':'',i.retired?'retired':''].filter(Boolean).join(', ');
  const head=mk('div','shoe-head');const sw=mk('span','shoe-sw');sw.style.background=rt.shoeCol(n);head.append(sw,mk('b','',n),mk('span','shoe-roles',roles));
  const bar=mk('div','shoe-bar');
  [[before,'before'],[o.noted,'noted'],[o.likely,'likely']].forEach(([v,c])=>{if(v>0){const seg=mk('span','seg '+c);seg.style.width=(v/scale*100)+'%';if(c!=='before')seg.style.background=rt.shoeCol(n);bar.append(seg)}});
  if(cap){const m=mk('span','cap');m.style.left=Math.min(100,cap/scale*100)+'%';m.title='Retire at '+cap+' km';bar.append(m)}
  const txt=Math.round(tot)+' km'+(cap?' of '+cap+(tot>=cap?' · past the retire line':' · '+Math.round(cap-tot)+' km to go'):'')
   +' · '+o.n+' run'+(o.n===1?'':'s')+' logged'+(o.likely>0?' ('+Math.round(o.likely)+' km likely, not noted)':'')+(before?' · '+before+' km'+(i.asOf?' on '+rt.md(i.asOf.slice(0,10)):'')+(o.since?' + '+Math.round(o.noted+o.likely)+' km since':', no runs since'):'')
   +(o.last?' · last '+rt.md(o.last)+', '+Math.round(o.recent)+' km in the last 4 weeks':' · not run in yet');
  row.append(head,bar,mk('div','m',txt));if(before&&o.had>before+1)row.append(mk('div','m shoe-warn','Check this one: runs noted with this shoe up to '+rt.md(i.asOf.slice(0,10))+' add up to '+Math.round(o.had)+' km, more than the '+before+' km entered.'));wrap.append(row)});
 const hasRoles=Object.values(info).some(i=>i.rot||i.cold);
 const foot=none?mk('p','note',none+' run'+(none===1?'':'s')+' ('+Math.round(noneKm)+' km) have no shoe. '+(hasRoles?'Likely shoes start from your first run with a shoe noted, so earlier runs stay blank; a shoe’s “km so far” in Settings covers them.':'Mark shoes as rotation or cold in Settings and runs from your first noted shoe on get a likely shoe.')):'';
 el.replaceChildren(wrap,...(foot?[foot]:[]))});

dash.draw('swim',el=>{if(!need(el,'swimsTyped'))return;const s=rt.sum(),rows=rt.W(dash.data('swimsTyped').data).filter(r=>r.swolf!=null&&r.dist>=950&&r.dist<=1100),H=320,m={l:40,r:14,t:16,b:30};
 if(!rows.length){el.textContent='—';return}
 const b=rt.base(el,H,'Average SWOLF of each 1000 m swim over time'),W=b.W,svg=b.svg;
 const T=r=>new Date(r.date+'T00:00:00Z'),cut=new Date(CFG.cut+'T00:00:00Z');
 const x=d3.scaleUtc().domain(d3.extent(rows,T)).nice().range([m.l,W-m.r-8]);
 const y=d3.scaleLinear().domain([d3.max(rows,r=>r.swolf)+.6,d3.min(rows,r=>r.swolf)-.6]).range([H-m.b,m.t]);
 rt.grid(svg,y,5,W,m);
 x.ticks(Math.max(2,Math.floor(W/110))).forEach(v=>svg.append('text').attr('x',x(v)).attr('y',H-10).attr('text-anchor','middle').style('fill','var(--cds-text-secondary)').style('font-size','12px').text(d3.utcFormat('%b %Y')(v)));
 const xs=x.range();
 [[s.swolfBefore,xs[0],x(cut)-4,0],[s.swolfBlock,x(cut),xs[1],1]].forEach(a=>{if(a[0]!=null&&a[2]>a[1]+2){svg.append('line').attr('x1',a[1]).attr('x2',a[2]).attr('y1',y(a[0])).attr('y2',y(a[0])).style('stroke',dash.colors[a[3]]).style('stroke-dasharray','5 4').style('stroke-width',1.5);svg.append('text').attr('x',a[1]+4).attr('y',y(a[0])+16).style('fill','var(--cds-text-secondary)').style('font-size','12px').text('median '+a[0])}});
 const last=d3.max(rows,r=>+T(r));
 svg.selectAll('circle').data(rows).join('circle').attr('cx',r=>x(T(r))).attr('cy',r=>y(r.swolf)).attr('r',r=>+T(r)===last?8:6)
  .style('fill',r=>(r.lane==='shared'||r.lane==='busy')?'none':dash.colors[T(r)>=cut?1:0]).style('fill-opacity',r=>r.lane==='clear'?.9:.45).style('stroke',r=>dash.colors[T(r)>=cut?1:0]).style('stroke-width',r=>(r.lane==='shared'||r.lane==='busy')?2.5:0);
 el.replaceChildren(svg.node());const t=rt.tip(el);
 svg.selectAll('circle').on('mousemove',(ev,r)=>t.show(ev,rt.md(r.date)+': SWOLF '+r.swolf+', HR '+r.hr+', '+(r.lane==='unknown'?'lane not recorded':r.lane+' lane'))).on('mouseleave',t.hide)});

dash.draw('lead',el=>{if(!need(el,'runs','swims','other'))return;
 /* What came before each session: pick the session kind and the activity on the day before.
    Runs: average power, compared within their most common distance class. Swims: SWOLF, clear lanes only.
    Other main activities: speed when they carry a distance, otherwise minutes. */
 const num=v=>v===''||v==null||!Number.isFinite(+v)?null:+v,T=s=>new Date(s+'T00:00:00Z'),dayMs=864e5,prev=d=>new Date(+T(d)-dayMs).toISOString().slice(0,10);
 const RU=dash.data('runs').data,SWM=dash.data('swims').data,OT=dash.data('other').data,mains=rt.exTypes?rt.exTypes():[],mainSet=new Set(mains);
 const days=k=>{const m=new Set();(k==='run'?RU:k==='swim'?SWM:OT.filter(r=>r.type===k)).forEach(r=>m.add(r.date));return m};
 const cls=CFG.classOf||(()=>'all');
 const rowsOf=k=>k==='run'?RU.map(r=>({date:r.date,v:num(r.avg_power_w),km:num(r.distance_km),shoe:r.shoe||'',cls:num(r.distance_km)?cls(+r.distance_km):''})).filter(r=>r.v>0)
  :k==='swim'?SWM.map(r=>({date:r.date,v:num(r.avg_swolf),m:num(r.distance_m),lane:r.lane||''})).filter(r=>r.v>0)
  :(()=>{const X=OT.filter(r=>r.type===k).map(r=>({date:r.date,km:num(r.distance_km),min:num(r.minutes)})).filter(r=>r.min>0),D=X.filter(r=>r.km>0);
   /* speed when the activity carries distance (sessions without one are left out), otherwise minutes */
   return D.length?D.map(r=>Object.assign(r,{v:r.km/(r.min/60)})):X.map(r=>Object.assign(r,{v:r.min}))})();
 const kinds=[['run','Run'],['swim','Swim']].concat(mains.map(t=>[t,t]));
 let sel={};try{sel=JSON.parse(localStorage.getItem('compound-before')||'{}')}catch(e){}
 const have=kinds.filter(([k])=>rt.W(rowsOf(k)).length);if(!have.length){el.textContent='—';return}
 const tgt=have.some(([k])=>k===sel.t)?sel.t:have[0][0];
 /* every activity type in your data can be the day before: whatever the exports call it, or what you named it */
 const otherTypes=Array.from(new Set(OT.map(r=>r.type).filter(Boolean))).sort((a,b)=>(mainSet.has(b)-mainSet.has(a))||a.localeCompare(b));
 const priors=[['swim','Swim'],['run','Run']].concat(otherTypes.map(t=>[t,t==='Session'?'Workout (unnamed)':t])).filter(([k])=>days(k).size);
 const pri=priors.some(([k])=>k===sel.p)?sel.p:(priors.find(([k])=>k!==tgt)||priors[0]||[''])[0];
 const save=o=>{try{localStorage.setItem('compound-before',JSON.stringify(Object.assign({t:tgt,p:pri},o)))}catch(e){}if(rt._re.lead)rt._re.lead()};
 const isExtra=tgt!=='run'&&tgt!=='swim';
 let rows=rt.W(rowsOf(tgt)).sort((a,b)=>a.date<b.date?-1:1);
 const PD=days(pri);rows.forEach(r=>{r.after=PD.has(prev(r.date))});
 const seg=(label,opts,cur,key)=>{const g=mk('div','pk-seg');opts.forEach(([v,t])=>{const b=mk('button',null,t);b.type='button';b.setAttribute('aria-pressed',String(v===cur));b.addEventListener('click',()=>save({[key]:v}));g.append(b)});const w=mk('span','pk-sl');w.append(mk('span',null,label),g);return w};
 const ctl=mk('div','pk-ctl');ctl.append(seg('Session',have,tgt,'t'),seg('Day before had',priors,pri,'p'));
 const tName=(have.find(([k])=>k===tgt)||[])[1].toLowerCase(),pName=(priors.find(([k])=>k===pri)||['',''])[1].toLowerCase();
 const unit=tgt==='run'?' W':tgt==='swim'?'':isExtra&&rows.some(r=>r.km>0)?' km/h':' min',lowerBetter=tgt==='swim';
 const metricName=tgt==='run'?'average power':tgt==='swim'?'SWOLF':unit===' km/h'?'speed':'minutes';
 /* the comparison: like with like */
 let pool=rows,scope='';
 if(tgt==='run'){const c={};rows.forEach(r=>{c[r.cls]=(c[r.cls]||0)+1});const top=Object.keys(c).sort((a,b)=>c[b]-c[a])[0];pool=rows.filter(r=>r.cls===top);scope='runs of '+top}
 else if(tgt==='swim'){pool=rows.filter(r=>r.lane==='clear');scope='clear-lane swims'}else scope=tName+' sessions';
 const A=pool.filter(r=>r.after),B=pool.filter(r=>!r.after),mA=d3.mean(A,r=>r.v),mB=d3.mean(B,r=>r.v),f=v=>unit===' km/h'?v.toFixed(1):lowerBetter?v.toFixed(1):Math.round(v);
 const rg=rt.range(),since=rg?'Since '+rt.md(rg.from)+', among':'Among';
 const txt=!A.length||!B.length?'Not enough '+scope+' on both sides in this window: '+A.length+' after a '+pName+' day, '+B.length+' without.'
  :since+' '+pool.length+' '+scope+', the '+A.length+' that followed a '+pName+' day averaged '+f(mA)+unit+(tgt==='run'?' of power':tgt==='swim'?' SWOLF':'')+' and the '+B.length+' that did not averaged '+f(mB)+unit+' ('+rt.sig(lowerBetter||unit===' km/h'?Math.round((mA-mB)*10)/10:Math.round(mA-mB),unit)+(lowerBetter?', lower is better':'')+')'+(Math.min(A.length,B.length)<8?'. With '+Math.min(A.length,B.length)+' in the smaller group, treat this as a lead to check, not a finding.':'.');
 const lede=mk('p','lede',txt);
 if(rows.length<2){el.replaceChildren(ctl,lede);return}
 const H=320,m={l:52,r:14,t:16,b:30},b=rt.base(el,H,metricName+' of each '+tName+' with '+pName+' days marked'),W=b.W,svg=b.svg;
 const x=d3.scaleUtc().domain([T(rows[0].date),new Date(+T(rows[rows.length-1].date)+dayMs)]).range([m.l,W-m.r-8]);
 const lo=d3.min(rows,r=>r.v),hi=d3.max(rows,r=>r.v),pad=(hi-lo)*.15||5;
 const y=d3.scaleLinear().domain(lowerBetter?[hi+pad,lo-pad]:[lo-pad,hi+pad]).range([H-m.b,m.t]);
 rt.grid(svg,y,5,W,m,v=>(unit===' km/h'||lowerBetter?v.toFixed(1):Math.round(v))+unit);
 x.ticks(Math.max(2,Math.floor(W/90))).forEach(v=>svg.append('text').attr('x',x(v)).attr('y',H-10).attr('text-anchor','middle').style('fill','var(--cds-text-secondary)').style('font-size','12px').text(d3.utcFormat('%b %-d')(v)));
 const bw=Math.max(4,x(new Date(+x.domain()[0]+dayMs))-x.range()[0]),dom=x.domain();
 const pdays=Array.from(PD).filter(d=>T(d)>=dom[0]&&T(d)<dom[1]);
 svg.selectAll('rect.s').data(pdays).join('rect').attr('class','s').attr('x',d=>x(T(d))).attr('width',bw).attr('y',m.t).attr('height',H-m.b-m.t).style('fill','#64748b').style('opacity',.18);
 const cx=r=>x(T(r.date))+bw/2,sz=r=>tgt==='run'?6+Math.min(r.km||0,12)*.8:7;
 svg.append('path').datum(rows).attr('d',d3.line().x(cx).y(r=>y(r.v))).style('fill','none').style('stroke','var(--color-border-line)').style('stroke-width',1.5);
 svg.selectAll('circle.r').data(rows.filter(r=>r.after)).join('circle').attr('class','r').attr('cx',cx).attr('cy',r=>y(r.v)).attr('r',r=>sz(r)+5).style('fill','none').style('stroke','#14275c').style('stroke-width',2.5);
 const col=r=>tgt==='run'?rt.shoeCol(r.shoe):tgt==='swim'?'#14b8a6':'#94a3b8',hollow=r=>tgt==='swim'&&r.lane!=='clear';
 svg.selectAll('path.h').data(rows).join('path').attr('class','h').attr('d',r=>rt.hexp(cx(r),y(r.v),sz(r))).style('fill',r=>hollow(r)?'none':col(r)).style('stroke',r=>hollow(r)?col(r):r===rows[rows.length-1]?'var(--color-fg)':'none').style('stroke-width',2).style('fill-opacity',.92);
 const l=rows[rows.length-1];svg.append('text').attr('x',cx(l)-18).attr('y',y(l.v)-14).attr('text-anchor','end').style('fill','var(--color-fg)').style('font-size','13px').text('Latest '+(unit===' km/h'||lowerBetter?l.v.toFixed(1):Math.round(l.v))+unit);
 el.replaceChildren(ctl,lede,svg.node());const t=rt.tip(el);
 svg.selectAll('path.h').on('mousemove',(ev,r)=>t.show(ev,rt.md(r.date)+': '+(unit===' km/h'||lowerBetter?r.v.toFixed(1):Math.round(r.v))+unit+' '+metricName+(tgt==='run'?', '+r.km+' km, '+(r.shoe||'shoe n/a'):tgt==='swim'?', '+(r.lane?r.lane+' lane':'lane not recorded'):'')+(r.after?', '+pName+' the day before':', no '+pName+' the day before'))).on('mouseleave',t.hide)});

window.rt.smo=(a,k)=>a.map((r,i)=>({date:r.date,v:d3.median(a.slice(Math.max(0,i-2),Math.min(a.length,i+3)),q=>q[k])}));
window.rt.bandChart=(el,rows,lk,hk,mk2,label,yfmt,tipfn)=>{const H=300,m={l:52,r:18,t:16,b:30},b=rt.base(el,H,label),W=b.W,svg=b.svg,T=r=>new Date(r.date+'T00:00:00Z');
 const x=d3.scaleUtc().domain(d3.extent(rows,T)).nice().range([m.l,W-m.r-8]);
 const lo=d3.min(rows,r=>r[lk]),hi=d3.max(rows,r=>r[hk]),pad=(hi-lo)*.08||1,y=d3.scaleLinear().domain([hi+pad,lo-pad]).range([H-m.b,m.t]);
 rt.grid(svg,y,5,W,m,yfmt);
 x.ticks(Math.max(2,Math.floor(W/90))).forEach(v=>svg.append('text').attr('x',x(v)).attr('y',H-10).attr('text-anchor','middle').style('fill','var(--cds-text-secondary)').style('font-size','12px').text(d3.utcFormat('%b %-d')(v)));
 const mean=d3.mean(rows,r=>r[mk2]);
 svg.append('path').datum(rows).attr('d',d3.area().curve(d3.curveMonotoneX).x(r=>x(T(r))).y0(r=>y(r[lk])).y1(r=>y(r[hk]))).style('fill','var(--gapc)').style('opacity',.2);
 svg.append('line').attr('x1',m.l).attr('x2',W-m.r).attr('y1',y(mean)).attr('y2',y(mean)).style('stroke','var(--cds-chart-reference)').style('stroke-dasharray','5 4').style('stroke-width',1.5);
 svg.append('text').attr('x',W-m.r-4).attr('y',y(mean)-5).attr('text-anchor','end').style('fill','var(--cds-text-secondary)').style('font-size','12px').text('overall average '+yfmt(mean));
 svg.append('path').datum(rt.smo(rows,mk2)).attr('d',d3.line().curve(d3.curveMonotoneX).x(r=>x(T(r))).y(r=>y(r.v))).style('fill','none').style('stroke','var(--gapc)').style('stroke-width',2.75).style('stroke-linecap','round');
 svg.append('text').attr('x',m.l+6).attr('y',m.t+12).style('fill','var(--cds-text-secondary)').style('font-size','11px').text('Band: best to worst. Line: overall, median of 5. Dots: swims.');
 svg.selectAll('circle.p').data(rows).join('circle').attr('class','p').attr('cx',r=>x(T(r))).attr('cy',r=>y(r[mk2])).attr('r',3.5).style('fill','var(--gapc)').style('opacity',.55);
 const last=rows[rows.length-1];if(last)svg.append('circle').attr('cx',x(T(last))).attr('cy',y(last[mk2])).attr('r',9).style('fill','none').style('stroke','var(--color-fg)').style('stroke-width',1.5).style('stroke-dasharray','3 3');
 el.replaceChildren(svg.node());const t=rt.tip(el);svg.selectAll('circle.p').on('mousemove',(ev,r)=>t.show(ev,rt.md(r.date)+': '+tipfn(r))).on('mouseleave',t.hide)};
window.rt.peakChart=(el,rows,pk,vk,label,yfmt,inv,tipfn,opts)=>{opts=opts||{};const PC=opts.col||'#16a85a';
 const H=324,m={l:52,r:78,t:44,b:30},b=rt.base(el,H,label),W=b.W,svg=b.svg,T=r=>new Date(r.date+'T00:00:00Z');
 const ext=d3.extent(rows,T),DAY=864e5,SW=rt.stretchWeeks(),split=SW>0&&!!ext[0]&&(ext[1]-ext[0])>(SW*7+21)*DAY,cut=split?new Date(+ext[1]-SW*7*DAY):null;
 /* the last N weeks (the stretch slider; 0 turns it off) get 60% of the width when the window is at least 3 weeks longer; older sessions are squeezed into the rest, and the join is marked */
 const x=split?d3.scaleUtc().domain([new Date(+ext[0]-2*DAY),cut,new Date(+ext[1]+2*DAY)]).range([m.l,m.l+(W-m.r-8-m.l)*.4,W-m.r-8]):d3.scaleUtc().domain(ext).nice().range([m.l,W-m.r-8]);
 const vals=rows.flatMap(r=>[r[pk],r[vk]]).filter(v=>v!=null),lo=d3.min(vals),hi=d3.max(vals),pad=(hi-lo)*.1||1;
 const y=d3.scaleLinear().domain(inv?[hi+pad,lo-pad]:[lo-pad,hi+pad]).range([H-m.b,m.t]);
 rt.grid(svg,y,5,W,m,yfmt);
 const dom=x.domain();CFG.blocks.filter(bk=>bk.type==='injured').forEach(bk=>{const i0=new Date(bk.from+'T00:00:00Z'),i1=new Date((bk.to||CFG.asof)+'T00:00:00Z');if(i1>dom[0]&&i0<dom[1]){const a=x(i0<dom[0]?dom[0]:i0),c=x(i1>dom[1]?dom[1]:i1);svg.append('rect').attr('x',a).attr('width',c-a).attr('y',m.t).attr('height',H-m.b-m.t).style('fill','var(--color-border-line)').style('opacity',.35)}})
 if(split){const xc=x(cut);svg.append('rect').attr('x',xc).attr('width',W-m.r-8-xc).attr('y',m.t).attr('height',H-m.b-m.t).style('fill','var(--cds-chart-reference)').style('opacity',.06);
  svg.append('line').attr('x1',xc).attr('x2',xc).attr('y1',m.t).attr('y2',H-m.b).style('stroke','var(--cds-text-secondary)').style('stroke-dasharray','2 4').style('stroke-width',1.25);
  svg.append('text').attr('x',xc-4).attr('y',32).attr('text-anchor','end').style('fill','var(--cds-text-secondary)').style('font-size','11px').text('older, squeezed');
  svg.append('text').attr('x',xc+4).attr('y',32).style('fill','var(--cds-text-secondary)').style('font-size','11px').text('last '+SW+' week'+(SW===1?'':'s')+', stretched')}
 (split?(()=>{const out=[];let lastX=-1e9;d3.utcTicks(x.domain()[0],cut,Math.max(1,Math.floor((x(cut)-m.l)/70))).concat(d3.utcTicks(cut,x.domain()[2],Math.max(2,Math.floor((W-x(cut))/70)))).forEach(v=>{const px=x(v);if(px-lastX>=56){out.push(v);lastX=px}});return out})():x.ticks(Math.max(2,Math.floor(W/90)))).forEach(v=>svg.append('text').attr('x',x(v)).attr('y',H-10).attr('text-anchor','middle').style('fill','var(--cds-text-secondary)').style('font-size','12px').text(d3.utcFormat('%b %-d')(v)));
 const pts=rows.filter(r=>r[pk]!=null),mean=d3.mean(pts,r=>r[pk]);
 svg.append('line').attr('x1',m.l).attr('x2',W-m.r).attr('y1',y(mean)).attr('y2',y(mean)).style('stroke','var(--cds-chart-reference)').style('stroke-dasharray','5 4').style('stroke-width',1.5);
 const avgY=[y(mean)+4];svg.append('text').attr('x',W-m.r+6).attr('y',y(mean)+4).style('fill','var(--cds-text-secondary)').style('font-size','12px').text('avg '+yfmt(mean)).append('title').text((opts.avg||'average peak')+' '+yfmt(mean));
 if(opts.smooth){const med=G=>G.map((r,i)=>({date:r.date,v:d3.median(G.slice(Math.max(0,i-2),Math.min(G.length,i+3)),q=>q[pk])}));(split?[pts.filter(r=>T(r)<cut),pts.filter(r=>T(r)>=cut)]:[pts]).filter(G=>G.length>1).forEach(G=>svg.append('path').datum(med(G)).attr('d',d3.line().curve(d3.curveMonotoneX).x(r=>x(T(r))).y(r=>y(r.v))).style('fill','none').style('stroke','var(--gapc)').style('stroke-width',2.75).style('stroke-linecap','round'));svg.append('text').attr('x',m.l+6).attr('y',14).style('fill','var(--cds-text-secondary)').style('font-size','11px').text('Line: 5-session median'+(split&&W>=480?', each side of the join':'')+'. Dots: sessions.')}else{(split?[pts.filter(r=>T(r)<cut),pts.filter(r=>T(r)>=cut)]:[pts]).filter(G=>G.length>1).forEach(G=>svg.append('path').datum(rt.smo(G,pk)).attr('d',d3.line().curve(d3.curveMonotoneX).x(r=>x(T(r))).y(r=>y(r.v))).style('fill','none').style('stroke',PC).style('stroke-width',2.75).style('stroke-linecap','round').style('opacity',.9));svg.append('text').attr('x',m.l+6).attr('y',14).style('fill','var(--cds-text-secondary)').style('font-size','11px').text('Lines: 5-session median'+(split&&W>=480?', each side of the join':'')+'. Dots: sessions.'+(W>=480?' Dashed: averages.':''))}
 const MODE=opts.smooth||!vk?'pts':rt.peakFill(),FILL=MODE!=='pts',BK=MODE==='mid'&&opts.mid?opts.mid:[pk,vk];
 if(FILL){const both=rows.filter(r=>r[BK[0]]!=null&&r[BK[1]]!=null);if(MODE==='mid'&&both.length<3)svg.append('text').attr('x',m.l+6).attr('y',m.t+16).style('fill','var(--cds-text-secondary)').style('font-size','12px').text('No middle-80% data yet: import your files again once on this version.');(split?[both.filter(r=>T(r)<cut),both.filter(r=>T(r)>=cut)]:[both]).filter(G=>G.length>1).forEach(G=>{const a=rt.smo(G,BK[0]),b=rt.smo(G,BK[1]),band=a.map((p,k)=>({date:p.date,hi:p.v,lo:b[k]?b[k].v:p.v}));
  svg.append('path').datum(band).attr('d',d3.area().curve(d3.curveMonotoneX).x(r=>x(T(r))).y0(r=>y(r.lo)).y1(r=>y(r.hi))).style('fill',PC).style('opacity',.22)})}
 if(vk){const vp=rows.filter(r=>r[vk]!=null);if(vp.length){const vm=d3.mean(vp,r=>r[vk]);
  (split?[vp.filter(r=>T(r)<cut),vp.filter(r=>T(r)>=cut)]:[vp]).filter(G=>G.length>1).forEach(G=>svg.append('path').datum(rt.smo(G,vk)).attr('d',d3.line().curve(d3.curveMonotoneX).x(r=>x(T(r))).y(r=>y(r.v))).style('fill','none').style('stroke','var(--valc)').style('stroke-width',2.5).style('stroke-linecap','round').style('opacity',.75));
  svg.append('line').attr('x1',m.l).attr('x2',W-m.r).attr('y1',y(vm)).attr('y2',y(vm)).style('stroke','var(--valc)').style('stroke-dasharray','5 4').style('stroke-width',1.5).style('opacity',.7);
  svg.append('text').attr('x',W-m.r+6).attr('y',Math.abs(y(vm)-y(mean))<16?y(mean)+(y(vm)>y(mean)?20:-12):y(vm)+4).style('fill','var(--valc)').style('font-size','12px').text('avg '+yfmt(vm)).append('title').text((opts.vavg||'average valley')+' '+yfmt(vm))}}
 const fade=r=>(r.lane==='shared'||r.lane==='busy')?.4:.95;
 svg.selectAll('circle.v').data(rows.filter(r=>r[vk]!=null)).join('circle').attr('class','v').attr('cx',r=>x(T(r))).attr('cy',r=>y(r[vk])).attr('r',4).style('fill','none').style('stroke','var(--valc)').style('stroke-width',2).style('opacity',r=>(r.lane==='shared'||r.lane==='busy')?.4:.85);
 svg.selectAll('circle.p').data(pts).join('circle').attr('class','p').attr('cx',r=>x(T(r))).attr('cy',r=>y(r[pk])).attr('r',opts.smooth?3.5:5.5).style('fill',opts.smooth?'var(--gapc)':PC).style('opacity',opts.smooth?(r=>fade(r)*.5):fade);
 if(opts.smooth&&pts.length>2){/* the high and the low of what is on screen, each named */
  const hiR=pts.reduce((a,r)=>r[pk]>a[pk]?r:a),loR=pts.reduce((a,r)=>r[pk]<a[pk]?r:a);
  [[hiR,'high',-12],[loR,'low',20]].forEach(([r,lab,dy])=>{const cx=x(T(r)),cy=y(r[pk]);
   svg.append('circle').attr('class','p').datum(r).attr('cx',cx).attr('cy',cy).attr('r',6.5).style('fill','var(--gapc)').style('stroke','var(--color-fg)').style('stroke-width',2);
   const right=cx<(m.l+W-m.r)/2;
   svg.append('text').attr('x',cx+(right?11:-11)).attr('y',Math.max(m.t+4,Math.min(H-m.b-4,cy+4))).attr('text-anchor',right?'start':'end').style('fill','var(--color-fg)').style('font-size','12px').style('font-weight','600').style('paint-order','stroke').style('stroke','var(--color-panel)').style('stroke-width',3).text(lab+' '+yfmt(r[pk])+' · '+rt.md(r.date))})}
 if(!opts.smooth&&vk){/* peak charts: the best peak and the weakest valley on screen, each named */
  const better=(u,v)=>inv?u<v:u>v,vp=rows.filter(r=>r[vk]!=null);
  const top=pts.length?pts.reduce((a,r)=>better(r[pk],a[pk])?r:a):null,bot=vp.length?vp.reduce((a,r)=>better(a[vk],r[vk])?r:a):null;
  [[top,pk,'best','var(--color-fg)',PC],[bot,vk,'weakest','var(--valc)','var(--color-panel)']].forEach(([r,k,lab,ring,fill])=>{if(!r)return;const cx=x(T(r)),cy=y(r[k]),right=cx<(m.l+W-m.r)/2;
   svg.append('circle').attr('class',k===pk?'p':'v').datum(r).attr('cx',cx).attr('cy',cy).attr('r',7).style('fill',fill).style('stroke',ring).style('stroke-width',2.5);
   svg.append('text').attr('x',cx+(right?11:-11)).attr('y',Math.max(m.t+4,Math.min(H-m.b-4,cy+4))).attr('text-anchor',right?'start':'end').style('fill','var(--color-fg)').style('font-size','12px').style('font-weight','600').style('paint-order','stroke').style('stroke','var(--color-panel)').style('stroke-width',3).text(lab+' '+yfmt(r[k])+' · '+rt.md(r.date))})}
 const last=pts[pts.length-1];if(last)svg.append('circle').attr('cx',x(T(last))).attr('cy',y(last[pk])).attr('r',9).style('fill','none').style('stroke','var(--color-fg)').style('stroke-width',1.5).style('stroke-dasharray','3 3');
 if(vk){const vl=rows.filter(r=>r[vk]!=null).slice(-1)[0];if(vl)svg.append('circle').attr('cx',x(T(vl))).attr('cy',y(vl[vk])).attr('r',9).style('fill','none').style('stroke','var(--color-fg)').style('stroke-width',1.5).style('stroke-dasharray','3 3')}
 if(FILL)svg.selectAll('circle.p,circle.v').filter(function(){return !this.getAttribute('r')||+this.getAttribute('r')<6}).style('opacity',.28);
 el.replaceChildren(svg.node());const t=rt.tip(el);
 svg.selectAll('circle.p,circle.v').on('mousemove',(ev,r)=>t.show(ev,rt.md(r.date)+': '+tipfn(r))).on('mouseleave',t.hide)};
dash.draw('pkpow',el=>{if(!need(el,'peakRuns'))return;rt.peakChart(el,rt.W(dash.data('peakRuns').data),'pPow','lPow','Best and weakest minute of power for each run',v=>Math.round(v)+' W',false,r=>r.pPow+' W best minute, '+(r.lPow!=null?r.lPow+' W weakest running minute, ':'')+r.aPow+' W run average'+(r.mPowLo!=null?', middle 80% of minutes '+Math.round(r.mPowLo)+'–'+Math.round(r.mPowHi)+' W':'')+', '+r.km+' km',{mid:['mPowHi','mPowLo']})});
dash.draw('pkpace',el=>{if(!need(el,'peakRuns'))return;rt.peakChart(el,rt.W(dash.data('peakRuns').data),'pPace','lPace','Best and weakest minute of pace for each run',v=>rt.pace(v),true,r=>rt.pace(r.pPace)+' /km best minute, '+(r.lPace!=null?rt.pace(r.lPace)+' /km slowest running minute, ':'')+rt.pace(r.aPace)+' /km run average, '+r.km+' km',{mid:['mPaceHi','mPaceLo']})});
dash.draw('pkswolf',el=>{if(!need(el,'swimPeakRows'))return;rt.peakChart(el,rt.W(dash.data('swimPeakRows').data),'best','worst','Best and worst SWOLF of each swim',v=>Math.round(v*10)/10,true,r=>'best SWOLF '+r.best+', worst '+r.worst+(r.lane==='shared'||r.lane==='busy'?', '+r.lane+' lane':r.lane==='clear'?', clear lane':', lane not recorded'),{mid:['mSwHi','mSwLo']})});
dash.draw('pklap',el=>{if(!need(el,'swimPeakRows'))return;rt.peakChart(el,rt.W(dash.data('swimPeakRows').data),'fast','slow','Fastest and slowest length of each swim',v=>(Math.round(v*10)/10)+' s',true,r=>'fastest length '+r.fast+' s, slowest '+r.slow+' s'+(r.lane==='shared'||r.lane==='busy'?', '+r.lane+' lane':r.lane==='clear'?', clear lane':', lane not recorded'),{mid:['mLapHi','mLapLo']})});
dash.draw('gpow',el=>{if(!need(el,'peakRuns'))return;const R=rt.W(dash.data('peakRuns').data).filter(r=>r.gPow!=null);if(!R.length){el.textContent='—';return}rt.peakChart(el,R,'gPow',null,'Power gap between best and weakest minute of each run',v=>Math.round(v)+' W',false,r=>r.gPow+' W gap ('+r.pPow+' best, '+r.lPow+' weakest), '+r.km+' km',{col:'#5a7fb8',avg:'average gap',smooth:true})});
dash.draw('gpace',el=>{if(!need(el,'peakRuns'))return;const R=rt.W(dash.data('peakRuns').data).filter(r=>r.gPace!=null);if(!R.length){el.textContent='—';return}rt.peakChart(el,R,'gPace',null,'Pace gap between best and slowest minute of each run',v=>Math.round(v)+' s',false,r=>r.gPace+' s/km gap ('+rt.pace(r.pPace)+' best, '+rt.pace(r.lPace)+' slowest), '+r.km+' km',{col:'#5a7fb8',avg:'average gap',smooth:true})});
dash.draw('gswolf',el=>{if(!need(el,'swimPeakRows'))return;const R=rt.W(dash.data('swimPeakRows').data).filter(r=>r.gBest!=null);if(!R.length){el.textContent='—';return}rt.peakChart(el,R,'gBest',null,'SWOLF spread of each swim',v=>(Math.round(v*10)/10)+'',false,r=>r.gBest+' points ('+r.best+' best, '+r.worst+' worst)'+(r.lane==='shared'||r.lane==='busy'?', '+r.lane+' lane':''),{col:'#5a7fb8',avg:'average spread',smooth:true})});
dash.draw('glap',el=>{if(!need(el,'swimPeakRows'))return;const R=rt.W(dash.data('swimPeakRows').data).filter(r=>r.gLap!=null);if(!R.length){el.textContent='—';return}rt.peakChart(el,R,'gLap',null,'Length-time spread of each swim',v=>(Math.round(v*10)/10)+' s',false,r=>r.gLap+' s ('+r.fast+' fastest, '+r.slow+' slowest)'+(r.lane==='shared'||r.lane==='busy'?', '+r.lane+' lane':''),{col:'#5a7fb8',avg:'average spread',smooth:true})});
dash.draw('gthr',el=>{if(!need(el,'peakRuns'))return;const R=rt.W(dash.data('peakRuns').data).filter(r=>r.gTh!=null);if(R.length<3){el.textContent='No thirds yet: import your files again once on this version (runs need second-by-second power and heart rate).';el.classList.add('empty');return}rt.peakChart(el,R,'gTh',null,'Watts per heartbeat, last third against first',v=>(v>0?'+':'')+(Math.round(v*10)/10)+'%',false,r=>(r.gTh>0?'+':'')+r.gTh+'% · power '+r.pw.join(' → ')+' W, HR '+r.hr.join(' → ')+', '+r.km+' km',{col:'#5a7fb8',avg:'average',smooth:true})});
dash.draw('gths',el=>{if(!need(el,'swimPeakRows'))return;const R=rt.W(dash.data('swimPeakRows').data).filter(r=>r.gThS!=null);if(R.length<3){el.textContent='No thirds yet: import your files again once on this version (swims need per-length data).';el.classList.add('empty');return}rt.peakChart(el,R,'gThS',null,'SWOLF, last third minus first',v=>(v>0?'+':'')+(Math.round(v*10)/10),false,r=>(r.gThS>0?'+':'')+r.gThS+' · SWOLF '+r.sw.join(' → ')+(r.sc[0]!=null?', strokes '+r.sc.join(' → '):'')+(r.lane==='shared'||r.lane==='busy'?', '+r.lane+' lane':''),{col:'#5a7fb8',avg:'average',smooth:true})});
dash.draw('ctxswolf',el=>{if(!need(el,'swimPeakRows','swimsTyped'))return;const sw=new Map(dash.data('swimsTyped').data.filter(r=>r.swolf!=null).map(r=>[rt.key(r),r.swolf]));const R=rt.W(dash.data('swimPeakRows').data).filter(r=>r.best!=null&&r.worst!=null).map(r=>({...r,mid:sw.get(rt.key(r))})).filter(r=>r.mid!=null);if(!R.length){el.textContent='—';return}rt.bandChart(el,R,'best','worst','mid','Overall SWOLF of each swim, with its best-to-worst range',v=>(Math.round(v*10)/10)+'',r=>'overall '+r.mid+', best '+r.best+', worst '+r.worst+(r.lane==='shared'||r.lane==='busy'?', '+r.lane+' lane':''))});
dash.draw('ctxlap',el=>{if(!need(el,'swimPeakRows','strokeRows'))return;const A=new Map();dash.data('strokeRows').data.forEach(r=>{if(!(r.n>0)||!Number.isFinite(r.time))return;const a=A.get(rt.key(r))||{n:0,t:0};a.n+=r.n;a.t+=r.n*r.time;A.set(rt.key(r),a)});const R=rt.W(dash.data('swimPeakRows').data).filter(r=>r.fast!=null&&r.slow!=null&&A.has(rt.key(r))).map(r=>({...r,mid:Math.round(A.get(rt.key(r)).t/A.get(rt.key(r)).n*10)/10}));if(!R.length){el.textContent='—';return}rt.bandChart(el,R,'fast','slow','mid','Average length time of each swim, with its fastest-to-slowest range',v=>(Math.round(v*10)/10)+' s',r=>'average length '+r.mid+' s, fastest '+r.fast+' s, slowest '+r.slow+' s'+(r.lane==='shared'||r.lane==='busy'?', '+r.lane+' lane':''))});
dash.draw('gaptiles',el=>{const s=rt.ps();if(!s){el.textContent='—';return}
 const tile=(lab,big,unit,sub)=>{const t=mk('div','tile');t.setAttribute('data-sport-only',/swim|SWOLF|length/i.test(lab)?'swim':'run');const _t=t,b=mk('div','big');b.append(document.createTextNode(big));if(unit){b.append(document.createTextNode(' '),mk('span','unit',unit))}t.append(mk('div','lab',lab),b,mk('div','sub',sub));return t};
 el.replaceChildren(
  tile('Average power gap',String(s.gwAll),'W','Last 5 runs '+s.gwRec+' W · earlier '+s.gwOld+' W · average valley '+s.lwAll+' W (last 5: '+s.lwRec+' W)'),
  tile('Average pace gap',String(s.gpAll),'s/km','Last 5 runs '+s.gpRec+' · earlier '+s.gpOld+' · average slowest minute '+rt.pace(s.lpAll)+' /km'),
  tile('Average SWOLF spread',String(s.sgAll),'','Last 5 swims '+s.sgRec),
  tile('Average length-time spread',String(s.lgAll),'s','Last 5 swims '+s.lgRec+' s'))});
dash.draw('peaktxt',el=>{const s=rt.ps();if(!s){el.textContent='—';return}
 if(s.nRuns<3||s.nBest<3||s.nSw<3){el.textContent='Too few sessions in this window to average the peaks ('+s.nRuns+' runs with second-by-second data, '+s.nBest+' swims). Pick a longer window.';return}
 el.textContent='Across '+s.nRuns+' runs in this window, the best minute averages '+s.pwAll+' W ('+s.gapPct+'% above the run average) and '+rt.pace(s.pcAll)+' /km. The last 5 runs average '+s.pwRec+' W against '+s.pwOld+' W for the earlier ones, and '+rt.pace(s.pcRec)+' /km against '+rt.pace(s.pcOld)+'. In the pool the best SWOLF averages '+s.bsAll+' over '+s.nBest+' swims (last 5: '+s.bsRec+') and the fastest length '+s.flAll+' s over '+s.nSw+' swims (last 5: '+s.flRec+' s).'});
dash.draw('peaktiles',el=>{const s=rt.ps();if(!s){el.textContent='—';return}
 const tile=(lab,big,unit,sub)=>{const t=mk('div','tile');t.setAttribute('data-sport-only',/swim|SWOLF|length/i.test(lab)?'swim':'run');const _t=t,b=mk('div','big');b.append(document.createTextNode(big));if(unit){b.append(document.createTextNode(' '),mk('span','unit',unit))}t.append(mk('div','lab',lab),b,mk('div','sub',sub));return t};
 el.replaceChildren(
  tile('Average best minute, power',String(s.pwAll),'W','Last 5 runs '+s.pwRec+' W · earlier '+s.pwOld+' W · run average '+s.apAll+' W'),
  tile('Average best minute, pace',rt.pace(s.pcAll),'/km','Last 5 runs '+rt.pace(s.pcRec)+' · earlier '+rt.pace(s.pcOld)+' · '+s.nRuns+' runs'),
  tile('Average best SWOLF',String(s.bsAll),'','Last 5 swims '+s.bsRec+' · average worst SWOLF '+s.wsAll+' (last 5: '+s.wsRec+') · '+s.nBest+' swims'),
  tile('Average fastest length',String(s.flAll),'s','Last 5 swims '+s.flRec+' s · average slowest '+s.slAll+' s (last 5: '+s.slRec+' s) · '+s.nSw+' swims'))});
dash.draw('peakctl',el=>{const wrap=mk('div','pk-ctl');
 const lab=mk('label','pk-sl'),out=mk('span','pk-v'),r=document.createElement('input');r.type='range';r.min='0';r.max='12';r.step='1';r.value=String(rt.stretchWeeks());r.setAttribute('aria-label','Weeks stretched at the right of each chart');
 const say=()=>{const v=+r.value;out.textContent=v?'last '+v+' week'+(v===1?'':'s'):'off'};say();
 r.addEventListener('input',()=>{say();try{localStorage.setItem('compound-stretch',r.value)}catch(e){}clearTimeout(rt._st);rt._st=setTimeout(rt.redrawPeaks,120)});
 lab.append(mk('span',null,'Stretch recent weeks'),r,out);
 const seg=mk('div','pk-seg'),curV={pts:'0',band:'1',mid:'2'}[rt.peakFill()];[['0','Points'],['1','Best to weakest'],['2','Middle 80%']].forEach(([v,t])=>{const b=mk('button',null,t);b.type='button';b.setAttribute('aria-pressed',String(curV===v));b.addEventListener('click',()=>{try{localStorage.setItem('compound-peakfill',v)}catch(e){}seg.querySelectorAll('button').forEach(x=>x.setAttribute('aria-pressed',String(x===b)));rt.redrawPeaks()});seg.append(b)});
 const fl=mk('span','pk-sl');fl.append(mk('span',null,'Peak charts'),seg);
 wrap.append(lab,fl,mk('span','pk-n','Best to weakest shades the band between each session’s best and weakest: its width is the gap. Middle 80% leaves out the top and bottom 10% of minutes (or lengths), so one stop or one surge does not set it: it shows how the bulk of the session was held.'));el.replaceChildren(wrap)});
window.rt.trendFit=(P)=>{/* P: [[day, value]]; least squares slope per day, r, and ends */const n=P.length;if(n<3)return null;const mx=d3.mean(P,q=>q[0]),my=d3.mean(P,q=>q[1]);let sxy=0,sxx=0,syy=0;P.forEach(q=>{sxy+=(q[0]-mx)*(q[1]-my);sxx+=(q[0]-mx)**2;syy+=(q[1]-my)**2});if(!(sxx>0))return null;const b=sxy/sxx;return {n,b,r:syy>0?sxy/Math.sqrt(sxx*syy):0,d0:d3.min(P,q=>q[0]),d1:d3.max(P,q=>q[0]),f:d=>my+b*(d-mx)}};
window.rt.strokeChart=(el,rows,key,label,fmt)=>{
 /* one line per stroke over time, dots sized by how many lengths of that stroke the swim had;
    the axis starts near the data, not at zero, so a one-stroke change is visible */
 const H=280,m={l:44,r:56,t:30,b:30},b=rt.base(el,H,label),W=b.W,svg=b.svg,T=r=>new Date(r.date+'T00:00:00Z');
 const R=rows.filter(r=>Number.isFinite(r[key])&&r.n>0);if(!R.length){el.textContent='—';return}
 const x=d3.scaleUtc().domain(d3.extent(R,T)).range([m.l+6,W-m.r]);
 const lo=d3.min(R,r=>r[key]),hi=d3.max(R,r=>r[key]),pad=Math.max(1,(hi-lo)*.12);
 const y=d3.scaleLinear().domain([lo-pad,hi+pad]).nice().range([H-m.b,m.t]);
 rt.grid(svg,y,4,W,m,fmt);
 const col=s=>dash.colors[s==='breast'?0:1],rr=d3.scaleSqrt().domain([1,40]).range([2.5,6]).clamp(true);
 let lastX=-1e9;x.ticks(Math.max(2,Math.floor(W/80))).forEach(v=>{const px=x(v);if(px-lastX<56)return;lastX=px;svg.append('text').attr('x',px).attr('y',H-10).attr('text-anchor','middle').style('fill','var(--cds-text-secondary)').style('font-size','12px').text(d3.utcFormat('%b %-d')(v))});
 const trends=[];[['breast','Breaststroke'],['free','Freestyle']].forEach(([k,name],i)=>{
  const P=R.filter(r=>r.stroke===k).sort((a,b)=>a.date<b.date?-1:1);if(!P.length)return;
  const solid=P.filter(r=>r.n>=4);
  if(solid.length>1)svg.append('path').datum(solid).attr('d',d3.line().curve(d3.curveMonotoneX).x(r=>x(T(r))).y(r=>y(r[key]))).style('fill','none').style('stroke',col(k)).style('stroke-width',2.25).style('opacity',.85);
  const tf=rt.trendFit(solid.map(r=>[+T(r)/864e5,r[key]]));
  if(tf){const X=d=>x(new Date(d*864e5));svg.append('line').attr('x1',X(tf.d0)).attr('x2',X(tf.d1)).attr('y1',y(tf.f(tf.d0))).attr('y2',y(tf.f(tf.d1))).style('stroke',col(k)).style('stroke-width',1.25).style('stroke-dasharray','2 4').style('stroke-linecap','round').style('opacity',.5);
   const per=Math.abs(tf.b*30),unit=key==='time'?' s per length':' strokes per length',dir=key==='time'?(tf.b<0?'faster':'slower'):(tf.b<0?'fewer':'more');
   trends.push(name+': '+(Math.abs(tf.r)<.2||per<.05?'no clear change':per.toFixed(1)+(key==='time'?' s per length '+dir:' '+dir+' strokes per length')+' a month'+(Math.abs(tf.r)<.4?' (weak)':''))+', '+tf.n+' swims')}else trends.push(name+': too few swims of 4+ lengths for a trend');
  svg.selectAll('circle.s'+k).data(P).join('circle').attr('class','sd').attr('cx',r=>x(T(r))).attr('cy',r=>y(r[key])).attr('r',r=>rr(r.n)).style('fill',col(k)).style('opacity',r=>r.n>=4?.95:.35);
  const L=solid[solid.length-1]||P[P.length-1];
  svg.append('text').attr('x',x(T(L))+9).attr('y',y(L[key])+4).style('fill',col(k)).style('font-size','12px').style('font-weight','600').style('paint-order','stroke').style('stroke','var(--color-panel)').style('stroke-width',3).text(fmt(L[key]));
  const gx=m.l+i*120;svg.append('circle').attr('cx',gx+5).attr('cy',12).attr('r',5).style('fill',col(k));svg.append('text').attr('x',gx+14).attr('y',16).style('fill','var(--cds-text-secondary)').style('font-size','12px').text(name)});
 svg.append('text').attr('x',W-m.r+52).attr('y',16).attr('text-anchor','end').style('fill','var(--cds-text-secondary)').style('font-size','11px').text('faint: under 4 lengths');
 el.replaceChildren(...(trends.length?[mk('p','note','Trend (dotted line, swims of 4+ lengths): '+trends.join('; ')+'.')]:[]),svg.node());const t=rt.tip(el);
 svg.selectAll('circle.sd').on('mousemove',(ev,r)=>t.show(ev,rt.md(r.date)+' '+(r.stroke==='breast'?'breaststroke':'freestyle')+': '+fmt(r[key])+(key==='time'?' s per length':' strokes per length')+', '+r.n+' length'+(r.n===1?'':'s')+(r.swolf!=null?', SWOLF '+r.swolf:''))).on('mouseleave',t.hide)};
dash.draw('stime',el=>{if(!need(el,'strokeRows'))return;rt.strokeChart(el,rt.W(dash.data('strokeRows').data),'time','Seconds per length by stroke for each swim',v=>v.toFixed(1))});
dash.draw('scount',el=>{if(!need(el,'strokeRows'))return;rt.strokeChart(el,rt.W(dash.data('strokeRows').data),'strokes','Strokes per length by stroke for each swim',v=>v.toFixed(1))});
dash.draw('stroketxt',el=>{const g=dash.data('strokeText');if(g.status!=='ok'||!g.data||!g.data[0]){el.textContent='—';return}const s=g.data[0];
 const tile=(lab,big,unit,sub)=>{const t=mk('div','tile');const bg=mk('div','big',big);if(unit)bg.append(' ',mk('span','unit',unit));t.append(mk('div','lab',lab),bg,mk('div','sub',sub));return t};
 const w=mk('div','strip');
 s.bands.forEach(b=>w.append(tile('Free, '+b.label+' lengths in the swim',String(b.t),'s',b.n+(b.n===1?' swim':' swims')+' · median per length')));
 w.append(tile('Breaststroke',String(s.breastMed),'s','most lengths '+s.breastLo+' to '+s.breastHi+' s'));
 el.replaceChildren(w)});

};
