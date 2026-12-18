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
   let id=null,first=null,last=null,draw=null,before=0,ended=false,staticOutside=true;
   for(let i=0;i<850;i++){
    step();view.sync(lab,1,null);
    for(const t of p.toys){
     const halo=state.toys.get(t.id)?.children[0];
     if(!halo)throw Error('missing toy visual');
     if(!t.warned){before++;staticOutside&&=!halo.visible;}
     if(!t.warned||(id!==null&&t.id!==id))continue;
     id=t.id;
     if(!first){
      first={age:t.age,fuse:t.fuse,size:halo.scale.x,visible:halo.visible,sprite:halo.isSprite};
      const o=t.current.p;
      view.camera.position.set(o.x+.55,o.y+1.23,o.z+4.1);view.controls.target.set(o.x,o.y,o.z);view.controls.update();
      function capture(){
       view.renderer.render(view.scene,view.camera);
       const gl=view.renderer.getContext(),buffer=new Uint8Array(gl.drawingBufferWidth*gl.drawingBufferHeight*4);
       gl.readPixels(0,0,gl.drawingBufferWidth,gl.drawingBufferHeight,gl.RGBA,gl.UNSIGNED_BYTE,buffer);
       return {buffer,draws:view.renderer.info.render.calls};
      }
      const on=capture();halo.visible=false;const off=capture();halo.visible=true;
      let pixels=0;for(let j=0;j<on.buffer.length;j+=4)if(Math.max(Math.abs(on.buffer[j]-off.buffer[j]),Math.abs(on.buffer[j+1]-off.buffer[j+1]),Math.abs(on.buffer[j+2]-off.buffer[j+2]))>10)pixels++;
      draw={pixels,extra:on.draws-off.draws};
     }
     last={age:t.age,size:halo.scale.x,visible:halo.visible};
    }
    if(id!==null&&!p.toys.some(t=>t.id===id)){ended=!state.toys.has(id);break;}
   }
   return {first,last,draw,before,staticOutside,ended,muted:!audio.active,events:emitted.filter(x=>x[1]===id&&['warning','pop'].includes(x[0])),repairs:lab.integrityRepairs};
  });
  assert.ok(r.muted&&r.before>0&&r.staticOutside&&r.first?.sprite&&r.first.visible&&r.ended,JSON.stringify(r));
  assert.equal(r.first.fuse-r.first.age,22);
  assert.ok(r.first.size>.68&&r.last.size<.45&&r.last.visible,JSON.stringify(r));
  assert.deepEqual(r.events.map(x=>x[0]),['warning','pop']);assert.equal(r.events[1][2]-r.events[0][2],22);
  assert.ok(r.draw.pixels>=20&&r.draw.extra===1,JSON.stringify(r));assert.equal(r.repairs,0);
  await click('reset');
  await page.waitForFunction(()=>window.__powderWarningAudit.view.powderVisuals.projectiles.children.length===0);
  console.log('POWDER_WARNING_FEEDBACK_BROWSER',JSON.stringify({touch,...r}));
  await page.close();
 }
 assert.deepEqual(errors,[]);
}finally{await browser.close();}
