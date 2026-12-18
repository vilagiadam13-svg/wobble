import assert from 'node:assert/strict';
import {chromium,devices} from 'playwright';
const urls=[new URL(process.env.BASELINE_AUDIT_URL||'http://127.0.0.1:4631'),new URL(process.env.AUDIT_URL||'http://127.0.0.1:4632')];
assert.ok(urls.every(u=>u.protocol==='http:'&&['127.0.0.1','localhost'].includes(u.hostname)&&!u.username&&!u.password));
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--disable-dev-shm-usage','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']});
try {
 for(const touch of [false,true])for(const [version,url] of urls.entries()){
  const page=await browser.newPage(touch?{...devices['iPhone 13'],deviceScaleFactor:1}:{viewport:{width:1366,height:900}}),errors=[];
  page.on('pageerror',e=>errors.push(String(e)));
  await page.addInitScript(()=>localStorage.setItem('wobble.lab.preferences.v1',JSON.stringify({arena:'grid',randomize:false,seed:42,'render-quality':'50',ffa:false})));
  await page.route('**/src/ragdoll-main.ts*',async route=>{
   const response=await route.fetch(),source=await response.text(),anchor='function controls()';
   assert.ok(source.includes(anchor));
   await route.fulfill({response,body:source.replace(anchor,'window.__audit={view,lab,clock,grab,audio,step,match:()=>match}; '+anchor)});
  });
  await page.goto(new URL('/ragdoll.html?debug=1',url).href);
  await page.locator('#loading').waitFor({state:'hidden',timeout:45000});
  const press=s=>touch?page.locator(s).tap():page.locator(s).click();
  await press('#audio-toggle');
  await page.waitForFunction(()=>window.__audit.audio.active&&window.__audit.audio.fixed.ready('contact-details'));
  await page.evaluate(()=>{
   const {audio,clock}=window.__audit;clock.advance=()=>0;window.__release=[];
   const play=audio.play.bind(audio),option=audio.option.bind(audio);let take=null;
   audio.option=(...args)=>{const a=option(...args);if(a)take=a.take;return a;};
   audio.play=(cue,...args)=>{take=null;const did=play(cue,...args);if(did&&(cue==='release'||cue==='pickup'))window.__release.push({cue,id:take?.id,bank:take?.bank});return did;};
  });
  const cdp=touch?await page.context().newCDPSession(page):null;
  for(const kind of ['crate','bat','glove']){
   await press('#reset');
   await page.locator('#viewport canvas').scrollIntoViewIfNeeded();
   const hit=await page.evaluate(kind=>{
    const a=window.__audit,{view,lab}=a,p={x:0,y:2.6,z:0};
    const w=kind==='crate'?lab.spawnProp('crate',p):a.match().spawnLoose(kind==='bat'?'thunder':'fist',p);
    const target=kind==='glove'?w.glove:w.body;
    lab.collapse();view.sync(lab,1,null);view.camera.position.set(1,3.8,5.7);view.controls.target.set(0,2.6,0);
    view.controls.update();view.camera.updateMatrixWorld(true);view.scene.updateMatrixWorld(true);a.audio.listener(view.camera.position,view.controls.target);
    const r=view.renderer.domElement.getBoundingClientRect(),pos=target.translation();
    const model=kind==='crate'?[...view.propMeshes].find(([part])=>part.body===target)?.[1]:kind==='bat'?view.bats[w.owner].group:view.fists[w.owner].glove;
    const project=p=>{const s=p.clone().project(view.camera);return {x:r.left+(s.x+1)*r.width/2,y:r.top+(1-s.y)*r.height/2};};
    const candidates=[project(view.camera.position.clone().set(pos.x,pos.y,pos.z))];
    if(model){
     model.updateMatrixWorld(true);
     model.traverse(o=>{
      if(!o.isMesh||!o.visible)return;
      const attr=o.geometry.getAttribute('position'),stride=Math.max(1,Math.floor(attr.count/150)),v=view.camera.position.clone();
      for(let i=0;i<attr.count;i+=stride)candidates.push(project(o.localToWorld(v.set(attr.getX(i),attr.getY(i),attr.getZ(i)))));
     });
    }
    const seen=new Set(),hits=[];
    for(const c of candidates)for(const dx of [0,2,-2])for(const dy of [0,2,-2]){
     const x=Math.round(c.x+dx),y=Math.round(c.y+dy),key=x+':'+y;
     if(seen.has(key)||x<r.left+8||x>r.right-8||y<r.top+8||y>r.bottom-8)continue;
     seen.add(key);const hit=view.pick(x,y);
     if(hit?.part.body.handle===target.handle)return {x,y,handle:target.handle};
     if(hit&&hits.length<3)hits.push(hit.label);
    }
    return {reason:'no matching visual',r:[r.left,r.top,r.width,r.height],pos,camera:view.camera.position.toArray(),mesh:!!model,arena:view.arena,visible:model?.visible,hits,candidates:candidates.slice(0,3)};
   },kind);
   assert.ok(!hit.reason,`actual visible ${kind}: ${JSON.stringify(hit)}`);
   for(const intentionally of [true,false]){
    await page.evaluate(()=>window.__release.length=0);
    const time=await page.evaluate(()=>window.__audit.audio.ctx.currentTime);
    await page.waitForFunction(t=>window.__audit.audio.ctx.currentTime>t+.05,time);
    const touchPoints=[{x:hit.x,y:hit.y}];
    if(cdp)await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints});
    else{await page.mouse.move(hit.x,hit.y);await page.mouse.down();}
    await page.waitForFunction(handle=>window.__audit.grab.part?.body.handle===handle,hit.handle);
    if(cdp)await cdp.send('Input.dispatchTouchEvent',{type:intentionally?'touchEnd':'touchCancel',touchPoints:[]});
    else{if(!intentionally)await page.keyboard.press('Escape');await page.mouse.up();}
    await page.waitForFunction(()=>window.__audit.grab.part===null);
    const result=await page.evaluate(()=>({cues:window.__release,repairs:window.__audit.lab.integrityRepairs}));
    const expected=version?Number(intentionally):Number(kind==='crate');
    assert.equal(result.cues.length,expected,JSON.stringify({touch,version,kind,intentionally,result}));
    assert.ok(result.cues.every(s=>s.cue==='release'&&s.id.startsWith('release-')&&s.bank==='contact-details'));
    assert.equal(result.repairs,0);
    console.log('MANUAL_RELEASE_FOLEY_BROWSER_OK',JSON.stringify({touch,version,kind,intentionally,...result}));
   }
  }
  assert.deepEqual(errors,[]);await page.close();
 }
}finally{await browser.close();}
