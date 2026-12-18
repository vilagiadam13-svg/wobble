import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {chromium,devices} from 'playwright';
const u=new URL(process.env.AUDIT_URL||'http://127.0.0.1:4772');
assert.ok(u.protocol==='http:'&&['127.0.0.1','localhost'].includes(u.hostname));
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--disable-dev-shm-usage','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']});
const errors=[];
await mkdir('audit-results',{recursive:true});
try{
 for(const [arena,touch] of [['timber',false],['grid',true]]){
  const pair=[];
  for(const detail of ['off','standard']){
   const page=await browser.newPage(touch?{...devices['iPhone 13'],deviceScaleFactor:1}:{viewport:{width:1366,height:900}});
   page.on('pageerror',e=>errors.push(String(e)));
   await page.addInitScript(arena=>localStorage.setItem('wobble.lab.preferences.v1',JSON.stringify({arena,randomize:false,seed:42,'render-quality':'75',ffa:true})),arena);
   await page.route('**/src/ragdoll-main.ts*',async route=>{
    const response=await route.fetch(),source=await response.text(),anchor='function controls()';
    assert.ok(source.includes(anchor));
    await route.fulfill({response,body:source.replace(anchor,'window.__audit={view,lab,clock,step,match:()=>match}; '+anchor)});
   });
   await page.goto(new URL('/ragdoll.html?debug=1',u).href);
   await page.locator('#loading').waitFor({state:'hidden',timeout:45000});
   if(arena==='timber'){
    const fits=await page.evaluate(async()=>{
     const {projectBloodMark,fitBloodMark}=await import('/src/blood-ground-marks.ts');
     const {lab}=window.__audit;lab.world.step();
     const fits=[[-10,15],[-8.42,15],[-8.38,15],[7,-.5]].map(([x,z])=>{
      const center=projectBloodMark(lab,{x,y:1.9,z});
      return center?fitBloodMark(lab,center,.14):null;
     });
     return fits;
    });
    assert.deepEqual(fits,[1,.6,0,1]);
    // The test intentionally advanced Rapier to populate its query
    // pipeline. Reset through the UI before the deterministic battle.
    await page.locator('#reset').click();
    console.log('TIMBER_SURFACE_CLEARANCE',JSON.stringify({touch,fits}));
   }
   await page.evaluate(()=>{window.__audit.clock.advance=()=>0;window.__audit.clock.setPaused(true);});
   await page.selectOption('#blood-level',detail);
   const action=s=>touch?page.locator(s).tap():page.locator(s).click();
   await action('#crowd-trial');
   await page.waitForFunction(()=>window.__audit.lab.dummyCount===16);
   const result=await page.evaluate(async()=>{
    const {view,lab,step,match}=window.__audit,m=match(),frames=[];
    const visible=() => view.scene.getObjectByName('blood-clothing-stains');
    view.sync(lab,1,null);
    let air=0,marks=0,qualified=0,clothes=0,shot=null,trailShot=null,trailPeak=0,trackedPeak=0,allocated=false,clothingZones={},newMark=null,shaderErrors=[];
    const originalShaderCheck=view.renderer.debug.onShaderError;
    view.renderer.debug.onShaderError=(gl,program,vertex,fragment)=>{
     shaderErrors.push([gl.getProgramInfoLog(program),gl.getShaderInfoLog(vertex),gl.getShaderInfoLog(fragment)]);
     originalShaderCheck?.(gl,program,vertex,fragment);
    };
    for(let n=1;n<=5400;n++){
     const had=view.bloodClothing?.active??0;step();
     allocated||=!!visible();
     clothes=Math.max(clothes,view.bloodClothing?.active??0);
     if((view.bloodClothing?.active??0)>had){
      const last=view.bloodClothing.marks.at(-1),hit=m.frameImpacts.find(q=>q.flesh?.part===last.part)?.flesh;
      if(hit){
       clothingZones[hit.part.def.name]=(clothingZones[hit.part.def.name]??0)+1;
       if(n>70&&!shot)newMark={n:n+7,hit};
      }
     }
     if(newMark&&newMark.n===n&&!shot){
      view.sync(lab,1,null);const {hit}=newMark;
      const obj=visible(),part=hit.part,point=part.current.p,dir=hit.outward;
      const old=view.camera.position.clone(),oldTarget=view.controls.target.clone();
      view.camera.position.set(point.x+dir.x*1.76,point.y+dir.y*1.76+.30,point.z+dir.z*1.76);
      view.controls.target.copy(point);view.controls.update();
      const now=performance.now();view.render(now);const on=view.renderer.domElement.toDataURL(),onDraws=view.renderer.info.render.calls;
      if(obj?.visible){
       obj.visible=false;view.render(now);
       const off=view.renderer.domElement.toDataURL(),offDraws=view.renderer.info.render.calls;
       obj.visible=true;
       if(on!==off&&onDraws===offDraws+1)shot={on,off,onDraws,offDraws,n,kind:hit.kind,part:part.def.name};
      }
      view.camera.position.copy(old);view.controls.target.copy(oldTarget);view.controls.update();
     }
     const ground=view.bloodGround;
     trailPeak=Math.max(trailPeak,ground?.trailQueued??0);
     trackedPeak=Math.max(trackedPeak,view.bloodTrails?.tracking??0);
     if(ground?.trailQueued&&!trailShot){
      const onFloor=ground.marks.filter(m=>m.age>=m.wait&&m.age-m.wait<m.life);
      const slot=onFloor.findIndex(m=>m.trail),trail=onFloor[slot];
      if(trail&&ground.mesh.count>slot){
       const old=view.camera.position.clone(),oldTarget=view.controls.target.clone(),p=trail.point;
       view.sync(lab,1,null);view.camera.position.set(p.x+.32,p.y+.91,p.z+.53);
       view.controls.target.copy(p);view.controls.update();
       const now=performance.now();view.render(now);const on=view.renderer.domElement.toDataURL(),draws=view.renderer.info.render.calls;
       const alpha=ground.mesh.geometry.getAttribute('bloodMarkOpacity'),last=alpha.getX(slot);
       alpha.setX(slot,0);alpha.clearUpdateRanges();alpha.addUpdateRange(slot,1);alpha.needsUpdate=true;
       view.render(now);const off=view.renderer.domElement.toDataURL(),offDraws=view.renderer.info.render.calls;
       alpha.setX(slot,last);alpha.clearUpdateRanges();alpha.addUpdateRange(slot,1);alpha.needsUpdate=true;
       view.camera.position.copy(old);view.controls.target.copy(oldTarget);view.controls.update();
       if(on!==off&&draws===offDraws)trailShot={on,off,tick:n,draws};
      }
     }
     air=Math.max(air,view.scene.getObjectByName('blood-contact-particles')?.count??0);
     marks=Math.max(marks,view.scene.getObjectByName('blood-ground-marks')?.count??0);
     for(const h of m.frameImpacts)if(h.flesh)qualified++;
     if([360,1200,2400,4200,5400].includes(n)){
      const body=[];lab.world.forEachRigidBody(b=>{if(b.isDynamic())body.push([b.handle,b.translation(),b.rotation(),b.linvel(),b.angvel()]);});
      const data={tick:n,hp:m.health,hits:m.hits,living:m.living,ko:m.eliminations,repairs:lab.integrityRepairs,body};
      const digest=new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(data))));
      frames.push({tick:n,proof:[...digest].map(x=>x.toString(16).padStart(2,'0')).join(''),hits:m.hits,living:m.living,ko:m.eliminations,repairs:lab.integrityRepairs});
     }
    }
    return {frames,air,marks,clothes,clothingZones,shot,trailShot,trailPeak,trackedPeak,finalTrails:view.bloodGround?.trailQueued??0,allocated,shaderErrors,finalClothes:view.bloodClothing?.active??0,qualified,repairs:lab.integrityRepairs,finalAir:view.scene.getObjectByName('blood-contact-particles')?.count??0,finalMarks:view.scene.getObjectByName('blood-ground-marks')?.count??0};
   });
   assert.equal(result.repairs,0);assert.ok(result.qualified>0);
   if(detail==='off'){assert.equal(result.air+result.marks+result.clothes+result.trailPeak+result.trackedPeak,0);assert.equal(result.allocated,false);}
   else assert.ok(result.air>0&&result.air<=48&&result.marks>0&&result.marks<=64);
   assert.deepEqual(result.shaderErrors,[]);
   if(detail==='standard'){
    assert.ok(result.clothes>0&&result.clothes<=30);assert.equal(result.finalClothes,0);
    assert.ok(result.shot,JSON.stringify(result));
    assert.ok(result.trailPeak&&result.trackedPeak<=12,JSON.stringify({trailPeak:result.trailPeak,trackedPeak:result.trackedPeak}));
    assert.equal(result.finalTrails,0);
    assert.ok(result.trailShot,'At least one real drop must change the screenshot without adding a draw.');
    for(const mode of ['on','off'])for(const [kind,shot] of [['clothing',result.shot],['trail',result.trailShot]])
     await writeFile('audit-results/'+kind+'-'+arena+'-'+mode+'.png',Buffer.from(shot[mode].split(',')[1],'base64'));
   }
   for(let n=0;n<3;n++){
    await action('#reset');await page.waitForFunction(()=>window.__audit.lab.dummyCount===0);
    assert.ok(await page.evaluate(()=>!window.__audit.view.scene.getObjectByName('blood-contact-particles')?.visible&&!window.__audit.view.scene.getObjectByName('blood-ground-marks')?.visible&&!window.__audit.view.scene.getObjectByName('blood-clothing-stains')?.visible));
   }
   const {shot,trailShot,...metrics}=result;
   console.log('CLOTHING_AND_TRAIL_CROWD_SOAK',JSON.stringify({arena,touch,detail,...metrics,visual:shot&&{tick:shot.n,kind:shot.kind,part:shot.part,addedDraws:shot.onDraws-shot.offDraws},trailEvidence:trailShot&&{tick:trailShot.tick,draws:trailShot.draws}}));
   pair.push(result.frames);await page.close();
  }
  assert.deepEqual(pair[0],pair[1]);
 }
 assert.deepEqual(errors,[]);
}finally{await browser.close();}
