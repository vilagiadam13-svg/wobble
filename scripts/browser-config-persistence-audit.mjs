// Real local browser settings lifecycle. A reload persists preferences, not an active match.
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {readFile,mkdir,writeFile} from 'node:fs/promises';
const base=new URL(process.env.AUDIT_URL||'http://127.0.0.1:4173');
assert.ok(base.protocol==='http:'&&['127.0.0.1','localhost'].includes(base.hostname)&&!base.username&&!base.password,'local only');
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,headless:true,args:['--no-sandbox','--disable-dev-shm-usage','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']});
const key='wobble.lab.preferences.v1',ids=['arena','spawn-team','preset','randomize','seed','gravity','solver','active-balance','auto-recovery','muscle-strength','idle-motion','ffa','physical-damage','remove-corpses','colliders','anchors','shadows'];
const report=(tag,value)=>console.log(tag,JSON.stringify(value));
const expected={arena:'timber','spawn-team':'blue',preset:'side',randomize:false,seed:'314159',gravity:'7.25',solver:'7','active-balance':false,'auto-recovery':false,'muscle-strength':'1.35','idle-motion':false,ffa:false,'physical-damage':false,'remove-corpses':false,colliders:true,anchors:true,shadows:false,advanced:true,speed:.5};
const errors=[],consoleErrors=[];
try{
 const page=await browser.newPage({viewport:{width:1280,height:850},acceptDownloads:true});
 page.setDefaultTimeout(45000);
 page.on('pageerror',e=>errors.push(String(e)));page.on('console',m=>{if(m.type()==='error')consoleErrors.push(m.text());});
 await page.route('**/src/ragdoll-main.ts*',async route=>{
  const response=await route.fetch(),source=await response.text(),anchor='function controls()';
  assert.ok(source.includes(anchor));
  await route.fulfill({response,body:source.replace(anchor,'window.__audit={view,lab,clock}; '+anchor)});
 });
 const loaded=async()=>{await page.locator('#loading').waitFor({state:'hidden',timeout:45000});await page.waitForFunction(()=>!!window.__audit);};
 await page.goto(new URL('/ragdoll.html?debug=1',base).href,{waitUntil:'networkidle'});await loaded();
 const qualityAvailable=await page.locator('#render-quality').count()===1;
 if(qualityAvailable){assert.equal(await page.locator('#render-quality').inputValue(),'100','fresh profile remains native');ids.push('render-quality');expected['render-quality']='75';}
 // Use real controls for selectors, toggles, team and speed. Set range values
 // via the DOM input event (not private simulation setters).
 const check=async(id,value)=>page.locator('#'+id).setChecked(value);
 const range=async(id,value)=>{await page.locator('#'+id).evaluate((el,v)=>{el.value=String(v);el.dispatchEvent(new Event('input',{bubbles:true}));el.dispatchEvent(new Event('change',{bubbles:true}));},value);};
 await page.selectOption('#arena','timber');await page.locator('#team-blue').click();await page.selectOption('#preset','side');
 await page.locator('#advanced summary').click();await check('randomize',false);await page.locator('#seed').fill('314159');
 await range('gravity',7.25);await range('solver',7);await range('muscle-strength',1.35);
 for(const id of ['active-balance','auto-recovery','idle-motion','ffa','physical-damage','remove-corpses','shadows'])await check(id,false);
 for(const id of ['colliders','anchors'])await check(id,true);
 await page.locator('[data-speed=".5"]').click();if(qualityAvailable)await page.selectOption('#render-quality','75');await page.locator('#reset').click();
 async function snapshot(){
  return page.evaluate(({key,ids})=>{
   const {lab,clock,view}=window.__audit,w=lab.world,ui={};let bodies=0,colliders=0,joints=0;
   for(const id of ids){const e=document.getElementById(id);ui[id]=e.type==='checkbox'?e.checked:e.value;}
   ui.advanced=document.getElementById('advanced').open;ui.speed=Number(document.querySelector('[data-speed][aria-pressed=true]').dataset.speed);
   w.forEachRigidBody(()=>bodies++);w.forEachCollider(()=>colliders++);w.impulseJoints.forEach(()=>joints++);
   return {ui,stored:JSON.parse(localStorage.getItem(key)),runtime:{arena:lab.arena,seed:lab.sceneSeed,gravity:lab.gravity,worldGravity:w.gravity.y,solver:lab.iterations,worldSolver:w.numSolverIterations,speed:clock.speed,paused:clock.paused,debug:view.debug.visible,anchors:view.dots.visible,shadows:view.renderer.shadowMap.enabled,pixelRatio:view.renderer.getPixelRatio(),dpr:devicePixelRatio,coarse:matchMedia('(pointer:coarse)').matches,units:lab.dummyCount,bodies,colliders,joints,props:lab.props.length},teamBlue:document.getElementById('team-blue').getAttribute('aria-pressed'),goalDisabled:document.getElementById('mode-goal').disabled,status:document.getElementById('config-status').textContent};
  },{key,ids});
 }
 const verify=(label,s)=>{
  report('CONFIG_SNAPSHOT',{label,...s});
  assert.deepEqual(s.ui,expected,label+' UI');assert.deepEqual(s.stored,expected,label+' storage');
  const r=s.runtime;assert.equal(r.arena,'timber');assert.equal(r.seed,314159);assert.equal(r.gravity,7.25);assert.equal(r.worldGravity,-7.25);assert.equal(r.solver,7);assert.equal(r.worldSolver,7);assert.equal(r.speed,.5);assert.equal(r.paused,true);assert.equal(r.debug,true);assert.equal(r.anchors,true);assert.equal(r.shadows,false);assert.equal(r.pixelRatio,Math.min(r.dpr,r.coarse?1:1.5)*(qualityAvailable?.75:1));assert.equal(r.units,0);assert.equal(s.teamBlue,'true');assert.equal(s.goalDisabled,false);
 };
 // Wait for details toggle and preferences write, not a guessed sleep.
 await page.waitForFunction(({key,expected})=>{const s=JSON.parse(localStorage.getItem(key));return Object.entries(expected).every(([k,v])=>s?.[k]===v);},{key,expected});
 const initial=await snapshot();verify('configured',initial);
 await page.reload({waitUntil:'networkidle'});await loaded();const reloaded=await snapshot();verify('reload',reloaded);assert.deepEqual(reloaded.runtime,initial.runtime);
 const downloadPromise=page.waitForEvent('download');await page.locator('#export-config').click();const download=await downloadPromise;
 assert.equal(download.suggestedFilename(),'wobble-config.json');const file=await download.path();assert.ok(file);
 const exported=JSON.parse(await readFile(file,'utf8'));report('CONFIG_EXPORT',exported);assert.equal(exported.format,'wobble-config');assert.equal(exported.version,1);assert.deepEqual(exported.settings,expected);
 await mkdir('audit-results',{recursive:true});await writeFile('audit-results/config-export.json',JSON.stringify(exported,null,2));
 await page.selectOption('#arena','grid');await page.locator('#team-red').click();await range('gravity',2);await range('solver',3);await check('colliders',false);await page.locator('[data-speed="1"]').click();if(qualityAvailable)await page.selectOption('#render-quality','100');
 const changed=await snapshot();report('CONFIG_CHANGED',changed);assert.equal(changed.runtime.arena,'grid');assert.equal(changed.runtime.gravity,2);assert.equal(changed.runtime.solver,3);assert.equal(changed.runtime.speed,1);assert.equal(changed.runtime.debug,false);if(qualityAvailable){assert.equal(changed.ui['render-quality'],'100');assert.equal(changed.runtime.pixelRatio,Math.min(changed.runtime.dpr,changed.runtime.coarse?1:1.5));}
 await page.locator('#config-file').setInputFiles(file);
 await page.waitForFunction(()=>document.getElementById('config-status').textContent.includes('Imported and saved'));
 const imported=await snapshot();verify('import',imported);assert.deepEqual(imported.runtime,initial.runtime);
 for(const [name,content] of [['malformed.json','{broken'],['unsupported.json',JSON.stringify({format:'wobble-config',version:999,settings:{arena:'grid'}})],['empty.json',JSON.stringify({format:'wobble-config',version:1,settings:{unknown:true}})]]){
  await page.locator('#config-file').setInputFiles({name,mimeType:'application/json',buffer:Buffer.from(content)});
  // Wait for this specific asynchronous file handler, not a stale error from the previous file.
  const message=name==='unsupported.json'?'Unsupported Wobble config':name==='empty.json'?'Config contains no supported settings':null;
  await page.waitForFunction(message=>{const t=document.getElementById('config-status').textContent;return document.getElementById('config-file').value===''&&t.startsWith('Import failed:')&&(message===null||t.includes(message));},message);
  const failed=await snapshot();report('CONFIG_REJECTED',{name,status:failed.status});assert.deepEqual(failed.ui,imported.ui);assert.deepEqual(failed.stored,imported.stored);assert.deepEqual(failed.runtime,imported.runtime);
 }
 await page.locator('#config-file').setInputFiles(file);await page.waitForFunction(()=>document.getElementById('config-status').textContent.includes('Imported and saved'));
 await page.reload({waitUntil:'networkidle'});await loaded();const recovered=await snapshot();verify('recovered reload',recovered);assert.deepEqual(recovered.runtime,initial.runtime);
 assert.deepEqual(errors,[]);assert.deepEqual(consoleErrors,[]);report('CONFIG_PERSISTENCE_AUDIT_OK',{seed:314159,reloads:2,rejectedImports:3,errors,consoleErrors});
}finally{report('CONFIG_DIAGNOSTICS',{errors,consoleErrors});await browser.close();}
