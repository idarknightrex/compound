const S=require('../sync.js'),A=require('assert');let n=0;const ok=(a,b,m)=>{A.deepStrictEqual(a,b,m);n++};const T=1798000000000;
// two copies of the same settings
const leg={hrMax:178,name:'A',blocks:[{name:'Old',type:'building',from:'2026-01-01',to:'2026-02-01'},{name:'Now',type:'building',from:'2026-02-02'}],shoes:{X:'#111',Y:'#222'},shoeInfo:{Y:{cold:true}},main:[],savedAt:new Date(T).toISOString()};
const cl=o=>JSON.parse(JSON.stringify(o));
const edit=(s,fn,t)=>{const b=cl(s),a=cl(s);fn(a);return S.stampSettings(s,b,a,t)};
let phone=S.mergeSettings(null,leg,T),lap=cl(leg);ok(S.sameItems(phone,leg),true,'first import');
phone=edit(phone,s=>{s.shoes.Z='#333';s.shoeInfo.Z={rot:true}},T+10);
lap=edit(lap,s=>{s.blocks[1].type='recovery';s.blocks.splice(0,1);s.main=['Walking']},T+20);
let p2=S.mergeSettings(phone,cl(lap),T+20),l2=S.mergeSettings(lap,cl(phone),T+10);
ok(S.sameItems(p2,l2),true,'converge');ok(p2.shoeInfo.Z.rot,true);ok(p2.blocks.length,1);ok(p2.blocks[0].type,'recovery');ok(p2.main,['Walking']);
// stale copy cannot bring back a deleted block, or undo
ok(S.mergeSettings(p2,cl(phone),T+99).blocks.length,1,'tombstone');ok(S.sameItems(S.mergeSettings(p2,cl(leg),T+999),p2),true,'old legacy file changes nothing');
// clearing a value travels
let c=edit(p2,s=>{delete s.hrMax},T+30);ok(S.mergeSettings(l2,cl(c),T+30).hrMax,undefined);
// new device that only opened the panel does not overwrite
let fresh=S.stampSettings(null,{shoes:{X:'#999'},shoeInfo:{}},{shoes:{X:'#999'},shoeInfo:{},name:'B'},T+500);let fm=S.mergeSettings(fresh,cl(p2),T+20);ok(fm.shoes.X,'#111');ok(fm.name,'B');
// hand edit
let h=cl(p2);h.hrMax=180;ok(S.mergeSettings(p2,h,T+700).hrMax,180);
// idempotent
ok(S.mergeSettings(p2,cl(p2),T+800).edits,p2.edits);
// notes
const L=[{date:'2026-12-20',kind:'run',shoe:'Ghost',start:''}];
let ph=S.upsertNotes(L,[{date:'2026-12-20',kind:'run',start:'07:10',effort:'3'}],T+1),la=S.upsertNotes(L,[{date:'2026-12-20',kind:'run',start:'07:10',note:'icy'}],T+2);
let a=S.mergeNotes(ph,la,0,0),b=S.mergeNotes(la,ph,0,0);ok(a.length,1);ok(S.sameNotes(a,b),true);ok([a[0].shoe,a[0].effort,a[0].note],['Ghost','3','icy']);
// the reported bug: newer file with blank shoe
ok(S.mergeNotes([{date:'2026-12-25',kind:'run',shoe:'Speedgoat'}],[{date:'2026-12-25',kind:'run',shoe:''}],1,9e15)[0].shoe,'Speedgoat');
// deliberate clear travels, stale does not restore it
let cl1=S.upsertNotes(a,[{date:'2026-12-20',kind:'run',start:'07:10',shoe:''}],T+9);ok(S.mergeNotes(a,cl1,0,0)[0].shoe,'');ok(S.mergeNotes(cl1,a,0,9e15)[0].shoe,'');
// two sessions same day stay apart
ok(S.mergeNotes([{date:'d',kind:'run',start:'07:00',shoe:'A'}],[{date:'d',kind:'run',start:'17:00',shoe:'B'}],0,1).length,2);
// hand edit in csv
let hn=cl(a);hn[0].effort='7';ok(S.mergeNotes(a,hn,0,T+50)[0].effort,'7');
// a shoe's km so far: old figures take the time they were entered, new ones keep their own date, both travel
const od={timeZone:'UTC',shoeInfo:{G:{before:577}},edits:{'shoe:G':Date.parse('2026-12-26T14:46:15Z')},savedAt:'2026-12-26T15:00:00Z'};
ok(S.shoeAsOf(od,'G'),'2026-12-26T14:46');ok(S.shoeAsOf({shoeInfo:{G:{before:5,asOf:'2026-01-02T23:59'}}},'G'),'2026-01-02T23:59');ok(S.shoeAsOf({shoeInfo:{G:{}}},'G'),undefined);
const nw={timeZone:'UTC',shoeInfo:{G:{before:588,asOf:'2026-12-27T16:00'}},edits:{'shoe:G':Date.parse('2026-12-27T16:00:00Z')},savedAt:'2026-12-27T16:00:00Z'};
ok(S.mergeSettings(od,cl(nw),0).shoeInfo.G,{before:588,asOf:'2026-12-27T16:00'});ok(S.mergeSettings(nw,cl(od),9e15).shoeInfo.G,{before:588,asOf:'2026-12-27T16:00'});
// blocks: old type names are the new ones, and purpose and archive travel with the block
const o1={blocks:[{name:'B',type:'building',from:'2026-01-01'}]},n1={blocks:[{name:'B',type:'build',from:'2026-01-01'}]};ok(S.sameItems(o1,n1),true,'old type name is not a change');
ok(['injured','maintaining','nonsense',undefined,'returning'].map(S.blockType),['injury','maintain','build','build','returning']);
const b1=S.stampSettings(null,{},o1,T),b2=edit(b1,s=>{s.blocks[0].why='steady';s.blocks[0].arch={at:'2026-02-01',v:'x',note:'went well',sum:{days:9}}},T+60);
ok(S.mergeSettings(b1,cl(b2),T).blocks[0].arch.note,'went well');ok(S.mergeSettings(b2,cl(b1),T+9e9).blocks[0].arch.sum.days,9,'an older copy does not remove an archive');
console.log(n+' sync checks passed');
