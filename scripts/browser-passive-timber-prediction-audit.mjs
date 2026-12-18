import assert from 'node:assert/strict';
import {chromium} from 'playwright';
const origin=new URL(process.env.AUDIT_URL||'http://127.0.0.1:4173');
assert.ok(origin.protocol==='http:'&&['127.0.0.1','localhost'].includes(origin.hostname));
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--disable-dev-shm-usage','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']});
const errors=[];
try{
 for(const touch of [false,true]){
  const page=await browser.newPage(touch?{viewport:{width:414,height:896},isMobile:true,hasTouch:true}:{viewport:{width:1160,height:800}});
  page.on('pageerror',e=>errors.push(String(e)));
  await page.route('**/src/ragdoll-main.ts*',async route=>{
   const response=await route.fetch(),source=await response.text(),anchor='function controls()';
   assert.ok(source.includes(anchor));
   await route.fulfill({response,body:source.replace(anchor,'window.__passiveAudit={view,lab,clock,reset,step,controllers,match:()=>match}; '+anchor)});
  });
  await page.goto(new URL('/ragdoll.html?debug=1',origin).href);
  await page.locator('#loading').waitFor({state:'hidden',timeout:45000});
  const data=await page.evaluate(async high=>{
   const a=window.__passiveAudit,{lab,view,clock}=a;
   const {footmanArmor}=await import('/src/footman-armor.ts');
   clock.advance=()=>0;
   document.querySelector('#randomize').checked=false;document.querySelector('#seed').value='93';document.querySelector('#arena').value='timber';
   document.querySelector('#remove-corpses').checked=false;
   a.reset(true);clock.setPaused(true);
   const m=a.match(),z=-4.8,i=lab.addDummyAt({x:0,y:lab.groundHeight(0,z)+4.9,z},0,93,'red');
   m.addFighter(i);if(!m.equipFootmanWeapons(i)||!footmanArmor(lab).equip(i))throw Error('missing real knight kit');
   m.fighters[i].hp=0;m.defeat(i,a.controllers);
   const rig=lab.units[i],kick=high?-33:-16;
   for(const p of rig.values()){
    const mass=p.body.mass();p.body.applyImpulse({x:.15*mass,y:kick*mass,z:.18*mass},true);
   }
   let foot=Infinity;
   view.camera.position.set(6,5,z+8);view.controls.target.set(0,.7,z);view.controls.update();
   for(let n=0;n<200;n++){
    clock.singleStep(a.step);
    for(const name of ['left foot','right foot']){
     const p=rig.get(name).body.translation();foot=Math.min(foot,p.y-lab.groundHeight(p.x,p.z));
    }
    if(n===10||n===25||n===199){view.setHealth(m.health);view.sync(lab,1,null);view.renderer.render(view.scene,view.camera);}
   }
   return {foot,repairs:lab.integrityRepairs,peakGap:lab.peakGap,dummyCount:lab.dummyCount,limp:lab.limpUnits.has(i),draws:view.renderer.info.render.calls};
  },touch);
  console.log('PASSIVE_TIMBER_BROWSER',JSON.stringify({touch,...data}));
  assert.equal(data.limp,true);assert.equal(data.dummyCount,1);assert.ok(data.draws>0);
  if(process.env.EXPECT_BASELINE==='1')assert.ok(data.repairs>0);
  else{assert.equal(data.repairs,0);assert.ok(data.foot>-.18&&data.peakGap<.22);}
  await page.close();
 }
 assert.deepEqual(errors,[]);
}finally{await browser.close();}
