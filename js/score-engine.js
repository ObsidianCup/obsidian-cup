/* OBSIDIAN CUP — courtside scoring: the rules and the score, worked out from the notes (pages/score.html).
   Test: node scripts/site-tests/score-engine-test.js */
/* The match is a pile of small notes ("events") from one or more phones. Nothing is ever changed or deleted:
   an undo or a correction is one more note. The screen is worked out from the whole pile, sorted by the
   place in the match and not by when a note arrived, so every phone ends up with the same match.
   Note: {id, by, at, k, n: set, r: points already played in that set, ...}
   P point {s winner, h, p}   D details {s winner, h, p}   C correction {s, h, p}   S substitution {s, out, in, ex}
   B libero in {s, out, in}   b libero out {s}   R real positions {s, six}   T time-out {s, i}   L line-up {s, six}
   V first server {s}   G rules {best, goal, last, cap}   W given {s winner, all}   X taken back {ids}   U put back {ids}
   Q line-up from a captain, waiting for the organiser's check {s, six} or {s, w: 'later'|'org'} */
let TEAMS=[{name:'',p:{},lib:[]},{name:'',p:{},lib:[]}];   // the two teams of the open match: name, players by shirt number, liberos
function setTeams(a){TEAMS=a}
const nums=t=>Object.keys(TEAMS[t].p).map(Number).sort((a,b)=>a-b);
const RULES={best:3,goal:25,last:15,cap:0};
const ORD={G:0,Q:0,L:1,V:2,R:3,S:3,B:3,b:3,T:3,W:4,P:5};
const newSet=n=>({n,score:[0,0],six:[null,null],start:[null,null],subs:[[],[]],gone:[[],[]],lib:[null,null],libAt:[-1,-1],to:[0,0],serve:null,first:null,rally:0,over:false});
const decider=(f,n)=>f.best>1&&n==f.best;
const goalOf=(f,n)=>decider(f,n)?f.last:f.goal;
const ended=(f,n,[x,y])=>{const g=goalOf(f,n),h=Math.max(x,y);return h>=g&&(Math.abs(x-y)>1||(f.cap>g&&h>=f.cap))};
const byTime=(a,b)=>a.at-b.at||(a.id<b.id?-1:1);
function play(events,base=RULES){
 const f={...base},m={f,set:newSet(1),done:[],sets:[0,0],flip:false,over:false,win:null,stats:[{},{}],free:[0,0],rows:[],clash:[],need:[],sent:{}};
 // 1. what was taken back or put back: the latest word counts
 const dead=new Map();for(const e of events.filter(e=>e.k=='X'||e.k=='U').sort(byTime))for(const i of e.ids)dead.set(i,e.k=='X'?e:null);
 const live=events.filter(e=>!dead.get(e.id)),row=(e,x)=>m.rows.push({e,ids:[e.id],...x});
 for(const e of events)if(dead.get(e.id)&&e.k!='D')row(e,{st:'undone',un:dead.get(e.id)});
 // 2. notes about the same rally become one point
 const G=new Map(),grp=e=>{const k=e.n+'.'+e.r;G.has(k)||G.set(k,{P:[],D:[],C:[]});return G.get(k)};
 for(const e of live)if('PDC'.includes(e.k))grp(e)[e.k].push(e);
 const list=live.filter(e=>e.k in ORD&&e.k!='P');
 for(const[k,g]of G){for(const a of[g.P,g.D,g.C])a.sort(byTime);if(!g.P.length)continue;
  const P=g.P[0],c=g.C.at(-1),w=c?c.s:P.s;let d=c;
  if(!c||c.h==null)d=[...g.D,...g.P.filter(e=>e.p!=null)].filter(e=>e.s==w).sort(byTime).at(-1)||g.P.find(e=>e.h&&e.s==w);
  list.push({...P,s:w,h:d?.h||null,p:d?.p??null,d,c,all:[...g.P,...g.D,...g.C],clash:!c&&g.P.some(e=>e.s!=w)})}
 list.sort((a,b)=>a.n-b.n||a.r-b.r||ORD[a.k]-ORD[b.k]||byTime(a,b));
 // 3. play them in order; a note that cannot be right any more is kept in the history but not counted
 const st=(t,p)=>m.stats[t][p]??={spike:0,block:0,ace:0,mist:0};let mid=false;
 const close=()=>{const s=m.set,[x,y]=s.score,w=x>y?0:1;s.over=true;m.sets[w]++;m.done.push([x,y]);if(m.sets[w]*2>f.best){m.over=true;m.win=w}};
 for(const e of list){const t=e.s;let s=m.set;
  const bad=why=>row(e,{st:'bad',why,score:[...m.set.score],...(e.all&&{ids:e.all.map(x=>x.id)})});
  if(m.over){bad('late');continue}
  if(e.k=='Q'){const a=m.sent[e.n]??=[null,null];if(!a[t]||byTime(a[t],e)<0)a[t]=e;if(e.six)row(e,{st:'ok'});continue}
  if(e.n>s.n&&s.over&&e.n==s.n+1&&e.k!='G'){m.set=newSet(s.n+1);m.set.prev=s.start;m.set.pf=s.first;m.set.serve=m.set.first=decider(f,m.set.n)?null:1-s.first;m.flip=!m.flip;mid=false;s=m.set}
  if(e.k=='G'){const x={best:e.best,goal:e.goal,last:e.last,cap:e.cap};if(e.n>s.n&&!s.over){m.later={...x,n:e.n,id:e.id};row(e,{st:'ok',score:[0,0]});continue}
   if(Math.max(...m.sets)*2>x.best||s.n>x.best||(!s.over&&s.rally&&ended(x,s.n,s.score))){bad('rule');continue}
   Object.assign(f,x);row(e,{st:'ok',score:[...s.score]});continue}
  if(e.n!=s.n||s.over){bad('late');continue}
  const ready=s.six[0]&&s.six[1]&&s.serve!=null;
  if(e.k=='L'){if(s.six[t]){row(e,{st:JSON.stringify(s.six[t])==JSON.stringify(e.six)?'same':'bad',why:'line',score:[...s.score]});continue}
   s.six[t]=[...e.six];s.start[t]=[...e.six]}
  else if(e.k=='V'){if(s.serve!=null){row(e,{st:s.first==t?'same':'bad',why:'serve',score:[...s.score]});continue}s.serve=s.first=t}
  else if(!ready){bad('early');continue}
  else if(e.k=='R'){s.six[t]=[...e.six];s.lib[t]=null}
  else if(e.k=='T'){if(e.i<=s.to[t]){row(e,{st:'same',score:[...s.score]});continue}if(s.to[t]>=2){bad('to');continue}s.to[t]++}
  else if(e.k=='S'){const a=s.six[t],q=subsFor(m,t,e.out);
   if(!a.includes(e.out)&&a.includes(e.in)){row(e,{st:'same',score:[...s.score]});continue}
   if(!a.includes(e.out)||!(q.list.includes(e.in)||(e.ex&&q.ex?.includes(e.in)))){bad('sub');continue}
   a[a.indexOf(e.out)]=e.in;if(e.ex&&!q.list.includes(e.in))s.gone[t].push(e.out);else s.subs[t].push([e.out,e.in])}
  else if(e.k=='B'){const a=s.six[t],o=s.lib[t];if(o?.n==e.in){row(e,{st:'same',score:[...s.score]});continue}
   if(!a.includes(e.out)||!libFor(m,t,e.out).includes(e.in)){bad('lib');continue}
   a[a.indexOf(e.out)]=e.in;s.lib[t]={n:e.in,for:o?o.for:e.out};s.libAt[t]=s.rally}
  else if(e.k=='b'){const a=s.six[t],o=s.lib[t];if(!o){row(e,{st:'same',score:[...s.score]});continue}if(!libOut(m,t)){bad('lib');continue}a[a.indexOf(o.n)]=o.for;s.lib[t]=null;s.libAt[t]=s.rally}
  else if(e.k=='W'){const need=()=>{const g=goalOf(f,m.set.n);m.set.score[t]=Math.max(g,m.set.score[1-t]+(m.set.score[1-t]>=g-1?2:0));if(f.cap>g)m.set.score[t]=Math.min(m.set.score[t],Math.max(f.cap,g))};need();row(e,{st:'ok',score:[...s.score]});close();
   while(e.all&&!m.over){m.set=newSet(m.set.n+1);need();close()}continue}
  else if(e.k=='P'){const before=s.six.map(x=>[...x]),srv=s.serve;let h=e.h,p=e.p,lost=false;
   if(p!=null&&!waysAt(before,srv,h=='mist'?1-t:t,p).includes(h)){lost=true;h=p=null}
   s.score[t]++;s.rally=e.r+1;if(p!=null)st(h=='mist'?1-t:t,p)[h]++;if(h=='mist'||p==null)m.free[t]++;
   let note=null;if(s.serve!=t){s.serve=t;const a=s.six[t];a.push(a.shift());const L=s.lib[t];
    if(L&&a[3]==L.n){a[3]=L.for;s.lib[t]=null;s.libAt[t]=s.rally;note={k:'libout',t,n:L.n,back:L.for}}}
   if(ended(f,s.n,s.score)){close()}
   else if((decider(f,s.n)||f.best==1)&&!mid&&Math.max(...s.score)>=Math.ceil(goalOf(f,s.n)/2)){mid=true;m.flip=!m.flip;note={...note,ends:1}}
   const r={st:'ok',score:[...s.score],six:before,srv,w:t,h,p,lost,note,ids:e.all.map(x=>x.id),more:e.all.length>1,clash:e.clash,fixed:e.c};
   row(e,r);if(e.clash)m.clash.push(m.rows.at(-1));if(h==null&&!e.c)m.need.push(m.rows.at(-1));continue}
  row(e,{st:'ok',score:[...s.score]})}
 m.rows.sort((a,b)=>a.e.n-b.e.n||a.e.r-b.e.r||ORD[a.e.k]-ORD[b.e.k]||byTime(a.e,b.e));
 return m}
