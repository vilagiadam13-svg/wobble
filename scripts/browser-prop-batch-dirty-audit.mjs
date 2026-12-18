import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {chromium,devices} from 'playwright';
const urls=[new URL(process.env.BASELINE_AUDIT_URL||'http://127.0.0.1:4665'),new URL(process.env.AUDIT_URL||'http://127.0.0.1:4666')];
assert.ok(urls.every(u=>u.protocol==='http:'&&['127.0.0.1','localhost'].includes(u.hostname)&&!u.username&&!u.password));
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--disable-dev-shm-usage','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']});
const errors=[];
try{
 for(const touch of [false,true]){
  const pair=[];
  for(const [version,url] of urls.entries()){
   const page=await browser.newPage(touch?{...devices['iPhone 13'],deviceScaleFactor:1}:{viewport:{width:1366,height:900}});
   page.on('pageerror',e=>errors.push(String(e)));
   await page.addInitScript(()=>localStorage.setItem('wobble.lab.preferences.v1',JSON.stringify({arena:'grid',randomize:false,seed:42,'render-quality':'50',ffa:false})));
   await page.route('**/src/ragdoll-main.ts*',async route=>{
    const response=await route.fetch(),source=await response.text(),anchor='function controls()';
    assert.ok(source.includes(anchor));
    await route.fulfill({response,body:source.replace(anchor,'window.__audit={view,lab,clock,grab,step}; '+anchor)});
   });
   await page.goto(new URL('/ragdoll.html?debug=1',url).href);
   await page.locator('#loading').waitFor({state:'hidden',timeout:45000});
   await page.locator('#viewport canvas').scrollIntoViewIfNeeded();
   const pick=await page.evaluate(()=>{
    const {view,lab,clock}=window.__audit;clock.advance=()=>0;lab.setGravity(0);
    const chosen=lab.spawnProp('block',{x:0,y:2.1,z:0});
    for(const [kind,x] of [['crate',-2],['barrel',2],['block',0]])for(const [i,z] of [-3,-1.7,-.4].entries()){
     lab.spawnProp(kind,{x:x+(kind==='block'?.7:0),y:1.75,z:z+(kind==='block'?-1.5:0)},i*.03);
    }
    view.camera.position.set(.1,6.4,8.5);view.controls.target.set(0,1.8,-1.4);view.controls.update();
    lab.collapse();view.sync(lab,1,null);view.render(200);view.scene.updateMatrixWorld(true);
    const g=view.propBatches.root.children,r=view.renderer.domElement.getBoundingClientRect();
    const p0=chosen.body.translation(),c=view.camera.position.clone().set(p0.x,p0.y,p0.z).project(view.camera),cx=Math.round(r.left+(c.x+1)*r.width/2),cy=Math.round(r.top+(1-c.y)*r.height/2);
    window.__fixture={chosen,p0,g};
    for(const dx of [0,4,-4,9,-9])for(const dy of [0,4,-4,9,-9]){
     const x=cx+dx,y=cy+dy;
     if(view.pick(x,y)?.part===chosen)return {x,y};
    }
    return null;
   });
   assert.ok(pick);
   const p={...pick,id:1},target={...p,x:p.x+24,y:p.y-18},cdp=touch?await page.context().newCDPSession(page):null;
   const gesture=(type,touchPoints=[])=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints});
   if(touch)await gesture('touchStart',[p]);else{await page.mouse.move(p.x,p.y);await page.mouse.down();}
   await page.waitForFunction(()=>window.__audit.grab.part===window.__fixture.chosen);
   if(touch)await gesture('touchMove',[target]);else await page.mouse.move(target.x,target.y);
   await page.waitForFunction(p=>window.__audit.view.heldClient.x===p.x&&window.__audit.view.heldClient.y===p.y,target);
   const result=await page.evaluate(()=>{
    const {lab,view,grab,step}=window.__audit,{chosen,p0,g}=window.__fixture;
    const before=Object.fromEntries(g.map(b=>[b.name,b.instanceMatrix.version]));
    const all=lab.props.map(p=>p.body.translation());
    for(let i=0;i<18;i++){step();view.sync(lab,1,grab.points);view.render(200);}
    const writes=Object.fromEntries(g.map(b=>[b.name,b.instanceMatrix.version-before[b.name]]));
    const poses=lab.props.map(p=>p.body.translation()),at=chosen.body.translation();
    const delta=Math.hypot(p0.x-at.x,p0.y-at.y,p0.z-at.z);
    const exactOthers=all.slice(1).every((a,i)=>Object.keys(a).every(k=>a[k]===poses[i+1][k]));
    return {poses,delta,writes,exactOthers,draws:view.renderer.info.render.calls,tris:view.renderer.info.render.triangles,
      png:view.renderer.domElement.toDataURL(),repairs:lab.integrityRepairs,batchNames:g.map(b=>b.name)};
   });
   if(touch)await gesture('touchEnd');else await page.mouse.up();
   assert.ok(result.delta>.08&&result.exactOthers&&result.repairs===0&&result.batchNames.length===3,JSON.stringify({...result,png:undefined}));
   assert.ok(result.writes['batch-arena-block']>0);
   for(const [name,count] of Object.entries(result.writes))if(name!=='batch-arena-block')assert.equal(count,version?0:18);
   const hash=createHash('sha256').update(result.png).digest('hex');
   pair.push({...result,png:undefined,hash,writes:undefined});
   console.log('PROP_BATCH_DIRTY_BROWSER_OK',JSON.stringify({touch,version,hash,...result,png:undefined}));
   await page.close();
  }
  assert.deepEqual(pair[0],pair[1]);
 }
 assert.deepEqual(errors,[]);
}finally{await browser.close();}
