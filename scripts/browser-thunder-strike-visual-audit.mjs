import assert from 'node:assert/strict';
import {chromium} from 'playwright';
const origin=new URL(process.env.AUDIT_URL||'http://127.0.0.1:4173');
assert.ok(origin.protocol==='http:'&&['127.0.0.1','localhost'].includes(origin.hostname));
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--disable-dev-shm-usage','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']});
const errors=[];
try{
 for(const touch of [false,true]){
  const page=await browser.newPage(touch?{viewport:{width:414,height:896},isMobile:true,hasTouch:true,deviceScaleFactor:1}:{viewport:{width:1200,height:840},deviceScaleFactor:1});
  page.on('pageerror',e=>errors.push(String(e)));
  const click=id=>touch?page.locator('#'+id).tap():page.locator('#'+id).click();
  await page.route('**/src/ragdoll-main.ts*',async route=>{
   const response=await route.fetch(),source=await response.text(),anchor='function controls()';
   assert.ok(source.includes(anchor));
   await route.fulfill({response,body:source.replace(anchor,'window.__zapAudit={view,lab,clock,step,audio,match:()=>match}; '+anchor)});
  });
  await page.goto(new URL('/ragdoll.html?debug=1',origin).href);
  await page.locator('#loading').waitFor({state:'hidden',timeout:45000});
  await page.selectOption('#arena','grid');
  await page.evaluate(()=>{
   const {clock,view}=window.__zapAudit;clock.advance=()=>0;
   document.querySelector('#randomize').checked=false;document.querySelector('#seed').value='1640531537';
   view.camera.position.set(0,5,8);view.controls.target.set(0,.15,0);view.controls.update();
  });
  await click('reset');await page.locator('#ffa').check();
  for(const [team,kind,z,n] of [['red','thunder',-2,1],['blue','dummy',2,2]]){
   await click('team-'+team);await click('add-'+kind);
   if(team==='blue')for(let i=0;i<12;i++)await click('place-right');
   await page.locator('#viewport canvas').scrollIntoViewIfNeeded();
   const pos=await page.evaluate(z=>{
    const a=window.__zapAudit,r=a.view.renderer.domElement.getBoundingClientRect();
    a.view.camera.updateMatrixWorld(true);
    const p=a.view.camera.position.clone().set(0,0,z).project(a.view.camera);
    return {x:r.left+(p.x+1)*r.width/2,y:r.top+(1-p.y)*r.height/2};
   },z);
   if(touch)await page.touchscreen.tap(pos.x,pos.y);else{await page.mouse.click(pos.x,pos.y);await page.keyboard.press('KeyF');}
   await page.waitForFunction(n=>window.__zapAudit.lab.dummyCount===n,n);
  }
  const r=await page.evaluate(()=>{
   const a=window.__zapAudit,m=a.match(),fx=a.view.thunderFX;
   if(a.audio.active)throw Error('this proof requires audio to stay muted');
   const striking=a.view.thunderStrike.bind(a.view);let calls=0,last=null,overwritten=0;
   a.view.thunderStrike=function(point,d,power){
    calls++;last={point,d,power,tick:a.lab.simulationTick};return striking(point,d,power);
   };
   const after=m.afterStep.bind(m);
   m.afterStep=function(...args){
    const value=after(...args);
    // Keep the electric contact real, then deliberately overwrite the
    // old one-effect-per-tick field with a neutral presentation event.
    // No synthetic scoring, movement or battery change is introduced.
    m.forEachThunderDischarge((point,power,direction)=>{
     if(!overwritten++){
      m.recordImpact({point:{x:point.x+4,y:point.y,z:point.z},direction,power:4,sound:'body'});m.impactSerial++;
     }
    });
    return value;
   };
   let idle=0;
   for(let n=0;n<680;n++){
    a.step();
    if(m.electricHits)break;
    idle+=fx.activeCount;
   }
   if(!last||!m.electricHits)throw Error('no real charged contact in fixture: '+JSON.stringify({hits:m.hits,calls}));
   const {view,lab}=a,p=last.point;
   const body=lab.weapons.get(0);
   view.camera.position.set(p.x+1.35,p.y+1.05,p.z+5.1);view.controls.target.set(p.x,p.y,p.z);view.controls.update();
   lab.collapse();view.sync(lab,1,null);fx.sync(.022);
   function sample(){
    view.renderer.render(view.scene,view.camera);
    const gl=view.renderer.getContext(),buffer=new Uint8Array(gl.drawingBufferWidth*gl.drawingBufferHeight*4);
    gl.readPixels(0,0,gl.drawingBufferWidth,gl.drawingBufferHeight,gl.RGBA,gl.UNSIGNED_BYTE,buffer);
    return {buffer,draws:view.renderer.info.render.calls};
   }
   const on=sample();fx.mesh.visible=false;const off=sample();fx.mesh.visible=true;
   let pixels=0,strong=0;
   for(let i=0;i<on.buffer.length;i+=4){
    const d=Math.max(Math.abs(on.buffer[i]-off.buffer[i]),Math.abs(on.buffer[i+1]-off.buffer[i+1]),Math.abs(on.buffer[i+2]-off.buffer[i+2]));
    if(d>0)pixels++;if(d>10)strong++;
   }
   const rendered={pixels,strong,draws:on.draws-off.draws,vertices:fx.mesh.geometry.drawRange.count};
   for(let n=0;n<30;n++){a.step();fx.sync(1/60);}
   const expiry={count:fx.activeCount,visible:fx.mesh.visible};
   return {muted:!a.audio.active,idle,calls,last,physical:m.electricHits,discharges:body.discharges,overwritten,rendered,expiry,repairs:lab.integrityRepairs};
  });
  assert.equal(r.muted,true);assert.equal(r.idle,0);assert.equal(r.calls,1);assert.equal(r.physical,1);assert.equal(r.discharges,1);assert.equal(r.overwritten,1);
  assert.ok(r.rendered.strong>=8&&r.rendered.draws===1&&r.rendered.vertices>0,JSON.stringify(r));
  assert.deepEqual(r.expiry,{count:0,visible:false});assert.equal(r.repairs,0);
  await click('reset');await page.waitForFunction(()=>window.__zapAudit.view.thunderFX.activeCount===0&&window.__zapAudit.lab.dummyCount===0);
  console.log('THUNDER_STRIKE_VISUAL_BROWSER',JSON.stringify({touch,...r}));
  await page.close();
 }
 assert.deepEqual(errors,[]);
}finally{await browser.close();}
