/* ============================================
   OBSIDIAN CUP — courtside scoring (pages/score.html)
   The rules and the score: js/score-engine.js. Words: js/score-words.js.
   Who may see and do what is decided by the database: supabase/migrations/046_match_scoring.sql.
   Every tap is one small note. It is kept on the phone first and sent when there is signal,
   so a match goes on without internet and two phones can work on the same match.
   ============================================ */
{
const $=s=>document.querySelector(s),dg=$('#dg'),ls={get(k,d){try{return JSON.parse(localStorage.getItem(k))??d}catch{return d}},set(k,v){try{localStorage.setItem(k,JSON.stringify(v))}catch{}},del(k){try{localStorage.removeItem(k)}catch{}},keys(p){try{return Object.keys(localStorage).filter(k=>k.startsWith(p))}catch{return[]}}};
const rid=()=>{const c='abcdefghijkmnpqrstuvwxyz23456789';return[...crypto.getRandomValues(new Uint8Array(8))].map(x=>c[x%32]).join('')};
let L=ocLang(),myName=ls.get('ocs:name',''),page='wait',tab=0,filt=0,cur=null,edit=null,rf=null,note='',tick,tEnd=0,subNow=false,lastOwn=0,arrived=null,pop=null;
let me;try{me=sessionStorage.ocsme||(sessionStorage.ocsme=rid())}catch{me=rid()}
const t=k=>SCORE_WORDS[L][k],num=x=>L=='bn'?String(x).replace(/\d/g,d=>'০১২৩৪৫৬৭৮৯'[d]):String(x),f=(s,o)=>s.replace(/\{(\w)\}/g,(_,x)=>o[x]);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>`&#${c.charCodeAt(0)};`),tn=s=>TEAMS[s].name,nm=(s,n)=>(num(n)+' '+(TEAMS[s].p[n]||'')).trim();   // names in TEAMS are already safe for HTML
/* ---------- the open match ---------- */
let db=null,uid='',lvl='',card=null,pile=new Map(),out=[],seq=0,rev=0,phones=[],myRole='all',dbState='link',busy=false,fails=0,timer,skew=0;
const CK=id=>`ocs:${uid}:${id}`,UK=()=>CK(cur)+':'+me,RK=()=>CK(cur)+'!role';
const int=x=>Number.isInteger(x)&&x>=0&&x<=999,side=x=>x===0||x===1;
const okR=x=>x&&[1,3,5].includes(x.best)&&int(x.goal)&&x.goal>=5&&int(x.last)&&x.last>=5&&int(x.cap);
const has=(s,n)=>TEAMS[s].p[n]!=null;
const okE=e=>e&&typeof e.id=='string'&&Number.isFinite(e.at)&&int(e.n)&&int(e.r)&&/^[PDCSBbRTLVGWXUQ]$/.test(e.k)&&('GXU'.includes(e.k)||side(e.s))&&
 (!('LR'.includes(e.k)||(e.k=='Q'&&!['later','org'].includes(e.w)))||(Array.isArray(e.six)&&e.six.length==6&&new Set(e.six).size==6&&e.six.every(x=>has(e.s,x))))&&(!'SB'.includes(e.k)||(has(e.s,e.in)&&has(e.s,e.out)))&&
 (e.p==null||(int(e.p)&&(has(0,e.p)||has(1,e.p))))&&(e.h==null||['spike','block','ace','mist','only'].includes(e.h))&&(!'XU'.includes(e.k)||(Array.isArray(e.ids)&&e.ids.every(i=>typeof i=='string')))&&(e.k!='G'||okR(e));
const role=()=>lvl.startsWith('cap')?lvl:myRole;
const events=()=>[...pile.values()].filter(okE);
const state=()=>play(events(),card.base);
const pname=by=>esc(by==me?myName||t('nameh'):phones.find(p=>p.id==by)?.name||t('nameh'));
const waiting=()=>out.length;
/* names on the court: the first name, with an initial if two players share it */
const TITLE=/^(md|mohammad|mohammed|muhammad|mohd|mst|mosammat|most|sheikh|syed|mr|ms|mrs)\.?\s+(?=\S)/i;
function setCard(c){card=c;lvl=c.lvl;setTeams(c.teams.map(x=>{const l=(x.p||[]).map(p=>{const w=String(p.name||'').trim().replace(TITLE,'').split(/\s+/);return{n:p.n,a:w[0]||'',b:w[1]?.[0]||''}}),p={};
 for(const q of l)p[q.n]=esc(l.filter(z=>z.a==q.a).length>1&&q.b?q.a+' '+q.b:q.a);return{name:esc(x.name),p,lib:(x.p||[]).filter(p=>p.l).map(p=>p.n)}}))}
function keep(){if(cur)ls.set(CK(cur),{card,rev,seq,phones,ev:[...pile.values()].filter(e=>!out.includes(e))})}
const keepOut=()=>out.length?ls.set(UK(),out):ls.del(UK());
/* one call sends the new notes of this phone and brings the notes of the others */
async function sync(){clearTimeout(timer);if(!cur||busy)return;if(!db){timer=setTimeout(sync,4000);return}busy=true;
 const id=cur,send=out.slice(0,250),z=role().startsWith('cap')||!pile.size||send.length<out.length?null:result(),stop=new AbortController(),late=setTimeout(()=>stop.abort(),9000),t0=Date.now();let r;
 try{r=await db.rpc('score_sync',{p_match:id,p_phone:me,p_since:seq,p_rev:rev,p_notes:send,p_name:myName,p_role:role(),p_res:z}).abortSignal(stop.signal)}catch(e){r={error:e}}
 clearTimeout(late);busy=false;if(id!=cur){if(cur)sync();return}
 if(r.error||!r.data){fails++;if(/not_allowed/.test(r.error?.message||'')){ls.del(CK(id));cur=null;page='list';msg=t('lost2');loadList();return draw()}
  const was=dbState;dbState=/JWT|not_signed_in|permission denied/i.test(r.error?.message||'')?'login':'off';if(was!=dbState)softDraw();timer=setTimeout(sync,Math.min(2000*2**Math.min(fails,3),12000));return}
 const d=r.data;fails=0;skew=d.now-(t0+Date.now())/2;let news=null,ch=dbState!='ok'||send.length>0;dbState='ok';
 if(d.match){setCard(d.match);rev=d.rev;ch=true}
 if(send.length){const gone=new Set(send.map(e=>e.id));out=out.filter(e=>!gone.has(e.id));for(const i of d.no)pile.delete(i);if(d.no.length&&role().startsWith('cap'))note=t('refused');
  for(const k of ls.keys(CK(id)+':')){const l=(ls.get(k,[])||[]).filter(e=>!gone.has(e.id));l.length?ls.set(k,l):ls.del(k)}}
 for(const e of d.notes)if(!pile.has(e.id)||pile.get(e.id).by!=e.by){if(e.k=='P'&&e.by!=me&&seq)news=e;pile.set(e.id,e);ch=true}
 if(news)arrived={at:Date.now(),e:news};seq=d.seq;if(JSON.stringify(phones)!=JSON.stringify(d.phones)){phones=d.phones;ch=true}
 if(ch){keep();softDraw()}
 timer=setTimeout(sync,out.length?50:document.hidden?15000:lvl.startsWith('cap')?4000:2000)}
const kick=()=>{if(!busy)sync();else{clearTimeout(timer);const w=setInterval(()=>{if(!busy){clearInterval(w);sync()}},60)}};
addEventListener('online',kick);document.addEventListener('visibilitychange',()=>{if(!document.hidden){if(cur){kick();wake()}else if(page=='list')loadList()}});
const result=()=>{const z=state();return z.done.map(d=>d.join('–')).join(', ')+(z.over?'|'+z.win:'')};
function open(id){cur=id;arrived=null;tab=0;edit=rf=null;note=msg='';subNow=false;pile=new Map();seq=rev=0;phones=[];fails=0;out=[];
 const c=ls.get(CK(id)),x=list.find(m=>m.id==id);if(c?.card){setCard(c.card);seq=c.seq;rev=c.rev;phones=c.phones||[];for(const e of c.ev)pile.set(e.id,e)}else if(x)setCard(x);
 for(const k of ls.keys(CK(id)+':'))for(const e of ls.get(k,[])||[])if(!out.some(o=>o.id==e.id)){out.push(e);pile.set(e.id,e)}
 myRole=ls.get(RK(),'all');page=!lvl.startsWith('cap')&&!ls.get(RK())?'job':'match';kick();draw();scrollTo(0,0);wake()}
