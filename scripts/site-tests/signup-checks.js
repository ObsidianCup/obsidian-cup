// Sign-up asks for the full name first; an unfinished account gets a clear prompt.
const {chromium}=require('playwright');const fs=require('fs');const R=require('path').resolve(__dirname,'../..');   // run with the site served on http://localhost:8765
const fake=fs.readFileSync(R+'/scripts/site-tests/fake-supabase.js','utf8');
async function ctx(b,scn,w=1280){const c=await b.newContext({viewport:{width:w,height:900}});await c.addInitScript(s=>{window.__scn=s},scn);
 await c.route('**/supabase-js-2.118.0.js',r=>r.fulfill({contentType:'application/javascript',body:fake}));
 await c.route('**/js/config.js',async r=>{const res=await r.fetch();let t=await res.text();t=t.replace(/turnstileSiteKey:\s*"[^"]*"/,'turnstileSiteKey: ""');r.fulfill({response:res,body:t})});
 await c.route(/googletagmanager|challenges/,r=>r.abort());return c;}
(async()=>{const b=await chromium.launch();let bad=0;const say=(ok,m)=>{console.log(ok?'ok  ':'FAIL',m);if(!ok)bad++};
 {const c=await ctx(b,{session:false});const p=await c.newPage();await p.goto('http://localhost:8765/pages/account.html');await p.waitForSelector('[data-view="auth"]:not([hidden])');
  say(await p.locator('#nameField').isHidden(),'log in: no name field');
  await p.click('[data-tab=signup]');
  const order=await p.evaluate(()=>[...document.querySelectorAll('#authForm .acct-field:not([hidden]) label')].map(l=>l.textContent.trim()));
  say(order[0].startsWith('Full name'),'sign up: name comes first ('+order.join(' | ')+')');
  await p.fill('#authEmail','new@example.com');await p.fill('#authPassword','longpassword');await p.fill('#authPassword2','longpassword');await p.click('#authSubmit');await p.waitForTimeout(300);
  say(/full name/i.test(await p.textContent('#authMsg')),'sign up without a name is stopped with a clear message');
  say(await p.evaluate(()=>document.activeElement.id)==='authName','and the name field gets the focus');
  await p.screenshot({path:'/tmp/srv/su-form.png'});await c.close();}
 {const c=await ctx(b,{profile:{player_code:'OC-RA427',legal_name:'Rina Akter',display_name:'Rina',sports:['volleyball'],positions:{volleyball:['setter']}}});const p=await c.newPage();
  await p.goto('http://localhost:8765/pages/account.html');await p.waitForSelector('[data-view="required"]:not([hidden])');await p.waitForTimeout(300);
  say(true,'missing required details: the account stops at the required step (30 Nov 2026)');
  say(await p.inputValue('#r_name')==='Rina Akter','the name already given is filled in');
  say(await p.inputValue('#r_dob')===''&&await p.inputValue('#r_gender')==='','date of birth and gender are still to fill');
  await p.fill('#r_dob','2016-01-01');await p.waitForTimeout(100);
  say(await p.locator('#reqMore').isHidden()&&(await p.textContent('#reqU13Note')).length>10,'under 13: phone, level and school are not asked, with a note why');
  await p.selectOption('#r_gender','female');await p.click('#reqBtn');await p.waitForSelector('[data-view="app"]:not([hidden])');
  say(true,'under 13 can finish with name, date of birth and gender');await c.close();}
 {const c=await ctx(b,{profile:{player_code:'OC-RA427',legal_name:'Rina Akter',date_of_birth:'2004-05-01',gender:'female',phone:'+8801711000000',playing_level:'amateur',school:'Viqarunnisa Noon School',sports:['volleyball'],positions:{volleyball:['setter']}}});const p=await c.newPage();
  await p.goto('http://localhost:8765/pages/account.html');await p.waitForSelector('[data-view="app"]:not([hidden])');await p.waitForTimeout(300);
  say(await p.locator('#unfinishedCard').isHidden(),'a finished account does not see the card');await c.close();}
 {const c=await ctx(b,{profile:{player_code:'OC-SA101',legal_name:'Sami Teen',parent_ok_at:null,sports:['volleyball'],positions:{volleyball:['setter']}}});const p=await c.newPage();
  await p.goto('http://localhost:8765/pages/account.html');await p.waitForSelector('[data-view="required"]:not([hidden])');await p.waitForTimeout(300);
  say(await p.locator('#reqParentWrap').isHidden(),'no date of birth yet: no parent tick');
  await p.fill('#r_dob','2010-06-06');await p.dispatchEvent('#r_dob','change');await p.waitForTimeout(100);
  say(await p.locator('#reqParentWrap').isVisible(),'under 18: the "my parent or guardian agrees" tick appears (029)');
  await p.selectOption('#r_gender','male');await p.fill('#f_rphone','1711000000');await p.fill('#r_school','Test School');
  await p.click('#reqBtn');await p.waitForTimeout(300);
  say(/parent/i.test(await p.textContent('[data-rerr="parent"]'))&&await p.locator('[data-view="required"]').isVisible(),'without the tick the account does not open, with a clear message');
  await p.screenshot({path:'/tmp/srv/su-parent.png'});
  await p.check('#r_parent');await p.click('#reqBtn');await p.waitForSelector('[data-view="app"]:not([hidden])');
  say(true,'with the tick the account opens');
  await c.close();}
 {const c=await ctx(b,{profile:{player_code:'OC-SA102',legal_name:'Adult One',parent_ok_at:null,sports:['volleyball'],positions:{volleyball:['setter']}}});const p=await c.newPage();
  await p.goto('http://localhost:8765/pages/account.html');await p.waitForSelector('[data-view="required"]:not([hidden])');
  await p.fill('#r_dob','2000-01-01');await p.dispatchEvent('#r_dob','change');await p.waitForTimeout(100);
  say(await p.locator('#reqParentWrap').isHidden(),'18 or over: no parent tick');await c.close();}
 console.log('failures',bad);await b.close()})();
