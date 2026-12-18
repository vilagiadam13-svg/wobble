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
   await route.fulfill({response,body:source.replace(anchor,'window.__streakAudit={view,lab,clock,step,audio,match:()=>match}; '+anchor)});
  });
  await page.goto(new URL('/ragdoll.html?debug=1',origin).href);
  await page.locator('#loading').waitFor({state:'hidden',timeout:45000});
  await page.selectOption('#arena','grid');await page.evaluate(()=>{
   const {clock,view}=window.__streakAudit;clock.advance=()=>0;
   document.querySelector('#randomize').checked=false;document.querySelector('#seed').value='1640531537';
   view.camera.position.set(0,5,8);view.controls.target.set(0,.15,0);view.controls.update();
  });
  await click('reset');await page.locator('#ffa').check();
  for(const [team,z,n] of [['red',-3,1],['blue',3,2]]){
   await click('team-'+team);await click('add-bowman');
   if(team==='blue')for(let i=0;i<12;i++)await click('place-right');
   await page.locator('#viewport canvas').scrollIntoViewIfNeeded();
   const pos=await page.evaluate(z=>{
    const a=window.__streakAudit,r=a.view.renderer.domElement.getBoundingClientRect();
    a.view.camera.updateMatrixWorld(true);
    const p=a.view.camera.position.clone().set(0,0,z).project(a.view.camera);
    return {x:r.left+(p.x+1)*r.width/2,y:r.top+(1-p.y)*r.height/2};
   },z);
   if(touch)await page.touchscreen.tap(pos.x,pos.y);else{await page.mouse.click(pos.x,pos.y);await page.keyboard.press('KeyF');}
   await page.waitForFunction(n=>window.__streakAudit.lab.dummyCount===n,n);
  }
  const r=await page.evaluate(()=>{
   const {view,lab,step,audio,match}=window.__streakAudit,m=match(),bow=view.bowmen,streak=bow.streaks.mesh;
   let before=true,screen=null,flight=0,stuck=null,armed=false;
   for(let i=0;i<550;i++){
    step();view.sync(lab,1,null);
    if(!m.bows.arrows.length&&flight===0)before&&=!streak.visible;
    armed||=[...m.bows.units.values()].some(s=>s.draw>.65);
    const moving=m.bows.arrows.find(a=>!a.stuck&&a.flightFrom);
    if(moving){
     flight++;
     if(!screen||screen.pixels<8){
      const p=moving.point;view.camera.position.set(p.x+2.35,p.y+1.25,p.z+.85);view.controls.target.set(p.x,p.y,p.z);view.controls.update();
      function capture(){
       view.renderer.render(view.scene,view.camera);const gl=view.renderer.getContext(),buffer=new Uint8Array(gl.drawingBufferWidth*gl.drawingBufferHeight*4);
       gl.readPixels(0,0,gl.drawingBufferWidth,gl.drawingBufferHeight,gl.RGBA,gl.UNSIGNED_BYTE,buffer);
       return {buffer,draws:view.renderer.info.render.calls};
      }
      const on=capture();streak.visible=false;const off=capture();streak.visible=true;
      let pixels=0;for(let j=0;j<on.buffer.length;j+=4)if(Math.max(Math.abs(on.buffer[j]-off.buffer[j]),Math.abs(on.buffer[j+1]-off.buffer[j+1]),Math.abs(on.buffer[j+2]-off.buffer[j+2]))>6)pixels++;
      if(!screen||pixels>screen.pixels)screen={pixels,extra:on.draws-off.draws,vertices:streak.geometry.drawRange.count};
     }
    }
    const lodged=m.bows.arrows.find(a=>a.stuck&&a.anchor?.isValid());
    if(lodged&&screen?.pixels>=8){
     bow.streaks.sync([lodged]);stuck={valid:lodged.anchor.isValid(),previous:!!lodged.flightFrom,traces:streak.geometry.drawRange.count,visible:streak.visible,lodgedDraws:bow.flight.children.filter(o=>o.count>0).length};
     break;
    }
   }
   return {before,armed,screen,flight,stuck,muted:!audio.active,shots:[...m.bows.units.values()].reduce((s,w)=>s+w.shots,0),repairs:lab.integrityRepairs};
  });
  assert.ok(r.before&&r.armed&&r.muted&&r.shots>0&&r.flight>0&&r.screen?.pixels>=8,JSON.stringify(r));
  assert.equal(r.screen.extra,1);
  assert.deepEqual(r.stuck,{valid:true,previous:false,traces:0,visible:false,lodgedDraws:3});
  assert.equal(r.repairs,0);
  await click('reset');await page.waitForFunction(()=>window.__streakAudit.lab.dummyCount===0&&!window.__streakAudit.view.bowmen.streaks.mesh.visible);
  console.log('BOW_FLIGHT_STREAK_BROWSER',JSON.stringify({touch,...r}));
  await page.close();
 }
 assert.deepEqual(errors,[]);
}finally{await browser.close();}
