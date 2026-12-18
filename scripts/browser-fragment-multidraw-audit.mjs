import assert from 'node:assert/strict';
import {chromium,devices} from 'playwright';
const urls=[new URL(process.env.BASELINE_AUDIT_URL||'http://127.0.0.1:4689'),new URL(process.env.AUDIT_URL||'http://127.0.0.1:4690')];
assert.ok(urls.every(u=>u.protocol==='http:'&&['127.0.0.1','localhost'].includes(u.hostname)&&!u.username&&!u.password));
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--disable-dev-shm-usage','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']});
const errors=[];
try{
 for(const [touch,fallback] of [[false,false],[true,false],[false,true]]){
  const pair=[];
  for(const [rev,url] of urls.entries()){
   const page=await browser.newPage(touch?{...devices['iPhone 13'],deviceScaleFactor:1}:{viewport:{width:1366,height:900}});
   page.on('pageerror',e=>errors.push(String(e)));
   await page.addInitScript(()=>localStorage.setItem('wobble.lab.preferences.v1',JSON.stringify({arena:'grid',randomize:false,seed:42,ffa:true,'render-quality':'50','remove-corpses':false})));
   await page.route('**/src/ragdoll-main.ts*',async route=>{
    const response=await route.fetch(),source=await response.text(),anchor='function controls()';
    assert.ok(source.includes(anchor));
    await route.fulfill({response,body:source.replace(anchor,'window.__audit={clock,lab,step,view,grab,match:()=>match}; '+anchor)});
   });
   await page.goto(new URL('/ragdoll.html?debug=1',url).href);
   await page.locator('#loading').waitFor({state:'hidden',timeout:45000});
   await page.evaluate(()=>window.__audit.clock.advance=()=>0);
   await page.locator('#viewport canvas').scrollIntoViewIfNeeded();
   const proof=await page.evaluate(fallback=>{
    const {clock,lab,step,view,match}=window.__audit,m=match();
    if(fallback){const has=view.renderer.extensions.has.bind(view.renderer.extensions);view.renderer.extensions.has=name=>name==='WEBGL_multi_draw'?false:has(name);}
    const isFragment=p=>p.def.name==='Wood fragment'||p.def.name==='Barrel fragment';
    const stages=[];
    const b=lab.spawnProp('barrel',{x:0,y:.465,z:0}),c=lab.spawnProp('crate',{x:0,y:.42,z:2.6});
    const hammer=lab.spawnProp('block',{x:3,y:.40,z:0});
    for(let i=0;i<120;i++)clock.singleStep(step);
    const pose=b.body.translation(),target=c.body.translation();
    hammer.body.setTranslation({x:pose.x+(b.def.size.x+hammer.def.size.x)/2+.55,y:.40,z:pose.z},true);
    hammer.body.setRotation({x:0,y:0,z:0,w:1},true);hammer.body.setAngvel({x:0,y:0,z:0},true);hammer.body.setLinvel({x:-12,y:0,z:0},true);
    const falling=lab.spawnProp('block',{x:target.x,y:target.y+2.05,z:target.z});
    falling.body.setLinvel({x:0,y:-9,z:0},true);
    lab.world.propagateModifiedBodyPositionsToColliders();
    for(let i=0;i<75;i++){
     clock.singleStep(step);
     if(i%5===0)stages.push(JSON.stringify([lab.destruction.cratesBroken,lab.destruction.barrelsBroken,lab.props.filter(isFragment).map(p=>p.current)]));
    }
    const parts=lab.props.filter(isFragment);
    if(parts.length<8||!lab.destruction.cratesBroken||!lab.destruction.barrelsBroken)throw Error('real mixed scene did not fracture both shells');
    lab.collapse();view.sync(lab,1,null);view.clearImpacts();
    const r=view.renderer.domElement.getBoundingClientRect();
    let actual=null;
    const points=parts.flatMap(p=>p.current.p.y>-.4?[p.current.p]:[]);
    const radius=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
    const count=p=>points.filter(q=>radius(p,q)<4).length;
    const center=points.sort((a,b)=>count(b)-count(a))[0];
    const views=[];
    for(const [name,shadows,height] of [['normal',false,8.5],['near',false,5.6],['shadows',true,8.5],['normal-again',false,8.5]]){
     view.camera.position.set(center.x+3,center.y+height,center.z+5);
     view.controls.target.set(center.x,center.y,center.z);view.controls.update();view.camera.updateMatrixWorld(true);
     view.setShadows(shadows);view.lastFrame=1000;view.render(1000);
     const mesh=view.scene.getObjectByName('arena-fragment-multidraw');
     views.push({name,meshes:parts.filter(p=>view.propMeshes.get(p).visible).length,active:mesh?.visible??false,
      submitted:mesh?._multiDrawCount??0,draws:view.renderer.info.render.calls,tris:view.renderer.info.render.triangles,
      png:view.renderer.domElement.toDataURL()});
     if(name!=='normal-again')continue;
     for(const p of parts){
      const v=view.camera.position.clone().set(p.current.p.x,p.current.p.y,p.current.p.z).project(view.camera),x=Math.round(r.left+(v.x+1)*r.width/2),y=Math.round(r.top+(1-v.y)*r.height/2);
      if(x>r.left+5&&x<r.right-35&&y>r.top+5&&y<r.bottom-5&&view.pick(x,y)?.part===p){actual={x,y,part:p.def.name,unit:p.unit};break;}
     }
    }
    return {views,stages,actual,fragments:parts.length,hits:m.hits,repairs:lab.integrityRepairs,crates:lab.destruction.cratesBroken,barrels:lab.destruction.barrelsBroken};
   },fallback);
   assert.ok(proof.actual,'real fractured geometry still pickable');
   const {x,y}=proof.actual,s=await page.context().newCDPSession(page);
   if(touch)await s.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y,id:1}]});
   else{await page.mouse.move(x,y);await page.mouse.down();}
   const held=await page.evaluate(()=>{const p=window.__audit.grab.part;return p&&[p.unit,p.def.name];});
   assert.deepEqual(held,[proof.actual.unit,proof.actual.part]);
   if(touch)await s.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:x+23,y,id:1}]});
   else await page.mouse.move(x+23,y);
   const dragged=await page.evaluate(()=>{
    const {lab,step,grab}=window.__audit,p=grab.part,start=p.body.translation();
    for(let i=0;i<15;i++)step();const end=p.body.translation();
    return {start,end,repairs:lab.integrityRepairs};
   });
   assert.ok(Math.hypot(dragged.start.x-dragged.end.x,dragged.start.z-dragged.end.z)>.02);
   if(touch)await s.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});else await page.mouse.up();
   if(touch)await page.locator('#reset').tap();else await page.locator('#reset').click();
   const residual=await page.evaluate(()=>{
    const {view,lab}=window.__audit;view.sync(lab,1,null);view.render(performance.now());
    return {parts:lab.parts.length,packs:view.scene.children.filter(m=>m.name==='arena-fragment-multidraw').length};
   });
   assert.deepEqual(residual,{parts:0,packs:0});
   console.log('FRAGMENT_MULTIDRAW_BROWSER',JSON.stringify({touch,fallback,rev,...proof,stages:undefined,dragged,views:proof.views.map(({png,...r})=>r)}));
   pair.push({...proof,dragged});await page.close();
  }
  const [a,b]=pair;
  const readColors=await browser.newPage();
  const diff=(a,b)=>readColors.evaluate(async([a,b])=>{
   const read=async s=>{const frame=await createImageBitmap(await(await fetch(s)).blob());const canvas=document.createElement('canvas');canvas.width=frame.width;canvas.height=frame.height;const ctx=canvas.getContext('2d');ctx.drawImage(frame,0,0);return ctx.getImageData(0,0,canvas.width,canvas.height).data;};
   const [x,y]=await Promise.all([read(a),read(b)]);let changed=0,noticeable=0,max=0,error=0;
   for(let i=0;i<x.length;i+=4){
    const d=Math.max(Math.abs(x[i]-y[i]),Math.abs(x[i+1]-y[i+1]),Math.abs(x[i+2]-y[i+2]));
    if(d>0)changed++;if(d>7)noticeable++;max=Math.max(max,d);error+=d;
   }
   return {changed,noticeable,max,mean:error/(x.length/4),total:x.length/4};
  },[a,b]);
  assert.deepEqual(a.stages,b.stages);assert.deepEqual(a.actual,b.actual);assert.deepEqual(a.dragged,b.dragged);
  assert.equal(a.repairs,b.repairs);
  for(const [i,x] of a.views.entries()){
   const y=b.views[i];
   const pixels=x.png===y.png?{changed:0,noticeable:0,max:0,mean:0,total:1}:await diff(x.png,y.png);
   console.log('FRAGMENT_MULTIDRAW_PIXEL',JSON.stringify({touch,fallback,name:x.name,exact:!pixels.changed,pixels,triangles:[x.tris,y.tris],draws:[x.draws,y.draws]}));
   assert.ok(pixels.noticeable<pixels.total*.0015&&pixels.mean<.06,JSON.stringify(pixels));
   assert.equal(y.tris,x.tris);
   if(fallback||x.name==='shadows'){assert.equal(y.png,x.png);assert.equal(y.draws,x.draws);assert.equal(y.active,false);}
   else{assert.ok(y.active&&y.submitted>=2);assert.ok(x.draws>y.draws);}
  }
  await readColors.close();
 }
 assert.deepEqual(errors,[]);
}finally{await browser.close();}
