import assert from 'node:assert/strict';
import {chromium,devices} from 'playwright';
const urls=[new URL(process.env.BASELINE_AUDIT_URL||'http://127.0.0.1:4635'),new URL(process.env.AUDIT_URL||'http://127.0.0.1:4636')];
assert.ok(urls.every(u=>u.protocol==='http:'&&['127.0.0.1','localhost'].includes(u.hostname)&&!u.username&&!u.password));
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--disable-dev-shm-usage','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']});
const rows=[];
try{
 for(const touch of [false,true])for(const [version,url] of urls.entries()){
  const page=await browser.newPage(touch?{...devices['iPhone 13'],deviceScaleFactor:1}:{viewport:{width:1366,height:900}}),errors=[];
  page.on('pageerror',e=>errors.push(String(e)));
  await page.addInitScript(()=>localStorage.setItem('wobble.lab.preferences.v1',JSON.stringify({arena:'grid',randomize:false,seed:42,'render-quality':'50',ffa:false})));
  await page.route('**/src/ragdoll-main.ts*',async route=>{
   const response=await route.fetch(),source=await response.text(),anchor='function controls()';
   assert.ok(source.includes(anchor));
   await route.fulfill({response,body:source.replace(anchor,'window.__audit={view,lab,clock,grab,step,match:()=>match}; '+anchor)});
  });
  await page.goto(new URL('/ragdoll.html?debug=1',url).href);
  await page.locator('#loading').waitFor({state:'hidden',timeout:45000});
  const press=s=>touch?page.locator(s).tap():page.locator(s).click();
  const cdp=touch?await page.context().newCDPSession(page):null;
  const gesture=(type,touchPoints=[])=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints});
  for(const kind of ['crate','bat','limb']){
   await press('#reset');
   await page.locator('#viewport canvas').scrollIntoViewIfNeeded();
   const point=await page.evaluate(kind=>{
    const a=window.__audit,{view,lab,clock}=a;
    clock.advance=()=>0;lab.setGravity(0);
    // One foreground fighter and one held item/limb farther from the camera.
    const front=lab.addDummyAt({x:.9,y:0,z:2},0,19,'blue');
    const left={x:-.9,y:1.55,z:0};
    const part=kind==='crate'?lab.spawnProp('crate',left).body:
      kind==='bat'?a.match().spawnLoose('thunder',left).body:lab.get('torso',lab.addDummyAt({x:-.9,y:0,z:0},0,42,'red')).body;
    lab.collapse();view.sync(lab,1,null);view.camera.position.set(0,3.2,6.8);view.controls.target.set(0,1.2,0);
    view.controls.update();view.camera.updateMatrixWorld(true);view.scene.updateMatrixWorld(true);
    const r=view.renderer.domElement.getBoundingClientRect();
    const project=p=>{const s=view.camera.position.clone().set(p.x,p.y,p.z).project(view.camera);return {x:Math.round(r.left+(s.x+1)*r.width/2),y:Math.round(r.top+(1-s.y)*r.height/2)};};
    const c=project(part.translation()),dst=project(lab.get('torso',front).body.translation());
    for(const dy of [0,4,-4,8,-8,14,-14,22,-22])for(const dx of [0,4,-4,8,-8,14,-14]){
     const x=c.x+dx,y=c.y+dy;
     if(view.pick(x,y)?.part.body===part){window.__dragBody=part;return {x,y,dst};}
    }
    return null;
   },kind);
   assert.ok(point,kind+' is actually in the visible pickup ray');
   if(touch){
    await gesture('touchStart',[{x:point.x,y:point.y,id:1}]);
   }else{await page.mouse.move(point.x,point.y);await page.mouse.down();}
   await page.waitForFunction(()=>window.__audit.grab.part?.body===window.__dragBody);
   if(touch)await gesture('touchMove',[{...point.dst,id:1}]);else await page.mouse.move(point.dst.x,point.dst.y);
   await page.waitForFunction(p=>{const a=window.__audit;return a.view.heldClient.x===p.x&&a.view.heldClient.y===p.y;},point.dst);
   const result=await page.evaluate(()=>{
    const {view,lab,grab,step}=window.__audit;
    const origin=window.__dragBody.translation(),start=grab.points[1];
    let calls=0,bodySurface=0,moves=0;
    const cast=view.rays.intersectObjects,move=view.events.move;
    view.rays.intersectObjects=function(objects,...args){if(objects.includes(view.batches.box))calls++;return cast.call(this,objects,...args);};
    view.events.move=function(p,n){moves++;if(n&&Math.abs(n.y-1)>1e-8)bodySurface++;return move.call(this,p,n);};
    try{for(let i=0;i<30;i++)view.updateTarget();}
    finally{view.rays.intersectObjects=cast;view.events.move=move;}
    for(let i=0;i<18;i++)step();view.sync(lab,1,grab.points);
    return {calls,bodySurface,moves,start,target:grab.points[1],physical:window.__dragBody.translation(),origin,repairs:lab.integrityRepairs};
   });
   assert.equal(result.moves,30);assert.equal(result.repairs,0);
   assert.ok(Math.hypot(result.origin.x-result.physical.x,result.origin.y-result.physical.y,result.origin.z-result.physical.z)>.1,JSON.stringify(result));
   assert.equal(result.calls,kind==='limb'||!version?30:0,JSON.stringify({kind,touch,version,result}));
   assert.equal(result.bodySurface,kind==='limb'?30:0,JSON.stringify({kind,touch,version,result}));
   if(touch)await gesture('touchEnd');else await page.mouse.up();
   await page.waitForFunction(()=>window.__audit.grab.part===null);
   rows.push({touch,version,kind,...result});
   console.log('OBJECT_DRAG_RAYS_BROWSER_OK',JSON.stringify({touch,version,kind,...result}));
  }
  assert.deepEqual(errors,[]);
  await page.close();
 }
 for(const row of rows.filter(r=>r.version)){
  const paired=rows.find(b=>!b.version&&b.kind===row.kind&&b.touch===row.touch);
  for(const k of ['bodySurface','moves','start','target','physical','origin','repairs'])assert.deepEqual(row[k],paired[k],row.kind+' '+k);
 }
}finally{await browser.close();}
