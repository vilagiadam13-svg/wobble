import assert from 'node:assert/strict';
import {chromium,devices} from 'playwright';
import {mkdir,writeFile} from 'node:fs/promises';
const origin=new URL(process.env.AUDIT_URL||'http://127.0.0.1:4756');
assert.ok(origin.protocol==='http:'&&['127.0.0.1','localhost'].includes(origin.hostname));
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--disable-dev-shm-usage','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']});
const errors=[],arena=process.env.AUDIT_ARENA==='timber'?'timber':'grid',focused=process.env.BLOOD_DUEL==='1';
await mkdir('audit-results',{recursive:true});
try{
 for(const touch of [false,true]){
  const frameStates=[];
  for(const detail of ['off','standard']){
   const page=await browser.newPage(touch?{...devices['iPhone 13'],deviceScaleFactor:1}:{viewport:{width:1366,height:900}});
   page.on('pageerror',e=>errors.push(String(e)));
   await page.addInitScript(arena=>{if(!localStorage.getItem('wobble.lab.preferences.v1'))localStorage.setItem('wobble.lab.preferences.v1',JSON.stringify({arena,randomize:false,seed:42,'render-quality':'75'}));},arena);
   await page.route('**/src/ragdoll-main.ts*',async route=>{
    const response=await route.fetch(),source=await response.text(),anchor='function controls()';
    assert.ok(source.includes(anchor));
    await route.fulfill({response,body:source.replace(anchor,'window.__audit={view,lab,clock,step,place,match:()=>match}; '+anchor)});
   });
   await page.goto(new URL('/ragdoll.html',origin).href);
   await page.locator('#loading').waitFor({state:'hidden',timeout:45000});
   await page.evaluate(()=>{window.__audit.clock.advance=()=>0;window.__audit.clock.setPaused(true);
    document.querySelector('#randomize').checked=false;document.querySelector('#seed').value='42';
   });
   if(touch)await page.locator('#reset').tap();else await page.locator('#reset').click();
   await page.selectOption('#blood-level',detail);
   const act=s=>touch?page.locator(s).tap():page.locator(s).click();
   if(focused){
    for(const [team,kind,z,yaw] of [['red','footman',-7.9,0],['blue','dummy',-5.8,Math.PI]]){
     await act('#team-'+team);await act('#add-'+kind);
     await page.evaluate(({z,yaw})=>{const a=window.__audit,x=0;a.place({x,y:a.lab.groundHeight(x,z),z},yaw);},{z,yaw});
    }
   }else await act('#quick-battle');
   await page.waitForFunction(count=>window.__audit.lab.dummyCount===count,focused?2:6,{timeout:10000});
   const report=await page.evaluate(async detail=>{
    const {view,lab,step,match}=window.__audit,m=match(),frames=[],kinds={};
    const pixels=(t)=>{view.sync(lab,1,null);view.render(t);return view.renderer.domElement.toDataURL();};
    let shot=null,groundShot=null,photo=null,first=null,qualified=0,peak=0,groundPeak=0,blocked=0,unearned=0,offAllocated=false;
    for(let n=1;n<=780;n++){
     step();
     const mesh=view.scene.getObjectByName('blood-contact-particles'),active=mesh?.count??0;
     const ground=view.scene.getObjectByName('blood-ground-marks');
     if((mesh||ground)&&detail==='off')offAllocated=true;
     groundPeak=Math.max(groundPeak,ground?.count??0);
     if(!groundShot&&ground?.count&&n%4===0){
      const onPose=view.camera.position.clone(),oldTarget=view.controls.target.clone(),mark=ground.matrix.clone();
      ground.getMatrixAt(0,mark);const a=mark.elements;
      view.camera.position.set(a[12]+.9,a[13]+2.2,a[14]+1.8);
      view.controls.target.set(a[12],a[13]+.08,a[14]);view.controls.update();
      const now=performance.now(),on=pixels(now),onDraws=view.renderer.info.render.calls;
      ground.visible=false;const off=pixels(now),offDraws=view.renderer.info.render.calls;
      ground.visible=true;
      if(on!==off&&onDraws===offDraws+1)groundShot={on,off,onDraws,offDraws};
      view.camera.position.copy(onPose);view.controls.target.copy(oldTarget);view.controls.update();
     }
     peak=Math.max(peak,active);
     for(const h of m.frameImpacts){
      if(['steel','plate','shield','knight-parry','powder'].includes(h.sound)){
       blocked++;if(h.flesh)unearned++;
      }
      if(!h.flesh)continue;
      qualified++;kinds[h.flesh.kind]=(kinds[h.flesh.kind]??0)+1;
      first??={tick:n,kind:h.flesh.kind,damage:h.flesh.damage};
      if(!shot&&!photo&&mesh&&active)photo={n:n+5,point:h.flesh.point,outward:h.flesh.outward};
     }
     if(photo&&photo.n===n&&mesh&&active){
      const p=photo.point,d=photo.outward,old=view.camera.position.clone(),oldTarget=view.controls.target.clone();
      view.camera.position.set(p.x+d.x*2.85+.22,p.y+d.y*2.85+.35,p.z+d.z*2.85+.22);
      view.controls.target.set(p.x,p.y-.055,p.z);view.controls.update();
      const now=performance.now(),on=pixels(now),onDraws=view.renderer.info.render.calls;
      mesh.visible=false;const off=pixels(now),offDraws=view.renderer.info.render.calls;
      mesh.visible=true;
      if(on!==off&&onDraws===offDraws+1)shot={on,off,onDraws,offDraws};
      view.camera.position.copy(old);view.controls.target.copy(oldTarget);view.controls.update();
      photo=null;
     }
    if([360,600,780].includes(n)){
      const bodies=[];
      lab.world.forEachRigidBody(b=>{if(b.isDynamic())bodies.push([b.handle,b.translation(),b.rotation(),b.linvel(),b.angvel()]);});
      const scalar={tick:n,health:m.health,hits:m.hits,physicalHits:m.physicalHits,repairs:lab.integrityRepairs,bodies};
      const digest=new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(scalar))));
      frames.push([...digest].map(x=>x.toString(16).padStart(2,'0')).join(''));
     }
    }
    let genericFlash=!!view.scene.getObjectByName('knight-parry-shards')||!!view.scene.getObjectByName('solved-sword-sweeps');
    view.scene.traverse(o=>{if(o.geometry?.type==='RingGeometry'&&o.geometry.parameters.thetaSegments===10)genericFlash=true;});
    return {frames,first,kinds,qualified,peak,groundPeak,blocked,unearned,offAllocated,genericFlash,repairs:lab.integrityRepairs,shot,groundShot};
   },detail);
   const {shot,groundShot,...metrics}=report;console.log('BLOOD_CONTACT_BROWSER',JSON.stringify({touch,arena,focused,detail,...metrics,visual:shot&&{changed:shot.on!==shot.off,extraCalls:shot.onDraws-shot.offDraws}}));
   assert.ok(report.qualified>0&&(focused?report.kinds.blade>0:report.blocked>0),JSON.stringify(metrics));assert.equal(report.unearned,0);assert.equal(report.repairs,0);assert.equal(report.genericFlash,false);
   if(detail==='off'){assert.equal(report.peak,0);assert.equal(report.groundPeak,0);assert.equal(report.offAllocated,false);}
   else{
    assert.ok(report.peak>=3&&report.peak<=48);
    assert.ok(shot&&shot.on!==shot.off&&shot.onDraws===shot.offDraws+1);
    await writeFile('audit-results/blood-contact-'+arena+(focused?'-duel':'')+'-real-'+(touch?'touch':'desktop')+'.png',Buffer.from(shot.on.split(',')[1],'base64'));
    assert.ok(report.groundPeak>0&&report.groundPeak<=64);
    assert.ok(groundShot&&groundShot.on!==groundShot.off&&groundShot.onDraws===groundShot.offDraws+1);
    await writeFile('audit-results/blood-ground-'+arena+(focused?'-duel':'')+'-real-'+(touch?'touch':'desktop')+'.png',Buffer.from(groundShot.on.split(',')[1],'base64'));
    await page.selectOption('#blood-level','off');
    assert.equal(await page.evaluate(()=>window.__audit.view.scene.getObjectByName('blood-contact-particles').visible||window.__audit.view.scene.getObjectByName('blood-ground-marks').visible),false);
    await page.reload();await page.locator('#loading').waitFor({state:'hidden',timeout:45000});
    assert.equal(await page.locator('#blood-level').inputValue(),'off');
    assert.equal(await page.evaluate(()=>!!window.__audit.view.scene.getObjectByName('blood-contact-particles')),false);
   }
   frameStates.push(report.frames);await page.close();
  }
  assert.deepEqual(frameStates[0],frameStates[1],'the cosmetic setting cannot change a Rapier replay');
 }
 assert.deepEqual(errors,[]);
}finally{await browser.close();}
