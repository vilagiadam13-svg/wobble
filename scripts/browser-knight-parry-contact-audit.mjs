import assert from 'node:assert/strict';
import {chromium,devices} from 'playwright';
const base=new URL(process.env.AUDIT_URL||'http://127.0.0.1:4620');
assert.ok(base.protocol==='http:'&&['127.0.0.1','localhost'].includes(base.hostname)&&!base.username&&!base.password);
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--disable-dev-shm-usage','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']});
try {
 for(const touch of [false,true]){
  const page=await browser.newPage(touch?{...devices['iPhone 13'],deviceScaleFactor:1}:{viewport:{width:1366,height:900}}),errors=[];
  page.on('pageerror',e=>errors.push(String(e)));
  page.on('console',m=>{if(/THREE\.WebGLProgram|VALIDATE_STATUS|shader error/i.test(m.text()))errors.push(m.text());});
  await page.addInitScript(()=>localStorage.setItem('wobble.lab.preferences.v1',JSON.stringify({arena:'grid',randomize:false,seed:1640531537,ffa:true,'physical-damage':true,'remove-corpses':false,'render-quality':'75'})));
  await page.route('**/src/ragdoll-main.ts*',async route=>{
   const response=await route.fetch(),source=await response.text(),anchor='function controls()';
   assert.ok(source.includes(anchor));
   await route.fulfill({response,body:source.replace(anchor,'window.__audit={view,lab,clock,step,audio,match:()=>match}; '+anchor)});
  });
  await page.goto(new URL('/ragdoll.html?debug=1',base).href);
  await page.locator('#loading').waitFor({state:'hidden',timeout:45000});
  await page.evaluate(()=>{const a=window.__audit;a.clock.advance=()=>0;a.clock.setPaused(true);});
  const press=s=>touch?page.locator(s).tap():page.locator(s).click();
  async function spawn(team,z,yaw,count){
   await press('#team-'+team);await press('#add-footman');
   if(touch)for(let i=0;i<yaw;i++)await press('#place-right');
   await page.locator('#viewport canvas').scrollIntoViewIfNeeded();
   const pt=await page.evaluate(z=>{const a=window.__audit,r=a.view.renderer.domElement.getBoundingClientRect();a.view.camera.updateMatrixWorld(true);const p=a.view.camera.position.clone().set(0,0,z).project(a.view.camera);return {x:r.left+(p.x+1)*r.width/2,y:r.top+(1-p.y)*r.height/2};},z);
   if(touch)await page.touchscreen.tap(pt.x,pt.y);
   else{await page.mouse.click(pt.x,pt.y);for(let i=0;i<yaw;i++)await page.keyboard.press('KeyE');await page.keyboard.press('KeyF');}
   await page.waitForFunction(count=>window.__audit.lab.dummyCount===count,count);
  }
  await spawn('red',-2.5,0,1);await spawn('blue',2.5,12,2);
  const proof=await page.evaluate(()=>{
   const {view,lab,clock,step,match}=window.__audit,m=match();
   const worn=[...lab.footmanWeapons.values()].map(({sword,shield})=>({
    sword:sword.hand.def.name,shield:shield.hand.def.name,
    swordHeld:!!sword.joint,shieldHeld:!!shield.joint,
   }));
   let receipts=0,tick=0;
   for(let i=0;i<1750&&!m.finished&&!receipts;i++){
    clock.singleStep(step);
    receipts+=m.frameImpacts.filter(h=>h.parry&&h.sound==='knight-parry'&&!h.flesh).length;
    tick=lab.simulationTick;
   }
   view.sync(lab,1,null);view.render(performance.now());
   const swordEmissive=[...lab.footmanWeapons.values()].map(({sword})=>view.footmen.weapons.get(sword).material.emissive.getHex());
   return {worn,swordEmissive,receipts,tick,parries:m.knightParries,oldShards:!!view.scene.getObjectByName('knight-parry-shards'),oldSweep:!!view.scene.getObjectByName('solved-sword-sweeps'),repairs:lab.integrityRepairs};
  });
  assert.deepEqual(proof.worn,Array.from({length:2},()=>({
   sword:'right hand',shield:'left hand',swordHeld:true,shieldHeld:true,
  })), 'the gear must be on the physical hands for two opposing spawn headings');
  assert.equal(proof.receipts,1,JSON.stringify(proof));
  assert.equal(proof.parries,1);
  assert.deepEqual(proof.swordEmissive,[0,0]);
  assert.deepEqual([proof.oldShards,proof.oldSweep,proof.repairs],[false,false,0]);
  console.log('KNIGHT_PARRY_CONTACT_BROWSER_OK',JSON.stringify({touch,...proof}));
  assert.deepEqual(errors,[]);await page.close();
 }
}finally{await browser.close();}
