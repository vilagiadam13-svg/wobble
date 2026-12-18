import assert from 'node:assert/strict';
import {chromium,devices} from 'playwright';
const urls=[new URL(process.env.BASELINE_AUDIT_URL||'http://127.0.0.1:4696'),new URL(process.env.AUDIT_URL||'http://127.0.0.1:4697')];
assert.ok(urls.every(u=>u.protocol==='http:'&&['127.0.0.1','localhost'].includes(u.hostname)&&!u.username&&!u.password));
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--disable-dev-shm-usage','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']});
const errors=[],quality=process.env.AUDIT_RENDER_QUALITY??'50';
assert.ok(['50','75','100'].includes(quality));
try{
 for(const touch of [false,true]){
  const pair=[];
  for(const [version,url] of urls.entries()){
   const page=await browser.newPage(touch?{...devices['iPhone 13'],deviceScaleFactor:1}:{viewport:{width:1366,height:900}});
   page.on('pageerror',e=>errors.push(String(e)));
   await page.addInitScript(quality=>localStorage.setItem('wobble.lab.preferences.v1',JSON.stringify({arena:'timber',randomize:false,seed:42,'render-quality':quality,ffa:false})),quality);
   await page.route('**/src/ragdoll-main.ts*',async route=>{
    const response=await route.fetch(),source=await response.text(),anchor='function controls()';
    assert.ok(source.includes(anchor));
    await route.fulfill({response,body:source.replace(anchor,'window.__audit={view,lab,clock}; '+anchor)});
   });
   await page.goto(new URL('/ragdoll.html?debug=1',url).href);
   await page.locator('#loading').waitFor({state:'hidden',timeout:45000});
   const frames=await page.evaluate(()=>{
    const {view,lab,clock}=window.__audit;clock.advance=()=>0;
    lab.collapse();view.sync(lab,1,null);view.clearImpacts();
    const frames=[],renderer=view.renderer,gl=renderer.getContext();
    const resetCamera={pos:view.camera.position.toArray(),target:view.controls.target.toArray()};
    const bodyCounts=[lab.world.bodies.len(),lab.world.colliders.len(),lab.props.length];
    const views=[
     ['overview',resetCamera.pos,resetCamera.target,false],
     ['yard-close',[1,2.4,6.8],[0,1.3,1.4],false],
     ['bridge-close',[-10,1.9,17.4],[-10,.85,13.4],false],
     ['gallery-close',[16,5.4,-5.7],[14,3,-7.3],false],
     ['same-gallery-again',[16,5.4,-5.7],[14,3,-7.3],false],
     ['gallery-with-shadows',[16,5.4,-5.7],[14,3,-7.3],true],
     ['gallery-shadows-off',[16,5.4,-5.7],[14,3,-7.3],false],
     ['returned-overview',resetCamera.pos,resetCamera.target,false],
    ];
    for(const [name,eye,target,shadow] of views){
     view.camera.position.set(...eye);view.controls.target.set(...target);view.controls.update();view.camera.updateMatrixWorld(true);
     view.setShadows(shadow);view.lastFrame=1000;view.render(1000);
     const size=renderer.getDrawingBufferSize(view.pointer.clone()),p=new Uint8Array(size.x*size.y*4);
     gl.readPixels(0,0,size.x,size.y,gl.RGBA,gl.UNSIGNED_BYTE,p);
     const data=[];for(let i=0;i<p.length;i+=20000)data.push(String.fromCharCode(...p.subarray(i,i+20000)));
     const tiles=view.grassTiles,subset=tiles?.mesh,original=view.referenceGround.getObjectByName('batched-grass');
     const fortTri=subset?.visible?subset.geometry.drawRange.count/3:original.visible?original.geometry.getAttribute('position').count/3:0;
     const identical=!subset||subset.geometry.getAttribute('position')===original.geometry.getAttribute('position')&&subset.material===original.material;
     frames.push({name,shadow,calls:renderer.info.render.calls,tris:renderer.info.render.triangles,
      fortTri,tiles:tiles?.activeTiles??0,upload:subset?.geometry.index?.version??0,full:view.fort.mesh.visible,shared:identical,bodies:bodyCounts,tick:lab.simulationTick,repairs:lab.integrityRepairs,data:btoa(data.join('')),size:[size.x,size.y]});
    }
    return frames;
   });
   assert.ok(frames.every(f=>f.shared&&f.tick===0&&f.repairs===0));
   await page.selectOption('#arena','grid');
   await page.waitForFunction(()=>window.__audit.view.arena==='grid');
   const reset=await page.evaluate(()=>{
    const {view,lab}=window.__audit,subset=view.grassTiles?.mesh;
    view.render(1000);
    return {subsetVisible:!!subset?.visible,subsetAttached:!!subset?.parent,sourceVisible:view.terrainSurface.visible||view.referenceGround.visible,tris:view.renderer.info.render.triangles,
      bodies:lab.world.bodies.len(),colliders:lab.world.colliders.len()};
   });
   assert.deepEqual(reset,{subsetVisible:false,subsetAttached:false,sourceVisible:false,tris:12,bodies:1,colliders:1});
   pair.push(frames);
   assert.deepEqual(errors,[]);
   await page.close();
  }
  let choices=0;
  for(const [i,before] of pair[0].entries()){
   const after=pair[1][i];
   assert.equal(before.name,after.name);assert.deepEqual(before.size,after.size);assert.deepEqual(before.bodies,after.bodies);
   if(after.tiles){
    choices++;
    if(!before.tiles||before.shadow)assert.ok(after.fortTri<before.fortTri*.66&&before.tris-after.tris>=1400);
    else assert.equal(after.fortTri,before.fortTri);
    assert.equal(after.calls,before.calls);
   }
   if(before.name==='overview')assert.equal(after.upload,0);
   if(before.name==='same-gallery-again')assert.equal(after.upload,pair[1][i-1].upload);
   if(before.shadow){assert.ok(after.tiles>0&&after.full,'receive-only meadow culls; full fort shadow source stays');assert.equal(before.calls,after.calls);}
   const a=Buffer.from(before.data,'base64'),b=Buffer.from(after.data,'base64');
   let strong=0,sum=0;
   for(let j=0;j<a.length;j+=4){
    const d=Math.abs(a[j]-b[j])+Math.abs(a[j+1]-b[j+1])+Math.abs(a[j+2]-b[j+2]);sum+=d;if(d>12)strong++;
   }
   const pixels=a.length/4;
   console.log('MEADOW_NEAR_FRUSTUM_BROWSER',JSON.stringify({touch,quality,name:before.name,shadow:before.shadow,before:before.calls,after:after.calls,trisBefore:before.tris,trisAfter:after.tris,fortBefore:before.fortTri,fortAfter:after.fortTri,tiles:after.tiles,strong,pixels,mean:sum/pixels}));
   assert.ok(strong<pixels*.0005&&sum/pixels<.055,JSON.stringify({touch,name:before.name,strong,pixels,mean:sum/pixels}));
  }
  assert.ok(choices>1,'measurable localized reductions are required');
 }
}finally{await browser.close();}