/* official rules: 6 substitutions a set; a starter comes back once, only for the player who replaced them */
function subsFor(m,t,x){const s=m.set,L=s.lib[t];
 if(TEAMS[t].lib.includes(x))return{list:[],why:'lib'};
 const off=n=>!s.six[t].includes(n)&&!(L&&L.for==n)&&!s.gone[t].includes(n)&&!TEAMS[t].lib.includes(n),bench=nums(t).filter(off);
 if(s.subs[t].length>=6)return{list:[],why:'six',ex:bench};
 const inn=s.subs[t].find(([,i])=>i==x),out=s.subs[t].some(([o])=>o==x);
 if(inn&&!s.start[t].includes(x))return off(inn[0])&&!out?{list:[inn[0]]}:{list:[],why:'used',ex:bench};
 if(out)return{list:[],why:'used',ex:bench};
 const used=new Set(s.subs[t].flat()),l=bench.filter(n=>!s.start[t].includes(n)&&!used.has(n));
 return l.length?{list:l}:{list:[],why:'none',ex:bench}}
/* liberos: back row only, never the server, one whole rally between two libero changes */
function libFor(m,t,x){const s=m.set,i=s.six[t].indexOf(x),L=s.lib[t];if(s.libAt[t]==s.rally&&s.rally>0)return[];
 if(L)return x==L.n?TEAMS[t].lib.filter(n=>n!=L.n):[];
 if(![0,4,5].includes(i)||(i==0&&s.serve==t))return[];return TEAMS[t].lib}
const libOut=(m,t)=>!!m.set.lib[t]&&!(m.set.libAt[t]==m.set.rally&&m.set.rally>0);
function waysAt(six,serve,t,x){const i=six[t].indexOf(x);if(i<0)return[];const w=['spike'];if([1,2,3].includes(i))w.push('block');if(i==0&&serve==t)w.unshift('ace');w.push('mist');return w}
/* what the Undo button takes back: the last thing in the match that this job is about */
function lastDone(m,role){if(role=='players')return m.rows.map(r=>r.st=='ok'&&r.e.d?.k=='D'&&!r.fixed?{...r,ids:[r.e.d.id],e:{...r.e,by:r.e.d.by,all:[r.e.d]}}:r).filter(r=>r.st=='ok'&&('SBbR'.includes(r.e.k)||r.e.d?.k=='D')).at(-1)||null;
 const ok={all:'GLVRSBbTWP',score:'GLVRTWP'}[role];
 return m.rows.filter(r=>r.st=='ok'&&ok.includes(r.e.k)).at(-1)||null}
if(typeof module!='undefined')module.exports={get TEAMS(){return TEAMS},setTeams,RULES,play,subsFor,libFor,libOut,waysAt,nums,lastDone,goalOf,ended};
