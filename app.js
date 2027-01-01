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
/* ---------- the ground: hilly or not, and every climb and descent ----------
   Hilly is judged against your own usual: at least one real hill, and twice the climbing per km of the middle of your last 15 sessions that were not hilly.
   Leaving hilly ones out keeps a month of hills from becoming the new ordinary. */
dash.calc('ground',{title:'Ground',description:'Climb, descent and hills of each session with elevation, and whether it was hilly against the usual for that activity.',inputs:['terrain'],fn:(T)=>{
 const P=v=>{if(typeof v!=='string')return v;try{return JSON.parse(v)}catch(e){return null}},L=(T||[]).map(r=>({date:r.date,start:r.start||'',kind:r.type?rt.exSlug(r.type):r.kind,km:+r.km,up:+r.up,down:+r.down,steepUp:+r.steepUp,steepDown:+r.steepDown,step:+r.step,prof:P(r.prof)||[],hills:P(r.hills)||[],flat:P(r.flat),footing:r.footing||'',fixed:+r.fixed||0})).filter(r=>r.km>0).sort((a,b)=>a.date+a.start<b.date+b.start?-1:1);
 d3.groups(L,r=>r.kind).forEach(([,g])=>{const flat=[];g.forEach(r=>{r.per=Math.max(r.up,r.down)/r.km;const u=flat.length>=5?rt.med(flat.slice(-15)):null;r.usual=u;r.times=u>0?r.per/u:null;r.hilly=r.hills.length>0&&u>0&&r.per>=2*u;if(!r.hilly)flat.push(r.per)})});
 return L}});
/* rows from a sport's own table carry no kind: ask for 'own' */
dash.calc('five',{title:'Runs by distance and effort',description:'Every run with pace and power, its distance class (Settings) and an effort band: the rated effort when there is one, otherwise heart rate as a share of heart-rate reserve.',inputs:['runs'],fn:(runs)=>{
 const D=s=>Date.UTC(+s.slice(0,4),+s.slice(5,7)-1,+s.slice(8,10)),cl=CFG.classOf||(()=>'all'),HM=CFG.hrMax||185,HR=CFG.hrRest||60;
 const F=runs.map(r=>({date:r.date,t:D(r.date),km:+r.distance_km,pace:+r.pace_s_per_km,power:+r.avg_power_w,hr:+r.avg_hr_bpm,eff:+r.effort,shoe:r.shoe,start:r.start||''})).filter(r=>r.km>0&&r.pace>0&&!rt.hilly('own',r));if(!F.length)return [];
 F.forEach(r=>{r.cls=cl(r.km);if(r.eff>0){r.band=r.eff<=3?'easy':r.eff<=6?'moderate':'hard';r.by='rating'}else if(r.hr>0){const q=(r.hr-HR)/(HM-HR);r.band=q<.65?'easy':q<.8?'moderate':'hard';r.by='heart rate'}else{r.band=null;r.by=null}});
 const last=Math.max(...F.map(r=>r.t));
 return F.sort((a,b)=>a.t-b.t).map(r=>({date:r.date,km:r.km,cls:r.cls,band:r.band,by:r.by,eff:r.eff>0?r.eff:null,hr:r.hr||null,pace:r.pace,power:r.power,shoe:r.shoe,block:r.t>=D(CFG.cut),latest:r.t===last}));}});
dash.calc('tapestry',{title:'Tapestry runs',description:'Every run with percentile ranks of power, cadence, pace and watts per bpm, plus shoe and temperature, and hold: the watts-per-bpm change across the middle 80% of the run.',inputs:['runs','peaks'],fn:(runs,pk)=>{
 const HM={};pk.forEach(q=>{if(q.low60_w!==''&&q.low60_w!=null&&+q.avg_power_w>0&&Number.isFinite(+q.low60_w))HM[rt.key(q)]=Math.round((+q.p60_w-+q.low60_w)/+q.avg_power_w*1000)/10});const hv=Object.values(HM);
 const D=s=>Date.UTC(+s.slice(0,4),+s.slice(5,7)-1,+s.slice(8,10));
 const R=runs.map(r=>({date:r.date,start:r.start||'',t:D(r.date),km:+r.distance_km,pace:+r.pace_s_per_km,power:+r.avg_power_w,hr:+r.avg_hr_bpm,cad:+r.cadence_spm,shoe:r.shoe||'',temp:r.temp_c===''||r.temp_c==null?null:+r.temp_c})).filter(r=>r.t>=D(CFG.start)&&r.pace>0&&r.power>0&&r.hr>0&&r.cad>0).sort((a,b)=>a.t-b.t);
 const cl=CFG.classOf;
 /* a hilly run is ranked only among hilly runs of its distance, a flatter one only among flatter */
 R.forEach(r=>{r.eff=r.power/r.hr;r.cls=cl(r.km);r.hilly=rt.hilly('own',r);r.gk=r.cls+(r.hilly?'^':'')});const grp={};R.forEach(r=>{(grp[r.gk]=grp[r.gk]||[]).push(r)});
 const pc=(k,sign)=>Object.values(grp).forEach(g=>{const v=g.map(r=>sign*r[k]).sort((a,b)=>a-b);g.forEach(r=>{const x=sign*r[k];r['p_'+k]=g.length<5?null:Math.round(v.filter(y=>y<x).length/(g.length-1)*100)/100})});
 pc('power',1);pc('cad',1);pc('pace',-1);pc('eff',1);
 const last=R.length?R[R.length-1].date:'';
 return R.map(r=>({date:r.date,start:r.start,km:r.km,pace:r.pace,power:r.power,shoe:r.shoe,temp:r.temp,pPower:r.p_power,pCad:r.p_cad,pPace:r.p_pace,pEff:r.p_eff,cls:r.cls,clsN:grp[r.gk].length,hilly:r.hilly,cad:r.cad,hr:r.hr,hold:HM[rt.key(r)]==null?null:HM[rt.key(r)],latest:r.date===last}));}});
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
 const P=pk.map(r=>({date:r.date,start:r.start||'',km:+r.km,ap:+r.avg_power_w,apace:+r.avg_pace_s_per_km,p60:+r.p60_w,pace60:+r.pace60_s_per_km,h:rt.hilly('own',r)})).filter(r=>r.p60>0&&r.pace60>0&&r.ap>0);
 const N=h=>P.filter(x=>x.h===h).length,n={true:N(true),false:N(false)},pc=(k,s)=>r=>n[r.h]<5?null:Math.round(P.filter(x=>x.h===r.h&&s*x[k]<s*r[k]).length/(n[r.h]-1)*100)/100;
 const fp=pc('p60',1),fq=pc('pace60',-1);
 return P.sort((a,b)=>a.date<b.date?-1:1).map(r=>({date:r.date,start:r.start,km:r.km,p60:r.p60,pace60:r.pace60,gapW:Math.round((r.p60/r.ap-1)*100),gapPace:Math.round(r.apace-r.pace60),pPow:fp(r),pPace:fq(r),n:n[r.h],hilly:r.h}))}});
dash.calc('peakRuns',{title:'Run peaks',description:'Best minute of power and pace per run with per-second data, beside the run average.',inputs:['peaks'],fn:(pk)=>pk.map(r=>{const nn=v=>v===''||v==null||!Number.isFinite(+v)?null:+v;const o={date:r.date,start:r.start||'',km:+r.km,pPow:+r.p60_w,aPow:+r.avg_power_w,pPace:+r.pace60_s_per_km,aPace:+r.avg_pace_s_per_km,lPow:nn(r.low60_w),lPace:nn(r.lowpace60_s_per_km)};o.gPow=o.lPow==null?null:Math.round(o.pPow-o.lPow);o.gPace=o.lPace==null?null:Math.round(o.lPace-o.pPace);o.hrx=r.hr_excl||'';o.mPowHi=nn(r.p90_w);o.mPowLo=nn(r.p10_w);o.mPaceHi=nn(r.pace10_s_per_km);o.mPaceLo=nn(r.pace90_s_per_km);o.hold=nn(r.hold_pct);o.drift=nn(r.hr_drift_bpm);o.pw=[nn(r.pw1),nn(r.pw2),nn(r.pw3)];o.hr=[nn(r.hr1),nn(r.hr2),nn(r.hr3)];o.gTh=o.pw[0]&&o.pw[2]&&o.hr[0]&&o.hr[2]?Math.round(((o.pw[2]/o.hr[2])/(o.pw[0]/o.hr[0])-1)*1000)/10:null;return o}).filter(r=>r.pPow>0&&r.pPace>0).sort((a,b)=>a.date<b.date?-1:1)});
dash.calc('swimPeakRows',{title:'Swim peaks',description:'Best and worst SWOLF and fastest and slowest length per swim.',inputs:['swimPeaks'],fn:(s)=>{const n=v=>v===''||v==null||!Number.isFinite(+v)?null:+v,ds=s.map(r=>+r.dist_m).sort((a,b)=>a-b),dm=ds[ds.length>>1]||0;return s.filter(r=>+r.dist_m>=dm*.4).map(r=>({date:r.date,start:r.start||'',dist:+r.dist_m,best:n(r.best_swolf),worst:n(r.worst_swolf),fast:n(r.fastest_lap_s),slow:n(r.slowest_lap_s),lane:r.lane,sw:[n(r.sw1),n(r.sw2),n(r.sw3)],sc:[n(r.sc1),n(r.sc2),n(r.sc3)],mSwHi:n(r.swolf10),mSwLo:n(r.swolf90),mLapHi:n(r.time10),mLapLo:n(r.time90)})).map(o=>({...o,gThS:o.sw[0]!=null&&o.sw[2]!=null?Math.round((o.sw[2]-o.sw[0])*10)/10:null,gBest:o.best!=null&&o.worst!=null?Math.round((o.worst-o.best)*10)/10:null,gLap:o.fast!=null&&o.slow!=null?Math.round((o.slow-o.fast)*10)/10:null})).sort((a,b)=>a.date<b.date?-1:1)}});
/* the inside of each session: its thirds, how even the middle 80% was, and what it started from (air and the night before) */
/* dew point from temperature and relative humidity (Magnus formula): how much water the air holds, which is what slows sweat drying */
const dewPoint=(t,h)=>{if(t==null||!(h>0))return null;const g=Math.log(Math.min(100,h)/100)+17.62*t/(243.12+t);return Math.round(243.12*g/(17.62-g)*10)/10};
dash.calc('inner',{title:'Inside each session',description:'Thirds, middle-80% spread and finish of each session of a main activity, with its temperature and the night before.',inputs:['peakRuns','swimPeakRows','runs','swims','nights','extra'],fn:(P,Q,runs,swims,nights,extra)=>{
 const num=v=>v===''||v==null||!Number.isFinite(+v)?null:+v,same=(q,r)=>q.date===r.date&&(!q.start||!r.start||q.start===r.start),r3=v=>Math.round(v*1000)/1000,ok=a=>a.every(v=>v!=null)?a:null;
 const before=d=>new Date(Date.parse(d+'T00:00:00Z')-864e5).toISOString().slice(0,10),ranOn=new Set(runs.map(r=>r.date)),swamOn=new Set(swims.map(r=>r.date));
 const out=[],night=d=>{const n=readNight(nights,d);return n&&n.read!=='none'?n:null};
 P.forEach(r=>{const w=runs.find(q=>same(q,r))||{},n=night(r.date),pw=ok(r.pw),wb=ok(r.pw.map((p,i)=>p&&r.hr[i]?r3(p/r.hr[i]):null));if(!pw&&!wb)return;
  out.push({kind:'run',date:r.date,start:r.start,size:r.km,a:wb,b:pw,fin:r.gTh,spread:r.mPowHi!=null&&r.mPowLo!=null?Math.round(Math.abs(r.mPowHi-r.mPowLo)):null,lo:r.lPow,hi:r.pPow,m1:r.mPowLo,m2:r.mPowHi,temp:num(w.temp_c),hum:num(w.humidity),dew:dewPoint(num(w.temp_c),num(w.humidity)),aqhi:num(w.aqhi),uv:num(w.uv),ran:ranOn.has(before(r.date)),swam:swamOn.has(before(r.date)),night:n?n.read:null,hrv:n&&n.hrv,shr:n&&n.hr})});
 Q.forEach(r=>{const w=swims.find(q=>same(q,r))||{},n=night(r.date),sw=ok(r.sw),sc=ok(r.sc);if(!sw)return;
  out.push({kind:'swim',date:r.date,start:r.start,size:r.dist,a:sw,b:sc,fin:r.gThS,spread:r.mSwHi!=null&&r.mSwLo!=null?Math.round(Math.abs(r.mSwLo-r.mSwHi)*10)/10:null,lane:w.lane||'',lo:r.worst,hi:r.best,m1:r.mSwLo,m2:r.mSwHi,temp:null,ran:ranOn.has(before(r.date)),swam:swamOn.has(before(r.date)),night:n?n.read:null,hrv:n&&n.hrv,shr:n&&n.hr})});
 /* the other main activities; heart rate alone has thirds but no finish and no rank */
 extra.forEach(r=>{const sc=r.outName!=='heart',a=sc?r.a:r.h&&r.h.every(v=>v!=null)?r.h:null,n=night(r.date);if(!a&&r.m1==null)return;out.push({kind:r.kind,date:r.date,start:r.start,size:r.km,a,b:null,fin:sc?r.fin:null,spread:r.m1!=null&&r.m2!=null?Math.round(Math.abs(r.m2-r.m1)*10)/10:null,lo:r.lo,hi:r.hi,m1:r.m1,m2:r.m2,temp:null,ran:ranOn.has(before(r.date)),swam:swamOn.has(before(r.date)),night:n?n.read:null,hrv:n&&n.hrv,shr:n&&n.hr})});
 /* rank each third against the same third of every other session of its kind: first with first, last with last */
 out.forEach(r=>{if(rt.hilly(r.kind,r))r.hilly=true});
 d3.groups(out,r=>r.kind+(r.hilly?'^':'')).forEach(([,g])=>{const up=rt.def(g[0].kind).up;if(!up)return;['a','b'].forEach(m=>{const s=g.filter(r=>r[m]);s.forEach(r=>{r['r'+m]=s.length<5?null:r[m].map((v,i)=>s.filter(q=>q!==r&&(up>0?q[m][i]<v:q[m][i]>v)).length/(s.length-1))})});
  const e=g.filter(r=>r.spread!=null);e.forEach(r=>{r.re=e.length<5?null:e.filter(q=>q!==r&&q.spread<r.spread).length/(e.length-1)})});
 return out.sort((a,b)=>a.date+a.start<b.date+b.start?-1:1)}});
/* every other main activity, read like a run: its output, output per beat, thirds, range and finish, ranked among sessions of similar length */
dash.calc('extra',{title:'Other main activities',description:'Each session of the other activities ticked in Settings, with its output, output per beat, thirds and range, ranked among sessions of similar length.',inputs:['other','details'],fn:(other,details)=>{
 const num=v=>v===''||v==null||!Number.isFinite(+v)?null:+v,main=new Set(CFG.main||[]),O=other.filter(r=>main.has(r.type)),raw={};O.forEach(r=>{raw[r.type+'|'+r.date+'|'+(r.start||'')]=r});
 const L=CompoundSports.sessions({other:O,details},{classOf:CFG.classOf}).map(r=>{const w=raw[r.type+'|'+r.date+'|'+r.start]||{};return Object.assign(r,{noteKind:r.kind,kind:rt.exSlug(r.type),effort:num(w.effort),max:num(w.max_hr_bpm),note:w.note||''})});
 /* one output per activity: when some rides have power and others only speed, the commoner one speaks for all */
 d3.groups(L,r=>r.kind).forEach(([,g])=>{const n={};g.forEach(r=>{if(r.out!=null&&r.outName!=='heart')n[r.outName]=(n[r.outName]||0)+1});const top=Object.keys(n).sort((a,b)=>n[b]-n[a])[0];
  g.forEach(r=>{if(top&&r.outName!==top){r.out=r.eff=r.a=r.fin=r.lo=r.hi=r.m1=r.m2=null;r.outName=top}});
  g.forEach(r=>{if(rt.hilly(r.kind,r))r.hilly=true});d3.groups(g,r=>r.like+(r.hilly?'^':'')).forEach(([,q])=>[['out','pOut','nOut'],['eff','pEff','nEff']].forEach(([k,p,c])=>{const v=q.filter(r=>r[k]!=null&&top);v.forEach(r=>{r[c]=v.length;r[p]=v.length<5?null:v.filter(x=>x[k]<r[k]).length/(v.length-1)})}))});
 return L}});
dash.calc('allSessions',{title:'Sessions',description:'Every session of a main activity, newest first, in the form the session card reads.',inputs:['runs','swims','extra'],fn:(runs,swims,extra)=>{
 const A=runs.map(r=>({date:r.date,start:r.start||'',kind:'run',km:+r.distance_km,pace:+r.pace_s_per_km,power:+r.avg_power_w,hr:+r.avg_hr_bpm,shoe:r.shoe||'',likely:r.shoe_src==='likely',temp:r.temp_c===''||r.temp_c==null?null:+r.temp_c,swolf:null,lane:''}))
  .concat(swims.map(r=>({date:r.date,start:r.start||'',kind:'swim',km:+r.distance_m/1000,pace:null,power:null,hr:+r.avg_hr_bpm,shoe:'',temp:null,swolf:r.avg_swolf===''?null:+r.avg_swolf,lane:r.lane,clear:r.clear_pct===''||r.clear_pct==null?null:+r.clear_pct,seq:r.lane_seq||'',dur:+r.duration_min,breast:r.breast_len===''||r.breast_len==null?null:+r.breast_len,free:r.free_len===''||r.free_len==null?null:+r.free_len,min:+r.duration_min||0})))
  .concat(extra.map(r=>({date:r.date,start:r.start,kind:r.kind,type:r.type,km:r.km,min:r.min||0,pace:r.km>0&&r.min>0?r.min*60/r.km:null,power:null,hr:r.hr,shoe:'',temp:null,swolf:null,lane:'',out:r.out,eff:r.eff})));
 return A.sort((a,b)=>a.date<b.date?1:a.date>b.date?-1:a.start!==b.start?(a.start<b.start?1:-1):(a.kind<b.kind?1:-1));}});
/* one reading of a night, used everywhere: HRV and sleep HR against the median of the 28 logged nights before it (needs 10) */
const readNight=(nights,date)=>{const num=v=>v===''||v==null||!Number.isFinite(+v)?null:+v,med=a=>{const s=a.filter(v=>v!=null).sort((x,y)=>x-y);if(!s.length)return null;const m=s.length>>1;return s.length%2?s[m]:(s[m-1]+s[m])/2};
 const N=nights.map(n=>({date:n.date,hr:num(n.sleep_hr),hrv:num(n.hrv)})).filter(n=>n.hr!=null||n.hrv!=null).sort((a,b)=>a.date<b.date?-1:1);
 const i=N.findIndex(n=>n.date===date);if(i<0)return null;const n=N[i],B=N.slice(Math.max(0,i-28),i);if(B.length<10)return {read:'none',hrv:n.hrv,hr:n.hr,mv:null,mh:null};
 const mh=med(B.map(b=>b.hr)),mv=med(B.map(b=>b.hrv));let v=0,h=0;
 if(n.hrv!=null&&mv){if(n.hrv>=mv*1.15)v=1;else if(n.hrv<=mv*.85)v=-1}
 if(n.hr!=null&&mh!=null){if(n.hr<=mh-1.5)h=1;else if(n.hr>=mh+1.5)h=-1}
 const c=(k,x)=>{const V=B.map(b=>b[k]).filter(q=>q!=null);return x==null||!V.length?null:{hi:V.filter(q=>q<x).length,lo:V.filter(q=>q>x).length,n:V.length}};
 return {read:v+h>=1?'good':v+h<=-1?'poor':'typical',mixed:v*h<0,hrv:n.hrv,mv,hr:n.hr,mh,cv:c('hrv',n.hrv),ch:c('hr',n.hr),i,N}};
