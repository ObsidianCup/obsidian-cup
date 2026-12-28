const {chromium}=require('playwright');const fs=require('fs');const S=process.argv[2];const fake=fs.readFileSync(__dirname+'/fake-supabase.js','utf8');
const out=[];const ok=(c,name,extra)=>{out.push((c?'ok   ':'FAIL ')+name+(c?'':' '+JSON.stringify(extra||'')))};
// Stand-in for Cloudflare's check: 'slow' gives its answer after 1.5 seconds, 'tap' waits for the visitor.
const fakeTurnstile=k=>`(()=>{let n=0;const t0=Date.now();window.turnstile={render:(s,o)=>{if('${k}'==='tap')setTimeout(o['before-interactive-callback'],0);return 'w'+n++},getResponse:()=>'${k}'==='slow'&&Date.now()-t0>1500?'tok':'',reset(){}};window.ocTurnstileLoaded()})()`;
async function open(b,{scn,lang='en',w=375,captcha=false,blockCaptcha=false,fakeCaptcha=null,hash=''}){
 const c=await b.newContext({viewport:{width:w,height:900}});
 await c.addInitScript(([l,s])=>{try{localStorage.setItem('oc_lang',l)}catch(e){};window.__scn=s},[lang,scn]);
 await c.route('**/supabase-js-2.118.0.js',r=>r.fulfill({contentType:'application/javascript',body:fake}));
 await c.route('**/js/config.js',async r=>{const res=await r.fetch();let t=await res.text();if(!captcha)t=t.replace(/turnstileSiteKey:\s*"[^"]*"/,'turnstileSiteKey: ""');r.fulfill({response:res,body:t})});
 await c.route(/googletagmanager|google-analytics|fonts\.g/,r=>r.abort());
 await c.route(/challenges\.cloudflare/,r=>blockCaptcha?r.abort():fakeCaptcha?r.fulfill({contentType:'application/javascript',body:fakeTurnstile(fakeCaptcha)}):r.continue());
 const p=await c.newPage();p.setDefaultTimeout(8000);p.__errs=[];p.on('pageerror',e=>p.__errs.push(e.message));
 await p.goto('http://localhost:8765/pages/account.html'+hash);return p;}
const view=p=>p.evaluate(()=>{const v=[...document.querySelectorAll('[data-view]')].find(e=>!e.hidden);return v&&v.dataset.view});
const txt=(p,sel)=>p.$eval(sel,e=>e.textContent.trim());
const over=p=>p.evaluate(()=>document.documentElement.scrollWidth-document.documentElement.clientWidth);
(async()=>{const b=await chromium.launch();
// ---------- new password from a reset link, with and without two-step login ----------
for(const lang of ['en','bn'])for(const twoStep of [false,true])for(const w of [375,1280]){
 const n=`${lang} ${w} new password${twoStep?' with two-step login':''}`;
 const p=await open(b,{scn:{twoStep},lang,w,hash:'#type=recovery'});await p.waitForSelector('[data-view="newpass"]:not([hidden])');await p.waitForTimeout(150);
 ok(await p.isVisible('#newpassCode')===twoStep,`${n}: code box only when needed`);ok(await over(p)===0,`${n}: no sideways scroll`);
 await p.fill('#newPassword','goodpass12');await p.fill('#newPassword2','goodpass12');
 const save=()=>p.click('#newpassForm button[type=submit]');const saved=()=>p.evaluate(()=>window.__log.includes('newPassword'));
 if(twoStep){
  await save();await p.waitForTimeout(150);ok(!(await saved())&&(await txt(p,'#newpassMsg')).length>5,`${n}: no code, asks for it`);
  await p.fill('#newpassCode','000000');await save();await p.waitForTimeout(150);ok(!(await saved())&&(await txt(p,'#newpassMsg')).length>5&&await p.inputValue('#newPassword')==='goodpass12',`${n}: wrong code, passwords kept`);
  if(S)await p.screenshot({path:`${S}/newpass-${lang}-${w}.png`});
  await p.fill('#newpassCode','123456');
 }
 await save();await p.waitForTimeout(300);ok(await saved()&&await view(p)!=='newpass',`${n}: saved and moves on`,await view(p));
 ok(p.__errs.length===0,`${n}: no script errors`,p.__errs);await p.context().close();
}
// ---------- logged out ----------
for(const lang of ['en','bn']){
 let p=await open(b,{scn:{session:false},lang});await p.waitForSelector('[data-view="auth"]:not([hidden])');
 ok(await over(p)===0,`${lang} auth no sideways scroll`);
 await p.click('#authSubmit');ok((await txt(p,'#authErr')).length>5,`${lang} empty log in shows a message`);
 await p.fill('#authEmail','rina@example.com');await p.fill('#authPassword','short');await p.click('#authSubmit');ok((await txt(p,'#authErr')).length>5,`${lang} short password message`);
 await p.fill('#authPassword','wrongpass1');await p.click('#authSubmit');await p.waitForTimeout(200);ok(await view(p)==='auth'&&(await txt(p,'#authErr')).length>5,`${lang} wrong password stays with message`);
 ok(!(await p.$eval('#authSubmit',e=>e.disabled||e.dataset.busy)),`${lang} button usable again after an error`);
 await p.fill('#authPassword','goodpass12');await p.click('#authSubmit');await p.waitForSelector('[data-view="app"]:not([hidden]),[data-view="sports"]:not([hidden]),[data-view="consent"]:not([hidden])');ok(true,`${lang} log in goes forward`);
 ok(p.__errs.length===0,`${lang} auth no script errors`,p.__errs);await p.context().close();
 // sign up
 p=await open(b,{scn:{session:false},lang});await p.waitForSelector('[data-view="auth"]:not([hidden])');
 await p.click('[data-tab="signup"]');
 await p.fill('#authName','Test Player');await p.fill('#authEmail','taken@example.com');await p.fill('#authPassword','goodpass12');await p.fill('#authPassword2','goodpass13');await p.click('#authSubmit');ok((await txt(p,'#authErr')).length>5,`${lang} password mismatch message`);
 await p.fill('#authPassword2','goodpass12');await p.click('#authSubmit');await p.waitForTimeout(200);
 ok(await view(p)==='auth'&&await p.$eval('[data-tab="login"]',e=>e.getAttribute('aria-selected')==='true')&&(await txt(p,'#authErr')).length>10,`${lang} used email switches to log in with a message`);
 await p.click('[data-tab="signup"]');await p.fill('#authName','Test Player');await p.fill('#authEmail','new@example.com');await p.fill('#authPassword','goodpass12');await p.fill('#authPassword2','goodpass12');await p.click('#authSubmit');await p.waitForSelector('[data-view="checkemail"]:not([hidden])');
 const ce=await txt(p,'#checkEmailBody');ok(ce.includes('new@example.com'),`${lang} check-email screen names the address`);
 if(lang==='en')ok(/spam/i.test(ce),'en check-email mentions spam folder',ce);
 await p.context().close();
 // forgot
 p=await open(b,{scn:{session:false},lang});await p.waitForSelector('[data-view="auth"]:not([hidden])');await p.fill('#authEmail','rina@example.com');await p.click('#forgotBtn');
 ok(await view(p)==='forgot'&&await p.inputValue('#forgotEmail')==='rina@example.com',`${lang} forgot keeps the typed email`);
 await p.evaluate(()=>{const x=document.querySelector('#forgotForm button[type=submit]');x.click();x.click()});await p.waitForTimeout(250);ok(await p.evaluate(()=>window.__log.filter(x=>x==='reset').length)===1&&!(await p.$eval('#forgotForm button[type=submit]',e=>e.dataset.busy)),`${lang} double press sends one reset email`);const fm=await txt(p,'#forgotMsg');ok(fm.length>10,`${lang} reset shows a message`);if(lang==='en')ok(/spam/i.test(fm),'en reset mentions spam folder',fm);
 await p.context().close();
}
// security check slow (the press waits for it) or asking for a tap (says so at once)
for(const kind of ['slow','tap']){const p=await open(b,{scn:{session:false},captcha:true,fakeCaptcha:kind});await p.waitForSelector('[data-view="auth"]:not([hidden])');await p.fill('#authEmail','rina@example.com');await p.click('#forgotBtn');await p.click('#forgotForm button[type=submit]');
 await p.waitForTimeout(kind==='slow'?2500:500);const sent=await p.evaluate(()=>window.__log.includes('reset'));const m=await txt(p,'#forgotMsg');
 ok(kind==='slow'?sent&&/on its way/i.test(m):!sent&&/check above the button/i.test(m),`reset email with a security check: ${kind}`,m);await p.context().close();}
// security check blocked
{const p=await open(b,{scn:{session:false},captcha:true,blockCaptcha:true});await p.waitForSelector('[data-view="auth"]:not([hidden])');await p.fill('#authEmail','rina@example.com');await p.fill('#authPassword','goodpass12');await p.click('#authSubmit');await p.waitForTimeout(600);
 const m=await txt(p,'#authErr');ok(/security check did not load/i.test(m),'blocked security check gives a clear message',m);ok(!(await p.$eval('#authSubmit',e=>e.dataset.busy)),'button not stuck after blocked check');await p.context().close();}
// ---------- consent, sports ----------
for(const lang of ['en','bn']){
 let p=await open(b,{scn:{consents:[['terms','1.1'],['privacy','1.4'],['dob_declaration','1.2']].map(([k,v])=>({doc_key:k,doc_version:v,choice:'accepted'}))},lang});
 await p.waitForSelector('[data-view="consent"]:not([hidden])');ok(true,`${lang} old agreement asks again`);
 await p.click('#consentBtn');ok((await txt(p,'#consentMsg')).length>5,`${lang} consent needs all boxes`);
 ok(await p.$$eval('#cTermsText a,#cPrivacyText a',a=>a.length===2&&a.every(x=>x.href.includes('legal.html?doc='))),`${lang} consent links to documents`);
 for(const id of ['#cTerms','#cPrivacy','#cDob'])await p.check(id);await p.click('#consentBtn');await p.waitForSelector('[data-view="sports"]:not([hidden])');
 await p.click('#sportsBtn');ok((await txt(p,'#sportsMsg')).length>3,`${lang} sports needs a choice`);
 await p.check('[data-pick-sport][value="volleyball"]');await p.click('#sportsBtn');
 // required details (30 Nov 2026): the account does not open until they are filled in
 await p.waitForSelector('[data-view="required"]:not([hidden])');ok(true,`${lang} required details step comes after sports`);
 await p.click('#reqBtn');await p.waitForTimeout(200);
 ok(await view(p)==='required'&&(await txt(p,'#reqMsg')).length>5,`${lang} cannot finish without the required details`);
 ok(await p.evaluate(()=>['name','dob','gender','phone','study'].filter(k=>document.querySelector('[data-rerr="'+k+'"]').textContent.trim()).length)>=4,`${lang} each missing field says so`);
 await p.fill('#r_name','Rina Akter');await p.fill('#r_dob','2004-05-01');await p.selectOption('#r_gender','female');
 await p.fill('#f_rphone','0171');await p.fill('#r_school','Viqarunnisa Noon School');await p.click('#reqBtn');await p.waitForTimeout(200);
 ok(await view(p)==='required'&&(await p.$eval('[data-rerr="phone"]',e=>e.textContent.trim())).length>3,`${lang} a wrong phone number is refused`);
 await p.fill('#f_rphone','01711000000');await p.fill('#r_school','');await p.click('#reqBtn');await p.waitForTimeout(200);
 ok(await view(p)==='required'&&(await p.$eval('[data-rerr="study"]',e=>e.textContent.trim())).length>3,`${lang} school or college is required`);
 await p.fill('#r_college','University of Dhaka');await p.click('#reqBtn');
 await p.waitForSelector('[data-view="app"]:not([hidden])');ok(true,`${lang} account opens once the required details are in`);ok(await over(p)===0,`${lang} app no sideways scroll`);
 ok(p.__errs.length===0,`${lang} onboarding no script errors`,p.__errs);
 // ---------- app ----------
 const blank=await p.evaluate(()=>[...document.querySelectorAll('[data-view="app"] [data-t]')].filter(e=>e.offsetParent&&!e.textContent.trim()&&!e.children.length).map(e=>e.dataset.t));
 ok(blank.length===0,`${lang} no empty labels in app`,blank);
 const raw=await p.evaluate(()=>document.body.innerText.match(/\{[a-z_]+\}|undefined|\bnull\b|NaN|\[object/g));ok(!raw,`${lang} no raw placeholders on screen`,raw);
 await p.evaluate(()=>{location.hash='profile'});await p.waitForSelector('#f_legal_name',{state:'visible'});await p.fill('#f_legal_name','R');await p.locator('#f_legal_name').blur();await p.waitForTimeout(200);
 const e1=await p.evaluate(()=>{const f=document.getElementById('f_legal_name');const er=f.closest('.acct-field').querySelector('.acct-err,[id$="_err"],.acct-field-err');return er?er.textContent.trim():''});
 await p.fill('#f_legal_name','Rina Akter');await p.locator('#f_legal_name').blur();await p.waitForTimeout(900);
 const saved=await p.evaluate(()=>window.__log.filter(x=>x==='profiles:update').length);ok(saved>=1,`${lang} name saves by itself`,saved);
 ok(await p.evaluate(()=>!document.getElementById('levelValue').hidden&&document.getElementById('levelValue').textContent.trim().length>2&&document.getElementById('levelAnswer').hidden),`${lang} the level from the answers shows as locked`);
 await p.evaluate(()=>{location.hash='settings'});await p.waitForTimeout(150);if(await p.$('#codeSave:visible')){await p.click('#codeSave');await p.waitForTimeout(150);ok(true,`${lang} code save clickable with nothing typed`);}
 ok(p.__errs.length===0,`${lang} app no script errors`,p.__errs);
 await p.screenshot({path:`${S}/shots2/flow-app-${lang}.png`,fullPage:true});await p.context().close();
}
// ---------- level questions, played before, ID check (019) ----------
const FULL={player_code:'OC-RINA7',legal_name:'Rina Akter',date_of_birth:'2004-05-01',gender:'female',phone:'+8801711000000',school:'Viqarunnisa',sports:['volleyball']};
for(const lang of ['en','bn']){
 let p=await open(b,{scn:{profile:Object.assign({},FULL,{lvl_answered_at:null,played_before:null})},lang});
 await p.waitForSelector('[data-view="level"]:not([hidden])');ok(true,`${lang} level questions come after the required details`);
 ok(await over(p)===0,`${lang} level questions no sideways scroll`);
 await p.click('#lvBtn');await p.waitForTimeout(150);
 ok(await p.evaluate(()=>[...document.querySelectorAll('#lvQuestions [data-lverr]')].filter(e=>e.textContent.trim()).length)===7&&(await txt(p,'[data-lverr="promise"]')).length>3,`${lang} every unanswered question and the promise say so`);
 const pick=async(k,v)=>p.locator(`label:has(input[name="lv_${k}"][value="${v}"])`).click();   // the label, as a person taps it; waits until the page stops scrolling
 await pick('national','false');await pick('league','second');await pick('service','false');await pick('district','false');await pick('bksp','never');await pick('abroad','false');await pick('former','true');
 ok(await p.isVisible('#lvLeftOn'),`${lang} "played for a not-allowed team before" asks for the date`);
 await p.check('#lvPromise');await p.click('#lvBtn');await p.waitForTimeout(150);
 ok((await txt(p,'[data-lverr="left"]')).length>3,`${lang} the date is needed`);
 await p.fill('#lvLeftOn','2022-01-15');await p.click('#lvBtn');await p.waitForSelector('#lvResult:not([hidden])');
 const a=await p.evaluate(()=>window.__lvArgs);
 ok(a.p_league==='second'&&a.p_left_on==='2022-01-15'&&a.p_true===true&&a.p_national===false,`${lang} the answers are sent as chosen`);
 ok((await txt(p,'#lvResultTitle')).length>3&&(await txt(p,'#lvResultMean')).length>10,`${lang} the result says the level and what it means`);
 if(lang==='en')await p.screenshot({path:`${S}/shots2/flow-level-result-en.png`,fullPage:true});
 await p.click('#lvContinue');await p.waitForSelector('[data-view="history"]:not([hidden])');ok(true,`${lang} played-before step comes next`);
 ok((await p.$eval('#hiNotSure',e=>e.querySelectorAll('a').length))===3,`${lang} "not sure" links to both Instagram accounts and email`);
 await p.click('#hiYes');await p.waitForSelector('#hiPickWrap:not([hidden])');
 ok((await p.$$('.hi-season')).length===2,`${lang} every past season is listed`);
 ok(/2026|২০২৬/.test(await txt(p,'.hi-season')),`${lang} each season shows its date`);
 await p.click('#hiSend');await p.waitForTimeout(100);ok((await txt(p,'#hiMsg')).length>5,`${lang} sending nothing asks for a season`);
 await p.check('.hi-season[data-season="vb-s3"] [data-hi-tick]');
 await p.click('#hiSend');await p.waitForTimeout(100);ok((await txt(p,'.hi-season[data-season="vb-s3"] [data-hi-err]')).length>5,`${lang} a ticked season needs category and team`);
 await p.selectOption('.hi-season[data-season="vb-s3"] [data-hi-cat]','Girls, open age');
 await p.selectOption('.hi-season[data-season="vb-s3"] [data-hi-team]','Pythons');
 await p.selectOption('.hi-season[data-season="vb-s3"] [data-hi-award]','mvp');
 ok(await over(p)===0,`${lang} season picker no sideways scroll`);
 if(lang==='en')await p.screenshot({path:`${S}/shots2/flow-history-en.png`,fullPage:true});
 await p.click('#hiSend');await p.waitForSelector('[data-view="app"]:not([hidden])');
 ok((await p.$$('#storyList .story-item')).length===1&&(await p.$$('#storyList .story-st-waiting')).length===2,`${lang} the season and award show as waiting in the story card`);
 if(lang==='en')await p.screenshot({path:`${S}/shots2/flow-story-en.png`,fullPage:true});
 ok(p.__errs.length===0,`${lang} level and history no script errors`,p.__errs);await p.context().close();
 // first time: No
 p=await open(b,{scn:{profile:Object.assign({},FULL,{played_before:null})},lang});
 await p.waitForSelector('[data-view="history"]:not([hidden])');await p.click('#hiNo');await p.waitForSelector('[data-view="app"]:not([hidden])');
 ok((await txt(p,'#storyEmpty')).length>5,`${lang} "first time" opens the account and the story card says so`);await p.context().close();
 // ID check form
 p=await open(b,{scn:{profile:Object.assign({},FULL,{avatar_version:1})},lang});
 await p.waitForSelector('[data-view="app"]:not([hidden])');await p.goto('http://localhost:8765/pages/account.html#profile');await p.waitForSelector('#idForm:not([hidden])');
 ok(true,`${lang} an adult with a photo sees the ID form`);
 await p.click('#idSend');await p.waitForTimeout(100);
 ok(await p.evaluate(()=>['type','file1'].every(k=>document.querySelector('[data-iderr="'+k+'"]').textContent.trim())),`${lang} the ID form says what is missing`);
 await p.selectOption('#idType','birth_certificate');ok(await p.isVisible('#idFile2'),`${lang} a birth certificate also asks for a school ID photo`);
 ok(await p.locator('#idNumber').count()===0,`${lang} no ID number is asked for (032)`);
 if(lang==='en')await p.screenshot({path:`${S}/shots2/flow-id-en.png`,fullPage:true});
 ok(p.__errs.length===0,`${lang} ID form no script errors`,p.__errs);await p.context().close();
 // organisers asked for a new photo (030)
 p=await open(b,{scn:{profile:Object.assign({},FULL,{avatar_version:0,photo_redo_at:'2026-12-18T10:00:00Z'})},lang});
 await p.waitForSelector('[data-view="app"]:not([hidden])');await p.goto('http://localhost:8765/pages/account.html#profile');await p.waitForTimeout(600);
 ok(/new photo|নতুন ছবি চেয়েছেন/.test(await txt(p,'#photoMsg')),`${lang} the player sees that organisers asked for a new photo`,await txt(p,'#photoMsg'));
 await p.screenshot({path:`${S}/shots2/flow-photo-redo-${lang}-${(p.viewportSize()||{}).width}.png`,fullPage:false});
 const pm=await p.$('.pp-photo-card');if(pm)await pm.screenshot({path:`${S}/shots2/photo-redo-card-${lang}.png`});
 await p.context().close();
 p=await open(b,{scn:{profile:Object.assign({},FULL,{avatar_version:1,date_of_birth:'2011-02-02'})},lang});
 await p.waitForSelector('[data-view="app"]:not([hidden])');
 ok(await p.$eval('#idForm',e=>e.hidden)&&(await txt(p,'#idState')).length>10,`${lang} under-18s are told they need consent first`);await p.context().close();
 p=await open(b,{scn:{profile:Object.assign({},FULL,{avatar_version:1,verified_at:'2026-11-30T10:00:00Z',photo_ok:true,id_type:'nid'})},lang});
 await p.waitForSelector('[data-view="app"]:not([hidden])');
 ok(/National ID card|জাতীয় পরিচয়পত্র/.test(await txt(p,'#idState'))&&await p.$eval('#photoRemove',e=>e.hidden)&&await p.$eval('#f_gender',e=>e.disabled),`${lang} after the check: ID shown, photo cannot be removed, gender locked`);await p.context().close();
}
// broken profile load
{const p=await open(b,{scn:{profile:null}});await p.waitForSelector('[data-view="retry"]:not([hidden])',{timeout:8000});await p.locator('[data-view="retry"] [data-action="signout"]').click();await p.waitForSelector('[data-view="auth"]:not([hidden])',{timeout:8000});ok(true,'missing profile: try again or log out, never stuck');await p.context().close();}
console.log(out.join('\n'));await b.close()})().catch(e=>{console.log(out.join('\n'));console.log('CRASH',e.message.slice(0,400))})
