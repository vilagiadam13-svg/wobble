import assert from 'node:assert/strict';
import {writeFile,mkdir} from 'node:fs/promises';
import {chromium} from 'playwright';
const base=new URL(process.env.AUDIT_URL||'http://127.0.0.1:4809');
assert.ok(base.protocol==='http:'&&['127.0.0.1','localhost'].includes(base.hostname));
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--disable-dev-shm-usage','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']});
const errors=[];
try {
 const page=await browser.newPage({viewport:{width:1180,height:840}});
 page.on('pageerror',e=>errors.push(String(e)));
 await page.addInitScript(()=>localStorage.setItem('wobble.lab.preferences.v1',JSON.stringify({arena:'grid',randomize:false,seed:42,ffa:true})));
 await page.route('**/src/ragdoll-main.ts*',async route=>{
  const response=await route.fetch(),source=await response.text(),anchor='function controls()';
  assert.ok(source.includes(anchor));
  await route.fulfill({response,body:source.replace(anchor,'window.__audit={view,lab,clock,step,match:()=>match}; '+anchor)});
 });
 await page.goto(new URL('/ragdoll.html',base).href);
 await page.locator('#loading').waitFor({state:'hidden',timeout:45000});
 const result=await page.evaluate(()=>{
  const {view,lab,clock,step,match}=window.__audit,p=match().powder;
  // Isolated close-up of the actual live state and flight batches, not
  // a pre-rendered jar. Use low gravity so the camera can see its top.
  clock.advance=()=>0;clock.setPaused(true);lab.setGravity(0);
  const toy=p.launch(-1,{x:0,y:1.55,z:0},{x:0,y:0,z:0});
  toy.body.setAngvel({x:0,y:0,z:0},true);
  const image={};
  for(let i=1;i<=toy.fuse;i++){
   step();
   const left=toy.fuse-i;
   if(![22,12,4,0].includes(left))continue;
   lab.collapse();view.sync(lab,1,null);
   const p=toy.current.p;
   view.camera.position.set(p.x+.66,p.y+.54,p.z+1.24);
   view.controls.target.set(p.x+.02,p.y+.10,p.z);
   view.controls.update();view.render(performance.now());
   image[left]=view.renderer.domElement.toDataURL();
  }
  return {image,n:toy.body.isValid(),repairs:lab.integrityRepairs};
 });
 assert.equal(result.n,false);assert.equal(result.repairs,0);assert.deepEqual(errors,[]);
 await mkdir('audit-results',{recursive:true});
 for(const [phase,img] of Object.entries(result.image))await writeFile('audit-results/powder-fuse-detail-'+phase+'.png',Buffer.from(img.split(',')[1],'base64'));
 console.log('POWDER_FUSE_DETAIL_OK',Object.keys(result.image));
}finally{await browser.close();}
