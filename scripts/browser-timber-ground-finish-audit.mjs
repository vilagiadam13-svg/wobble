import assert from 'node:assert/strict';
import {chromium,devices} from 'playwright';
import {mkdir,writeFile} from 'node:fs/promises';

const urls=[new URL(process.env.BASELINE_AUDIT_URL||'http://127.0.0.1:4611'),new URL(process.env.AUDIT_URL||'http://127.0.0.1:4612')];
assert.ok(urls.every(u=>u.protocol==='http:'&&['127.0.0.1','localhost'].includes(u.hostname)&&!u.username&&!u.password));
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--disable-dev-shm-usage','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']});
const views=[
 {name:'grid',arena:'grid',at:[3,2.1,3],look:[0,0,0]},
 {name:'worn-path',arena:'timber',at:[2.9,1.9,1.1],look:[1.7,-.08,-3.5]},
 {name:'grass-verge',arena:'timber',at:[-3,1.65,5.2],look:[-1.6,.02,-.5]},
 {name:'bridge-approach',arena:'timber',at:[3.8,2.15,10.7],look:[2.1,0,13.7]},
 {name:'overview',arena:'timber',shadows:false,at:[8,14,16],look:[0,0,-1]},
];
await mkdir('audit-results',{recursive:true});
try {
 for(const [name,opts] of [['desktop',{viewport:{width:1280,height:840},deviceScaleFactor:1}],['touch',{...devices['iPhone 13'],deviceScaleFactor:1}]]){
  const pair=[];
  for(const [i,url] of urls.entries()){
   const page=await browser.newPage(opts),errors=[];
   page.on('pageerror',e=>errors.push(String(e)));
   await page.addInitScript(()=>localStorage.setItem('wobble.lab.preferences.v1',JSON.stringify({arena:'grid',randomize:false,seed:42})));
   page.on('console',m=>{if(/THREE\.WebGLProgram|VALIDATE_STATUS|shader error/i.test(m.text()))errors.push(m.text());});
   await page.route('**/src/ragdoll-main.ts*',async route=>{
    const response=await route.fetch(),source=await response.text(),anchor='function controls()';
    assert.ok(source.includes(anchor));
    await route.fulfill({response,body:source.replace(anchor,'window.__groundFinish={view,lab,clock}; '+anchor)});
   });
   await page.goto(new URL('/ragdoll.html?debug=1',url).href,{waitUntil:'domcontentloaded'});
   await page.locator('#loading').waitFor({state:'hidden',timeout:45000});
   await page.evaluate(()=>{window.__groundFinish.clock.advance=()=>0;document.querySelector('#randomize').checked=false;document.querySelector('#seed').value='42';});
   const shots=[];
   for(const v of views){
    if(await page.locator('#arena').inputValue()!==v.arena)await page.selectOption('#arena',v.arena);
    const shot=await page.evaluate(({arena,at,look,shadows})=>{
     const {view,lab,clock}=window.__groundFinish;
     clock.setPaused(true);lab.collapse();view.sync(lab,1,null);view.setShadows(shadows!==false);
     view.camera.position.set(...at);view.controls.target.set(...look);view.controls.update();
     for(let frame=0;frame<3;frame++)view.render(180);
     const {renderer}=view,r=renderer.info.render;
     const geometry=arena==='timber'?[view.referenceGround.children[0].geometry,view.terrainSurface.geometry]:[view.floor.geometry];
     return {png:renderer.domElement.toDataURL(),textures:renderer.info.memory.textures,
      state:{draws:r.calls,triangles:r.triangles,bodies:lab.world.bodies.len(),colliders:lab.world.colliders.len(),vertices:geometry.map(g=>g.attributes.position.count),indices:geometry.map(g=>g.index.count),heights:[[-7,-1],[0,8],[2.5,15]].map(([x,z])=>lab.groundHeight(x,z))}};
    },v);
    assert.ok(shot.png.length>10000);
    await writeFile(`audit-results/timber-ground-${name}-${v.name}-${i?'after':'before'}.png`,Buffer.from(shot.png.split(',')[1],'base64'));
    shots.push(shot);
   }
   assert.deepEqual(errors,[]);await page.close();pair.push(shots);
  }
  const compare=await browser.newPage();
  for(let i=0;i<views.length;i++){
   const [before,after]=pair.map(r=>r[i]),v=views[i];
   assert.deepEqual(after.state,before.state,`${name} ${v.name}: draw/geometry/physics unchanged`);
   assert.equal(after.textures-before.textures,v.arena==='grid'?0:1,`${name} ${v.name}: only one texture shared by both meshes`);
   const diff=await compare.evaluate(async ([a,b])=>{
    async function pixels(src){const img=new Image();img.src=src;await img.decode();const c=document.createElement('canvas');c.width=img.width;c.height=img.height;const ctx=c.getContext('2d',{willReadFrequently:true});ctx.drawImage(img,0,0);return ctx.getImageData(0,0,c.width,c.height).data;}
    const x=await pixels(a),y=await pixels(b);if(x.length!==y.length)throw Error('Different canvas size');
    let changed=0,strong=0,large=0,sum=0;
    for(let i=0;i<x.length;i+=4){const d=Math.max(Math.abs(x[i]-y[i]),Math.abs(x[i+1]-y[i+1]),Math.abs(x[i+2]-y[i+2]));if(d)changed++;if(d>3)strong++;if(d>25)large++;sum+=d;}
    return {changed,strong,large,mean:sum/(x.length/4),total:x.length/4};
   },[before.png,after.png]);
   if(v.arena==='grid')assert.equal(diff.changed,0,'Grid must be pixel identical');
   else{
    assert.ok(diff.strong>(v.name==='overview'?30:300),`${name} ${v.name}: detail must show`);
    assert.ok(diff.large<diff.total*.025,`${name} ${v.name}: detail must not overwhelm the scene`);
   }
   console.log('TIMBER_GROUND_FINISH',JSON.stringify({name,view:v.name,...diff,...after.state,textures:after.textures}));
  }
  await compare.close();
 }
}finally{await browser.close();}
