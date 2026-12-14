// Player stories: the form saves to the database (028), falls back to email if that fails,
// and organisers see and remove stories on the organiser page.
// Usage: node scripts/site-tests/stories-checks.js <folder for screenshots>   (site on localhost:8765)
const {chromium}=require('playwright');const fs=require('fs');
const fake=fs.readFileSync(__dirname+'/fake-supabase.js','utf8');const O=process.argv[2]||'/tmp';
const out=[];const ok=(c,n,x)=>out.push((c?'ok   ':'FAIL ')+n+(c?'':' '+JSON.stringify(x||'')));
const fill=async p=>{await p.fill('#expName','Test Player');await p.fill('#expEmail','t@example.com');
  await p.selectOption('#expTourney',{index:1});await p.fill('#expMessage','It was a great weekend of volleyball with friends.');};
(async()=>{const b=await chromium.launch();
for(const w of [1280,375]){
 // 1. Saved to the database
 let c=await b.newContext({viewport:{width:w,height:900}});let sent=null;
 await c.route('**/rest/v1/player_stories',r=>{sent={h:r.request().headers(),body:JSON.parse(r.request().postData()||'{}')};r.fulfill({status:201,body:''});});
 let p=await c.newPage();const errs=[];p.on('pageerror',e=>errs.push(e.message));
 await p.goto('http://localhost:8765/pages/experiences.html');await fill(p);
 await p.click('#expForm button[type=submit]');await p.waitForTimeout(500);
 ok(sent&&sent.body.tournament&&sent.body.message.length>=20&&sent.body.email==='t@example.com',w+' story sent to the database',sent);
 ok(sent&&/^sb_publishable_/.test(sent.h.apikey||''),w+' only the publishable key is used');
 ok(/reached the organisers/.test(await p.textContent('#expDone')),w+' thank-you shown',await p.textContent('#expDone'));
 ok((await p.inputValue('#expMessage'))==='',w+' form cleared after sending');
 await p.screenshot({path:`${O}/stories-sent-${w}.png`});
 ok(!errs.length,w+' no page errors',errs);await c.close();
 // 2. Database not ready: falls back to email
 c=await b.newContext({viewport:{width:w,height:900}});
 await c.route('**/rest/v1/player_stories',r=>r.fulfill({status:404,body:'{}'}));
 p=await c.newPage();let mail=null;
 await p.addInitScript(()=>{});await p.goto('http://localhost:8765/pages/experiences.html');
 p.on('request',r=>{if(r.url().startsWith('mailto:'))mail=r.url();});
 await p.evaluate(()=>{window.__mail=null;});
 await fill(p);await p.click('#expForm button[type=submit]');await p.waitForTimeout(500);
 ok(/email app/.test(await p.textContent('#expDone')),w+' falls back to email when saving fails',await p.textContent('#expDone'));
 await c.close();
}
// 3. Organiser page lists and removes stories
const scn={admin:true,profile:{},players:[],idQueue:[],photoQueue:[],claimQueue:[],
 stories:[{id:'s1',created_at:'2026-12-14T10:00:00Z',name:'Test Player',email:'t@example.com',tournament:'Obsidian Volleyball Cup — Season 4',message:'It was a great weekend of volleyball with friends.'},
  {id:'s2',created_at:'2026-12-13T10:00:00Z',name:null,email:null,tournament:'Obsidian Futsal Cup — Season 1',message:'<b>not bold</b> and the final was close.'}]};
for(const w of [1280,375]){
 const c=await b.newContext({viewport:{width:w,height:900}});await c.addInitScript(s=>{window.__scn=s},scn);
 await c.route('**/supabase-js-2.118.0.js',r=>r.fulfill({contentType:'application/javascript',body:fake}));
 const p=await c.newPage();const errs=[];p.on('pageerror',e=>errs.push(e.message));p.on('dialog',d=>d.accept());
 await p.goto('http://localhost:8765/pages/admin.html');await p.waitForSelector('#admApp:not([hidden])');await p.waitForTimeout(800);
 const sn=await p.textContent('#aqStoriesN');ok(sn==='2',w+' stories counted',sn);
 await p.click('[data-qtab="stories"]');await p.waitForTimeout(200);
 const html=await p.innerHTML('[data-qpanel="stories"]');
 ok(/No name given/.test(html)&&/mailto:t@example.com/.test(html),w+' name, reply link shown');
 ok(!/<b>not bold/.test(html),w+' story text is escaped');
 const ov=await p.evaluate(()=>document.documentElement.scrollWidth-document.documentElement.clientWidth);ok(ov===0,w+' no sideways scroll',ov);
 await p.screenshot({path:`${O}/adm-stories-${w}.png`});
 await p.click('[data-qpanel="stories"] [data-story-remove]');await p.waitForTimeout(400);
 ok((await p.textContent('#aqStoriesN'))==='1',w+' story removed');
 ok(!errs.length,w+' no page errors',errs);await c.close();
}
await b.close();console.log(out.join('\n'));})();