/* the screen stays on during a match; some phones only allow it after a tap, and let go of it when another app comes in front */
let lamp=null;async function wake(){if(lamp&&!lamp.released||document.hidden)return;try{lamp=await navigator.wakeLock?.request('screen')}catch{}}
addEventListener('pointerup',()=>{if(cur&&page=='match')wake()});
/* ---------- adding a note ---------- */
function put(e){const m=state(),x={id:me+'-'+Date.now().toString(36)+rid().slice(0,3),by:me,at:Math.round(Date.now()+skew),n:m.set.n,r:m.set.rally,...e};pile.set(x.id,x);out.push(x);keepOut()}
function say(e){put(e);note='';if(e.k=='P'){pop=e.s;navigator.vibrate?.(15)}kick();if(dg.open)dg.close();draw()}
function point(e,sure){const now=Date.now();if(now-lastOwn<600)return;
 if(!sure&&e.r==null&&arrived&&now-arrived.at<6000){const a=arrived.e;return show(`<h1>${f(t('dup'),{n:pname(a.by),t:tn(a.s)})}</h1><button class="go" data-a="close">${t('dup1')}</button><button class="go g2" data-new="${e.s}">${t('dup2')}</button>`)}
 lastOwn=now;arrived=null;say({k:'P',...e})}
/* ---------- words for one line ---------- */
const rul=x=>f(t('rul')[x.best],{g:num(x.goal),l:num(x.last)})+(x.cap>x.goal?', '+f(t('cap1'),{n:num(x.cap)}).toLowerCase():'');
function txt(r){const e=r.e,s=e.s;if(e.k=='P'){const w=r.w??s,h=r.st=='ok'?r.h:e.h,p=r.st=='ok'?r.p:e.p;return f(t('P')[p!=null?h:'only'],{p:p!=null?nm(h=='mist'?1-w:w,p):''})+' · '+tn(w)}
 if(e.k=='C')return t('fx');if(e.k=='G')return f(t('G'),{x:rul(e)});if(e.k=='W')return f(t(e.all?'W1':'W0'),{t:tn(s)});
 return f(t({S:e.ex?'Sx':'S',T:'Tt'}[e.k]||e.k),{t:tn(s),a:e.out?nm(s,e.out):'',b:e.in?nm(s,e.in):''})}
/* ---------- pieces ---------- */
const show=h=>{dg.innerHTML=h;if(!dg.open)dg.showModal();dg.scrollTop=0};
const pn=(s,n)=>TEAMS[s].p[n]||'';
const chip=(s,x,at,on)=>`<button class="pl" ${at} ${on!=null?`aria-pressed="${on}"`:''}><strong>${num(x)}</strong><span>${pn(s,x)}</span></button>`;
const LE=[4,3,5,2,0,1],RI=[1,0,2,5,3,4];
function court(six,srv,left,cls,go){const g=(s,o)=>`<div class="h k${s}">${o.map(i=>{const n=six[s][i],l=TEAMS[s].lib.includes(n),v=i==0&&srv==s;return`<button class="pl ${v?'sv':''} ${l?'lb':''}" data-${go}="${s},${n}" data-who="${s},${n}" ${cls?'tabindex="-1"':''}><strong>${num(n)}</strong><span>${pn(s,n)}</span>${v?`<span class="tg">${t('serve')}</span>`:l?`<span class="tg">${t('lib')}</span>`:''}</button>`}).join('')}</div>`;return`<div class="ct ${cls||''}">${g(left,LE)}${g(1-left,RI)}</div>`}
/* which team is on the left: the match knows when ends are changed, and this phone can swap them for whoever stands on the other side */
const FK=()=>CK(cur)+'!flip',left=m=>(m.flip!=!!ls.get(FK(),false))?1:0;
const ARR='<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 7h13M16 3l4 4-4 4M17 17H4M8 13l-4 4 4 4"/></svg>',swap=()=>`<button class="to sw" data-a="flip">${ARR}${t('swap')}</button>`;
function scores(m,cls,tap){const s=m.set,a=left(m);return`<div class="two ${cls}">${[a,1-a].map(x=>`<${tap?'button':'div'} class="bg k${x} ${pop===x?'pop':''}" ${tap?`data-one="${x}" aria-label="${f(t('add'),{t:tn(x)})}, ${num(s.score[x])}"`:''} data-who="t${x}"><b>${tn(x)}</b><span class="n">${num(s.score[x])}</span><small>${f(t('won'),{n:num(m.sets[x])})}${s.serve==x?` · <u>${t('serve')}</u>`:''}</small></${tap?'button':'div'}>`).join('')}</div>`}
const touts=m=>{const a=left(m),b=x=>`<button class="to" data-to="${x}" aria-label="${f(t('tleft'),{t:tn(x),n:num(m.set.to[x])})}">${t('tout')} <i class="${m.set.to[x]>0?'x':''}"></i><i class="${m.set.to[x]>1?'x':''}"></i></button>`;return`<div class="two mid">${b(a)}<button class="to" data-a="flip" aria-label="${t('swap')}" title="${t('swap')}">${ARR}</button>${b(1-a)}</div>`};
/* rules form, for a new match and for changes */
function form(x,m){const o=(k,v,l)=>`<button data-r="${k},${v}" aria-pressed="${x[k]==v}">${l}</button>`,step=(k)=>`<div class="st"><button data-st="${k},-1" aria-label="−">−</button><output>${num(x[k])}</output><button data-st="${k},1" aria-label="+">+</button><div class="op" style="margin:0 0 0 6px">${(k=='goal'?[25,21,15]:[15,10]).map(v=>o(k,v,num(v))).join('')}</div></div>`;
 return`<h2>${t('sets')}</h2><div class="op">${[1,3,5].map(v=>o('best',v,t('b'+v))).join('')}</div><h2>${t('goal')}</h2>${step('goal')}${x.best>1?`<h2>${t('last')}</h2>${step('last')}`:''}<h2>${t('cap')}</h2><div class="op">${o('cap',0,t('cap0'))}${o('cap',x.goal+2,f(t('cap1'),{n:num(x.goal+2)}))}</div>${x.best!=3||x.goal!=25||x.last!=15||x.cap?`<p class="nt">${t('site')}</p>`:''}`}
/* ---------- pages ---------- */
let list=[],isOrg=false,helper=false,msg='',evs=null,mf=null,rl=null,hp=null,factor=null,stale=false;
const jn=r=>r.startsWith('cap')?f(t('cap_'),{t:tn(+r[3])}):t('jobs')[r];
const day=(a,o)=>new Intl.DateTimeFormat(L=='bn'?'bn-BD':'en-GB',{timeZone:'Asia/Dhaka',...o}).format(new Date(a)),dhaka=a=>new Date(+new Date(a)+216e5).toISOString().slice(0,10);
const clock12=a=>{if(L!='bn')return day(a,{hour:'numeric',minute:'2-digit',hour12:true});const h=+new Date(+new Date(a)+216e5).getUTCHours();return(h<4?'রাত ':h<6?'ভোর ':h<12?'সকাল ':h<15?'দুপুর ':h<18?'বিকেল ':h<20?'সন্ধ্যা ':'রাত ')+day(a,{hour:'numeric',minute:'2-digit',hour12:true}).replace(/\s?[AP]M/i,'')};
const back=(a,l)=>`<div class="hd"><button class="tx" data-a="${a}">‹ ${l}</button></div>`,warn=()=>msg?`<p class="nt" role="status">${esc(msg)}</p>`:'';
const fd=(k,l,x)=>`<label class="fd"><span>${l}</span>${x}</label>`;
/* the line under a match: is it ready? */
function ready(x){if(x.practice||(x.res||'').includes('|'))return'';const q=s=>({six:t('q6'),lock:t('ql'),later:t('qlater'),org:t('qorg')}[s]||t('qno'));
 if(x.lvl.startsWith('cap')){const o=x.teams[+x.lvl[3]];return`<small class="${['six','lock'].includes(o.q)?'y':''}">${f(t('mine_'),{x:q(o.q)})}</small>`}
 return x.teams.map(o=>`<small class="${['six','lock'].includes(o.q)?'y':''}">${esc(o.name)}: ${q(o.q)}${o.nonum?.length?`<br><span class="warn">${f(t('nonum'),{x:o.nonum.map(p=>esc(p.name)).join(', ')})}</span>`:''}</small>`).join('')}
