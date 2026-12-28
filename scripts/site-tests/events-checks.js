// Organiser page → Tournaments and Payments (026).
// Usage: node scripts/site-tests/events-checks.js <folder for screenshots>   (site on localhost:8765)
const {chromium}=require('playwright');const fs=require('fs');
const fake=fs.readFileSync(__dirname+'/fake-supabase.js','utf8');const O=process.argv[2]||'.';
const out=[];const ok=(c,n,x)=>out.push((c?'ok   ':'FAIL ')+n+(c?'':' '+JSON.stringify(x||'')));
const scn={admin:true,profile:{},players:[{id:'pl1',legal_name:'Rina Akter',player_code:'OC-RIN77',date_of_birth:'2004-05-01',phone:'+8801711000000',emergency_name:'Selina Akter',emergency_relationship:'Mother',emergency_phone:'+8801722000000'}],
 memberRows:[{team_id:'t1',player_id:'pl1'}],roster:[{player_id:'pl1',name:'Rina',player_code:'OC-RIN77',status:'approved',problem:'id_not_checked'}],
 events:[{id:'e1',name:'Obsidian Volleyball Cup Season 5',sport:'volleyball',status:'open',starts_on:'2027-02-12',venue:'National Volleyball Stadium',fee_bdt:null,price_early:3500,payment_number:'01700000000',pay_by:null,late_fee_per_day:0,
  event_categories:[{id:'c1',name:'Girls, open age',gender:'female',max_age:null,min_players:6,max_players:12,team_slots:8},{id:'c2',name:'U19 boys',gender:'male',max_age:19,min_players:6,max_players:12,team_slots:6}]}],
 evTeams:[{team_id:'t1',team_name:'Night Owls',category:'Girls, open age',status:'forming',players:7,paid_at:null,slot_held_until:'2027-01-10T10:00:00Z',ready_problem:'not_paid'},{team_id:'t2',team_name:'Old Hawks',category:'U19 boys',status:'withdrawn',players:0,paid_at:null,slot_held_until:'2026-12-01T10:00:00Z',ready_problem:'not_paid'},{team_id:'t3',team_name:'Lost Lions',category:'U19 boys',status:'withdrawn',players:0,paid_at:'2027-01-05T10:00:00Z',slot_held_until:null,ready_problem:null}],
 teamRows:[{id:'t1',name:'Night Owls',captain_id:'pl1',category_id:'c1',status:'confirmed',coach_name:'Coach Kamal'},{id:'t3',name:'Lost Lions',status:'withdrawn',release_why:'ids'}],
 evTerms:[{team_id:'t1',own_deadline:true,pay_until:'2027-01-15T10:00:00Z',late_charge:200},{team_id:'t2',own_deadline:false,pay_until:'2026-12-06T10:00:00Z',late_charge:0}],
 payQueue:[{payment_id:'pay1',team_name:'Night Owls',event_name:'Season 5',category:'Girls, open age',txid:'9AB3KD82LQ',amount:3500,from_last4:'1234',submitted_at:'2026-11-30T10:00:00Z'}]};
