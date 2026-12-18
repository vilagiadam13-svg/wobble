import assert from 'node:assert/strict';
import {chromium,devices} from 'playwright';
const urls=[new URL(process.env.BASELINE_AUDIT_URL||'http://127.0.0.1:4674'),new URL(process.env.AUDIT_URL||'http://127.0.0.1:4675')];
assert.ok(urls.every(u=>u.protocol==='http:'&&['127.0.0.1','localhost'].includes(u.hostname)&&!u.username&&!u.password));
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--disable-dev-shm-usage','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']});
const errors=[];
try{
 for(const [arena,touch] of [['timber',false],['grid',true]]){
  const pair=[];
  for(const [version,url] of urls.entries()){
   const page=await browser.newPage(touch?{...devices['iPhone 13'],deviceScaleFactor:1}:{viewport:{width:1366,height:900}});
   page.on('pageerror',e=>errors.push(String(e)));
   await page.addInitScript(arena=>localStorage.setItem('wobble.lab.preferences.v1',JSON.stringify({arena,randomize:false,seed:42,'render-quality':'50',ffa:true})),arena);
   await page.route('**/src/ragdoll-main.ts*',async route=>{
    const response=await route.fetch(),source=await response.text(),anchor='function controls()';
    assert.ok(source.includes(anchor));
    await route.fulfill({response,body:source.replace(anchor,'window.__audit={view,lab,clock,step,grab,match:()=>match}; '+anchor)});
   });
   await page.goto(new URL('/ragdoll.html?debug=1',url).href);
   await page.locator('#loading').waitFor({state:'hidden',timeout:45000});
   await page.evaluate(()=>window.__audit.clock.advance=()=>0);
   if(touch)await page.locator('#crowd-trial').tap();else await page.locator('#crowd-trial').click();
   await page.waitForFunction(()=>window.__audit.lab.dummyCount===16);
   await page.locator('#viewport canvas').scrollIntoViewIfNeeded();
   const report=await page.evaluate(()=>{
    const {view,lab,clock,step}=window.__audit;
    for(let i=0;i<80;i++)clock.singleStep(step);
    lab.collapse();view.sync(lab,1,null);view.clearImpacts();
    const poses=lab.parts.map(p=>[p.unit,p.def.name,p.current.p,p.current.q]);
    const a=lab.get('torso',0).body.translation(),b=lab.get('torso',15).body.translation();
    const close=(p,shadow=false)=>[[p.x+1.3,p.y+1.1,p.z+3.1],[p.x,p.y-.15,p.z],shadow];
    const cameras=[['wide',[3,32,55],[0,1.0,0],false],['other',...close(b)],['close',...close(a)],['shadow',...close(a,true)],['close-again',...close(a)]];
    let actual=null;
    const views=cameras.map(([name,eye,target,shadow])=>{
     view.camera.position.set(...eye);view.controls.target.set(...target);view.controls.update();view.camera.updateMatrixWorld(true);
     view.setShadows(shadow);view.lastFrame=1000;view.render(1000);
     if(name==='close-again'){
      const r=view.renderer.domElement.getBoundingClientRect();
      for(const p of lab.units[0].values()){
       const v=view.camera.position.clone().set(p.current.p.x,p.current.p.y,p.current.p.z).project(view.camera),x=Math.round(r.left+(v.x+1)*r.width/2),y=Math.round(r.top+(1-v.y)*r.height/2);
       if(x>r.left+5&&x<r.right-35&&y>r.top+5&&y<r.bottom-5&&view.pick(x,y)?.part===p){actual={x,y,part:p.def.name,unit:p.unit};break;}
      }
     }
     return {name,draws:view.renderer.info.render.calls,tris:view.renderer.info.render.triangles,
      bodies:view.bodyFrustum?.submitted??poses.length,png:view.renderer.domElement.toDataURL()};
    });
    return {poses,views,actual,tick:lab.simulationTick,repairs:lab.integrityRepairs};
   });
   assert.ok(report.actual,'visible nearby real fighter has working full-geometry pointer target');
   const {x,y}=report.actual,s=await page.context().newCDPSession(page);
   if(touch)await s.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y,id:1}]});
   else{await page.mouse.move(x,y);await page.mouse.down();}
   const held=await page.evaluate(()=>{const p=window.__audit.grab.part;return p&&[p.unit,p.def.name];});
   assert.deepEqual(held,[report.actual.unit,report.actual.part]);
   if(touch)await s.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:x+23,y,id:1}]});
   else await page.mouse.move(x+23,y);
   const dragged=await page.evaluate(()=>{
    const {lab,clock,step,grab}=window.__audit,p=grab.part,start=p.body.translation();
    for(let i=0;i<10;i++)step();const end=p.body.translation();
    return {start,end,repairs:lab.integrityRepairs};
   });
   assert.ok(Math.hypot(dragged.start.x-dragged.end.x,dragged.start.z-dragged.end.z)>.02&&dragged.repairs===0);
   if(touch)await s.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});else await page.mouse.up();
   if(touch)await page.locator('#reset').tap();else await page.locator('#reset').click();
   const residual=await page.evaluate(()=>{
    const {view,lab}=window.__audit;view.sync(lab,1,null);view.render(performance.now());
    return {parts:lab.parts.length,packs:view.scene.children.filter(m=>m.name.startsWith('camera-body-')&&m.visible).length};
   });
   assert.deepEqual(residual,{parts:0,packs:0});
   console.log('NEAR_BODY_CULL_BROWSER',JSON.stringify({arena,touch,version,actual:report.actual,dragged,views:report.views.map(({png,...r})=>r)}));
   pair.push({...report,dragged});await page.close();
  }
  const [a,b]=pair;
  assert.deepEqual(a.poses,b.poses);assert.deepEqual(a.actual,b.actual);assert.deepEqual(a.dragged,b.dragged);
  assert.equal(a.tick,b.tick);assert.equal(a.repairs,b.repairs);
  for(const [i,x] of a.views.entries()){
   const y=b.views[i];
   assert.equal(y.png,x.png,x.name+' real WebGL frame');
   if(x.name==='wide'||x.name==='shadow'){assert.equal(y.tris,x.tris);assert.equal(y.bodies,x.bodies);}
   else if(x.name==='other'){assert.ok(y.tris<=x.tris);if(y.bodies===x.bodies)assert.equal(y.tris,x.tris);}
   else {assert.ok(y.bodies<.66*x.bodies);assert.ok(y.tris<.80*x.tris);}
   assert.ok(y.draws<=x.draws);
  }
 }
 assert.deepEqual(errors,[]);
}finally{await browser.close();}
