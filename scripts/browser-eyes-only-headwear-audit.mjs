import assert from 'node:assert/strict';
import {chromium,devices} from 'playwright';
import {mkdir,writeFile} from 'node:fs/promises';
const url=new URL(process.env.AUDIT_URL||'http://127.0.0.1:4899');
assert.ok(url.protocol==='http:'&&['127.0.0.1','localhost'].includes(url.hostname));
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--disable-dev-shm-usage','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']});
const errors=[];
await mkdir('audit-results',{recursive:true});
try{
 for(const touch of [false,true]){
  const page=await browser.newPage(touch?{...devices['iPhone 13'],deviceScaleFactor:1}:{viewport:{width:1366,height:900}});
  page.on('pageerror',e=>errors.push(String(e)));
  const action=s=>touch?page.locator(s).tap():page.locator(s).click();
  await page.addInitScript(()=>localStorage.setItem('wobble.lab.preferences.v1',JSON.stringify({arena:'grid',randomize:false,seed:42,'render-quality':'100'})));
  await page.route('**/src/ragdoll-main.ts*',async route=>{
   const response=await route.fetch(),source=await response.text(),anchor='function controls()';
   assert.ok(source.includes(anchor));
   await route.fulfill({response,body:source.replace(anchor,'window.__audit={clock,lab,view,place}; '+anchor)});
  });
  await page.goto(new URL('/ragdoll.html?debug=1',url).href);
  await page.locator('#loading').waitFor({state:'hidden',timeout:45000});
  await page.evaluate(()=>window.__audit.clock.advance=()=>0);
  for(const [kind,x] of [['fist',-2.1],['powder',2.1]]){
   await action('#add-'+kind);
   await page.evaluate(x=>window.__audit.place({x,y:0,z:0},0),x);
  }
  await page.waitForFunction(()=>window.__audit.lab.dummyCount===2);
  await action('#mode-camera');
  const result=await page.evaluate(()=>{
   const {lab,view}=window.__audit;
   lab.collapse();view.sync(lab,1,null);
   const p=view.powderVisuals.units.get(1).root.getObjectByName('mount:head'),n=view.springWardrobe.root.children[0];
   const names=p.children.map(o=>o.name),skin=n.geometry.getAttribute('skinIndex'),skinWeight=n.geometry.getAttribute('skinWeight');
   const head=n.skeleton.bones.findIndex(b=>b.name==='jester-head');
   let headVertices=0;
   for(let j=0;j<skin.count;j++)if(skin.getX(j)===head&&skinWeight.getX(j)===1)headVertices++;
   const images=[];
   for(const [i,name] of ['jester','powder'].entries()){
    const f=lab.get('head',i).body.translation();
    for(const [angle,x,z] of [['front',.19,1.97],['quarter',1.17,1.55]]){
     view.camera.position.set(f.x+x,f.y+.20,f.z+z);view.controls.target.set(f.x,f.y-.12,f.z);
     view.controls.update();view.render(1100);
     images.push({name,angle,png:view.renderer.domElement.toDataURL(),draws:view.renderer.info.render.calls});
    }
   }
   return {names,headVertices,skin:n.isSkinnedMesh,images,bodies:lab.world.bodies.len(),colliders:lab.world.colliders.len(),eyes:view.eyeWhites.mesh.count};
  });
  assert.ok(result.skin&&result.eyes>=2&&result.headVertices>450);
  assert.ok(result.names.includes('mustache-left')&&result.names.includes('mustache-right'));
  assert.ok(result.names.every(n=>!/brow|mouth|smile/i.test(n)));
  for(const {png,name,angle,draws} of result.images){
   const image=Buffer.from(png.split(',')[1],'base64');
   assert.ok(image.length>4500&&draws>0);
   await writeFile('audit-results/eyes-only-'+(touch?'touch':'desktop')+'-'+name+'-'+angle+'.png',image);
  }
  console.log('EYES_ONLY_NATIVE_BROWSER',JSON.stringify({touch,...result,images:undefined}));
  await page.close();
 }
 assert.deepEqual(errors,[]);
}finally{await browser.close();}
