// Organiser page: waiting lists (ID checks, photos, played before), level answers, old level (019).
// Usage: node scripts/site-tests/admin-checks.js <folder for screenshots>   (site on localhost:8765)
const {chromium}=require('playwright');const fs=require('fs');
const fake=fs.readFileSync(__dirname+'/fake-supabase.js','utf8');const O=process.argv[2];
const out=[];const ok=(c,n,x)=>out.push((c?'ok   ':'FAIL ')+n+(c?'':' '+JSON.stringify(x||'')));
const scn={admin:true,profile:{},players:[
 {id:'p1',player_code:'OC-RIN77',legal_name:'Rina Akter',email:'r@example.com',date_of_birth:'2004-05-01',gender:'female',phone:'+8801711000000',created_at:'2026-11-20T10:00:00Z',lvl_answered_at:'2026-11-30',lvl_national:false,lvl_league:'second',lvl_service:false,lvl_abroad:false,lvl_district:false,lvl_bksp:'never',avatar_version:1,emergency_name:'Selina Akter',emergency_relationship:'Mother',emergency_phone:'+8801722000000'},
 {id:'p2',player_code:'OC-SAM12',legal_name:'Sami Khan',email:'s@example.com',date_of_birth:'2001-01-01',gender:'male',created_at:'2026-11-21T10:00:00Z',verified_at:'2026-11-29',id_type:'nid',old_level:'club'},
 {id:'p4',player_code:'OC-TAS44',legal_name:'Tasnim Noor',email:'t@example.com',date_of_birth:'2003-02-02',gender:'female',created_at:'2026-11-22T10:00:00Z'},
 {id:'p3',player_code:'OC-NEW01',legal_name:'Nila Rahman',email:'n@example.com',date_of_birth:'2002-02-02',gender:'female',created_at:'2026-11-23T10:00:00Z',verified_at:'2026-11-29',id_type:'nid',avatar_version:1}],
 idQueue:[{player_id:'p1',player_code:'OC-RIN77',legal_name:'Rina Akter',date_of_birth:'2004-05-01',gender:'female',id_type:'birth_certificate',photo_count:2,avatar_version:1,submitted_at:'2026-11-30T09:00:00Z'}],
 photoQueue:[{player_id:'p3',player_code:'OC-NEW01',legal_name:'Nila Rahman',avatar_version:1}],history:[{id:'h1',season_key:'vb-s3',category:'Girls, open age',team_name:'Pythons',status:'approved'}],awards:[{id:'a1',season_key:'vb-s3',category:'Girls, open age',award:'setter',status:'waiting'}],
 claimQueue:[{kind:'season',id:'c1',player_id:'p1',player_code:'OC-RIN77',legal_name:'Rina Akter',season_key:'vb-s3',category:'Girls, open age',team_name:'Pythons',team_listed:true,award:null,winner_name:null,created_at:'2026-11-30'},
  {kind:'award',id:'c2',player_id:'p1',player_code:'OC-RIN77',legal_name:'Rina Akter',season_key:'vb-s3',category:'Girls, open age',team_name:'Pythons',team_listed:null,award:'setter',winner_name:'Antara Labiba Sultana Zahin',created_at:'2026-11-30'}]};