const PG={
wait(){return`<p class="m" style="padding:40px 0;text-align:center" role="status">${t('sig').link}</p>`},
login(){return`<h1 style="margin-top:32px">${t('login')}</h1><p class="s">${t('logind')}</p><a class="go" href="account.html">${t('logb')}</a><button class="tx u" style="margin-top:16px" data-a="lang">${t('lang')}</button>`},
code(){return`<h1 style="margin-top:32px">${t('two2')}</h1><p class="s">${t(factor?'two2d':'setup')}</p>${warn()}${factor?`<form data-form="mfa">${fd('c','<span class="vh">'+t('two2d')+'</span>',`<input id="mc" inputmode="numeric" autocomplete="one-time-code" maxlength="6">`)}<button class="go">${t('two2b')}</button></form>`:`<a class="go" href="admin.html">${t('org')}</a>`}<button class="go g2" data-a="skipm">${t('skipm')}</button>`},
list(){const over=x=>(x.res||'').includes('|'),now=dhaka(Date.now()),live=x=>!over(x)&&(x.started||(x.at&&dhaka(x.at)<=now)),g=[['now',list.filter(live)],['soon',list.filter(x=>!live(x)&&!over(x))],['past',list.filter(over).reverse()]];
 const one=x=>`<div class="lc"><button class="li" data-open="${esc(x.id)}"><b>${esc(x.teams[0].name)} – ${esc(x.teams[1].name)}</b><span class="m">${[x.practice?t('pr'):'',x.at?day(x.at,{weekday:'short',day:'numeric',month:'short'})+', '+clock12(x.at):x.practice?'':t('nodate'),x.court,x.label,x.cat].filter(Boolean).map(esc).join(' · ')}</span>${x.res?.split('|')[0]?`<span class="s">${num(esc(x.res.split('|')[0]))}</span>`:''}${ready(x)}</button>${x.lvl=='org'?`<button class="tx rm" data-rmv="${esc(x.id)}" aria-label="${t('del1')}: ${esc(x.teams[0].name)} – ${esc(x.teams[1].name)}">${t('del1')}</button>`:''}</div>`;
 return`<div class="hd"><span></span><button class="tx" data-a="lang">${t('lang')}</button></div><h1 style="margin-top:0">${t('title')}</h1>${warn()}${stale?`<p class="nt">${t(navigator.onLine?'down':'off2')}</p>`:''}${list.length?'':`<p class="s">${t(isOrg||helper?'none':'nonec')}</p>`}${isOrg?`<button class="go" data-ed="">${t('nw')}</button><div class="two" style="margin-top:8px"><button class="to" data-a="prac">${t('pr')}</button><button class="to" data-a="helpers">${t('help')}</button></div>`:''}
 ${g.map(([k,l])=>l.length?`<h2>${t(k)}</h2>${l.map(one).join('')}`:'').join('')}${isOrg?'':`<h2>${t('havec')}</h2><form data-form="join">${fd('c',t('codel'),`<input id="jc" autocomplete="off" autocapitalize="characters" maxlength="14" placeholder="S-">`)}<button class="go g2">${t('join')}</button></form>`}`},
/* organiser: a new match, or changing one */
form(){const cats=(evs||[]).flatMap(e=>e.event_categories.map(c=>({...c,ev:e,teams:e.teams.filter(x=>x.category_id==c.id&&!['withdrawn','waitlist'].includes(x.status))}))).filter(c=>c.teams.length>1),c=cats.find(c=>c.id==mf.cat),op=(l,v)=>`<option value="">${t('pick')}</option>`+l.map(([a,b])=>`<option value="${a}" ${a==v?'selected':''}>${esc(b)}</option>`).join('');
 return back(mf.id?'backm':'list',t(mf.id?'back':'matches'))+`<h1>${t(mf.id?'edit':'nw')}</h1>${warn()}${mf.practice?'':cats.length||!evs?`${mf.started?`<p class="nt">${t('mst')}</p>`:`${fd('cat',t('cat'),`<select data-m="cat">${op(cats.map(c=>[c.id,c.ev.name+', '+c.name]),mf.cat)}</select>`)}${c?fd('a',t('t1'),`<select data-m="a">${op(c.teams.map(x=>[x.id,x.name]),mf.a)}</select>`)+fd('b',t('t2'),`<select data-m="b">${op(c.teams.filter(x=>x.id!=mf.a).map(x=>[x.id,x.name]),mf.b)}</select>`):''}`}
 ${fd('at',t('when'),`<input type="datetime-local" data-m="at" value="${esc(mf.at)}">`)}${fd('court',t('court'),`<input data-m="court" maxlength="30" value="${esc(mf.court)}">`)}${fd('label',t('label'),`<input data-m="label" maxlength="60" value="${esc(mf.label)}">`)}`:`<p class="nt">${t('noteams')}</p>`}
 ${mf.started?'':form(rf)}<button class="go" data-a="mksave">${t('save')}</button>${mf.id?`<button class="go g2" data-a="del">${t('del')}</button>`:''}`},
/* organiser: the team list of this match */
roster(){return back('backm',t('back'))+`<h1>${f(t('lst'),{t:tn(rl.s)})}</h1><p class="s">${t(card.started?'lstl':'lstd')}</p>${warn()}${rl.rows.map((x,i)=>`<div class="rw"><input inputmode="numeric" maxlength="2" data-rn="${i}" aria-label="${t('num')}" value="${x.n??''}" ${x.old&&card.started?'readonly':''}><input data-rp="${i}" aria-label="${t('pname')}" maxlength="60" value="${esc(x.name)}" ${x.id||(x.old&&card.started)?'readonly':''}>${x.old&&card.started?`<span class="m">${x.l?t('lib'):''}</span>`:`<button data-lt="${i}" aria-pressed="${!!x.l}">${t('lib')}</button>`}</div>`).join('')}<button class="go g2" data-a="radd">${t('add1')}</button><button class="go" data-a="rsave">${t('save')}</button>${card.teams[rl.s].own&&!card.started&&!card.practice?`<button class="go g2" data-a="rweb">${t('web')}</button>`:''}`},
helpers(){return back('list',t('matches'))+`<h1>${t('help')}</h1><p class="s">${t('helpd')}</p>${warn()}${(hp||[]).map(e=>`<h2>${esc(e.name)}</h2>${e.x.code?`<p class="cd">${esc(e.x.code)}</p>`:''}<button class="go ${e.x.code?'g2':''}" data-hc="${e.id}">${t(e.x.code?'mkn':'mkc')}</button>${e.x.helpers.map(h=>`<div class="ln"><span>${esc(h.name)}</span><button class="tx u" data-hx="${e.id}|${h.id}">${t('out')}</button></div>`).join('')||`<p class="m" style="margin-top:10px">${t('nohel')}</p>`}`).join('')||(hp?`<p class="nt">${t('noteams')}</p>`:PG.wait())}`},
job(){const o=phones.some(d=>d.id!=me&&d.on&&d.role=='score');return back('list',t('matches'))+`<h1>${t('job')}</h1><label class="m" for="nm">${t('name')}</label><input type="text" id="nm" maxlength="24" autocomplete="off" value="${esc(myName)}">${['all','score','players'].map(r=>`<button class="li" data-job="${r}"><b>${t('jobs')[r]}</b><span class="m">${t('jobd')[r]}</span></button>`).join('')}${o?`<p class="nt">${t('two')}</p>`:''}`},
match(){const m=state(),s=m.set,r=role(),w=waiting(),sig=dbState=='off'||dbState=='login'?'off':dbState=='ok'?'on':'';
 const hd=`<div class="hd"><button class="tx" data-a="list" aria-label="${t('matches')}">‹ ${t('matches')}</button><span>${m.over?'':s.over?f(t('set'),{n:num(s.n+1)}):f(t('set'),{n:num(s.n)})+', '+f(t('to'),{n:num(goalOf(m.f,s.n))})}</span><button class="jb" ${r.startsWith('cap')?'':'data-a="job"'} aria-label="${jn(r)}. ${t('sig')[dbState]}"><i class="${sig}"></i>${r.startsWith('cap')?tn(+r[3]):jn(r)}</button></div>`;
 return hd+(dbState=='off'&&(w||fails>1)?`<p class="nt a" role="status">${w?f(t('sig').wait,{n:num(w)}):t('sig').off}</p>`:dbState=='login'?`<p class="nt a">${t('sig').login} <a href="account.html" class="warn">${t('logb')}</a></p>`:'')+[r.startsWith('cap')?capt:main,stats,hist,sets][tab](m,r,false)}};