dash.calc('agree',{title:'Recovery against the session',description:'For each run and swim: the night before (sleep HR and HRV against the 28 nights before it) and the session (watts per beat against earlier runs of its distance class, or SWOLF against earlier swims in the same lane tier), and whether the two agreed.',inputs:['runs','swims','nights','extra'],fn:(runs,swims,nights,extra)=>{
 const num=v=>v===''||v==null||!Number.isFinite(+v)?null:+v,med=a=>{const s=a.filter(v=>v!=null).sort((x,y)=>x-y);if(!s.length)return null;const m=s.length>>1;return s.length%2?s[m]:(s[m-1]+s[m])/2};
 const rec=date=>readNight(nights,date)||{read:'none'};
 const out=[],cls=CFG.classOf||(()=>'all');
 const R=runs.map(r=>({date:r.date,start:r.start||'',km:num(r.distance_km),p:num(r.avg_power_w),h:num(r.avg_hr_bpm),hl:rt.hilly('own',r)})).filter(r=>r.km&&r.p&&r.h).sort((a,b)=>a.date<b.date?-1:1);
 R.forEach((r,i)=>{const c=cls(r.km),prior=R.slice(0,i).filter(q=>cls(q.km)===c&&q.hl===r.hl).slice(-15);if(prior.length<5)return;const e=r.p/r.h,m=med(prior.map(q=>q.p/q.h)),d=(e/m-1)*100;
  out.push({date:r.date,start:r.start,kind:'run',perf:d>=3?'good':d<=-3?'poor':'typical',hi:prior.filter(q=>q.p/q.h<e).length,lo:prior.filter(q=>q.p/q.h>e).length,np:prior.length,...rec(r.date)})});
 const S=swims.map(r=>({date:r.date,start:r.start||'',m:num(r.distance_m),sw:num(r.avg_swolf),lane:r.lane||'unknown'})).filter(r=>r.sw).sort((a,b)=>a.date<b.date?-1:1);
 const tier=l=>l==='shared'||l==='busy'?'crowded':l==='clear'?'clear':'unknown';
 S.forEach((r,i)=>{const prior=S.slice(0,i).filter(q=>tier(q.lane)===tier(r.lane)&&Math.abs(q.m-r.m)<=100).slice(-15);if(prior.length<4)return;const m=med(prior.map(q=>q.sw)),d=r.sw-m;
  out.push({date:r.date,start:r.start,kind:'swim',perf:d<=-1?'good':d>=1?'poor':'typical',hi:prior.filter(q=>q.sw>r.sw).length,lo:prior.filter(q=>q.sw<r.sw).length,np:prior.length,lane:tier(r.lane)==='crowded'?'shared or busy lane ':tier(r.lane)==='clear'?'clear-lane ':'',...rec(r.date)})});
 /* any other activity: output per beat against up to 15 earlier sessions of similar length */
 extra.forEach((r,i)=>{if(r.eff==null)return;const prior=extra.slice(0,i).filter(q=>q.kind===r.kind&&q.like===r.like&&!q.hilly===!r.hilly&&q.eff!=null).slice(-15);if(prior.length<5)return;const d=(r.eff/med(prior.map(q=>q.eff))-1)*100;out.push({date:r.date,start:r.start,kind:r.kind,perf:d>=3?'good':d<=-3?'poor':'typical',hi:prior.filter(q=>q.eff<r.eff).length,lo:prior.filter(q=>q.eff>r.eff).length,np:prior.length,...rec(r.date)})});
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
dash.calc('summary',{title:'Headline numbers',description:'Load, last run and swim SWOLF as of the latest logged date.',inputs:['runs','swims','other'],fn:(runs,swims,other)=>{
 const day=864e5,D=s=>Date.UTC(+s.slice(0,4),+s.slice(5,7)-1,+s.slice(8,10));
 const med=a=>{a=a.filter(Number.isFinite).sort((x,y)=>x-y);const n=a.length;return n?(n%2?a[(n-1)/2]:(a[n/2-1]+a[n/2])/2):null};
 const r1=x=>x==null?null:Math.round(x*10)/10;
 const R=runs.map(r=>({t:D(r.date),km:+r.distance_km,pace:+r.pace_s_per_km,power:+r.avg_power_w,hr:+r.avg_hr_bpm,shoe:r.shoe||'',temp:r.temp_c===''||r.temp_c==null?null:+r.temp_c})).filter(r=>Number.isFinite(r.t));
 const S=swims.map(r=>({t:D(r.date),sw:r.avg_swolf===''?NaN:+r.avg_swolf,lane:r.lane,d:+r.distance_m})).filter(r=>Number.isFinite(r.t));
 const every=R.map(r=>r.t).concat(S.map(r=>r.t),other.map(r=>D(r.date))).filter(Number.isFinite);if(!every.length)return [];
 const asof=every.reduce((a,b)=>Math.max(a,b)),lastRun=Math.max(...R.map(r=>r.t)),lr=R.find(r=>r.t===lastRun)||{};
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
(()=>{try{const od=dash.draw,ids=new Set(['winbar','here','sessions','tapestry','effects']);
 dash.draw=function(id,fn){return ids.has(id)?od.call(dash,id,el=>{rt._re[id]=()=>fn(el);fn(el)}):od.call(dash,id,fn)}}catch(e){}})();
/* main activities beyond runs and swims (Settings, Main activities) */
/* the same session in two tables: date, and start time whenever both have one (two swims in a day are two sessions) */
rt.same=(q,r)=>q.date===r.date&&(!q.start||!r.start||q.start===r.start);
rt.key=r=>r.date+'|'+(r.start||'');
rt.agreeLine=r=>{const g=dash.data('agree');if(g.status!=='ok'||!g.data)return null;const a=g.data.find(q=>rt.same(q,r)&&q.kind===r.kind);if(!a||a.read==='none')return null;
 const W={good:'good',poor:'poor',typical:'ordinary'},N={good:'A good night',poor:'A poor night',typical:a.mixed?'A mixed night':'An ordinary night'},F=rt.def(r.kind),k=r.kind!=='swim',up=a.hi>=a.lo;
 return N[a.read]+', then '+(a.perf==='typical'?'an ':'a ')+W[a.perf]+' '+F.one+': '+(k?(up?'more ':'fewer ')+F.third.toLowerCase()+' than ':(up?'lower':'higher')+' SWOLF than ')+rt.of(up?a.hi:a.lo,a.np)+(k?(F.x?' '+F.many+' of similar length before it':' runs of this distance before it'):' '+a.lane+'swims of this length before it')};
/* the night before a date, in words: read against the 28 nights before it where the agreement calc has it, else the raw numbers */
/* ---------- rooted words: how many, of which group, over what stretch ---------- */
rt.nth=n=>n+(n%100>10&&n%100<14?'th':['th','st','nd','rd'][n%10]||'th');
/* a rank as a count: p is the share of the others it beats, n how many there are with it */
rt.beats=(p,n)=>{if(p==null||!(n>1))return '';const k=Math.round(p*(n-1));return k===n-1?'best of '+n:k===0?'last of '+n:'beats '+k+' of '+(n-1)};
/* ranks count from the start date in Settings; say so when older runs exist */
rt.since=()=>{const f=(dash.data('runs').data||[]).map(r=>r.date).sort()[0];return f&&CFG.start>f?' since '+rt.md(CFG.start)+(CFG.start.slice(0,4)!==CFG.asof.slice(0,4)?' '+CFG.start.slice(0,4):''):''};
rt.clsName=c=>/^all/.test(c)?'runs':/km/.test(c)?'runs of '+c:'runs of '+c+' km';
rt.of=(k,n)=>k===n&&n>1?'all '+n:k===0?'none of the '+n:k+' of the '+n;
rt.noun=o=>o.night?'nights':o.size?'weeks':o.sport?rt.def(o.sport).many:'sessions';
/* the last four weeks as a count against the middle of the four before */
rt.said=o=>{if(!o||o.nA==null)return null;if(o.nA<3||o.nB<3||o.B==null)return {few:true,t:'too few to compare',n:''};const w=o.size?['bigger','smaller']:(o.words||['better','worse']).map(x=>x.toLowerCase()),up=o.vA.filter(v=>(v-o.B)*o.up>0).length,dn=o.vA.filter(v=>(v-o.B)*o.up<0).length,s=up>=dn?[up,w[0]]:[dn,w[1]];return {t:s[0]+' of '+o.nA+' '+s[1],k:s[0],w:s[1],n:rt.noun(o)}};
rt.stretch=()=>{const T=rt.trendRows(),a=rt.sum().asof;return T&&T.end<a?'4 weeks to '+rt.md(T.end):'last 4 weeks'};
rt.saidLong=(o,end)=>{const s=rt.said(o),a=rt.day(end,-27);if(!s)return '';if(s.few)return 'Too few to compare: '+(o.nA||0)+' in the 4 weeks to '+rt.md(end)+', '+(o.nB||0)+' in the 4 before. It takes 3 of each.';
 const f=rt.shift(o.vA,o.vB),z=f?f.z:0;return (s.k===o.nA?'All '+o.nA+' of your ':s.k+' of your '+o.nA+' ')+s.n+' from '+rt.md(a)+' to '+rt.md(end)+' were '+s.w+' than the middle of the 4 weeks before. Middle '+rt.tv(o,o.A)+' now, '+rt.tv(o,o.B)+' then'+(o.size?'.':z<1?', no more than your '+s.n+' differ anyway.':z<2?', a little more than your '+s.n+' differ anyway.':', clearly more than your '+s.n+' differ anyway.')};
/* bring what a tap opened into view: only as far as needed, and never past the thing itself */
rt.reveal=(t,from)=>{if(!t||!t.isConnected)return;const d=t.closest('dialog[open]'),b=t.getBoundingClientRect(),top=(from||t).getBoundingClientRect().top,v=d?d.getBoundingClientRect():{top:0,bottom:innerHeight},by=Math.min(b.bottom-v.bottom+18,top-v.top-14);const go=top-v.top<14?top-v.top-14:by>1?by:0;if(go)(d||window).scrollBy({top:go,behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'})};
/* where a session sits in its training block */
rt.inBlock=r=>{const b=CFG.blocks.filter(x=>x.from<=r.date&&(!x.to||x.to>=r.date)).pop();if(!b)return '';const end=rt.bend(b),F=rt.def(r.kind),run=r.kind==='run',hl=rt.hilly(r.kind,r),L=(dash.data('allSessions').data||[]).filter(q=>q.kind===r.kind&&q.date>=b.from&&q.date<=end).sort((x,y)=>x.date+x.start<y.date+y.start?-1:1),i=L.findIndex(q=>rt.same(q,r));if(i<0)return '';
 const pl=(f,up,q)=>{const v=hl?0:f(r),A=L.filter(q=>!rt.hilly(q.kind,q)).map(f).filter(x=>x!=null&&Number.isFinite(x)&&x>0);return v>0&&A.length>=3?rt.nth(1+A.filter(x=>up>0?x>v:x<v).length)+' of '+A.length+' for '+q:''},w=F.x?(F.score?[pl(q=>q.out,1,F.outS.toLowerCase()),pl(q=>q.eff,1,F.effS.toLowerCase())]:[]):run?[pl(q=>q.power,1,'power'),pl(q=>q.power&&q.hr?q.power/q.hr:null,1,'watts per beat')]:[pl(q=>q.swolf,-1,'SWOLF')];
 return 'Day '+rt.span(b.from,r.date)+' of '+b.name+', '+F.one+' '+(i+1)+' of '+L.length+(rt.ended(b)?'':' so far')+(w.filter(Boolean).length?': '+w.filter(Boolean).join(', ')+(r.kind!=='swim'?', whatever the distance':', whatever the lane'):'')+'.'};
rt.nightLine=(date)=>{const N=dash.data('nights');if(N.status!=='ok'||!N.data)return null;const n=readNight(N.data,date);if(!n)return null;
 const c=(q,x,u,l)=>x==null?'':l+' '+Math.round(x)+u+(q?(q.hi>=q.lo?', higher than '+q.hi:', lower than '+q.lo)+' of the '+q.n+' nights before':''),parts=[c(n.cv,n.hrv,' ms','HRV'),c(n.ch,n.hr,' bpm','sleep heart rate')].filter(Boolean).join('; ');
 if(n.read==='none')return {read:n.read,txt:'Night before: '+parts+'. Too few earlier nights to say more'};
 /* how often lately: this kind of night among the last ten on record */
 const last=n.N.slice(Math.max(0,n.i-9),n.i+1).map(q=>readNight(N.data,q.date)).filter(q=>q&&q.read!=='none'),k=last.filter(q=>q.read===n.read).length,w=n.read==='good'?'a good night':n.read==='poor'?'a poor night':n.mixed?'mixed, HRV and sleep heart rate disagree':'an ordinary night';
 return {read:n.read,txt:'Night before: '+w+(n.read!=='typical'&&last.length>=5?', '+(k===1?'the only one':'the '+rt.nth(k))+' in your last '+last.length:'')+'. '+parts}};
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
rt.exRows=()=>{const g=dash.data('other');if(g.status!=='ok'||!g.data)return [];const m=new Set(CFG.main||[]);return g.data.filter(r=>m.has(r.type)).map(r=>({date:r.date,type:r.type,slug:rt.exSlug(r.type),min:+r.minutes||0,km:r.distance_km===''||r.distance_km==null?null:+r.distance_km,hr:r.avg_hr_bpm===''||r.avg_hr_bpm==null?null:+r.avg_hr_bpm}))};
rt.exTypes=()=>{const have=new Set(rt.exRows().map(r=>r.type));return (CFG.main||[]).filter(t=>have.has(t))};
rt.dur=m=>{m=Math.round(m);return m>=60?Math.floor(m/60)+' h '+String(m%60).padStart(2,'0')+' min':m+' min'};
/* ---------- any sport: the words, units and measures of each main activity ----------
   A kind is 'run', 'swim', or the slug of another activity ("x-walking"). What a sport measures comes from sports.js;
   this turns it into what the page needs to say and draw. */
rt.isX=k=>/^x-/.test(k||'');
/* any activity can be left out, runs and swims included (Settings, Main activities) */
rt.on=k=>rt.isX(k)||!(CFG.mainOff||[]).includes(k);
rt.def=k=>{const C=rt._defs=rt._defs||{};if(C[k])return C[k];const M=CompoundSports.MEASURES,cap=t=>t[0].toUpperCase()+t.slice(1),S0=CompoundSports.byKind(k);
 if(!rt.isX(k)){const run=S0.output[0]!=='swolf',m=M[S0.output[0]];return C[k]={kind:k,S:S0,one:S0.noun[0],many:S0.noun[1],Many:cap(S0.noun[1]),up:m.up,unit:m.unit,odp:0,tdp:m.per?2:1,out:m.name,third:m.per?m.per.name:m.name,thirdT:m.per?' '+m.per.name.toLowerCase():' '+m.name,fin:cap(S0.id)+' finish',dist:cap(S0.id)+' distance',even:cap(S0.id)+' evenness',part:run?'minute':'length',finU:run?' points':' SWOLF',finDp:1,score:true}}
 const type=(CFG.main||[]).find(t=>rt.exSlug(t)===k)||k.slice(2),S=CompoundSports.of(type),X=(dash.data('extra').data||[]).filter(r=>r.kind===k),o=(X.find(r=>r.out!=null&&r.outName!=='heart')||{}).outName,m=M[o||'heart'],own=S.id==='other'||S.id==='glide',one=own?type.toLowerCase()+' session':S.noun[0],many=own?type.toLowerCase()+' sessions':S.noun[1];
 return C[k]={kind:k,type,S,one,many,Many:cap(many),x:true,score:!!o,up:o?1:0,unit:m.unit,odp:m.dp,tdp:o?2:0,out:o?type+' '+m.name.toLowerCase():null,outS:m.name,eff:o?type+' '+m.per.name.toLowerCase():null,effS:o?m.per.name:null,heart:type+' heart rate',third:o?m.per.name:'Heart rate',thirdT:o?' '+m.per.name.toLowerCase():' bpm',fin:o?type+' finish':null,dist:type+(X.filter(r=>r.km>0).length>=X.length/2?' distance':' time'),even:o?type+' evenness':null,part:'minute',finU:' points',finDp:1}};
rt.kinds=()=>['run','swim'].filter(k=>rt.on(k)&&(dash.data(k==='run'?'runs':'swims').data||[]).length).concat(rt.exTypes().map(rt.exSlug));
rt.xRow=r=>(dash.data('extra').data||[]).find(x=>x.kind===r.kind&&rt.same(x,r));
/* "walks of 4.9 to 7.9 km", "yoga sessions of 45 to 75 min" */
rt.likeName=(k,c)=>rt.def(k).many+(!c||/^all/.test(c)?'':' of '+(/km|min/.test(c)?c:c+' km'));
/* minutes of any session, the one measure every sport has */
rt.mins=r=>r.min>0?r.min:r.km>0&&r.pace>0?r.km*r.pace/60:0;
rt.hrs=m=>m>=60?(Math.round(m/6)/10)+' h':Math.round(m)+' min';
rt.dots=k=>k==='swim'?'#e0a83a':k==='run'?'#93c5fd':['#c084fc','#5eead4','#fb923c','#f472b6'][Math.max(0,rt.exTypes().map(rt.exSlug).indexOf(k))%4];
/* the card of any other activity: the same face and the same detail as a run, from what that sport measures */
rt.hillSay=r=>{const g=rt.ground(r.kind,r),F=rt.def(r.kind),n=(dash.data('ground').data||[]).filter(q=>q.kind===r.kind&&q.hilly).length;return 'Hilly: '+Math.round(g.times*10)/10+' times your usual climbing per km, so it is not ranked against flatter '+F.many+'. Hilly '+F.many+' are ranked among themselves from five of a length; you have '+n+' in all.'};
rt.exCard=r=>{const F=rt.def(r.kind),q=rt.xRow(r)||r,hl=rt.hilly(r.kind,r),c=mk('div','sess'),band=mk('div','band'),wx=mk('div','wx'),top=mk('div','top');band.style.background=rt.dots(r.kind);band.title=r.type;wx.classList.add('none');wx.title='temperature not recorded';c.append(band,wx,top);
 const hr=q.hr>0?'HR '+q.hr:null,o=q.out!=null&&F.score?q.out.toFixed(F.odp)+F.unit:null;
 top.append(mk('div','k',rt.md(r.date)+' · '+r.type),mk('div','v',o||rt.dur(q.min||0)),mk('div','m',[q.km>0?q.km+' km':null,o?rt.dur(q.min||0):null,hr].filter(Boolean).join(' · ')||'no heart rate'));
 const chips=mk('div','chips'),add=(lab,p,txt)=>{const x=mk('div',p>=.8?'chip pk':'chip');x.style.background=p==null?'var(--color-border-line)':rt.rank(p);x.style.color=p==null?'var(--color-fg-muted)':'#fff';x.append(mk('span','cl',lab),mk('span','cv',txt));chips.append(x)},bt=(p,n)=>p==null?(hl?'hilly':'no rank yet'):rt.beats(p,n);
 if(F.score&&q.out!=null){add(F.outS,q.pOut,bt(q.pOut,q.nOut));if(q.eff!=null)add(q.outName==='power'?'W/bpm':'m/beat',q.pEff,bt(q.pEff,q.nEff));if(q.hi!=null){const A=(dash.data('extra').data||[]).filter(x=>x.kind===r.kind&&x.hi!=null).map(x=>x.hi);add('Best min',rt.pct(q.hi,A),q.hi.toFixed(F.odp)+F.unit)}}
 if(chips.childNodes.length)c.append(chips);
 const det=c._det=mk('div','det'),box=mk('div','det-notes'),nl=rt.nightLine(r.date),A=(dash.data('agree').data||[]).find(x=>rt.same(x,r)&&x.kind===r.kind),face=[];
 if(nl&&A&&A.tag)face.push((A.read==='good'?'Good':'Poor')+' night, '+A.perf+' '+F.one);if(q.effort)face.push('Effort '+q.effort);if(face.length)top.append(mk('div','m brief'+(nl?' n-'+nl.read:''),face.join(' · ')));
 const say=t=>box.append(mk('div','m th',t)),ag=rt.agreeLine(r);if(nl)say(nl.txt+'.');if(ag)say(ag+'.');else if(nl&&nl.read!=='none')say(F.score?'Too few earlier '+F.many+' like this one to call it good or poor.':'Heart rate alone does not make a '+F.one+' good or poor, so it is not compared with the night.');
 if(q.effort)say('Effort '+q.effort+' of 10, '+(q.effort<=3?'easy':q.effort<=6?'moderate':q.effort<=8?'hard':'all out')+'.');if(q.note)say('Note: '+q.note);
 if(window.COMPOUND_MINE&&window.CompoundNotes){const nb=mk('button','sess-note','Edit notes');nb.type='button';nb.addEventListener('click',ev=>{ev.stopPropagation();CompoundNotes.open({date:r.date,kind:q.noteKind||'mob',start:r.start})});box.append(nb)}
 det.append(box);const line=t=>t&&det.append(mk('div','m',t));
 if(q.mv!=null&&q.out!=null&&q.mv>q.out*1.03)line('Moving, without the stops, '+q.mv.toFixed(F.odp)+F.unit+'. Speed here counts the whole session, because most files hold only that.');
 if(q.eff!=null)line(F.effS+' '+q.eff.toFixed(2)+'.');if(q.max>0)line('Highest heart rate '+q.max+' bpm.');
 if(F.score&&q.out!=null)line(hl&&q.nOut<5?rt.hillSay(r):q.nOut<5?(q.nOut===1?'The only one of its length in your log':'One of '+q.nOut+' '+rt.likeName(r.kind,q.like)+' in your log')+', so no rank yet.':'The tiles compare it with your '+(q.nOut-1)+' other '+rt.likeName(r.kind,q.like)+', all dates.');
 if(!q.a&&!q.h)line('No second-by-second file for this one, so there is nothing to show inside it.');
 line(rt.inBlock(r));c._d=r.date;return c};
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
  const fl=same.filter(r=>!rt.hilly('own',r));add('run','Running','Power',fl.map(r=>({date:r.date,v:num(r.avg_power_w)||null})),{unit:' W',up:1,note:rl,runs:1,cls:pick});
  add('run','Running','Watts per beat',fl.map(r=>({date:r.date,v:num(r.avg_power_w)&&num(r.avg_hr_bpm)?r.avg_power_w/r.avg_hr_bpm:null})),{dp:2,up:1,note:rl,runs:1,cls:pick});
  add('run','Running','Run finish',inner.filter(r=>r.kind==='run'&&!r.hilly).map(r=>({date:r.date,v:r.fin})),{unit:'%',dp:1,up:1,sign:1,note:'watts per beat, last third against first'});}
 if(swims.length){const wd=WS(swims,r=>(num(r.distance_m)||0)/1000);add('swim','Swimming','Swim distance',wd.pts,{unit:' km',dp:1,k:1,size:1,part:wd.part,words:['More','Less'],up:1,plain:1})}
 if(swims.length){const ST=get('strokeRows').filter(r=>r.n>=10),vol={};ST.forEach(r=>{if(now(r.date)||was(r.date))vol[r.stroke]=(vol[r.stroke]||0)+r.n});
  const st=Object.keys(vol).sort((a,b)=>vol[b]-vol[a])[0],lane=r=>{const w=swims.find(q=>rt.same(q,r));return w?w.lane:''},all=ST.filter(r=>r.stroke===st),open=all.filter(r=>!/shared|busy/.test(lane(r))),enough=a=>a.filter(r=>now(r.date)).length>=3&&a.filter(r=>was(r.date)).length>=3,use=enough(open)?open:all;
  const g='Swimming',nt=(st==='free'?'freestyle':st==='breast'?'breaststroke':st||'')+(use===open?', shared lanes left out':all.length>open.length?', shared lanes included':'');
  if(st){add('swim',g,'SWOLF',use.map(r=>({date:r.date,v:r.swolf})),{dp:1,up:-1,k:3,note:nt,strokes:'swolf',stroke:st});add('swim',g,'Seconds per length',use.map(r=>({date:r.date,v:r.time})),{unit:' s',dp:1,up:-1,k:3,note:nt,strokes:'time',stroke:st});add('swim',g,'Strokes per length',use.map(r=>({date:r.date,v:r.strokes})),{dp:1,up:-1,k:3,words:['Fewer','More'],note:nt,strokes:'strokes',stroke:st})}
  else add('swim',g,'SWOLF',swims.map(r=>({date:r.date,v:num(r.avg_swolf)||null})),{dp:1,up:-1,k:3});
  add('swim',g,'Swim finish',inner.filter(r=>r.kind==='swim').map(r=>({date:r.date,v:r.fin})),{dp:1,up:-1,k:3,sign:1,note:'SWOLF, last third minus first'})}
 rt.exTypes().forEach(t=>{const k=rt.exSlug(t),F=rt.def(k),X=rt.exRows().filter(r=>r.type===t),km=/distance$/.test(F.dist),w=WS(X,r=>km?r.km||0:r.min||0);add(k,t,F.dist,w.pts,{unit:km?' km':' min',dp:0,k:1,size:1,part:w.part,words:['More','Less'],up:1,plain:1,lead:'Run distance'});
  /* its output and output per beat, among sessions of similar length: the length with most lately */
  const E=get('extra').filter(r=>r.kind===k&&!r.hilly),c={};E.forEach(r=>{c[r.like]=c[r.like]||[0,0];if(now(r.date))c[r.like][0]++;else if(was(r.date))c[r.like][1]++});const pk=Object.keys(c).filter(q=>c[q][0]>=3&&c[q][1]>=3).sort((a,b)=>d3.sum(c[b])-d3.sum(c[a]))[0],L=pk?E.filter(r=>r.like===pk):E,nt=pk?rt.likeName(k,pk):F.many+' of any length';
  if(F.score){add(k,t,F.out,L.map(r=>({date:r.date,v:r.out})),{unit:F.unit,dp:F.odp,up:1,x:'out',rk:'pOut',cls2:pk,note:nt,lead:'Power'});add(k,t,F.eff,L.map(r=>({date:r.date,v:r.eff})),{dp:2,up:1,x:'eff',rk:'pEff',cls2:pk,note:nt,lead:'Watts per beat'});add(k,t,F.fin,inner.filter(r=>r.kind===k&&!r.hilly).map(r=>({date:r.date,v:r.fin})),{unit:'%',dp:1,up:1,sign:1,note:F.third.toLowerCase()+', last third against first',lead:'Run finish'})}
  else add(k,t,F.heart,L.map(r=>({date:r.date,v:r.hr})),{unit:' bpm',dp:0,up:1,neutral:1,plain:1,words:['Higher','Lower'],x:'hr',cls2:pk,note:nt})});
 const N=get('nights');add('','Recovery','Sleep heart rate',N.map(n=>({date:n.date,v:num(n.sleep_hr)})),{unit:' bpm',up:-1,k:7,night:1,note:'7-night median'});add('','Recovery','HRV',N.map(n=>({date:n.date,v:num(n.hrv)})),{unit:' ms',up:1,k:7,night:1,note:'7-night median'});
 const judge=rt.judge=o=>{o.pts=o.pts.sort((a,b)=>a.date<b.date?-1:1);const A=o.pts.filter(p=>now(p.date)).map(p=>p.v),B=o.pts.filter(p=>was(p.date)).map(p=>p.v);o.nA=A.length;o.nB=B.length;o.A=rt.med(A);o.B=rt.med(B);o.vA=A;o.vB=B;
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
  const hl=rt.hilly(r.kind,r),rk=(p,n)=>p==null?(hl?'hilly':'no rank yet'):rt.beats(p,n);
  const tg=dash.data('tapestry'),sg=dash.data('swimRank');
  const ri=tg.status==='ok'&&tg.data?tg.data.findIndex(x=>rt.same(x,r)):-1;
  const pv=(k,t)=>tg.status==='ok'&&tg.data&&t?tg.data.filter(x=>x.cls===t.cls&&x.date<t.date).slice(-4).map(x=>x[k]):[];
  const why=(p,prev,grp)=>{if(p==null||prev.length<2)return '';const hi=p>=.8,lo=p<=.2;if(!hi&&!lo)return '';const side=prev.filter(q=>q!=null&&(hi?q>=.65:q<=.35)).length,w=hi?'high':'low';
   return (side?side:'None')+' of the '+prev.length+' '+(grp||'runs of this distance')+' before it '+(side===1?'was':'were')+' also in your '+(hi?'top':'bottom')+' third on this'+(side>=2?'.':', so this one stands out.')};
  if(r.kind==='run'&&tg.status==='ok'&&tg.data){const t=tg.data.find(x=>rt.same(x,r));if(t)cnote=hl&&t.clsN<5?rt.hillSay(r):t.clsN<5?'Only '+t.clsN+' '+rt.clsName(t.cls)+(rt.since()||' in your log')+', so no rank yet.':'The tiles compare it with your '+(t.clsN-1)+' other '+(hl?'hilly ':'')+rt.clsName(t.cls)+rt.since()+'.';
   if(t)chips.append(chip('Power',t.pPower,rk(t.pPower,t.clsN),'Power '+t.power+' W',why(t.pPower,pv('pPower',t))),chip('Pace',t.pPace,rk(t.pPace,t.clsN),'Pace '+rt.pace(t.pace)+' /km',why(t.pPace,pv('pPace',t))),chip('Cadence',t.pCad,rk(t.pCad,t.clsN),'Cadence '+t.cad+' spm',why(t.pCad,pv('pCad',t))),chip('W/bpm',t.pEff,rk(t.pEff,t.clsN),'Watts per bpm '+(r.hr>0?(r.power/r.hr).toFixed(2):'n/a'),why(t.pEff,pv('pEff',t))));
   const pg=dash.data('peakRank'),pr=pg.status==='ok'&&pg.data?pg.data.find(x=>rt.same(x,r)):null;
   if(pr){const bm=q=>Math.max(q.pPow==null?-1:q.pPow,q.pPace==null?-1:q.pPace),bp=bm(pr)<0?null:bm(pr),prev=pg.data.filter(x=>x.date<pr.date).slice(-4).map(bm);
    chips.append(chip('Best min',bp,pr.p60+' W','Best minute '+pr.p60+' W ('+rt.sig(pr.gapW,'%')+' on the run average) at '+rt.pace(pr.pace60)+' /km ('+pr.gapPace+' s/km faster than the run average). Power '+rk(pr.pPow,pr.n)+' and pace '+rk(pr.pPace,pr.n)+' among '+pr.n+' runs with second-by-second data.',why(bp,prev,'runs')));shorten('Best minute at '+rt.pace(pr.pace60)+' /km, '+pr.gapW+'% more power than the run average')}}
  if(r.kind==='swim'&&sg.status==='ok'&&sg.data){const s2=sg.data.find(x=>rt.same(x,r));if(s2){
   const pr=k=>sg.data.filter(x=>x.bucket===s2.bucket&&x.mix===s2.mix&&x.date<s2.date&&x.lane!=='shared'&&x.lane!=='busy'&&x[k]!=null).slice(-4).map(x=>x[k]);
   const sh=s2.lane==='shared'||s2.lane==='busy',rkx=p=>sh?'shared lane':rk(p,s2.n),like='clear-lane swims like it',pace=(s2.time/(s2.dist/100)).toFixed(2);
   cnote=s2.mix==='mix unknown'?'Stroke mix not recorded, so no rank.':sh?'Shared lane, so not ranked.':s2.n<5?'Only '+s2.n+' clear-lane '+s2.bucket+' m swims that were '+s2.mix+', so no rank yet.':'The tiles compare it with your '+(s2.n-1)+' other clear-lane '+s2.bucket+' m swims that were '+s2.mix+', all dates.';
   chips.append(chip('SWOLF',sh?null:s2.pSwolf,rkx(s2.pSwolf),'SWOLF '+s2.swolf,sh?'':why(s2.pSwolf,pr('pSwolf'),like)),
    chip('Time',sh?null:s2.pTime,rkx(s2.pTime),'Total time '+rt.mmss(s2.time)+' ('+pace+' min per 100 m)',sh?'':why(s2.pTime,pr('pTime'),like)),
    chip('Strokes',null,s2.breast==null?'not recorded':s2.breast+' B · '+s2.free+' F','Stroke mix '+(s2.breast==null?'not recorded':s2.breast+' breaststroke, '+s2.free+' freestyle lengths ('+Math.round(100*s2.free/(s2.breast+s2.free))+'% free)'),''))}}
  if(chips.childNodes.length){const nc=chips.childNodes.length;chips.childNodes.forEach((x,i)=>{x.style.setProperty('--a',(14*(1-i/nc)).toFixed(1)+'px');x.style.setProperty('--b',(14*(1-(i+1)/nc)).toFixed(1)+'px')});c.append(chips);
   const det=mk('div','det');
   /* only what the card's face does not already say */
   const extra=dets.map(d=>({'Cadence':d.val,'W/bpm':d.val,'Best min':d.short,'Time':d.val}[d.lab])).filter(Boolean);if(extra.length)det.append(mk('div','m',extra.join('. ')+'.'));dets.forEach(d=>{if(d.why)det.append(mk('div','m',d.lab+': '+(d.why.charAt(0).toLowerCase()+d.why.slice(1)).replace(':',',')))});
   det.append(mk('div','m',cnote));{const ib=rt.inBlock(r);if(ib)det.append(mk('div','m',ib))}
   c._det=det}
  /* card face: two short lines at most. Everything behind them opens with the card. */
  {const full=[],num=v=>v===''||v==null||!Number.isFinite(+v)?null:+v;
   const nl=rt.nightLine(r.date),G=dash.data('agree'),A=G.status==='ok'&&G.data?G.data.find(q=>rt.same(q,r)&&q.kind===r.kind):null;
   const RW=dash.data(r.kind==='run'?'runs':'swims'),raw=RW.status==='ok'&&RW.data?RW.data.find(q=>rt.same(q,r)):null,e=raw?num(raw.effort):null;
   const face=[];if(nl&&A&&A.tag)face.push((A.read==='good'?'Good':'Poor')+' night, '+A.perf+' '+r.kind);if(e)face.push('Effort '+e);
   if(face.length)top.append(mk('div','m brief'+(nl?' n-'+nl.read:''),face.join(' · ')));
   const lk=r.kind==='run'?rt.lockPct(r):null;
   if(lk&&lk.pct>=1){top.append(mk('div','m lockflag','Cadence lock '+(lk.exact?'':'~')+lk.pct+'%'));full.push('Heart rate followed the step rate for '+(lk.exact?'':'about ')+lk.pct+'% of the run. That part is left out of the heart-rate figures.')}
   if(nl)full.unshift(nl.txt+'.');
   const ag=rt.agreeLine(r);if(ag)full.push(ag+'.');else if(nl&&nl.read!=='none')full.push('Too few earlier '+r.kind+'s like this one to call it good or poor.');
   if(e)full.push('Effort '+e+' of 10, '+(e<=3?'easy':e<=6?'moderate':e<=8?'hard':'all out')+'.');
   
   let det=c._det;if(!det)det=c._det=mk('div','det');
   const box=mk('div','det-notes');full.forEach(t=>box.append(mk('div','m th',t)));
   if(window.COMPOUND_MINE&&window.CompoundNotes){const nb=mk('button','sess-note',r.kind==='run'?'Edit shoe or notes':'Edit lane or notes');nb.type='button';nb.addEventListener('click',ev=>{ev.stopPropagation();CompoundNotes.open({date:r.date,kind:r.kind,start:r.start})});box.append(nb)}
   det.prepend(box);
  }
  c._d=r.date;return c};

/* ---------- the two choices that apply to the whole page ---------- */
rt.menu=(label,items,value,set)=>{const s=mk('select','menu');s.setAttribute('aria-label',label);items.forEach(([v,t])=>{const o=mk('option','',t);o.value=v;o.selected=v===value;s.append(o)});s.onchange=()=>set(s.value);return s};
/* a redraw never moves the page (or the dialog) under the reader */
rt.again=(...ids)=>{const y=scrollY,d=document.querySelector('.rt dialog[open]'),t=d&&d.scrollTop;(ids.length?ids:Object.keys(rt._re)).forEach(k=>{try{if(rt._re[k])rt._re[k]()}catch(e){console.error(k,e)}});if(Math.abs(scrollY-y)>1)scrollTo(0,y);if(d&&d.isConnected&&d.scrollTop!==t)d.scrollTop=t};
dash.draw('winbar',el=>{const s=rt.sum();if(!s){el.textContent='';return}rt.sport=rt.sport||'both';
 const has=k=>{const g=dash.data(k);return g.status==='ok'&&g.data&&g.data.length>0},run=has('runs')&&rt.on('run'),swim=has('swims')&&rt.on('swim'),ex=rt.exTypes();
 if((rt.sport==='run'&&!run)||(rt.sport==='swim'&&!swim)||(rt.isX(rt.sport)&&!ex.some(t=>rt.exSlug(t)===rt.sport)))rt.sport='both';
 el.replaceChildren(rt.menu('Time window',rt.wins.concat([['archive','Archive…']]),rt.win,v=>{if(v==='archive'){rt.again('winbar');rt.archive();return}rt.go(v)}),
  rt.menu('Sport',[['both','All sports']].concat(run?[['run','Runs']]:[],swim?[['swim','Swims']]:[],ex.map(t=>[rt.exSlug(t),t])),rt.sport,v=>{rt.sport=v;rt._ses=null;rt.again('here','sessions','tapestry','effects')}))});
rt.shows=k=>!k||rt.on(k)&&(!rt.sport||rt.sport==='both'||k===rt.sport);

/* ---------- drawing helpers shared by the year, the strip and the cards ---------- */
rt.hash=t=>{let h=2166136261;for(let i=0;i<t.length;i++){h^=t.charCodeAt(i);h=Math.imul(h,16777619)}return ((h>>>0)%10000)/10000};
rt.stone=(x,y,a,b,seed)=>{const p1=rt.hash(seed+'a')*6.28,p2=rt.hash(seed+'b')*6.28,pts=[];for(let q=0;q<14;q++){const th=q/14*2*Math.PI,n=1.06+.11*Math.sin(3*th+p1)+.07*Math.sin(5*th+p2);pts.push([x+Math.cos(th)*a*n,y+Math.sin(th)*b*n])}return d3.line().curve(d3.curveBasisClosed)(pts)};
rt.pct=(v,all)=>{if(v==null||all.length<5)return null;const b=all.filter(x=>x<v).length,e=all.filter(x=>x===v).length;return Math.min(1,(b+(e-1)/2)/(all.length-1))};

/* ---------- trends: one picture, dots first ---------- */
/* dots are sessions, the two bars are the middle value of the last four weeks and the four before, the straight-line trend stays faint. Better is up. */
rt.trendPic=(o,W,H,end,from)=>{const DAY=864e5,D=s=>Date.parse(s+'T00:00:00Z'),t1=D(end),t0=from?Math.min(D(from),t1-56*DAY):D(o.pts[0].date),P=o.pts.filter(p=>D(p.date)>=t0&&D(p.date)<=t1),m={l:52,r:14,t:16,b:26};
 const svg=d3.create('svg').attr('viewBox','0 0 '+W+' '+H).attr('width',W).attr('height',H).attr('role','img').attr('aria-label',o.name+': '+o.say+', '+rt.tv(o,o.A)+' in the last four weeks, '+rt.tv(o,o.B)+' the four before');if(!P.length)return {svg,P};
 /* last time, faint: the earlier block's sessions moved onto this one's days, or its middle value as a line */
 const V=rt.vs(),VP=V?o.pts.filter(p=>rt.inR(p.date,{from:V.prev.from,to:rt.bend(V.prev)})):[],GH=V&&V.mode!=='level'?VP.map(p=>({date:rt.day(p.date,V.shift),v:p.v})).filter(p=>D(p.date)>=t0&&D(p.date)<=t1):[],GL=V&&V.mode==='level'&&VP.length>=3?rt.med(VP.map(p=>p.v)):null;
 const Y=P.concat(GH,GL==null?[]:[{v:GL}]),lo=d3.min(Y,p=>p.v),hi=d3.max(Y,p=>p.v),pad=(hi-lo)*.08||1,x=d3.scaleLinear().domain([t0,t1]).range([m.l,W-m.r]),y=d3.scaleLinear().domain(o.up>0?[lo-pad,hi+pad]:[hi+pad,lo-pad]).range([H-m.b,m.t]),f=o.fmt||(v=>v.toFixed(hi-lo<4&&o.dp?o.dp:0));
 y.ticks(4).forEach(v=>svg.append('text').attr('x',m.l-8).attr('y',y(v)+4).attr('text-anchor','end').attr('class','tr-ax').text(f(v)));
 const n=Math.max(2,Math.min(7,Math.floor((W-m.l)/110)));d3.range(n).forEach(i=>{const t=t0+(t1-t0)*i/(n-1);svg.append('line').attr('x1',x(t)).attr('x2',x(t)).attr('y1',m.t).attr('y2',H-m.b).style('stroke','var(--cds-chart-grid)');svg.append('text').attr('x',x(t)).attr('y',H-7).attr('text-anchor',i===0?'start':i===n-1?'end':'middle').attr('class','tr-ax').text(d3.utcFormat(t1-t0>300*DAY?'%b %Y':'%b %-d')(new Date(t)))});
 if(P.length>=6){const mx=d3.mean(P,p=>D(p.date)),my=d3.mean(P,p=>p.v),k=d3.sum(P,p=>(D(p.date)-mx)*(p.v-my))/d3.sum(P,p=>(D(p.date)-mx)**2),a=D(P[0].date),b=D(P[P.length-1].date);svg.append('path').attr('d','M'+x(a)+' '+y(my+k*(a-mx))+'L'+x(b)+' '+y(my+k*(b-mx))).style('stroke','var(--color-fg-muted)').style('stroke-dasharray','2 6').style('opacity',.7)}
 [[o.B,55,28,'var(--dot0)'],[o.A,27,0,'var(--dot1)']].forEach(([v,a,b])=>{if(v==null)return;const xa=x(Math.max(t0,t1-a*DAY)),xb=x(t1-b*DAY);svg.append('line').attr('x1',xa).attr('x2',xb).attr('y1',y(v)).attr('y2',y(v)).style('stroke','var(--color-fg)').style('stroke-width',2).style('opacity',.8)});
 GH.forEach(p=>svg.append('path').attr('d',d3.symbol(d3.symbolCircle,o.night?40:110)()).attr('transform','translate('+x(D(p.date))+','+y(p.v)+')').attr('class','vs-then'));
 if(GL!=null){svg.append('line').attr('x1',m.l).attr('x2',W-m.r).attr('y1',y(GL)).attr('y2',y(GL)).attr('class','vs-line');svg.append('text').attr('x',m.l+4).attr('y',y(GL)-7).attr('class','tr-ax').text(V.prev.name+' '+rt.tv(o,GL))}
 svg.selectAll('circle').data(P).join('circle').attr('cx',p=>x(D(p.date))).attr('cy',p=>y(p.v)).attr('r',o.night?3.5:6.5).style('fill',p=>t1-D(p.date)<28*DAY?'var(--dot1)':'var(--dot0)');
 [[o.B,55],[o.A,27]].forEach(([v,a])=>{if(v!=null)svg.append('text').attr('x',x(Math.max(t0,t1-a*DAY))).attr('y',y(v)-7).attr('class','tr-md').text(rt.tv(o,v))});
 return {svg,P,then:GH.length?' Rings are '+V.prev.name+', lined up by day.':''}};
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
 const rg0=rt.range(),end=mon(D(rg0&&D(S.asof)-D(rg0.to)>50*7*DAY?rg0.to:S.asof)),first=mon(D([].concat(...T.rows.map(o=>o.pts[0].date)).sort()[0])),weeks=[];for(let t=Math.max(first,end-52*7*DAY);t<=end;t+=7*DAY)weeks.push(iso(t));
 const rk={Power:'rp','Watts per beat':'re'},src={},runs=(dash.data('runs').data||[]).map(r=>({date:r.date,cls:CFG.classOf(+r.distance_km),p:+r.avg_power_w||null,e:+r.avg_power_w&&+r.avg_hr_bpm?r.avg_power_w/r.avg_hr_bpm:null}));
 {const C={};runs.forEach(r=>(C[r.cls]=C[r.cls]||[]).push(r));Object.values(C).forEach(g=>[['p','rp'],['e','re']].forEach(([k,to])=>{const all=g.map(r=>r[k]).filter(x=>x!=null);g.forEach(r=>{r[to]=r[k]==null?null:rt.pct(r[k],all)})}))}
 (dash.data('nights').data||[]).forEach(n=>{src[n.date]=/autosleep/i.test(n.source||'')?'a':n.source?'w':''});
 T.rows.forEach(o=>{const by={},put=(d,v)=>{const w=wk(d);(by[w]=by[w]||[]).push(v)};
  if(o.size){o.pts.concat(o.part||[]).forEach(p=>put(p.date,p.v));const mx=Math.max(...weeks.map(w=>(by[w]||[0])[0]),.1);o.cells=weeks.map(w=>({v:by[w]?by[w][0]:0,s:by[w]?by[w][0]/mx:0}));return}
  /* runs are ranked against runs of their own distance first, so a week of long runs is not marked down for being long */
  if(o.runs)runs.forEach(r=>{const q=r[rk[o.name]];if(q!=null)put(r.date,q)});else if(o.rk)(dash.data('extra').data||[]).forEach(r=>{if(r.kind===o.sport&&r[o.rk]!=null)put(r.date,r[o.rk])});else o.pts.forEach(p=>put(p.date,p.v));
  const raw={};o.pts.forEach(p=>{const w=wk(p.date);(raw[w]=raw[w]||[]).push(p.v)});
  const med=weeks.map(w=>by[w]?rt.med(by[w]):null);
  /* two sleep apps read heart rate and HRV differently: when the source changed, each side is ranked by itself */
  let side=weeks.map(()=>0);if(o.night){const g=weeks.map(w=>{const c={};for(let i=0;i<7;i++){const s=src[iso(D(w)+i*DAY)];if(s)c[s]=(c[s]||0)+1}return (c.a||0)>(c.w||0)?1:0}),n=g.filter(Boolean).length;if(n>=8&&g.length-n>=8)side=g}
  o.cells=med.map((v,i)=>{const all=med.filter((x,j)=>x!=null&&side[j]===side[i]),p=rt.pct(v,all);return {v:raw[weeks[i]]?rt.med(raw[weeks[i]]):null,r:v==null?null:p==null||o.neutral?undefined:o.runs||o.up>0?p:1-p,seam:i>0&&side[i]!==side[i-1]}})});
 return Object.assign(T,{weeks})};
rt.yearMap=(el,sport,mark)=>{rt._re.trends=()=>{if(el.isConnected)rt.yearMap(el,sport,mark)};const T=rt.yearRows();if(!T||!T.rows.length){el.replaceChildren(mk('p','note','Nothing to compare yet. Trends need a few sessions.'));return}
 const wide=el.clientWidth>680,W=Math.max(220,wide?el.clientWidth-(172+250+32):el.clientWidth),N=Math.min(T.weeks.length,wide?53:26),off=T.weeks.length-N,WK=T.weeks.slice(off),CW=Math.min(26,W/N),H=wide?40:34,open=rt._trOpen=rt._trOpen||new Set(),D=s=>Date.parse(s+'T00:00:00Z'),DAY=864e5;
 if(rt._wk==null||!WK.includes(rt._wk))rt._wk=WK[Math.max(0,N-2)];
 const rows=T.rows.filter(o=>!o.sport||o.sport===sport),marks=[],read=mk('p','yr-read');read.setAttribute('aria-live','polite');el.replaceChildren();
 const say=()=>{const i=T.weeks.indexOf(rt._wk),bits=rows.map(o=>{const c=o.cells[i];if(!c||c.v==null||(o.size&&!c.v))return '';return o.name.toLowerCase().replace('hrv','HRV').replace('swolf','SWOLF')+' '+rt.tv(o,c.v)}).filter(Boolean);read.replaceChildren(mk('b','','Week of '+rt.md(rt._wk)+': '),bits.join(', ')+'.');marks.forEach(m=>m.attr('x',(i-off)*CW))},pts=[],point=i=>{const on=i!=null&&i>=0&&i<N;lines.forEach(l=>l.style('display',on?null:'none').attr('x1',(i+.5)*CW).attr('x2',(i+.5)*CW));pts.forEach(f=>f(on?i:null));if(hd0)hd0.textContent=on?rt.md(WK[i])+' to '+SP[0].name:hd0._t},lines=[];let hd0=null;
 /* what a chosen week is compared with: the block you are in, or the time window when the block holds too little of that measure */
 const cb=rt.block(),rw=rt.range(),SP=[cb&&{from:cb.from,to:rt.bend(cb),name:cb.name},{from:rw?rw.from:T.weeks[0],to:T.end,name:((rt.wins.find(q=>q[0]===rt.win)||[])[1]||'now').replace(/^Last/,'the last').replace(/^All data/,'all your data')}].filter(Boolean);
 const nowOf=o=>{for(const R of SP){if(o.size){const n=rt.span(R.from,R.to);if(n>=7)return {v:d3.sum(rt.distRows(o).filter(q=>rt.inR(q[0],R)),q=>q[1])/(n/7),R}}else{const P=o.pts.filter(q=>rt.inR(q.date,R));if(P.length>=3)return {v:rt.med(P.map(q=>q.v)),R}}}return null};
 const svgFor=h=>d3.create('svg').attr('viewBox','0 0 '+W+' '+h).attr('width',W).attr('height',h).attr('class','yr-svg');
 const line=()=>mk('div','yr-row');
 /* months, the training blocks marked injured, and the chosen window */
 {const r=line(),s=svgFor(24),rg=rt.range();let last=-99;WK.forEach((w,i)=>{const d=new Date(D(w)+6*DAY);if((i===0||d.getUTCDate()<=7)&&i*CW-last>=34&&i<N-1){last=i*CW;s.append('text').attr('x',i*CW).attr('y',12).attr('class','tr-ax').text(d3.utcFormat('%b')(d))}});
  const span=(a,b,c,t)=>{const x0=Math.max(0,(D(a)-D(WK[0]))/DAY/7*CW),x1=Math.min(N*CW,(D(b)-D(WK[0]))/DAY/7*CW+CW/7);if(x1>x0)s.append('line').attr('x1',x0).attr('x2',x1).attr('y1',19).attr('y2',19).style('stroke',c).style('stroke-width',2).append('title').text(t)};
  if(rg&&rt.win!=='all')span(rg.from,rg.to,'var(--color-fg-muted)','The time window picked above');
  CFG.blocks.filter(b=>b.type==='injury').forEach(b=>span(b.from,b.to||rt.sum().asof,'var(--rest)',b.name));
  r.append(mk('span'),s.node(),hd0=mk('span','yr-h',rt.stretch()[0].toUpperCase()+rt.stretch().slice(1)));hd0._t=hd0.textContent;el.append(r)}
 let grp='';rows.forEach(o=>{o.id=o.grp+o.name;const r=line();if(grp&&grp!==o.grp)r.classList.add('gap');grp=o.grp;
  const nm=mk('button','yr-n'+(o.name===mark?' mark':''),o.name),vd=mk('button','yr-v'),s=svgFor(H);[nm,vd].forEach(b=>{b.type='button'});vd.tabIndex=-1;
  const sd=rt.said(o);const v1=mk('b',o.dir?'':'same',sd.t),v2=mk('small','',o.A==null?'':rt.tv(o,o.A)+(o.B==null?'':', before '+rt.tv(o,o.B))),was=[v1.textContent,v2.textContent,v1.className];vd.append(v1,v2);const sc=(q=>q==null?0:q/1.35)(rt.iqr(o.pts.slice(o.size?-26:-60).map(q=>q.v)));let ar,ah;pts.push(i=>{[ar,ah].forEach(q=>q.style('display','none'));if(i==null){[v1.textContent,v2.textContent,v1.className]=was;return}const c=o.cells[i+off],none=!c||c.v==null,z=nowOf(o);v1.className='';if(none||!z){v1.textContent=none?'–':rt.tv(o,c.v);v2.textContent=none?'no reading':'nothing to compare';return}const d=z.v-c.v,g=Math.max(-1,Math.min(1,sc?d*(o.size?1:o.up)/(2*sc):0)),flat=Math.abs(g)<.25,w=o.size?['more','less']:(o.words||['better','worse']).map(q=>q.toLowerCase());v1.textContent=rt.tv(o,c.v)+(flat?' → ':g>0?' ↗ ':' ↘ ')+rt.tv(o,z.v);v2.textContent=(flat?'about the same':g>0?w[0]:w[1])+(z.R===SP[0]?'':', to '+z.R.name);const x0=(i+.5)*CW,x1=(N-.5)*CW;if(x1-x0<CW*2.5)return;const y0=H/2+(flat?0:g)*H*.4,y1=H/2-(flat?0:g)*H*.4,a=Math.atan2(y1-y0,x1-x0),hd=k=>(x1-9*Math.cos(a+k))+' '+(y1-9*Math.sin(a+k));ar.attr('d','M'+x0+' '+y0+'L'+x1+' '+y1+'M'+hd(.5)+'L'+x1+' '+y1+'L'+hd(-.5)).style('display',null);ah.attr('d',ar.attr('d')).style('display',null)});
  marks.push(s.append('rect').attr('y',0).attr('width',CW).attr('height',H).style('fill','var(--color-fg)').style('opacity',.13));lines.push(s.append('line').attr('class','yr-ln').attr('y1',wide?-14:-1).attr('y2',H+(wide?14:1)).style('display','none'));
  o.cells.slice(off).forEach((c,i)=>{const x=i*CW+CW/2,y=H/2,k=o.name+WK[i];
   if(o.size){if(c.s>0)s.append('path').attr('d',rt.stone(x,y,2+(CW*.5-2)*Math.sqrt(c.s),2.5+(H*.46-2.5)*Math.sqrt(c.s),k)).style('fill','var(--dist)')}
   else if(c.r!==null)s.append('path').attr('d',rt.stone(x,y,CW*.5,H*.46,k)).style('fill',c.r===undefined?'#64748b':rt.rank(c.r));
   if(o.size?!(c.s>0):c.r===null)s.append('circle').attr('cx',x).attr('cy',y).attr('r',1.2).style('fill','var(--color-fg-muted)').style('opacity',.7);
   if(c.seam)s.append('line').attr('x1',i*CW).attr('x2',i*CW).attr('y1',0).attr('y2',H).style('stroke','var(--color-fg)').style('stroke-dasharray','2 3').style('opacity',.8)});
  s.attr('role','img').attr('aria-label',o.name+' by week, last '+N+' weeks').on('click',ev=>{const q=s.node().getBoundingClientRect(),i=Math.floor((ev.clientX-q.left)/q.width*W/CW);if(WK[i]){rt._wk=WK[i];say()}}).on('pointermove',ev=>{const q=s.node().getBoundingClientRect();point(Math.floor((ev.clientX-q.left)/q.width*W/CW))}).on('pointerdown',ev=>{const q=s.node().getBoundingClientRect();point(Math.floor((ev.clientX-q.left)/q.width*W/CW))}).on('pointerleave pointercancel',ev=>{if(ev.pointerType==='mouse')point(null)});ah=s.append('path').attr('class','yr-ah').style('display','none');ar=s.append('path').attr('class','yr-ar').style('display','none');s.append(()=>lines[lines.length-1].node());
  const full=mk('div','tr-full');const set=on=>{nm.setAttribute('aria-expanded',on);full.hidden=!on;if(!on)return;
   const {o:q,menus}=rt.splitRow(o,T),pic=mk('div','chart');let txt;
   if(q.pts.length<2){pic.append(mk('p','note','Fewer than two sessions fit that choice.'));txt=''}else{const z=rt.trendPic(q,Math.max(300,el.clientWidth),rt.phone()?280:360,T.end,T.from);if(z.P.length)pic.append(z.svg.node());else pic.append(mk('p','note','Nothing in this window.'));
    const t=rt.tip(pic);z.svg.selectAll('circle').on('mousemove',(ev,p)=>t.show(ev,rt.md(p.date)+': '+rt.tv(q,p.v))).on('mouseleave',t.hide);
    txt=rt.saidLong(q,T.end)+(q.late?' Your '+q.late.replace(/^last (\d+) (.*)$/,'last $1 '+rt.noun(q)+' were all $2')+' than the middle half of the 8 weeks before them.':'')+(q.note&&!q.night?' Counted: '+(q.cls?rt.clsName(q.cls)+', all in your log':q.note)+'.':'')+(o.load?' '+o.load:'')+(z.then||'')+(q.name==='Watts per beat'?' '+rt.atPaceSay(rt.stretches(null)):q.x==='eff'?' '+rt.atPaceSay(rt.stretches(null),q.sport):'')}
   const bar=mk('div','tr-bar');menus.forEach(m=>bar.append(m));bar.append(mk('span','',txt));full.replaceChildren(pic,bar)};
  nm.onclick=vd.onclick=()=>{const on=full.hidden;open.clear();if(on)open.add(o.id);rt.again('trends');if(on)rt.reveal(el.querySelector('.tr-full:not([hidden])'))};
  r.append(nm,s.node(),vd);el.append(r,full);set(open.has(o.id))});
 el.prepend(read);say();
 /* a finger leaves the arrow standing; a tap anywhere else puts it away */
 const off1=ev=>{if(!el.isConnected){document.removeEventListener('pointerdown',off1);return}if(!ev.target.closest||!ev.target.closest('.yr-svg'))point(null)};document.addEventListener('pointerdown',off1)};

/* ---------- inside each session: thirds as stones, the middle 80% beneath ---------- */
rt.sid=r=>r.date+'|'+(r.start||'')+'|'+r.kind;
rt.findSession=q=>(dash.data('allSessions').data||[]).find(r=>r.kind===q.kind&&rt.same(r,q));
rt.phone=()=>window.innerWidth<620;
rt.openSession=(q,inline)=>{const r=rt.findSession(q);if(!r)return;const id=rt.sid(r),D=document.querySelector('.rt dialog[open]');
 /* inside a full-screen session (phone, or a mosaic day) the next one takes its place */
 if(D&&D._ses){rt.sessionInto(D,r,D._back);return}
 if(rt.phone()||inline!==true){const d=mk('dialog','mo-dlg se-dlg'),keep={_gem:rt._gem,_third:rt._third,_nd:rt._nd,_wk:rt._wk},R1=rt._re.strip,R2=rt._re.trends,op=rt._trOpen,y=scrollY;document.querySelector('.rt').append(d);
  /* the page beneath keeps what it had open, and where it was */
  d.addEventListener('close',()=>{d.remove();Object.assign(rt,keep);rt._trOpen=op;rt._re.strip=R1;rt._re.trends=R2;if(Math.abs(scrollY-y)>1)scrollTo(0,y)});d.addEventListener('click',ev=>{if(ev.target===d)d.close()});rt._gem=null;rt._third=null;rt._nd=null;rt._trOpen=new Set();rt.sessionInto(d,r);return}
 rt._ses=rt._ses===id?'':id;rt.again('sessions');if(rt._ses){const c=document.querySelector('[data-draw=sessions] .sess.open');if(c){const t=c.getBoundingClientRect().top;if(t<70||t>innerHeight-120)scrollBy({top:t-80,behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'})}}};
/* best and weakest of every session, on one graph. The sessions lead: a thin pale line through each side is the middle value of five sessions, and the stem is the middle 80%. */
rt.RANGE={run:{pow:['Power',['pPow','lPow','mPowHi','mPowLo'],1,v=>Math.round(v)+' W','minute'],pace:['Pace',['pPace','lPace','mPaceHi','mPaceLo'],-1,v=>rt.pace(v)+' /km','minute']},swim:{swolf:['SWOLF',['best','worst','mSwHi','mSwLo'],-1,v=>String(Math.round(v*10)/10),'length'],time:['Seconds per length',['fast','slow','mLapHi','mLapLo'],-1,v=>Math.round(v*10)/10+' s','length']}};
/* any other sport has one range, in its own output */
rt.rangeOf=k=>{if(rt.RANGE[k])return rt.RANGE[k];const F=rt.def(k);return {out:[F.outS,['hi','lo','m2','m1'],1,v=>v.toFixed(F.odp)+F.unit,F.part]}};
rt.rangeRows=k=>rt.isX(k)?(dash.data('extra').data||[]).filter(r=>r.kind===k):dash.data(k==='run'?'peakRuns':'swimPeakRows').data||[];
rt.rangePic=(kind,m,W,H,from,end)=>{const [name,[hi,lo,mh,ml],up,f,unit]=rt.rangeOf(kind)[m],D=d=>Date.parse(d+'T00:00:00Z'),R=rt.rangeRows(kind).filter(r=>r[hi]!=null&&(!from||r.date>=from)&&r.date<=end),mg={l:58,r:74,t:16,b:26};
 const svg=d3.create('svg').attr('viewBox','0 0 '+W+' '+H).attr('width',W).attr('height',H).attr('role','img').attr('aria-label','Best and weakest '+unit+' of each '+rt.def(kind).one+', '+name.toLowerCase());if(R.length<2)return {svg,R,f};
 const V=R.flatMap(r=>[r[hi],r[lo]]).filter(v=>v!=null),a=d3.min(V),b=d3.max(V),pad=(b-a)*.07||1,t0=D(R[0].date),t1=Math.max(D(R[R.length-1].date),t0+864e5),x=d3.scaleLinear().domain([t0,t1]).range([mg.l+6,W-mg.r]),y=d3.scaleLinear().domain(up>0?[a-pad,b+pad]:[b+pad,a-pad]).range([H-mg.b,mg.t]);
 y.ticks(4).forEach(v=>svg.append('text').attr('x',mg.l-8).attr('y',y(v)+4).attr('text-anchor','end').attr('class','tr-ax').text(m==='pace'?rt.pace(v):v));
 const n=Math.max(2,Math.min(7,Math.floor((W-mg.l)/110)));d3.range(n).forEach(i=>{const t=t0+(t1-t0)*i/(n-1);svg.append('line').attr('x1',x(t)).attr('x2',x(t)).attr('y1',mg.t).attr('y2',H-mg.b).style('stroke','var(--cds-chart-grid)');svg.append('text').attr('x',x(t)).attr('y',H-7).attr('text-anchor',i===0?'start':i===n-1?'end':'middle').attr('class','tr-ax').text(d3.utcFormat('%b %-d')(new Date(t)))});
 svg.selectAll('line.rg-s').data(R.filter(r=>r[mh]!=null&&r[ml]!=null)).join('line').attr('class','rg-s').attr('x1',r=>x(D(r.date))).attr('x2',r=>x(D(r.date))).attr('y1',r=>y(r[mh])).attr('y2',r=>y(r[ml]));
 const ends=[];[[hi,'rg-b','best'],[lo,'rg-w','weakest']].forEach(([k,c,t])=>{const P=R.filter(r=>r[k]!=null);if(P.length<5)return;const L=P.map((r,i)=>[x(D(r.date)),y(d3.median(P.slice(Math.max(0,i-2),i+3),q=>q[k]))]);svg.append('path').attr('d',d3.line().curve(d3.curveMonotoneX)(L)).attr('class','rg-l '+c);ends.push([L[L.length-1][1],t])});
 if(ends.length===2&&Math.abs(ends[0][0]-ends[1][0])<18){const s=ends[0][0]<=ends[1][0]?1:-1;ends[0][0]-=9*s;ends[1][0]+=9*s}
 ends.forEach(([v,t])=>svg.append('text').attr('x',W-mg.r+12).attr('y',v+4).attr('class','tr-ax').text(t));
 [[lo,'rg-dw',5],[hi,'rg-db',6]].forEach(([k,c,q])=>svg.selectAll('circle.'+c).data(R.filter(r=>r[k]!=null)).join('circle').attr('class',c).attr('cx',r=>x(D(r.date))).attr('cy',r=>y(r[k])).attr('r',q));
 return {svg,R,f,tip:r=>rt.md(r.date)+': best '+f(r[hi])+(r[lo]!=null?', weakest '+f(r[lo]):'')+(r[mh]!=null&&r[ml]!=null?', middle 80% '+(up>0?f(r[ml])+' to '+f(r[mh]):f(r[mh])+' to '+f(r[ml])):'')}};
rt.rangeBox=(box,kind,wide)=>{const M=rt.rangeOf(kind),T=rt.trendRows(),sel=rt._rng=rt._rng||{},m=sel[kind]||Object.keys(M)[0],bar=mk('div','tr-bar'),pic=mk('div','chart'),z=rt.rangePic(kind,m,Math.max(300,wide),rt.phone()?300:380,T.from,T.end),u=M[m][4];
 if(Object.keys(M).length>1)bar.append(rt.menu('Measure',Object.keys(M).map(k=>[k,M[k][0]]),m,v=>{sel[kind]=v;rt.again('strip')}));
 if(z.R.length<2)pic.append(mk('p','note','Fewer than two '+rt.def(kind).many+' with this detail in the window.'));else{pic.append(z.svg.node());const t=rt.tip(pic);z.svg.selectAll('circle').on('mousemove',(ev,r)=>t.show(ev,z.tip(r))).on('mouseleave',t.hide)}
 box.append(mk('b','','Best and weakest '+u+' of each '+rt.def(kind).one),bar,pic,mk('p','note','Filled is the best '+u+', open is the weakest, and higher is better. The stem is the middle 80%. The pale lines are the middle value of five sessions.'))};
/* the night before a session, in words, with that signal over time */
rt.nightBox=(box,date,wide)=>{const T=rt.trendRows(),n=rt.nightLine(date),pick=rt._nm||'Sleep heart rate',O=['Sleep heart rate','HRV'].map(k=>T&&T.rows.find(o=>o.name===k)).filter(Boolean),o=O.find(q=>q.name===pick)||O[0];
 box.append(mk('b','',n?n.txt.replace(/^Night before: /,'The night before '+rt.md(date)+': ')+'.':'No sleep record for the night before '+rt.md(date)+'.'));
 if(o){const bar=mk('div','tr-bar');bar.append(rt.menu('Measure',O.map(q=>[q.name,q.name]),o.name,v=>{rt._nm=v;rt.again('strip')}));const pic=mk('div','chart'),z=rt.trendPic(o,Math.max(300,wide),rt.phone()?280:360,T.end,T.from);pic.append(z.svg.node());const t=rt.tip(pic),C=z.svg.selectAll('circle');C.on('mousemove',(ev,p)=>t.show(ev,rt.md(p.date)+': '+rt.tv(o,p.v))).on('mouseleave',t.hide).filter(p=>p&&p.date===date).attr('r',7).attr('class','rg-on').raise();box.append(bar,pic)}
 box.append(mk('p','note','In the row above, a full gem is a good night, an outline a poor one, a small one ordinary or mixed, and a blank has no sleep record. Each night is read against the 28 before it: good is HRV at least 15% above their middle, or sleep heart rate at least 1.5 bpm below it. Tap another night to read it.'))};
rt.strip=(el,kind,here,mark)=>{rt._re.strip=()=>{if(el.isConnected)rt.strip(el,kind,here,mark)};const G=dash.data('inner'),all=G.status==='ok'&&G.data?G.data:[];
 const R0=rt.W(all.filter(r=>r.kind===kind)),F=rt.def(kind),run=F.up>=0,bar=mk('div','st-bar');
 if(!R0.length){el.replaceChildren(bar,mk('p','note',all.length?'No '+F.many+' with thirds in this window.':'Thirds need a workout file with second-by-second or length data.'));return}
 const LW=rt.phone()?66:118,W=el.clientWidth-LW,CW=Math.max(rt.phone()?31:44,Math.min(62,W/Math.max(6,R0.length))),R=R0.slice(-Math.floor(W/CW)),TH=CW<42?56:66,NH=38,MH=104,MH0=F.score?MH:0,H=NH+3*TH+MH0+22;
 bar.append(mk('span','note',F.third+' by third'+(R.length<R0.length?', latest '+R.length+' of '+R0.length:'')+(R.some(r=>r.hilly&&!r.ra)?'. Grey is a hilly '+F.one+', not ranked against flatter ones':'')));
 const lab=mk('div','st-lab');lab.style.width=LW+'px';const L=[['Night before','n',NH],['First third',0,TH],['Middle third',1,TH],['Last third',2,TH]].concat(F.score?[['Range',3,MH]]:[]);
 L.forEach(([t,j,h])=>{const b=mk(j==null?'span':'button','',rt.phone()?t.replace(' third','').replace(' before',''):t);b.style.height=h+'px';if(j!=null){b.type='button';b.setAttribute('aria-expanded',rt._third===j);if(j===mark)b.className='mark';b.onclick=()=>{rt._third=rt._third===j?null:j;rt._nd=null;rt.again('strip');rt.reveal(el.querySelector('.tr-full'))}}lab.append(b)});
 const svg=d3.create('svg').attr('width',CW*R.length).attr('height',H).attr('viewBox','0 0 '+CW*R.length+' '+H).attr('role','group').attr('aria-label',F.Many+' by thirds');
 const ends=R.filter(r=>r.lo!=null&&r.hi!=null),a=d3.quantile(ends.map(r=>Math.min(r.lo,r.hi)).sort(d3.ascending),0),b=d3.quantile(ends.map(r=>Math.max(r.lo,r.hi)).sort(d3.ascending),.97),y=d3.scaleLinear().domain(run?[a,b]:[b,a]).range([NH+3*TH+MH-6,NH+3*TH+8]).clamp(true);let lastX=-99,lastM='';
 const nd0=(R.find(r=>rt.sid(r)===here)||R[R.length-1]).date;
 R.forEach((r,i)=>{const cx=CW*(i+.5),id=rt.sid(r),on=here===id,g=svg.append('g').attr('class','st-c').attr('tabindex',0).attr('role','button').attr('aria-label',rt.md(r.date)+', open').attr('aria-expanded',on).datum(r);
  g.append('path').attr('d',rt.stone(cx,NH+TH*1.5,CW*.5,TH*1.56,id+'g')).style('fill',on?'var(--ground-on)':'var(--ground)');
  if(r.night==='good')g.append('path').attr('d',rt.stone(cx,NH/2,Math.min(CW*.4,14),12,id+'n')).style('fill','var(--warm)');else if(r.night==='poor')g.append('path').attr('d',rt.stone(cx,NH/2,Math.min(CW*.36,12),11,id+'n')).attr('class','st-hole');else if(r.night)g.append('path').attr('d',rt.stone(cx,NH/2,5,5,id+'n')).style('fill','var(--warm)').style('opacity',.7);
  const wd=CW*(.25+.17*(r.re==null?.5:r.re));for(let j=0;j<3;j++){const yy=NH+TH*(j+.5),d=rt.stone(cx,yy,wd,TH*.44,id+j);
   if(!r.a){g.append('path').attr('d',d).attr('class','st-hole');continue}
   g.append('path').attr('d',d).style('fill',r.ra?rt.rank(r.ra[j]):'#64748b');
   if(r.ra&&r.ra[j]>=.8)g.append('path').attr('d','M'+(cx-wd*.5)+' '+(yy+TH*.40)+'Q'+cx+' '+(yy+TH*.54)+' '+(cx+wd*.6)+' '+(yy+TH*.34)).attr('class','st-peak')}
  if(F.score&&r.lo!=null&&r.hi!=null)g.append('line').attr('x1',cx).attr('x2',cx).attr('y1',y(r.lo)).attr('y2',y(r.hi)).attr('class','st-range');
  if(F.score&&r.m1!=null&&r.m2!=null)g.append('line').attr('x1',cx).attr('x2',cx).attr('y1',y(r.m1)).attr('y2',y(r.m2)).attr('class','st-mid');
  const mo=rt.md(r.date).split(' '),t=mo[0]===lastM?mo[1]:mo.join(' ');{const w=t.length*7+4;if(cx-w/2>lastX){g.append('text').attr('x',Math.max(cx,w/2)).attr('y',H-6).attr('text-anchor','middle').attr('class','tr-ax').text(t);lastX=(Math.max(cx,w/2))+w/2+4;lastM=mo[0]}}
  g.append('rect').attr('x',cx-CW/2).attr('y',0).attr('width',CW).attr('height',H).style('fill','transparent');
  g.on('click',()=>rt.openSession(r)).on('keydown',ev=>{if(ev.key==='Enter'||ev.key===' '){ev.preventDefault();rt.openSession(r)}});
  /* the night has its own detail: hover to read it, tap to open it below */
  g.append('rect').attr('class','st-nt').attr('x',cx-CW/2).attr('y',0).attr('width',CW).attr('height',NH).style('fill','transparent').on('click',ev=>{ev.stopPropagation();const same=rt._third==='n'&&rt._nd===r.date;rt._third=same?null:'n';rt._nd=same?null:r.date;rt.again('strip');rt.reveal(el.querySelector('.tr-full'))});
  if(rt._third==='n'&&(rt._nd||nd0)===r.date)g.append('path').attr('d','M'+(cx-8)+' '+(NH-3)+'H'+(cx+8)).attr('class','st-peak')});
 const box=mk('div','st');box.append(lab,svg.node());el.replaceChildren(bar,box);
 {const t=rt.tip(box),P=Object.values(rt.rangeOf(kind))[0][3];svg.selectAll('g.st-c').on('mousemove',(ev,r)=>{const j=Math.floor((d3.pointer(ev,svg.node())[1]-NH)/TH),n=j<0&&rt.nightLine(r.date);t.show(ev,rt.md(r.date)+': '+(j<0?(n?n.txt.replace(/^Night before: /,'night before, '):'no sleep record for the night before'):j<3?(r.a?L[j+1][0].toLowerCase()+' '+r.a[j].toFixed(F.tdp)+F.thirdT:'no usable heart rate'):r.lo!=null&&r.hi!=null?'best '+P(r.hi)+', weakest '+P(r.lo)+(r.m1!=null?', middle 80% '+P(Math.min(r.m1,r.m2))+' to '+P(Math.max(r.m1,r.m2)):''):'no range recorded'))}).on('mouseleave',t.hide)}
 if(rt._third==='n'||rt._third===3){const f=mk('div','tr-full');el.append(f);if(rt._third==='n')rt.nightBox(f,rt._nd||nd0,el.clientWidth);else rt.rangeBox(f,kind,el.clientWidth);return}
 /* a row label opens that third over time */
 if(rt._third!=null){const j=rt._third,o={name:L[j+1][0],up:j===3?-1:run?1:-1,dp:F.tdp,unit:F.score?'':' bpm',k:5,words:j===3?['Steadier','More uneven']:F.score?null:['Higher','Lower'],pts:all.filter(r=>r.kind===kind).map(r=>({date:r.date,v:j===3?r.spread:r.a&&r.a[j]})).filter(p=>p.v!=null)},T=rt.trendRows();
  if(T&&o.pts.length>2){rt.judge(o);const full=mk('div','tr-full'),pic=mk('div','chart'),z=rt.trendPic(o,Math.max(300,el.clientWidth),rt.phone()?280:360,T.end,T.from);pic.append(z.svg.node());const t=rt.tip(pic);z.svg.selectAll('circle').on('mousemove',(ev,p)=>t.show(ev,rt.md(p.date)+': '+rt.tv(o,p.v))).on('mouseleave',t.hide);
   full.append(mk('b','',o.name),mk('p','note',rt.saidLong(Object.assign(o,{sport:kind}),T.end)+(z.then||'')),pic);el.append(full)}}};

/* one session, three layers down. First its gems: what this session held, each with the way that measure is moving.
   A gem opens the same gem over time (the strip for thirds, the year for the rest), and a row there opens the dated graph. */
/* a run measure among runs of this run's distance, judged like the rest */
rt.ofClass=(o,r)=>{if(o.x){const t=rt.xRow(r);if(!t)return null;const P=(dash.data('extra').data||[]).filter(q=>q.kind===r.kind&&q.like===t.like&&!q.hilly&&q[o.x]!=null).map(q=>({date:q.date,v:q[o.x]})),z=Object.assign({},o,{pts:P,cls2:t.like,one:true});if(!P.length)return null;rt.judge(z);return z}const c=CFG.classOf(+r.km),P=(dash.data('five').data||[]).filter(x=>x.cls===c&&x.power&&(o.name==='Power'||x.hr)).map(x=>({date:x.date,v:o.name==='Power'?x.power:x.power/x.hr})),q=Object.assign({},o,{pts:P,cls:c});if(P.length)rt.judge(q);else return null;return q};
rt.gems=r=>{const T=rt.trendRows(),run=r.kind==='run',F=rt.def(r.kind),hl=rt.hilly(r.kind,r),gr=rt.ground(r.kind,r),G=(dash.data('inner').data||[]).filter(x=>!x.hilly===!hl),q=G.find(x=>x.kind===r.kind&&rt.same(x,r)),row=n=>T&&T.rows.find(o=>o.name===n&&(!o.sport||o.sport===r.kind)),out={in:[],on:[],body:[],ter:[]},no='hilly, no rank yet';if(gr&&gr.hills.length){const u=gr.hills.filter(h=>h.m>0).length,d=gr.hills.length-u;out.ter.push({name:'Terrain',go:'terrain',mark:'t',ter:gr,cnt:[u?u+' up':'',d?d+' down':''].filter(Boolean).join(', ')+(hl?', '+Math.round(gr.times*10)/10+'× your usual climbing':'')})}
 if(q){const J=[['First third',0],['Middle third',1],['Last third',2]].map(([n,j])=>{const o={name:n,sport:r.kind,up:F.up<0?-1:1,neutral:!F.score,words:F.score?null:['Higher','Lower'],dp:F.tdp,unit:'',k:5,pts:G.filter(x=>x.kind===r.kind&&x.a).map(x=>({date:x.date,v:x.a[j]}))};if(rt.judge&&o.pts.length>2)rt.judge(o);return {name:n,go:'strip',mark:j,cnt:q.ra?rt.beats(q.ra[j],o.pts.length):hl?no:'',v:q.a?rt.tv(o,q.a[j]):'',r:q.a?(q.ra?q.ra[j]:undefined):null,o}});out.in=J;
  if(q.m1!=null){const o={name:'Middle 80%',sport:r.kind,up:-1,dp:F.x?F.odp:run?0:1,unit:F.unit,k:5,words:['Steadier','More uneven'],plain:1,pts:G.filter(x=>x.kind===r.kind&&x.spread!=null).map(x=>({date:x.date,v:x.spread}))};if(rt.judge&&o.pts.length>2)rt.judge(o);out.in.push({name:'Range',cnt:q.re==null?'':(()=>{const n=G.filter(x=>x.kind===r.kind&&x.spread!=null).length-1,k=Math.round((1-q.re)*n);return k===n?'steadiest of '+(n+1):'steadier than '+k+' of '+n})(),go:'strip',mark:3,bar:q,v:Math.min(q.m1,q.m2).toFixed(F.odp)+'–'+Math.max(q.m1,q.m2).toFixed(F.odp)+F.unit,o})}}
 const wk=d=>{const t=Date.parse(d+'T00:00:00Z');return new Date(t-((new Date(t).getUTCDay()+6)%7)*864e5).toISOString().slice(0,10)},pool=n=>{const o=row(n);return o?o.pts.map(p=>p.v):[]};
 const add=(n,v,p,label,to,cnt)=>{const o=row(n);if(o&&v!=null)out[to||'on'].push({name:label||n,go:'year',mark:n,v:rt.tv(o,v),r:p,o,cnt:cnt||(hl&&to!=='body'?no:'')})},cn=(n,v)=>{if(hl)return '';const p=near(n,v);return rt.beats(p,pool(n).length)};
 const near=(n,v)=>{if(hl)return undefined;const p=rt.pct(v,pool(n)),o=row(n);return p==null?undefined:o&&o.up<0?1-p:p};
 if(run){const t=(dash.data('tapestry').data||[]).find(x=>rt.same(x,r));add('Power',r.power||null,t&&t.pPower!=null?t.pPower:undefined,'','',t?rt.beats(t.pPower,t.clsN):'');add('Watts per beat',r.power&&r.hr?r.power/r.hr:null,t&&t.pEff!=null?t.pEff:undefined,'','',t?rt.beats(t.pEff,t.clsN):'');if(t)out.grp=hl&&t.clsN<5?'Hilly, so not ranked against flatter '+rt.clsName(t.cls):'Against your '+(t.clsN-1)+' other '+(hl?'hilly ':'')+rt.clsName(t.cls)+rt.since();if(q&&q.fin!=null)add('Run finish',q.fin,near('Run finish',q.fin),'Finish','in',cn('Run finish',q.fin))}
 else if(F.x){const t=rt.xRow(r);if(t&&F.score){add(F.out,t.out,t.pOut==null?undefined:t.pOut,F.outS,'',t.pOut==null?'':rt.beats(t.pOut,t.nOut));add(F.eff,t.eff,t.pEff==null?undefined:t.pEff,F.effS,'',t.pEff==null?'':rt.beats(t.pEff,t.nEff));if(hl&&t.nOut<5)out.grp='Hilly, so not ranked against flatter '+rt.likeName(r.kind,t.like);else if(t.nOut>1)out.grp='Against your '+(t.nOut-1)+' other '+rt.likeName(r.kind,t.like);if(q&&q.fin!=null)add(F.fin,q.fin,near(F.fin,q.fin),'Finish','in',cn(F.fin,q.fin))}else if(t&&t.hr>0){add(F.heart,t.hr,undefined,'Heart rate');out.grp='Heart rate, which is never better or worse here'}}
 else{const st=row('SWOLF'),sr=(dash.data('strokeRows').data||[]).find(x=>rt.same(x,r)&&(!st||x.stroke===st.stroke));if(sr){[['SWOLF','swolf'],['Seconds per length','time'],['Strokes per length','strokes']].forEach(([n,k])=>add(n,sr[k],near(n,sr[k]),'','',cn(n,sr[k])));out.grp='Against your other swims ('+(st&&st.note||'all lanes')+')'}else if(r.swolf!=null)add('SWOLF',r.swolf,undefined);if(q&&q.fin!=null)add('Swim finish',q.fin,near('Swim finish',q.fin),'Finish','in',cn('Swim finish',q.fin))}
 {const n=F.dist,o=row(n);if(o){const w=o.pts.concat(o.part||[]).find(p=>p.date===wk(r.date)),mx=Math.max(...pool(n),.1);if(w){const B=o.pts.filter(p=>p.date<w.date).slice(-12);out.body.push({name:/time$/.test(n)?'Minutes that week':'Distance that week',go:'year',mark:n,v:rt.tv(o,w.v),size:w.v/mx,o,cnt:B.length>=4?'more than '+B.filter(p=>p.v<w.v).length+' of the '+B.length+' weeks before':''})}}}
 const N=readNight(dash.data('nights').data||[],r.date);if(N){const c=(q,up)=>!q?undefined:q.n<10?undefined:(up?q.hi:q.lo)/Math.max(1,q.n),t=q=>q&&q.n>=10?(q.hi>=q.lo?'higher than '+q.hi:'lower than '+q.lo)+' of '+q.n+' nights':'';add('Sleep heart rate',N.hr,c(N.ch,0),'','body',t(N.ch));add('HRV',N.hrv,c(N.cv,1),'','body',t(N.cv))}
 return out};
rt.ground=(kind,r)=>{const D=dash.data('ground').data||[],C=rt._gr&&rt._gr.D===D?rt._gr:(rt._gr={D,m:new Map()});if(!C.m.size&&D.length)D.forEach(q=>(CompoundSports.own(q.kind)?[q.kind,'own']:[q.kind]).forEach(k=>{C.m.set(k+'|'+q.date+'|'+q.start,q);if(!C.m.has(k+'|'+q.date))C.m.set(k+'|'+q.date,q)}));return C.m.get(kind+'|'+r.date+(r.start?'|'+r.start:''))||null};
rt.hilly=(kind,r)=>{const g=rt.ground(kind,r);return !!(g&&g.hilly)};
rt.FOOT={dry:'dry',wet:'wet',snow:'snow',ice:'ice'};
/* hills that can be held against each other: same direction, like steepness, like length, same footing */
rt.hillBand=h=>{const g=Math.abs(h.grade);return g<8?'4 to 8%':g<12?'8 to 12%':'12% or steeper'};
rt.hillVal=h=>h.m>0?(h.hr>0?h.m/(h.sec/60*h.hr)*100:null):h.kmh;
rt.likeHills=(g,h)=>!g.footing?[]:(dash.data('ground').data||[]).filter(q=>q.kind===g.kind&&q.footing===g.footing).flatMap(q=>q.hills.filter(x=>x.m*h.m>0&&rt.hillBand(x)===rt.hillBand(h)&&x.len>=h.len/2&&x.len<=h.len*2&&rt.hillVal(x)!=null).map(x=>({date:q.date,start:q.start,v:rt.hillVal(x),me:x===h})));
/* a profile as a filled outline */
rt.profile=(g,x,y,base)=>d3.area().x((_,i)=>x(i*g.step/1000)).y0(base).y1(v=>y(v)).curve(d3.curveMonotoneX)(g.prof);
rt.terrain=(el,r)=>{rt._re.terrain=()=>{if(el.isConnected)rt.terrain(el,r)};const g=rt.ground(r.kind,r),F=rt.def(r.kind);if(!g)return;el.replaceChildren();const W=Math.max(280,el.clientWidth),H=rt.phone()?150:180,m={l:8,r:8,t:26,b:24},top=Math.max(d3.max(g.prof)||0,15);
 el.append(mk('p','',g.up+' m up and '+g.down+' m down over '+g.km.toFixed(1)+' km'+(g.hilly?', '+(Math.round(g.times*10)/10)+' times your usual climbing per km. It is hilly, so it is not ranked against flatter '+F.many+'.':g.usual?'. Your usual is '+Math.round(g.usual*g.km)+' m over this distance.':'.')+(g.steepDown>=5?' '+g.steepDown+' m of the way down was 8% or steeper. Your load score cannot see that: descending is mostly work for the legs, not the heart.':'')));
 const x=d3.scaleLinear().domain([0,g.km]).range([m.l,W-m.r]),y=d3.scaleLinear().domain([0,top]).range([H-m.b,m.t]),s=d3.create('svg').attr('viewBox','0 0 '+W+' '+H).attr('width',W).attr('height',H).attr('role','img').attr('aria-label','Height along the '+F.one+', '+g.hills.length+' hills marked');
 s.append('path').attr('d',rt.profile(g,x,y,H-m.b)).attr('class','gd-a');
 const at=d=>{const i=d/g.step,a=Math.min(g.prof.length-1,Math.floor(i)),b=Math.min(g.prof.length-1,a+1);return g.prof[a]+(g.prof[b]-g.prof[a])*(i-a)};let lx=-99;
 g.hills.forEach((h,i)=>{const P=d3.range(0,h.len+1,Math.max(5,h.len/30)).map(d=>[x((h.from+d)/1000),y(at(h.from+d))]),c=h.m>0?'gd-up':'gd-dn';s.append('path').attr('d',d3.line()(P)).attr('class','gd-h '+c);const mx=Math.max(lx+15,(P[0][0]+P[P.length-1][0])/2);lx=mx;s.append('text').attr('x',mx).attr('y',d3.min(P,p=>p[1])-8).attr('text-anchor','middle').attr('class','tr-ax').text(i+1)});
 x.ticks(Math.min(8,Math.floor(W/70))).filter(v=>v>0&&x(v)<W-22).forEach(v=>s.append('text').attr('x',x(v)).attr('y',H-6).attr('text-anchor','middle').attr('class','tr-ax').text(v+' km'));el.append(s.node());
 {const k=mk('p','note gd-k');k.append(mk('i','u'),'climb ',mk('i','d'),'descent. Height is stretched so it can be seen. Below, every hill is drawn to one scale.');el.append(k)}
 const foot=mk('p','gd-f',g.footing?'Footing: '+rt.FOOT[g.footing]+'. ':'Footing not recorded, so these are not held against other hills. ');if(window.COMPOUND_MINE&&window.CompoundNotes){const b=mk('button','lnk',g.footing?'Change':'Add it');b.type='button';b.onclick=()=>{const q=rt.xRow(r);CompoundNotes.open({date:r.date,kind:q&&q.noteKind||r.kind,start:r.start})};foot.append(b)}el.append(foot);
 const list=mk('div','gd-l'),SW=150,SH=64,sx=SW/Math.max(...g.hills.map(h=>h.len)),sy=Math.min((SH-6)/Math.max(...g.hills.map(h=>Math.abs(h.m))),sx*4),f=g.flat,sg=(v,u,a,b)=>Math.abs(v)<.05||v===0?'the same as on the flat':Math.abs(v)+u+' '+(v>0?a:b)+' than on the flat';
 g.hills.forEach((h,i)=>{const on=rt._hill===i,b=mk('button','gd-r'),up=h.m>0,L=rt.likeHills(g,h),p=L.length>=5?rt.pct(rt.hillVal(h),L.map(q=>q.v)):null,w=h.len*sx,t=Math.abs(h.m)*sy,pic=d3.create('svg').attr('viewBox','0 0 '+SW+' '+SH).attr('aria-hidden','true'),tx=mk('span','gd-t');b.type='button';b.setAttribute('aria-expanded',on);
  const P=d3.range(0,h.len+1,Math.max(5,h.len/24)).map(d=>[d*sx,SH-2-(at(h.from+d)-Math.min(at(h.from),at(h.from+h.len)))*sy]);pic.append('path').attr('d','M0 '+(SH-2)+'L'+P.map(q=>q.join(' ')).join('L')+'L'+P[P.length-1][0]+' '+(SH-2)+'Z').attr('class',up?'gd-su':'gd-sd').style('fill',up&&p!=null?rt.rank(p):null);
  tx.append(mk('b','',(i+1)+'. '+(up?'Climb':'Descent')+', '+Math.round(Math.abs(h.m))+' m at '+Math.round(Math.abs(h.grade))+'%'));
  const ln=[],wd=h.w>0&&f&&f.w>0?h.w/f.w:null;
  if(up){ln.push((h.m/(h.sec/60)).toFixed(1)+' m climbed a minute, '+h.kmh.toFixed(1)+' km/h');if(wd)ln.push(h.w+' W: '+(wd>=1.1?'pushed':wd<=.95?'eased off':'held steady')+', '+sg(h.w-f.w,' W','more','less'));if(h.hrTop>0)ln.push('heart rate '+(h.hr0>0&&h.hr0<h.hrTop?h.hr0+' to '+h.hrTop:'up to '+h.hrTop))}
  else{ln.push(h.kmh.toFixed(1)+' km/h'+(f?', '+sg(Math.round((h.kmh-f.kmh)*10)/10,' km/h','faster','slower'):''));if(h.gct>0&&f&&f.gct>0)ln.push('on the ground '+h.gct+' ms a step, '+sg(h.gct-f.gct,' ms','longer','shorter'));if(h.cad>0&&f&&f.cad>0&&F.S.steps)ln.push(h.cad+' steps a minute, '+sg(h.cad-f.cad,'','more','fewer'))}
  ln.forEach(t=>tx.append(mk('span','',t)));if(up&&p!=null)tx.append(mk('span','gd-c','Height for the heart rate it cost: '+rt.beats(p,L.length)+' similar climbs'));
  b.append(pic.node(),tx);b.onclick=()=>{rt._hill=on?null:i;rt.again('terrain');if(!on)rt.reveal(el.querySelector('.gd-o'))};list.append(b);
  if(on){const o=mk('div','gd-o'),what=(up?'climbs':'descents')+' of '+rt.hillBand(h)+', '+Math.round(h.len/2)+' to '+Math.round(h.len*2)+' m long';
   if(!g.footing)o.append(mk('p','note','Add the footing to hold this against other '+what+' on the same ground.'));
   else if(L.length<3)o.append(mk('p','note','Too few to compare: '+L.length+' so far on '+(g.footing==='dry'||g.footing==='wet'?g.footing+' ground':g.footing)+', this one included, among '+what+'. The graph starts at 3 and ranks at 5.'));
   else{const w2=Math.max(280,el.clientWidth),h2=190,X=d3.scaleTime().domain(d3.extent(L,q=>new Date(q.date+'T12:00:00Z'))).range([52,w2-24]),e=d3.extent(L,q=>q.v),pd=(e[1]-e[0])*.12||.5,Y=d3.scaleLinear().domain([e[0]-pd,e[1]+pd]).range([h2-28,12]),c=d3.create('svg').attr('viewBox','0 0 '+w2+' '+h2).attr('width',w2).attr('height',h2).attr('role','img').attr('aria-label','Similar hills over time');
    Y.ticks(4).forEach(v=>c.append('text').attr('x',44).attr('y',Y(v)+4).attr('text-anchor','end').attr('class','tr-ax').text(v.toFixed(1)));rt.spaced(X,5).forEach(v=>c.append('text').attr('x',X(v)).attr('y',h2-7).attr('text-anchor','middle').attr('class','tr-ax').text(rt.md(v.toISOString().slice(0,10))));
    c.selectAll('circle').data(L).join('circle').attr('cx',q=>X(new Date(q.date+'T12:00:00Z'))).attr('cy',q=>Y(q.v)).attr('r',q=>q.me?8:6).attr('class',q=>q.me?'vs-now':'vs-then').append('title').text(q=>rt.md(q.date)+': '+q.v.toFixed(1)+(up?' m per 100 beats':' km/h'));
    o.append(mk('p','note',(up?'Metres climbed for every 100 heartbeats':'Speed, km/h: faster is not always better on the way down')+'. '+L.length+' '+what+', same footing. This one is filled.'),c.node())}list.append(o)}});
 el.append(list)};
rt.sessionDetail=(r,c)=>{const F=rt.def(r.kind),p=mk('div','se-det'),g=rt.gems(r),under=mk('div','se-under'),id=rt.sid(r),btns=[];{const V=rt.vs();rt._gv=V&&r.date>=V.cur.from&&r.date<=rt.bend(V.cur)?V:null}
 const show=()=>{const s=rt._gem;btns.forEach(([b,k])=>b.setAttribute('aria-expanded',!!s&&s.go===k.go&&s.mark===k.mark));under.replaceChildren();under.remove();under.hidden=!s||(s.go==='strip'&&!g.in.length)||(s.go==='terrain'&&!g.ter.length);if(under.hidden)return;{const h=btns.find(([,k])=>s.go===k.go&&s.mark===k.mark);if(h){const L=[...h[0].parentNode.children].filter(x=>x.offsetTop===h[0].offsetTop);L[L.length-1].after(under)}else p.insertBefore(under,p.querySelector('.se-tx'))}
  const box=mk('div');if(s.go==='terrain'){under.append(box);rt.terrain(box,r);return}{const h=btns.find(([,k])=>s.go===k.go&&s.mark===k.mark);if(h&&h[1].o1)under.append(mk('p','se-say',h[1].name+(h[1].o1.runs&&h[1].o1.cls?', '+rt.clsName(h[1].o1.cls):h[1].o1.x&&h[1].o1.cls2?', '+rt.likeName(r.kind,h[1].o1.cls2):'')+': '+rt.saidLong(h[1].o1,T0.end)))}under.append(mk('p','note',s.go==='strip'?'This '+F.one+' is lit. Hover for the numbers. Tap a row’s name for its graph, a night for its detail, or a column to open that session here.':'The year, week by week: navy is your weakest week, green your best; for distance, bigger is more. On the right, how many of your '+rt.stretch()+' beat the middle of the 4 weeks before. Slide across the weeks and an arrow runs from that week to '+(rt.block()?rt.block().name:'your time window')+'; up is better, or more for distance. Tap a name for its graph.'),box);
  if(s.go==='strip')rt.strip(box,r.kind,id,s.mark);else{rt._wk=null;const t=Date.parse(r.date+'T00:00:00Z');rt._wk=new Date(t-((new Date(t).getUTCDay()+6)%7)*864e5).toISOString().slice(0,10);rt.yearMap(box,r.kind,s.mark)}};
 const T0=rt.trendRows()||{end:rt.sum().asof},SS=rt.stretches(rt._gv),q0=(dash.data('inner').data||[]).find(x=>x.kind===r.kind&&rt.same(x,r)),gem=k=>{const b=mk('button','gem'),s=d3.create('svg').attr('viewBox','0 0 92 58').attr('aria-hidden','true');b.type='button';
  if(k.ter){const q=k.ter,x=d3.scaleLinear().domain([0,q.km]).range([4,88]),y=d3.scaleLinear().domain([0,Math.max(15,d3.max(q.prof))]).range([54,8]);s.append('path').attr('d',rt.profile(q,x,y,56)).attr('class','gd-g')}
  else if(k.bar){const x=d3.scaleLinear().domain([k.bar.lo==null?k.bar.m1:k.bar.lo,k.bar.hi==null?k.bar.m2:k.bar.hi]).range([6,86]);s.append('line').attr('x1',6).attr('x2',86).attr('y1',29).attr('y2',29).attr('class','st-range');s.append('line').attr('x1',x(k.bar.m1)).attr('x2',x(k.bar.m2)).attr('y1',29).attr('y2',29).attr('class','st-mid')}
  else if(k.size!=null)s.append('path').attr('d',rt.stone(46,29,10+30*Math.sqrt(k.size),7+18*Math.sqrt(k.size),id+k.name)).style('fill','var(--dist)');
  else s.append('path').attr('d',rt.stone(46,29,40,25,id+k.name)).attr('class',k.r===null?'st-hole':'').style('fill',k.r===null?null:k.r===undefined?'#64748b':rt.rank(k.r));
  if(k.r>=.8)s.append('path').attr('d','M28 52Q47 59 68 49').attr('class','st-peak');
  if(!k.bar&&k.v)s.append('text').attr('x',46).attr('y',34).attr('text-anchor','middle').attr('class','se-t').text(k.v.replace(/ (bpm|km|km\/h|min)$/,''));
  const say=k.o&&k.o.say?k.o.say:'',V=rt._gv,lt=V&&k.o&&!/that week$/.test(k.name)&&!(rt.hilly(r.kind,r)&&!k.o.night)?rt.vsRow(k.o,V,r.kind==='run'&&r.km?CFG.classOf(r.km):undefined):null;b.append(s.node(),mk('b','',k.name),mk('span','cnt',k.r===null?'no usable heart rate':(k.bar?k.v+(k.cnt?', ':''):'')+(k.cnt||'')));const o1=k.o&&(k.o.runs||k.o.x)?(rt.hilly(r.kind,r)?null:rt.ofClass(k.o,r)):k.o;k.o1=o1;{const pic=k.name==='Finish'?rt.insideShape(q0,SS,112,36):o1?rt.spark(o1,SS,112,36,/that week$/.test(k.name)?null:r.date):null;if(pic)b.append(pic)}
  if(lt&&lt.b!=null&&lt.nb>=3)b.append(mk('span','lt',V.prev.name+': '+rt.tv(k.o,lt.b)+(k.bar?' wide':'')));
  b.title=k.name+(k.v?' '+k.v:'')+(k.o1?'. '+rt.saidLong(k.o1,T0.end):'');
  b.onclick=()=>{rt._hill=null;const same=rt._gem&&rt._gem.go===k.go&&rt._gem.mark===k.mark;rt._gem=same?null:{go:k.go,mark:k.mark};rt._third=null;(rt._trOpen||new Set()).clear();const y=scrollY,d=b.closest('dialog'),t=d&&d.scrollTop;const was=b.getBoundingClientRect().top;show();const mv=b.getBoundingClientRect().top-was;if(Math.abs(mv)>1)(d||window).scrollBy({top:mv,behavior:'instant'});if(!under.hidden)rt.reveal(under,b)};btns.push([b,k]);return b};
 const set=(h,L)=>{if(!L.length)return;const d=mk('div','gems');d.append(mk('h4','se-h',h));const w=mk('div','gem-row');L.forEach(k=>w.append(gem(k)));d.append(w);p.append(d)};
 set('The ground',g.ter);{const hl=rt.hilly(r.kind,r),n=(dash.data('inner').data||[]).filter(x=>x.kind===r.kind&&x.a&&!x.hilly===!hl).length;set(hl?(n<5?'Inside it. Hilly, so not ranked against flatter '+F.many:'Inside it, against your '+(n-1)+' other hilly '+F.many):n>1?'Inside it, against the same part of your '+(n-1)+' other '+F.many+' that have thirds':'Inside it',g.in)}set(g.grp||'Beside your others',g.on);set('The week and the night before',g.body);{const key=mk('p','note gem-k'),i1=mk('i','ka'),i2=mk('i','kb');key.append('Solid ',i1,SS.na+'; dashed ',i2,SS.nb+'. Each from its own day 1. Higher is better; for distance, more. The dot is this '+F.one+'.'+(F.score?' Finish shows the thirds of this '+F.one+' instead.':''));p.append(key)}
 const G=dash.data('inner').data||[],q=G.find(x=>x.kind===r.kind&&rt.same(x,r)),run=r.kind==='run',tx=mk('div','se-tx'),det=c._det;
 if(det){const notes=det.querySelector('.det-notes'),btn=notes&&notes.querySelector('button');if(btn)btn.remove();const L=[];
  if(q&&q.lo!=null&&q.hi!=null)L.push('Weakest '+F.part+' '+q.lo.toFixed(F.odp)+F.unit+', best '+q.hi.toFixed(F.odp)+F.unit+'.');
  {const t=rt.ground(r.kind,r);if(t)L.push('Climbed '+t.up+' m, descended '+t.down+' m.'+(t.fixed?' The height sensor jumped, so '+t.fixed+' m of the distance was levelled out.':''))}
  const a=[];if(run&&q){if(q.temp!=null)a.push(String(q.temp).replace('-','−')+' °C');if(q.hum!=null)a.push(q.hum+'% humidity'+(q.dew!=null?' (dew point '+String(q.dew).replace('-','−')+' °C)':''));if(q.aqhi!=null)a.push('AQHI '+q.aqhi);if(q.uv!=null)a.push('UV '+q.uv)}
  const one=mk('div'),two=mk('div');one.append(mk('h4','se-h','Before and around it'),...(notes?Array.from(notes.childNodes):[]),...(a.length?[mk('p','m',a.join(', ')+'.')]:[]),...(btn?[btn]:[]));two.append(mk('h4','se-h','The numbers behind it'),...L.map(t=>mk('p','m',t)),...Array.from(det.childNodes).filter(n=>n!==notes));tx.append(one,two)}
 p.append(tx);p._show=show;return p};
rt.sessionInto=(dlg,q,back)=>{const r=rt.findSession(q);if(!r)return;const c=rt.card(r),d=rt.sessionDetail(r,c),x=mk('button','mo-close',back?'Back to the day':'Close');x.type='button';x.autofocus=true;dlg._ses=true;dlg._back=back;x.onclick=()=>{dlg._ses=false;if(back)back();else dlg.close()};dlg.addEventListener('close',()=>{dlg._ses=false},{once:true});c.classList.add('open');dlg.replaceChildren(c,d,x);if(!dlg.open)dlg.showModal();dlg.scrollTop=0;d._show()};

/* ---------- shapes: one stretch over another, each from its own day 1 ---------- */
/* the two stretches: this block over the one it is compared with, or the last four weeks over the four before */
rt.stretches=V=>{if(V)return {a:{from:V.cur.from,to:rt.bend(V.cur)},b:{from:V.prev.from,to:rt.bend(V.prev)},na:V.cur.name,nb:V.prev.name,block:true};const e=(rt.trendRows()||{end:rt.sum().asof}).end;return {a:{from:rt.day(e,-27),to:e},b:{from:rt.day(e,-55),to:rt.day(e,-28)},na:'the '+rt.stretch(),nb:'the 4 before'}};
/* a measure as a light line with its sessions behind it: weekly distance as the last 7 days, nights as the middle of 7, sessions as the middle of 3 */
rt.shape=(o,R,own)=>{const n=d=>rt.span(R.from,d);if(o.size){const D=rt.distRows(o),out=[],N=rt.span(R.from,R.to);for(let d=own?7:1;d<=N;d++){const e=rt.day(R.from,d-1),a=rt.day(e,-6);out.push([d,d3.sum(D.filter(q=>q[0]>=a&&q[0]<=e),q=>q[1])])}return {line:out,dots:[]}}
 const P=o.pts.filter(p=>rt.inR(p.date,R)).sort((x,y)=>x.date<y.date?-1:1),k=o.night?6:1;return {line:P.map((p,i)=>[n(p.date),rt.med((o.night?P.slice(Math.max(0,i-k),i+1):P.slice(Math.max(0,i-1),i+2)).map(q=>q.v))]),dots:o.night?[]:P.map(p=>[n(p.date),p.v,p.date])}};
rt.spark=(o,S,W,H,date)=>{const A=rt.shape(o,S.a,S.block),B=rt.shape(o,S.b,S.block),cn=rt.span(S.a.from,S.a.to),N=Math.max(cn,Math.min(28,rt.span(S.b.from,S.b.to)),14),b=B.line.filter(p=>p[0]<=N),bd=B.dots.filter(p=>p[0]<=N),V=[].concat(A.line,b,A.dots,bd).map(p=>p[1]).filter(v=>v!=null);
 if(A.line.length<2&&b.length<2||!V.length)return null;const lo=d3.min(V),hi=d3.max(V),x=d3.scaleLinear().domain([1,N]).range([5,W-6]),y=d3.scaleLinear().domain(lo===hi?[lo-1,hi+1]:o.up>0||o.size?[lo,hi]:[hi,lo]).range([H-6,6]),l=d3.line().x(p=>x(p[0])).y(p=>y(p[1])).curve(o.size?d3.curveBasis:d3.curveMonotoneX);
 const s=d3.create('svg').attr('viewBox','0 0 '+W+' '+H).attr('width',W).attr('height',H).attr('class','spk').attr('aria-hidden','true'),one=L=>L.filter((p,i)=>!i||p[0]!==L[i-1][0]);
 bd.forEach(p=>s.append('circle').attr('cx',x(p[0])).attr('cy',y(p[1])).attr('r',1.6).attr('class','sk-bd'));A.dots.forEach(p=>s.append('circle').attr('cx',x(p[0])).attr('cy',y(p[1])).attr('r',1.9).attr('class','sk-ad'));
 if(b.length>1)s.append('path').attr('d',l(one(b))).attr('class','sk-b');if(A.line.length>1)s.append('path').attr('d',l(one(A.line))).attr('class','sk-a');
 if(date&&rt.inR(date,S.a)){const d=rt.span(S.a.from,date),q=A.dots.find(p=>p[2]===date)||A.line.filter(p=>p[0]<=d).pop();if(q)s.append('circle').attr('cx',x(q[0])).attr('cy',y(q[1])).attr('r',3.6).attr('class','sk-on')}
 return s.node()};
/* the shape inside a session: its three thirds, over the middle thirds of the stretch it is compared with */
rt.insideShape=(q,S,W,H)=>{if(!q||!q.a)return null;const G=(dash.data('inner').data||[]).filter(r=>r.kind===q.kind&&!r.hilly===!q.hilly&&r.a&&rt.inR(r.date,S.b)&&!(r.date===q.date&&r.start===q.start)),B=G.length>=3?[0,1,2].map(j=>rt.med(G.map(r=>r.a[j]))):null,V=q.a.concat(B||[]),lo=d3.min(V),hi=d3.max(V),x=j=>W*(.16+.34*j),y=d3.scaleLinear().domain(rt.def(q.kind).up>=0?[lo,hi]:[hi,lo]).range([H-6,6]),l=T=>d3.line()(T.map((v,j)=>[x(j),lo===hi?H/2:y(v)]));
 const s=d3.create('svg').attr('viewBox','0 0 '+W+' '+H).attr('width',W).attr('height',H).attr('class','spk').attr('aria-hidden','true');if(B)s.append('path').attr('d',l(B)).attr('class','sk-b');s.append('path').attr('d',l(q.a)).attr('class','sk-a');q.a.forEach((v,j)=>s.append('circle').attr('cx',x(j)).attr('cy',lo===hi?H/2:y(v)).attr('r',2.6).attr('class','sk-ad').style('opacity',1));return s.node()};

/* heart rate at one pace: both stretches share one slope (beats per second of pace), so the gap is the same at any pace they both ran */
rt.atPace=(S,kd)=>{const X=rt.isX(kd),st=X?.5:15,P=R=>X?(dash.data('extra').data||[]).filter(r=>r.kind===kd&&!r.hilly&&rt.inR(r.date,R)&&r.km>0&&r.min>0&&r.hr>0).map(r=>({date:r.date,start:r.start,x:Math.round(r.km/r.min*600)/10,y:r.hr,t:null})):(dash.data('runs').data||[]).filter(r=>rt.inR(r.date,R)&&!rt.hilly('own',r)).map(r=>({date:r.date,start:r.start,x:+r.pace_s_per_km,y:+r.avg_hr_bpm,t:r.temp_c===''||r.temp_c==null?null:+r.temp_c})).filter(r=>r.x>0&&r.x<480&&r.y>0),A=P(S.a),B=P(S.b);if(A.length<5||B.length<5)return {few:true,A,B};
 const m=(L,k)=>d3.mean(L,r=>r[k]),ax=m(A,'x'),ay=m(A,'y'),bx=m(B,'x'),by=m(B,'y'),sxx=d3.sum(A,r=>(r.x-ax)**2)+d3.sum(B,r=>(r.x-bx)**2),sxy=d3.sum(A,r=>(r.x-ax)*(r.y-ay))+d3.sum(B,r=>(r.x-bx)*(r.y-by));if(!(sxx>0))return {few:true,A,B};
 const k=sxy/sxx,n=A.length+B.length,rss=d3.sum(A,r=>(r.y-ay-k*(r.x-ax))**2)+d3.sum(B,r=>(r.y-by-k*(r.x-bx))**2),s2=rss/(n-3),se=Math.sqrt(s2*(1/A.length+1/B.length+(ax-bx)**2/sxx)),kse=Math.sqrt(s2/sxx),p=Math.round(rt.med(A.concat(B).map(r=>r.x))/st)*st,ha=ay+k*(p-ax),hb=by+k*(p-bx);
 /* the pace has to be one both stretches really ran */
 const lo=Math.max(d3.min(A,r=>r.x),d3.min(B,r=>r.x)),hi=Math.min(d3.max(A,r=>r.x),d3.max(B,r=>r.x));if(p<lo||p>hi)return {few:true,A,B};
 return {A,B,k,p,ha,hb,ax,ay,bx,by,z:se>0?Math.abs(ha-hb)/se:0,kz:kse>0?Math.abs(k)/kse:0}};
rt.atPaceSay=(S,kd)=>{const X=rt.isX(kd),F=rt.def(kd||'run'),r=rt.atPace(S,kd),cap=t=>t[0].toUpperCase()+t.slice(1);if(r.few)return S.block?'Heart rate at one '+(X?'speed':'pace')+' needs 5 '+F.many+' with usable heart rate in each: '+S.na+' has '+r.A.length+', '+S.nb+' has '+r.B.length+'.':'';
 const T=L=>{const t=L.filter(q=>q.t!=null).map(q=>q.t);return t.length>=3?String(Math.round(rt.med(t))).replace('-','−')+' °C':null},ta=T(r.A),tb=T(r.B);
 return 'At '+(X?r.p.toFixed(1)+' km/h':rt.pace(r.p)+' /km')+' your heart averaged '+Math.round(r.ha)+' in '+S.na+' ('+r.A.length+' '+F.many+') and '+Math.round(r.hb)+' in '+S.nb+' ('+r.B.length+'), '+(r.z<1?'no more apart than your '+F.many+' differ anyway':r.z<2?'a little further apart than your '+F.many+' differ anyway':'clearly further apart than your '+F.many+' differ anyway')+'.'+(X?(r.k>0&&r.kz>=2?' One km/h faster costs about '+Math.round(r.k)+' beats a minute.':''):r.k<0&&r.kz>=2?' Thirty seconds a kilometre faster costs about '+Math.round(-r.k*30)+' beats a minute.':'')+(ta&&tb?' The middle run was at '+ta+' and '+tb+'; that is not allowed for.':'')};
rt.atPacePic=(S,W,H,kd)=>{const X=rt.isX(kd),r=rt.atPace(S,kd);if(r.few)return null;const all=r.A.concat(r.B),m={l:44,r:12,t:12,b:30},xe=d3.extent(all,q=>q.x),ye=d3.extent(all,q=>q.y),x=d3.scaleLinear().domain(X?[xe[0]-.2,xe[1]+.2]:[xe[1]+6,xe[0]-6]).range([m.l,W-m.r]),y=d3.scaleLinear().domain([ye[0]-2,ye[1]+2]).range([H-m.b,m.t]),s=d3.create('svg').attr('viewBox','0 0 '+W+' '+H).attr('width',W).attr('height',H).attr('role','img').attr('aria-label',rt.atPaceSay(S,kd));
 y.ticks(4).forEach(v=>s.append('text').attr('x',m.l-8).attr('y',y(v)+4).attr('text-anchor','end').attr('class','tr-ax').text(v));(X?x.ticks(6):d3.range(Math.ceil(xe[0]/30)*30,xe[1],30)).forEach(v=>s.append('text').attr('x',x(v)).attr('y',H-8).attr('text-anchor','middle').attr('class','tr-ax').text(X?v:rt.pace(v)));
 [[r.B,r.bx,r.by,'vs-then','sk-b'],[r.A,r.ax,r.ay,'vs-now','sk-a']].forEach(([L,mx,my,c,l])=>{s.append('g').selectAll('circle').data(L).join('circle').attr('cx',q=>x(q.x)).attr('cy',q=>y(q.y)).attr('r',5.5).attr('class',c).style('opacity',.8);const e=d3.extent(L,q=>q.x);s.append('path').attr('d','M'+x(e[0])+' '+y(my+r.k*(e[0]-mx))+'L'+x(e[1])+' '+y(my+r.k*(e[1]-mx))).attr('class',l)});
 s.append('line').attr('x1',x(r.p)).attr('x2',x(r.p)).attr('y1',m.t).attr('y2',H-m.b).style('stroke','var(--color-fg-muted)').style('stroke-dasharray','2 5');return s};

/* ---------- a block as a tree trunk: one ring a week, thicker where that weekday carried more running ---------- */
rt.ringData=b=>{const w0=(new Date(b.from+'T00:00:00Z').getUTCDay()+6)%7,e=rt.bend(b),R={from:b.from,to:e},K=112,N=Math.ceil((rt.span(b.from,e)+w0)/7),wk=d3.range(N).map(i=>({t:Array(7).fill(0),q:[],all:[],from:i?rt.day(b.from,i*7-w0):b.from,to:[rt.day(b.from,i*7-w0+6),e].sort()[0]})),T=dash.data('tapestry').data||[],at=d=>rt.span(b.from,d)-1+w0;
 const Q=dash.data('swimRank').data||[],ks=new Set(rt.kinds()),cnt={};
 (dash.data('allSessions').data||[]).filter(r=>rt.inR(r.date,R)&&ks.has(r.kind)).forEach(r=>{const i=at(r.date),w=wk[Math.floor(i/7)];cnt[r.kind]=(cnt[r.kind]||0)+1;w.t[i%7]+=rt.mins(r);w.all.push([i%7,r]);const t=r.kind==='run'?(T.find(q=>rt.same(q,r))||{}).pEff:r.kind==='swim'?(Q.find(q=>rt.same(q,r))||{}).pSwolf:(rt.xRow(r)||{}).pEff;if(t!=null)w.q.push(t)});
 const top=Object.keys(cnt).sort((a,b)=>cnt[b]-cnt[a])[0];
 let p=Array(K).fill(7);wk.forEach(w=>{w.in=p;p=p.map((v,k)=>{let a=1.4;for(let j=0;j<7;j++){let t=Math.abs(k/K-(j+.5)/7);t=Math.min(t,1-t)*7;a+=w.t[j]*Math.exp(-t*t/.9)*.07}return v+a});w.out=p;w.r=w.q.length?d3.mean(w.q):null});return {wk,K,max:d3.max(p),top,kinds:Object.keys(cnt).sort((a,b)=>cnt[b]-cnt[a])}};
rt.ringPic=(b,pick)=>{const D=rt.ringData(b),C=165,k=138/D.max,at=(r,i)=>{const a=i/D.K*2*Math.PI;return [C+Math.sin(a)*r*k,C-Math.cos(a)*r*k]},s=d3.create('svg').attr('viewBox',pick?'0 0 330 330':'24 24 282 282').attr('class','rg-pic').attr('role',pick?'group':'img').attr('aria-label',b.name+' as rings, one a week. Hours a week: '+D.wk.map(w=>Math.round(d3.sum(w.t)/6)/10).join(', ')),loop=d3.line().curve(d3.curveCardinalClosed);
 D.wk.map((w,i)=>[w,i]).reverse().forEach(([w,i])=>{const p=s.append('path').attr('d',loop(w.out.map(at))).attr('class','rg-w'+(pick&&pick.i===i?' on':'')).style('fill',w.r==null?'#7f8fb0':rt.rank(w.r));p.append('title').text('Week '+(i+1)+', '+rt.md(w.from)+': '+rt.hrs(d3.sum(w.t)));if(pick)p.attr('tabindex',0).attr('role','button').attr('aria-label','Week '+(i+1)+' of '+D.wk.length).on('click',()=>pick.set(i)).on('keydown',ev=>{if(ev.key==='Enter'||ev.key===' '){ev.preventDefault();pick.set(i)}})});
 s.append('circle').attr('cx',C).attr('cy',C).attr('r',7*k).attr('class','rg-0');
 D.wk.forEach(w=>w.all.filter(q=>q[1].kind!==D.top).forEach(([j,z])=>{const i=Math.round((j+.5)/7*D.K)%D.K,q=at((w.in[i]+w.out[i])/2,i);s.append('circle').attr('cx',q[0]).attr('cy',q[1]).attr('r',pick?3.4:2.8).attr('class','rg-sw').style('stroke',rt.dots(z.kind))}));
 if(pick)'MTWTFSS'.split('').forEach((t,j)=>{const a=(j+.5)/7*2*Math.PI;s.append('text').attr('x',C+Math.sin(a)*154).attr('y',C+4-Math.cos(a)*154).attr('text-anchor','middle').attr('class','tr-ax').text(t)});return {node:s.node(),wk:D.wk,max:D.max,top:D.top,kinds:D.kinds}};
/* small on the card, wider for more distance; tap to open it, then tap a ring for its week */
rt.ringBox=(b,max)=>{const box=mk('div','rg-box');let big=false,at=null;const go=()=>{box.replaceChildren();box.classList.toggle('rg-full',big);if(!big){const o=mk('button','rg-open');o.type='button';o.setAttribute('aria-label','Open the rings of '+b.name);const P=rt.ringPic(b);P.node.style.width=Math.round(100*Math.max(.3,Math.sqrt(P.max/max)))+'%';o.append(P.node);o.onclick=()=>{big=true;go()};box.append(o);return}
  const P=rt.ringPic(b,{i:at,set:i=>{at=at===i?null:i;go()}}),side=mk('div','rg-side'),x=mk('button','lnk','Smaller');x.type='button';x.onclick=()=>{big=false;at=null;go()};
  if(at==null)side.append(mk('p','','One ring is one week, from the middle out, Monday first and clockwise. It is thicker towards the days that carried the training time. Tap a ring for its week.'),mk('p','note','Colour is how the week’s sessions ranked among similar ones; grey has nothing to rank. '+(P.top?'Ring thickness counts every main activity by time. ':'')+(P.kinds.length>1?'Circles mark days with another activity than '+rt.def(P.top).many+'. ':'')+'Outer rings look bigger than inner ones of the same time.'),(()=>{const l=mk('p','rg-key');P.kinds.filter(k=>k!==P.top).forEach(k=>{const i=mk('i');i.style.borderColor=rt.dots(k);l.append(i,rt.def(k).Many)});return l})());
  else{const w=P.wk[at],N=(dash.data('nights').data||[]).filter(n=>n.date>=w.from&&n.date<=w.to&&+n.sleep_hr>0).map(n=>+n.sleep_hr),L=w.all.map(q=>q[1]).sort((x,y)=>x.date+x.start<y.date+y.start?-1:1);side.append(mk('b','','Week '+(at+1)+' of '+P.wk.length+', '+rt.md(w.from)+' to '+rt.md(w.to)),mk('p','',rt.hrs(d3.sum(w.t))+' of training'+(N.length?', sleep heart rate '+Math.round(rt.med(N))+' bpm in the middle':'')+'.'));
   L.forEach(r=>{const q=mk('button','lnk rg-s1',rt.md(r.date)+' · '+(r.kind==='swim'?'swim, '+Math.round(r.km*1000)+' m'+(r.swolf?', SWOLF '+r.swolf:''):rt.def(r.kind).one+', '+(r.km>0?r.km+' km':rt.dur(rt.mins(r)))+(r.hr?', HR '+r.hr:'')));q.type='button';q.onclick=()=>rt.openSession(r);side.append(q)});if(!L.length)side.append(mk('p','note','No sessions.'))}
  side.append(x);box.append(P.node,side)};go();return box};
/* ---------- training blocks: where you are, against last time, and the archive ---------- */
rt.TYPES={build:'Build',maintain:'Maintain',recovery:'Recovery',injury:'Injury or illness',returning:'Returning',unstructured:'Unstructured'};
/* what each kind of block is read by, first things first */
rt.LEAD={build:['Run distance','Power','Watts per beat','Run finish','Swim distance','SWOLF'],maintain:['Run evenness','Week to week','Power','Watts per beat','Run distance','Swim distance','SWOLF'],recovery:['Sleep heart rate','HRV','Run distance','Swim distance'],injury:['Sleep heart rate','HRV','Swim distance','Run distance'],returning:['Run distance','Power','Watts per beat','Run finish','Swim distance','SWOLF']};
rt.day=(d,n)=>new Date(Date.parse(d+'T00:00:00Z')+n*864e5).toISOString().slice(0,10);
rt.span=(a,b)=>Math.round((Date.parse(b)-Date.parse(a))/864e5)+1;
rt.dates=(a,b)=>{const y=a.slice(0,4)!==b.slice(0,4)||b.slice(0,4)!==CFG.asof.slice(0,4);return rt.md(a)+(a.slice(0,4)!==b.slice(0,4)?' '+a.slice(0,4):'')+' to '+rt.md(b)+(y?' '+b.slice(0,4):'')};
rt.bend=b=>b.to&&b.to<rt.sum().asof?b.to:rt.sum().asof;
rt.ended=b=>!!b.to&&b.to<rt.sum().asof;
/* the block on screen: the one picked in the time menu, else the one you are in now */
rt.block=()=>{const p=CFG.blocks.find(b=>b.id===rt.win);if(p)return p;const a=rt.sum().asof;return CFG.blocks.filter(b=>b.from<=a&&!rt.ended(b)).pop()||null};
/* last time: the latest earlier block of the same kind. A return looks at the level before the injury first. */
rt.lastOf=b=>{const E=CFG.blocks.filter(x=>x.from<b.from),same=E.filter(x=>x.type===b.type).pop()||null;if(b.type==='unstructured')return null;
 if(b.type==='returning'){const inj=E.filter(x=>x.type==='injury').pop(),lv=E.filter(x=>(!inj||x.from<inj.from)&&['build','maintain'].includes(x.type)).pop();return lv||same}return same};
rt.vsRead=()=>{try{return JSON.parse(localStorage.getItem('compound-vs')||'{}')||{}}catch(e){return {}}};
rt.vsPick=(b,k,m)=>{const o=rt.vsRead();o[b.key]=Object.assign({},o[b.key],k!==undefined?{k}:{},m!==undefined?{m}:{});try{localStorage.setItem('compound-vs',JSON.stringify(o))}catch(e){}};
rt.vs=()=>{const cur=rt.block();if(!cur)return null;const s=rt.vsRead()[cur.key]||{},prev=s.k==='none'?null:(s.k&&CFG.blocks.find(b=>b.key===s.k&&b!==cur))||rt.lastOf(cur);if(!prev)return null;
 const ce=rt.bend(cur),pe=rt.bend(prev),cn=rt.span(cur.from,ce),pn=rt.span(prev.from,pe),mode=s.m||(cur.type==='returning'&&prev.type!=='returning'?'level':rt.ended(cur)?'whole':'day'),n=Math.min(cn,pn);
 const A=mode==='level'?{from:cn>28?rt.day(ce,-27):cur.from,to:ce}:mode==='whole'?{from:cur.from,to:ce}:{from:cur.from,to:rt.day(cur.from,n-1)},B=mode==='day'?{from:prev.from,to:rt.day(prev.from,n-1)}:{from:prev.from,to:pe};
 return {cur,prev,mode,n,A,B,shift:Math.round((Date.parse(cur.from)-Date.parse(prev.from))/864e5)}};
rt.inR=(d,R)=>d>=R.from&&d<=R.to;
rt.distRows=o=>o.name==='Run distance'?dash.data('runs').data.map(r=>[r.date,+r.distance_km||0]):o.name==='Swim distance'?dash.data('swims').data.map(r=>[r.date,(+r.distance_m||0)/1000]):rt.exRows().filter(r=>r.slug===o.sport).map(r=>[r.date,/km/.test(o.unit)?r.km||0:r.min||0]);
/* one measure over two stretches. Runs are matched by distance; distance itself is given per week and never judged. */
rt.vsRow=(o,V,cls)=>{const A=V.A,B=V.B,out={o,unit:o.unit};
 /* another activity's speed is compared like a run's: among sessions of one length, the one both stretches have most of */
 if(o.x&&!o.one){const C={};(dash.data('extra').data||[]).forEach(r=>{if(r.kind!==o.sport||r.hilly||r[o.x]==null)return;const c=C[r.like]=C[r.like]||{p:[],a:0,b:0};c.p.push({date:r.date,start:r.start,v:r[o.x]});if(rt.inR(r.date,A))c.a++;if(rt.inR(r.date,B))c.b++});
  const k=Object.keys(C).filter(q=>C[q].a+C[q].b).sort((x,y)=>Math.min(C[y].a,C[y].b)-Math.min(C[x].a,C[x].b)||C[y].a-C[x].a)[0];if(!k)return null;out.note=rt.likeName(o.sport,k);o=out.o=Object.assign({},o,{pts:C[k].p,one:true})}
 if(o.size){const rows=rt.distRows(o);
  const f=R=>{const X=rows.filter(r=>rt.inR(r[0],R));return [d3.sum(X,r=>r[1])/(rt.span(R.from,R.to)/7),X.length]};const [a,na]=f(A),[b,nb]=f(B);if(!na&&!nb)return null;Object.assign(out,{a,b,na,nb,per:' a week',judge:false,say:b>0?(Math.abs(a/b-1)<.1?'About the same':a>b?'More':'Less'):'More'});return out}
 let pts=o.pts,pa,pb;
 if(o.runs){const F=dash.data('five').data||[],val=r=>o.name==='Power'?r.power||null:r.power&&r.hr?r.power/r.hr:null,C={};F.forEach(r=>{const v=val(r);if(v==null)return;const c=C[r.cls]=C[r.cls]||[[],[]];if(rt.inR(r.date,A))c[0].push(v);if(rt.inR(r.date,B))c[1].push(v)});
  const best=cls?(C[cls]?cls:null):Object.keys(C).sort((x,y)=>Math.min(C[y][0].length,C[y][1].length)-Math.min(C[x][0].length,C[x][1].length)||C[y][0].length-C[x][0].length)[0];if(!best)return null;[pa,pb]=C[best];out.note=best}
 else{pa=pts.filter(p=>rt.inR(p.date,A)).map(p=>p.v);pb=pts.filter(p=>rt.inR(p.date,B)).map(p=>p.v)}
 if(!pa.length&&!pb.length)return null;
 Object.assign(out,{a:rt.med(pa),b:rt.med(pb),na:pa.length,nb:pb.length,few:pa.length<3||pb.length<3});if(!out.few){const w=(o.words||['better','worse']).map(x=>x.toLowerCase()),up=pa.filter(v=>(v-out.b)*o.up>0).length,dn=pa.filter(v=>(v-out.b)*o.up<0).length;out.txt=(up>=dn?up:dn)+' of '+pa.length+' '+w[up>=dn?0:1]}
 if(out.few)out.say='Too few yet';else{const z=rt.shift(pa,pb),w=o.words||['Better','Worse'],good=z&&z.d*o.up>0;out.z=z?z.z:0;out.judge=!!z&&z.z>=1;out.say=!z||z.z<1?'About the same':(z.z<2?'Probably ':'')+(z.z<2?w[good?0:1].toLowerCase():w[good?0:1])}
 return out};
rt.vsMeasures=()=>{const T=rt.trendRows();if(!T)return [];const G=dash.data('inner').data||[],ev=G.filter(r=>r.kind==='run'&&!r.hilly&&r.spread!=null).map(r=>({date:r.date,v:r.spread})),L=T.rows.slice();
 if(ev.length>2)L.push({sport:'run',grp:'Running',name:'Run evenness',pts:ev,up:-1,dp:0,unit:' W',words:['Steadier','More uneven'],hint:'width of the middle 80%'});
 rt.exTypes().map(rt.exSlug).forEach(k=>{const F=rt.def(k),E=G.filter(r=>r.kind===k&&!r.hilly&&r.spread!=null).map(r=>({date:r.date,v:r.spread}));if(F.score&&E.length>2)L.push({sport:k,grp:F.type,name:F.even,pts:E,up:-1,dp:F.odp,unit:F.unit,words:['Steadier','More uneven'],hint:'width of the middle 80%',lead:'Run evenness'})});return L};
/* what a measure counts as when a block type leads with it: a walker's speed stands where a runner's power does */
rt.asLead=o=>o.lead&&(!rt.on('run')||!(dash.data('runs').data||[]).length||rt.sport===o.sport)?o.lead:o.name;
rt.vsRows=V=>{const lead=rt.LEAD[V.cur.type]||rt.LEAD.build,L=rt.vsMeasures().filter(o=>rt.shows(o.sport)||!o.sport).map(o=>rt.vsRow(o,V)).filter(Boolean);
 /* how alike the weeks were: the middle half of weekly distance, as a share of the middle week */
 if(V.cur.type==='maintain'&&rt.shows('run')){const wk=R=>{const n=Math.floor(rt.span(R.from,R.to)/7),w=d3.range(n).map(i=>{const a=rt.day(R.from,i*7),b=rt.day(a,6);return d3.sum(dash.data('runs').data.filter(r=>r.date>=a&&r.date<=b),r=>+r.distance_km||0)}),m=rt.med(w);return n>=4&&m?[rt.iqr(w)/m*100,n]:[null,n]},[a,na]=wk(V.A),[b,nb]=wk(V.B);
  if(a!=null||b!=null)L.push({o:{name:'Week to week',dp:0,unit:'%',sport:'run',hint:'spread of weekly distance'},a,b,na,nb,few:a==null||b==null,say:a==null||b==null?'Too few yet':Math.abs(a-b)<8?'About the same':a<b?'Evener':'More varied',noGraph:true,weeks:true})}
 const at=n=>{const i=lead.indexOf(n);return i<0?99:i};return L.map((r,i)=>[r,i]).sort((x,y)=>at(rt.asLead(x[0].o))-at(rt.asLead(y[0].o))||x[1]-y[1]).map(x=>x[0])};
rt.vv=(r,v)=>v==null?'–':rt.tv(r.o,v)+(r.per||'');
/* both blocks on one axis, counted in days from their own start */
rt.vsPic=(r,V,W,H)=>{const o=r.o,D=d=>Date.parse(d+'T00:00:00Z')/864e5,five=dash.data('five').data||[],pts=o.runs?five.filter(x=>x.cls===r.note&&x.power&&(o.name==='Power'||x.hr)).map(x=>({date:x.date,v:o.name==='Power'?x.power:x.power/x.hr})):o.pts.concat(o.part||[]),ce=rt.bend(V.cur),pe=rt.bend(V.prev);
 const wks=(b,e,now)=>{const R=rt.distRows(o),n=rt.span(b.from,e);return d3.range(Math.ceil(n/7)).map(i=>{const a=rt.day(b.from,i*7),z=rt.day(a,6);return {d:i*7+4,v:d3.sum(R.filter(q=>q[0]>=a&&q[0]<=z&&q[0]<=e),q=>q[1]),date:a,now,wk:i+1,part:z>e}})},P=[[V.prev,pe,0],[V.cur,ce,1]].map(([b,e,now])=>o.size?wks(b,e,now):pts.filter(p=>p.date>=b.from&&p.date<=e).map(p=>({d:Math.max(1,D(p.date)-D(b.from)+1),v:p.v,date:p.date,now}))),all=P[0].concat(P[1]),m={l:52,r:14,t:16,b:30};
 const svg=d3.create('svg').attr('viewBox','0 0 '+W+' '+H).attr('width',W).attr('height',H).attr('role','img').attr('aria-label',o.name+' by day of the block, '+V.cur.name+' and '+V.prev.name);if(!all.length)return svg;
 const lo=d3.min(all,p=>p.v),hi=d3.max(all,p=>p.v),pad=(hi-lo)*.08||1,x=d3.scaleLinear().domain([1,Math.max(8,d3.max(all,p=>p.d))]).range([m.l+8,W-m.r-6]),y=d3.scaleLinear().domain(o.up>0||o.size?[lo-pad,hi+pad]:[hi+pad,lo-pad]).range([H-m.b,m.t]);
 y.ticks(4).forEach(v=>svg.append('text').attr('x',m.l-8).attr('y',y(v)+4).attr('text-anchor','end').attr('class','tr-ax').text(v.toFixed(hi-lo<4&&o.dp?o.dp:0)));
 x.ticks(Math.min(8,Math.floor(W/110))).filter(v=>v>=1&&Number.isInteger(v)).forEach(v=>{svg.append('line').attr('x1',x(v)).attr('x2',x(v)).attr('y1',m.t).attr('y2',H-m.b).style('stroke','var(--cds-chart-grid)');svg.append('text').attr('x',x(v)).attr('y',H-8).attr('text-anchor','middle').attr('class','tr-ax').text('day '+v)});
 svg.selectAll('circle').data(all).join('circle').attr('cx',p=>x(p.d)).attr('cy',p=>y(p.v)).attr('r',p=>o.night?(p.now?4:3.5):(p.now?7:6)).attr('class',p=>p.now?'vs-now':'vs-then').style('opacity',p=>p.part?.45:null);
 return svg};
rt.vsPanel=(box,V)=>{rt._re.vs=()=>{const N=rt.vs();if(box.isConnected&&N)rt.vsPanel(box,N)};const R=rt.vsRows(V),ret=V.mode==='level',per=X=>rt.dates(X.from,X.to),bar=mk('div','tr-bar');
 bar.append(rt.menu('Compare',[['day','Day for day, first '+V.n+' days'],['level','Last 4 weeks against all of it'],['whole','Whole block against whole block']],V.mode,v=>{rt.vsPick(V.cur,undefined,v);rt.again('here','sessions')}));
 const t=mk('div','vs-t'),hd=mk('div','vs-r hd');hd.append(mk('span'),mk('span','',V.cur.name),mk('span','',V.prev.name),mk('span'));hd.children[1].append(mk('small','',per(V.A)));hd.children[2].append(mk('small','',per(V.B)));t.append(hd);
 const lead=rt.LEAD[V.cur.type]||rt.LEAD.build,many=R.length>lead.length+1,seen=many&&!rt._vsAll?R.filter(r=>lead.includes(rt.asLead(r.o))||r.o.name==='Week to week'||rt._vsOpen===r.o.name):R;
 seen.forEach(r=>{const on=rt._vsOpen===r.o.name,row=mk('div','vs-r'),nm=mk(r.noGraph?'span':'button','vs-n',r.o.name),cnt=n=>r.weeks?n+' weeks':r.o.night?n+' nights':n+(n===1?' session':' sessions'),val=(v,n)=>{const s=mk('span','vs-v',rt.vv(r,v));s.append(mk('small','',cnt(n)));return s};
  if(r.note||r.o.hint)nm.append(mk('small','',r.note?(/km/.test(r.note)?r.note:r.note+' km')+(r.o.x?'':' runs'):r.o.hint));
  const say=ret&&!r.few&&r.b>0&&(r.o.size||r.o.runs)?Math.round(r.a/r.b*100)+'% of it':r.txt||r.say;row.append(nm,val(r.a,r.na),val(r.b,r.nb),mk('span','vs-s'+(r.few||r.say==='About the same'?' same':''),say+(ret&&!r.few&&r.o.runs&&r.txt?', '+r.txt:'')));if(!r.noGraph){const pc=rt.spark(r.o.runs&&r.note?Object.assign({},r.o,{pts:(dash.data('five').data||[]).filter(x=>x.cls===r.note&&x.power&&(r.o.name==='Power'||x.hr)).map(x=>({date:x.date,v:r.o.name==='Power'?x.power:x.power/x.hr}))}):r.o,rt.stretches(V),150,40);if(pc)row.lastChild.append(pc)}t.append(row);
  if(!r.noGraph){nm.type='button';nm.setAttribute('aria-expanded',on);nm.onclick=()=>{rt._vsOpen=on?null:r.o.name;rt.again('vs')}}
  if(on){const f=mk('div','tr-full'),pic=mk('div','chart'),svg=rt.vsPic(r,V,Math.max(300,box.clientWidth),rt.phone()?280:340),tip=rt.tip(pic);pic.prepend(svg.node());svg.selectAll('circle').on('mousemove',(ev,p)=>tip.show(ev,(p.now?V.cur.name:V.prev.name)+(p.wk?', week '+p.wk+(p.part?' so far':'')+' (from ':', day '+p.d+' (')+rt.md(p.date)+'): '+rt.tv(r.o,p.v))).on('mouseleave',tip.hide);
   const k=mk('p','vs-k');const s1=mk('span'),s2=mk('span');s1.append(mk('i','now'),V.cur.name);s2.append(mk('i','then'),V.prev.name);k.append(s1,s2,mk('span','','Each from its own day 1.'+(r.o.size?' One dot is seven days, paler if not over.':'')+(r.o.up<0&&!r.o.size?' Better is higher.':'')));f.append(pic,k);t.append(f)}});
 const more=mk('button','lnk',rt._vsAll?'Fewer':'Show all '+R.length);more.type='button';more.hidden=!many;more.onclick=()=>{rt._vsAll=!rt._vsAll;rt.again('vs')};
 /* one sentence for every activity with a speed; the others only when there is enough to say */
 const hp=mk('div','vs-hp');rt.kinds().filter(k=>k!=='swim'&&rt.shows(k)).forEach(kd=>{const S=rt.stretches(V),q=rt.atPace(S,kd),F=rt.def(kd),X=F.x;if(q.few&&X&&rt.sport!==kd)return;hp.append(mk('p','',(X?F.Many+'. ':'')+rt.atPaceSay(S,kd)));if(q.few)return;
  const on=rt._hp===kd,o=mk('button','lnk',(on?'Hide the ':'Show the ')+F.many);o.type='button';o.setAttribute('aria-expanded',on);o.onclick=()=>{rt._hp=on?null:kd;rt.again('vs')};hp.append(o);
  if(on){const f=mk('div','chart'),g=rt.atPacePic(S,Math.max(300,box.clientWidth),rt.phone()?280:340,kd);f.append(g.node());const t2=rt.tip(f);g.selectAll('circle').on('mousemove',(ev,d)=>t2.show(ev,rt.md(d.date)+': '+(X?d.x+' km/h':rt.pace(d.x)+' /km')+' at '+d.y+' bpm'+(d.t!=null?', '+String(d.t).replace('-','−')+' °C':''))).on('mouseleave',t2.hide);hp.append(f)}});
 box.replaceChildren(bar,t,more,hp,mk('p','note',(V.cur.type==='recovery'||V.cur.type==='injury'||V.cur.type==='returning'?'More distance sooner is not better in itself. ':'')+'“4 of 5 better” means 4 of the 5 in '+V.cur.name+' beat the middle one of '+V.prev.name+'. '+(rt.shows('run')&&rt.kinds().includes('run')?'Runs':'Sessions')+' are compared at one distance, the one both stretches have most of. Tap a name to see both, day by day. The small shapes run from each block’s own day 1.'))};
dash.draw('here',el=>{const s=rt.sum();el.replaceChildren();const h2=document.getElementById('latest');if(h2)h2.textContent='Latest';if(!s||!CFG.blocks.length)return;const b=rt.block(),past=!!b&&rt.win===b.id&&rt.ended(b);if(!b&&!CFG.blocks.length)return;
 const top=mk('div','here-t');
 if(b){const n=rt.span(b.from,rt.bend(b)),t=mk('p','here-n'),V=rt.vs();if(past&&h2)h2.textContent='Last sessions of '+b.name;
  t.append(mk('b','',b.name),'. '+rt.TYPES[b.type]+(past?', '+rt.dates(b.from,b.to)+', '+n+' days':', day '+n)+(b.goal&&!past&&b.goal>=s.asof?', goal '+rt.md(b.goal)+' in '+(rt.span(s.asof,b.goal)-1)+' days':'')+(b.why?'. '+b.why.replace(/[.\s]+$/,''):'')+'.');top.append(t);
  const act=mk('div','here-a'),others=CFG.blocks.filter(x=>x!==b).reverse();
  if(past){const back=mk('button','lnk','Back to now');back.type='button';back.onclick=()=>rt.go('w12');act.append(back)}
  if(others.length){act.append(rt.menu('Against',[['none','Against nothing']].concat(others.map(x=>[x.key,'Against '+x.name])),V?V.prev.key:'none',v=>{rt.vsPick(b,v,null);rt.again('here','sessions')}));
   if(V){const o=mk('button','lnk',rt._vs?'Hide comparison':'How it compares');o.type='button';o.setAttribute('aria-expanded',!!rt._vs);o.onclick=()=>{rt._vs=!rt._vs;rt.again('here')};act.append(o)}}
  top.append(act);el.append(top);if(!V&&others.length&&!(rt.vsRead()[b.key]||{}).k)el.append(mk('p','note','No earlier '+rt.TYPES[b.type].toLowerCase()+' block to compare with yet. Pick another above, or add one in Settings.'));
  if(V&&rt._vs){const box=mk('div','vs');el.append(box);rt.vsPanel(box,V)}}
 /* one nudge, once: the last block that ended without being archived */
 if(!past){const e=CFG.blocks.filter(x=>rt.ended(x)).pop();let no='';try{no=localStorage.getItem('compound-arch-no')||''}catch(x){}
  if(e&&!e.arch&&no!==e.key&&rt.span(e.to,s.asof)<=60){const p=mk('p','here-q',e.name+' ended '+rt.md(e.to)+' and isn’t archived yet. '),y=mk('button','lnk','Archive it'),n=mk('button','lnk','Not now');y.type=n.type='button';y.onclick=()=>rt.archive(e.key);n.onclick=()=>{try{localStorage.setItem('compound-arch-no',e.key)}catch(x){}rt.again('here')};p.append(y,n);el.append(p)}}});
rt.go=w=>{rt.win=w;rt._ses=null;rt._gem=null;rt.again()};

/* the archive: every block, its saved summary, and the way back into it */
rt.blockSum=b=>{const R={from:b.from,to:rt.bend(b)},days=rt.span(R.from,R.to),runs=dash.data('runs').data.filter(r=>rt.inR(r.date,R)),sw=dash.data('swims').data.filter(r=>rt.inR(r.date,R)),km=d3.sum(runs,r=>+r.distance_km||0),m=d3.sum(sw,r=>+r.distance_m||0),r1=v=>Math.round(v*10)/10;
 const e=days>=42?14:Math.max(4,Math.floor(days/3)),V={A:{from:rt.day(R.to,1-e),to:R.to},B:{from:R.from,to:rt.day(R.from,e-1)}},sp=rt.sport;rt.sport='both';const rows=days>=12?rt.vsMeasures().map(o=>rt.vsRow(o,V)).filter(r=>r&&!r.few&&r.a!=null&&r.b!=null&&(!r.o.size||r.a||r.b)).map(r=>({n:r.o.name,s:rt.vv(r,r.b),e:rt.vv(r,r.a),c:r.note||''})):[];rt.sport=sp;
 const best=[],long=runs.slice().sort((x,y)=>+y.distance_km-+x.distance_km)[0];if(long)best.push('Longest run '+long.distance_km+' km, '+rt.md(long.date));
 const T=(dash.data('tapestry').data||[]).filter(r=>rt.inR(r.date,R)&&r.pEff!=null).sort((x,y)=>y.pEff-x.pEff)[0];if(T)best.push('Best watts per beat '+(T.power/T.hr).toFixed(2)+' over '+T.km+' km, '+rt.md(T.date));
 const S=sw.filter(r=>+r.avg_swolf>0&&+r.distance_m>=900).sort((x,y)=>+x.avg_swolf-+y.avg_swolf)[0];if(S)best.push('Best SWOLF '+S.avg_swolf+', '+rt.md(S.date));
 const more=rt.exTypes().map(t=>{const k=rt.exSlug(t),X=(dash.data('extra').data||[]).filter(r=>r.kind===k&&rt.inR(r.date,R)),q=d3.sum(X,r=>r.km||0),F=rt.def(k);if(!X.length)return null;const w=X.filter(r=>r.pEff!=null).sort((a,b)=>b.pEff-a.pEff)[0];if(w)best.push('Best '+F.one+' '+w.eff.toFixed(2)+' '+F.effS.toLowerCase()+(w.km?' over '+w.km+' km':'')+', '+rt.md(w.date));return {n:X.length,name:X.length===1?F.one:F.many,q:/distance$/.test(F.dist)?r1(q)+' km':rt.hrs(d3.sum(X,r=>r.min||0))}}).filter(Boolean);
 return {more,days,runs:runs.length,km:r1(km),swims:sw.length,skm:r1(m/1000),e,rows,best}};
rt.arrow=(a,b)=>{const u=(b.match(/[a-zµ%][a-z\/ %]*$/)||[''])[0];return (u&&a.endsWith(u)?a.slice(0,-u.length).trim():a)+' → '+b};
rt.gaps=()=>{const s=rt.sum().asof,all=(dash.data('allSessions').data||[]).map(r=>r.date).sort()[0],out=[];let at=all;CFG.blocks.forEach(b=>{if(at&&rt.span(at,b.from)-1>=14)out.push({gap:true,from:at,to:rt.day(b.from,-1)});at=b.to?rt.day(b.to,1):rt.day(s,1)});if(at&&at<=s&&rt.span(at,s)>=14)out.push({gap:true,from:at,to:s});return out};
rt.saveBlock=(b,patch)=>{Object.assign(b,patch);if(!window.COMPOUND_MINE)return true;const now=CompoundSettings.read()||Compound.settings||{},c=x=>JSON.parse(JSON.stringify(x)),after=c(now),t=(after.blocks||[]).find(x=>CompoundSync.blockId(x)===b.key);if(!t)return false;Object.assign(t,patch);const o=CompoundSync.stampSettings(now,c(now),after,Date.now());if(!CompoundSettings.write(o))return false;Compound.settings=o;if(o.copyOnSave)CompoundSettings.fileOut(o);return true};
rt.archive=key=>{const old=document.querySelector('dialog.ar');if(old)old.remove();const d=mk('dialog','mo-dlg ar'),list=mk('div','ar-l'),x=mk('button','mo-close','Close');x.type='button';x.onclick=()=>d.close();d.addEventListener('close',()=>d.remove());
 d.append(mk('h3','','Training blocks'),mk('p','note','Every session'+rt.since()+' counts in your ranks, whichever block it was in. Archiving saves a summary and your own words; it never closes anything.'),list,x);document.querySelector('.rt').append(d);let target=null;
 const offN=new Set(rt.vsMeasures().filter(o=>o.sport&&!rt.on(o.sport)).map(o=>o.name)),sumBox=(z0,live)=>{const p=mk('div','ar-s'),z=Object.assign({},z0,{rows:z0.rows.filter(r=>!offN.has(r.n)),best:z0.best.filter(t=>rt.on('run')||!/^(Longest run|Best watts per beat)/.test(t)).filter(t=>rt.on('swim')||!/^Best SWOLF/.test(t))},rt.on('run')?{}:{runs:0},rt.on('swim')?{}:{swims:0});p.append(mk('p','',z.days+' days. '+[z.runs?z.runs+(z.runs===1?' run, ':' runs, ')+z.km+' km ('+Math.round(z.km/z.days*7)+' a week)':!z.swims&&!(z.more||[]).length?'No sessions of your main activities':'',z.swims?z.swims+(z.swims===1?' swim, ':' swims, ')+z.skm+' km':''].concat((z.more||[]).map(m=>m.n+' '+m.name+', '+m.q)).filter(Boolean).join('; ')+'.'));
  if(z.rows.length){const g=mk('div','ar-g');z.rows.forEach(r=>{g.append(mk('span','',r.n),mk('b','',rt.arrow(r.s,r.e)))});p.append(mk('p','note','First '+z.e+' days to last '+z.e+':'),g)}
  if(z.best.length)p.append(mk('p','',z.best.join('. ')+'.'));return p};
 const all=CFG.blocks.concat(rt.gaps()).sort((a,b)=>a.from<b.from?1:-1);
 const RM=d3.max(CFG.blocks,b=>rt.ringData(b).max);
 all.forEach(b=>{const c=mk('div','ar-c'),h=mk('div','ar-h'),end=b.gap?b.to:rt.bend(b);c.append(h);
  if(b.gap){h.append(mk('h4','','No block'),mk('p','note','Unstructured, '+rt.dates(b.from,b.to)+', '+rt.span(b.from,b.to)+' days'));if(window.COMPOUND_MINE){const m=mk('button','lnk','Make it a block');m.type='button';m.onclick=()=>{d.close();Compound.openSettings({add:{from:b.from,to:b.to,type:'unstructured'}})};c.append(m)}list.append(c);return}
  h.append(mk('h4','',b.name),mk('p','note',rt.TYPES[b.type]+', '+(rt.ended(b)?rt.dates(b.from,end):'since '+rt.md(b.from))+(b.arch?', archived':'')));if(b.why)c.append(mk('p','','For: '+b.why.replace(/[.\s]+$/,'')+'.'));c.append(rt.ringBox(b,RM));
  const live=rt.blockSum(b),z=b.arch&&b.arch.sum?b.arch.sum:live;if(b.arch&&b.arch.note)c.append(mk('p','ar-q',b.arch.note));c.append(sumBox(z));
  if(b.arch&&b.arch.sum){const df=[];if(z.runs!==live.runs||z.km!==live.km)df.push('runs '+z.runs+' and '+z.km+' km, now '+live.runs+' and '+live.km+' km');live.rows.forEach(r=>{const o=z.rows.find(q=>q.n===r.n);if(o&&(o.s!==r.s||o.e!==r.e))df.push(r.n.toLowerCase().replace('hrv','HRV').replace('swolf','SWOLF')+' now '+rt.arrow(r.s,r.e))});
   c.append(mk('p','note','Saved '+rt.md(b.arch.at)+' with version '+b.arch.v+'.'+(df.length?' Worked out today it differs: '+df.join('; ')+'.':' Worked out today it reads the same.')))}
  const act=mk('div','here-a'),go=mk('button','lnk',rt.ended(b)?'Open this block':'Go to it');go.type='button';go.onclick=()=>{d.close();rt.go(b.id);scrollTo(0,0)};act.append(go);
  if(rt.ended(b)){const ar=mk('button','lnk',b.arch?'Edit your words':'Archive it');ar.type='button';act.append(ar);const form=mk('div','ar-f'),ta=mk('textarea'),ok=mk('button','lnk','Save'),st=mk('span','note');form.hidden=true;ta.rows=3;ta.value=b.arch?b.arch.note||'':'';ta.placeholder='How did it go? In your own words.';ta.setAttribute('aria-label','How '+b.name+' went');ok.type='button';
   ok.onclick=()=>{const V=window.COMPOUND_VERSION||{},a=b.arch?Object.assign({},b.arch,{note:ta.value.trim()}):{at:rt.sum().asof>new Date().toISOString().slice(0,10)?rt.sum().asof:new Date().toISOString().slice(0,10),v:V.version||'',note:ta.value.trim(),sum:live};if(!rt.saveBlock(b,{arch:a})){st.textContent=' This browser would not save it.';return}rt.again('here');rt.archive(b.key)};
   ar.onclick=()=>{form.hidden=!form.hidden;if(!form.hidden)ta.focus()};form.append(ta,ok,st);c.append(act,form);if(key===b.key&&!b.arch){form.hidden=false;target=c}else if(key===b.key)target=c}
  else c.append(act);list.append(c)});
 if(!CFG.blocks.length)list.prepend(mk('p','note','No blocks yet. Add one in Settings, under Training blocks.'));d.showModal();d.scrollTop=0;if(target){target.scrollIntoView({block:'nearest'});const t=target.querySelector('textarea');if(t&&!t.closest('[hidden]'))t.focus({preventScroll:true})}};
/* ---------- the recap and what usually comes next, in the latest card ----------
   prose.js counts and writes; this hands it the log and the facts the page already worked out. */
rt.story=()=>{const A=dash.data('allSessions').data||[],OT=dash.data('other').data||[],main=new Set(CFG.main||[]),num=v=>v===''||v==null||!Number.isFinite(+v)?null:+v,X=CompoundSports.SPORTS,ks=rt.kinds();if(!A.length||!ks.length)return null;
 const unit={},pool=ks.includes.bind(ks);ks.forEach(k=>{const S=rt.def(k).S,L=A.filter(r=>r.kind===k),km=L.filter(r=>r.km>0).length>=L.length/2,m=rt.med(L.map(r=>r.km))||0;unit[k]=S.similar==='pool'?{name:'m',step:100,f:r=>r.km*1000}:km?{name:'km',step:m>20?5:1,f:r=>r.km}:{name:'minutes',step:5,f:r=>r.min}});
 const S=A.filter(r=>pool(r.kind)).map(r=>({date:r.date,kind:r.kind,type:r.type||rt.def(r.kind).one,size:+unit[r.kind].f(r)||0,main:true})).concat(OT.filter(r=>!main.has(r.type)).map(r=>({date:r.date,kind:'~'+r.type,type:r.type,size:0,main:false}))).sort((a,b)=>a.date<b.date?-1:a.date>b.date?1:0);if(!S.length)return null;
 /* the last day that is known to be over, or has a session in it: a night or a step count alone means that day is still going */
 const last=S[S.length-1].date,NI=dash.data('nights').data||[],L=[last].concat(NI.map(n=>n.date),(dash.data('days').data||[]).map(d=>d.date)).sort().pop(),E=L===last?L:rt.day(L,-1);
 const now=window.COMPOUND_MINE?new Intl.DateTimeFormat('en-CA',{timeZone:CFG.timeZone||undefined}).format(new Date()):E,N=rt.day(E,1),when=N===now?'Today':N===rt.day(now,1)?'Tomorrow':'';
 const inj=CFG.blocks.filter(b=>b.type==='injury'&&b.from<=E),cur=CFG.blocks.filter(b=>b.from<=E&&(!b.to||b.to>=E)).pop(),hurt=inj.find(b=>!b.to||b.to>=E),old=inj.filter(b=>b.to&&b.to<E).pop(),T=A.filter(r=>r.date===E&&pool(r.kind)),G=T.map(r=>rt.ground(r.kind,r)).filter(Boolean),hg=G.find(g=>g.hilly),steep=d3.sum(G,g=>g.steepDown),F={};
 if(hg)F.hilly='Hilly: '+hg.up+' m up and '+hg.down+' m down, '+Math.round(hg.times*10)/10+' times your usual climbing per km.';
 if(steep>=20)F.steep=(when==='Today'?'yesterday':'today')+' had '+steep+' m of steep descent, which your load does not count';
 for(const r of T){const own=CompoundSports.own(r.kind),t=!own?rt.xRow(r):(dash.data(CompoundSports.byKind(r.kind).similar==='pool'?'swimRank':'tapestry').data||[]).find(q=>rt.same(q,r)),lk=own&&rt.lockPct(r);if(!t||lk&&lk.pct>=10)continue;const p=t.pEff!=null?t.pEff:t.pSwolf,n=t.pEff!=null?t.clsN||t.nEff:t.n,D=rt.def(r.kind),k=Math.round(p*(n-1));
  if(p>=.9&&n>=8&&!(rt.hilly(r.kind,r))){F.best=(D.up<0?'A lower '+D.out+' than ':'More '+(D.effS||D.third).toLowerCase()+' than ')+(k===n-1?'any':k)+' of your '+(n-1)+' other '+(D.x?rt.likeName(r.kind,t.like):D.up<0?D.many+' like it':rt.clsName(t.cls))+'.';break}}
 if(!T.length){const nx=readNight(NI,N),n=nx||readNight(NI,E),c=n&&n.ch;if(c&&c.n>=10)F.sleep='Sleep heart rate '+(nx?'the night after':'the night before')+' was '+Math.round(n.hr)+', '+(c.hi>=c.lo?'higher than '+c.hi:'lower than '+c.lo)+' of the '+c.n+' nights before.'}
 let no='';try{no=localStorage.getItem('compound-change-no')||''}catch(e){}
 F.next=when?N:'';F.when=when;F.unit=k=>unit[k];F.injury=!!hurt;F.load=((dash.data('loads').data||[])[0]||{}).ratio;F.newBlock=!CFG.blocks.length||!cur&&false||!!(cur&&rt.span(cur.from,E)<=28)||!!hurt||!!(no&&rt.span(no,E)<=28);
 const o=CompoundProse.write(S,{end:E,reset:hurt?hurt.from:old?rt.day(old.to,1):'',md:rt.md,words:k=>{const D=rt.def(k);return {one:D.one,many:D.many,ger:D.S.ger||(D.type||'').toLowerCase()}},facts:F});if(!o)return null;o.end=E;o.silent=!o.recap.length&&!o.next&&!o.block;return o};
rt.storyBox=o=>{const d=mk('div','story');if(o.recap.length)d.append(mk('p','',o.recap.join(' ')));if(o.next)d.append(mk('p','',o.next));
 if(o.options.length){const l=mk('dl','st-op');o.options.forEach(([a,b])=>l.append(mk('dt','',a),mk('dd','',b)));d.append(l)}
 if(o.block){const p=mk('p','',o.block.say+' ');if(window.COMPOUND_MINE){const y=mk('button','lnk','Mark a new block'),n=mk('button','lnk','Not now');y.type=n.type='button';y.onclick=ev=>{ev.stopPropagation();Compound.openSettings({add:{from:o.block.from,type:'unstructured'}})};n.onclick=ev=>{ev.stopPropagation();try{localStorage.setItem('compound-change-no',o.end)}catch(x){}rt.again('sessions')};[y,n].forEach(b=>b.onkeydown=ev=>ev.stopPropagation());p.append(y,' ',n)}d.append(p)}return d};
dash.draw('sessions',el=>{const g0=dash.data('allSessions'),inB=CFG.blocks.some(b=>b.id===rt.win),g={status:g0.status,data:g0.data},all=g0.data;if(g.status!=='ok'||!g.data||!g.data.length){el.textContent='';return}if(inB)g.data=rt.W(g.data);if(!g.data.length){el.replaceChildren(mk('p','note','No sessions of your main activities in this block.'));return}
 if(rt._ses==null&&!rt.phone()){const L=g.data.filter(r=>rt.shows(r.kind)).slice(0,6),I=dash.data('inner').data||[],f=L.find(r=>I.some(q=>q.kind===r.kind&&q.a&&rt.same(q,r)))||L[0];rt._ses=f?rt.sid(f):''}
 const six=g.data.filter(r=>rt.shows(r.kind)).slice(0,rt.phone()?3:6),n=Math.max(1,Math.min(3,Math.floor((el.clientWidth+20)/310))),id=r=>rt.sid(r);
 const build=r=>{const c=rt.card(r),go=()=>rt.openSession(r,true);const on=!rt.phone()&&rt._ses===id(r);c.classList.toggle('open',on);c.tabIndex=0;c.setAttribute('role','button');c.setAttribute('aria-expanded',on);c.onclick=go;c.onkeydown=ev=>{if(ev.target===c&&(ev.key==='Enter'||ev.key===' ')){ev.preventDefault();go()}};return c};
 if(!six.length){el.replaceChildren(mk('p','note','Nothing to show. Tick a main activity in Settings.'));return}
 el.replaceChildren();const picked=!rt.phone()&&rt._ses?all.find(r=>rt.sid(r)===rt._ses):null;
 const row=(list,one)=>{const w=mk('div','se-row'+(one?' one':''));w.style.setProperty('--n',n);let op=null;list.forEach(r=>{const c=build(r);if(c.classList.contains('open'))op=rt.sessionDetail(r,c);w.append(c)});if(op){w.append(op);later.push(op)}return w},later=[];
 if(picked&&!six.some(r=>id(r)===rt._ses))el.append(mk('h3','se-t2','Picked'),row([picked],n>1),mk('h3','se-t2',inB?'Last six of the block':'Latest six'));
 /* the newest day in words, inside its own card; on a day off the card is the day itself. An ordinary day says nothing and keeps the plain row */
 const st=!inB&&(!rt.sport||rt.sport==='both')?rt.story():null;let list=six;
 if(st&&!st.silent){if(st.rest){const c=mk('div','sess day'),t=mk('div','top');t.append(mk('div','k',rt.md(st.end)+' · '+(st.others.length?st.others.map(t=>t==='Session'?'Workout':t).join(', '):'Day off')));c.append(t,rt.storyBox(st));const w=mk('div','se-row lead');w.append(c);el.append(w)}
  else{const at=six.findIndex(r=>r.date===st.end);if(at>=0){const w=row([six[at]],true);w.classList.add('lead');w.firstChild.append(rt.storyBox(st));el.append(w);list=g.data.filter(r=>rt.shows(r.kind)).slice(0,rt.phone()?3:7).filter((r,i)=>i!==at)}}}
 for(let i=0;i<list.length;i+=n)el.append(row(list.slice(i,i+n)));later.forEach(d=>d._show())});

/* ---------- what might affect it: one sentence per influence, one measure (the finish), and nothing said below a clear gap ---------- */
rt.effects=()=>{const G=dash.data('inner').data||[],F=rt.kinds().filter(k=>rt.shows(k)&&rt.def(k).score),out=[];
 const ask=(kind,name,la,lb,test,yes,no,o)=>{if(!F.includes(kind))return;const all=G.filter(r=>r.kind===kind&&!r.hilly&&!/shared|busy/.test(r.lane||'')),inW=new Set(rt.W(all)),up=rt.def(kind).up;
  const diff=f=>{const V=all.filter(r=>f(r)!=null),P=[];V.forEach((r,i)=>{if(i<5||!inW.has(r))return;const g=test(r);if(g==null)return;P.push({r,g,v:f(r)-rt.med(V.slice(i-5,i).map(f))})});return P};
  const P=diff(r=>r.fin),A=P.filter(p=>p.g).map(p=>p.v),B=P.filter(p=>!p.g).map(p=>p.v),e={kind,name,la,lb,P,A,B,up,o:o||{}};
  if(A.length<4||B.length<4){e.few=true;e.say='Too few '+rt.def(kind).many+' to compare yet.'}else{const z=rt.shift(A,B);e.d=z?z.d:0;e.clear=!!z&&z.z>=2;e.say=e.clear?(z.d*up>0?yes:no):(o&&o.none)||'No clear effect on the finish.';const ph=t=>/^After|^Below/.test(t)?t[0].toLowerCase()+t.slice(1):/^Ran|^Swam/.test(t)?'with a '+(t[0]==='R'?'run':'swim')+' the day before':t==='Did not'?'without':'at '+t,k=V=>V.filter(v=>v*up>0).length+' of '+V.length;e.cnt='Finished stronger than the five before: '+k(A)+' '+ph(la)+', '+k(B)+' '+ph(lb)+'.'}
  e.more=()=>[['First third',r=>r.a&&r.a[0],rt.def(kind).tdp],['Last third',r=>r.a&&r.a[2],rt.def(kind).tdp],['Middle 80% width',r=>r.spread,kind==='run'?0:1]].map(([n,f,dp])=>{const Q=diff(f),a=Q.filter(p=>p.g).map(p=>p.v),b=Q.filter(p=>!p.g).map(p=>p.v);if(a.length<4||b.length<4)return null;const d=rt.med(a)-rt.med(b);return n.toLowerCase()+' '+(d>0?'+':d<0?'−':'')+Math.abs(d).toFixed(dp)}).filter(Boolean);
  out.push(e)};
 const night=r=>r.night==='good'?true:r.night==='poor'?false:null,T=rt.W(G.filter(r=>r.kind==='run'&&r.temp!=null)).map(r=>r.temp),mt=T.length?Math.round(rt.med(T)):0,deg=t=>String(t).replace('-','−')+' °C';
 ask('run','Night before','After a good night','After a poor night',night,'After a good night, runs finish stronger.','After a good night, runs finish weaker.');
 ask('run','Temperature','Below '+deg(mt),deg(mt)+' and above',r=>r.temp==null?null:r.temp<mt,'Below '+deg(mt)+', runs finish stronger.','Below '+deg(mt)+', runs finish weaker.');
 ask('run','Dew point','10 °C and above','Below 10 °C',r=>r.dew==null?null:r.dew>=10,'In damp, heavy air, runs finish stronger.','In damp, heavy air, runs finish weaker.',{hint:'Dew point is how much water the air holds. Under 10 °C it hardly matters, so this waits for warm weather.'});
 ask('run','Air quality','AQHI 4 and above','AQHI 1 to 3',r=>r.aqhi==null?null:r.aqhi>=4,'On smoky days, runs finish stronger.','On smoky days, runs finish weaker.',{hint:'No export carries AQHI. Add it to a run in Notes on days it matters, and on a few ordinary days to compare with.'});
 ask('run','Ran the day before','Ran the day before','Did not',r=>r.ran,'After a run the day before, runs finish stronger.','After a run the day before, runs finish weaker.');
 ask('run','Swam the day before','Swam the day before','Did not',r=>r.swam,'After a swim the day before, runs finish stronger.','After a swim the day before, runs finish weaker.');
 /* the questions that make sense for any sport */
 F.filter(k=>k!=='run').forEach(k=>{const m=rt.def(k).many;[['Night before','After a good night','After a poor night',night,'After a good night, '],['Ran the day before','Ran the day before','Did not',r=>r.ran,'After a run the day before, '],['Swam the day before','Swam the day before','Did not',r=>r.swam,'After a swim the day before, ']].forEach(([n,a,b,t,w])=>ask(k,n,a,b,t,w+m+' finish stronger.',w+m+' finish weaker.'))});
 return out};
dash.draw('effects',el=>{const sec=el.closest('section'),hide=!rt.kinds().some(k=>rt.shows(k)&&rt.def(k).score);if(sec)sec.hidden=hide;if(hide)return;const E=rt.effects();el.replaceChildren();if(!E.length){el.append(mk('p','note','Nothing to compare yet.'));return}
 const both=(rt.sport||'both')==='both';rt.kinds().forEach(kind=>{const K=E.filter(e=>e.kind===kind);if(!K.length)return;if(both)el.append(mk('h3','se-t2',rt.def(kind).Many));let few=null;
  K.filter(e=>!e.few).concat(K.filter(e=>e.few)).forEach(e=>{const id=e.kind+e.name,on=rt._eff===id,b=mk('button','ef-r');b.type='button';b.setAttribute('aria-expanded',on);b.onclick=()=>{rt._eff=on?null:id;rt.again('effects')};
  if(e.few){if(!few){few=mk('p','ef-few','Too few to compare yet:  ');el.append(few)}b.className='';b.textContent=e.name;few.append(b)}else{b.append(mk('span','ef-n',e.name),(()=>{const x=mk('span','ef-s'+(e.clear?' clear':''),e.say);x.append(mk('small','',e.cnt));return x})());el.append(b)}
  if(!on)return;
  const box=mk('div','ef-d'),W=Math.max(300,el.clientWidth),l=W<560?8:200,H=W<560?210:210;
  if(e.P.length){const mx=Math.max(...e.P.map(p=>Math.abs(p.v)),1),x=d3.scaleLinear().domain(e.up>0?[-mx,mx]:[mx,-mx]).range([l+8,W-10]),svg=d3.create('svg').attr('viewBox','0 0 '+W+' '+H).attr('width',W).attr('height',H).attr('role','img').attr('aria-label',e.say),ys=W<560?[48,126]:[50,122];
   svg.append('line').attr('x1',x(0)).attr('x2',x(0)).attr('y1',12).attr('y2',H-34).style('stroke','var(--color-fg-muted)').style('stroke-dasharray','2 5');
   [[1,ys[0],'#d9b65a',e.A,e.la],[0,ys[1],'#7f8fb0',e.B,e.lb]].forEach(([g,y,c,a,t])=>{svg.append('text').attr('x',W<560?l:0).attr('y',W<560?y-20:y+5).attr('class','tr-md').text(t+' ('+a.length+')');svg.selectAll('.g'+g).data(e.P.filter(p=>!!p.g===!!g)).join('circle').attr('class','g'+g).attr('cx',p=>x(p.v)).attr('cy',y).attr('r',9).style('fill',c).style('fill-opacity',.85);if(a.length)svg.append('line').attr('x1',x(rt.med(a))).attr('x2',x(rt.med(a))).attr('y1',y-14).attr('y2',y+14).style('stroke','var(--color-fg)').style('stroke-width',2.5)});
   [['start',l+8,'weaker finish'],['middle',x(0),W<560?'the five before':'same as the five before'],['end',W-10,'stronger finish']].forEach(([a,q,t])=>svg.append('text').attr('x',q).attr('y',H-10).attr('text-anchor',a).attr('class','tr-ax').text(t));
   const pic=mk('div','chart');pic.append(svg.node());const t=rt.tip(pic);svg.selectAll('circle').style('cursor','pointer').on('click',(ev,p)=>rt.openSession(p.r)).on('mousemove',(ev,p)=>t.show(ev,rt.md(p.r.date)+': '+(p.v>0?'+':'')+p.v.toFixed(1)+rt.def(e.kind).finU+' against the five before. Tap to open it.')).on('mouseleave',t.hide);box.append(pic)}
  if(e.o.hint)box.append(mk('p','note',e.o.hint));
  if(!e.few){const m=e.more();box.append(mk('p','note','Middle values '+Math.abs(e.d).toFixed(1)+rt.def(e.kind).finU+' apart.'+(m.length?' Exploring only, not judged: '+m.join(', ')+'.':'')))}
  if(e.name==='Night before'){const A=(dash.data('agree').data||[]).filter(r=>r.kind===e.kind&&r.tag),W2=rt.W(A);if(W2.length)box.append(mk('p','note','In this window '+W2.length+' '+rt.def(e.kind).many+' were good or poor after a good or poor night. '+W2.filter(r=>r.tag==='agreed').length+' of them went the same way as the night.'))}
  if(e.few)few._box=box;else el.append(box)});if(few&&few._box)el.append(few._box)})});

dash.draw('tapestry',el=>{
 const S=dash.data('tapestry'),SW=dash.data('swims'),OT=dash.data('other'),NI=dash.data('nights'),sm=rt.sum();
 if([S,SW,OT,NI].some(g=>g.status!=='ok'||!g.data)||!sm){el.textContent='—';return}
 const st=rt.mo=rt.mo||{focus:'mix',sel:null,op:100,k:1},SP=rt.sport||'both';
 const MONTH=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'],DOW=['Mon','Tue','Wed','Thu','Fri','Sat','Sun'];
 const DAY=864e5,D=s=>Date.parse(s+'T12:00:00Z'),iso=t=>new Date(t).toISOString().slice(0,10),dow=t=>(new Date(t).getUTCDay()+6)%7;
 const vis=k=>SP==='both'||SP===k,mainT=new Set(CFG.main||[]),rg=rt.range(),first=rg?rg.from:[S.data,SW.data,OT.data].flatMap(a=>a.map(r=>r.date)).sort()[0]||sm.asof,last=rg?rg.to:sm.asof;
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
   o.runs.push({k:'run',gd:rt.ground('own',w),start:w.start||'',eff:num(w.effort),km,pace:pc,power:num(w.avg_power_w),hr:num(w.avg_hr_bpm),cad:num(w.cadence_spm),cls:rr.cls,cn:rr.clsN,dur:km*(pc||0)/60,p,pk,rank:ps.length?d3.mean(ps):null})});
  (swims[d]||[]).slice().sort(early).forEach(s=>o.swims.push({k:'swim',start:s.start||'',dist:+s.distance_m,dur:num(s.duration_min),swolf:num(s.avg_swolf),breast:num(s.breast_len),free:num(s.free_len),seq:s.lane_seq||'',hr:num(s.avg_hr_bpm),lane:s.lane,eff:num(s.effort),rk:SR.find(q=>rt.same(q,s))||null}));
  (oth[d]||[]).slice().sort(early).forEach(x=>{const sl=mainT.has(x.type)?rt.exSlug(x.type):null,q=sl&&rt.xRow({kind:sl,date:x.date,start:x.start||''}),pv=q?[q.pOut,q.pEff].filter(v=>v!=null):[],m={sl,q,gd:rt.ground(rt.exSlug(x.type),x),km:num(x.distance_km),rank:pv.length?d3.mean(pv):null,pk:pv.filter(v=>v>=.8).length};if(x.kind==='walk'){o.walk+=+x.minutes;o.walks.push({k:'walk',start:x.start||'',min:+x.minutes||0,type:x.type,...m})}else o.mob.push({...m,k:'mob',start:x.start||'',type:x.type==='Session'?'Workout':x.type,min:+x.minutes,hr:num(x.avg_hr_bpm),eff:num(x.effort)})});
  place(o);
  const n=nights[d];if(n)o.sleep={hr:+n.sleep_hr,hrv:num(n.hrv)};
  o.rest=!o.runs.length&&!o.swims.length&&!o.mob.length&&!o.walks.some(w=>w.sl)&&!!o.sleep;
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
   if(d.rest&&d.mv>=50)d.rest=false;d.foot=!d.runs.length&&!d.swims.length&&!d.mob.length&&!d.walks.some(w=>w.sl)&&d.mv>=50})}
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
 wkd.forEach((ds,w)=>{const km=d3.sum(ds,d=>d3.sum(d.runs,q=>q.km)),nr=d3.sum(ds,d=>d.runs.length),ns=d3.sum(ds,d=>d.swims.length),nrest=ds.filter(d=>d.rest).length,XC=[...mainT].map(t=>rt.exSlug(t)).filter(k=>vis(k)).map(k=>{const L=ds.flatMap(d=>d.mob.concat(d.walks)).filter(m=>m.sl===k),F=rt.def(k);return L.length?[L.length+' '+(L.length===1?F.S.id==='other'?F.type.toLowerCase():F.one:F.S.id==='other'?F.type.toLowerCase():F.many),L]:null}).filter(Boolean),hasR=vis('run')&&rt.on('run')&&S.data.length,PT=[vis('swim')&&rt.on('swim')&&SW.data.length?ns+(ns===1?' swim':' swims'):''].concat(XC.map(q=>q[0])).filter(Boolean),W1=hasR?km.toFixed(0)+' km, '+nr+(nr===1?' run':' runs'):PT.shift()||'',W2=PT.concat(nrest?[nrest+' rest']:[]).join(', '),d0=new Date(ds[0].t),y=Y0+w*ROWH;
  g.append('text').attr('class','mo-wk').attr('x',14).attr('y',y-8).text(MONTH[d0.getUTCMonth()]+' '+d0.getUTCDate());
  g.append('text').attr('class','mo-wks').attr('x',14).attr('y',y+6).text(W1);
  /* many activities: break the line before it runs under the tiles, three lines at most */
  const wl=[];W2.split(', ').filter(Boolean).forEach(t=>{const l=wl.length-1;if(l>=0&&(wl[l]+', '+t).length<=20)wl[l]+=', '+t;else wl.push(t)});if(wl.length>3)wl.splice(2,wl.length,wl[2]+', …');
  wl.forEach((t,i)=>g.append('text').attr('class','mo-wks').attr('x',14).attr('y',y+19+i*13).text(t))});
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
   if(vis('run'))d.runs.forEach(q=>add(ANG[q.edge]));if(vis('swim'))d.swims.forEach(q=>add(ANG[q.edge]));d.mob.concat(d.walks).filter(m=>m.sl&&vis(m.sl)||m.k==='mob'&&!m.sl&&SP==='both'&&st.focus!=='main').forEach(q=>add(ANG[q.edge]));
   const vl=Math.hypot(vx,vy)||1,sh=R*.45*Math.min(1,d.use/Math.max(.25,d.ch));
   L.glow.append('circle').attr('cx',c.x+vx/vl*sh).attr('cy',c.y+vy/vl*sh).attr('r',R*Math.max(.3,.9+.88*(rem-.5))).attr('fill','url(#'+gid+')').style('pointer-events','none')}
  if(d.low>0){const hd=holeD(c.x+(hash(d.d+'hx')-.5)*22,c.y+(hash(d.d+'hy')-.5)*20,8+22*d.low,d.d+'h');hm.append('path').attr('d',hd).attr('fill','#000');L.top.append('path').attr('d',hd).attr('fill','none').attr('stroke','var(--thread)').attr('stroke-width',2).attr('stroke-dasharray','1.5 2.5').attr('stroke-linecap','round').style('pointer-events','none')}
  const cw=Math.max(0,(vis('run')?d.runs.length:0)+(vis('swim')?d.swims.length:0)+d.mob.concat(d.walks).filter(m=>m.sl&&vis(m.sl)||m.k==='mob'&&!m.sl&&SP==='both'&&st.focus!=='main').length+(st.focus!=='main'&&d.mv>0?.5:0)-1),oc={bend:.16*Math.min(2,cw),amp:1+1.4*(d.low||0),w:(d.rec!=null&&d.rec<.3?1.1:1)*(1-.05*cw)};
  const gr=L.cells.append('g').attr('class','mo-day').attr('tabindex',0).attr('role','button').attr('aria-label',fmt(d.d)+d.runs.map(q=>', run '+q.km+' km').join('')+d.swims.map(q=>', swim '+q.dist+' m').join('')+d.mob.map(q=>', '+q.type).join('')+d.walks.map(()=>', walk').join('')+(d.rest?', rest day':''));
  const hp=hexPts(c.x,c.y,R);gr.append('path').attr('class','mo-cell').attr('d',poly(hp));
  if(d.mv>0){const L2=Math.min(104,30+d.mv*.5),b=blob(c,'NE',L2,L2*.9,d.d+'w');L.haze.append('path').attr('d',b.d).attr('fill','var(--haze)').attr('fill-opacity',Math.min(.6,.2+d.mv/300)).style('pointer-events','none')}
  if(d.foot)gr.append('text').attr('x',c.x).attr('y',c.y+4).attr('text-anchor','middle').attr('class','mo-dn').style('fill','var(--hazeink)').style('font-weight','600').text('on foot');
  if(d.rest){
   gr.append('text').attr('x',c.x).attr('y',c.y+4).attr('text-anchor','middle').attr('class','mo-dn').style('fill','var(--restink)').text('rest')}
  L.top.append('text').attr('class','mo-dn').style('pointer-events','none').attr('x',c.x-24).attr('y',c.y-22).text(new Date(d.t).getUTCDate());
  /* one line inside the stone for every 10 m climbed, as on a map */
  const contour=(b,g,to)=>{if(!g||!g.hills.length)return;const n=Math.min(8,Math.floor(Math.max(g.up,g.down)/10));for(let i=1;i<=n;i++){const k=1-i/(n+1.5);(to||L.stones).append('path').attr('d',b.d).attr('class','mo-ct').attr('transform','translate('+b.mx*(1-k)+' '+b.my*(1-k)+') scale('+k+')').attr('stroke-width',1.3/k).style('pointer-events','none')}};
  d.stones=[];if(vis('run'))d.runs.forEach((r,q)=>{const Lr=30+5.6*r.km,Wr=Math.min(98,Lr*.8),b=blob(c,r.edge,Lr*(1-.1*Math.min(3,cw)),Wr,d.d+'r'+(q||''),oc),col=r.rank==null?'#64748b':rank(r.rank),op=Math.max(.35,Math.min(.85,.3+r.dur/150));
   const stone=L.stones.append('path').attr('d',b.d).attr('fill',col).attr('stroke',col).attr('stroke-opacity',.9).style('pointer-events','none').datum({op});d.stones.push(stone);contour(b,r.gd);
   L.stones.append('path').attr('d',b.d).attr('fill','none').attr('stroke','#fff').attr('stroke-opacity',.4).attr('stroke-width',1.2).attr('stroke-dasharray','3 2.5').style('pointer-events','none');
   if(r.pk.length){const pa=L.stones.append('path').attr('d',b.d).attr('fill','none').attr('stroke','var(--peak)').attr('stroke-width',4).attr('stroke-linecap','round').style('pointer-events','none'),len=pa.node().getTotalLength(),fr=Math.min(.6,.12*r.pk.length+.06)*len;pa.attr('stroke-dasharray',fr+' '+(len-fr)).attr('stroke-dashoffset',fr/2)}
   const sr=Math.min(Lr,Wr)*.42,pp=r.p,vals=[pp.pow,pp.cad,null,pp.pace,pp.eff,null];
   const gp=d3.range(6).map(v=>{const a=(-90+60*v)*Math.PI/180,rr=vals[v]==null?.35:.25+.75*vals[v];return [b.mx+sr*rr*Math.cos(a),b.my+sr*rr*Math.sin(a)]});
   L.top.append('text').attr('class','mo-lbl').attr('x',b.mx).attr('y',b.my+3).attr('text-anchor','middle').text(r.km.toFixed(1)+' km')});
  d.sats=[];
  (vis('swim')?d.swims:[]).forEach((s,q)=>{const Ls=30+Math.min(2000,s.dist)/1000*25,b=blob(c,s.edge,Ls*(1-.1*Math.min(3,cw)),Ls*.8,d.d+'s'+q,oc),id='msw'+i+'_'+q;grad(id,s.seq,b);
   const gs=L.sat.append('g').attr('class','mo-sat').style('pointer-events','none');gs.append('path').attr('d',b.d).attr('fill','url(#'+id+')').attr('fill-opacity',.9);gs.append('path').attr('d',b.d).attr('fill','none').attr('stroke','#fff').attr('stroke-opacity',.4).attr('stroke-width',1.2).attr('stroke-dasharray','3 2.5');const pn=s.rk?[s.rk.eSwolf,s.rk.eTime].filter(v=>v!=null&&v>=.8).length:0;
   if(pn){const pa=gs.append('path').attr('d',b.d).attr('fill','none').attr('stroke','var(--peak)').attr('stroke-width',4).attr('stroke-linecap','round'),len=pa.node().getTotalLength(),fr=(.12*pn+.06)*len;pa.attr('stroke-dasharray',fr+' '+(len-fr)).attr('stroke-dashoffset',fr/2)}
   d.sats.push({k:'swim',p:gs})});
  /* a main activity is drawn like a run: size is time, colour is its rank among similar sessions (grey when it has no score) */
  d.mob.concat(d.walks).filter(m=>m.sl&&vis(m.sl)).forEach((m,q)=>{const Lm=Math.min(96,30+m.min*.55),b=blob(c,m.edge,Lm*(1-.1*Math.min(3,cw)),Math.min(98,Lm*.8),d.d+'x'+q,oc),col=m.rank==null?'#64748b':rank(m.rank),gm=L.stones.insert('g',':first-child').attr('class','mo-sat').style('pointer-events','none');
   gm.append('path').attr('d',b.d).attr('fill',col).attr('fill-opacity',Math.max(.4,Math.min(.85,.35+m.min/150))).attr('stroke',col).attr('stroke-opacity',.9);gm.append('path').attr('d',b.d).attr('fill','none').attr('stroke','#fff').attr('stroke-opacity',.4).attr('stroke-width',1.2).attr('stroke-dasharray','3 2.5');
   contour(b,m.gd,gm);
   if(m.pk){const pa=gm.append('path').attr('d',b.d).attr('fill','none').attr('stroke','var(--peak)').attr('stroke-width',4).attr('stroke-linecap','round'),len=pa.node().getTotalLength(),fr=(.12*m.pk+.06)*len;pa.attr('stroke-dasharray',fr+' '+(len-fr)).attr('stroke-dashoffset',fr/2)}
   const taken=L.top.selectAll('text.mo-lbl').nodes().slice(-6).map(e=>[+e.getAttribute('x'),+e.getAttribute('y')]);let ly=b.my+3;for(let z=0;z<4&&taken.some(t=>Math.abs(t[0]-b.mx)<34&&Math.abs(t[1]-ly)<12);z++)ly+=12;
   L.top.append('text').attr('class','mo-lbl').attr('x',b.mx).attr('y',ly).attr('text-anchor','middle').text(m.km>0?m.km.toFixed(1)+' km':Math.round(m.min)+' min');d.sats.push({k:'swim',p:gm})});
  (SP==='both'?d.mob.filter(m=>!m.sl):[]).forEach((m,q)=>{const Lm=Math.min(64,26+m.min*.28),b=blob(c,m.edge,Lm*(1-.1*Math.min(3,cw)),Lm*.8,d.d+'m'+q,oc);
   const gm=L.sat.append('g').attr('class','mo-sat').style('pointer-events','none');gm.append('path').attr('d',b.d).attr('fill','#64748b').attr('fill-opacity',.8);gm.append('path').attr('d',b.d).attr('fill','none').attr('stroke','#fff').attr('stroke-opacity',.4).attr('stroke-width',1.2).attr('stroke-dasharray','3 2.5');d.sats.push({k:'mob',p:gm})});
  /* a logged walk is outlined, not filled: its effort is already in the violet wash (steps beyond your usual day) */
  if(SP==='both')d.walks.filter(m=>!m.sl).forEach((m,q)=>{const Lw=Math.min(64,24+m.min*.3),b=blob(c,m.edge,Lw*(1-.1*Math.min(3,cw)),Lw*.75,d.d+'k'+q,oc);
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
   OT.data.filter(r=>r.date===d.d).forEach(r=>{const unnamed=r.type==='Session';acts.push({t:r.start||'',name:unnamed?'Workout (unnamed)':r.type,bits:[num(r.minutes)?Math.round(r.minutes)+' min':'',num(r.distance_km)?r.distance_km+' km':'',hrT(r.avg_hr_bpm,r.max_hr_bpm),effT(r.effort)],kind:mainT.has(r.type)?rt.exSlug(r.type):r.kind,unnamed})});
   acts.sort((a,b)=>a.t<b.t?-1:a.t>b.t?1:0);
   if(acts.length){const ul=mk('ul','mo-acts');acts.forEach(a=>{const li=mk('li');li.append(mk('span','t',a.t||'—'),mk('b','',a.name),mk('span','',a.bits.filter(Boolean).join(' · ')));
     if(a.kind==='run'||a.kind==='swim'||rt.isX(a.kind)||(a.unnamed&&window.COMPOUND_MINE&&window.CompoundNotes)){const nb=mk('button','quiet',a.unnamed?'Name it':'Open');nb.type='button';if(!a.unnamed)nb.dataset.open='1';nb.dataset.date=d.d;nb.dataset.kind=a.kind;nb.dataset.start=a.t||'';nb.onclick=ev=>{ev.stopPropagation();try{dlg.close()}catch(e){}CompoundNotes.open({date:d.d,kind:a.kind,start:a.t})};li.append(nb)}
     ul.append(li)});card.append(ul)}
   if(acts.some(a=>a.unnamed))card.append(line('Your watch saved this as a plain “Workout”, so the export has no name for it. Name it once (Hockey, say) and it shows by name from then on, here and in Settings.','mo-m'))}
  d.runs.forEach(r=>{const at=d.runs.length>1?'Run'+(r.start?' at '+r.start:'')+', '+r.km+' km. ':'';if(!r.cls){det.push(line(at+'No power or heart rate for this run, so it has no rank and is drawn in grey.','mo-m'));return}
   if(r.gd&&r.gd.hilly&&r.cn<5){det.push(line(at+'Hilly, so it is not ranked against flatter runs and is drawn in grey.','mo-m'));return}
   det.push(line(at+'Against your '+(r.cn-1)+' other '+(r.gd&&r.gd.hilly?'hilly ':'')+rt.clsName(r.cls)+rt.since()+': power '+(rt.beats(r.p.pow,r.cn)||'not ranked')+', cadence '+(rt.beats(r.p.cad,r.cn)||'not ranked')+', watts per beat '+(rt.beats(r.p.eff,r.cn)||'not ranked')+'.'+(r.km>=10?' Pace '+pace(r.pace)+' per km, '+(rt.beats(r.p.pace,r.cn)||'not ranked')+'.':' Effort run, so no pace comparison.'),'mo-m'));
   if(r.pk.length)det.push(line('A yellow edge marks a top-fifth measure in its class.','mo-m'))});
  d.runs.concat(d.mob,d.walks).forEach(m=>{const g=m.gd;if(g&&g.hills.length)det.push(line('Ground: '+g.up+' m up, '+g.down+' m down'+(g.steepDown>=5?', '+g.steepDown+' m of it down at 8% or steeper, which the load figure does not include':'')+'.','mo-m'))});
  d.swims.forEach(s=>{const at=d.swims.length>1?'Swim'+(s.start?' at '+s.start:'')+', '+s.dist+' m. ':'';if(s.breast!=null)det.push(line(at+'Swim mix: '+s.breast+' breaststroke and '+(s.free||0)+' freestyle lengths.'));
   if(s.rk&&s.rk.medSwolf!=null){const k=s.rk,top=k.eSwolf===1,hi=k.eSwolf>=.8;det.push(line('SWOLF '+k.swolf+', against a middle of '+k.medSwolf+' over your '+k.nOth+' other '+k.bucket+' m swims that were '+k.mix+', shared lanes left out'+(top?': the best of them all.':hi?': in the top fifth.':'.')+(hi||k.eTime>=.8?' That earns the yellow edge.':''),'mo-m'))}
   const q=seqText(s.seq);det.push(line((s.breast==null?at:'')+(q?'Lane by length: '+q+'. The shape runs from the first length (at the edge of the day) to the last (the far tip): red is clear, blue is shared or busy.':'Lane was not recorded for this swim.'),'mo-m'))});
  d.mob.concat(d.walks).filter(m=>m.q).forEach(m=>{const q=m.q,F=rt.def(m.sl);det.push(line(F.score&&q.pOut!=null?'Against your '+(q.nOut-1)+' other '+rt.likeName(m.sl,q.like)+': '+F.outS.toLowerCase()+' '+rt.beats(q.pOut,q.nOut)+(q.pEff!=null?', '+F.effS.toLowerCase()+' '+rt.beats(q.pEff,q.nEff):'')+'.':m.type+': '+rt.dur(m.min)+(q.hr?' at an average of '+q.hr+' bpm':'')+'. '+(m.gd&&m.gd.hilly?'Hilly, so it is not ranked against flatter ones.':F.score?'Too few like it to rank.':'It has no score, so it is drawn in grey.'),'mo-m'))});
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
  'Any other main activity you tick in Settings is drawn like a run: size is its time, colour the average of its output and output per beat among sessions of similar length, grey when it has only heart rate.',
  'Thin lines inside a stone: one for every 10 m climbed or descended, whichever is more, when the session had a real hill.',
  'Run stones: size is distance, colour is the average percentile of power, cadence, watts per bpm (and pace on runs of 10 km or more) against your runs in the same distance class, and opacity is time on feet. A class with fewer than five runs stays neutral.',
  'Yellow edge: a measure in the top fifth of its class. For runs that is power, cadence, watts per bpm, or pace from 10 km; for swims, SWOLF or total time against swims of the same distance and stroke mix. A longer edge means more of them. Swim shapes: lane by length from the first (at the edge) to the last (the far tip), red clear, blue shared, deep blue busy, grey not recorded.',
  'Rest glows: the glow fills the day on an average night and spills past it when that night’s sleep heart rate was lower than the middle night of this window. Rest is a result, never a gap. A day with no sleep record and no activity is not logged.',
  'Steps: where your exports carry a daily step count, steps outside runs above your usual day (the median of the 28 days before) become the violet wash in the upper right and count toward the day’s load as easy walking (100 steps a minute). An ordinary day adds nothing; a big day on foot, like a weekend out or a holiday, does. A new habit counts at first and becomes the usual day within about a month, and a day with no training but plenty of walking reads on foot, not rest. Without a step count, logged walks are used instead.',
  'Glow: the warm light in each day is last night’s recovery, ranked against the other nights in this window (sleep heart rate and HRV). A rest day shows it whole. On a day with activity the glow is spent: it shrinks by the share of your busiest days that the activity used, measured as heart-rate-weighted load (TRIMP: duration scaled by how hard the heart worked, with max '+HRMAX+' and resting '+HRREST+' bpm; swims use a ceiling '+(HRMAX-SWMAX)+' bpm lower, because heart rate runs lower in the water for the same effort; yoga and rolling use a typical 72 bpm), and is pushed away from the activity, which sits on top of it. This replaced a minutes-only version, which overstated long easy sessions. Tap a day to open a close-up with the details.','Holes: where recovery lagged (sleep heart rate high or HRV low against the rest of this window, the worst quarter of nights) the fabric has a hole, bigger the further behind. Activities also change shape with the day around them: a crowded day squeezes and bends each activity around the others, a poorly recovered day frays the edges, and a well recovered day plumps them.','Shared edges: the edge between two days is drawn when a hard day (top 30% of load in this window) was followed by a day that went badly (when the week wraps, it is the left edge of the next day): coloured by the hard day’s main sport when the next session came out poor against your earlier sessions of its kind, black when the next night was among the worst quarter (a possible recovery deficit). An edge pairs two days; it does not prove the first caused the second. Late meals, stress or a short night can do the same.','Swims and load: heart rate is a weak gauge in the water. It runs about 10 bpm lower than on land for the same effort, so swims are scored against a lower ceiling here. Even so, heart-rate load treats a swim by its average, so an easy recovery swim reads as light (as it should) but a set of hard repeats with rest between them reads lighter than it was. Studies of swimmers suggest rating each session’s effort (session RPE) as a steadier measure; that is not in the app yet.','Pinch, or hold Ctrl and scroll, to zoom; then drag to move around.'];
  how.append(mk('summary','','How to read this'),key,...t.map(x=>line(x)))}
 const kk=(inner,t)=>{const s=mk('span');const v=document.createElementNS('http://www.w3.org/2000/svg','svg');v.setAttribute('width',26);v.setAttribute('height',22);v.setAttribute('viewBox','0 0 26 22');v.setAttribute('aria-hidden','true');v.innerHTML=inner;s.append(v,document.createTextNode(t));key.append(s)};
 kk('<path d="M4,12 C3,6 9,2 15,3 C21,4 24,9 22,14 C20,19 12,21 7,19 C4,17 4,14 4,12Z" fill="url(#mkr)"/><defs><linearGradient id="mkr" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="'+rt.rank(.95)+'"/><stop offset=".5" stop-color="'+rt.rank(.5)+'"/><stop offset="1" stop-color="'+rt.rank(.05)+'"/></linearGradient></defs>','Run: size is distance; colour is rank against runs of the same distance, green near the top, dark blue near the bottom');
 kk('<path d="M13,1 L23,6.5" stroke="#f5c518" stroke-width="4" stroke-linecap="round" fill="none"/><path d="M4,12 C3,6 9,2 15,3 C21,4 24,9 22,14 C20,19 12,21 7,19 C4,17 4,14 4,12Z" fill="none" stroke="#2f74d0"/>','Yellow edge: peak');
 kk('<defs><linearGradient id="mkg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#d9473b"/><stop offset=".55" stop-color="#d9473b"/><stop offset=".75" stop-color="#3b82f6"/><stop offset="1" stop-color="#3b82f6"/></linearGradient></defs><path d="M6,12 C6,8 10,5 15,6 C20,7 21,12 19,15 C16,18 9,18 7,15 C6,14 6,13 6,12Z" fill="url(#mkg)"/>','Swim: lane colour, red clear, blue shared (2), dark blue busy (3+), grey not recorded; a swim that changed lane shows both, first length at the anchored edge');
 kk('<path d="M6,12 C6,8 10,5 15,6 C20,7 21,12 19,15 C16,18 9,18 7,15 C6,14 6,13 6,12Z" fill="#64748b"/>','Activities you have not ticked as main: named in the day panel');
 kk('<path d="M13,2 C10,6 16,9 13,12 C10,15 16,18 13,21" stroke="#2f74d0" stroke-width="3.5" stroke-linecap="round" fill="none"/>','Shared edge: a hard day followed by a poor session the next day, in the colour of the hard day: blue run, teal swim, grey anything else');
 kk('<path d="M13,2 C10,6 16,9 13,12 C10,15 16,18 13,21" stroke="#fff" stroke-opacity=".6" stroke-width="6" stroke-linecap="round" fill="none"/><path d="M13,2 C10,6 16,9 13,12 C10,15 16,18 13,21" stroke="#000" stroke-width="3.5" stroke-linecap="round" fill="none"/>','Black edge: a hard day followed by a poor night (a possible recovery deficit)');
 kk('<circle cx="13" cy="11" r="10" fill="#9333ea" fill-opacity=".5"/>','Walking (effort, not rest): steps beyond your usual day (or logged walks)');
 kk('<path d="M4,12 C3,6 9,2 15,3 C21,4 24,9 22,14 C20,19 12,21 7,19 C4,17 4,14 4,12Z" fill="var(--rest)"/><circle cx="13" cy="13" r="2.5" fill="var(--restink)"/>','Rest: the glow widens with recovery');
 kk('<circle cx="13" cy="11" r="10" fill="var(--rest)" fill-opacity=".35"/><circle cx="9" cy="11" r="5" fill="#2f74d0" fill-opacity=".75"/>','Glow: last night’s recovery, spent by the day');
 kk('<path d="M2,2H24V20H2Z" fill="var(--ground)"/><circle cx="13" cy="11" r="5" fill="var(--color-panel)" stroke="var(--thread)" stroke-width="1.6" stroke-dasharray="1.5 2.5"/>','Hole: recovery lagged');
 /* links: a hard day that was followed by a poor next day. Coloured by the hard day's main sport when the
    next session came out poor against its kind; black when the next night was a poor one (a possible recovery deficit). */
 {const ld=days.map(dayMin),hardCut=d3.quantile(ld.filter(v=>v>0).sort(d3.ascending),.7)||Infinity,ag=dash.data('agree'),AG=ag.status==='ok'&&ag.data?ag.data:[];
  const mainOf=d=>{const r=d3.sum(d.runs,q=>sLoad(q.dur,q.hr,q.eff)),w=d3.sum(d.swims,s=>sLoad(s.dur,s.hr,s.eff,SWMAX)),m=d3.sum(d.mob,x=>sLoad(x.min,x.hr||72,x.eff));return r>=w&&r>=m?'run':w>=m?'swim':'mob'};
  const LC={run:'#2f74d0',swim:'#14b8a6',mob:'#94a3b8'},LN={run:'run',swim:'swim',mob:'another activity'};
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
 const lastRun=days.map((x,i)=>[x,i]).filter(x=>x[0].runs.length||x[0].swims.length||x[0].mob.length||x[0].walks.length).slice(-1)[0];pick(st.sel!=null&&days[st.sel]?st.sel:(lastRun?lastRun[1]:days.length-1));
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
