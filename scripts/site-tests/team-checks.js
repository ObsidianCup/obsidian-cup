// My account → Team (026): start a team, join with the link, squad, payment.
// Usage: node scripts/site-tests/team-checks.js <folder for screenshots>   (site on localhost:8765)
const {chromium,devices}=require('playwright');const fs=require('fs');
const fake=fs.readFileSync(__dirname+'/fake-supabase.js','utf8');const O=process.argv[2]||'.';
const out=[];const ok=(c,n,x)=>out.push((c?'ok   ':'FAIL ')+n+(c?'':' '+JSON.stringify(x||'')));
const FULL={player_code:'OC-UF023',legal_name:'Uriana Faiha',date_of_birth:'2004-01-01',gender:'female',phone:'+8801711000000',school:'X',sports:['volleyball'],verified_at:'2026-11-30T10:00:00Z',photo_ok:true,avatar_version:1};
const OPEN=[{category_id:'c1',event_name:'Obsidian Volleyball Cup Season 5',category:'Girls, open age',price:3500,places_left:3,payment_number:'01700000000'}];
const TEAM={team_id:'t1',team_name:'Night Owls',join_code:'T-ABC234',status:'forming',is_captain:true,my_status:'approved',event_name:'Obsidian Volleyball Cup Season 5',category:'Girls, open age',price:3500,payment_number:'01700000000',slot_held_until:new Date(Date.now()+40*3600e3).toISOString(),paid_at:null,payment_status:null,ready_problem:'not_paid',players:2,min_players:6,max_players:12};
const ROSTER=[{player_id:'u1',name:'Uriana Faiha',player_code:'OC-UF023',status:'approved',problem:null},{player_id:'u2',name:'Mim Khan',player_code:'OC-MK234',status:'requested',problem:'id_not_checked'},{player_id:'u3',name:'Tuli Das',player_code:'OC-TD345',status:'approved',problem:null}];
async function open(b,scn,o,url){const c=await b.newContext(o||{viewport:{width:1280,height:900}});await c.addInitScript(x=>{window.__scn=x},Object.assign({profile:FULL,level:'amateur'},scn));
 await c.route('**/supabase-js-2.118.0.js',r=>r.fulfill({contentType:'application/javascript',body:fake}));
 const p=await c.newPage();p.__e=[];p.on('pageerror',e=>p.__e.push(e.message));await p.goto('http://localhost:8765/pages/account.html'+(url||'#team'));
 await p.waitForSelector('[data-view="app"]:not([hidden])');await p.waitForTimeout(1600);return p;}