function clash(m){const r=m.clash[0];if(!r)return'';return`<div class="nt a"><b>${f(t('cl'),{a:num(r.score[0]-(r.w==0?1:0)),b:num(r.score[1]-(r.w==1?1:0))})}</b><br>${t('clq')}<div class="hw">${[0,1].map(x=>`<button data-cl="${r.e.n},${r.e.r},${x}">${tn(x)}</button>`).join('')}</div></div>`}
function main(m,role,ro){const s=m.set;let h=clash(m);if(note)h+=`<p class="nt" role="status">${note}</p>`;
 if(edit)return h+pick(m);
 if(m.over){const w=m.win;h+=`<h1>${f(t('mw'),{t:tn(w),a:num(m.sets[w]),b:num(m.sets[1-w])})}</h1><p class="s">${m.done.map(d=>num(d[w])+'–'+num(d[1-w])).join(', ')}</p>`;return h+stats(m)}
 if(s.over||!s.six[0]||!s.six[1]){const n=s.over?s.n+1:s.n,six=s.over?[null,null]:s.six,prev=s.over?s.start:s.prev;
  if(s.over){const w=s.score[0]>s.score[1]?0:1;h+=`<p class="nt"><b>${f(t('sw'),{t:tn(w),n:num(s.n),a:num(s.score[w]),b:num(s.score[1-w])})}</b></p>`}
  const q=m.sent[n]||[null,null];h+=`<h1>${f(t('lu'),{n:num(n)})}</h1><p class="m">${t('secret')}</p>`;if(n==1){const g=(ok,x)=>`<li class="${ok?'y':''}">${x}</li>`,no=x=>(card.teams[x].nonum||[]).map(p=>esc(p.name)).join(', ');h+=`<ul class="rd">${g(1,rul(m.f))}${[0,1].map(x=>g(!no(x)&&nums(x).length-TEAMS[x].lib.length>=6,f(t('rl'),{t:tn(x),a:num(nums(x).length),b:num(TEAMS[x].lib.length)})+(no(x)?`<br><span class="warn">${f(t('nonum'),{x:no(x)})}</span>`:nums(x).length-TEAMS[x].lib.length<6?`<br><span class="warn">${t('few')}</span>`:''))).join('')}${g(six[0]&&six[1],t('rq'))}</ul>${lvl=='org'?`<h2>${t('lists')}</h2><div class="two">${[0,1].map(x=>`<button class="to" data-ros="${x}">${tn(x)}</button>`).join('')}</div>`:''}`}
  h+=[0,1].map(x=>{const c=q[x],st=six[x]?'lock':c?.six?'check':c?.w||'wait';return`<div class="tl k${x}"><b>${tn(x)}</b><p class="s">${t('ls')[st]}</p>${st=='lock'?`<button class="go g2" data-ck="${x}">${t('see')}</button>`:st=='check'?`<button class="go" data-ck="${x}">${t('chk')}</button>`:`<button class="go ${st=='later'?'g2':''}" data-en="${x}">${t('here')}</button>${prev?`<button class="go g2" data-sm="${x}">${t('same')}</button>`:''}`}</div>`}).join('');
  return h+(prev&&!six[0]&&!six[1]&&!q[0]?.six&&!q[1]?.six?`<button class="go g2" data-a="both">${t('both')}</button>`:'')}
 if(s.serve==null)return h+`<h1>${t('fs')}</h1>${[0,1].map(x=>`<button class="go g2" data-sv="${x}">${tn(x)}</button>`).join('')}`;
 const l=m.rows.filter(r=>r.e.k=='P'&&r.st=='ok'&&r.e.n==s.n).at(-1);
 if(l?.note)h+=`<p class="nt" role="status">${l.note.k?f(t('libout'),{l:nm(l.note.t,l.note.n),p:nm(l.note.t,l.note.back)}):''} ${l.note.ends?`<b class="warn">${t('ends')}</b>`:''}</p>`;
 const a=left(m),q=m.need[0],tip=x=>`<p class="m" style="padding:10px 2px 0">${x}</p>`;
 const lq=quick(m);if(role=='score')return h+scores(m,'tall',1)+touts(m)+court(s.six,s.serve,a,'ro','p')+tip(t('tips'));
 if(role=='players'){h+=scores(m,'flat',0);
  if(q&&!subNow){const b=[...q.score];return h+`<div class="nt" role="status"><b>${f(t('who'),{a:num(b[0]),b:num(b[1]),t:tn(q.w)})}</b>${m.need.length>1?`<br><span class="m">${f(t('more'),{n:num(m.need.length-1)})}</span>`:''}</div>${court(q.six,q.srv,a,'','w')}<div class="two" style="margin-top:8px"><button class="to" data-a="skip">${t('skip')}</button><button class="to" data-a="subnow">${t('subn')}</button></div>${swap()}`}
  return h+court(s.six,s.serve,a,'','p')+lq+swap()+(q?`<button class="go g2" data-a="subnow">${t('backw')}</button>`:'')+tip(t('tipp'))}
 return h+scores(m,'',1)+touts(m)+court(s.six,s.serve,a,'','p')+lq+tip(t('tip'))}
function quick(m){return[0,1].flatMap(x=>{if(m.set.lib[x])return[];const l=m.rows.filter(r=>r.st=='ok'&&r.e.k=='B'&&r.e.n==m.set.n&&r.e.s==x).map(r=>r.e).reverse(),o=l[0]&&m.set.six[x][(m.set.six[x].indexOf(l[0].out)+3)%6],e=l.find(e=>libFor(m,x,e.out).includes(e.in))||(m.set.six[x].includes(l[0]?.out)&&libFor(m,x,o).includes(l[0].in)&&{out:o,in:l[0].in});return e?[`<button class="go g2" data-lib="${x},${e.out},${e.in}">${f(t('lq'),{l:nm(x,e.in),p:nm(x,e.out)})}</button>`]:[]}).join('')}
/* a captain's own phone: only that team's line-up, never the other one before both are locked */
function capt(m,role){const x=+role[3],s=m.set,n=s.over?s.n+1:s.n,six=s.over?[null,null]:s.six,prev=s.over?s.start:s.prev,c=(m.sent[n]||[])[x];
 if(edit)return pick(m);if(m.over)return main(m,'all');
 const map=l=>`<div class="lu k${x}" data-net="${t('net')}">${[3,2,1,4,5,0].map(i=>`<div class="pl"><span>${num(i+1)}</span><strong>${num(l[i])}</strong><span>${pn(x,l[i])}</span></div>`).join('')}</div>`;
 if(six[0]&&six[1]&&s.serve!=null)return scores(m,'',0)+court(s.six,s.serve,left(m),'ro','x')+swap()+`<p class="m" style="padding-top:10px">${t('capl')}</p>`;
 let h=`<h1>${f(t('lu'),{n:num(n)})}</h1><p class="s">${tn(x)}</p>`+(n==1?`<p class="m">${t('capd')}</p>`:'');
 if(six[x])return h+map(six[x])+`<p class="nt">${t('caplock')}</p>`;
 if(c?.six)return h+map(c.six)+`<p class="nt">${t('capsent')}</p><button class="go g2" data-en="${x}">${t('chg')}</button>`;
 if(c?.w)h+=`<p class="nt">${t('ls')[c.w=='org'?'orgc':'laterc']}</p>`;
 return h+`<button class="go" data-en="${x}">${t('cnow')}</button>${prev?`<button class="go g2" data-sm="${x}">${t('same')}</button>`:''}${c?.w!='later'?`<button class="go g2" data-qw="${x},later">${t('clater')}</button>`:''}${c?.w!='org'?`<button class="go g2" data-qw="${x},org">${t('corg')}</button>`:''}`}
/* the organiser compares the numbers with the shirts on court, then locks */
function checker(x){const m=state(),s=m.set,n=s.over?s.n+1:s.n,l=(!s.over&&s.six[x])||m.sent[n]?.[x]?.six,lk=!s.over&&s.six[x];if(!l)return dg.close();
 show(`<h1>${tn(x)}</h1><p class="m">${lk?t('ls').lock:t('chkd')}</p><div class="lu k${x}" data-net="${t('net')}">${[3,2,1,4,5,0].map(i=>`<div class="pl"><span>${num(i+1)}</span><strong>${num(l[i])}</strong><span>${pn(x,l[i])}</span></div>`).join('')}</div>${lk?'':`<button class="go" data-ok="${x},${l.join(',')}">${t('lock')}</button><button class="go g2" data-en="${x}">${t('chg')}</button>`}<button class="go g2" data-a="close">${t('close')}</button>`)}
