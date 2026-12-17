// Real editor placement, real production step(), actual rendered Knight.
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {mkdir,writeFile} from 'node:fs/promises';
const base=new URL(process.env.AUDIT_URL||'http://127.0.0.1:4173');
assert.ok(base.protocol==='http:'&&['127.0.0.1','localhost'].includes(base.hostname)&&!base.username&&!base.password);
const strict=process.env.KNIGHT_STRICT==='1';
await mkdir('audit-results',{recursive:true});
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,headless:true,args:['--disable-dev-shm-usage','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']});
const results=[];
try{
 for(const arena of ['grid','timber']){
  const page=await browser.newPage({viewport:{width:1440,height:950},deviceScaleFactor:1}),errors=[];
  page.on('pageerror',e=>errors.push(String(e)));
  await page.route('**/src/ragdoll-main.ts*',async route=>{
   const response=await route.fetch(),source=await response.text(),anchor='function controls()';
   assert.ok(source.includes(anchor));
   await route.fulfill({response,body:source.replace(anchor,'window.__knightAudit={view,lab,clock,step,controllers,armor:()=>footmanArmor(lab),match:()=>match}; '+anchor)});
  });
  await page.goto(new URL('/ragdoll.html?debug=1',base).href,{waitUntil:'networkidle'});
  await page.locator('#loading').waitFor({state:'hidden',timeout:45000});
  await page.selectOption('#arena',arena);await page.locator('#advanced').evaluate(el=>el.open=true);
  await page.locator('#randomize').uncheck();await page.locator('#seed').fill('1640531537');await page.locator('#reset').click();
  await page.locator('#ffa').check();await page.locator('#physical-damage').check();await page.locator('#remove-corpses').uncheck();
  const centre=arena==='timber'?-4:0;
  async function spawn(team,z,yaw,count){
   await page.evaluate(z=>{const a=window.__knightAudit;a.view.controls.target.set(0,1.3,z);a.view.camera.position.set(6,5,z+7);a.view.controls.update();a.view.camera.updateMatrixWorld(true);},z);
   await page.locator('#team-'+team).click();await page.locator('#add-footman').click();await page.locator('#viewport canvas').scrollIntoViewIfNeeded();
   const pt=await page.evaluate(z=>{const a=window.__knightAudit,r=a.view.renderer.domElement.getBoundingClientRect();const p=a.view.camera.position.clone().set(0,a.lab.groundHeight(0,z),z).project(a.view.camera);return {x:Math.round(r.left+(p.x+1)*r.width/2),y:Math.round(r.top+(1-p.y)*r.height/2)};},z);
   await page.mouse.click(pt.x,pt.y);for(let i=0;i<yaw;i++)await page.keyboard.press('KeyE');
   await page.keyboard.press('KeyF');await page.waitForFunction(n=>window.__knightAudit.lab.dummyCount===n,count);
   await page.evaluate(()=>window.__knightAudit.clock.setPaused(true));
  }
  async function capture(label,side){
   await page.evaluate(side=>{const a=window.__knightAudit,p=a.lab.get('pelvis',0).body.translation(),g=a.view.controls.target;g.set(p.x,p.y+.25,p.z);a.view.camera.position.set(p.x+(side?5:0),p.y+1,p.z+(side?0:5));a.view.controls.update();a.lab.collapse();a.view.sync(a.lab,1,null);a.view.render(performance.now());},side);
   await page.locator('#viewport canvas').screenshot({path:'audit-results/knight-'+arena+'-'+label+'.png'});
  }
  async function sample(n){
   return await page.evaluate(n=>{const a=window.__knightAudit,m=a.match(),w=a.lab.footmanWeapons.get(0),frames=[];
    const axis=(q,x,y,z)=>{const u=2*(q.y*z-q.z*y),v=2*(q.z*x-q.x*z),w=2*(q.x*y-q.y*x);return {x:x+q.w*u+q.y*w-q.z*v,y:y+q.w*v+q.z*u-q.x*w,z:z+q.w*w+q.x*v-q.y*u};};
    const delta=(p,q)=>Math.hypot(p.x-q.x,p.y-q.y,p.z-q.z);
    const degrees=x=>Math.acos(Math.max(-1,Math.min(1,x)))*180/Math.PI;
    for(let i=0;i<n;i++){
     a.step();
     const t=a.lab.get('torso',0).body,p=a.lab.get('pelvis',0).body.translation(),up=axis(t.rotation(),0,1,0),q=w.shield.body.rotation(),sUp=axis(q,0,1,0),sNormal=axis(q,0,0,1);
     if(i%6===0)frames.push({tick:a.lab.simulationTick,p,torsoTilt:degrees(up.y),signedForwardLean:Math.asin(Math.max(-1,Math.min(1,up.z)))*180/Math.PI,shieldTilt:degrees(sUp.y),shieldNormal:sNormal,grip:Math.max(...[w.sword,w.shield].filter(x=>x.joint).map(x=>delta(x.body.translation(),x.hand.body.translation())),0),action:m.fighters[0].action,health:[...m.health],armor:a.armor().pieces(0).map(x=>({id:x.id,wear:x.damage,attached:x.attached})),repairs:a.lab.integrityRepairs});
     if(m.finished&&a.lab.dummyCount>1)break;
    }return frames;
   },n);
  }
  await spawn('red',centre-2.5,0,1);
  const idle=await sample(180);await capture('guard-front',false);await capture('guard-side',true);
  await spawn('blue',centre+2.5,12,2);
  const combat=[];for(let i=0;i<8;i++){const f=await sample(120);combat.push(...f);await capture('combat-'+i,i%2===0);if(await page.evaluate(()=>window.__knightAudit.match().finished))break;}
  assert.ok(idle.length&&combat.length);assert.ok([...idle,...combat].every(f=>Number.isFinite(f.torsoTilt)&&Number.isFinite(f.shieldTilt)&&f.repairs===0&&f.grip<.12));
  if(strict){const med=a=>[...a].sort((x,y)=>x-y)[Math.floor(a.length/2)];assert.ok(med(idle.slice(10).map(f=>f.torsoTilt))<15);assert.ok(med(idle.slice(10).map(f=>f.shieldTilt))<20);}
  results.push({arena,idle,combat});
  await page.locator('#reset').click();await page.waitForFunction(()=>window.__knightAudit.lab.dummyCount===0&&window.__knightAudit.lab.footmanWeapons.size===0&&window.__knightAudit.view.footmen.root.children.length===0);assert.deepEqual(errors,[]);await page.close();
 }
 console.log('KNIGHT_OVERHAUL_BROWSER_OK',JSON.stringify(results.map(x=>({arena:x.arena,idleSamples:x.idle.length,combatSamples:x.combat.length,final:x.combat.at(-1)}))));
}finally{await writeFile('audit-results/knight-browser.json',JSON.stringify(results,null,2));await browser.close();}
