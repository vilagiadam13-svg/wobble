import assert from 'node:assert/strict';
import {chromium,devices} from 'playwright';
const base=new URL(process.env.AUDIT_URL||'http://127.0.0.1:4640');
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
  async function spawn(team,z,yaw,count,kind){
   await press('#team-'+team);await press('#add-'+kind);
   if(touch)for(let i=0;i<yaw;i++)await press('#place-right');
   await page.locator('#viewport canvas').scrollIntoViewIfNeeded();
   const pt=await page.evaluate(z=>{const a=window.__audit,r=a.view.renderer.domElement.getBoundingClientRect();a.view.camera.updateMatrixWorld(true);const p=a.view.camera.position.clone().set(0,0,z).project(a.view.camera);return {x:r.left+(p.x+1)*r.width/2,y:r.top+(1-p.y)*r.height/2};},z);
   if(touch)await page.touchscreen.tap(pt.x,pt.y);
   else{await page.mouse.click(pt.x,pt.y);for(let i=0;i<yaw;i++)await page.keyboard.press('KeyE');await page.keyboard.press('KeyF');}
   await page.waitForFunction(count=>window.__audit.lab.dummyCount===count,count);
  }
  await spawn('red',-2.5,0,1,'ram');await spawn('blue',2.5,12,2,'dummy');
  const proof=await page.evaluate(()=>{
   const {view,lab,clock,audio,step,match}=window.__audit,m=match(),kit=lab.footmanWeapons.get(0);
   const get=()=>view.footmen.ramCrests.get(kit.shield).strength;
   const phases=[];let images=null,launched=null,prior=0,hits=0;
   view.sync(lab,1,null);const initial=get().value;
   for(let i=0;i<1100&&!m.finished;i++){
    clock.singleStep(step);view.sync(lab,1,null);
    const strength=get().value,f=m.fighters[0],tick=lab.simulationTick,physical=kit.ramBraceTick===tick;
    if(strength>0){
     if(!physical||f.action!=='windup'||!kit.shield.joint)throw Error('crest without a committed brace');
     if(prior&&strength+1e-10<prior)throw Error('crest reverses during one brace');
     phases.push({tick,strength,phase:kit.ramBraceProgress});
     if(!images&&kit.ramBraceProgress>.87){
      const p=kit.shield.current.p,mesh=view.footmen.weapons.get(kit.shield),n=view.camera.position.clone().set(0,0,1).applyQuaternion(mesh.quaternion);
      const side=view.camera.position.clone().set(1,0,0).applyQuaternion(mesh.quaternion),enemy=lab.get('torso',1).current.p;
      const sign=(enemy.x-p.x)*side.x+(enemy.y-p.y)*side.y+(enemy.z-p.z)*side.z>0?-1:1;
      view.controls.target.set(p.x,p.y,p.z);view.camera.position.copy(view.controls.target).addScaledVector(n,2.4).addScaledVector(side,1.85*sign);
      view.camera.position.y+=.49;
      view.controls.update();view.camera.updateMatrixWorld(true);
      const t=performance.now();view.render(t);
      const on=view.renderer.domElement.toDataURL(),draws=view.renderer.info.render.calls,tris=view.renderer.info.render.triangles;
      get().value=0;view.render(t);
      const off=view.renderer.domElement.toDataURL(),sameDraws=draws===view.renderer.info.render.calls,sameTris=tris===view.renderer.info.render.triangles;
      get().value=strength;images={on,off,sameDraws,sameTris};
     }
    }
    prior=strength;
    if(kit.ramLaunchTick===tick&&!launched)launched={tick,strength,charges:m.ramCharges};
    hits=m.ramHits;
    if(images&&launched&&hits>0&&f.action==='recover')break;
   }
   const beforeReset=view.footmen.ramCrests.size,body=kit.shield.body.handle,health=m.health[1],repairs=lab.integrityRepairs;
   document.querySelector('#reset').click();view.sync(lab,1,null);
   return {initial,phases,images,launched,hits,health,body,beforeReset,afterReset:view.footmen.ramCrests.size,repairs,muted:!audio.active};
  });
  assert.equal(proof.initial,0);assert.ok(proof.muted&&proof.hits>0&&proof.health<100);
  assert.ok(proof.images?.sameDraws&&proof.images?.sameTris&&proof.phases.length>=12);
  assert.equal(proof.launched.strength,0,'crest only warns while braced, not in flight');
  assert.equal(proof.launched.charges,1);
  assert.ok(proof.launched.tick>proof.phases[0].tick&&proof.launched.tick-proof.phases[0].tick<24);
  assert.equal(proof.beforeReset,1);assert.equal(proof.afterReset,0);assert.equal(proof.repairs,0);
  const gold=await page.evaluate(async ({on,off})=>{
   const get=async s=>{const i=new Image();i.src=s;await i.decode();const c=document.createElement('canvas');c.width=i.width;c.height=i.height;const g=c.getContext('2d',{willReadFrequently:true});g.drawImage(i,0,0);return g.getImageData(0,0,c.width,c.height).data;};
   const a=await get(on),b=await get(off);let n=0;
   for(let i=0;i<a.length;i+=4)if(a[i]-b[i]>=6&&a[i]-a[i+2]>=15)n++;
   return n;
  },proof.images);
  assert.ok(gold>=12,'muted charge cue has visible warm crest pixels');
  assert.deepEqual(errors,[]);
  console.log('RAM_BRACE_CREST_BROWSER_OK',JSON.stringify({touch,initial:proof.initial,warmPixels:gold,windFrame:proof.phases[0],launch:proof.launched,hits:proof.hits,health:proof.health,sameDraws:proof.images.sameDraws,sameTris:proof.images.sameTris,repairs:proof.repairs}));
  await page.close();
 }
}finally{await browser.close();}