/* ---------- the starting line-up: drag the players onto the court ---------- */
const blank=()=>[null,null,null,null,null,null];
function pick(m){const x=edit.s,l=edit.six,pool=nums(x).filter(n=>(edit.k=='R'||!TEAMS[x].lib.includes(n))&&!l.includes(n)),left=l.filter(n=>n==null).length;
 return`${edit.hand?`<p class="nt"><b>${f(t('hand'),{t:tn(x)})}</b></p>`:''}<h1>${tn(x)}</h1><p class="s">${t('drag')}</p><div class="lu k${x}" data-net="${t('net')}" data-net="${t('net')}">${[3,2,1,4,5,0].map(i=>l[i]==null?`<div class="pl sl em" role="img" data-slot="${i}" aria-label="${f(t('empty'),{n:num(i+1)})}"><strong>${num(i+1)}</strong></div>`:`<button class="pl sl" data-sl="${i}" data-slot="${i}" data-drag="${l[i]}" data-who="${x},${l[i]}"><i>${num(i+1)}</i><strong>${num(l[i])}</strong><span>${pn(x,l[i])}</span></button>`).join('')}</div>
 ${left?`<p class="m" style="margin-top:10px">${f(t('all6'),{n:num(left)})}${L=='bn'?'।':'.'} ${t('drag2')}</p>`:`<button class="go" data-a="line">${t(edit.k=='R'?'ok':edit.hand?'give':'send')}</button>`}<div class="pool" data-pool="1">${pool.length?`<div class="ch">${pool.map(n=>`<button class="pl" data-l="${n}" data-drag="${n}" data-who="${x},${n}"><strong>${num(n)}</strong><span>${pn(x,n)}</span></button>`).join('')}</div>`:''}</div><div class="two"><button class="go g2" data-a="lagain">${t('again')}</button><button class="go g2" data-a="lcancel">${t('cancel')}</button></div>`}
/* put player n on place i (0 to 5), or off the court with -1; whoever stands there changes places with n */
function place(n,i){const l=edit.six,was=l.indexOf(n);if(was==i)return;if(i<0)l[was]=null;else{if(was>=0)l[was]=l[i];l[i]=n}$('#say').textContent=nm(edit.s,n)+(i<0?', '+t('bench'):', '+num(i+1));navigator.vibrate?.(10);const y=scrollY;draw();scrollTo(0,y)}
let dr=null,dropAt=0,held=null;   // held: where the finger let go, so the player moves on from there
const under=e=>document.elementFromPoint(e.clientX,e.clientY)?.closest('[data-slot],[data-pool]');
document.addEventListener('pointerdown',e=>{const el=e.target.closest?.('[data-drag]');if(!el||!edit||dr||e.button)return;dr={el,n:+el.dataset.drag,x:e.clientX,y:e.clientY,id:e.pointerId}});
document.addEventListener('pointermove',e=>{if(!dr||e.pointerId!=dr.id)return;const dx=e.clientX-dr.x,dy=e.clientY-dr.y;
 if(!dr.g){if(Math.hypot(dx,dy)<8)return;const b=dr.el.getBoundingClientRect(),g=dr.g=dr.el.cloneNode(true);g.className='pl gh';g.style.cssText=`width:${b.width}px;height:${b.height}px`;for(const k of['drag','l','sl','slot','who'])delete g.dataset[k];dr.b=b;$('#app').after(g);dr.el.classList.add('up');document.body.classList.add('dragging')}
 dr.g.style.transform=`translate(${dr.b.left+dx}px,${dr.b.top+dy-14}px) scale(1.06)`;const o=under(e);if(o!=dr.o){dr.o?.classList.remove('ov');o?.classList.add('ov');dr.o=o}});
function drop(e,no){if(!dr||e.pointerId!=dr.id)return;const d=dr;dr=null;if(!d.g)return;dropAt=Date.now();const gb=d.g.getBoundingClientRect();held=[d.el.dataset.who,gb.left,gb.top+scrollY];d.g.remove();d.el.classList.remove('up');d.o?.classList.remove('ov');document.body.classList.remove('dragging');const o=no?null:under(e);
 if(o&&edit){if(o.dataset.slot!=null)place(d.n,+o.dataset.slot);else if(edit.six.includes(d.n))place(d.n,-1)}held=null;if(stop)softDraw()}
let stop=false;document.addEventListener('pointerup',e=>drop(e));document.addEventListener('pointercancel',e=>drop(e,1));
function stats(m){return[0,1].map(s=>{const r=Object.entries(m.stats[s]).map(([n,x])=>({n:+n,...x,pt:x.spike+x.block+x.ace})).sort((a,b)=>b.pt-a.pt||a.mist-b.mist);
 return`<h2>${tn(s)}</h2>${r.length?`<table><thead><tr>${t('th').map(x=>`<th>${x}</th>`).join('')}</tr></thead><tbody>${r.map(x=>`<tr><td>${nm(s,x.n)}</td>${[x.pt,x.spike,x.block,x.ace,x.mist].map(y=>`<td>${num(y)}</td>`).join('')}</tr>`).join('')}</tbody></table>`:`<p class="m">${t('nop')}</p>`}<p class="m" style="margin-top:8px">${f(t('opp'),{n:num(m.free[s])})}</p>`}).join('')}
function tag(r){const o=[],S=t('st');if(r.st=='undone')o.push(f(S.undone,{n:pname(r.un.by)}));if(r.st=='bad')o.push(S.bad+': '+t('why')[r.why]);if(r.st=='same')o.push(S.same);
 if(r.fixed)o.push(f(S.fixed,{n:pname(r.fixed.by)}));else if(r.clash)o.push(S.clash);if(r.lost)o.push(S.lost);return o}
function hist(m,role,ro){const g=[()=>1,r=>r.e.k=='P',r=>'SBbTLVRGWQ'.includes(r.e.k),r=>r.st!='ok'||r.fixed||r.clash][filt],clock=new Intl.DateTimeFormat(L=='bn'?'bn-BD':'en-GB',{hour:'numeric',minute:'2-digit',hour12:true,timeZone:'Asia/Dhaka'});
 const rows=m.rows.filter(g).map((r,i)=>({r,i:m.rows.indexOf(r)}));let h=`<div class="op fl" style="margin-top:12px">${t('f').map((x,i)=>`<button data-f="${i}" aria-pressed="${i==filt}">${x}</button>`).join('')}</div>${ro?'':`<p class="m" style="margin-top:10px">${t('hist')}</p>`}`,n=0;
 for(const{r,i}of rows.reverse()){if(r.e.n!=n){if(n)h+='</div>';n=r.e.n;const d=m.done[n-1];h+=`<h2>${f(t('set'),{n:num(n)})}${d?', '+num(d[0])+'–'+num(d[1]):''}</h2><div class="lg">`}
  const tg=tag(r);h+=`<button class="${r.st!='ok'?'x':''}" data-row="${i}"><b>${r.score?num(r.score[0])+'–'+num(r.score[1]):''}</b><span><span>${txt(r)}</span><small>${[...new Set((r.e.all||[r.e]).filter(e=>e.k!='C').map(e=>pname(e.by)))].join(' + ')}, ${clock.format(r.e.at).replace(/ (AM|PM)$/,'')}</small>${tg.map(x=>`<small class="s">${x}</small>`).join('')}</span></button>`}
 return h+(n?'</div>':`<p class="m" style="margin-top:20px">${t('noh')}</p>`)}
function sets(m,role){const s=m.set;rf??={...m.f};const w=waiting();
 let h=`<h2>${t('phones')}</h2><p class="s">${esc(myName||t('nameh'))}: ${jn(role)} <span class="m">(${t('me')})</span></p>${phones.filter(d=>d.id!=me).map(d=>`<p class="s">${esc(d.name||t('nameh'))}: ${jn(d.role)} <span class="m">(${d.on?t('seen'):t('away')})</span></p>`).join('')||`<p class="m">${t('only1')}</p>`}
 <p class="nt">${w?f(t('sig').wait,{n:num(w)}):t('sig')[dbState]}</p><div class="op"><button data-a="job">${t('chj')}</button></div>`;
 if(!m.over){h+=`<h2>${t('rules')}</h2><p class="s cf">${rul(m.f)}</p>${m.later?`<p class="m">${f(t('late'),{n:num(m.later.n),x:rul(m.later)})}</p>`:''}${form(rf,m)}<div class="two"><button class="go" data-g="0" ${s.over?'hidden':''}>${t('tn')}</button>${s.n<rf.best?`<button class="go g2" data-g="1">${f(t('tl'),{n:num(s.n+1)})}</button>`:''}</div><div id="ge" role="status"></div>
  <h2>${t('oth')}</h2><button class="go g2" data-a="flip">${t('flip')}</button>${!s.over&&s.serve!=null?[0,1].map(x=>`<button class="go g2" data-pos="${x}">${t('pos')}: ${tn(x)}</button>`).join('')+`<button class="go g2" data-a="give">${t('giv')}</button>`:''}`}
 return h+(lvl=='org'?`<h2>${t('org')}</h2>${[0,1].map(x=>`<button class="go g2" data-ros="${x}">${f(t('lst'),{t:tn(x)})}</button>`).join('')}<button class="go g2" data-ed="${cur}">${t('edit')}</button>`:'')+`<button class="tx u" style="margin-top:20px" data-a="lang">${t('lang')}</button>`}
