import assert from 'node:assert/strict';
import {chromium} from 'playwright';
const base=new URL(process.env.AUDIT_URL||'http://127.0.0.1:4173');
assert.ok(base.protocol==='http:'&&['127.0.0.1','localhost'].includes(base.hostname));
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--disable-dev-shm-usage','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']});
const errors=[];
try{
 for(const touch of [true,false]){
  const page=await browser.newPage(touch?{viewport:{width:393,height:852},isMobile:true,hasTouch:true}:{viewport:{width:1280,height:800}});
  page.on('pageerror',e=>errors.push(String(e)));
  await page.route('**/src/ragdoll-main.ts*',async route=>{
   const response=await route.fetch(),source=await response.text(),anchor='function controls()';
   assert.ok(source.includes(anchor));
   await route.fulfill({response,body:source.replace(anchor,'window.__springTouch={view,lab,clock,grab,step,reset,match:()=>match}; '+anchor)});
  });
  await page.addInitScript(()=>localStorage.setItem('wobble.sound.enabled.v1','off'));
  await page.goto(new URL('/ragdoll.html',base).href);
  await page.locator('#loading').waitFor({state:'hidden',timeout:45000});
  const fire=page.locator('#touch-spring-fire');assert.equal(await fire.isVisible(),false);
  await page.locator('#viewport canvas').scrollIntoViewIfNeeded();
  const pick=await page.evaluate(()=>{
   const {lab,view,match,clock,reset}=window.__springTouch;
   document.querySelector('#randomize').checked=false;document.querySelector('#seed').value='42';document.querySelector('#arena').value='grid';
   clock.advance=()=>0;reset(true);clock.setPaused(true);lab.setGravity(0);
   const w=match().spawnLoose('fist',{x:0,y:3,z:0});
   if(!w)throw Error('missing loose Spring Fist');
   window.__wideSpring=w;
   lab.collapse();view.sync(lab,1,null);view.camera.position.set(1,3.8,5.7);view.controls.target.set(0,3,0);
   view.controls.update();view.camera.updateMatrixWorld(true);view.scene.updateMatrixWorld(true);
   const c=view.renderer.domElement.getBoundingClientRect(),p=w.glove.translation(),s=view.camera.position.clone().set(p.x,p.y,p.z).project(view.camera);
   const cx=Math.round(c.left+(s.x+1)*c.width/2),cy=Math.round(c.top+(1-s.y)*c.height/2);
   for(const dx of [0,4,-4,8,-8])for(const dy of [0,4,-4,8,-8]){
    const x=cx+dx,y=cy+dy;if(view.pick(x,y)?.part.body===w.glove)return {x,y};
   }
   return null;
  });
  assert.ok(pick);
  const display=()=>page.evaluate(()=>{
   const {view,lab,grab}=window.__springTouch,w=window.__wideSpring,
    gear=view.fists.find(f=>f.housing.visible),badge=gear.housing.getObjectByName('spring-ready-enamel'),
    {renderer,scene,camera,controls}=view;
   const mid=gear.housing.position.clone();
   // Place the audit camera above the physical launcher so the same enamel
   // remains visible even if the free launcher recoiled and turned.
   camera.position.copy(mid).add(mid.clone().set(.07,.82,.39).applyQuaternion(gear.housing.quaternion));
   controls.target.copy(mid);
   controls.update();camera.updateMatrixWorld(true);scene.updateMatrixWorld(true);
   const gl=renderer.getContext();
   const center=badge.getWorldPosition(mid.clone()).project(camera),sz=renderer.getDrawingBufferSize(view.pointer.clone());
   const x=Math.round((center.x+1)*sz.x/2),y=Math.round((center.y+1)*sz.y/2),d=28;
   const sample=()=>{
    renderer.render(scene,camera);const p=new Uint8Array(d*d*4);
    gl.readPixels(x-d/2,y-d/2,d,d,gl.RGBA,gl.UNSIGNED_BYTE,p);
    return {p,calls:renderer.info.render.calls,tris:renderer.info.render.triangles};
   };
   const ready=w.isReadyAt(),native=sample(),material=badge.material.color.getHex();
   gear.showReady(!ready);const opposite=sample();gear.showReady(ready);
   let changed=0;for(let i=0;i<native.p.length;i+=4){
    const sum=Math.abs(native.p[i]-opposite.p[i])+Math.abs(native.p[i+1]-opposite.p[i+1])+Math.abs(native.p[i+2]-opposite.p[i+2]);
    if(sum>30)changed++;
   }
   return {ready,material,changed,sameMesh:native.calls===opposite.calls&&native.tris===opposite.tris,
    shots:w.shots,extension:w.extension,age:w.age,held:grab.part?.body===w.glove,repairs:lab.integrityRepairs,tick:lab.simulationTick};
  });
  const first=await display();
  assert.ok(first.ready&&first.changed>10&&first.sameMesh&&first.material===0xffe189,JSON.stringify(first));
  // Restore the capture camera and find the actual glove at its live location.
  const input=await page.evaluate(()=>{
   const {view}=window.__springTouch,w=window.__wideSpring;
   view.camera.position.set(1,3.8,5.7);view.controls.target.set(0,3,0);
   view.controls.update();view.camera.updateMatrixWorld(true);view.scene.updateMatrixWorld(true);
   const r=view.renderer.domElement.getBoundingClientRect(),at=w.glove.translation(),p=view.camera.position.clone().set(at.x,at.y,at.z).project(view.camera);
   return {x:Math.round(r.left+(p.x+1)*r.width/2),y:Math.round(r.top+(1-p.y)*r.height/2)};
  });
  if(touch){
   const cdp=await page.context().newCDPSession(page),primary={...input,id:1};
   await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[primary]});
   await fire.waitFor({state:'visible'});
   const b=await fire.boundingBox();
   await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[primary,{x:Math.round(b.x+b.width/2),y:Math.round(b.y+b.height/2),id:2}]});
   await page.waitForFunction(()=>window.__wideSpring.shots===1);
   await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  }else{
   await page.mouse.move(input.x,input.y);await page.mouse.down();
   await page.keyboard.press('KeyF');await page.mouse.up();
  }
  await page.evaluate(()=>{
   const {lab,view,step}=window.__springTouch;
   for(let i=0;i<8;i++)step();view.sync(lab,1,null);
  });
  const busy=await display();
  assert.ok(!busy.ready&&busy.changed>10&&busy.sameMesh&&busy.material===0xde4449&&busy.shots===1&&busy.extension>.10&&!busy.held,JSON.stringify(busy));
  await page.evaluate(()=>{
   const {lab,view,step}=window.__springTouch,w=window.__wideSpring;
   // Progress genuine physics ticks; no setters for age, glove pose or motor.
   for(let i=0;i<240&&!w.isReadyAt();i++)step();view.sync(lab,1,null);
  });
  const returned=await display();
  assert.ok(returned.ready&&returned.changed>10&&returned.sameMesh&&returned.material===0xffe189&&returned.shots===1&&returned.extension<.12&&returned.age===0&&returned.repairs===0,JSON.stringify(returned));
  assert.equal(await page.locator('#audio-toggle').getAttribute('aria-pressed'),'false');
  console.log('SPRING_READY_BEACON_BROWSER_OK',JSON.stringify({touch,first,busy,returned}));
  await page.close();
 }
 assert.deepEqual(errors,[]);
}finally{await browser.close();}
