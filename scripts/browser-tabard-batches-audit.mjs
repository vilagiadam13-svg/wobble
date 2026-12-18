import assert from 'node:assert/strict';
import {chromium,devices} from 'playwright';
const urls=[new URL(process.env.BASELINE_AUDIT_URL||'http://127.0.0.1:4632'),new URL(process.env.AUDIT_URL||'http://127.0.0.1:4633')];
assert.ok(urls.every(u=>u.protocol==='http:'&&['127.0.0.1','localhost'].includes(u.hostname)&&!u.username&&!u.password));
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--disable-dev-shm-usage','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']});
const errors=[];
try{
 for(const touch of [false,true]){
  const pair=[];
  for(const [index,url] of urls.entries()){
   const page=await browser.newPage(touch?{...devices['iPhone 13'],deviceScaleFactor:1}:{viewport:{width:1280,height:840}});
   page.on('pageerror',e=>errors.push(String(e)));
   await page.addInitScript(()=>localStorage.setItem('wobble.lab.preferences.v1',JSON.stringify({arena:'grid',randomize:false,seed:42,'render-quality':'50',ffa:true})));
   await page.route('**/src/ragdoll-main.ts*',async route=>{
    const response=await route.fetch(),source=await response.text(),anchor='function controls()';
    assert.ok(source.includes(anchor));
    await route.fulfill({response,body:source.replace(anchor,'window.__audit={view,lab,clock,reset,match:()=>match}; '+anchor)});
   });
   await page.goto(new URL('/ragdoll.html?debug=1',url).href);
   await page.locator('#loading').waitFor({state:'hidden',timeout:45000});
   const data=await page.evaluate(async touch=>{
    const {view,lab,clock,reset,match}=window.__audit;
    const {footmanArmor}=await import('/src/footman-armor.ts');
    clock.advance=()=>0;reset(true);clock.setPaused(true);
    view.camera.position.set(touch?0:1.55,touch?13:9,touch?14:12);view.controls.target.set(0,.70,0);view.controls.update();
    const draw=()=>{
     lab.collapse();view.sync(lab,1,null);view.render(2000);
     const footmen=view.footmen,base=[...footmen.tabards.values()],group=footmen.root.children.filter(o=>o.isInstancedMesh&&o.visible&&o.name==='pristine-armor-short-tabard');
     const c=view.renderer.getContext(),w=c.drawingBufferWidth,h=c.drawingBufferHeight,pixels=new Uint8Array(w*h*4);
     c.readPixels(0,0,w,h,c.RGBA,c.UNSIGNED_BYTE,pixels);
     return {draws:view.renderer.info.render.calls,triangles:view.renderer.info.render.triangles,
      tabards:base.length,individual:base.filter(x=>x.visible).length,groups:group.map(g=>g.count).sort((a,b)=>a-b),
      pixels:pixels.toBase64(),w,h};
    };
    const empty=draw(),a=footmanArmor(lab),m=match();
    for(let i=0;i<16;i++){
     const x=(i%4-1.5)*2.12,z=(Math.floor(i/4)-1.5)*2.05,team=i%2?'blue':'red',yaw=.13*(i%4)-(team==='red'?.14:0),ram=i>=12;
     const k=lab.addDummyAt({x,y:0,z},yaw,42+i,team);
     if(k!==i)throw Error('real placement fixture failed');
     m.addFighter(k);
     if(!m.equipFootmanWeapons(k,ram)||!a.equip(k,ram))throw Error('real armor fixture failed');
    }
    const crowd=draw();view.setShadows(true);const shadow=draw();
    const armorBodies=lab.world.bodies.len(),armorColliders=lab.world.colliders.len();
    view.setShadows(false);
    for(let i=1;i<16;i++)lab.removeDummy(i);
    const single=draw();reset(true);const again=draw();
    return {empty,crowd,shadow,single,again,armorBodies,armorColliders,repairs:lab.integrityRepairs};
   },touch);
   const {crowd,shadow,single,again,empty}=data;
   assert.equal(crowd.tabards,16);assert.equal(single.tabards,1);assert.equal(single.individual,1);
   assert.deepEqual(single.groups,[]);assert.deepEqual(again,empty);assert.equal(data.repairs,0);
   assert.equal(crowd.individual,index?0:16);assert.deepEqual(crowd.groups,index?[8,8]:[]);
   pair.push(data);await page.close();
  }
  const [base,next]=pair;
  assert.notEqual(base.shadow.pixels,base.crowd.pixels,'baseline actually rendered shadows');
  assert.notEqual(next.shadow.pixels,next.crowd.pixels,'batch actually rendered shadows');
  assert.equal(base.crowd.draws-next.crowd.draws,14);
  assert.ok(base.shadow.draws-next.shadow.draws>=14);
  for(const k of ['crowd','shadow','single','again']){
   assert.equal(base[k].triangles,next[k].triangles);
   const raw=[base[k],next[k]].map(x=>Buffer.from(x.pixels,'base64'));
   assert.equal(raw[0].length,raw[1].length);
   let changed=0,large=0,max=0;
   for(let p=0;p<raw[0].length;p+=4){
    const d=Math.max(Math.abs(raw[0][p]-raw[1][p]),Math.abs(raw[0][p+1]-raw[1][p+1]),Math.abs(raw[0][p+2]-raw[1][p+2]));
    if(d)changed++;if(d>4)large++;max=Math.max(max,d);
   }
   assert.ok(large<=raw[0].length/4*.001,JSON.stringify({touch,k,large,changed,max}));
   console.log('TABARD_BATCH_BROWSER',JSON.stringify({touch,mode:k,draws:[base[k].draws,next[k].draws],triangles:next[k].triangles,changed,large,max,total:raw[0].length/4}));
  }
  assert.equal(base.armorBodies,next.armorBodies);assert.equal(base.armorColliders,next.armorColliders);
 }
 assert.deepEqual(errors,[]);
}finally{await browser.close();}