function bar(){if(page!='match'||edit)return'';const ro=false,l=!ro&&!edit&&!role().startsWith('cap')&&tab==0?lastDone(state(),role()):0;
 return`<div>${tab==0&&!ro&&!role().startsWith('cap')?`<button class="un" data-a="undo">${t('undo')}<span>${l?txt(l)+(l.e.by!=me?' · '+pname(l.e.by):''):t('nothing')}</span></button>`:''}<div class="nv">${t('nav').map((x,i)=>!ro&&i>1&&role().startsWith('cap')?'':`<button data-tab="${i}" aria-pressed="${i==tab}">${x}</button>`).join('')}</div></div>`}
function draw(){document.documentElement.lang=L;$('#app').innerHTML=PG[page]();$('#bar').innerHTML=bar();$('#app').classList.toggle('has',page=='match');pop=null}
/* news from the other phone: never pull the page away from someone who is typing or reading a long page */
function softDraw(){if(page=='job'||page=='new')return;if(page=='match'&&tab==3)return;const y=scrollY;draw();scrollTo(0,y)}
/* ---------- the sheet for one player ---------- */
function sheet(s,n){const m=state(),q=subsFor(m,s,n),lb=libFor(m,s,n),isL=TEAMS[s].lib.includes(n),jobNow=role(),ch=(l,k)=>`<div class="ch">${l.map(x=>chip(s,x,`data-${k}="${s},${n},${x}"`)).join('')}</div>`;
 let h=`<h1>${nm(s,n)}</h1><p class="m">${tn(s)}</p>`;
 if(jobNow=='all')h+=`<div class="hw">${waysAt(m.set.six,m.set.serve,s,n).map(w=>`<button class="${w=='mist'?'':'y'}" data-h="${s},${n},${w},${m.set.n},${m.set.rally}">${t(w)}<small>${f(t('pf'),{t:tn(w=='mist'?1-s:s)})}</small></button>`).join('')}</div>`;
 if(!isL)h+=`<div class="sec"><b>${t('sub')}</b> <span class="m">${f(t('used'),{n:num(m.set.subs[s].length)})}</span>${q.list.length?ch(q.list,'in'):`<p class="m">${t('subw')[q.why]}</p>${q.ex?.length?`<p class="m">${t('ex')}</p>${ch(q.ex,'ex')}`:''}`}</div>`;
 if(lb.length)h+=`<div class="sec"><b>${t('lin')}</b> <span class="m">${t('roll')}</span>${ch(lb,'lib')}</div>`;
 if(isL)h+=`<div class="sec">${libOut(m,s)?`<button class="go g2" style="margin:0" data-lo="${s}">${f(t('lout'),{p:nm(s,m.set.lib[s].for)})}</button>`:`<p class="m">${t('llater')}</p>`}</div>`;
 show(h+`<button class="go g2" data-a="close">${t('close')}</button>`)}
/* who ended an earlier rally: only the ways that fit the team that won it */
function who(s,n){const q=state().need[0];if(!q)return;const w=waysAt(q.six,q.srv,s,n).filter(h=>(h=='mist')==(s!=q.w));if(w.length==1)return say({k:'D',n:q.e.n,r:q.e.r,s:q.w,h:w[0],p:n});
 show(`<h1>${nm(s,n)}</h1><p class="m">${f(t('add'),{t:tn(q.w)})}</p><div class="hw">${w.map(h=>`<button class="y" data-d="${q.e.n},${q.e.r},${q.w},${h},${n}">${t(h)}</button>`).join('')}</div><button class="go g2" data-a="close">${t('close')}</button>`)}
/* correcting any rally from the history */
let fx=null;function fixer(){const r=fx.r,w=fx.w,opts=[0,1].flatMap(s=>r.six[s].map(n=>[s,n])),ways=fx.p!=null?waysAt(r.six,r.srv,fx.ps,fx.p).filter(h=>(h=='mist')==(fx.ps!=w)):[];if(!ways.includes(fx.h))fx.h=ways.length==1?ways[0]:null;
 show(`<h1>${t('fx')}</h1><p class="m">${txt(r)}</p><div class="sec"><b>${t('fw')}</b>${fx.lock?`<p class="m">${t('fl')}</p>`:`<div class="hw">${[0,1].map(x=>`<button data-fw="${x}" aria-pressed="${x==w}">${tn(x)}</button>`).join('')}</div>`}</div><div class="sec"><b>${t('fp')}</b>${[0,1].map(s=>`<p class="m" style="margin-top:10px">${tn(s)}</p><div class="ch" style="grid-template-columns:repeat(6,1fr);gap:5px">${r.six[s].map(n=>`<button class="pl" style="min-height:50px" data-fp="${s},${n}" aria-label="${nm(s,n)}" aria-pressed="${fx.p==n&&fx.ps==s}"><strong style="font-size:16px">${num(n)}</strong></button>`).join('')}</div>`).join('')}</div>${ways.length?`<div class="sec"><b>${t('fh')}</b><div class="hw">${ways.map(h=>`<button data-fh="${h}" aria-pressed="${h==fx.h}">${t(h)}</button>`).join('')}</div></div>`:''}
 <button class="go" data-a="fsave">${t('sv')}</button>${fx.lock?'':`<button class="go g2" data-a="frm">${t('rm')}</button>`}<button class="go g2" data-a="close">${t('close')}</button>`)}
function rowTap(i){const m=state(),r=m.rows[i];if(!r)return;
 if(role().startsWith('cap'))return;if(r.st=='undone'){const same=e=>e.n==r.e.n&&e.r==r.e.r,free=r.e.n==m.set.n&&!(r.e.k=='P'&&m.rows.some(x=>x.st=='ok'&&x.e.k=='P'&&same(x.e)));return show(`<h1>${txt(r)}</h1><p class="s">${tag(r).join('. ')}</p>${free&&r.e.k!='C'?`<button class="go" data-pb="${i}">${t('pb')}</button>`:''}<button class="go g2" data-a="close">${t('close')}</button>`)}
 if(r.e.k=='P'&&r.st=='ok'){fx={r,w:r.w,h:r.h,p:r.p,ps:r.h=='mist'?1-r.w:r.w,lock:r.e.n!=m.set.n||m.set.over};return fixer()}
 const last=lastDone(m,'all')==r;show(`<h1>${txt(r)}</h1><p class="s">${tag(r).join('. ')}</p>${r.st=='ok'&&r.e.n==m.set.n&&(!'LV'.includes(r.e.k)||last)?`<button class="go" data-tb="${i}">${t('undo')}</button>`:''}<button class="go g2" data-a="close">${t('close')}</button>`)}