(async()=>{const b=await chromium.launch();
for(const w of [1280,375]){
 const c=await b.newContext({viewport:{width:w,height:900}});await c.addInitScript(s=>{window.__scn=s},scn);
 await c.route('**/supabase-js-2.118.0.js',r=>r.fulfill({contentType:'application/javascript',body:fake}));
 const p=await c.newPage();const errs=[];p.on('pageerror',e=>errs.push(e.message));const asked=[];p.on('dialog',d=>{asked.push(d.message());d.accept()});
 await p.goto('http://localhost:8765/pages/admin.html');await p.waitForSelector('#admApp:not([hidden])');await p.waitForTimeout(1000);
 ok((await p.textContent('#aqPaymentsN'))==='1'&&/1/.test(await p.textContent('#aqCount')),w+' payments count, also in the waiting total');
 await p.click('[data-qtab="payments"]');await p.waitForTimeout(200);
 ok(/9AB3KD82LQ/.test(await p.textContent('[data-qpanel="payments"]')),w+' payment shows the transaction ID');
 {const am=await p.getAttribute('[data-txid]','data-amount'),see=async x=>{await p.fill('#payMatch',x);return p.textContent('.adm-match');};
  ok(/Found, with/.test(await see('Received Tk '+Number(am).toLocaleString('en-IN')+'.00 TrxID 9AB3KD82LQ'))&&/is not next to it/.test(await see('Received Tk 5.00 TrxID 9AB3KD82LQ'))&&/Not in the text/.test(await see('TrxID ZZZZZZZZZZ')),w+' payments pasted from bKash are matched');await p.fill('#payMatch','');}
 await p.screenshot({path:`${O}/adm-pay-${w}.png`});
 await p.click('[data-pay-ok]');await p.waitForTimeout(300);ok(/bKash app/.test(asked.join())&&/৳/.test(asked.join()),w+' Received asks first, with team, amount and transaction ID',asked);
 ok((await p.evaluate(()=>window.__admin||[])).some(x=>x[0]==='admin_decide_payment'&&x[1].p_payment==='pay1'&&x[1].p_received===true),w+' Received calls the database');
 ok(/Season 5/.test(await p.textContent('#evList')),w+' tournament listed');
 await p.click('[data-ev-open]');await p.waitForTimeout(400);
 const body=await p.textContent('#evList');
 ok(/U19 boys/.test(body)&&/Night Owls/.test(body),w+' manage shows categories and teams');
 // deadlines (034)
 const dl=await p.textContent('.ev-teams');ok(/Coach: Coach Kamal/.test(dl)&&/own deadline/.test(dl)&&/200/.test(dl)&&/Give more time/.test(dl),w+' team list shows the own deadline, the late charge and more time for a released team',dl);
 await p.click('[data-due=t1]');await p.fill('#evDueAt','2027-02-08');await p.click('.ev-dueform [type=submit]');ok(/5 days before the first day.*7 February 2027/.test(await p.textContent('.ev-dueform .tm-msg')),w+' no deadline after the last day to pay');await p.fill('#evDueAt','2027-02-07');await p.click('.ev-dueform [type=submit]');await p.waitForTimeout(300);
 await p.click('[data-due=t1]');await p.click('[data-due-general]');await p.waitForTimeout(300);
 await p.click('[data-due=t2]');await p.click('.ev-dueform [type=submit]');ok((await p.textContent('.ev-dueform .tm-msg')).length>5,w+' an empty deadline is refused');await p.screenshot({path:`${O}/adm-deadline-${w}.png`,fullPage:true});await p.click('[data-due-cancel]');
 await p.click('[data-back=t3]');await p.waitForTimeout(300);ok(/24 hours/.test(asked.join())&&(await p.evaluate(()=>window.__admin||[])).some(x=>x[0]==='admin_restore_team'&&x[1].p_team==='t3')&&await p.locator('[data-back]').count()===1,w+' a team that lost its place over IDs can get it back, only that team (045)');
 await p.click('[data-withdraw=t1]');await p.waitForTimeout(200);ok((await p.evaluate(()=>window.__admin||[])).some(x=>x[0]==='withdraw_team'&&x[1].p_team==='t1'),w+' an organiser can withdraw a team');
 await p.click('[data-cat-edit=c2]');ok(await p.inputValue('.cat-form [name=name]')==='U19 boys'&&await p.inputValue('.cat-form [name=max_age]')==='19',w+' a category opens for editing, filled in');await p.fill('.cat-form [name=fee_bdt]','2500');await p.click('.cat-form [type=submit]');await p.waitForTimeout(300);
 ok((await p.evaluate(()=>window.__ev||[])).some(x=>x[0]==='event_categories'&&x[1]==='update'&&x[2].fee_bdt===2500),w+' and is saved, not added again',await p.evaluate(()=>window.__ev));
 const due=(await p.evaluate(()=>window.__admin||[])).filter(x=>x[0]==='admin_set_team_deadline').map(x=>x[1]);
 ok(due.length===2&&due[0].p_team==='t1'&&due[0].p_at==='2027-02-07T17:59:59.000Z'&&due[1].p_at===null,w+' one team gets its own deadline, and goes back to the general one',due);
 await p.selectOption('.ev-status','draft');await p.waitForTimeout(200);await p.selectOption('.ev-status','open');await p.waitForTimeout(200);
 ok(/still needs: .*deadline/.test(await p.textContent('#evMsg'))&&await p.inputValue('.ev-status')==='draft',w+' a tournament without a payment deadline cannot open',await p.textContent('#evMsg'));
 ok(await p.inputValue('.cat-form [name=team_slots]')==='6',w+' a new category starts with 6 places');await p.fill('.cat-form [name=name]','Girls U19');await p.fill('.cat-form [name=max_age]','');await p.click('.cat-form button[type=submit]');await p.waitForTimeout(200);
 ok(/U19/.test(await p.textContent('#evMsg'))&&!(await p.evaluate(()=>window.__ev||[])).some(x=>x[1]==='insert'),w+' a U19 category without an oldest age is refused',await p.textContent('#evMsg'));
 await p.fill('.cat-form [name=name]','Boys, open age');await p.click('.cat-form button[type=submit]');await p.waitForTimeout(300);
 ok((await p.evaluate(()=>window.__ev||[])).some(x=>x[0]==='event_categories'&&x[1]==='insert'),w+' category is added');
 await p.click('[data-ev-confirm]');await p.waitForTimeout(300);
 ok((await p.evaluate(()=>window.__admin||[])).some(x=>x[0]==='confirm_ready_teams'),w+' confirm ready teams calls the database');
 await p.click('#evNew');await p.waitForTimeout(150);await p.fill('#evNewForm [name=name]','Futsal Cup Season 2');await p.fill('#evNewForm [name=payment_number]','123');
 await p.click('#evNewForm button[type=submit]');await p.waitForTimeout(200);
 ok(/01XXXXXXXXX/.test(await p.textContent('#evMsg')),w+' a wrong bKash number is refused',await p.textContent('#evMsg'));
 await p.click('[data-squad="t1"]');await p.waitForSelector('.ev-squad');ok(/Rina Akter[\s\S]*ID not checked yet[\s\S]*\+8801711000000/.test(await p.textContent('.ev-squad')),w+' an organiser sees who is in a team, what is missing and the phone number');
 await p.locator('.ev-squad').scrollIntoViewIfNeeded();await p.screenshot({path:`${O}/adm-squad-${w}.png`});
 await p.click('[data-ev-sheet]');await p.waitForSelector('#evSheetBox');ok(/Night Owls[\s\S]*Rina Akter[\s\S]*Captain[\s\S]*Selina Akter, Mother/.test(await p.textContent('#evSheetBox')),w+' match-day list has the team, the captain and the emergency contact');
 await p.screenshot({path:`${O}/adm-sheet-${w}.png`});await p.keyboard.press('Escape');ok(!(await p.$('#evSheetBox')),w+' Escape closes the list');
 const ov=await p.evaluate(()=>document.documentElement.scrollWidth-document.documentElement.clientWidth);ok(ov===0,w+' no sideways scroll',ov);
 await (await p.$('#admEvents')).screenshot({path:`${O}/adm-events-${w}.png`});
 ok(errs.length===0,w+' no script errors',errs);await c.close();}
console.log(out.join('\n'));await b.close();})();
