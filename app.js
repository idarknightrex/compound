/* Compound: views and the calculations behind them.
   startApp() runs once the tables and settings are loaded (see data.js and runtime.js). */


window.startApp=function(){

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
dash.calc('peakRank',{title:'Burst peaks',description:'Best 1-minute power and pace of each run with second-by-second data, ranked against every run in the log that has that data.',inputs:['peaks'],fn:(pk)=>{
 const P=pk.map(r=>({date:r.date,start:r.start||'',km:+r.km,ap:+r.avg_power_w,apace:+r.avg_pace_s_per_km,p60:+r.p60_w,pace60:+r.pace60_s_per_km})).filter(r=>r.p60>0&&r.pace60>0&&r.ap>0);
 const n=P.length,pc=(k,s)=>r=>n<5?null:Math.round(P.filter(x=>s*x[k]<s*r[k]).length/(n-1)*100)/100;
 const fp=pc('p60',1),fq=pc('pace60',-1);
 return P.sort((a,b)=>a.date<b.date?-1:1).map(r=>({date:r.date,start:r.start,km:r.km,p60:r.p60,pace60:r.pace60,gapW:Math.round((r.p60/r.ap-1)*100),gapPace:Math.round(r.apace-r.pace60),pPow:fp(r),pPace:fq(r),n:n}))}});
dash.calc('peakRuns',{title:'Run peaks',description:'Best minute of power and pace per run with per-second data, beside the run average.',inputs:['peaks'],fn:(pk)=>pk.map(r=>{const nn=v=>v===''||v==null||!Number.isFinite(+v)?null:+v;const o={date:r.date,start:r.start||'',km:+r.km,pPow:+r.p60_w,aPow:+r.avg_power_w,pPace:+r.pace60_s_per_km,aPace:+r.avg_pace_s_per_km,lPow:nn(r.low60_w),lPace:nn(r.lowpace60_s_per_km)};o.gPow=o.lPow==null?null:Math.round(o.pPow-o.lPow);o.gPace=o.lPace==null?null:Math.round(o.lPace-o.pPace);o.hrx=r.hr_excl||'';o.mPowHi=nn(r.p90_w);o.mPowLo=nn(r.p10_w);o.mPaceHi=nn(r.pace10_s_per_km);o.mPaceLo=nn(r.pace90_s_per_km);o.hold=nn(r.hold_pct);o.drift=nn(r.hr_drift_bpm);o.pw=[nn(r.pw1),nn(r.pw2),nn(r.pw3)];o.hr=[nn(r.hr1),nn(r.hr2),nn(r.hr3)];o.gTh=o.pw[0]&&o.pw[2]&&o.hr[0]&&o.hr[2]?Math.round(((o.pw[2]/o.hr[2])/(o.pw[0]/o.hr[0])-1)*1000)/10:null;return o}).filter(r=>r.pPow>0&&r.pPace>0).sort((a,b)=>a.date<b.date?-1:1)});
dash.calc('swimPeakRows',{title:'Swim peaks',description:'Best and worst SWOLF and fastest and slowest length per swim.',inputs:['swimPeaks'],fn:(s)=>{const n=v=>v===''||v==null||!Number.isFinite(+v)?null:+v,ds=s.map(r=>+r.dist_m).sort((a,b)=>a-b),dm=ds[ds.length>>1]||0;return s.filter(r=>+r.dist_m>=dm*.4).map(r=>({date:r.date,start:r.start||'',dist:+r.dist_m,best:n(r.best_swolf),worst:n(r.worst_swolf),fast:n(r.fastest_lap_s),slow:n(r.slowest_lap_s),lane:r.lane,sw:[n(r.sw1),n(r.sw2),n(r.sw3)],sc:[n(r.sc1),n(r.sc2),n(r.sc3)],mSwHi:n(r.swolf10),mSwLo:n(r.swolf90),mLapHi:n(r.time10),mLapLo:n(r.time90)})).map(o=>({...o,gThS:o.sw[0]!=null&&o.sw[2]!=null?Math.round((o.sw[2]-o.sw[0])*10)/10:null,gBest:o.best!=null&&o.worst!=null?Math.round((o.worst-o.best)*10)/10:null,gLap:o.fast!=null&&o.slow!=null?Math.round((o.slow-o.fast)*10)/10:null})).sort((a,b)=>a.date<b.date?-1:1)}});
/* the inside of each session: its thirds, how even the middle 80% was, and what it started from (air and the night before) */
/* dew point from temperature and relative humidity (Magnus formula): how much water the air holds, which is what slows sweat drying */
const dewPoint=(t,h)=>{if(t==null||!(h>0))return null;const g=Math.log(Math.min(100,h)/100)+17.62*t/(243.12+t);return Math.round(243.12*g/(17.62-g)*10)/10};
dash.calc('inner',{title:'Inside each session',description:'Thirds, middle-80% spread and finish of each run and swim, with its temperature and the night before.',inputs:['peakRuns','swimPeakRows','runs','swims','nights'],fn:(P,Q,runs,swims,nights)=>{
 const num=v=>v===''||v==null||!Number.isFinite(+v)?null:+v,same=(q,r)=>q.date===r.date&&(!q.start||!r.start||q.start===r.start),r3=v=>Math.round(v*1000)/1000,ok=a=>a.every(v=>v!=null)?a:null;
 const before=d=>new Date(Date.parse(d+'T00:00:00Z')-864e5).toISOString().slice(0,10),ranOn=new Set(runs.map(r=>r.date)),swamOn=new Set(swims.map(r=>r.date));
 const out=[],night=d=>{const n=readNight(nights,d);return n&&n.read!=='none'?n:null};
 P.forEach(r=>{const w=runs.find(q=>same(q,r))||{},n=night(r.date),pw=ok(r.pw),wb=ok(r.pw.map((p,i)=>p&&r.hr[i]?r3(p/r.hr[i]):null));if(!pw&&!wb)return;
  out.push({kind:'run',date:r.date,start:r.start,size:r.km,a:wb,b:pw,fin:r.gTh,spread:r.mPowHi!=null&&r.mPowLo!=null?Math.round(Math.abs(r.mPowHi-r.mPowLo)):null,lo:r.lPow,hi:r.pPow,m1:r.mPowLo,m2:r.mPowHi,temp:num(w.temp_c),hum:num(w.humidity),dew:dewPoint(num(w.temp_c),num(w.humidity)),aqhi:num(w.aqhi),uv:num(w.uv),ran:ranOn.has(before(r.date)),swam:swamOn.has(before(r.date)),night:n?n.read:null,hrv:n&&n.hrv,shr:n&&n.hr})});
 Q.forEach(r=>{const w=swims.find(q=>same(q,r))||{},n=night(r.date),sw=ok(r.sw),sc=ok(r.sc);if(!sw)return;
  out.push({kind:'swim',date:r.date,start:r.start,size:r.dist,a:sw,b:sc,fin:r.gThS,spread:r.mSwHi!=null&&r.mSwLo!=null?Math.round(Math.abs(r.mSwLo-r.mSwHi)*10)/10:null,lane:w.lane||'',lo:r.worst,hi:r.best,m1:r.mSwLo,m2:r.mSwHi,temp:null,ran:ranOn.has(before(r.date)),swam:swamOn.has(before(r.date)),night:n?n.read:null,hrv:n&&n.hrv,shr:n&&n.hr})});
 /* rank each third against the same third of every other session of its kind: first with first, last with last */
 ['run','swim'].forEach(k=>{const g=out.filter(r=>r.kind===k);['a','b'].forEach(m=>{const s=g.filter(r=>r[m]);s.forEach(r=>{r['r'+m]=s.length<5?null:r[m].map((v,i)=>s.filter(q=>q!==r&&(k==='run'?q[m][i]<v:q[m][i]>v)).length/(s.length-1))})});
  const e=g.filter(r=>r.spread!=null);e.forEach(r=>{r.re=e.length<5?null:e.filter(q=>q!==r&&q.spread<r.spread).length/(e.length-1)})});
 return out.sort((a,b)=>a.date+a.start<b.date+b.start?-1:1)}});
dash.calc('allSessions',{title:'Sessions',description:'Every run and swim, newest first, in the form the session card reads.',inputs:['runs','swims'],fn:(runs,swims)=>{
 const A=runs.map(r=>({date:r.date,start:r.start||'',kind:'run',km:+r.distance_km,pace:+r.pace_s_per_km,power:+r.avg_power_w,hr:+r.avg_hr_bpm,shoe:r.shoe||'',likely:r.shoe_src==='likely',temp:r.temp_c===''||r.temp_c==null?null:+r.temp_c,swolf:null,lane:''}))
  .concat(swims.map(r=>({date:r.date,start:r.start||'',kind:'swim',km:+r.distance_m/1000,pace:null,power:null,hr:+r.avg_hr_bpm,shoe:'',temp:null,swolf:r.avg_swolf===''?null:+r.avg_swolf,lane:r.lane,clear:r.clear_pct===''||r.clear_pct==null?null:+r.clear_pct,seq:r.lane_seq||'',dur:+r.duration_min,breast:r.breast_len===''||r.breast_len==null?null:+r.breast_len,free:r.free_len===''||r.free_len==null?null:+r.free_len})));
 return A.sort((a,b)=>a.date<b.date?1:a.date>b.date?-1:a.start!==b.start?(a.start<b.start?1:-1):(a.kind<b.kind?1:-1));}});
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
 fit:(rows,k)=>{const n=rows.length;if(n<3)return null;const mx=d3.mean(rows,r=>r.temp),my=d3.mean(rows,r=>r[k]);let sxy=0,sxx=0,syy=0;rows.forEach(r=>{sxy+=(r.temp-mx)*(r[k]-my);sxx+=(r.temp-mx)**2;syy+=(r[k]-my)**2});if(!sxx||!syy)return null;const b=sxy/sxx;return {a:my-b*mx,b:b,r:sxy/Math.sqrt(sxx*syy)}}
};
(()=>{try{const od=dash.draw,ids=new Set(['winbar','sessions','tapestry','effects']);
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
const need=(el,...ids)=>{const ok=ids.every(i=>{const g=dash.data(i);return g.status==='ok'&&g.data&&g.data.length&&(rt.nowin.has(i)||rt.W(g.data,i==='weekly'?'week':'date').length)})&&window.rt.sum();if(!ok)el.textContent=(dash.data(ids[0]).status==='ok'&&dash.data(ids[0]).data&&dash.data(ids[0]).data.length)?'Nothing in this window.':'—';return ok};
const mk=(tag,cls,txt)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(txt!=null)e.textContent=txt;return e};

/* ---------- trends: direction first, latest value last ---------- */
/* date labels that never touch */
rt.spaced=(x,n)=>{let last=-1e9;return x.ticks(Math.max(2,Math.floor(n))).filter(v=>{const p=x(v);if(p-last<62)return false;last=p;return true})};
rt.med=a=>{const s=a.filter(v=>v!=null&&Number.isFinite(v)).sort((x,y)=>x-y),m=s.length>>1;return s.length?(s.length%2?s[m]:(s[m-1]+s[m])/2):null};
rt.iqr=a=>{const s=a.slice().sort((x,y)=>x-y);return s.length<3?null:d3.quantileSorted(s,.75)-d3.quantileSorted(s,.25)};
/* the shift between two groups in units of its own uncertainty (medians, scatter from the middle half of each) */
rt.shift=(A,B)=>{const d=rt.med(A)-rt.med(B),ia=rt.iqr(A),ib=rt.iqr(B);if(ia==null||ib==null)return null;const s=(ia*A.length+ib*B.length)/(A.length+B.length)/1.35,se=1.25*s*Math.sqrt(1/A.length+1/B.length);return {d,z:se>0?Math.abs(d)/se:(d?9:0)}};
rt.trendRows=()=>{const S=rt.sum();if(!S)return null;const DAY=864e5,D=s=>Date.parse(s+'T00:00:00Z'),iso=t=>new Date(t).toISOString().slice(0,10),num=v=>v===''||v==null||!Number.isFinite(+v)?null:+v;
 const get=k=>{const g=dash.data(k);return g.status==='ok'&&g.data?g.data:[]},rg=rt.range(),end=D(rg&&rg.to<S.asof?rg.to:S.asof),now=d=>{const n=(end-D(d))/DAY;return n>=0&&n<28},was=d=>{const n=(end-D(d))/DAY;return n>=28&&n<56};
 const inner=get('inner'),runs=get('runs'),swims=get('swims'),out=[];
 const add=(sport,grp,name,pts,o)=>{pts=pts.filter(p=>p.v!=null&&D(p.date)<=end);if(pts.length>=3)out.push(Object.assign({sport,grp,name,pts,k:5,dp:0,unit:''},o))};
 /* like with like: the distance class with most runs lately, as long as both four-week spans have three */
 const cls=CFG.classOf||(()=>'all'),cn={};runs.forEach(r=>{const c=cls(+r.distance_km);cn[c]=cn[c]||[0,0];if(now(r.date))cn[c][0]++;else if(was(r.date))cn[c][1]++});
 const pick=Object.keys(cn).filter(c=>cn[c][0]>=3&&cn[c][1]>=3).sort((a,b)=>cn[b][0]+cn[b][1]-cn[a][0]-cn[a][1])[0],same=pick?runs.filter(r=>cls(+r.distance_km)===pick):runs,rl=pick?(/km/.test(pick)?pick:pick+' km')+' runs':'all distances';
 /* weekly totals: every week from the first session on, empty ones included; the week in progress is kept apart */
 const WS=(rows,val)=>{const m={},mon=t=>t-((new Date(t).getUTCDay()+6)%7)*DAY,E=mon(D(S.asof));if(!rows.length)return {pts:[],part:[]};rows.forEach(r=>{const w=mon(D(r.date));m[w]=(m[w]||0)+val(r)});const P=[];for(let w=Math.min(...Object.keys(m).map(Number));w<=E;w+=7*DAY)P.push({date:iso(w),v:Math.round((m[w]||0)*100)/100});const part=D(S.asof)-E<6*DAY?P.splice(-1):[];return {pts:P,part}};
 if(runs.length){
  const rw=WS(runs,r=>num(r.distance_km)||0),LD=(get('loads')||[]),lo=LD[0],lr=k=>{const q=LD.find(x=>x.k===k);return q&&q.ratio!=null?q.ratio.toFixed(2)+'×':null};add('run','Running','Run distance',rw.pts,{unit:' km',dp:0,k:1,size:1,part:rw.part,words:['More','Less'],up:1,plain:1,load:lo&&lo.ratio!=null?'Load over the last 7 days is '+lo.ratio.toFixed(2)+'× your usual week'+(lr('run')?' (runs '+lr('run')+(lr('swim')?', swims '+lr('swim'):'')+')':'')+'.':''});
  add('run','Running','Power',same.map(r=>({date:r.date,v:num(r.avg_power_w)||null})),{unit:' W',up:1,note:rl,runs:1,cls:pick});
  add('run','Running','Watts per beat',same.map(r=>({date:r.date,v:num(r.avg_power_w)&&num(r.avg_hr_bpm)?r.avg_power_w/r.avg_hr_bpm:null})),{dp:2,up:1,note:rl,runs:1,cls:pick});
  add('run','Running','Run finish',inner.filter(r=>r.kind==='run').map(r=>({date:r.date,v:r.fin})),{unit:'%',dp:1,up:1,sign:1,note:'watts per beat, last third against first'});}
 if(swims.length){const wd=WS(swims,r=>(num(r.distance_m)||0)/1000);add('swim','Swimming','Swim distance',wd.pts,{unit:' km',dp:1,k:1,size:1,part:wd.part,words:['More','Less'],up:1,plain:1})}
 if(swims.length){const ST=get('strokeRows').filter(r=>r.n>=10),vol={};ST.forEach(r=>{if(now(r.date)||was(r.date))vol[r.stroke]=(vol[r.stroke]||0)+r.n});
  const st=Object.keys(vol).sort((a,b)=>vol[b]-vol[a])[0],lane=r=>{const w=swims.find(q=>rt.same(q,r));return w?w.lane:''},all=ST.filter(r=>r.stroke===st),open=all.filter(r=>!/shared|busy/.test(lane(r))),enough=a=>a.filter(r=>now(r.date)).length>=3&&a.filter(r=>was(r.date)).length>=3,use=enough(open)?open:all;
  const g='Swimming',nt=(st==='free'?'freestyle':st==='breast'?'breaststroke':st||'')+(use===open?', shared lanes left out':all.length>open.length?', shared lanes included':'');
  if(st){add('swim',g,'SWOLF',use.map(r=>({date:r.date,v:r.swolf})),{dp:1,up:-1,k:3,note:nt,strokes:'swolf',stroke:st});add('swim',g,'Seconds per length',use.map(r=>({date:r.date,v:r.time})),{unit:' s',dp:1,up:-1,k:3,note:nt,strokes:'time',stroke:st});add('swim',g,'Strokes per length',use.map(r=>({date:r.date,v:r.strokes})),{dp:1,up:-1,k:3,words:['Fewer','More'],note:nt,strokes:'strokes',stroke:st})}
  else add('swim',g,'SWOLF',swims.map(r=>({date:r.date,v:num(r.avg_swolf)||null})),{dp:1,up:-1,k:3});
  add('swim',g,'Swim finish',inner.filter(r=>r.kind==='swim').map(r=>({date:r.date,v:r.fin})),{dp:1,up:-1,k:3,sign:1,note:'SWOLF, last third minus first'})}
 rt.exTypes().forEach(t=>{const X=rt.exRows().filter(r=>r.type===t),km=X.filter(r=>r.km>0).length>=X.length/2,w=WS(X,r=>km?r.km||0:r.min||0);add(rt.exSlug(t),t,rt.exName(t),w.pts,{unit:km?' km':' min',dp:0,k:1,size:1,part:w.part,words:['More','Less'],up:1,plain:1})});
 const N=get('nights');add('','Recovery','Sleep heart rate',N.map(n=>({date:n.date,v:num(n.sleep_hr)})),{unit:' bpm',up:-1,k:7,night:1,note:'7-night median'});add('','Recovery','HRV',N.map(n=>({date:n.date,v:num(n.hrv)})),{unit:' ms',up:1,k:7,night:1,note:'7-night median'});
 const judge=rt.judge=o=>{o.pts=o.pts.sort((a,b)=>a.date<b.date?-1:1);const A=o.pts.filter(p=>now(p.date)).map(p=>p.v),B=o.pts.filter(p=>was(p.date)).map(p=>p.v);o.nA=A.length;o.nB=B.length;o.A=rt.med(A);o.B=rt.med(B);
  const w=o.words||['Better','Worse'],f=A.length>=3&&B.length>=3?rt.shift(A,B):null;o.dir=0;
  if(!f)o.say='Too few yet';else if(f.z<1){o.say='No change'}else{const good=f.d*o.up>0;o.dir=good?1:-1;o.say=(f.z<2?'Probably ':'')+(f.z<2?w[good?0:1].toLowerCase():w[good?0:1])}
  /* a break from the pattern: the latest sessions in a row, all outside the middle half of the eight weeks before them */
  const R=o.pts.filter(p=>now(p.date)||was(p.date)),mn=o.night?4:2;let best=0,sd=0;for(let n=mn;n<=Math.min(o.night?14:6,R.length-5);n++){const old=R.slice(0,-n).map(p=>p.v).sort((a,b)=>a-b),q1=d3.quantileSorted(old,.25),q3=d3.quantileSorted(old,.75),t=R.slice(-n).map(p=>p.v),hi=t.every(v=>v>q3),lo=t.every(v=>v<q1);if(hi||lo){best=n;sd=hi?1:-1}}
  o.late=best?'last '+best+' '+w[sd*o.up>0?0:1].toLowerCase():'';o.last=o.pts[o.pts.length-1]};out.forEach(judge);
 const ses=out.filter(o=>!o.night).map(o=>o.pts.find(p=>!rg||p.date>=rg.from)).filter(Boolean).map(p=>p.date).sort()[0];
 return {rows:out,end:iso(end),from:[rg?rg.from:'',ses||''].sort().pop()}};
rt.tv=(o,v)=>v==null?'—':o.fmt?o.fmt(v)+(o.unit||''):(v<0?'−':o.sign&&v>0?'+':'')+Math.abs(v).toFixed(o.dp)+(o.unit||'');
dash.draw('foot',el=>{const s=rt.sum();el.textContent=s?'Data through '+rt.md(s.asof)+(s.lastRun?' (latest run '+rt.md(s.lastRun)+')':'')+'.':'—'});

/* the session card: the one way into a session. Its face is the quick read; c._det holds what opens with it */
rt.card=r=>{if(r.type)return rt.exCard(r);const c=mk('div','sess'),band=mk('div','band'),wx=mk('div','wx');
  band.style.background=r.kind==='run'?rt.shoeCol(r.shoe):rt.laneBand(r.seq,r.lane);wx.style.background=rt.wxCol(r.temp);if(r.kind==='run'&&r.temp==null)wx.classList.add('none');band.title=r.kind==='run'?'Shoe: '+(r.shoe?r.shoe+(r.likely?' (likely: from your rotation or cold rule)':''):'not recorded'):'Lane: '+(r.lane||'not recorded');wx.title=r.temp!=null?r.temp+' °C':'temperature not recorded';
  const top=mk('div','top');c.append(band,wx,top);top.append(mk('div','k',rt.md(r.date)+' · '+(r.kind==='run'?'Run':'Swim')));
  if(r.kind==='run'){top.append(mk('div','v',rt.pace(r.pace)+' /km'),mk('div','m',r.km+' km · '+r.power+' W · HR '+r.hr+(r.temp!=null?' · '+String(r.temp).replace('-','−')+' °C':' · no temperature')),mk('div','m',r.shoe?r.shoe+(r.likely?' (likely)':''):'shoe not recorded'))}
  else{top.append(mk('div','v',(r.swolf!=null?'SWOLF '+r.swolf:'SWOLF n/a')),mk('div','m',rt.mmss(r.dur)+' · '+(r.km*1000)+' m · HR '+r.hr),mk('div','m',(r.breast!=null?r.breast+' breast · '+r.free+' free':'mix not recorded')+' · '+(r.lane==='shared'?'shared lane (2 swimmers)':r.lane==='busy'?'busy lane (3+ swimmers)':r.lane==='clear'?(r.clear!=null&&r.clear<100?'clear lane, '+r.clear+'% of lengths clear (rest shared)':'clear lane'):'lane not recorded')))}
  const chips=mk('div','chips');
  const dets=[];let cnote='';const chip=(lab,p,txt,val,why)=>{const hi=p!=null&&p>=.8,lo=p!=null&&p<=.2,pk=p!=null&&p>=.8,x=mk('div',pk?'chip pk':'chip');
   x.style.background=p==null?'var(--color-border-line)':rt.rank(p);x.style.color=p==null?'var(--color-fg-muted)':'#fff';
   x.append(mk('span','cl',lab),mk('span','cv',txt));dets.push({lab:lab,val:val,txt:txt,pk:pk,cls:hi?'hi':lo?'lo':'',why:why||''});return x},shorten=t=>{dets[dets.length-1].short=t};
  const rk=p=>p==null?'no rank yet':p>=.5?'top '+Math.max(1,Math.round((1-p)*100))+'%':'bottom '+Math.max(1,Math.round(p*100))+'%';
  const tg=dash.data('tapestry'),sg=dash.data('swimRank');
  const ri=tg.status==='ok'&&tg.data?tg.data.findIndex(x=>rt.same(x,r)):-1;
  const pv=(k,t)=>tg.status==='ok'&&tg.data&&t?tg.data.filter(x=>x.cls===t.cls&&x.date<t.date).slice(-4).map(x=>x[k]):[];
  const why=(p,prev)=>{if(p==null||prev.length<2)return '';const hi=p>=.8,lo=p<=.2;if(!hi&&!lo)return '';const side=prev.filter(q=>q!=null&&(hi?q>=.65:q<=.35)).length,w=hi?'high':'low';
   return side>=2?'Part of a trend: '+side+' of the previous '+prev.length+' also ranked '+w+' on this.':'Outlier: only '+side+' of the previous '+prev.length+' ranked '+w+' on this, so it stands apart from recent form.'};
  if(r.kind==='run'&&tg.status==='ok'&&tg.data){const t=tg.data.find(x=>rt.same(x,r));if(t)cnote=t.clsN<5?'Only '+t.clsN+' runs in the '+t.cls+' class, so no rank yet.':'Ranked within the '+t.cls+' class ('+t.clsN+' runs in your log).';
   if(t)chips.append(chip('Power',t.pPower,rk(t.pPower),'Power '+t.power+' W',why(t.pPower,pv('pPower',t))),chip('Pace',t.pPace,rk(t.pPace),'Pace '+rt.pace(t.pace)+' /km',why(t.pPace,pv('pPace',t))),chip('Cadence',t.pCad,rk(t.pCad),'Cadence '+t.cad+' spm',why(t.pCad,pv('pCad',t))),chip('W/bpm',t.pEff,rk(t.pEff),'Watts per bpm '+(r.hr>0?(r.power/r.hr).toFixed(2):'n/a'),why(t.pEff,pv('pEff',t))));
   const pg=dash.data('peakRank'),pr=pg.status==='ok'&&pg.data?pg.data.find(x=>rt.same(x,r)):null;
   if(pr){const bm=q=>Math.max(q.pPow==null?-1:q.pPow,q.pPace==null?-1:q.pPace),bp=bm(pr)<0?null:bm(pr),prev=pg.data.filter(x=>x.date<pr.date).slice(-4).map(bm);
    chips.append(chip('Best min',bp,pr.p60+' W','Best minute '+pr.p60+' W ('+rt.sig(pr.gapW,'%')+' on the run average) at '+rt.pace(pr.pace60)+' /km ('+pr.gapPace+' s/km faster than the run average). Power '+rk(pr.pPow)+' and pace '+rk(pr.pPace)+' among '+pr.n+' runs with second-by-second data.',why(bp,prev)));shorten('Best minute at '+rt.pace(pr.pace60)+' /km, '+pr.gapW+'% more power than the run average')}}
  if(r.kind==='swim'&&sg.status==='ok'&&sg.data){const s2=sg.data.find(x=>rt.same(x,r));if(s2){
   const pr=k=>sg.data.filter(x=>x.bucket===s2.bucket&&x.mix===s2.mix&&x.date<s2.date&&x.lane!=='shared'&&x.lane!=='busy'&&x[k]!=null).slice(-4).map(x=>x[k]);
   const sh=s2.lane==='shared'||s2.lane==='busy',rkx=p=>sh?'shared lane':rk(p),pace=(s2.time/(s2.dist/100)).toFixed(2);
   cnote=s2.mix==='mix unknown'?'Stroke mix not recorded, so no rank.':sh?'Shared lane, so not ranked.':s2.n<5?'Only '+s2.n+' clear-lane '+s2.bucket+' m swims that were '+s2.mix+', so no rank yet.':'Ranked against '+s2.n+' clear-lane '+s2.bucket+' m swims that were '+s2.mix+'.';
   chips.append(chip('SWOLF',sh?null:s2.pSwolf,rkx(s2.pSwolf),'SWOLF '+s2.swolf,sh?'':why(s2.pSwolf,pr('pSwolf'))),
    chip('Time',sh?null:s2.pTime,rkx(s2.pTime),'Total time '+rt.mmss(s2.time)+' ('+pace+' min per 100 m)',sh?'':why(s2.pTime,pr('pTime'))),
    chip('Strokes',null,s2.breast==null?'not recorded':s2.breast+' B · '+s2.free+' F','Stroke mix '+(s2.breast==null?'not recorded':s2.breast+' breaststroke, '+s2.free+' freestyle lengths ('+Math.round(100*s2.free/(s2.breast+s2.free))+'% free)'),''))}}
  if(chips.childNodes.length){const nc=chips.childNodes.length;chips.childNodes.forEach((x,i)=>{x.style.setProperty('--a',(14*(1-i/nc)).toFixed(1)+'px');x.style.setProperty('--b',(14*(1-(i+1)/nc)).toFixed(1)+'px')});c.append(chips);
   const det=mk('div','det');
   /* only what the card's face does not already say */
   const extra=dets.map(d=>({'Cadence':d.val,'W/bpm':d.val,'Best min':d.short,'Time':d.val}[d.lab])).filter(Boolean);if(extra.length)det.append(mk('div','m',extra.join('. ')+'.'));dets.forEach(d=>{if(d.why)det.append(mk('div','m',d.lab+': '+(d.why.charAt(0).toLowerCase()+d.why.slice(1)).replace(':',',')))});
   det.append(mk('div','m',cnote));
   c._det=det}
  /* card face: two short lines at most. Everything behind them opens with the card. */
  {const full=[],num=v=>v===''||v==null||!Number.isFinite(+v)?null:+v;
   const nl=rt.nightLine(r.date),G=dash.data('agree'),A=G.status==='ok'&&G.data?G.data.find(q=>rt.same(q,r)&&q.kind===r.kind):null;
   const RW=dash.data(r.kind==='run'?'runs':'swims'),raw=RW.status==='ok'&&RW.data?RW.data.find(q=>rt.same(q,r)):null,e=raw?num(raw.effort):null;
   const face=[];if(nl&&A&&A.tag)face.push('Sleep: '+(A.tag==='agreed'?'predictive':'not predictive'));if(e)face.push('Effort '+e);
   if(face.length)top.append(mk('div','m brief'+(nl?' n-'+nl.read:''),face.join(' · ')));
   const lk=r.kind==='run'?rt.lockPct(r):null;
   if(lk&&lk.pct>=1){top.append(mk('div','m lockflag','Cadence lock '+(lk.exact?'':'~')+lk.pct+'%'));full.push('Heart rate followed the step rate for '+(lk.exact?'':'about ')+lk.pct+'% of the run. That part is left out of the heart-rate figures.')}
   if(nl)full.unshift(nl.txt+'.');
   const ag=rt.agreeLine(r);if(ag)full.push(ag+'.');else if(nl)full.push('Sleep made no call: there is not enough history to compare the night and the session.');
   if(A&&!A.tag&&ag)full.push('Sleep made no call: '+(A.read==='typical'?(A.perf==='typical'?'the night and the session were both close to usual overall.':'the night gave no clear signal either way.'):'the session was about usual.'));
   if(e)full.push('Effort '+e+' of 10, '+(e<=3?'easy':e<=6?'moderate':e<=8?'hard':'all out')+'.');
   
   let det=c._det;if(!det)det=c._det=mk('div','det');
   const box=mk('div','det-notes');full.forEach(t=>box.append(mk('div','m th',t)));
   if(window.COMPOUND_MINE&&window.CompoundNotes){const nb=mk('button','sess-note',r.kind==='run'?'Edit shoe or notes':'Edit lane or notes');nb.type='button';nb.addEventListener('click',ev=>{ev.stopPropagation();CompoundNotes.open({date:r.date,kind:r.kind,start:r.start})});box.append(nb)}
   det.prepend(box);
  }
  c._d=r.date;return c};

/* ---------- the two choices that apply to the whole page ---------- */
rt.menu=(label,items,value,set)=>{const s=mk('select','menu');s.setAttribute('aria-label',label);items.forEach(([v,t])=>{const o=mk('option','',t);o.value=v;o.selected=v===value;s.append(o)});s.onchange=()=>set(s.value);return s};
rt.again=(...ids)=>(ids.length?ids:Object.keys(rt._re)).forEach(k=>{try{if(rt._re[k])rt._re[k]()}catch(e){console.error(k,e)}});
dash.draw('winbar',el=>{const s=rt.sum();if(!s){el.textContent='';return}rt.sport=rt.sport||'both';
 const has=k=>{const g=dash.data(k);return g.status==='ok'&&g.data&&g.data.length>0},run=has('runs'),swim=has('swims'),ex=rt.exTypes();
 if((rt.sport==='run'&&!run)||(rt.sport==='swim'&&!swim))rt.sport='both';
 el.replaceChildren(rt.menu('Time window',rt.wins,rt.win,v=>{rt.win=v;rt.again()}),
  rt.menu('Sport',[['both','All sports']].concat(run?[['run','Runs']]:[],swim?[['swim','Swims']]:[],ex.map(t=>[rt.exSlug(t),rt.exName(t)])),rt.sport,v=>{rt.sport=v;rt._ses=null;rt.again('sessions','tapestry','effects')}))});
rt.shows=k=>!rt.sport||rt.sport==='both'||!k||k===rt.sport;

/* ---------- drawing helpers shared by the year, the strip and the cards ---------- */
rt.hash=t=>{let h=2166136261;for(let i=0;i<t.length;i++){h^=t.charCodeAt(i);h=Math.imul(h,16777619)}return ((h>>>0)%10000)/10000};
rt.stone=(x,y,a,b,seed)=>{const p1=rt.hash(seed+'a')*6.28,p2=rt.hash(seed+'b')*6.28,pts=[];for(let q=0;q<14;q++){const th=q/14*2*Math.PI,n=1.06+.11*Math.sin(3*th+p1)+.07*Math.sin(5*th+p2);pts.push([x+Math.cos(th)*a*n,y+Math.sin(th)*b*n])}return d3.line().curve(d3.curveBasisClosed)(pts)};
rt.pct=(v,all)=>{if(v==null||all.length<5)return null;const b=all.filter(x=>x<v).length,e=all.filter(x=>x===v).length;return Math.min(1,(b+(e-1)/2)/(all.length-1))};

/* ---------- trends: one picture, dots first ---------- */
/* dots are sessions, the two bars are the middle value of the last four weeks and the four before, the straight-line trend stays faint. Better is up. */
rt.trendPic=(o,W,H,end,from)=>{const DAY=864e5,D=s=>Date.parse(s+'T00:00:00Z'),t1=D(end),t0=from?Math.min(D(from),t1-56*DAY):D(o.pts[0].date),P=o.pts.filter(p=>D(p.date)>=t0&&D(p.date)<=t1),m={l:52,r:14,t:16,b:26};
 const svg=d3.create('svg').attr('viewBox','0 0 '+W+' '+H).attr('width',W).attr('height',H).attr('role','img').attr('aria-label',o.name+': '+o.say+', '+rt.tv(o,o.A)+' over four weeks, '+rt.tv(o,o.B)+' the four before');if(!P.length)return {svg,P};
 const lo=d3.min(P,p=>p.v),hi=d3.max(P,p=>p.v),pad=(hi-lo)*.08||1,x=d3.scaleLinear().domain([t0,t1]).range([m.l,W-m.r]),y=d3.scaleLinear().domain(o.up>0?[lo-pad,hi+pad]:[hi+pad,lo-pad]).range([H-m.b,m.t]),f=o.fmt||(v=>v.toFixed(hi-lo<4&&o.dp?o.dp:0));
 y.ticks(4).forEach(v=>svg.append('text').attr('x',m.l-8).attr('y',y(v)+4).attr('text-anchor','end').attr('class','tr-ax').text(f(v)));
 const n=Math.max(2,Math.min(7,Math.floor((W-m.l)/110)));d3.range(n).forEach(i=>{const t=t0+(t1-t0)*i/(n-1);svg.append('line').attr('x1',x(t)).attr('x2',x(t)).attr('y1',m.t).attr('y2',H-m.b).style('stroke','var(--cds-chart-grid)');svg.append('text').attr('x',x(t)).attr('y',H-7).attr('text-anchor',i===0?'start':i===n-1?'end':'middle').attr('class','tr-ax').text(d3.utcFormat(t1-t0>300*DAY?'%b %Y':'%b %-d')(new Date(t)))});
 if(P.length>=6){const mx=d3.mean(P,p=>D(p.date)),my=d3.mean(P,p=>p.v),k=d3.sum(P,p=>(D(p.date)-mx)*(p.v-my))/d3.sum(P,p=>(D(p.date)-mx)**2),a=D(P[0].date),b=D(P[P.length-1].date);svg.append('path').attr('d','M'+x(a)+' '+y(my+k*(a-mx))+'L'+x(b)+' '+y(my+k*(b-mx))).style('stroke','var(--color-fg-muted)').style('stroke-dasharray','2 6').style('opacity',.7)}
 [[o.B,55,28,'var(--dot0)'],[o.A,27,0,'var(--dot1)']].forEach(([v,a,b])=>{if(v==null)return;const xa=x(Math.max(t0,t1-a*DAY)),xb=x(t1-b*DAY);svg.append('line').attr('x1',xa).attr('x2',xb).attr('y1',y(v)).attr('y2',y(v)).style('stroke','var(--color-fg)').style('stroke-width',2).style('opacity',.8)});
 svg.selectAll('circle').data(P).join('circle').attr('cx',p=>x(D(p.date))).attr('cy',p=>y(p.v)).attr('r',o.night?3.5:6.5).style('fill',p=>t1-D(p.date)<28*DAY?'var(--dot1)':'var(--dot0)');
 [[o.B,55],[o.A,27]].forEach(([v,a])=>{if(v!=null)svg.append('text').attr('x',x(Math.max(t0,t1-a*DAY))).attr('y',y(v)-7).attr('class','tr-md').text(rt.tv(o,v))});
 return {svg,P}};
/* what a run or swim row can be split by, once it is open */
rt.splits={};
rt.splitRow=(o,T)=>{const sel=rt.splits[o.id]=rt.splits[o.id]||{},five=dash.data('five').data||[],out=Object.assign({},o),menus=[],again=()=>rt.again('trends');
 if(o.runs){const M={power:['Average power',r=>r.power,' W',0,1],best:['Best minute',null,' W',0,1],low:['Weakest minute',null,' W',0,1],pace:['Pace',r=>r.pace,' /km',0,-1]},pk=dash.data('peakRuns').data||[];
  const cls=Array.from(new Set(five.map(r=>r.cls))),dc=sel.cls||(o.cls||'all'),be=sel.band||'any',me=o.name==='Power'?(sel.m||'power'):'eff';
  if(o.name==='Power')menus.push(rt.menu('Measure',Object.keys(M).map(k=>[k,M[k][0]]),me,v=>{sel.m=v;again()}));
  menus.push(rt.menu('Distance',[['all','All distances']].concat(cls.sort((a,b)=>parseFloat(a.replace('under ','-'))-parseFloat(b.replace('under ','-'))).map(c=>[c,c])),dc,v=>{sel.cls=v;again()}),
   rt.menu('Effort',[['any','Any effort'],['easy','Easy'],['moderate','Moderate'],['hard','Hard']],be,v=>{sel.band=v;again()}));
  const ok=r=>(dc==='all'||r.cls===dc)&&(be==='any'||r.band===be),R=five.filter(ok);
  if(me==='eff')out.pts=R.filter(r=>r.power&&r.hr).map(r=>({date:r.date,v:r.power/r.hr}));
  else if(me==='best'||me==='low'){const S=new Set(R.map(r=>r.date+'|'+r.km));out.pts=pk.filter(p=>S.has(p.date+'|'+p.km)||R.some(r=>r.date===p.date&&Math.abs(r.km-p.km)<.1)).map(p=>({date:p.date,v:me==='best'?p.pPow:p.lPow})).filter(p=>p.v!=null)}
  else out.pts=R.map(r=>({date:r.date,v:M[me][1](r)})).filter(p=>p.v>0);
  if(me!=='eff'){out.name=M[me][0];out.unit=M[me][2];out.up=M[me][4];if(me==='pace'){out.fmt=rt.pace;out.words=['Faster','Slower']}}
  out.note='';if(out.pts.length)rt.judge(out)}
 else if(o.strokes){const ST=(dash.data('strokeRows').data||[]).filter(r=>r.n>=10),names={breast:'Breaststroke',free:'Freestyle'},have=Array.from(new Set(ST.map(r=>r.stroke))),st=sel.st||o.stroke;
  if(have.length>1)menus.push(rt.menu('Stroke',have.map(k=>[k,names[k]||k]),st,v=>{sel.st=v;again()}));
  if(st!==o.stroke){out.pts=ST.filter(r=>r.stroke===st).map(r=>({date:r.date,v:r[o.strokes]}));out.note='all lanes';if(out.pts.length)rt.judge(out)}}
 return {o:out,menus}};

/* the year as a heat map: one row per measure, one column per week. Colour is rank among your own weeks, size is distance. */
rt.yearRows=()=>{const T=rt.trendRows(),S=rt.sum();if(!T||!S)return null;const DAY=864e5,D=s=>Date.parse(s+'T00:00:00Z'),iso=t=>new Date(t).toISOString().slice(0,10),mon=t=>t-((new Date(t).getUTCDay()+6)%7)*DAY,wk=d=>iso(mon(D(d)));
 const end=mon(D(S.asof)),first=mon(D([].concat(...T.rows.map(o=>o.pts[0].date)).sort()[0])),weeks=[];for(let t=Math.max(first,end-52*7*DAY);t<=end;t+=7*DAY)weeks.push(iso(t));
 const rk={Power:'rp','Watts per beat':'re'},src={},runs=(dash.data('runs').data||[]).map(r=>({date:r.date,cls:CFG.classOf(+r.distance_km),p:+r.avg_power_w||null,e:+r.avg_power_w&&+r.avg_hr_bpm?r.avg_power_w/r.avg_hr_bpm:null}));
 {const C={};runs.forEach(r=>(C[r.cls]=C[r.cls]||[]).push(r));Object.values(C).forEach(g=>[['p','rp'],['e','re']].forEach(([k,to])=>{const all=g.map(r=>r[k]).filter(x=>x!=null);g.forEach(r=>{r[to]=r[k]==null?null:rt.pct(r[k],all)})}))}
 (dash.data('nights').data||[]).forEach(n=>{src[n.date]=/autosleep/i.test(n.source||'')?'a':n.source?'w':''});
 T.rows.forEach(o=>{const by={},put=(d,v)=>{const w=wk(d);(by[w]=by[w]||[]).push(v)};
  if(o.size){o.pts.concat(o.part||[]).forEach(p=>put(p.date,p.v));const mx=Math.max(...weeks.map(w=>(by[w]||[0])[0]),.1);o.cells=weeks.map(w=>({v:by[w]?by[w][0]:0,s:by[w]?by[w][0]/mx:0}));return}
  /* runs are ranked against runs of their own distance first, so a week of long runs is not marked down for being long */
  if(o.runs)runs.forEach(r=>{const q=r[rk[o.name]];if(q!=null)put(r.date,q)});else o.pts.forEach(p=>put(p.date,p.v));
  const raw={};o.pts.forEach(p=>{const w=wk(p.date);(raw[w]=raw[w]||[]).push(p.v)});
  const med=weeks.map(w=>by[w]?rt.med(by[w]):null);
  /* two sleep apps read heart rate and HRV differently: when the source changed, each side is ranked by itself */
  let side=weeks.map(()=>0);if(o.night){const g=weeks.map(w=>{const c={};for(let i=0;i<7;i++){const s=src[iso(D(w)+i*DAY)];if(s)c[s]=(c[s]||0)+1}return (c.a||0)>(c.w||0)?1:0}),n=g.filter(Boolean).length;if(n>=8&&g.length-n>=8)side=g}
  o.cells=med.map((v,i)=>{const all=med.filter((x,j)=>x!=null&&side[j]===side[i]),p=rt.pct(v,all);return {v:raw[weeks[i]]?rt.med(raw[weeks[i]]):null,r:v==null?null:p==null?undefined:o.runs||o.up>0?p:1-p,seam:i>0&&side[i]!==side[i-1]}})});
 return Object.assign(T,{weeks})};
rt.yearMap=(el,sport,mark)=>{rt._re.trends=()=>{if(el.isConnected)rt.yearMap(el,sport,mark)};const T=rt.yearRows();if(!T||!T.rows.length){el.replaceChildren(mk('p','note','Nothing to compare yet. Trends need a few sessions.'));return}
 const wide=el.clientWidth>680,W=Math.max(220,wide?el.clientWidth-(172+250+32):el.clientWidth),N=Math.min(T.weeks.length,wide?53:26),off=T.weeks.length-N,WK=T.weeks.slice(off),CW=Math.min(26,W/N),H=wide?40:34,open=rt._trOpen=rt._trOpen||new Set(),D=s=>Date.parse(s+'T00:00:00Z'),DAY=864e5;
 if(rt._wk==null||!WK.includes(rt._wk))rt._wk=WK[Math.max(0,N-2)];
 const rows=T.rows.filter(o=>!o.sport||o.sport===sport),marks=[],read=mk('p','yr-read');read.setAttribute('aria-live','polite');el.replaceChildren();
 const say=()=>{const i=T.weeks.indexOf(rt._wk),bits=rows.map(o=>{const c=o.cells[i];if(!c||c.v==null||(o.size&&!c.v))return '';return o.name.toLowerCase().replace('hrv','HRV').replace('swolf','SWOLF')+' '+rt.tv(o,c.v)}).filter(Boolean);read.replaceChildren(mk('b','','Week of '+rt.md(rt._wk)+': '),bits.join(', ')+'.');marks.forEach(m=>m.attr('x',(i-off)*CW))};
 const svgFor=h=>d3.create('svg').attr('viewBox','0 0 '+W+' '+h).attr('width',W).attr('height',h).attr('class','yr-svg');
 const line=()=>mk('div','yr-row');
 /* months, the training blocks marked injured, and the chosen window */
 {const r=line(),s=svgFor(24),rg=rt.range();let last=-99;WK.forEach((w,i)=>{const d=new Date(D(w)+6*DAY);if((i===0||d.getUTCDate()<=7)&&i*CW-last>=34&&i<N-1){last=i*CW;s.append('text').attr('x',i*CW).attr('y',12).attr('class','tr-ax').text(d3.utcFormat('%b')(d))}});
  const span=(a,b,c,t)=>{const x0=Math.max(0,(D(a)-D(WK[0]))/DAY/7*CW),x1=Math.min(N*CW,(D(b)-D(WK[0]))/DAY/7*CW+CW/7);if(x1>x0)s.append('line').attr('x1',x0).attr('x2',x1).attr('y1',19).attr('y2',19).style('stroke',c).style('stroke-width',2).append('title').text(t)};
  if(rg&&rt.win!=='all')span(rg.from,rg.to,'var(--color-fg-muted)','The time window picked above');
  CFG.blocks.filter(b=>b.type==='injured').forEach(b=>span(b.from,b.to||rt.sum().asof,'var(--rest)',b.name));
  r.append(mk('span'),s.node(),mk('span'));el.append(r)}
 let grp='';rows.forEach(o=>{o.id=o.grp+o.name;const r=line();if(grp&&grp!==o.grp)r.classList.add('gap');grp=o.grp;
  const nm=mk('button','yr-n'+(o.name===mark?' mark':''),o.name),vd=mk('button','yr-v'),s=svgFor(H);[nm,vd].forEach(b=>{b.type='button'});vd.tabIndex=-1;
  vd.append(mk('b',o.dir?'':'same',o.say),mk('small','',o.A==null?'':rt.tv(o,o.A)+(o.B==null?'':', was '+rt.tv(o,o.B))));
  marks.push(s.append('rect').attr('y',0).attr('width',CW).attr('height',H).style('fill','var(--color-fg)').style('opacity',.13));
  o.cells.slice(off).forEach((c,i)=>{const x=i*CW+CW/2,y=H/2,k=o.name+WK[i];
   if(o.size){if(c.s>0)s.append('path').attr('d',rt.stone(x,y,2+(CW*.5-2)*Math.sqrt(c.s),2.5+(H*.46-2.5)*Math.sqrt(c.s),k)).style('fill','var(--dist)')}
   else if(c.r!==null)s.append('path').attr('d',rt.stone(x,y,CW*.5,H*.46,k)).style('fill',c.r===undefined?'#64748b':rt.rank(c.r));
   if(o.size?!(c.s>0):c.r===null)s.append('circle').attr('cx',x).attr('cy',y).attr('r',1.2).style('fill','var(--color-fg-muted)').style('opacity',.7);
   if(c.seam)s.append('line').attr('x1',i*CW).attr('x2',i*CW).attr('y1',0).attr('y2',H).style('stroke','var(--color-fg)').style('stroke-dasharray','2 3').style('opacity',.8)});
  s.attr('role','img').attr('aria-label',o.name+' by week, last '+N+' weeks').on('click',ev=>{const q=s.node().getBoundingClientRect(),i=Math.floor((ev.clientX-q.left)/q.width*W/CW);if(WK[i]){rt._wk=WK[i];say()}});
  const full=mk('div','tr-full');const set=on=>{nm.setAttribute('aria-expanded',on);full.hidden=!on;if(!on)return;
   const {o:q,menus}=rt.splitRow(o,T),pic=mk('div','chart');let txt;
   if(q.pts.length<2){pic.append(mk('p','note','Fewer than two sessions fit that choice.'));txt=''}else{const z=rt.trendPic(q,Math.max(300,el.clientWidth),rt.phone()?280:360,T.end,T.from);if(z.P.length)pic.append(z.svg.node());else pic.append(mk('p','note','Nothing in this window.'));
    const t=rt.tip(pic);z.svg.selectAll('circle').on('mousemove',(ev,p)=>t.show(ev,rt.md(p.date)+': '+rt.tv(q,p.v))).on('mouseleave',t.hide);
    txt=q.say+(q.late?' ('+q.late+')':'')+'. Latest '+rt.tv(q,q.last.v)+'. '+q.nA+' against '+q.nB+(o.night?' nights':o.size?' weeks':' sessions')+(q.note?', '+q.note:'')+'.'+(o.load?' '+o.load:'')}
   const bar=mk('div','tr-bar');menus.forEach(m=>bar.append(m));bar.append(mk('span','',txt));full.replaceChildren(pic,bar)};
  nm.onclick=vd.onclick=()=>{const on=full.hidden;open.clear();if(on)open.add(o.id);rt.again('trends')};
  r.append(nm,s.node(),vd);el.append(r,full);set(open.has(o.id))});
 el.append(read);say()};

/* ---------- inside each session: thirds as stones, the middle 80% beneath ---------- */
rt.sid=r=>r.date+'|'+(r.start||'')+'|'+r.kind;
rt.findSession=q=>(dash.data('allSessions').data||[]).find(r=>r.kind===q.kind&&rt.same(r,q));
rt.phone=()=>window.innerWidth<620;
rt.openSession=(q,stay)=>{const r=rt.findSession(q);if(!r)return;const id=rt.sid(r),D=document.querySelector('.rt dialog[open]');
 /* inside a full-screen session (phone, or a mosaic day) the next one takes its place */
 if(D&&D._ses){rt.sessionInto(D,r,D._back);return}
 if(rt.phone()){const d=mk('dialog','mo-dlg se-dlg');document.querySelector('.rt').append(d);d.addEventListener('close',()=>d.remove());rt.sessionInto(d,r);return}
 rt._ses=rt._ses===id&&!stay?'':id;rt.again('sessions');if(rt._ses){const c=document.querySelector('[data-draw=sessions] .sess.open');if(c){const t=c.getBoundingClientRect().top;if(t<70||t>innerHeight-120)scrollBy({top:t-80,behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'})}}};
rt.strip=(el,kind,here,mark)=>{rt._re.strip=()=>{if(el.isConnected)rt.strip(el,kind,here,mark)};const G=dash.data('inner'),all=G.status==='ok'&&G.data?G.data:[];
 const R0=rt.W(all.filter(r=>r.kind===kind)),run=kind==='run',bar=mk('div','st-bar');
 if(!R0.length){el.replaceChildren(bar,mk('p','note',all.length?'No '+(run?'runs':'swims')+' with thirds in this window.':'Thirds need a workout file with second-by-second or length data.'));return}
 const LW=rt.phone()?66:118,W=el.clientWidth-LW,CW=Math.max(28,Math.min(62,W/Math.max(6,R0.length))),R=R0.slice(-Math.floor(W/CW)),TH=CW<42?56:66,NH=38,MH=104,H=NH+3*TH+MH+22,mid=r=>r.mid;
 bar.append(mk('span','note',(run?'Watts per beat':'SWOLF')+' by third'+(R.length<R0.length?', latest '+R.length+' of '+R0.length:'')));
 const lab=mk('div','st-lab');lab.style.width=LW+'px';const L=[['Night before',null,NH],['First third',0,TH],['Middle third',1,TH],['Last third',2,TH],['Middle 80%',3,MH]];
 L.forEach(([t,j,h])=>{const b=mk(j==null?'span':'button','',rt.phone()?t.replace(' third','').replace(' before',''):t);b.style.height=h+'px';if(j!=null){b.type='button';b.setAttribute('aria-expanded',rt._third===j);if(j===mark)b.className='mark';b.onclick=()=>{rt._third=rt._third===j?null:j;rt.again('strip')}}lab.append(b)});
 const svg=d3.create('svg').attr('width',CW*R.length).attr('height',H).attr('viewBox','0 0 '+CW*R.length+' '+H).attr('role','group').attr('aria-label',(run?'Runs':'Swims')+' by thirds');
 const ends=R.filter(r=>r.lo!=null&&r.hi!=null),a=d3.quantile(ends.map(r=>Math.min(r.lo,r.hi)).sort(d3.ascending),0),b=d3.quantile(ends.map(r=>Math.max(r.lo,r.hi)).sort(d3.ascending),.97),y=d3.scaleLinear().domain(run?[a,b]:[b,a]).range([NH+3*TH+MH-6,NH+3*TH+8]).clamp(true);let lastX=-99,lastM='';
 R.forEach((r,i)=>{const cx=CW*(i+.5),id=rt.sid(r),on=here===id,g=svg.append('g').attr('class','st-c').attr('tabindex',0).attr('role','button').attr('aria-label',rt.md(r.date)+', open').attr('aria-expanded',on).datum(r);
  g.append('path').attr('d',rt.stone(cx,NH+TH*1.5,CW*.5,TH*1.56,id+'g')).style('fill',on?'var(--ground-on)':'var(--ground)');
  if(r.night==='good')g.append('path').attr('d',rt.stone(cx,NH/2,Math.min(CW*.4,14),12,id+'n')).style('fill','var(--warm)');else if(r.night==='poor')g.append('path').attr('d',rt.stone(cx,NH/2,Math.min(CW*.36,12),11,id+'n')).attr('class','st-hole');else if(r.night)g.append('path').attr('d',rt.stone(cx,NH/2,5,5,id+'n')).style('fill','var(--warm)').style('opacity',.7);
  const wd=CW*(.25+.17*(r.re==null?.5:r.re));for(let j=0;j<3;j++){const yy=NH+TH*(j+.5),d=rt.stone(cx,yy,wd,TH*.44,id+j);
   if(!r.a){g.append('path').attr('d',d).attr('class','st-hole');continue}
   g.append('path').attr('d',d).style('fill',r.ra?rt.rank(r.ra[j]):'#64748b');
   if(r.ra&&r.ra[j]>=.8)g.append('path').attr('d','M'+(cx-wd*.5)+' '+(yy+TH*.40)+'Q'+cx+' '+(yy+TH*.54)+' '+(cx+wd*.6)+' '+(yy+TH*.34)).attr('class','st-peak')}
  if(r.lo!=null&&r.hi!=null)g.append('line').attr('x1',cx).attr('x2',cx).attr('y1',y(r.lo)).attr('y2',y(r.hi)).attr('class','st-range');
  if(r.m1!=null&&r.m2!=null)g.append('line').attr('x1',cx).attr('x2',cx).attr('y1',y(r.m1)).attr('y2',y(r.m2)).attr('class','st-mid');
  const mo=rt.md(r.date).split(' '),t=mo[0]===lastM?mo[1]:mo.join(' ');{const w=t.length*7+4;if(cx-w/2>lastX){g.append('text').attr('x',Math.max(cx,w/2)).attr('y',H-6).attr('text-anchor','middle').attr('class','tr-ax').text(t);lastX=(Math.max(cx,w/2))+w/2+4;lastM=mo[0]}}
  g.append('rect').attr('x',cx-CW/2).attr('y',0).attr('width',CW).attr('height',H).style('fill','transparent');
  g.on('click',()=>rt.openSession(r)).on('keydown',ev=>{if(ev.key==='Enter'||ev.key===' '){ev.preventDefault();rt.openSession(r)}})});
 const box=mk('div','st');box.append(lab,svg.node());el.replaceChildren(bar,box);
 /* a row label opens that third (or the width of the middle 80%) over time */
 if(rt._third!=null){const j=rt._third,o={name:L[j+1][0],up:j===3?-1:run?1:-1,dp:run&&j<3?2:run?0:1,unit:j===3&&run?' W':'',k:5,words:j===3?['Steadier','More uneven']:null,pts:all.filter(r=>r.kind===kind).map(r=>({date:r.date,v:j===3?r.spread:r.a&&r.a[j]})).filter(p=>p.v!=null)},T=rt.trendRows();
  if(T&&o.pts.length>2){rt.judge(o);const full=mk('div','tr-full'),pic=mk('div','chart'),z=rt.trendPic(o,Math.max(300,el.clientWidth),rt.phone()?280:360,T.end,T.from);pic.append(z.svg.node());const t=rt.tip(pic);z.svg.selectAll('circle').on('mousemove',(ev,p)=>t.show(ev,rt.md(p.date)+': '+rt.tv(o,p.v))).on('mouseleave',t.hide);
   full.append(mk('b','',o.name+(j===3?', width of the range':'')+': '+o.say.toLowerCase()),mk('span','note','  '+rt.tv(o,o.A)+(o.B==null?'':', was '+rt.tv(o,o.B))),pic);el.append(full)}}};

/* one session, three layers down. First its gems: what this session held, each with the way that measure is moving.
   A gem opens the same gem over time (the strip for thirds, the year for the rest), and a row there opens the dated graph. */
rt.gems=r=>{const T=rt.trendRows(),run=r.kind==='run',G=dash.data('inner').data||[],q=G.find(x=>x.kind===r.kind&&rt.same(x,r)),row=n=>T&&T.rows.find(o=>o.name===n&&(!o.sport||o.sport===r.kind)),out={in:[],on:[]};
 if(q){const J=[['First third',0],['Middle third',1],['Last third',2]].map(([n,j])=>{const o={name:n,up:run?1:-1,dp:run?2:1,unit:'',k:5,pts:G.filter(x=>x.kind===r.kind&&x.a).map(x=>({date:x.date,v:x.a[j]}))};if(rt.judge&&o.pts.length>2)rt.judge(o);return {name:n,go:'strip',mark:j,v:q.a?rt.tv(o,q.a[j]):'',r:q.a?(q.ra?q.ra[j]:undefined):null,o}});out.in=J;
  if(q.m1!=null){const o={name:'Middle 80%',up:-1,dp:run?0:1,unit:run?' W':'',k:5,words:['Steadier','More uneven'],plain:1,pts:G.filter(x=>x.kind===r.kind&&x.spread!=null).map(x=>({date:x.date,v:x.spread}))};if(rt.judge&&o.pts.length>2)rt.judge(o);out.in.push({name:'Middle 80%',go:'strip',mark:3,bar:q,v:Math.min(Math.round(q.m1),Math.round(q.m2))+'–'+Math.max(Math.round(q.m1),Math.round(q.m2))+(run?' W':''),o})}}
 const wk=d=>{const t=Date.parse(d+'T00:00:00Z');return new Date(t-((new Date(t).getUTCDay()+6)%7)*864e5).toISOString().slice(0,10)},pool=n=>{const o=row(n);return o?o.pts.map(p=>p.v):[]};
 const add=(n,v,p,label)=>{const o=row(n);if(o&&v!=null)out.on.push({name:label||n,go:'year',mark:n,v:rt.tv(o,v),r:p,o})};
 const near=(n,v)=>{const p=rt.pct(v,pool(n)),o=row(n);return p==null?undefined:o&&o.up<0?1-p:p};
 if(run){const t=(dash.data('tapestry').data||[]).find(x=>rt.same(x,r));add('Power',r.power||null,t&&t.pPower!=null?t.pPower:undefined);add('Watts per beat',r.power&&r.hr?r.power/r.hr:null,t&&t.pEff!=null?t.pEff:undefined);if(q&&q.fin!=null)add('Run finish',q.fin,near('Run finish',q.fin),'Finish')}
 else{const st=row('SWOLF'),sr=(dash.data('strokeRows').data||[]).find(x=>rt.same(x,r)&&(!st||x.stroke===st.stroke));if(sr){[['SWOLF','swolf'],['Seconds per length','time'],['Strokes per length','strokes']].forEach(([n,k])=>add(n,sr[k],near(n,sr[k])))}else if(r.swolf!=null)add('SWOLF',r.swolf,undefined);if(q&&q.fin!=null)add('Swim finish',q.fin,near('Swim finish',q.fin),'Finish')}
 {const n=run?'Run distance':'Swim distance',o=row(n);if(o){const w=o.pts.concat(o.part||[]).find(p=>p.date===wk(r.date)),mx=Math.max(...pool(n),.1);if(w)out.on.push({name:'Distance that week',go:'year',mark:n,v:rt.tv(o,w.v),size:w.v/mx,o})}}
 const N=(dash.data('nights').data||[]).find(n=>n.date===r.date);if(N){const h=+N.sleep_hr||null,v=+N.hrv||null;add('Sleep heart rate',h,near('Sleep heart rate',h));add('HRV',v,near('HRV',v))}
 return out};
rt.sessionDetail=(r,c)=>{const p=mk('div','se-det'),g=rt.gems(r),under=mk('div','se-under'),id=rt.sid(r),btns=[];
 const show=()=>{const s=rt._gem;btns.forEach(([b,k])=>b.setAttribute('aria-expanded',!!s&&s.go===k.go&&s.mark===k.mark));under.replaceChildren();under.hidden=!s||(s.go==='strip'&&!g.in.length);if(under.hidden)return;
  const run=r.kind==='run',box=mk('div');under.append(mk('p','note',s.go==='strip'?'This '+(run?'run':'swim')+' is lit. Tap a row’s name for its graph, or a column for that session.':'The year, week by week: navy is your weakest, green your best; for distance, bigger is more. Tap a name for its graph.'),box);
  if(s.go==='strip')rt.strip(box,r.kind,id,s.mark);else{rt._wk=null;const t=Date.parse(r.date+'T00:00:00Z');rt._wk=new Date(t-((new Date(t).getUTCDay()+6)%7)*864e5).toISOString().slice(0,10);rt.yearMap(box,r.kind,s.mark)}};
 const gem=k=>{const b=mk('button','gem'),s=d3.create('svg').attr('viewBox','0 0 92 58').attr('aria-hidden','true');b.type='button';
  if(k.bar){const x=d3.scaleLinear().domain([k.bar.lo==null?k.bar.m1:k.bar.lo,k.bar.hi==null?k.bar.m2:k.bar.hi]).range([6,86]);s.append('line').attr('x1',6).attr('x2',86).attr('y1',29).attr('y2',29).attr('class','st-range');s.append('line').attr('x1',x(k.bar.m1)).attr('x2',x(k.bar.m2)).attr('y1',29).attr('y2',29).attr('class','st-mid')}
  else if(k.size!=null)s.append('path').attr('d',rt.stone(46,29,10+30*Math.sqrt(k.size),7+18*Math.sqrt(k.size),id+k.name)).style('fill','var(--dist)');
  else s.append('path').attr('d',rt.stone(46,29,40,25,id+k.name)).attr('class',k.r===null?'st-hole':'').style('fill',k.r===null?null:k.r===undefined?'#64748b':rt.rank(k.r));
  if(k.r>=.8)s.append('path').attr('d','M28 52Q47 59 68 49').attr('class','st-peak');
  if(!k.bar&&k.v)s.append('text').attr('x',46).attr('y',34).attr('text-anchor','middle').attr('class','se-t').text(k.v.replace(/ (bpm|km)$/,''));
  const say=k.o&&k.o.say?k.o.say:'';b.append(s.node(),mk('b','',k.name),mk('span',say==='No change'||say==='Too few yet'?'':'mv',(k.bar?k.v+(say?', ':''):k.r===null?'no usable heart rate':'')+(k.r===null?'':say.toLowerCase())));
  b.title=k.name+(k.v?' '+k.v:'')+(say?'. Last four weeks against the four before: '+say.toLowerCase():'');
  b.onclick=()=>{const same=rt._gem&&rt._gem.go===k.go&&rt._gem.mark===k.mark;rt._gem=same?null:{go:k.go,mark:k.mark};rt._third=null;(rt._trOpen||new Set()).clear();show()};btns.push([b,k]);return b};
 const set=(h,L)=>{if(!L.length)return;const d=mk('div','gems');d.append(mk('h4','se-h',h));const w=mk('div','gem-row');L.forEach(k=>w.append(gem(k)));d.append(w);p.append(d)};
 set('Inside it',g.in);set('Beside your others',g.on);p.append(under);
 const G=dash.data('inner').data||[],q=G.find(x=>x.kind===r.kind&&rt.same(x,r)),run=r.kind==='run',tx=mk('div','se-tx'),det=c._det;
 if(det){const notes=det.querySelector('.det-notes'),btn=notes&&notes.querySelector('button');if(btn)btn.remove();const L=[];
  if(q&&q.lo!=null&&q.hi!=null)L.push((run?'Weakest minute ':'Weakest length ')+Math.round(q.lo)+(run?' W':'')+', best '+Math.round(q.hi)+(run?' W':'')+'.');
  const a=[];if(run&&q){if(q.temp!=null)a.push(String(q.temp).replace('-','−')+' °C');if(q.hum!=null)a.push(q.hum+'% humidity'+(q.dew!=null?' (dew point '+String(q.dew).replace('-','−')+' °C)':''));if(q.aqhi!=null)a.push('AQHI '+q.aqhi);if(q.uv!=null)a.push('UV '+q.uv)}
  const one=mk('div'),two=mk('div');one.append(mk('h4','se-h','Before and around it'),...(notes?Array.from(notes.childNodes):[]),...(a.length?[mk('p','m',a.join(', ')+'.')]:[]),...(btn?[btn]:[]));two.append(mk('h4','se-h','The numbers behind it'),...L.map(t=>mk('p','m',t)),...Array.from(det.childNodes).filter(n=>n!==notes));tx.append(one,two)}
 p.append(tx);p._show=show;return p};
rt.sessionInto=(dlg,q,back)=>{const r=rt.findSession(q);if(!r)return;const c=rt.card(r),d=rt.sessionDetail(r,c),x=mk('button','mo-close',back?'Back to the day':'Close');x.type='button';x.autofocus=true;dlg._ses=true;dlg._back=back;x.onclick=()=>{dlg._ses=false;if(back)back();else dlg.close()};dlg.addEventListener('close',()=>{dlg._ses=false},{once:true});c.classList.add('open');dlg.replaceChildren(c,d,x);if(!dlg.open)dlg.showModal();dlg.scrollTop=0;d._show()};
rt.exId=r=>'x|'+r.date+'|'+r.slug+'|'+r.min;
rt.exDetail=r=>{const p=mk('div','se-det'),box=mk('div');p.append(mk('p','note','The year, week by week; bigger is more. Tap a name for its graph.'),box);p._show=()=>{rt._wk=null;rt.yearMap(box,r.slug,rt.exName(r.type))};return p};
rt.exOpen=r=>{const id=rt.exId(r);if(!rt.phone()){rt._ses=rt._ses===id?'':id;rt.again('sessions');return}const d=mk('dialog','mo-dlg se-dlg'),x=mk('button','mo-close','Close'),t=rt.exDetail(r);x.type='button';x.autofocus=true;x.onclick=()=>d.close();d.addEventListener('close',()=>d.remove());d.append(rt.exCard(r),t,x);document.querySelector('.rt').append(d);d.showModal();t._show()};
dash.draw('sessions',el=>{const g=dash.data('allSessions');if(g.status!=='ok'||!g.data||!g.data.length){el.textContent='';return}
 if(rt._ses==null&&!rt.phone()){const L=g.data.filter(r=>rt.shows(r.kind)).slice(0,6),I=dash.data('inner').data||[],f=L.find(r=>I.some(q=>q.kind===r.kind&&q.a&&rt.same(q,r)))||L[0];rt._ses=f?rt.sid(f):''}
 const ex=rt.exRows().filter(r=>rt.shows(r.slug)),six=g.data.filter(r=>rt.shows(r.kind)).slice(0,6).concat(ex).sort((a,b)=>a.date<b.date?1:a.date>b.date?-1:0).slice(0,rt.phone()?3:6),n=Math.max(1,Math.min(3,Math.floor((el.clientWidth+20)/310))),id=r=>r.type?rt.exId(r):rt.sid(r);
 const build=r=>{const c=rt.card(r),go=()=>r.type?rt.exOpen(r):rt.openSession(r);const on=!rt.phone()&&rt._ses===id(r);c.classList.toggle('open',on);c.tabIndex=0;c.setAttribute('role','button');c.setAttribute('aria-expanded',on);c.onclick=go;c.onkeydown=ev=>{if(ev.target===c&&(ev.key==='Enter'||ev.key===' ')){ev.preventDefault();go()}};return c};
 el.replaceChildren();const picked=!rt.phone()&&rt._ses?g.data.find(r=>rt.sid(r)===rt._ses):null;
 const row=(list,one)=>{const w=mk('div','se-row'+(one?' one':''));w.style.setProperty('--n',n);let op=null;list.forEach(r=>{const c=build(r);if(c.classList.contains('open'))op=r.type?rt.exDetail(r):rt.sessionDetail(r,c);w.append(c)});if(op){w.append(op);later.push(op)}return w},later=[];
 if(picked&&!six.some(r=>id(r)===rt._ses))el.append(mk('h3','se-t2','Picked'),row([picked],n>1),mk('h3','se-t2','Latest six'));
 for(let i=0;i<six.length;i+=n)el.append(row(six.slice(i,i+n)));later.forEach(d=>d._show())});

/* ---------- what might affect it: one sentence per influence, one measure (the finish), and nothing said below a clear gap ---------- */
rt.effects=()=>{const G=dash.data('inner').data||[],F=rt.sport==='both'?['run','swim']:[rt.sport],out=[];
 const ask=(kind,name,la,lb,test,yes,no,o)=>{if(!F.includes(kind))return;const all=G.filter(r=>r.kind===kind&&(kind==='run'||!/shared|busy/.test(r.lane||''))),inW=new Set(rt.W(all)),up=kind==='run'?1:-1;
  const diff=f=>{const V=all.filter(r=>f(r)!=null),P=[];V.forEach((r,i)=>{if(i<5||!inW.has(r))return;const g=test(r);if(g==null)return;P.push({r,g,v:f(r)-rt.med(V.slice(i-5,i).map(f))})});return P};
  const P=diff(r=>r.fin),A=P.filter(p=>p.g).map(p=>p.v),B=P.filter(p=>!p.g).map(p=>p.v),e={kind,name,la,lb,P,A,B,up,o:o||{}};
  if(A.length<4||B.length<4){e.few=true;e.say='Too few '+(kind==='run'?'runs':'swims')+' to compare yet.'}else{const z=rt.shift(A,B);e.d=z?z.d:0;e.clear=!!z&&z.z>=2;e.say=e.clear?(z.d*up>0?yes:no):(o&&o.none)||'No clear effect on the finish.'}
  e.more=()=>[['First third',r=>r.a&&r.a[0],kind==='run'?2:1],['Last third',r=>r.a&&r.a[2],kind==='run'?2:1],['Middle 80% width',r=>r.spread,kind==='run'?0:1]].map(([n,f,dp])=>{const Q=diff(f),a=Q.filter(p=>p.g).map(p=>p.v),b=Q.filter(p=>!p.g).map(p=>p.v);if(a.length<4||b.length<4)return null;const d=rt.med(a)-rt.med(b);return n.toLowerCase()+' '+(d>0?'+':d<0?'−':'')+Math.abs(d).toFixed(dp)}).filter(Boolean);
  out.push(e)};
 const night=r=>r.night==='good'?true:r.night==='poor'?false:null,T=rt.W(G.filter(r=>r.kind==='run'&&r.temp!=null)).map(r=>r.temp),mt=T.length?Math.round(rt.med(T)):0,deg=t=>String(t).replace('-','−')+' °C';
 ask('run','Night before','After a good night','After a poor night',night,'After a good night, runs finish stronger.','After a good night, runs finish weaker.');
 ask('run','Temperature','Below '+deg(mt),deg(mt)+' and above',r=>r.temp==null?null:r.temp<mt,'Below '+deg(mt)+', runs finish stronger.','Below '+deg(mt)+', runs finish weaker.');
 ask('run','Dew point','10 °C and above','Below 10 °C',r=>r.dew==null?null:r.dew>=10,'In damp, heavy air, runs finish stronger.','In damp, heavy air, runs finish weaker.',{hint:'Dew point is how much water the air holds. Under 10 °C it hardly matters, so this waits for warm weather.'});
 ask('run','Air quality','AQHI 4 and above','AQHI 1 to 3',r=>r.aqhi==null?null:r.aqhi>=4,'On smoky days, runs finish stronger.','On smoky days, runs finish weaker.',{hint:'No export carries AQHI. Add it to a run in Notes on days it matters, and on a few ordinary days to compare with.'});
 ask('run','Ran the day before','Ran the day before','Did not',r=>r.ran,'After a run the day before, runs finish stronger.','After a run the day before, runs finish weaker.');
 ask('run','Swam the day before','Swam the day before','Did not',r=>r.swam,'After a swim the day before, runs finish stronger.','After a swim the day before, runs finish weaker.');
 ask('swim','Night before','After a good night','After a poor night',night,'After a good night, swims finish stronger.','After a good night, swims finish weaker.');
 ask('swim','Ran the day before','Ran the day before','Did not',r=>r.ran,'After a run the day before, swims finish stronger.','After a run the day before, swims finish weaker.');
 ask('swim','Swam the day before','Swam the day before','Did not',r=>r.swam,'After a swim the day before, swims finish stronger.','After a swim the day before, swims finish weaker.');
 return out};
dash.draw('effects',el=>{const sec=el.closest('section'),hide=!['both','run','swim'].includes(rt.sport||'both');if(sec)sec.hidden=hide;if(hide)return;const E=rt.effects();el.replaceChildren();if(!E.length){el.append(mk('p','note','Nothing to compare yet.'));return}
 const both=(rt.sport||'both')==='both';['run','swim'].forEach(kind=>{const K=E.filter(e=>e.kind===kind);if(!K.length)return;if(both)el.append(mk('h3','se-t2',kind==='run'?'Runs':'Swims'));let few=null;
  K.filter(e=>!e.few).concat(K.filter(e=>e.few)).forEach(e=>{const id=e.kind+e.name,on=rt._eff===id,b=mk('button','ef-r');b.type='button';b.setAttribute('aria-expanded',on);b.onclick=()=>{rt._eff=on?null:id;rt.again('effects')};
  if(e.few){if(!few){few=mk('p','ef-few','Too few to compare yet:  ');el.append(few)}b.className='';b.textContent=e.name;few.append(b)}else{b.append(mk('span','ef-n',e.name),mk('span','ef-s'+(e.clear?' clear':''),e.say),mk('span','ef-c',e.A.length+' and '+e.B.length));el.append(b)}
  if(!on)return;
  const box=mk('div','ef-d'),W=Math.max(300,el.clientWidth),l=W<560?8:200,H=W<560?210:210;
  if(e.P.length){const mx=Math.max(...e.P.map(p=>Math.abs(p.v)),1),x=d3.scaleLinear().domain(e.up>0?[-mx,mx]:[mx,-mx]).range([l+8,W-10]),svg=d3.create('svg').attr('viewBox','0 0 '+W+' '+H).attr('width',W).attr('height',H).attr('role','img').attr('aria-label',e.say),ys=W<560?[48,126]:[50,122];
   svg.append('line').attr('x1',x(0)).attr('x2',x(0)).attr('y1',12).attr('y2',H-34).style('stroke','var(--color-fg-muted)').style('stroke-dasharray','2 5');
   [[1,ys[0],'#d9b65a',e.A,e.la],[0,ys[1],'#7f8fb0',e.B,e.lb]].forEach(([g,y,c,a,t])=>{svg.append('text').attr('x',W<560?l:0).attr('y',W<560?y-20:y+5).attr('class','tr-md').text(t+' ('+a.length+')');svg.selectAll('.g'+g).data(e.P.filter(p=>!!p.g===!!g)).join('circle').attr('class','g'+g).attr('cx',p=>x(p.v)).attr('cy',y).attr('r',9).style('fill',c).style('fill-opacity',.85);if(a.length)svg.append('line').attr('x1',x(rt.med(a))).attr('x2',x(rt.med(a))).attr('y1',y-14).attr('y2',y+14).style('stroke','var(--color-fg)').style('stroke-width',2.5)});
   [['start',l+8,'weaker finish'],['middle',x(0),W<560?'usual':'same as the five before'],['end',W-10,'stronger finish']].forEach(([a,q,t])=>svg.append('text').attr('x',q).attr('y',H-10).attr('text-anchor',a).attr('class','tr-ax').text(t));
   const pic=mk('div','chart');pic.append(svg.node());const t=rt.tip(pic);svg.selectAll('circle').style('cursor','pointer').on('click',(ev,p)=>rt.openSession(p.r,true)).on('mousemove',(ev,p)=>t.show(ev,rt.md(p.r.date)+': '+(p.v>0?'+':'')+p.v.toFixed(1)+(e.kind==='run'?' points':' SWOLF')+' against the five before. Tap to open it.')).on('mouseleave',t.hide);box.append(pic)}
  if(e.o.hint)box.append(mk('p','note',e.o.hint));
  if(!e.few){const m=e.more();box.append(mk('p','note','Middle values '+Math.abs(e.d).toFixed(1)+(e.kind==='run'?' points':' SWOLF')+' apart.'+(m.length?' Exploring only, not judged: '+m.join(', ')+'.':'')))}
  if(e.name==='Night before'){const A=(dash.data('agree').data||[]).filter(r=>r.kind===e.kind&&r.tag),W2=rt.W(A);if(W2.length)box.append(mk('p','note','When a night and a session both stood out, they agreed '+W2.filter(r=>r.tag==='agreed').length+' times of '+W2.length+'.'))}
  if(e.few)few._box=box;else el.append(box)});if(few&&few._box)el.append(few._box)})});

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
 const stage=mk('div','mo-stage'),svg=d3.select(stage).append('svg').attr('viewBox','0 0 880 '+VH).attr('role','group').attr('aria-label','Calendar mosaic of training days').attr('data-lod','mid');
 const key=mk('div','mo-key'),card=mk('div','mo-card'),dlg=mk('dialog','mo-dlg');card.setAttribute('aria-live','polite');
 card.hidden=true;
 const how=mk('details','how');el.append(stage,how,card,dlg);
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
     if(a.kind==='run'||a.kind==='swim'||(a.unnamed&&window.COMPOUND_MINE&&window.CompoundNotes)){const nb=mk('button','quiet',a.unnamed?'Name it':'Open');nb.type='button';if(!a.unnamed)nb.dataset.open='1';nb.dataset.date=d.d;nb.dataset.kind=a.kind;nb.dataset.start=a.t||'';nb.onclick=ev=>{ev.stopPropagation();try{dlg.close()}catch(e){}CompoundNotes.open({date:d.d,kind:a.kind,start:a.t})};li.append(nb)}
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
  body.forEach(n=>n.querySelectorAll&&n.querySelectorAll('button[data-kind]').forEach(b=>{b.onclick=ev=>{ev.stopPropagation();if(b.dataset.open){rt.sessionInto(dlg,{date:b.dataset.date,kind:b.dataset.kind,start:b.dataset.start},()=>showDay(d,det));return}try{dlg.close()}catch(e){}CompoundNotes.open({date:b.dataset.date,kind:b.dataset.kind,start:b.dataset.start})}}));
  dlg.replaceChildren(mk('h3','',fmt(d.d)),wrap,...body,...(det.length?[mk('h4','mo-h4','Details'),...det]:[]),mk('button','mo-close','Close'));dlg.lastChild.onclick=()=>dlg.close();if(!dlg.open)dlg.showModal();dlg.scrollTop=0}
 {const t=['Calendar view: weeks wrap like lines of text, Monday first. Each activity is anchored to an edge of its day and grows out from it: runs from the left edge, swims from the right, other activities (yoga, strength, hockey, anything your exports name) from the lower edges, walking from the upper right. Every session is its own shape: a second one of the same kind takes a free edge, opposite the first where it can. A logged walk is a violet outline. Longer sessions grow past the day. Rest days are warm glows that fill the day on an average night and spill over on a strongest one.',
  'Run stones: size is distance, colour is the average percentile of power, cadence, watts per bpm (and pace on runs of 10 km or more) against your runs in the same distance class, and opacity is time on feet. A class with fewer than five runs stays neutral.',
  'Yellow edge: a measure in the top fifth of its class. For runs that is power, cadence, watts per bpm, or pace from 10 km; for swims, SWOLF or total time against swims of the same distance and stroke mix. A longer edge means more of them. Swim shapes: lane by length from the first (at the edge) to the last (the far tip), red clear, blue shared, deep blue busy, grey not recorded.',
  'Rest glows: the glow fills the day on an average night and spills past it when that night’s sleep heart rate was lower than your usual for this window. Rest is a result, never a gap. A day with no sleep record and no activity is not logged.',
  'Steps: where your exports carry a daily step count, steps outside runs above your usual day (the median of the 28 days before) become the violet wash in the upper right and count toward the day’s load as easy walking (100 steps a minute). An ordinary day adds nothing; a big day on foot, like a weekend out or a holiday, does. A new habit counts at first and becomes the usual day within about a month, and a day with no training but plenty of walking reads on foot, not rest. Without a step count, logged walks are used instead.','Main shows runs and swims. Mix adds yoga, rolling and strength, and walking beyond your usual day as a violet wash: effort, not rest. All also lists logged walks in the day panel. The day panel always keeps load and recovery beside the activity.',
  'Glow: the warm light in each day is last night’s recovery, ranked against the other nights in this window (sleep heart rate and HRV). A rest day shows it whole. On a day with activity the glow is spent: it shrinks by the share of your busiest days that the activity used, measured as heart-rate-weighted load (TRIMP: duration scaled by how hard the heart worked, with max '+HRMAX+' and resting '+HRREST+' bpm; swims use a ceiling '+(HRMAX-SWMAX)+' bpm lower, because heart rate runs lower in the water for the same effort; yoga and rolling use a typical 72 bpm), and is pushed away from the activity, which sits on top of it. This replaced a minutes-only version, which overstated long easy sessions. Tap a day to open a close-up with the details.','Holes: where recovery lagged (sleep heart rate high or HRV low against the rest of this window, the worst quarter of nights) the fabric has a hole, bigger the further behind. Activities also change shape with the day around them: a crowded day squeezes and bends each activity around the others, a poorly recovered day frays the edges, and a well recovered day plumps them.','Shared edges: the edge between two days is drawn when a hard day (top 30% of load in this window) was followed by a day that went badly (when the week wraps, it is the left edge of the next day): coloured by the hard day’s main sport when the next session came out poor against your earlier sessions of its kind, black when the next night was among the worst quarter (a possible recovery deficit). An edge pairs two days; it does not prove the first caused the second. Late meals, stress or a short night can do the same.','Swims and load: heart rate is a weak gauge in the water. It runs about 10 bpm lower than on land for the same effort, so swims are scored against a lower ceiling here. Even so, heart-rate load treats a swim by its average, so an easy recovery swim reads as light (as it should) but a set of hard repeats with rest between them reads lighter than it was. Studies of swimmers suggest rating each session’s effort (session RPE) as a steadier measure; that is not in the app yet.','Pinch, or hold Ctrl and scroll, to zoom; then drag to move around.'];
  how.append(mk('summary','','How to read this'),key,...t.map(x=>line(x)))}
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
/* shown in Settings, beside the shoes themselves */
rt.drawShoes=el=>{if(!need(el,'runs'))return;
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
 el.replaceChildren(wrap,...(foot?[foot]:[]))};

};