function clock(){const r=Math.max(0,Math.ceil((tEnd-Date.now())/1000)),c=$('#ck');if(c)c.textContent=num(r);if(!r){clearInterval(tick);if(c)dg.close()}}
/* ---------- taps ---------- */
document.addEventListener('click',ev=>{if(Date.now()-dropAt<400)return;const b=ev.target.closest('button');if(!b){if(ev.target==dg)dg.close();return}const d=b.dataset,k=Object.keys(d)[0];if(!k)return;const v=d[k],N=v.split(',').map(x=>isNaN(x)?x:+x);
 const top=()=>{draw();scrollTo(0,0)};
 switch(k){
 case'open':return open(v);case'rmv':return askDel(list.find(x=>x.id==v));case'ros':return roster(N[0]);case'ed':return former(v);case'lt':rowsIn();rl.rows[N[0]].l=!rl.rows[N[0]].l;return draw();case'hc':case'hx':return helpers(k,v);
 case'tab':tab=N[0];edit=null;rf=null;note='';return top();
 case'f':filt=N[0];return draw();
 case'r':rf[N[0]]=N[1];if(N[0]=='goal'&&rf.cap)rf.cap=rf.goal+2;{const y=scrollY;draw();return scrollTo(0,y)}
 case'st':rf[N[0]]=Math.min(50,Math.max(5,rf[N[0]]+N[1]));if(N[0]=='goal'&&rf.cap)rf.cap=rf.goal+2;{const y=scrollY;draw();document.querySelector(`[data-st="${v}"]`)?.focus();return scrollTo(0,y)}
 case'job':myName=$('#nm').value.trim().slice(0,24);ls.set('ocs:name',myName);ls.set(RK(),v);myRole=v;page='match';tab=0;kick();return top();
 case'one':return point({s:N[0],...(role()=='all'&&{h:'only'})});
 case'new':dg.close();return point({s:N[0],...(role()=='all'&&{h:'only'})},1);
 case'p':return sheet(...N);case'w':return who(...N);
 case'h':return point({s:N[2]=='mist'?1-N[0]:N[0],h:N[2],p:N[1],n:N[3],r:N[4]},1);
 case'd':return say({k:'D',n:N[0],r:N[1],s:N[2],h:N[3],p:N[4]});
 case'in':return say({k:'S',s:N[0],out:N[1],in:N[2]});case'ex':return say({k:'S',s:N[0],out:N[1],in:N[2],ex:1});case'lib':return say({k:'B',s:N[0],out:N[1],in:N[2]});case'lo':return say({k:'b',s:N[0]});
 case'to':{const s=N[0],u=state().set.to[s];if(u>=2)return;say({k:'T',s,i:u+1});tEnd=Date.now()+30000;clearInterval(tick);tick=setInterval(clock,250);return show(`<h1>${f(t('Tt'),{t:tn(s)})}</h1><p id="ck" style="font:600 84px/1.1 var(--d);text-align:center;margin:16px 0">${num(30)}</p><button class="go" data-a="close">${t('close')}</button>`)}
 case'cl':return say({k:'C',n:N[0],r:N[1],s:N[2],h:null,p:null});
 case'en':dg.close();edit={s:N[0],six:blank(),k:'Q',hand:lvl!='cap0'&&lvl!='cap1'};return top();
 case'ck':return checker(N[0]);case'ok':{const m=state(),s=m.set,x=N[0],n=s.over?s.n+1:s.n,l=m.sent[n]?.[x]?.six;if(!l||l.join()!=N.slice(1).join())return checker(x);return say({k:'L',n,r:0,s:x,six:l})}
 case'qw':{const s=state().set;return say({k:'Q',n:s.over?s.n+1:s.n,r:0,s:N[0],w:N[1]})}case'pos':edit={s:N[0],six:blank(),k:'R'};tab=0;return top();
 case'l':{const i=edit.six.indexOf(null);if(i>=0)place(N[0],i);return}case'sl':{const n=edit.six[N[0]];if(n!=null)place(n,-1);return}
 case'sm':{const s=state().set;return say({k:'Q',n:s.over?s.n+1:s.n,r:0,s:N[0],six:[...(s.over?s.start:s.prev)[N[0]]]})}
 case'sv':return say({k:'V',r:0,s:N[0]});
 case'row':return rowTap(N[0]);case'pb':return say({k:'U',ids:state().rows[N[0]].ids});case'tb':return say({k:'X',ids:state().rows[N[0]].ids});
 case'fw':fx.w=N[0];return fixer();case'fp':if(fx.p==N[1]&&fx.ps==N[0])fx.p=null;else{fx.p=N[1];fx.ps=N[0]}return fixer();case'fh':fx.h=v;return fixer();
 case'g':{const m=state(),s=m.set,x={...rf},bad=x.best<s.n||Math.max(...m.sets)*2>x.best;if(bad||(!N[0]&&s.rally&&ended(x,s.n,s.score))){$('#ge').innerHTML=`<p class="nt a">${bad||s.n>=x.best?t('cant2'):f(t('cant'),{n:num(s.n+1)})}</p>`;return}
  if(m.later)put({k:'X',n:s.n,r:s.rally,ids:[m.later.id]});say({k:'G',...x,...(N[0]&&{n:s.n+1,r:0})});note=t('srd');tab=0;rf=null;return top()}
 case'gw':return say({k:'W',s:N[1],...(N[0]&&{all:1})});
 }
 switch(v){
 case'close':return dg.close();case'lang':L=L=='en'?'bn':'en';try{localStorage.setItem('oc_lang',L)}catch{}return draw();
 case'list':cur=null;page='list';edit=rf=null;loadList();return top();
 case'job':page='job';return top();
 case'undo':{const l=lastDone(state(),role());if(!l)return;const by=[...new Set((l.e.all||[l.e]).map(e=>e.by))];if(!by.includes(me))return show(`<h1>${f(t('xo'),{n:pname(by[0]),x:txt(l)})}</h1><button class="go" data-x="${esc(l.ids.join(','))}">${t('xy')}</button><button class="go g2" data-a="close">${t('close')}</button>`);return say({k:'X',ids:l.ids})}
 case'skip':{const q=state().need[0];return q&&say({k:'D',n:q.e.n,r:q.e.r,s:q.w,h:'only',p:null})}case'subnow':subNow=!subNow;return draw();
 case'line':{const e=edit,s=state().set;if(e.six.includes(null))return;edit=null;return say({k:e.k,s:e.s,six:e.six,...(e.k=='Q'&&{n:s.over?s.n+1:s.n,r:0})})}case'lagain':edit.six=blank();return draw();case'lcancel':edit=null;return draw();
 case'both':{const s=state().set,o={n:s.over?s.n+1:s.n,r:0},st=s.over?s.start:s.prev;say({k:'L',...o,s:0,six:[...st[0]]});return say({k:'L',...o,s:1,six:[...st[1]]})}
 case'flip':ls.set(FK(),!ls.get(FK(),false));if(tab){tab=0;return top()}navigator.vibrate?.(10);{const y=scrollY;draw();return scrollTo(0,y)}
 case'give':return show(`<h1>${t('giv')}</h1><p class="s">${t('giq')}</p>${[[0,'gs'],[1,'gm']].map(([a,l])=>`<div class="sec"><b>${t(l)}</b><div class="hw">${[0,1].map(x=>`<button data-gw="${a},${x}">${f(t('gt'),{t:tn(x)})}</button>`).join('')}</div></div>`).join('')}<button class="go g2" data-a="close">${t('close')}</button>`);
 case'fsave':return say({k:'C',n:fx.r.e.n,r:fx.r.e.r,s:fx.w,h:fx.p!=null&&fx.h?fx.h:'only',p:fx.h?fx.p:null});case'frm':return say({k:'X',ids:fx.r.ids});
 }
 if(k=='x')return say({k:'X',ids:v.split(',')});act(v,b)});
/* ---------- drawing ---------- */
const calm=matchMedia('(prefers-reduced-motion: reduce)');
/* When a team rotates, every player is seen walking to the next place; a player who comes on slides in. */
function spots(){const o={};for(const e of document.querySelectorAll('#app [data-who]')){const b=e.getBoundingClientRect();o[e.dataset.who]=[b.left,b.top+scrollY]}if(held)o[held[0]]=held.slice(1);return o}
function walk(old){if(calm.matches||!document.body.animate||!Object.keys(old).length)return;for(const e of document.querySelectorAll('#app .ct [data-who],#app .lu [data-who],#app .bg')){const b=e.getBoundingClientRect(),w=old[e.dataset.who];
  if(!w){if(e.matches('.ct .pl')&&$('#app .ct'))e.animate([{opacity:0,transform:'translateY(26px) rotate(-14deg) scale(.7)'},{opacity:1,transform:'none'}],{duration:450,easing:'cubic-bezier(.2,.8,.2,1)'});continue}
  const x=w[0]-b.left,y=w[1]-b.top-scrollY;if(Math.abs(x)+Math.abs(y)>4)e.animate([{transform:`translate(${x}px,${y}px)`,zIndex:2},{transform:'none',zIndex:2}],{duration:$('#app .ct')?700:200,easing:'cubic-bezier(.45,0,.2,1)'})}}
function draw(){stop=false;const a=document.activeElement,k=a?.dataset&&Object.keys(a.dataset)[0],v=k&&a.dataset[k],old=spots(),same=draw.p==page+cur+tab;document.documentElement.lang=L;document.title=t('title')+' | Obsidian Cup';
 $('#app').innerHTML=PG[page]();$('#bar').innerHTML=bar();$('#app').classList.toggle('has',page=='match');pop=null;draw.p=page+cur+tab;if(same)walk(old);
 if(k&&document.activeElement==document.body)[...document.querySelectorAll('button,input,select')].find(e=>e.dataset[k]==v)?.focus({preventScroll:true})}
/* news from the other phone: never pull the page away from someone who is typing, dragging or reading */
function softDraw(){if(page=='list'&&dg.open)return;if(dr){stop=true;return}if(!['match','list'].includes(page)||(page=='match'&&(tab==3||edit))||(page=='list'&&document.activeElement?.id=='jc'))return;const y=scrollY;draw();scrollTo(0,y)}
/* ---------- the list, and the organiser's pages ---------- */
const LK=()=>`ocs:list:${uid}`;
async function loadList(){if(!db)return;const r=await db.rpc('score_list',{}).then(x=>x,e=>({error:e}));if(r.error){stale=true;const l=ls.get(LK());if(l&&!list.length)({matches:list,org:isOrg,helper}=l)}
 else{stale=false;({matches:list,org:isOrg,helper}=r.data);ls.set(LK(),r.data);const ok=new Set(list.map(x=>x.id));for(const k of ls.keys(`ocs:${uid}:`)){const id=k.slice(5+uid.length).split(/[:!]/)[0];if(!ok.has(id)&&!k.includes(id+':'))ls.del(k)}}
 if(page=='wait'){page='list';draw()}else if(page=='list')softDraw()}
