import assert from 'node:assert/strict';
import {chromium,devices} from 'playwright';
const urls=[new URL(process.env.BASELINE_AUDIT_URL||'http://127.0.0.1:4652'),new URL(process.env.AUDIT_URL||'http://127.0.0.1:4653')];
assert.ok(urls.every(u=>u.protocol==='http:'&&['127.0.0.1','localhost'].includes(u.hostname)&&!u.username&&!u.password));
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--disable-dev-shm-usage','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']});
const rows=[];
try{
 for(const touch of [false,true])for(const [version,url] of urls.entries()){
  const page=await browser.newPage(touch?{...devices['iPhone 13'],deviceScaleFactor:1}:{viewport:{width:1366,height:900}}),errors=[];
  page.on('pageerror',e=>errors.push(String(e)));
  await page.addInitScript(arena=>localStorage.setItem('wobble.lab.preferences.v1',JSON.stringify({arena,randomize:false,seed:42,'render-quality':'50',ffa:true})),touch?'timber':'grid');
  await page.route('**/src/ragdoll-main.ts*',async route=>{
   const response=await route.fetch(),source=await response.text(),anchor='function controls()';
   assert.ok(source.includes(anchor));
   await route.fulfill({response,body:source.replace(anchor,'window.__audit={view,lab,clock,step}; '+anchor)});
  });
  await page.goto(new URL('/ragdoll.html?debug=1',url).href);
  await page.locator('#loading').waitFor({state:'hidden',timeout:45000});
  if(touch)await page.locator('#crowd-trial').tap();else await page.locator('#crowd-trial').click();
  await page.waitForFunction(()=>window.__audit.lab.dummyCount===16);
  const proof=await page.evaluate(()=>{
   const {view,lab,clock,step}=window.__audit;
   clock.advance=()=>0;clock.setPaused(true);view.setShadows(false);view.clearImpacts();
   // Freeze only per-frame presentation time while comparing exact
   // visibility. Physics below still moves by its real fixed step.
   const render=()=>{view.lastFrame=200;view.render(200);};
   view.camera.position.set(1,7,14);view.controls.target.set(0,1,0);view.controls.update();view.camera.updateMatrixWorld(true);
   const count={whites:0,pupils:0};
   const passes=[[view.eyeWhites,'whites'],[view.eyePupils,'pupils']];
   for(const [object,k] of passes){
    const old=object.sync.bind(object);object.sync=(...args)=>{count[k]++;return old(...args);};
   }
   view.sync(lab,1,null);for(let warm=0;warm<16;warm++)render();const n0={...count};
   for(let i=0;i<30;i++)render();
   const frame=()=>({image:view.renderer.domElement.toDataURL(),draws:view.renderer.info.render.calls,tri:view.renderer.info.render.triangles,
    eyes:view.eyeWhites.mesh.count,pupils:view.eyePupils.root.children.reduce((n,m)=>n+m.count,0),tick:lab.simulationTick,repairs:lab.integrityRepairs});
   const rest=frame(),n1={...count};
   view.camera.position.x+=1.2;view.controls.update();render();
   const moved=frame(),n2={...count};
   clock.singleStep(step);view.sync(lab,1,null);render();
   const stepped=frame(),n3={...count};
   const diff=(a,b)=>[b.whites-a.whites,b.pupils-a.pupils];
   return {rest,moved,stepped,passes:{rest:diff(n0,n1),camera:diff(n1,n2),physics:diff(n2,n3)}};
  });
  assert.deepEqual(proof.passes,{rest:version?[0,0]:[30,30],camera:[1,1],physics:[1,1]});
  assert.ok(proof.rest.eyes>0&&proof.rest.pupils>0&&proof.rest.image!==proof.moved.image);
  assert.equal(proof.stepped.tick,proof.moved.tick+1);
  assert.equal(proof.stepped.repairs,0);
  if(version){const a=rows.at(-1);for(const k of ['rest','moved','stepped'])assert.deepEqual(proof[k],a[k],`matched ${k} rendered scene`);}
  assert.deepEqual(errors,[]);
  console.log('EYE_VISIBILITY_FRAME_BROWSER_OK',JSON.stringify({touch,version,passes:proof.passes,visible:proof.rest.eyes,pupils:proof.rest.pupils,draws:proof.rest.draws,repairs:proof.stepped.repairs}));
  rows.push(proof);await page.close();
 }
}finally{await browser.close();}
