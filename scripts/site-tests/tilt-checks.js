// Holographic player card: smooth tilt (no wobble, eases back), ID card too, off under reduced motion.
// Usage: node scripts/site-tests/tilt-checks.js   (site on localhost:8765)
const {chromium}=require('playwright');const fs=require('fs');
const fake=fs.readFileSync(__dirname+'/fake-supabase.js','utf8');
const out=[];const ok=(c,n,x)=>out.push((c?'ok   ':'FAIL ')+n+(c?'':' '+JSON.stringify(x||'')));
const FULL={player_code:'OC-UF023',legal_name:'Uriana Faiha',date_of_birth:'2004-01-01',gender:'female',phone:'+8801711000000',school:'X',sports:['volleyball'],verified_at:'2026-11-30T10:00:00Z',photo_ok:true,avatar_version:1};
async function open(b,o){const c=await b.newContext(Object.assign({viewport:{width:1280,height:900}},o||{}));await c.addInitScript(x=>{window.__scn=x},{profile:FULL,level:'amateur'});
 await c.route('**/supabase-js-2.118.0.js',r=>r.fulfill({contentType:'application/javascript',body:fake}));
 const p=await c.newPage();p.__e=[];p.on('pageerror',e=>p.__e.push(e.message));await p.goto('http://localhost:8765/pages/account.html');
 await p.waitForSelector('[data-view="app"]:not([hidden])');await p.waitForTimeout(1200);return p;}
const ry=p=>p.evaluate(()=>parseFloat(document.getElementById('playerCard').style.getPropertyValue('--ry'))||0);
(async()=>{const b=await chromium.launch();
 let p=await open(b);await p.evaluate(()=>document.getElementById('playerCard').scrollIntoView({block:'center'}));await p.waitForTimeout(300);
 const r=await (await p.$('#playerCard')).boundingBox();const cy=r.y+r.height*0.25;
 await p.mouse.move(r.x+r.width*0.5,cy);await p.waitForTimeout(400);
 await p.mouse.move(r.x+r.width*0.95,cy,{steps:4});
 const seen=[];for(let i=0;i<20;i++){seen.push(await ry(p));await p.waitForTimeout(16);}
 const rising=seen.every((v,i)=>i===0||v>=seen[i-1]-0.01);
 ok(seen[0]<seen[seen.length-1]-1&&rising,'tilt glides towards the pointer without wobbling',seen.map(v=>v.toFixed(2)));
 ok(seen[seen.length-1]>4,'tilt reaches the side',seen[seen.length-1]);
 const tr=await p.evaluate(()=>getComputedStyle(document.getElementById('playerCard')).transitionProperty);
 ok(!/transform|all/.test(tr),'no CSS transform transition while tilting',tr);
 await p.mouse.move(5,5);await p.waitForTimeout(1500);
 ok(Math.abs(await ry(p))<0.3,'eases back to flat after the pointer leaves',await ry(p));
 ok(!(await p.evaluate(()=>document.getElementById('playerCard').classList.contains('is-tilting'))),'tilting state ends once flat');
 // ID card
 await p.click('.idc-open');await p.waitForTimeout(500);const r2=await (await p.$('#idcCard')).boundingBox();
 await p.mouse.move(r2.x+r2.width*0.5,r2.y+r2.height*0.5);await p.mouse.move(r2.x+r2.width*0.9,r2.y+r2.height*0.5,{steps:3});await p.waitForTimeout(600);
 ok((await p.evaluate(()=>parseFloat(document.getElementById('idcCard').style.getPropertyValue('--ry'))||0))>2,'ID card tilts too');
 ok(p.__e.length===0,'no script errors',p.__e);await p.context().close();
 // reduced motion
 p=await open(b,{reducedMotion:'reduce'});const r3=await (await p.$('#playerCard')).boundingBox();
 await p.mouse.move(r3.x+10,r3.y+10);await p.mouse.move(r3.x+r3.width-10,r3.y+20,{steps:4});await p.waitForTimeout(300);
 ok(Math.abs(await ry(p))<0.01,'reduced motion: no tilt');ok(p.__e.length===0,'reduced motion: no script errors',p.__e);await p.context().close();
 await b.close();out.forEach(l=>console.log(l));console.log('failures',out.filter(l=>l.startsWith('FAIL')).length);})();
