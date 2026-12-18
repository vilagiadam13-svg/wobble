import assert from 'node:assert/strict';
import {chromium,devices} from 'playwright';
const base=new URL(process.env.AUDIT_URL||'http://127.0.0.1:4643');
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
   const {view,lab,clock,audio,step,match}=window.__audit,m=match(),fx=view.swordSweeps,emit=fx.emit.bind(fx);
   let count=0,images=[],checked=0,lastSweep=null;
   fx.emit=(prev,now)=>{
    const kit=[...lab.footmanWeapons.values()].find(k=>k.sword.previous===prev&&k.sword.current===now);
    if(!kit?.sword.joint||!kit.sword.committedEdge||lab.limpUnits.has(kit.unit))throw Error('sweep not backed by a solved equipped sword');
    const result=emit(prev,now);
    if(result){
     count++;
     lastSweep={tick:lab.simulationTick,move:m.fighters[kit.unit].knightMove,active:fx.activeCount};
    }
    return result;
   };
   const before=fx.activeCount;
   for(let i=0;i<1200&&!m.finished;i++){
    const prior=count;clock.singleStep(step);if(count===prior||images.length>=5)continue;
    checked++;
    view.sync(lab,1,null);fx.sync(0);
    const p=fx.mesh.geometry.attributes.position,limit=fx.mesh.geometry.drawRange.count;
    const V=(i)=>view.camera.position.clone().fromBufferAttribute(p,i);
    const a=V(limit-6),b=V(limit-5),d=V(limit-4),focus=a.clone().add(b).add(d).multiplyScalar(1/3);
    const n=b.clone().sub(a).cross(d.clone().sub(b)).normalize();
    if(n.y<0)n.negate();
    view.controls.target.copy(focus);view.camera.position.copy(focus).addScaledVector(n,2.1);
    view.camera.position.y+=.375;view.controls.update();view.camera.updateMatrixWorld(true);
    const t=performance.now();view.lastFrame=t;view.render(t);
    const on=view.renderer.domElement.toDataURL(),draws=view.renderer.info.render.calls;
    view.scene.remove(fx.mesh);view.render(t);
    const off=view.renderer.domElement.toDataURL(),drawsOff=view.renderer.info.render.calls;
    view.scene.add(fx.mesh);
    images.push({on,off,draws:draws-drawsOff,info:lastSweep});
   }
   const t=performance.now();
   for(let k=1;k<=4;k++)view.render(t+k*50);
   const expired=!fx.mesh.visible&&fx.activeCount===0;
   document.querySelector('#reset').click();view.sync(lab,1,null);const reset=!fx.mesh.visible&&fx.activeCount===0;
   return {before,count,images,checked,expired,reset,muted:!audio.active,repairs:lab.integrityRepairs,hits:m.hits};
  });
  const imageStats=await page.evaluate(async pairs=>{
   const get=async s=>{const i=new Image();i.src=s;await i.decode();const c=document.createElement('canvas');c.width=i.width;c.height=i.height;const g=c.getContext('2d',{willReadFrequently:true});g.drawImage(i,0,0);return g.getImageData(0,0,c.width,c.height).data;};
   const counts=[];
   for(const {on,off,draws,info} of pairs){
    const a=await get(on),b=await get(off);let bright=0;
    for(let i=0;i<a.length;i+=4)if(a[i]-b[i]>=7)bright++;
    counts.push({draws,bright,...info});
   }
   return counts;
  },proof.images);
  assert.equal(proof.before,0);assert.ok(proof.muted&&proof.hits>0&&proof.count>=5,JSON.stringify({...proof,images:undefined}));
  assert.ok(proof.expired&&proof.reset);assert.equal(proof.repairs,0);
  assert.ok(imageStats.every(r=>r.draws===1)&&imageStats.some(r=>r.bright>=30),JSON.stringify(imageStats));
  assert.deepEqual(errors,[]);
  console.log('SOLVED_SWORD_SWEEP_BROWSER_OK',JSON.stringify({touch,count:proof.count,checked:proof.checked,hits:proof.hits,images:imageStats,repairs:proof.repairs}));
  await page.close();
 }
}finally{await browser.close();}
