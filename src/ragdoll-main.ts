import {PerformanceSample} from './performance-sample.ts';
import {solvedSwordMotion} from './sword-motion-audio.ts';
import {planCrowdTrial,planDemoBattle,planFrostSkirmish,planRampartBattle,type CrowdTrialSize,type DemoPlacement} from './demo-battle.ts';
import {POWDER_FOLEY} from './powder-juggler.ts';
import {withCorpseStepGeometry} from './arena-navigation.ts';
import './style.css';import RAPIER from '@dimforge/rapier3d-compat';import {FixedClock} from './clock.ts';import {RagdollLab,MAX_DUMMIES,type Team,type DropPose,type V} from './ragdoll.ts';import type {ArenaId} from './arena-layout.ts';
import {WorldAudio} from './world-audio.ts';
import {ObjectAudio,profileForProp,modelAudioProfiles} from './object-audio.ts';
import {LOG_TRAP} from './arena-layout.ts';
import {AUDIO_PREFERENCE,AUDIO_VOLUME,AUDIO_AMBIENCE,WobbleAudio} from './wobble-audio.ts';
import {TimberAudioCover} from './timber-audio-cover.ts';
import {RagdollView} from './ragdoll-view.ts';import {MouseGrab,applySeed} from './grab.ts';
import {ActiveRagdollController,withControllerHeadPositions} from './active-ragdoll.ts';
import {BoxingMatch} from './boxing.ts';
import {footmanArmor} from './footman-armor.ts';
import {CONFIG_KEY,encodeConfig,decodeConfig,isBloodLevel,isRenderQuality,modePreferences,mergeModePreferences,parseStoredConfig,PLAYABLE_CONFIG_IDS,type SandboxConfig} from './sandbox-config.ts';
import {CATALOG,entry,capacity,isFighter,isProp,evaluatePlacement,placementPosition,type CatalogKind} from './sandbox-catalog.ts';
const el=<T extends HTMLElement=HTMLElement>(id:string)=>{const e=document.getElementById(id);if(!e)throw new Error('Missing '+id);return e as T;};const btn=(id:string)=>el<HTMLButtonElement>(id),inp=(id:string)=>el<HTMLInputElement>(id);const set=(id:string,s:string)=>{const label=el(id);if(label.textContent!==s)label.textContent=s;};
const pageOptions=new URLSearchParams(location.search),debugMode=pageOptions.get('debug')==='1';
const frostPrototype=debugMode&&pageOptions.get('prototype')==='frost';
if(frostPrototype){
 el<HTMLButtonElement>('add-frost-bowman').hidden=false;el<HTMLButtonElement>('frost-skirmish').hidden=false;
 const credits=document.createElement('a');credits.href=new URL('frost-audio-credits.txt',location.href).href;
 credits.textContent='Frost audio credits';credits.target='_blank';credits.rel='noopener';
 document.querySelector('footer')?.append(credits);
}
document.body.classList.toggle('playable',!debugMode);
if(!debugMode){el('play-status').append(el('status'));document.querySelectorAll<HTMLElement>('[data-debug-only]').forEach(e=>e.inert=true);}else{document.querySelectorAll<HTMLElement>('.play-only').forEach(e=>e.inert=true);document.title='Wobble Warfare - Ragdoll Lab';}
const touchInput=()=>matchMedia('(pointer:coarse)').matches;
if(!debugMode){set('place-cancel','Cancel');if(touchInput()){set('place-left','Rotate left');set('place-right','Rotate right');set('place-confirm','Place');}}
let failed=false;function fail(e:unknown){failed=true;console.error(e);set('status','Error');el('loading').hidden=false;el('loading').textContent=String(e);document.querySelectorAll<HTMLButtonElement|HTMLInputElement|HTMLSelectElement>('button,input,select').forEach(e=>e.disabled=true);}
const sample=(a:number[],n:number)=>{a.push(n);if(a.length>90)a.shift();};const mean=(a:number[])=>a.length?a.reduce((s,n)=>s+n,0)/a.length:0;
async function boot(){await RAPIER.init();const lab=new RagdollLab(),clock=new FixedClock(),grab=new MouseGrab();clock.setPaused(true);let seed=42,spawnSerial=0,dirty=true,last:number|null=null,lastMetrics=0;const frames:number[]=[],costs:number[]=[],aiCosts:number[]=[],contactCosts:number[]=[],worldCosts:number[]=[],postCosts:number[]=[],syncCosts:number[]=[],renderCosts:number[]=[];let perfSample:PerformanceSample|null=null,perfSetup='',perfStartLiving=0,perfStartTick=0,perfViewMoved=false,deviceTrialLoaded=false;const controllers:ActiveRagdollController[]=[];const preset=el<HTMLSelectElement>('preset'),speeds=Array.from(document.querySelectorAll<HTMLButtonElement>('[data-speed]'));
 // These inputs are never replaced. Read their current values once at the
 // beginning of a fixed step so every controller sees the same settings.
 const balanceInput=inp('active-balance'),recoveryInput=inp('auto-recovery'),strengthInput=inp('muscle-strength'),
  idleInput=inp('idle-motion'),fightInput=inp('ffa'),damageInput=inp('physical-damage'),corpsesInput=inp('remove-corpses');
 const savedKey=CONFIG_KEY;
 const ids=['arena','spawn-team','preset','randomize','seed','gravity','solver','active-balance','auto-recovery','muscle-strength','idle-motion','ffa','physical-damage','remove-corpses','colliders','anchors','shadows','render-quality','blood-level'];
 const preferences=()=>{const p:Record<string,string|boolean|number>={speed:clock.speed,advanced:el<HTMLDetailsElement>('advanced').open};for(const id of ids){const x=inp(id);p[id]=x.type==='checkbox'?x.checked:x.value;}return p;};
 function storageStatus(message:string,warning=false){set('config-status',message);const p=el('play-storage-warning');p.hidden=!warning;p.textContent=warning?message:'';}
 function save(){try{const current=preferences(),previous=debugMode?{}:parseStoredConfig(localStorage.getItem(savedKey)).settings;localStorage.setItem(savedKey,JSON.stringify(mergeModePreferences(previous,current,debugMode)));storageStatus('✓ Settings saved locally');}catch{storageStatus('Settings storage unavailable',true);}}
 function applyConfig(input:SandboxConfig){const p=modePreferences(input,debugMode);for(const id of ids){const x=inp(id),v=p[id];if(x.type==='checkbox'&&typeof v==='boolean')x.checked=v;else if(typeof v==='string')x.value=v;}if(typeof p.speed==='number'&&[.25,.5,1].includes(p.speed))clock.setSpeed(p.speed);if(typeof p.advanced==='boolean')el<HTMLDetailsElement>('advanced').open=p.advanced;}
 function restore(){try{const stored=parseStoredConfig(localStorage.getItem(savedKey));applyConfig(stored.settings);if(stored.recovered)storageStatus('Saved settings invalid · change a setting to repair',true);}catch{storageStatus('Settings storage unavailable',true);}}
 restore();
 const audio=new WobbleAudio(),worldAudio=new WorldAudio(),objectAudio=new ObjectAudio(),audioButton=btn('audio-toggle'),volumeControl=inp('audio-volume'),ambienceControl=inp('audio-ambience');
 let wantSound=false,unlocking=false,soundGesture=0;
 try{wantSound=localStorage.getItem(AUDIO_PREFERENCE)==='on';const level=localStorage.getItem(AUDIO_VOLUME);if(level!==null&&Number.isFinite(Number(level)))volumeControl.value=level;const environment=localStorage.getItem(AUDIO_AMBIENCE);if(environment!==null&&Number.isFinite(Number(environment)))ambienceControl.value=environment;}catch{}
 const updateVolume=()=>{audio.setVolume(Number(volumeControl.value)/100);set('audio-volume-value',volumeControl.value+'%');};
 const updateAmbience=()=>{audio.setAmbience(Number(ambienceControl.value)/100);set('audio-ambience-value',ambienceControl.value+'%');};
 updateAmbience();ambienceControl.addEventListener('input',()=>{updateAmbience();try{localStorage.setItem(AUDIO_AMBIENCE,ambienceControl.value);}catch{}});
 updateVolume();volumeControl.addEventListener('input',()=>{updateVolume();try{localStorage.setItem(AUDIO_VOLUME,volumeControl.value);}catch{}});

 const updateSoundButton=()=>{audioButton.textContent=audio.requested?'Mute sound':wantSound?'Resume sound':'Enable sound';audioButton.setAttribute('aria-pressed',String(audio.requested));};
 const rememberSound=(on:boolean)=>{wantSound=on;try{localStorage.setItem(AUDIO_PREFERENCE,on?'on':'off');}catch{}updateSoundButton();};
 const enableSound=async()=>{
  if(unlocking)return;
  const gesture=++soundGesture;unlocking=true;set('audio-toggle','Cancel sound loading');
  try{
   const ready=await audio.enable(frostPrototype);
   if(gesture!==soundGesture)return;
   if(ready)rememberSound(true);else set('audio-toggle','Sound unavailable');
  }finally{if(gesture===soundGesture)unlocking=false;}
 };
 audioButton.addEventListener('click',()=>{
  if(unlocking||audio.requested){
   ++soundGesture;unlocking=false;audio.mute();objectAudio.suspendEquipmentFoley();rememberSound(false);
  }else void enableSound();
 });
 const savedAudioGesture=(e:Event)=>{if(e.isTrusted&&wantSound&&!audio.active&&!(e.target instanceof Node&&audioButton.contains(e.target)))void enableSound();};
 document.addEventListener('pointerup',savedAudioGesture,true);document.addEventListener('keydown',savedAudioGesture,true);updateSoundButton();
 const springFireButton=btn('touch-spring-fire'),detachButton=btn('touch-gear-detach'),springTouchMedia=matchMedia('(pointer:coarse)');
 const rotateLeft=btn('touch-prop-left'),rotateRight=btn('touch-prop-right'),rotateButtons=[rotateLeft,rotateRight];
 let detachedDuringGrab:RagdollLab['parts'][number]['body']|null=null;
 function heldSpring(){
  const p=grab.part;if(!p)return null;
  const w=lab.fists.get(p.unit);
  return w&&(p.body===w.body||p.body===w.glove||p===w.hand)?w:null;
 }
 function heldDetachable(){
  const p=grab.part;if(!p)return null;
  const bat=lab.weapons.get(p.unit),fist=lab.fists.get(p.unit),kit=lab.footmanWeapons.get(p.unit);
  if(bat?.joint&&p.body===bat.body)return {item:bat,name:'Thunder Bat'};
  if(fist?.joint&&(p.body===fist.body||p.body===fist.glove))return {item:fist,name:'Spring Fist'};
  const item=kit?(p.body===kit.sword.body?kit.sword:p.body===kit.shield.body?kit.shield:null):null;
  return item?.joint?{item,name:'Footman '+item.kind}:null;
 }
 function gearTouchControls(){
  // No layout or style work in the desktop frame loop.
  if(springFireButton.hidden&&detachButton.hidden&&rotateLeft.hidden&&!springTouchMedia.matches)return;
  const p=grab.part,rotatable=springTouchMedia.matches&&!!p&&(p.unit<0||!p.rig);
  for(const button of rotateButtons){
   if(button.hidden!==!rotatable)button.hidden=!rotatable;
   if(button.disabled!==!rotatable)button.disabled=!rotatable;
  }
  const w=springTouchMedia.matches?heldSpring():null,visible=!!w;
  const ready=w?.isReadyAt()??false;
  const detachable=springTouchMedia.matches&&!!heldDetachable();
  if(detachButton.hidden!==!detachable)detachButton.hidden=!detachable;
  if(detachButton.disabled!==!detachable)detachButton.disabled=!detachable;
  if(springFireButton.hidden!==!visible)springFireButton.hidden=!visible;
  if(springFireButton.disabled!==!ready)springFireButton.disabled=!ready;
  const label=ready?'Fire spring':'Recharging';
  if(w&&springFireButton.textContent!==label)springFireButton.textContent=label;
 }
 function activateHeldSpring(){
  const w=heldSpring();if(!w)return;
  set('last-hit',w.fire(w.axis,true)?'Spring Fist fired':'Spring Fist recharging');
  gearTouchControls();
 }
 // Fire on press, like keyboard F. Only starting a second touch on
 // this control fires; dragging onto it or releasing the grip cannot.
 function detachHeldGear(){
  const held=heldDetachable();if(!held)return;
  detachedDuringGrab=grab.part?.body??null;held.item.drop();set('last-hit',held.name+' detached');gearTouchControls();
  const p=grab.part;if(p&&looseFootmanItem(p))set('touch-hint','Let go, then grab the gear again to return it.');
 }
 const touchAction=(button:HTMLButtonElement,action:()=>void)=>{
  button.addEventListener('pointerdown',e=>{
   if(e.pointerType!=='touch'||button.disabled||button.hidden)return;
   e.preventDefault();action();
  });
  button.addEventListener('click',e=>{if(e.detail===0&&!button.disabled&&!button.hidden)action();});
 };
 touchAction(springFireButton,activateHeldSpring);touchAction(detachButton,detachHeldGear);
 touchAction(rotateLeft,()=>view.rotateHeldOnScreen(-Math.PI/12));touchAction(rotateRight,()=>view.rotateHeldOnScreen(Math.PI/12));
 let match:BoxingMatch|null=null,goal:V|null=null,mode:'grab'|'camera'|'goal'|'place'='grab',selectedKind:CatalogKind|null=null;
 function looseFootmanItem(part:RagdollLab['parts'][number]){
  const kit=lab.footmanWeapons.get(part.unit);
  if(!kit||kit.ram)return null;
  const item=part.body===kit.sword.body?kit.sword:part.body===kit.shield.body?kit.shield:null;
  return item?.available&&!item.joint?item:null;
 }
 function endGrab(intentional:boolean){
  const part=grab.part,point=part?.body.isValid()?part.body.translation():null;
  const batItem=part&&lab.weapons.get(part.unit),springItem=part&&lab.fists.get(part.unit);
  const looseBat=!!batItem&&batItem.body===part?.body&&!batItem.joint;
  const looseSpring=!!springItem&&(springItem.body===part?.body||springItem.glove===part?.body)&&!springItem.joint;
  const detached=part?.body===detachedDuringGrab;
  const footmanItem=part&&looseFootmanItem(part);
  grab.release();gearTouchControls();detachedDuringGrab=null;updateArenaActions();
  if(footmanItem)set('touch-hint',interactionHint(mode));
  const mayReturn=intentional&&part&&!detached&&balanceInput.checked;
  const returned=mayReturn&&part.def.name==='Loose Bow'&&match?.returnReleasedBow(part,controllers);
  const bat=mayReturn&&part.def.name==='Thunder Bat'&&match?.returnReleasedThunder(part,controllers);
  const spring=mayReturn&&(part.def.name==='Spring Fist'||part.def.name==='Spring Fist glove')&&match?.returnReleasedSpring(part,controllers);
  const footman=mayReturn&&match?.returnReleasedFootman(part,controllers);
  if(audio.active){
   if(footman)objectAudio.acceptedLooseHandoff(footman.body,lab.simulationTick);
   if(bat&&batItem)objectAudio.acceptedLooseHandoff(batItem.body,lab.simulationTick);
   if(spring&&springItem)objectAudio.acceptedLooseHandoff(springItem.body,lab.simulationTick);
  }
  // A real user release is distinct from the eventual object land/drop
  // and from the recorded mounted pickup. Cancelled pointers stay quiet.
  if(intentional&&part&&point){
   if(returned)audio.prop('grip',point,.19,part.body.handle);
   else if(part.unit<0||!detached&&!bat&&!spring&&(looseBat||looseSpring))audio.prop('release',point,.12,part.body.handle);
  }
  dirty=true;
  set('last-hit',returned?'Bowman got his bow back.':bat==='mounted'?'Wobbler took the Thunder Bat.':bat==='taking'?'Wobbler is taking the Thunder Bat.':spring?'Wobbler took the Spring Fist.':footman?'Footman got his '+footman.kind+' back.':'Released.');
 }
 function updateTrapControl(){
  const visible=lab.arena==='timber',wrap=el('trap-control'),button=btn('release-log-trap');
  if(wrap.hidden!==!visible)wrap.hidden=!visible;
  const disabled=!visible||mode==='place'||!!grab.part||lab.destruction.logsReleased;
  if(button.disabled!==disabled)button.disabled=disabled;
  set('log-trap-status',visible&&lab.destruction.logsReleased?'Released. Reset the arena to rearm.':'');
 }
 function releaseLogTrap(){
  if(lab.arena!=='timber'||mode==='place'||grab.part||!lab.destruction.releaseLogs(lab))return false;
  audio.prop('rope',LOG_TRAP.p,.82);
  if(clock.paused){clock.setPaused(false);lab.collapse();}
  dirty=true;controls();set('last-hit','Log lashings snapped!');return true;
 }
 const view=new RagdollView(el('viewport'),{releaseTrap:releaseLogTrap,place:(p,yaw)=>place(p,yaw),cancelPlacement:()=>{const tile=selectedKind&&btn(entry(selectedKind).button);setMode('grab');(tile&&!tile.disabled?tile:btn('mode-grab')).focus({preventScroll:true});},placementHint:reason=>{const needsAim=reason==='Move cursor over arena',message=selectedKind?(needsAim&&!touchInput()?'Aim with arrow keys or the pointer':reason??(debugMode?'Ready · F / tap terrain':touchInput()?'Ready · tap terrain':'Ready · F to place')):'Choose an entity';if(el('placement-status').textContent!==message)set('placement-status',message);el('placement-status').classList.toggle('blocked',!!reason&&!needsAim);},begin:h=>{detachedDuringGrab=null;grab.begin(h.part,h.point,lab.arena);gearTouchControls();updateArenaActions();const gear=looseFootmanItem(h.part);if(gear)set('touch-hint',gear.kind==='sword'?'Align and release at the Footman’s right hand.':'Align and release at the Footman’s left hand.');if(h.part.unit<0||/weapon|sword|shield|bat|fist|debris/i.test(h.label))audio.prop('grip',h.point,.18);if(clock.paused){clock.setPaused(false);lab.collapse();controls();}dirty=true;set('last-hit','Holding '+h.label);return true;},move:(p,n)=>grab.move(p,n),end:endGrab,rotate:(axis,angle)=>grab.rotateHeld(axis,angle),activate:activateHeldSpring,detach:detachHeldGear,goal:p=>{goal={x:p.x,y:p.y,z:p.z};view.setGoal(goal);setMode('grab');if(clock.paused){clock.setPaused(false);lab.collapse();}controls();}});
 const perfEye=view.camera.position.clone(),perfTarget=view.controls.target.clone();
 const soundCover=new TimberAudioCover();audio.setCoverProbe((ear,point)=>soundCover.query(lab,ear,point));
 const soundNear=(point:V,range:number)=>audio.nearby(point,range);
 const visualWetNear=(point:V,range:number)=>view.camera.position.distanceToSquared(point)<Math.min(26,range)**2;
 function applyRenderQuality(){const q=inp('render-quality').value;if(isRenderQuality(q))view.setRenderQuality(q);}
 function applyBloodLevel(){const level=inp('blood-level').value;if(isBloodLevel(level))view.setBloodLevel(level);}
 function setMode(m:'grab'|'camera'|'goal'|'place'){mode=m;view.setMode(m);if(m!=='place'){selectedKind=null;for(const e of CATALOG){btn(e.button).classList.remove('selected');btn(e.button).setAttribute('aria-pressed','false');btn(e.button).removeAttribute('aria-describedby');}set('catalog-detail','');el('catalog-detail').hidden=true;set('placement-status','Choose an entity');set('catalog-selection','None selected');el('placement-status').classList.remove('blocked');el('placement-tools').hidden=true;}for(const id of ['grab','camera','goal']){const b=btn('mode-'+id);b.classList.toggle('selected',id===mode);b.setAttribute('aria-pressed',String(id===mode));}set('touch-hint',interactionHint(m));updateArenaActions();}
 function interactionHint(m:typeof mode){return !debugMode&&touchInput()?(m==='place'?'Tap terrain to place · Swipe to orbit · Pinch to zoom':m==='camera'?'Swipe to orbit · Two fingers pan or zoom':m==='goal'?'Tap the ground to place a goal':'Drag a Wobbler or weapon · Pinch to zoom'):(m==='place'?'Arrows: aim · F: place · Q/E: rotate · drag: orbit':m==='goal'?'Tap the ground to place a goal':m==='camera'?'Drag: orbit · RMB: look · MMB: pan · WASD: move · wheel/pinch: zoom':'Drag body / weapon · RMB: look · MMB: pan · WASD: move · F fire · G detach');}
 function selectedTeam():Team{return inp('spawn-team').value==='blue'?'blue':'red';}
 function teamControls(){for(const team of ['red','blue'] as const){const b=btn('team-'+team),selected=selectedTeam()===team;b.classList.toggle('selected',selected);b.setAttribute('aria-pressed',String(selected));}const c=match?.teamCounts;set('red-count',String(c?.red??0));set('blue-count',String(c?.blue??0));}
 function updateArenaActions(){updateTrapControl();const b=btn('frame-fighters'),disabled=mode==='place'||!!grab.part||!match?.living;if(b.disabled!==disabled)b.disabled=disabled;}
 function controls(){teamControls();updateArenaActions();set('pause',clock.paused?'▶ Run':'Ⅱ Pause');btn('step').disabled=!clock.paused;set('status',clock.paused?'Paused':'Running');for(const b of speeds){const active=Number(b.dataset.speed)===clock.speed;b.classList.toggle('selected',active);b.setAttribute('aria-pressed',String(active));}for(const e of CATALOG)btn(e.button).disabled=!match||!capacity(lab,e.kind);btn('quick-battle').disabled=debugMode||!match||lab.dummyCount!==0;btn('crowd-trial').disabled=btn('performance-trial').disabled=!debugMode||!match||lab.dummyCount!==0;btn('frost-skirmish').disabled=!frostPrototype||!match||lab.dummyCount!==0;btn('rampart-battle').hidden=!frostPrototype||lab.arena!=='timber';btn('rampart-battle').disabled=btn('rampart-battle').hidden||!match||lab.dummyCount!==0||lab.destruction.logsReleased;btn('mode-goal').disabled=inp('ffa').checked;btn('clear-goal').disabled=inp('ffa').checked;}
 function metrics(){teamControls();updateArenaActions();set('fight-status',match?(!inp('ffa').checked?'Sandbox · '+match.physicalHits+' collision hits · '+match.eliminations+' KO':match.living===0&&match.eliminations>0?'No survivors · '+match.eliminations+' KO':match.winningTeam&&match.eliminations>0?match.winningTeam.toUpperCase()+' wins · '+match.living+' survivors':match.teamCounts.red===0||match.teamCounts.blue===0?'Add the opposing team · '+match.eliminations+' KO':match.living+' alive · '+match.eliminations+' KO · '+match.hits+' hits · '+match.heavyHits+' heavy · '+match.blocks+' blocks'+(match.electricHits?' · '+match.electricHits+' ⚡':'')):'Sandbox');const fps=mean(frames)?(1000/mean(frames)).toFixed(0):'—';set('play-fps',fps);set('dummy-count',lab.dummyCount+' / '+MAX_DUMMIES+' dummies · '+lab.limpUnits.size+' down · '+lab.props.length+' props');
  // The normal play page never displays the inspector. Stay out of the
  // physics body diagnostics and hidden telemetry DOM in that mode.
  if(!debugMode)return;
  set('fps',fps);set('balance-state',controllers.some(c=>c?.walking)?'Walking':controllers[0]?.label??'—');set('balance-tilt',controllers[0]?'Body tilt: '+controllers[0].tiltDegrees.toFixed(0)+'°':'Body tilt: —');set('physics',costs.length?mean(costs).toFixed(2):'—');set('ai-cost',aiCosts.length?mean(aiCosts).toFixed(2):'—');set('contact-cost',contactCosts.length?mean(contactCosts).toFixed(2):'—');set('world-cost',worldCosts.length?mean(worldCosts).toFixed(2):'—');set('post-cost',postCosts.length?mean(postCosts).toFixed(2):'—');set('sync-cost',syncCosts.length?mean(syncCosts).toFixed(2):'—');set('render-cost',renderCosts.length?mean(renderCosts).toFixed(2):'—');set('bodies',String(lab.parts.length+lab.props.length+lab.weapons.size+lab.fists.size*2+[...lab.footmanWeapons.values()].reduce((n,w)=>n+Number(w.sword.available)+Number(w.shield.available),0)+footmanArmor(lab).debris.length));set('joints',String(lab.joints.length+[...lab.weapons.values()].filter(w=>w.joint).length+lab.fists.size+[...lab.fists.values()].filter(w=>w.joint).length+[...lab.footmanWeapons.values()].reduce((n,w)=>n+Number(!!w.sword.joint)+Number(!!w.shield.joint),0)));set('awake',lab.parts.filter(p=>!p.body.isSleeping()).length+' awake');set('arena-status',lab.arena==='timber'?'Crates broken: '+lab.destruction.cratesBroken+' · Barrels: '+lab.destruction.barrelsBroken+' · Logs: '+(lab.destruction.logsReleased?'released':'lashed'):'Flat physics test arena');set('gap',(lab.currentGap*1000).toFixed(1)+' mm');set('peak','Peak '+(lab.peakGap*1000).toFixed(1)+' mm');set('simtime',clock.seconds.toFixed(2)+' s');set('ticks',clock.ticks+' ticks · '+clock.droppedSeconds.toFixed(3)+' s lost');}
 // Debris may expire or be evicted by the armor manager while grabbed.
 // Release the UI pointer without dereferencing any removed Rapier body.
 function releaseMissingArmorGrab(){const held=grab.part;if(held&&!held.body.isValid()){view.release();return;}if(held?.def.name!=='Armor debris')return;const manager=footmanArmor(lab);manager.has(0);if(!manager.debris.some(d=>d.body===held.body))view.release();}
 function step(){
  const tickStart=performance.now();releaseMissingArmorGrab();grab.step();
  const ai=fightInput.checked,active=balanceInput.checked,recoveryEnabled=recoveryInput.checked,idle=idleInput.checked,
   strength=Number(strengthInput.value),physical=damageInput.checked,removeCorpses=corpsesInput.checked;
  const held=grab.part,heldBat=held?lab.weapons.get(held.unit):null,heldFist=held?lab.fists.get(held.unit):null;
  const footman=held?lab.footmanWeapons.get(held.unit):null,heldFootman=held&&footman?(held.body===footman.sword.body?footman.sword:held.body===footman.shield.body?footman.shield:null):null;
  const isObject=!!held&&(held.body===heldBat?.body||held.body===heldFist?.body||held.body===heldFist?.glove||!!heldFootman||held.def.name==='Armor debris');
  const heldPart=isObject?(heldFootman?.joint?heldFootman.hand:heldBat?.joint?heldBat.hand:heldFist?.joint?heldFist.hand:null):held;
  const aiStart=performance.now();
  const commands=()=>{
   if(ai&&active){match?.preparePickups(held);match?.prepareRoam(idle,held);}
   withCorpseStepGeometry(lab,()=>withControllerHeadPositions(lab,()=>{
    for(const c of controllers)if(c)c.step({combatFootSupport:ai&&match?.usePlainTimberContacts(c.unit),enabled:active&&(!match||match.alive(c.unit)),recoveryEnabled,strength:strength*(match?.power(c.unit)??1),walkPace:match?.bows.walkPace(c.unit),grabbed:heldPart?.unit===c.unit,grabbedPart:heldPart?.unit===c.unit?heldPart:null,idle,combatTarget:ai?(match?.pickupTarget(c.unit)??match?.target(c.unit,true)):null,pickup:ai?match?.pickupReach(c.unit):null,brawlPose:ai?match?.stance(c.unit):null,defensiveLean:ai?match?.lean(c.unit):null,manualGoal:!ai&&goal!==null,goal:ai&&match?match.goal(c.unit):goal?{x:goal.x+(c.unit&&goal.y<.45?((c.unit%2?1:-1)*Math.ceil(c.unit/2)*.65):0),y:goal.y,z:goal.z}:null});
   }));
   if(match?.advanceManualBatHandoffs(controllers,held,active,strength))set('last-hit','Wobbler took the Thunder Bat.');
   if(ai&&active)match?.beforeStep(controllers,strength,heldPart?.unit??null);else match?.manualStep();
  };
  if(match&&ai)match.withOpponentPosePhase(commands);else commands();
  sample(aiCosts,performance.now()-aiStart);
  const contactStart=performance.now();match?.capturePhysics(physical);sample(contactCosts,performance.now()-contactStart);
  const worldStart=performance.now(),timber=lab.arena==='timber',sound=audio.active;
  const nearby=sound?soundNear:visualWetNear;
  if(sound)objectAudio.capture(lab,nearby);
  else if(timber)objectAudio.beginWaterVisualOnly(lab,nearby);
  if(timber&&match){
   for(const {part} of match.bows.drops.loose)objectAudio.captureWaterOnly(lab,part.body,part.colliders??[part.collider],nearby);
   for(const t of match.powder.toys)objectAudio.captureWaterOnly(lab,t.body,[t.collider],nearby);
  }
  // The solvers have not run. The intervening audio, motor impulses and
  // velocity-clamp passes do not move colliders. Share only exact poses,
  // never body velocities (the impact trackers use different phases).
  lab.step(match?.contactColliderGeometry());releaseMissingArmorGrab();sample(worldCosts,performance.now()-worldStart);
  const postStart=performance.now();match?.afterStep(controllers,held);releaseMissingArmorGrab();
  if(ai)for(const [unit,gear] of lab.footmanWeapons){
   const sword=gear.sword;
   if(sword.joint&&sword.committedEdge&&!lab.limpUnits.has(unit)){
    const serial=match?.fighters[unit]?.serial;
    if(serial!==undefined&&serial!==sword.lastAudibleMove){
     if(!audio.active)sword.lastAudibleMove=serial;
     else{
      const motion=solvedSwordMotion(sword.previous,sword.current);
      if(motion){sword.lastAudibleMove=serial;audio.swordMotion(motion.point,motion.speed);}
     }
    }
   }
  }
  view.powderVisuals.stepEffects(1/60);
  for(const e of match?.powder.takeEvents()??[]){
   const cue=POWDER_FOLEY[e.cue];
   if(e.cue==='pop'){
    audio.powderBlast(e.point,e.id);
    view.powderVisuals.burst(lab,e.point,e.velocity??{x:0,y:0,z:0});
   }else audio.prop(cue,e.point,e.cue==='bounce'?.13:.10,e.id);
  }
  const broken=lab.destruction.cratesBroken,barrels=lab.destruction.barrelsBroken,released=lab.destruction.logsReleased,propCount=lab.props.length;lab.resolveDestruction(held,audio.active);
  for(const fx of lab.destruction.drainEffects()){
   view.timberImpact(fx);
   if(fx.kind==='blast')audio.prop('log-blast',fx.point,1);
  }
  for(const fx of lab.destruction.drainPropAudio())if(fx.kind.endsWith('break'))audio.prop(fx.kind,fx.point,fx.energy);
  if(broken!==lab.destruction.cratesBroken||barrels!==lab.destruction.barrelsBroken||released!==lab.destruction.logsReleased){controls();set('last-hit',released!==lab.destruction.logsReleased?'Log lashings snapped!':barrels!==lab.destruction.barrelsBroken?'Barrel shattered!':'Crate shattered!');}else if(propCount!==lab.props.length)controls();
  match?.forEachThunderDischarge((point,power,direction)=>{
   view.thunderStrike(point,direction,power);
   if(audio.active)audio.thunderDischarge(point,power);
  });
  if(match){
   const impacts=match.frameImpacts;
   view.stepBlood(lab,lab.simulationTick,impacts);
   if(audio.active)audio.impactFrame(impacts,lab.simulationTick);
  }
  for(const e of match?.bows.takeEvents()??[]){
   if('normal' in e)view.arrowContact(e);
   if(e.cue==='water')view.arrowSplash(e.point);
   if(e.cue==='frost-hit'||e.cue==='frost-freeze'||e.cue==='frost-thaw'){
    if(frostPrototype)audio.prop(e.cue,e.point,0,e.id);
    continue;
   }
   const cue='arrow-'+(e.cue==='fly'?'flyby':e.cue);
   audio.prop(cue,e.point,e.cue==='release'?.26:e.cue==='draw'?.10:.17,e.id);
  }
  for(const e of match?.bows.drops.takeEvents()??[])audio.prop(e.cue,e.point,e.strength,e.id);
  if(sound||timber)objectAudio.collect(lab,e=>{
   if(e.ripple)view.propSplash(e.point,e.ripple);
   if(sound)audio.prop(e.cue,e.point,e.strength,e.object,e.materialTone?e.surface:undefined);
  });
  if(audio.active&&match){
   for(const gear of lab.footmanWeapons.values())if(gear.ramLaunchTick===lab.simulationTick)audio.prop('ram-launch',gear.shield.body.translation(),.23,gear.shield.body.handle);
   for(const hit of footmanArmor(lab).contacts)if(hit.broken)audio.armorBreak(hit.point);
   worldAudio.impacts(lab,match,audio);
   const count=match.teamCounts,engaged=ai&&count.red>0&&count.blue>0,tick=lab.simulationTick;
   for(const c of controllers)if(c&&match.alive(c.unit)){
    const kit=lab.footmanWeapons.get(c.unit),armored=!!(kit?.sword.joint||kit?.shield.joint),ram=!!(kit?.ram&&kit.shield.joint);
    audio.gait(c.unit,tick,c.footGroundMask,c.walking,foot=>worldAudio.foot(lab,lab.get(foot===0?'left foot':'right foot',c.unit)),armored);
    if((tick+c.unit)%3===0){const f=match.fighters[c.unit];audio.fighter(c.unit,tick,engaged,f.action==='windup',f.serial,lab.get('torso',c.unit).body.translation(),f.striking&&!match.bows.hasBow(c.unit)&&!match.powder.units.has(c.unit),!ram&&(armored||!!lab.weapons.get(c.unit)?.joint)&&(!kit?.sword.joint||f.knightMove==='shove'),f.action==='approach'&&c.walking);}

   }
  }
  if(match){const lostEquipment=match.retireLostEquipment(grab.part),removed=match.removeDefeated(grab.part?.unit??null,removeCorpses);for(const i of removed){audio.forget(i);delete controllers[i];}if(lostEquipment||removed.length)controls();}
  if(!springFireButton.hidden||!detachButton.hidden||!rotateLeft.hidden)gearTouchControls();
  sample(postCosts,performance.now()-postStart);const tickCost=performance.now()-tickStart;sample(costs,tickCost);perfSample?.tick(tickCost);dirty=true;
 }
 function seedMode(){inp('seed').disabled=inp('randomize').checked;set('seed-note',inp('randomize').checked?'New seed on reset.':'Fixed seed: edit, then reset.');}
 function perfConfig(){
  const c=view.renderer.domElement;
  return [lab.arena,c.width,c.height,inp('render-quality').value,inp('shadows').checked,clock.speed,inp('ffa').checked,audio.requested,
   inp('gravity').value,inp('solver').value,inp('active-balance').checked,inp('physical-damage').checked,
   inp('auto-recovery').checked,inp('idle-motion').checked,inp('remove-corpses').checked].join('|');
 }
 function stopPerfSample(message:string){
  if(!perfSample)return;
  perfSample=null;set('perf-sample','Sample 10 seconds');set('perf-sample-note',message);
 }
 function perfFrame(now:number){
  if(!perfSample)return;
  if(clock.paused||perfSetup!==perfConfig()){stopPerfSample('Sample stopped. Keep the simulation running with the same settings.');return;}
  perfViewMoved ||= view.camera.position.distanceToSquared(perfEye)>.0025||view.controls.target.distanceToSquared(perfTarget)>.0025;
  const result=perfSample.frame(now,clock);if(!result)return;
  const gl=view.renderer.getContext(),device=gl.getExtension('WEBGL_debug_renderer_info');
  const gpu=gl.getParameter(device?device.UNMASKED_RENDERER_WEBGL:gl.RENDERER)??'renderer unavailable';
  const build=document.querySelector('.version')?.textContent?.trim()??'unknown build',canvas=view.renderer.domElement;
  const config=[lab.arena,inp('render-quality').value+'% resolution',inp('shadows').checked?'shadows on':'shadows off',clock.speed+'× speed',perfStartLiving+'→'+(match?.living??0)+' active',
   inp('ffa').checked?'Auto fight on':'Auto fight off',canvas.width+'×'+canvas.height,perfViewMoved?'camera moved':'camera fixed',build,'start tick '+perfStartTick,gpu].join(' · ');
  const p=result.tickP95===null?'no fixed steps':result.tickP95.toFixed(1)+' ms slow tick';
  stopPerfSample(result.fps.toFixed(1)+' FPS average · '+result.frameP95.toFixed(1)+' ms slow frame · '+p+
   ' · '+result.simulatedSeconds.toFixed(2)+' s simulated · '+result.droppedSeconds.toFixed(2)+' s skipped · '+(result.elapsedMs/1000).toFixed(2)+' s sampled ('+config+').');
 }
 function reset(empty=false){deviceTrialLoaded=false;stopPerfSample('Sample stopped when the arena reset.');set('quick-battle-note','');set('crowd-trial-note','');spawnSerial=0;view.clearImpacts();match=null;view.setHealth(null);goal=null;view.setGoal(null);setMode('grab');view.release();grab.release();controllers.length=0;if(inp('randomize').checked)inp('seed').value=String(crypto.getRandomValues(new Uint32Array(1))[0]);const n=Number(inp('seed').value);seed=Number.isFinite(n)?Math.max(0,Math.min(4294967295,Math.trunc(n))):42;inp('seed').value=String(seed);lab.reset(preset.value as DropPose,seed,empty,inp('arena').value as ArenaId);audio.scene(lab.arena);worldAudio.reset(lab);objectAudio.reset(lab);if(!empty){lab.teams.set(0,selectedTeam());controllers.push(new ActiveRagdollController(lab,0));applySeed(lab,seed);}match=new BoxingMatch(lab,true);view.bowmanCombat=match.bows;view.powderCombat=match.powder;clock.setPaused(debugMode);clock.reset();frames.length=costs.length=aiCosts.length=contactCosts.length=worldCosts.length=postCosts.length=syncCosts.length=renderCosts.length=0;last=null;dirty=true;set('last-hit','Drag a limb or weapon. Press F to fire a held Spring Fist.');controls();metrics();seedMode();if(debugMode)save();}
 function on(id:string,f:()=>void){el(id).addEventListener('click',()=>{try{f();}catch(e){fail(e);}});}
 on('export-config',()=>{save();const url=URL.createObjectURL(new Blob([encodeConfig(preferences())],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download='wobble-config.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);});on('import-config',()=>inp('config-file').click());inp('config-file').addEventListener('change',async()=>{const file=inp('config-file').files?.[0];if(!file)return;try{const p=decodeConfig(await file.text());const previousArena=inp('arena').value;applyConfig(p);if(previousArena!==inp('arena').value)reset(true);for(const id of ['gravity','solver','muscle-strength'])el(id).dispatchEvent(new Event('input'));for(const id of ['active-balance','auto-recovery','colliders','anchors','shadows','render-quality','blood-level','ffa','randomize'])el(id).dispatchEvent(new Event('change'));controls();metrics();save();set('config-status','✓ Imported and saved');dirty=true;}catch(e){set('config-status','Import failed: '+(e instanceof Error?e.message:String(e)));}finally{inp('config-file').value='';}});
 on('perf-sample',()=>{
  if(!debugMode)return;
  if(perfSample){stopPerfSample('Sample cancelled.');return;}
  if(clock.paused){
   if(!deviceTrialLoaded||lab.dummyCount!==20||lab.simulationTick!==0){set('perf-sample-note','Press Run first, then sample.');return;}
   // A fresh device trial starts both measurement and battle together.
   // Clear the elapsed-frame timestamp so the first frame starts at tick zero.
   view.release();clock.setPaused(false);last=null;lab.collapse();dirty=true;controls();
  }
  perfSample=new PerformanceSample();perfSetup=perfConfig();perfStartLiving=match?.living??0;perfStartTick=lab.simulationTick;
  perfEye.copy(view.camera.position);perfTarget.copy(view.controls.target);perfViewMoved=false;
  set('perf-sample','Cancel sample');set('perf-sample-note','Sampling for 10 seconds. Keep this tab visible and settings unchanged.');
 });
 on('pause',()=>{view.release();clock.setPaused(!clock.paused);lab.collapse();dirty=true;controls();});on('step',()=>{if(clock.singleStep(step)){lab.collapse();dirty=true;metrics();}});el('arena').addEventListener('change',()=>reset(true));on('reset',()=>reset(true));on('reset-pose',()=>reset(false));
 function selectKind(kind:CatalogKind){
  if(kind==='frost-bowman'&&!frostPrototype)return;
  if(!match||!capacity(lab,kind))return;
  setMode('place');selectedKind=kind;view.setPlacement(kind);
  for(const e of CATALOG){const selected=e.kind===kind;btn(e.button).classList.toggle('selected',selected);btn(e.button).setAttribute('aria-pressed',String(selected));if(selected)btn(e.button).setAttribute('aria-describedby','catalog-detail');else btn(e.button).removeAttribute('aria-describedby');}
  const entity=entry(kind);set('catalog-selection',entity.label);set('catalog-detail',entity.hint);el('catalog-detail').hidden=false;set('placement-status',debugMode?'Aim with arrows or pointer + F / tap terrain on touch':touchInput()?'Tap terrain to place':'Aim with arrows or the pointer and press F');el('placement-tools').hidden=false;dirty=true;if(matchMedia('(pointer: coarse)').matches)el('viewport').scrollIntoView({block:'center',behavior:'instant'});
 }
 function addCatalogFighter(kind:CatalogKind,pos:V,yaw:number,team:Team,demoSeed?:number){
  if(!match||!isFighter(kind))return null;
  const serial=++spawnSerial,unit=lab.addDummyAt(pos,yaw,demoSeed??((seed+Math.imul(serial,2654435761))>>>0),team);
  if(unit===null)return null;
  try{
   controllers[unit]=new ActiveRagdollController(lab,unit);match.addFighter(unit);
   if(kind==='thunder'){if(!match.equipThunder(unit))throw Error('Thunder equipment initialization failed');view.markThunderSuit(lab,unit);}
   if(kind==='fist'){if(!match.equipFist(unit))throw Error('Spring equipment initialization failed');view.markSpringTrickster(lab,unit);}
   if((kind==='bowman'||kind==='frost-bowman')&&!match.bows.equip(unit,kind==='frost-bowman'?'frost':'classic'))throw Error('Bowman equipment initialization failed');
   if(kind==='powder'&&!match.powder.equip(unit))throw Error('Powder equipment initialization failed');
   if(kind==='footman'&&(!match.equipFootmanWeapons(unit)||!footmanArmor(lab).equip(unit)))throw Error('Footman equipment initialization failed');
   lab.spreadSpawn(unit);return unit;
  }catch(e){lab.removeDummy(unit);delete controllers[unit];throw e;}
 }
 function loadBattlePreset(plan:DemoPlacement[]|null,note:string,success:string){
  if(!plan){set(note,'A spawn spot is blocked. Move the object or reset the arena.');return false;}
  const added:number[]=[],previousSerial=spawnSerial;
  try{
   for(const e of plan){const unit=addCatalogFighter(e.kind,e.point,e.yaw,e.team,e.seed);if(unit===null)throw Error('Preset fighter placement failed');added.push(unit);}
  }catch{
   for(const unit of added){lab.removeDummy(unit);delete controllers[unit];}
   spawnSerial=previousSerial;set(note,'The lineup could not be placed. Your map is unchanged.');return false;
  }
  setMode('grab');lab.collapse();dirty=true;controls();metrics();set(note,success);return true;
 }
 function quickBattle(){
  if(debugMode||!match||lab.dummyCount!==0)return;
  loadBattlePreset(planDemoBattle(lab),'quick-battle-note','Loaded three fighters per team.');
 }
 function loadCrowdTrial(size:CrowdTrialSize=16){
  if(!debugMode||!match||lab.dummyCount!==0)return;
  const advice=size===20?'Choose Auto fight on or off, then Sample 10 seconds. A fresh trial starts at tick zero. Keep the camera still.':'Enable Auto fight, press Run, then watch FPS and Sim tick below.';
  if(loadBattlePreset(planCrowdTrial(lab,size),'crowd-trial-note','Loaded '+size+' Wobblers. '+advice)){
   deviceTrialLoaded=size===20;
   if(size===20&&lab.arena==='timber'){
    view.setHealth(match.health);view.sync(lab,1,null);
    view.camera.position.set(13.5,13.2,17.4);view.controls.target.set(0,.8,-1.2);view.controls.update();
   }
   clock.setPaused(true);lab.collapse();controls();metrics();
  }
 }
 function place(point:V,yaw:number){
  const kind=selectedKind;if(!match||!kind)return;
  const result=evaluatePlacement(lab,kind,point,yaw),base=result.point;if(!base){set('placement-status',result.reason??'Blocked at cursor');return;}const pos=placementPosition(kind,base,yaw);
  if(isFighter(kind)){
   if(addCatalogFighter(kind,pos,yaw,selectedTeam())===null)return;
  }else if(isProp(kind)){
   const prop=lab.spawnProp(kind,pos,yaw);if(!prop)return;
   audio.prop(modelAudioProfiles[profileForProp(prop.def.name)].hit,base,.27,prop.body.handle);
  }else{
   const weapon=match.spawnLoose(kind==='loose-bat'?'thunder':'fist',pos,yaw);if(!weapon)return;
   audio.prop(kind==='loose-bat'?'batdrop':'fistdrop',base,.24,weapon.body.handle);
  }
  view.spawnEffect(base,entry(kind).radius,isFighter(kind)?(selectedTeam()==='red'?0xd55444:0x367dd5):0xd8c39c);lab.collapse();dirty=true;controls();metrics();set('last-hit','Placed '+entry(kind).label);
 }
 on('frost-skirmish',()=>{
  if(!frostPrototype||!match||lab.dummyCount!==0)return;
  if(loadBattlePreset(planFrostSkirmish(lab),'crowd-trial-note','Frost skirmish ready: use Auto fight, then Run. Red has the Frost Bowman.')){
   clock.setPaused(true);view.setHealth(match.health);view.sync(lab,1,null);controls();metrics();
  }
 });
 on('rampart-battle',()=>{
  if(!frostPrototype||!match||btn('rampart-battle').disabled)return;
  if(loadBattlePreset(planRampartBattle(lab),'crowd-trial-note','Rampart Run ready. Enable Auto fight and Run, then release the logs when the shield lines cross.')){
   clock.setPaused(true);view.setHealth(match.health);view.sync(lab,1,null);
   view.camera.position.set(17.45,8.35,12.7);view.controls.target.set(8.15,1.05,4.1);view.controls.update();
   controls();metrics();
  }
 });
 on('quick-battle',quickBattle);on('crowd-trial',()=>loadCrowdTrial());on('performance-trial',()=>loadCrowdTrial(20));on('release-log-trap',releaseLogTrap);
 for(const e of CATALOG)on(e.button,()=>selectKind(e.kind));
 for(const team of ['red','blue'] as const)on('team-'+team,()=>{inp('spawn-team').value=team;teamControls();save();if(selectedKind)view.focusArena();});
 // A real touch can deliver pointerdown/up on Place but no compatibility
 // click after orbit/scroll (see #30). Complete a stationary primary tap
 // directly, and ignore only its follow-up click. Mouse/keyboard keep native
 // activation. No pointer capture or preventDefault: scrolling stays native.
 const confirmButton=btn('place-confirm');
 let confirmTouch:{id:number;x:number;y:number}|null=null,confirmTouchSequence=false;
 const cancelConfirm=()=>{confirmTouch=null;};
 const confirm=()=>{if(confirmButton.disabled)return;try{view.confirmPlacement();}catch(e){fail(e);}};
 document.addEventListener('pointerdown',e=>{
  const onButton=e.target instanceof Node&&confirmButton.contains(e.target);
  if(e.pointerType==='touch'){
   if(confirmTouch)cancelConfirm();
   if(onButton){confirmTouchSequence=true;if(e.isPrimary&&!confirmButton.disabled)confirmTouch={id:e.pointerId,x:e.clientX,y:e.clientY};}
  }else if(onButton){confirmTouchSequence=false;cancelConfirm();}
 },true);
 document.addEventListener('pointermove',e=>{if(confirmTouch?.id===e.pointerId&&Math.hypot(e.clientX-confirmTouch.x,e.clientY-confirmTouch.y)>10)cancelConfirm();},true);
 document.addEventListener('pointerup',e=>{
  const tap=confirmTouch;if(!tap||tap.id!==e.pointerId)return;cancelConfirm();
  if(e.pointerType!=='touch'||!e.isPrimary||Math.hypot(e.clientX-tap.x,e.clientY-tap.y)>10||confirmButton.disabled)return;
  const hit=document.elementFromPoint(e.clientX,e.clientY);
  if(hit&&confirmButton.contains(hit))confirm();
 },true);
 document.addEventListener('pointercancel',e=>{if(confirmTouch?.id===e.pointerId)cancelConfirm();},true);
 confirmButton.addEventListener('lostpointercapture',e=>{if(confirmTouch?.id===e.pointerId)cancelConfirm();});
 window.addEventListener('blur',cancelConfirm);document.addEventListener('visibilitychange',cancelConfirm);
 confirmButton.addEventListener('click',e=>{
  if(confirmTouchSequence&&(e.detail>0||e instanceof PointerEvent&&e.pointerType==='touch'))return;
  confirm();
 });
 on('place-left',()=>view.rotatePlacement(-1));on('place-right',()=>view.rotatePlacement(1));on('place-cancel',()=>setMode('grab'));
 on('camera',()=>view.resetCamera());
 on('frame-fighters',()=>{
  const active=match;if(!active)return;
  if(view.frameFighters(lab,i=>active.alive(i)))set('touch-hint',interactionHint(mode));
  else set('touch-hint','Fighters are too far apart to frame. Reset Camera shows the arena.');
 });on('mode-grab',()=>setMode('grab'));on('mode-camera',()=>setMode('camera'));on('mode-goal',()=>setMode('goal'));on('clear-goal',()=>{goal=null;view.setGoal(null);setMode('grab');});on('head',()=>{if(lab.units[0]?.size)lab.nudge('head');});on('chest',()=>{if(lab.units[0]?.size)lab.nudge('torso');});preset.addEventListener('change',()=>reset(false));inp('ffa').addEventListener('change',()=>{match?.clearAI();goal=null;view.setGoal(null);setMode('grab');controls();metrics();dirty=true;});inp('randomize').addEventListener('change',seedMode);for(const b of speeds)b.addEventListener('click',()=>{clock.setSpeed(Number(b.dataset.speed));controls();save();});
 inp('active-balance').addEventListener('change',()=>{for(const c of controllers)if(c)c.reset();dirty=true;});inp('auto-recovery').addEventListener('change',()=>{dirty=true;});inp('muscle-strength').addEventListener('input',()=>{set('muscle-strength-out',Number(inp('muscle-strength').value).toFixed(2)+'×');});
 inp('gravity').addEventListener('input',()=>{const n=Number(inp('gravity').value);lab.setGravity(n);set('gravity-out',n.toFixed(2)+' m/s²');});inp('solver').addEventListener('input',()=>{const n=Number(inp('solver').value);lab.setIterations(n);set('solver-out',String(n));});inp('colliders').addEventListener('change',()=>{view.setDebug(inp('colliders').checked);dirty=true;});inp('anchors').addEventListener('change',()=>{view.setAnchors(inp('anchors').checked);dirty=true;});inp('shadows').addEventListener('change',()=>view.setShadows(inp('shadows').checked));inp('render-quality').addEventListener('change',applyRenderQuality);inp('blood-level').addEventListener('change',applyBloodLevel);document.addEventListener('visibilitychange',()=>{if(document.hidden)stopPerfSample('Sample stopped when the tab was hidden.');audio.visibility(document.hidden);if(document.hidden)objectAudio.suspendEquipmentFoley();view.release();last=null;clock.discardRemainder();lab.collapse();frames.length=0;dirty=true;});
 document.querySelectorAll<HTMLButtonElement|HTMLInputElement|HTMLSelectElement>('button,input,select').forEach(e=>e.disabled=false);
 lab.setGravity(Number(inp('gravity').value));lab.setIterations(Number(inp('solver').value));set('gravity-out',Number(inp('gravity').value).toFixed(2)+' m/s²');set('solver-out',inp('solver').value);set('muscle-strength-out',Number(inp('muscle-strength').value).toFixed(2)+'×');view.setAnchors(inp('anchors').checked);view.setDebug(inp('colliders').checked);view.setShadows(inp('shadows').checked);applyRenderQuality();applyBloodLevel();
 reset(true);for(const id of debugMode?ids:PLAYABLE_CONFIG_IDS){el(id).addEventListener('change',save);el(id).addEventListener('input',save);}if(debugMode){el('advanced').addEventListener('toggle',save);save();}view.sync(lab,1,null);el('loading').hidden=true;
 function frame(now:number){if(failed)return;try{if(document.hidden){last=null;requestAnimationFrame(frame);return;}if(audio.active){audio.listener(view.camera.position,view.controls.target);audio.updateMap();}if(last!==null){const dt=(now-last)/1000;sample(frames,dt*1000);clock.advance(dt,step);}if(perfSample)perfFrame(now);last=now;if(dirty||!clock.paused){const syncStart=performance.now();view.setHealth(match?.health??null);view.sync(lab,clock.alpha,grab.points);sample(syncCosts,performance.now()-syncStart);dirty=false;}const renderStart=performance.now();view.render(now);sample(renderCosts,performance.now()-renderStart);if(now-lastMetrics>250){metrics();lastMetrics=now;}requestAnimationFrame(frame);}catch(e){fail(e);}}requestAnimationFrame(frame);}
boot().catch(fail);