setInterval(()=>{if(page=='list'&&!document.hidden)loadList()},20000);
const rpc=async(n,a)=>{const r=await db.rpc(n,a).then(x=>x,e=>({error:e}));if(r.error){const m=r.error.message||'';msg=/match_started/.test(m)?t('mst'):/match_teams|not_found/.test(m)?t('same2'):/jersey_taken|duplicate/.test(m)?t('err'):/score_code_invalid/.test(m)?t('badc'):ocIsOffline(r.error)?t('off2').split(/(?<=[.।])/)[0]:t('err');draw();scrollTo(0,0);return null}msg='';return r.data||true};
async function events_(){if(evs)return;const r=await db.from('events').select('id,name,starts_on,status,event_categories(id,name),teams(id,name,status,category_id)').eq('sport','volleyball').neq('status','done').order('starts_on',{ascending:false});evs=r.data||[]}
async function former(id){msg='';const x=id?card:null;mf=x?{id,practice:x.practice,started:state().rows.some(r=>'LPW'.includes(r.e.k)),cat:x.category_id,a:x.team_a,b:x.team_b,label:x.label||'',court:x.court||'',at:x.at?new Date(+new Date(x.at)+216e5).toISOString().slice(0,16):''}:{cat:'',a:'',b:'',label:'',court:'',at:''};
 rf={...(x?.base||RULES)};page='form';draw();scrollTo(0,0);evs=null;await events_();if(!mf.cat&&!id){const c=evs.flatMap(e=>e.event_categories.filter(c=>e.teams.filter(z=>z.category_id==c.id).length>1));if(c.length==1)mf.cat=c[0].id}if(page=='form')draw()}
function roster(s){msg='';if(card.teams[s].hidden)return;const o=card.teams[s];card.started=state().rows.some(r=>'LPW'.includes(r.e.k));rl={s,rows:[...(o.p||[]).map(p=>({n:p.n,name:p.name,l:p.l,id:p.id,old:true})),...(card.started?[]:(o.nonum||[]).map(p=>({n:null,name:p.name,l:false,id:p.id})))]};page='roster';draw();scrollTo(0,0)}
function rowsIn(){for(const e of document.querySelectorAll('[data-rn]')){const v=e.value.trim().replace(/[০-৯]/g,d=>'০১২৩৪৫৬৭৮৯'.indexOf(d));rl.rows[+e.dataset.rn].n=/^\d{1,2}$/.test(v)?+v:null}for(const e of document.querySelectorAll('[data-rp]'))rl.rows[+e.dataset.rp].name=e.value.trim()}
async function helpers(k,v){if(k){const[e,u]=v.split('|');if(await rpc(k=='hc'?'score_code':'score_helper_remove',k=='hc'?{p_event:e,p_new:true}:{p_event:e,p_user:u})==null)return}else{msg='';hp=null}page='helpers';if(!hp)draw();evs=null;await events_();const l=[];for(const e of evs){const x=await rpc('score_code',{p_event:e.id});if(!x)return;l.push({id:e.id,name:e.name,x})}hp=l;if(page=='helpers')draw()}
/* after a change by the organiser the match is read again */
const again=()=>{page='match';rev=0;kick();draw();scrollTo(0,0)};let saving=false,delId=null;
function askDel(x){if(!x)return;delId=x.id;show(`<h1>${f(t('delq'),{a:esc(x.teams[0].name),b:esc(x.teams[1].name)})}</h1><p class="s">${t(x.practice?'delp':'deld')}</p><button class="go" data-a="delyes">${t('dely')}</button><button class="go g2" data-a="close">${t('cancel')}</button>`)}

async function act(v,b){if(saving)return;saving=true;try{switch(v){
 case'skipm':msg='';page='wait';draw();return await loadList();
 case'helpers':return await helpers();
 case'backm':msg='';mf=rl=rf=null;page='match';return draw();
 case'prac':{const id=await rpc('score_save',{p:{practice:true,...RULES}});if(id){await loadList();open(id)}return}
 case'mksave':{if(!mf.practice&&!mf.started&&(!mf.a||!mf.b||mf.a==mf.b)){msg=t('same2');draw();return scrollTo(0,0)}
  const id=await rpc('score_save',{p:{...(mf.id&&{id:mf.id}),practice:!!mf.practice,team_a:mf.a||null,team_b:mf.b||null,label:mf.label,court:mf.court,at:mf.at?mf.at+':00+06:00':null,...rf}});if(!id)return;const was=mf.id;mf=rf=null;if(was)return again();await loadList();msg=t('saved');page='list';draw();return scrollTo(0,0)}
 case'del':return askDel(card);
 case'delyes':dg.close();if(await rpc('score_remove',{p_match:delId})){for(const k of ls.keys(CK(delId)))ls.del(k);const y=page=='list'?scrollY:0;cur=null;page='list';msg='';await loadList();draw();scrollTo(0,y)}return;
 case'radd':rowsIn();rl.rows.push({n:null,name:'',l:false,id:null});draw();return[...document.querySelectorAll('[data-rn]')].at(-1).focus();
 case'rweb':if(await rpc('score_roster',{p_match:cur,p_side:rl.s,p_players:null}))again();return;
 case'rsave':{rowsIn();const l=rl.rows.filter(x=>x.n!=null||x.id||x.name),no=l.filter(x=>x.n==null&&!x.id),d=l.find((x,i)=>x.n!=null&&l.findIndex(y=>y.n==x.n)!=i);if(no.length||d){msg=d?f(t('dupn'),{n:num(d.n)}):t('fewn');draw();return scrollTo(0,0)}
  if(await rpc('score_roster',{p_match:cur,p_side:rl.s,p_players:l.filter(x=>x.n!=null).map(x=>({n:x.n,name:x.name,l:!!x.l,id:x.id||null}))}))again();return}
 }}finally{saving=false}}
document.addEventListener('input',e=>{const k=e.target.dataset?.m;if(!k||!mf)return;mf[k]=e.target.value;if(k=='cat')mf.a=mf.b='';if(k=='a'&&mf.b==mf.a)mf.b='';if(k=='cat'||k=='a')draw()});
document.addEventListener('submit',async e=>{e.preventDefault();if(saving)return;saving=true;try{if(e.target.dataset.form=='join'){const n=await rpc('score_join',{p_code:$('#jc').value});if(n){await loadList();msg=f(t('joined'),{t:n});draw();scrollTo(0,0)}}
 else{const c=$('#mc').value.replace(/\D/g,''),r=c.length==6?await db.auth.mfa.challengeAndVerify({factorId:factor,code:c}):{error:1};if(r.error){msg=t('two2x');draw();$('#mc').focus()}else{msg='';page='wait';draw();await loadList()}}}finally{saving=false}});
/* ---------- start ---------- */
async function boot(){db=ocClient();const who=ls.get('ocs:who'),old=()=>{uid=who;const l=ls.get(LK());if(l){({matches:list,org:isOrg,helper}=l)}stale=true;page='list';draw()};
 let dead=!navigator.onLine;   // no answer, or Wi-Fi without internet: the log-in cannot be renewed now, but the matches on this phone stay open
 const s=db&&await Promise.race([db.auth.getSession().then(r=>{if(r.error&&/fetch|network|timeout/i.test(r.error.name+r.error.message))dead=true;return r.data?.session},()=>{dead=true;return null}),new Promise(r=>setTimeout(()=>{dead=true;r(null)},navigator.onLine?12000:2500))]);
 if(!s){if(who&&dead)return old();page='login';return draw()}
 uid=s.user.id;ls.set('ocs:who',uid);for(const k of ls.keys('ocs:'))if(/^ocs:[0-9a-f-]{36}[:!]|^ocs:list:/.test(k)&&!k.includes(uid)&&!/^ocs:[0-9a-f-]{36}:[0-9a-f-]{36}:/.test(k))ls.del(k);   // another person's matches do not stay on this phone, only taps that were never sent
 const a=await Promise.race([db.rpc('is_admin_email').then(x=>x,()=>({})),new Promise(r=>setTimeout(()=>r({}),6000))]);
 if(a.data){const{data:l}=await db.auth.mfa.getAuthenticatorAssuranceLevel();if(l?.currentLevel!='aal2'){const{data:x}=await db.auth.mfa.listFactors();factor=(x?.totp||[]).find(z=>z.status=='verified')?.id||null;page='code';return draw()}}
 await loadList()}
draw();boot();if(['localhost','127.0.0.1'].includes(location.hostname))window.__s={state,teams:()=>TEAMS,edit:()=>edit,out:()=>out.length};   // for scripts/site-tests/score-checks.js
if('serviceWorker'in navigator&&isSecureContext)navigator.serviceWorker.register('score-sw.js',{scope:'./score.html'}).catch(()=>{});
}
