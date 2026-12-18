import assert from 'node:assert/strict';
import {chromium,devices} from 'playwright';
const urls=[new URL(process.env.BASELINE_AUDIT_URL||'http://127.0.0.1:4641'),new URL(process.env.AUDIT_URL||'http://127.0.0.1:4642')];
assert.ok(urls.every(u=>u.protocol==='http:'&&['127.0.0.1','localhost'].includes(u.hostname)&&!u.username&&!u.password));
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--disable-dev-shm-usage','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']});
const rows=[];
try {
 for(const touch of [false,true])for(const [version,url] of urls.entries()){
  const page=await browser.newPage(touch?{...devices['iPhone 13'],deviceScaleFactor:1}:{viewport:{width:1366,height:900}}),errors=[];
  page.on('pageerror',e=>errors.push(String(e)));
  await page.addInitScript(()=>localStorage.setItem('wobble.lab.preferences.v1',JSON.stringify({arena:'grid',randomize:false,seed:42,'render-quality':'75'})));
  await page.route('**/src/ragdoll-main.ts*',async route=>{
   const response=await route.fetch(),source=await response.text(),anchor='function controls()';
   assert.ok(source.includes(anchor));
   await route.fulfill({response,body:source.replace(anchor,'window.__audit={view,lab,clock,grab,armor:()=>footmanArmor(lab),addCatalogFighter}; '+anchor)});
  });
  await page.goto(new URL('/ragdoll.html?debug=1',url).href);
  await page.locator('#loading').waitFor({state:'hidden',timeout:45000});
  const proof=await page.evaluate(()=>{
   const {view,lab,clock,armor,addCatalogFighter}=window.__audit;
   clock.advance=()=>0;clock.setPaused(true);
   const p={x:0,y:0,z:0};
   for(let i=0;i<16;i++){
    const x=(i%4-1.5)*2.12,z=(Math.floor(i/4)-1.5)*2.05,team=i%2?'blue':'red',yaw=.13*(i%4)-(team==='red'?.14:0);
    if(addCatalogFighter(i<8?'footman':'ram',{x,y:0,z},yaw,team,42+i)!==i)throw Error('catalog did not place all 16');
   }
   view.camera.position.set(1.55,9,12);view.controls.target.set(0,.70,0);view.controls.update();view.camera.updateMatrixWorld(true);
   let countMass=0,inside=false;
   const bodyProto=Object.getPrototypeOf(lab.get('torso').body),mass=bodyProto.mass,real=view.footmen.sync;
   bodyProto.mass=function(...args){if(inside)countMass++;return mass.apply(this,args);};
   view.footmen.sync=function(...args){inside=true;try{return real.apply(this,args);}finally{inside=false;}};
   lab.collapse();view.sync(lab,1,null);view.render(200);countMass=0;
   for(let i=0;i<40;i++)view.sync(lab,1,null);
   const stillReads=countMass,render=view.renderer,draws=render.info.render.calls,tri=render.info.render.triangles;
   const screenshot=render.domElement.toDataURL();
   const selection=view.footmen.weapons.get(lab.footmanWeapons.get(8).shield),gear=lab.footmanWeapons.get(8).shield;
   // Actual visual hit is found using the existing face and collider pose.
   const exposed=(mesh,target)=>{
    const at=mesh.position.clone(),r=render.domElement.getBoundingClientRect(),look=view.camera.position.clone(),a=mesh.geometry.attributes.position;
    for(const [x,y,z] of [[2.3,1.3,3.8],[-1.9,1.4,4],[4,2,-1],[-4,2,-1],[0,4,.8]]){
     view.camera.position.copy(at).add(look.set(x,y,z));view.controls.target.copy(at);view.controls.update();view.camera.updateMatrixWorld(true);
     for(let i=-1;i<a.count;i+=Math.max(1,Math.floor(a.count/60))){
      const p=i<0?at.clone():mesh.localToWorld(look.fromBufferAttribute(a,i).clone());
      p.project(view.camera);
      const x=Math.round(r.left+(p.x+1)*r.width/2),y=Math.round(r.top+(1-p.y)*r.height/2);
      if(x<r.left+8||x>r.right-8||y<r.top+8||y>r.bottom-8)continue;
      const hit=view.pick(x,y);
      if(hit?.part.body.handle===target.handle)return {x,y,label:hit.label,body:target.handle,point:hit.point.toArray(),size:hit.part.def.size};
     }
    }
    return null;
   };
   const shield=exposed(selection,gear.body);
   // A controlled detached piece, using the production compound armor
   // release. This is a staged pick fixture, not evidence of a scored hit.
   const a=armor(),piece=a.attached(0).find(x=>x.id==='faceplate');
   a.release(piece,{normal:{x:0,y:0,z:1},impulse:7,point:piece.part.body.translation(),broken:false});
   const d=a.debris.at(-1),at={x:0,y:1.04,z:5.7};
   d.body.setTranslation(at,true);d.previous=d.current={p:at,q:d.body.rotation()};
   view.sync(lab,1,null);view.render(200);countMass=0;
   for(let i=0;i<25;i++)view.sync(lab,1,null);
   const debrisReads=countMass,mesh=view.footmen.armor.get(piece).mesh;
   const debris=exposed(mesh,d.body);
   const repairs=lab.integrityRepairs,count=lab.dummyCount;
   bodyProto.mass=mass;view.footmen.sync=real;
   return {stillReads,debrisReads,draws,tri,screenshot,shield,debris,count,repairs};
  });
  assert.equal(proof.count,16);assert.equal(proof.repairs,0);
  assert.ok(proof.shield?.label==='Ram Shield',JSON.stringify(proof.shield));
  assert.ok(proof.debris?.label==='Detached faceplate',JSON.stringify(proof.debris));
  assert.equal(proof.stillReads,version?0:32*40);
  assert.equal(proof.debrisReads,version?0:33*25);
  // Current camera is the exposed fragment view from the same probe.
  if(touch){
   const cdp=await page.context().newCDPSession(page);
   await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:proof.debris.x,y:proof.debris.y}]});
   await page.waitForFunction(h=>window.__audit.grab.part?.body.handle===h,proof.debris.body);
   await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  }else{
   await page.mouse.move(proof.debris.x,proof.debris.y);await page.mouse.down();
   await page.waitForFunction(h=>window.__audit.grab.part?.body.handle===h,proof.debris.body);
   await page.mouse.up();
  }
  await page.waitForFunction(()=>window.__audit.grab.part===null);
  await page.locator('#reset').click();await page.waitForFunction(()=>window.__audit.view.footmen.root.children.length===0);
  if(version){
   const old=rows.at(-1);
   assert.equal(proof.screenshot,old.screenshot,'drawn scene must be pixel-identical');
   for(const name of ['shield','debris'])assert.deepEqual(proof[name],old[name]);
   assert.equal(proof.draws,old.draws);assert.equal(proof.tri,old.tri);
  }
  const {screenshot,...report}=proof;
  console.log('ARMORED_PICK_DEMAND_BROWSER_OK',JSON.stringify({touch,version,...report}));
  assert.deepEqual(errors,[]);rows.push(proof);await page.close();
 }
}finally{await browser.close();}