(async()=>{const b=await chromium.launch();
 // nothing open
 let p=await open(b,{});ok(/not open yet/i.test(await p.textContent('#teamApp')),'no open tournament: registration not open yet');
 ok(!(await p.$('.acctx-soon')),'the Team tab no longer says Soon');await p.context().close();
 // start a team
 p=await open(b,{openCats:OPEN});ok(!(await p.$('#tmStartForm'))&&await p.locator('.mr li').count()===6&&/Starting a team does not hold a place/.test(await p.textContent('.mr')),'a captain first gets the must-read page');
 await p.screenshot({path:`${O}/mr-cap.png`,fullPage:true});await p.click('[data-tm=read]');await p.waitForTimeout(600);ok(!(await p.$('.mr'))&&await p.evaluate(()=>document.activeElement.id)==='tmCat','then the form, ready to fill in');
 await p.reload();await p.waitForTimeout(1800);ok(!(await p.$('.mr'))&&!!(await p.$('#tmStartForm')),'the must-read page comes once');
 await p.click('#tmStartForm button[type=submit]');await p.waitForTimeout(150);
 ok((await p.textContent('#tmStartMsg')).length>5,'starting without a category says so');
 await p.selectOption('#tmCat','c1');await p.fill('#tmName','Night Owls');await p.click('#tmStartForm button[type=submit]');await p.waitForTimeout(300);
 ok(/Tick/.test(await p.textContent('#tmStartMsg'))&&!(await p.evaluate(()=>window.__team||[])).some(x=>x[0]==='start_team'),'a captain cannot start a team without agreeing');
 for(const x of await p.$$('#tmStartForm [data-agree]'))await x.check();await p.click('#tmStartForm button[type=submit]');await p.waitForTimeout(400);
 ok(await p.evaluate(()=>['participation','captain_declaration','payment'].every(k=>(window.__agreed||[]).includes(k+' '+OC_LEGAL[k]))),'what the captain agreed to is saved with its version');
 ok((await p.evaluate(()=>window.__team||[])).some(x=>x[0]==='start_team'&&x[1].p_team_name==='Night Owls'),'a team is started with the chosen category and name');
 ok(p.__e.length===0,'start: no script errors',p.__e);await p.context().close();
 // every ID first, then the payment (044)
 p=await open(b,{teams:[TEAM],roster:ROSTER.map(r=>({...r,problem:'id_not_checked'})),openCats:OPEN,noId:['u3']},{...devices['iPhone 13']});
 {await p.evaluate(()=>document.querySelectorAll('.th details').forEach(d=>{d.open=true;}));const t=await p.textContent('#teamApp');
 ok(!/01700000000/.test(t)&&!(await p.$('.tm-payform')),'an ID is missing: no bKash number and nothing to fill in');
 ok(/Tuli Das: ID not sent yet/.test(await p.textContent('.tm-wait'))&&/Uriana Faiha: ID sent/.test(await p.textContent('.tm-wait'))&&/4 more accepted players/.test(await p.textContent('.tm-wait')),'the captain reads who is missing',await p.textContent('.tm-wait'));
 await p.locator('.tm-pay').scrollIntoViewIfNeeded();await p.screenshot({path:`${O}/team-ids-first.png`});ok(p.__e.length===0,'ids first: no script errors',p.__e);await p.context().close();}
 // captain view: link, squad, payment
 for(const [n,o] of [['laptop',null],['phone',{...devices['iPhone 13']}]]){
  p=await open(b,{teams:[{...TEAM,min_players:2}],roster:ROSTER,openCats:OPEN,terms:[{team_id:'t1',vice_id:null,pay_until:new Date(Date.now()+160*3600e3).toISOString(),late_fee_per_day:100,late_charge:0}],teamRows:[{id:'t1',coach_name:null}]},o);
  await p.evaluate(()=>document.querySelectorAll('.th details').forEach(d=>{d.open=true;}));   // rows of the dashboard
  const txt=await p.textContent('#teamApp');
  ok(/T-ABC234/.test(await p.inputValue('.tm-link input'))&&/01700000000/.test(txt)&&/3,500|3500/.test(txt),n+': captain sees the team link, the bKash number and the fee');
  ok(/ID not checked/.test(txt),n+': a player who is not ready says why');
  ok(/every day of delay adds ৳100/.test(txt),n+': the deadline line says what a late day costs');
  if(await p.locator('[data-tm=vice]').count()){await p.locator('[data-tm=vice]').first().click();await p.waitForTimeout(300);}
  ok((await p.evaluate(()=>window.__team||[])).some(x=>x[0]==='captain_set_vice'&&x[1].p_player),n+': the captain chooses a vice captain');
  await p.fill('.tm-coach [name=coach]','Coach Kamal');await p.click('.tm-coach [type=submit]');await p.waitForTimeout(300);
  ok((await p.evaluate(()=>window.__team||[])).some(x=>x[0]==='captain_set_coach'&&x[1].p_name==='Coach Kamal'),n+': the captain names a coach');
  await p.context().grantPermissions(['clipboard-read','clipboard-write']).catch(()=>{});await p.click('[data-copy="01700000000"]');await p.waitForTimeout(150);
  ok(await p.evaluate(()=>navigator.clipboard.readText())==='01700000000'&&(await p.textContent('[data-copied]')).length>2&&(await p.locator('[data-copy="T-ABC234"]').boundingBox()).height>=44,n+': the bKash number is copied, and screen readers hear it');
  ok(await p.evaluate(()=>[...document.querySelectorAll('#teamApp input,#teamApp select')].every(i=>i.labels.length)),n+': every box in the Team tab has its label');
  await p.locator('.tm-pay').screenshot({path:`${process.argv[2]}/pay-${n.replace(/\W+/g,'-')}.png`});
  await p.click('.tm-payform button[type=submit]');await p.waitForTimeout(100);
  ok((await p.textContent('.tm-payform .tm-msg')).length>5,n+': a missing transaction ID is refused');
  await p.fill('.tm-payform [name=txid]','9ab3kd82lq');await p.click('.tm-payform button[type=submit]');await p.waitForTimeout(300);
  ok((await p.evaluate(()=>window.__team||[])).some(x=>x[0]==='submit_payment'&&x[1].p_txid==='9AB3KD82LQ'),n+': the transaction ID is sent, tidied');
  const ov=await p.evaluate(()=>document.documentElement.scrollWidth-document.documentElement.clientWidth);ok(ov===0,n+': no sideways scroll',ov);
  await p.screenshot({path:`${O}/team-captain-${n}.png`,fullPage:true});
  ok(p.__e.length===0,n+': no script errors',p.__e);await p.context().close();}
 // a category with a limit (042): places left, a place held after the waitlist, and the waitlist itself
 for(const [n,row,left,st,re] of [['places left',{},2,'forming',/2 of 6 places left/],['held place',{place_held_until:new Date(Date.now()+20*3600e3).toISOString()},0,'forming',/A place is held for this team until/],['waitlist',{},0,'waitlist',/do not send any money now/]]){
  p=await open(b,{teams:[{...TEAM,status:st,min_players:2}],roster:ROSTER,openCats:[{...OPEN[0],team_slots:6,places_left:left}],terms:[{team_id:'t1',vice_id:null,late_fee_per_day:100,late_charge:0}],teamRows:[{id:'t1',category_id:'c1',coach_name:null,...row}]});
  const t=await p.textContent('#teamApp');ok(re.test(t)&&(st==='waitlist')===!(await p.$('.tm-payform'))&&p.__e.length===0,'limit: '+n,t.slice(0,300));await p.context().close();}
 // confirmed: players can still change until 5 days before; unpaid: the captain can withdraw (035)
 for(const [days,yes] of [[20,true],[4,false]]){p=await open(b,{teams:[{...TEAM,status:'confirmed',paid_at:new Date().toISOString(),starts_on:new Date(Date.now()+days*864e5).toISOString().slice(0,10)}],roster:ROSTER,openCats:[],terms:[{team_id:'t1',vice_id:null,late_fee_per_day:100,late_charge:0}]});
  ok((await p.locator('[data-tm=remove]').count()>0)===yes&&await p.locator('[data-tm=withdraw]').count()===0,'confirmed, '+days+' days before: players '+(yes?'can':'cannot')+' change');await p.context().close();}
 p=await open(b,{teams:[TEAM],roster:ROSTER,openCats:[],terms:[{team_id:'t1',vice_id:null,late_fee_per_day:100,late_charge:0}]});p.on('dialog',d=>d.accept());await p.click('[data-tm=withdraw]');await p.waitForTimeout(300);
 ok((await p.evaluate(()=>window.__team||[])).some(x=>x[0]==='withdraw_team'),'an unpaid team can be withdrawn by its captain');await p.context().close();
 // 045: lost places say why; a player cannot walk out of a locked list; a double press sends once
 for(const [why,re] of [['ids',/too few players had an ID/],['full',/no place opened for your team/],[null,/./]]){p=await open(b,{teams:[{...TEAM,status:'withdrawn'}],teamRows:why?[{id:'t1',release_why:why}]:[]});ok(re.test(await p.textContent('.tm-need')),'withdrawn, '+why+': the card says why');await p.context().close();}
 for(const [days,yes] of [[20,true],[4,false]]){p=await open(b,{teams:[{...TEAM,is_captain:false,status:'submitted',paid_at:new Date().toISOString(),starts_on:new Date(Date.now()+days*864e5).toISOString().slice(0,10)}],roster:ROSTER});ok((await p.locator('[data-tm=leave]').count()>0)===yes,'paid, '+days+' days before: a player '+(yes?'can':'cannot')+' leave');await p.context().close();}
 p=await open(b,{teams:[{...TEAM,min_players:2}],roster:ROSTER.filter(r=>!r.problem),openCats:OPEN});await p.evaluate(()=>document.querySelectorAll('.th details').forEach(d=>{d.open=true;}));await p.fill('.tm-payform [name=txid]','9AB3KD82LQ');await p.evaluate(()=>{const x=document.querySelector('.tm-payform [type=submit]');x.click();x.click();x.click();});await p.waitForTimeout(500);
 ok((await p.evaluate(()=>window.__team||[])).filter(x=>x[0]==='submit_payment').length===1,'pressing three times sends the payment once');await p.context().close();
 // join with a link
 p=await open(b,{joinTeam:{team_name:'Night Owls',event_name:'Season 5',category:'Girls, open age',status:'forming'}},null,'?join=T-ABC234');
 ok(/Night Owls/.test(await p.textContent('.tm-join')),'the team link shows which team');
 ok(!(await p.$('[data-tm="join"]'))&&/Send your ID today/.test(await p.textContent('.mr'))&&/Night Owls/.test(await p.textContent('.tm-join')),'a player first gets their own must-read page');await p.click('[data-tm=read]');await p.waitForTimeout(600);
 await p.click('[data-tm="join"]');await p.waitForTimeout(300);
 ok(/Tick/.test(await p.textContent('#tmJoinMsg'))&&!(await p.evaluate(()=>window.__team||[])).some(x=>x[0]==='request_join'),'a player cannot ask to join without agreeing');
 await p.check('.tm-join [data-agree]');await p.click('[data-tm="join"]');await p.waitForTimeout(400);
 ok((await p.evaluate(()=>window.__team||[])).some(x=>x[0]==='request_join'&&x[1].p_join_code==='T-ABC234'),'joining sends the request');
 ok(p.__e.length===0,'join: no script errors',p.__e);await p.context().close();
 // a team link opened before logging in is kept until the player has an account (23 Dec 2026)
 p=await open(b,{joinTeam:{team_name:'Night Owls',event_name:'Season 5',category:'Girls, open age',status:'forming'}},null,'?join=T-ABC234');
 await p.goto('http://localhost:8765/pages/account.html');await p.waitForSelector('.tm-join',{state:'attached'});await p.waitForURL(/#team/,{timeout:5000}).catch(()=>{});
 ok(/#team/.test(p.url())&&/Night Owls/.test(await p.textContent('.tm-join')),'the invite is still there when the link is gone from the address, and the Team tab opens',p.url()+' '+await p.textContent('.tm-join'));
 await p.click('[data-tm="join-cancel"]');await p.waitForTimeout(300);await p.goto('http://localhost:8765/pages/account.html');await p.waitForTimeout(1800);
 ok(!(await p.$('.tm-join')),'Cancel forgets the invite');await p.context().close();
 // an organiser's own Honours list shows only their own seasons and awards (organisers can read everyone's rows)
 p=await open(b,{history:[{id:'h1',player_id:'u1',season_key:'vb-s3',category:'Girls, open age',team_name:'Pythons',status:'approved'},{id:'h2',player_id:'u9',season_key:'vb-s3',category:'Boys, open age',team_name:'Zenith',status:'approved'}],
  awards:[{id:'a9',player_id:'u9',season_key:'vb-s3',category:'Girls, open age',award:'mvp',status:'approved'}]},null,'#trophies');
 const hon=await p.textContent('#trophyShelf');ok(/Pythons/.test(hon)&&!/Zenith/.test(hon)&&!/MVP/.test(hon),'Honours shows only my own seasons and awards',hon);
 ok(p.__e.length===0,'honours: no script errors',p.__e);await p.context().close();
 console.log(out.join('\n'));await b.close();})();
