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
   const {view,lab,clock,audio,step,match}=window.__audit,m=match(),fx=view.knightParryFX;
   let events=0,otherImpacts=0,overwrite=false;
   const emit=fx.emit.bind(fx);fx.emit=(...args)=>{events++;return emit(...args);};
   const after=m.afterStep.bind(m);
   m.afterStep=(...args)=>{
    const value=after(...args);
    // Simulate only the legacy single presentation slot being overwritten,
    // without injecting a parry, solver hit, or any production event.
    if(m.frameImpacts.some(h=>h.parry&&h.sound==='knight-parry')){
     m.lastImpact={point:{x:0,y:0,z:0},direction:{x:0,y:1,z:0},power:1,sound:'body'};overwrite=true;
    }
    return value;
   };
   for(let i=0;i<1750&&!m.finished;i++){
    clock.singleStep(step);
    const parries=m.frameImpacts.filter(h=>h.parry&&h.sound==='knight-parry');
    otherImpacts+=m.frameImpacts.length-parries.length;
    if(!parries.length){if(events)throw Error('spark on a non-parry');continue;}
    const {point:p,direction:n}=parries[0],committed={events,parries:m.knightParries,otherImpacts,overwrite,muted:!audio.active,tick:lab.simulationTick,physical:m.hits,active:fx.activeCount,repairs:lab.integrityRepairs};
    lab.collapse();view.sync(lab,1,null);
    view.camera.position.set(p.x+n.x*2.35+.44,p.y+n.y*2.35+.48,p.z+n.z*2.35);view.controls.target.set(p.x,p.y,p.z);view.controls.update();
    const t=performance.now();view.render(t);const on=view.renderer.domElement.toDataURL(),draws=view.renderer.info.render.calls,tri=fx.mesh.geometry.drawRange.count/3;
    view.scene.remove(fx.mesh);view.render(t);const off=view.renderer.domElement.toDataURL(),drawsOff=view.renderer.info.render.calls;view.scene.add(fx.mesh);
    for(let i=1;i<=5;i++)view.render(t+i*50);
    const expired=fx.activeCount===0&&!fx.mesh.visible;
    fx.emit(p,n);fx.sync(0);const resetVisible=fx.mesh.visible;
    view.clearImpacts();
    const reset=resetVisible&&!fx.mesh.visible&&fx.activeCount===0;
    for(let j=0;j<800&&!m.finished&&!otherImpacts;j++){
     const n=events;clock.singleStep(step);
     const parries=m.frameImpacts.filter(h=>h.parry&&h.sound==='knight-parry').length;
     if(events-n!==parries)throw Error('spark count changed without a committed parry');
     otherImpacts+=m.frameImpacts.length-parries;
    }
    return {...committed,otherImpacts,on,off,draws:draws-drawsOff,tri,expired,reset};
   }
   return {events,otherImpacts,winner:m.winner,repairs:lab.integrityRepairs,hits:m.hits};
  });
  assert.equal(proof.events,1,JSON.stringify(proof));assert.equal(proof.parries,1);assert.equal(proof.active,1);
  assert.ok(proof.muted&&proof.overwrite&&proof.expired&&proof.reset);
  assert.ok(proof.otherImpacts>0);assert.equal(proof.repairs,0);assert.equal(proof.draws,1);assert.equal(proof.tri,6);
  const diff=await page.evaluate(async ({on,off})=>{
   const get=async s=>{const i=new Image();i.src=s;await i.decode();const c=document.createElement('canvas');c.width=i.width;c.height=i.height;const g=c.getContext('2d',{willReadFrequently:true});g.drawImage(i,0,0);return g.getImageData(0,0,c.width,c.height).data;};
   const a=await get(on),b=await get(off);let gold=0;
   for(let i=0;i<a.length;i+=4)if(a[i]-b[i]>=10&&a[i]-a[i+2]>=20)gold++;
   return gold;
  },proof);
  assert.ok(diff>=12,`muted gold contact must be legible (${diff} changed gold pixels)`);
  const {on,off,...report}=proof;
  console.log('KNIGHT_PARRY_CONTACT_BROWSER_OK',JSON.stringify({touch,...report,goldPixels:diff}));
  assert.deepEqual(errors,[]);await page.close();
 }
}finally{await browser.close();}
