// Current-base browser duel via actual catalog and cursor controls; the
// deterministic debug clock advances production step(), not fabricated damage.
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {mkdir} from 'node:fs/promises';
const base=new URL(process.env.AUDIT_URL||'http://127.0.0.1:4173');
assert.ok(base.protocol==='http:'&&['127.0.0.1','localhost'].includes(base.hostname)&&!base.username&&!base.password);
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,headless:true,args:['--disable-dev-shm-usage','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']});
await mkdir('audit-results',{recursive:true});
try{
 const page=await browser.newPage({viewport:{width:1440,height:950},deviceScaleFactor:1}),errors=[];
 page.on('pageerror',e=>errors.push(String(e)));
 await page.route('**/src/ragdoll-main.ts*',async route=>{
  const response=await route.fetch(),source=await response.text(),anchor='function controls()';
  assert.ok(source.includes(anchor));
  await route.fulfill({response,body:source.replace(anchor,'window.__duelAudit={view,lab,clock,step,armor:()=>footmanArmor(lab),match:()=>match}; '+anchor)});
 });
 await page.goto(new URL('/ragdoll.html?debug=1',base).href,{waitUntil:'networkidle'});
 await page.locator('#loading').waitFor({state:'hidden',timeout:45000});
 await page.selectOption('#arena','grid');
 await page.locator('#advanced').evaluate(el=>el.open=true);
 await page.locator('#randomize').uncheck();
 await page.locator('#seed').fill('1640531537'); // first production spawn seed 42
 await page.locator('#reset').click();
 await page.locator('#ffa').check();
 await page.locator('#physical-damage').check();
 await page.locator('#remove-corpses').uncheck();
 async function spawn(team,z,yaw,count){
  await page.locator('#team-'+team).click();await page.locator('#add-footman').click();
  await page.locator('#viewport canvas').scrollIntoViewIfNeeded();
  const point=await page.evaluate(z=>{const a=window.__duelAudit,r=a.view.renderer.domElement.getBoundingClientRect();a.view.camera.updateMatrixWorld(true);const p=a.view.camera.position.clone().set(0,0,z).project(a.view.camera);return {x:Math.round(r.left+(p.x+1)*r.width/2),y:Math.round(r.top+(1-p.y)*r.height/2)};},z);
  await page.mouse.click(point.x,point.y);
  for(let i=0;i<yaw;i++)await page.keyboard.press('KeyE');
  await page.keyboard.press('KeyF');await page.waitForFunction(n=>window.__duelAudit.lab.dummyCount===n,count);
 }
 await spawn('red',-2.5,0,1);await spawn('blue',2.5,12,2);
 const start=await page.evaluate(()=>{const a=window.__duelAudit;a.clock.setPaused(true);return {teams:[a.lab.team(0),a.lab.team(1)],equipment:[...a.lab.footmanWeapons.values()].map(w=>!!w.sword.joint&&!!w.shield.joint),armor:[a.armor().attached(0).length,a.armor().attached(1).length]};});
 assert.deepEqual(start,{teams:['red','blue'],equipment:[true,true],armor:[10,10]});
 let strikes=0,wear=0,firstContact=null,peakGrip=0,repairs=0,ticks=0,health=[];
 for(let i=0;i<30;i++){
  const report=await page.evaluate(()=>{const a=window.__duelAudit,m=a.match(),armor=a.armor();let strikes=0,first=null,peak=0;for(let j=0;j<40;j++){a.step();strikes+=m.fighters.filter(f=>f?.action==='strike').length;if(armor.contacts.some(h=>h.sourceUnit!==null&&h.sourceUnit!==h.unit&&h.speed>1&&h.impulse>.8))first??=a.lab.simulationTick;for(const w of a.lab.footmanWeapons.values())for(const item of [w.sword,w.shield])if(item.joint){const p=item.body.translation(),q=item.hand.body.translation();peak=Math.max(peak,Math.hypot(p.x-q.x,p.y-q.y,p.z-q.z));}}a.lab.collapse();a.view.sync(a.lab,1,null);return {strikes,first,peak,wear:[...armor.pieces(0),...armor.pieces(1)].reduce((n,p)=>n+p.damage,0),repairs:a.lab.integrityRepairs,tick:a.lab.simulationTick,health:[...m.health]};});
  strikes+=report.strikes;firstContact??=report.first;peakGrip=Math.max(peakGrip,report.peak);wear=report.wear;repairs=report.repairs;ticks=report.tick;health=report.health;
  if(strikes>0&&firstContact!==null&&wear>0)break;
 }
 console.log('FOOTMAN_BROWSER_DUEL',JSON.stringify({strikes,wear,firstContact,peakGrip,repairs,ticks,health}));
 await page.locator('#viewport canvas').screenshot({path:'audit-results/footman-duel.png'});
 assert.ok(strikes>0&&firstContact!==null&&wear>0,'real opposing armor contacts and wear');
 assert.equal(repairs,0);assert.ok(peakGrip<.12,'retain strict grip bound');
 await page.locator('#reset').click();await page.waitForFunction(()=>window.__duelAudit.lab.dummyCount===0&&window.__duelAudit.lab.footmanWeapons.size===0&&window.__duelAudit.view.footmen.root.children.length===0);
 assert.deepEqual(errors,[]);console.log('FOOTMAN_BROWSER_DUEL_OK');
}finally{await browser.close();}
