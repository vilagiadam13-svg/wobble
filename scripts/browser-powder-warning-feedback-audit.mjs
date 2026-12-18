import assert from 'node:assert/strict';
import {chromium} from 'playwright';
const origin=new URL(process.env.AUDIT_URL||'http://127.0.0.1:4173');
assert.ok(origin.protocol==='http:'&&['127.0.0.1','localhost'].includes(origin.hostname));
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--disable-dev-shm-usage','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']});
const errors=[];
try{
 for(const touch of [false,true]){
  const page=await browser.newPage(touch?{viewport:{width:414,height:896},isMobile:true,hasTouch:true,deviceScaleFactor:1}:{viewport:{width:1260,height:840},deviceScaleFactor:1});
  page.on('pageerror',e=>errors.push(String(e)));
  const click=id=>touch?page.locator('#'+id).tap():page.locator('#'+id).click();
  await page.route('**/src/ragdoll-main.ts*',async route=>{
   const response=await route.fetch(),source=await response.text(),anchor='function controls()';
   assert.ok(source.includes(anchor));
   await route.fulfill({response,body:source.replace(anchor,'window.__powderWarningAudit={view,lab,clock,step,audio,match:()=>match}; '+anchor)});
  });
  await page.goto(new URL('/ragdoll.html?debug=1',origin).href);
  await page.locator('#loading').waitFor({state:'hidden',timeout:45000});
  await page.selectOption('#arena','grid');await page.evaluate(()=>{
   const {clock,view}=window.__powderWarningAudit;clock.advance=()=>0;
   document.querySelector('#randomize').checked=false;document.querySelector('#seed').value='1640531537';
   view.camera.position.set(0,5,8);view.controls.target.set(0,.15,0);view.controls.update();
  });
  await click('reset');await page.locator('#ffa').check();
  for(const [team,z,n] of [['red',-2.55,1],['blue',2.55,2]]){
   await click('team-'+team);await click('add-powder');
   if(team==='blue')for(let i=0;i<12;i++)await click('place-right');
   await page.locator('#viewport canvas').scrollIntoViewIfNeeded();
   const pos=await page.evaluate(z=>{
    const a=window.__powderWarningAudit,r=a.view.renderer.domElement.getBoundingClientRect();
    a.view.camera.updateMatrixWorld(true);
    const p=a.view.camera.position.clone().set(0,0,z).project(a.view.camera);
    return {x:r.left+(p.x+1)*r.width/2,y:r.top+(1-p.y)*r.height/2};
   },z);
   if(touch)await page.touchscreen.tap(pos.x,pos.y);else{await page.mouse.click(pos.x,pos.y);await page.keyboard.press('KeyF');}
   await page.waitForFunction(n=>window.__powderWarningAudit.lab.dummyCount===n,n);
  }
  const r=await page.evaluate(()=>{
   const {view,lab,step,audio,match}=window.__powderWarningAudit,m=match(),p=m.powder,state=view.powderVisuals;
   const take=p.takeEvents.bind(p);let emitted=[];
   p.takeEvents=function(){const events=take();for(const e of events)emitted.push([e.cue,e.id,lab.simulationTick]);return events;};
   let id=null,first=null,last=null,before=0,ended=false,staticOutside=true;
   for(let i=0;i<850;i++){
    step();view.sync(lab,1,null);
    for(const t of p.toys){
     if(!t.warned){
      if(p.toys.every(t=>!t.warned)){before++;staticOutside&&=state.ember.count===0;}continue;
     }
     if(id!==null&&t.id!==id)continue;
     id=t.id;
     if(!first)first={age:t.age,fuse:t.fuse,cord:state.cord.count,embers:state.ember.count};
     last={age:t.age,cord:state.cord.count,embers:state.ember.count};
    }
    if(id!==null&&!p.toys.some(t=>t.id===id)){ended=state.ember.count===p.toys.filter(t=>t.warned).length;break;}
   }
   return {first,last,before,staticOutside,ended,muted:!audio.active,events:emitted.filter(x=>x[1]===id&&['warning','pop'].includes(x[0])),repairs:lab.integrityRepairs};
  });
  assert.ok(r.muted&&r.before>0&&r.staticOutside&&r.first?.embers&&r.ended,JSON.stringify(r));
  assert.equal(r.first.fuse-r.first.age,22);
  assert.ok(r.last.cord<r.first.cord&&r.last.embers>0,JSON.stringify(r));
  assert.deepEqual(r.events.map(x=>x[0]),['warning','pop']);assert.equal(r.events[1][2]-r.events[0][2],22);
  assert.equal(r.repairs,0);
  await click('reset');
  await page.waitForFunction(()=>window.__powderWarningAudit.view.powderVisuals.cord.count===0&&window.__powderWarningAudit.view.powderVisuals.ember.count===0);
  console.log('POWDER_WARNING_FEEDBACK_BROWSER',JSON.stringify({touch,...r}));
  await page.close();
 }
 assert.deepEqual(errors,[]);
}finally{await browser.close();}
