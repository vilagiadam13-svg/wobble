// Actual game instance colors, including same-frame rig replacement and unrelated prop churn.
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {mkdir,writeFile} from 'node:fs/promises';
const base=new URL(process.env.AUDIT_URL||'http://127.0.0.1:4173');
assert.ok(base.protocol==='http:'&&['127.0.0.1','localhost'].includes(base.hostname)&&!base.username&&!base.password);
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,headless:true,args:['--disable-dev-shm-usage','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']});
const report={runs:[]};await mkdir('audit-results',{recursive:true});
try{
 for(const legacy of [true,false]){
  const page=await browser.newPage({viewport:{width:1100,height:780},deviceScaleFactor:1}),errors=[];
  page.on('pageerror',e=>errors.push(String(e)));page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
  if(legacy)await page.route('**/src/ragdoll-view.ts*',async route=>{
   const response=await route.fetch();let source=await response.text();
   for(const [a,b] of [['this.lastParts !== lab.parts','this.lastParts !== lab.parts[0]'],['this.lastCount !== lab.parts.length','this.lastCount !== lab.parts.length + lab.props.length'],['this.lastParts = lab.parts;','this.lastParts = lab.parts[0] ?? null;'],['this.lastCount = lab.parts.length;','this.lastCount = lab.parts.length + lab.props.length;']]){
    assert.ok(source.includes(a),'served guard '+a);source=source.replace(a,b);
   }
   await route.fulfill({response,body:source});
  });
  await page.route('**/src/ragdoll-main.ts*',async route=>{
   const response=await route.fetch(),source=await response.text(),anchor='function controls()';assert.ok(source.includes(anchor));
   await route.fulfill({response,body:source.replace(anchor,'window.__colorAudit={view,lab,clock}; '+anchor)});
  });
  await page.goto(new URL('/ragdoll.html?debug=1',base).href,{waitUntil:'networkidle'});await page.locator('#loading').waitFor({state:'hidden',timeout:45000});
  await page.selectOption('#arena','grid');await page.locator('#reset').click();await page.waitForFunction(()=>window.__colorAudit.lab.arena==='grid'&&window.__colorAudit.clock.paused);
  const result=await page.evaluate(()=>{
   const {view,lab}=window.__colorAudit;
   const spawn=(x,team)=>{const id=lab.addDummyAt({x,y:lab.groundHeight(x,0),z:0},0,42,team);if(id===null)throw Error('spawn');return id;};
   const sync=()=>view.sync(lab,1,null);
   const versions=()=>Object.fromEntries(Object.entries(view.batches).map(([k,m])=>[k,m.instanceColor?.version??0]));
   const inspect=()=>{
    let count=0,mismatches=0;
    for(const [k,list] of Object.entries(view.lookup)){
     const m=view.batches[k];for(let i=0;i<list.length;i++){
      const p=list[i],color=view.partColor(lab,p,p===view.selected),a=m.instanceColor.array;
      count++;if(Math.abs(a[3*i]-color.r)>1e-6||Math.abs(a[3*i+1]-color.g)>1e-6||Math.abs(a[3*i+2]-color.b)>1e-6)mismatches++;
     }
    }
    return {count,mismatches,versions:versions()};
   };
   const first=spawn(-3,'red'),second=spawn(0,'red'),third=spawn(3,'blue');sync();const initial=inspect();
   const oldFirst=lab.parts[0],oldCount=lab.parts.length;
   if(!lab.removeDummy(second))throw Error('remove');const replaced=spawn(0,'blue');sync();const replacement=inspect();
   const sameFirst=oldFirst===lab.parts[0],sameCount=oldCount===lab.parts.length;
   // Force a normal selection transition so both modes start subsequent checks with correct colors.
   view.selected=lab.units[replaced].get('head');sync();const selection=inspect();
   view.selected=null;sync();const deselection=inspect();
   const prop=lab.spawnProp('block',{x:5,y:2,z:5});if(!prop)throw Error('prop spawn');sync();const propAdded=inspect();
   if(!lab.removeProp(prop)) {if(lab.props.includes(prop))throw Error('prop removal');}sync();const propRemoved=inspect();
   const steady=inspect();sync();const next=inspect();
   return {first,second,third,replaced,sameFirst,sameCount,initial,replacement,selection,deselection,propAdded,propRemoved,steady,next};
  });
  assert.deepEqual(errors,[]);assert.ok(result.sameFirst&&result.sameCount);assert.ok(result.initial.count>0);
  for(const k of ['initial','selection','deselection','propAdded','propRemoved','steady','next'])assert.equal(result[k].mismatches,0,k);
  if(legacy){
   assert.ok(result.replacement.mismatches>0,'old guard reproduces stale body colors');
   assert.notDeepEqual(result.propAdded.versions,result.deselection.versions,'old guard uploads on prop add');
  }else{
   assert.equal(result.replacement.mismatches,0,'same-count replacement recolors every batch');
   assert.deepEqual(result.propAdded.versions,result.deselection.versions,'no color upload on prop add');
   assert.deepEqual(result.propRemoved.versions,result.propAdded.versions,'no color upload on prop remove');
  }
  assert.deepEqual(result.next.versions,result.steady.versions,'steady frame has no extra color upload');
  await page.locator('#reset').click();await page.waitForFunction(()=>window.__colorAudit.lab.parts.length===0);await page.evaluate(()=>window.__colorAudit.view.sync(window.__colorAudit.lab,1,null));assert.deepEqual(errors,[]);
  report.runs.push({legacy,...result});console.log('INSTANCE_COLOR_LIFECYCLE',JSON.stringify(report.runs.at(-1)));await page.close();
 }
 console.log('INSTANCE_COLOR_LIFECYCLE_OK');
}finally{await writeFile('audit-results/instance-color-lifecycle.json',JSON.stringify(report,null,2)+'\n');await browser.close();}
