// Courtside scoring: 300 matches on two phones with late and lost messages must always end the same on both.
const E=require('../../js/score-engine.js'),{RULES,play,subsFor,libFor,libOut,waysAt,nums,lastDone,goalOf,ended}=E;const A=require('assert');
const TEAMS=[{name:'A',p:Object.fromEntries([1,2,3,4,6,7,8,9,10,11,12,14].map(n=>[n,'p'+n])),lib:[2,12]},{name:'B',p:Object.fromEntries([1,2,5,6,7,9,10,13,15,18].map(n=>[n,'q'+n])),lib:[1]}];E.setTeams(TEAMS);
let R=11;const rnd=n=>{R=(R*1103515245+12345)%2147483648;return Math.floor(R/65536)%n},pick=a=>a[rnd(a.length)];
const c={matches:0,points:0,merged:0,clash:0,undo:0,bad:0,rules:0,given:0,corr:0};
const look=m=>JSON.stringify({...m,rows:m.rows.map(r=>[r.e.id,r.st,r.score])});
const sound=(m,base)=>{const q=m.set;for(const t of[0,1])if(q.six[t]){A.equal(new Set(q.six[t]).size,6);A(q.subs[t].length<=6);A(q.to[t]<=2);
  if(!q.over&&!m.over)for(const l of TEAMS[t].lib){const i=q.six[t].indexOf(l);A(![1,2,3].includes(i));A(!(i==0&&q.serve==t))}}
 A(m.sets[0]+m.sets[1]==m.done.length);A(Math.max(...m.sets)*2<=m.f.best+1);
 const pts=[0,0];m.rows.filter(r=>r.e.k=='P'&&r.st=='ok').forEach(r=>pts[r.w]++);for(const t of[0,1])A.equal(Object.values(m.stats[t]).reduce((a,p)=>a+p.spike+p.block+p.ace,0)+m.free[t],pts[t]);
 const keys=m.rows.filter(r=>r.e.k=='P'&&r.st=='ok').map(r=>r.e.n+'.'+r.e.r);A.equal(new Set(keys).size,keys.length,'a rally counted twice')};
for(let g=0;g<300;g++){const base=pick([RULES,{best:1,goal:25,last:15,cap:0},{best:5,goal:15,last:11,cap:0},{best:3,goal:21,last:15,cap:23},{best:3,goal:15,last:10,cap:17}]);
 // two phones, each with its own copy; messages arrive late or not for a while
 const ph=[[],[]],q=[[],[]];let clock=1,id=0,on=[true,true];const say=(i,e)=>{const x={id:'p'+i+'-'+id++,by:'p'+i,at:clock+(i?3:0),...e};ph[i].push(x);q[1-i].push(x)};
 const sync=()=>{if(on[0]&&on[1])for(const i of[0,1]){const w=q[i].splice(0);w.sort(()=>rnd(3)-1);ph[i].push(...w)}};
 for(let step=0;step<1500;step++){clock+=rnd(5);if(rnd(40)==0)on[rnd(2)]^=1;if(rnd(2))sync();
  const i=rnd(2),m=play(ph[i],base),s=m.set;if(m.over){on=[true,true];sync();if(play(ph[0],base).over)break;continue}
  let n=s.n,r=s.rally;if(s.over){n++;r=0}
  const six=s.over?[null,null]:s.six,L=[0,1].filter(t=>!six[t]);
  if(L.length){const t=pick(L);say(i,{k:'L',n,r:0,s:t,six:nums(t).filter(x=>!TEAMS[t].lib.includes(x)).sort(()=>rnd(3)-1).slice(0,6)});continue}
  if(s.serve==null){say(i,{k:'V',n,r:0,s:rnd(2)});continue}
  const t=rnd(2),x=pick(s.six[t]),z=rnd(24);
  if(z==0){const u=subsFor(m,t,x),l=u.list.length?u.list:rnd(4)==0?u.ex||[]:[];if(l.length)say(i,{k:'S',n,r,s:t,out:x,in:pick(l),...(!u.list.length&&{ex:1})})}
  else if(z==1){const l=libFor(m,t,x);if(l.length)say(i,{k:'B',n,r,s:t,out:x,in:pick(l)})}
  else if(z==2){if(libOut(m,t))say(i,{k:'b',n,r,s:t})}
  else if(z==3){if(s.to[t]<2)say(i,{k:'T',n,r,s:t,i:s.to[t]+1})}
  else if(z==4){const l=lastDone(m,pick(['all','score','players']));if(l){say(i,{k:'X',n,r,ids:l.ids});c.undo++}}
  else if(z==5){const p=pick(m.rows.filter(r=>r.e.k=='P'&&r.st=='ok').slice(-9).concat(null));if(p){const w=p.e.n==s.n?rnd(2):p.w;say(i,{k:'C',n:p.e.n,r:p.e.r,s:w,h:'only',p:null});c.corr++}}
  else if(z==6&&rnd(12)==0){const f={best:pick([1,3,5]),goal:pick([25,21,15]),last:pick([15,11]),cap:0};if(f.best>=s.n&&Math.max(...m.sets)*2<=f.best&&!ended(f,s.n,s.score)){say(i,{k:'G',n,r,...f});c.rules++}}
  else if(z==7&&rnd(60)==0){say(i,{k:'W',n,r,s:t,all:rnd(2)});c.given++}
  else if(z==8&&m.need.length){const p=pick(m.need),w=rnd(2)?p.w:1-p.w,y=pick(p.six[w]),h=waysAt(p.six,p.srv,w,y).find(h=>(h=='mist')==(w!=p.w));if(h)say(i,{k:'D',n:p.e.n,r:p.e.r,s:p.w,h,p:y})}
  else if(z>8){const e={k:'P',n,r,s:t,...(rnd(2)&&{h:'spike',p:x})};say(i,e);if(rnd(3)==0){say(1-i,{...e,h:undefined,p:undefined});c.merged++}c.points++}
  sound(play(ph[i],base),base)}
 on=[true,true];sync();const a=play(ph[0],base),b=play(ph[1],base);A.equal(look(a),look(b),'phones differ');sound(a,base);c.matches++;c.clash+=a.clash.length;c.bad+=a.rows.filter(r=>r.st=='bad').length}
console.log('both phones always ended with the same match',c);