(async()=>{const b=await chromium.launch();
for(const w of [1280,375]){
 const c=await b.newContext({viewport:{width:w,height:900}});await c.addInitScript(s=>{window.__scn=s},scn);
 await c.route('**/supabase-js-2.118.0.js',r=>r.fulfill({contentType:'application/javascript',body:fake}));
 const p=await c.newPage();const errs=[];p.on('pageerror',e=>errs.push(e.message));
 p.on('dialog',d=>d.accept());
 await p.goto('http://localhost:8765/pages/admin.html');await p.waitForSelector('#admApp:not([hidden])');await p.waitForTimeout(800);
 ok((await p.textContent('#aqIdsN'))==='1'&&(await p.textContent('#aqClaimsN'))==='2'&&(await p.textContent('#aqPhotosN'))==='1',w+' queue counts');
 ok(!/idnum/.test(await p.innerHTML('[data-qpanel="ids"]')),w+' no ID number shown');
 ok(/everify/.test(await p.innerHTML('[data-qpanel="ids"]')),w+' birth certificate links to the government check');
 ok((await p.$$('[data-qpanel="ids"] .adm-qimg')).length===3,w+' profile photo, ID and school ID shown');
 const ov=await p.evaluate(()=>document.documentElement.scrollWidth-document.documentElement.clientWidth);ok(ov===0,w+' no sideways scroll',ov);
 await p.screenshot({path:`${O}/adm-ids-${w}.png`,fullPage:false});
 await p.click('[data-qtab="claims"]');await p.waitForTimeout(200);
 ok(/Name differs/.test(await p.textContent('[data-qpanel="claims"]')),w+' award claim with a different name is flagged');
 const cl=await p.$('[data-qpanel="claims"]');await cl.screenshot({path:`${O}/adm-claims-${w}.png`});
 await p.click('[data-qpanel="claims"] [data-q="approve"]');await p.waitForTimeout(300);
 ok((await p.evaluate(()=>window.__admin||[])).some(x=>x[0]==='admin_decide_claim'&&x[1].p_approve===true),w+' approve calls the database');
 // the player sent another photo while the page was open: nothing is decided on the old one
 await p.click('[data-qtab="ids"]');await p.evaluate(()=>{window.__resent='2026-12-01T09:00:00Z'});
 await p.fill('[data-qpanel="ids"] [data-f="name"]','Rina Akter Mim');await p.click('[data-qpanel="ids"] [data-q="approve"]');await p.waitForTimeout(300);
 ok(/newer photo/.test(await p.textContent('#aqMsg'))&&!(await p.evaluate(()=>window.__admin)).some(x=>x[0]==='admin_check_id'),w+' a photo that changed in the meantime is not decided on');
 ok(await p.inputValue('[data-qpanel="ids"] [data-f="name"]')==='Rina Akter Mim',w+' what was typed stays when the list is drawn again');
 await p.fill('[data-qpanel="ids"] [data-f="name"]','Rina Akter');await p.evaluate(()=>{window.__resent=null});
 const no=async()=>(await p.evaluate(()=>window.__admin)).filter(x=>x[0]==='admin_reject_id');
 await p.click('[data-qpanel="ids"] [data-q="reject"]');await p.waitForTimeout(200);ok(!(await no()).length&&/Choose the reason/.test(await p.textContent('[data-qpanel="ids"] .adm-qmsg')),w+' an ID is not turned down without a reason');
 await p.selectOption('[data-why]','cut_off');await p.locator('[data-qpanel="ids"] .adm-qitem').first().screenshot({path:`${O}/adm-why-${w}.png`});await p.click('[data-qpanel="ids"] [data-q="reject"]');await p.waitForTimeout(400);ok((await no()).some(x=>x[1].p_why==='cut_off'),w+' the reason goes to the database');
 await p.evaluate(()=>{window.__removeFails=true});
 await p.click('[data-qtab="ids"]');await p.click('[data-qpanel="ids"] [data-q="approve"]');await p.waitForTimeout(300);
 const ck=(await p.evaluate(()=>window.__admin)).find(x=>x[0]==='admin_check_id');ok(ck&&ck[1].p_dob==='2004-05-01'&&ck[1].p_gender==='female',w+' ID approval sends name, DOB and gender');
 // an ID photo that could not be deleted is not passed over in silence
 await p.waitForSelector('#aqMsg button',{timeout:8000});await p.evaluate(()=>{window.__removeFails=false});
 await p.click('#aqMsg button');await p.waitForTimeout(300);
 ok(/deleted/.test(await p.textContent('#aqMsg'))&&!(await p.$('#aqMsg button')),w+' ID photo can be deleted again after a lost connection');
 await p.click('[data-qtab="photos"]');await p.waitForTimeout(200);
 ok(/Ask for a new photo/.test(await p.textContent('[data-qpanel="photos"]')),w+' new photos can be sent back');
 ok((await p.locator('[data-qpanel="photos"] .acct-msg-info').count())===1,w+' a new photo after the ID check comes with a warning');
 await p.click('[data-qpanel="photos"] [data-q="reject"]');await p.waitForTimeout(300);
 ok((await p.evaluate(()=>window.__admin)).some(x=>x[0]==='admin_ask_new_photo'&&x[1].p_player==='p3'),w+' asking for a new photo calls the database');
 ok(/photo removed/i.test(await p.textContent('#aqMsg')),w+' and says so');
 await p.click('[data-look="p1"]');await p.waitForTimeout(300);
 ok(/Selina Akter, Mother/.test(await p.textContent('#admLook'))&&!!(await p.$('#admLook a[href="tel:+8801722000000"]')),w+' look-up shows the emergency contact');
 ok(!!(await p.$('#lookAskPhoto')),w+' look-up can ask any player with a photo for a new one');
 await p.click('[data-look="p2"]');await p.waitForTimeout(300);
 ok(!(await p.$('#lookAskPhoto')),w+' no button for a player without a photo');
 await p.click('[data-look="p2"]');await p.waitForTimeout(300);
 ok(/picked before/.test(await p.textContent('#admLook')),w+' look-up shows the old level');
 ok(/Volleyball Season 3[\s\S]*Pythons/.test(await p.textContent('#admLookPast'))&&/Best setter[\s\S]*Waiting/i.test(await p.textContent('#admLookPast')),w+' look-up shows past seasons and awards',await p.textContent('#admLookPast'));
 // a known player: the ID was seen before (038)
 ok(!(await p.$('[data-seen="p2"]'))&&!!(await p.$('[data-seen="p4"]'))&&/ID photo checked \(National ID card\)/.test(await p.textContent('#admRows')),w+' a player who is not verified yet can be marked as seen',await p.textContent('#admRows'));
 await p.locator('.adm-table-wrap').screenshot({path:`${O}/adm-seen-table-${w}.png`});
 await p.click('[data-seen="p4"]');await p.waitForTimeout(300);
 ok(await p.inputValue('#seenName')==='Tasnim Noor'&&await p.inputValue('#seenGender')==='female'&&await p.evaluate(()=>document.activeElement.id)==='seenName',w+' the form opens with the player\'s details');
 await p.locator('#seenForm').screenshot({path:`${O}/adm-seen-${w}.png`});
 await p.fill('#seenName','Tasnim Noor Jahan');await p.click('#seenSave');await p.waitForTimeout(500);
 const sn=(await p.evaluate(()=>window.__admin)).find(x=>x[0]==='admin_id_seen');ok(sn&&sn[1].p_legal_name==='Tasnim Noor Jahan'&&sn[1].p_type===null&&/gets an email/.test(await p.textContent('#admLookBody'))&&!(await p.$('#seenForm')),w+' marking as verified calls the database and says so',sn);
 ok(/ID already seen/.test(await p.textContent('#admRows'))&&!(await p.$('[data-seen="p4"]')),w+' the list shows it');
 const tr=await p.$('.adm-table-wrap');await tr.screenshot({path:`${O}/adm-table-${w}.png`});
 // the backup holds every table a season needs, and says so when one could not be read
 const save=async()=>{const [d]=await Promise.all([p.waitForEvent('download'),p.click('#admBackup')]);return {name:d.suggestedFilename(),j:JSON.parse(fs.readFileSync(await d.path(),'utf8'))};};
 const b1=await save();
 ok(['profiles','consent_records','parent_notices','id_submissions','events','event_categories','teams','team_members','team_payments','captain_codes','player_history','player_awards','player_stories','email_queue'].every(k=>k in b1.j),w+' backup holds every table',Object.keys(b1.j));
 ok(b1.j.profiles.length===4,w+' backup holds the players');
 await p.evaluate(()=>{window.__fail=/^team_payments:/});const b2=await save();
 ok(/NOT-COMPLETE/.test(b2.name)&&/team_payments/.test(await p.textContent('#admMsg')),w+' a backup with a gap says what is missing');
 await p.evaluate(()=>{window.__fail=null});
 ok(errs.length===0,w+' no script errors',errs);await c.close();}
console.log(out.join('\n'));await b.close();})();
