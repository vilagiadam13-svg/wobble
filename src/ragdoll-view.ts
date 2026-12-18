import {BloodShortTrails} from './blood-short-trails.ts';
import {BloodClothing,type ClothingSurface} from './blood-clothing.ts';
import {BloodGroundMarks} from './blood-ground-marks.ts';
import {BloodImpactFX} from './blood-impact-fx.ts';
import type {FleshHit} from './flesh-impact.ts';
import type {BowSurfaceEvent} from './bowman.ts';
import {PowderVisuals} from './powder-visual.ts';
import {ArenaPropBatches} from './arena-prop-batches.ts';
import {makeCreekFinish} from './creek-finish.ts';
import {CreekRipples} from './creek-ripples.ts';
import type {PowderJugglerCombat} from './powder-juggler.ts';
import {BowmanVisuals} from './bowman-visual.ts';
import {HealthBillboards} from './health-billboards.ts';
import {springTricksterColor} from './spring-trickster.ts';
import {SpringWardrobe} from './spring-wardrobe.ts';
import type {BowmanCombat} from './bowman.ts';
import * as THREE from 'three';
import {thunderSuitColor} from './thunder-suit.ts';
import {createNeoNinjaWardrobe} from './neo-ninja-wardrobe.ts';
import {parts as nominalBodyParts} from './ragdoll.ts';
import {markActiveInstances} from './active-instance-upload.ts';
import {ActiveVisualSlots} from './active-visual-slots.ts';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {lookTarget,cameraMove,battleFrame,type FrameSphere} from './editor-camera.ts';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';
import {WobblerEyes,WobblerEyeWhiteBatch,WobblerPupilBatch} from './wobbler-eyes.ts';
import {boingShape,BOING_TIME} from './spring-fist.ts';
import {makeSpringFist} from './spring-fist-model.ts';
import {makeThunderBat,ThunderShellBatch} from './thunder-bat-model.ts';
import {FootmanVisuals} from './footman-visual.ts';
import {makeArenaProp,makeCrateFragment,makeBarrelFragment} from './arena-prop-models.ts';
import {makeTimberFort} from './arena-map-model.ts';
import {FortFrustumTiles} from './fort-frustum-tiles.ts';
import {TimberEffects} from './timber-effects.ts';
import {SpawnEffects} from './spawn-effects.ts';
import {EyeVisibilityFrame} from './eye-visibility-frame.ts';
import {SwordSweepEffects} from './sword-sweep-effects.ts';
import {KnightParryEffects} from './knight-parry-effects.ts';
import {ThunderStrikeEffects} from './thunder-strike-effects.ts';
import type {TimberEffect} from './arena-destruction.ts';
import {configureArenaSun,createOutdoorEnvironment} from './arena-lighting.ts';
import {RigRenderTier} from './rig-render-tier.ts';
import {ShadowInvalidation} from './shadow-invalidation.ts';
import {interpolateRotation,sameInterpolationFrame,type InterpolationFrame} from './render-pose.ts';
import {setPooledMatrixGuard} from './pooled-matrix.ts';
import {arenaHalf,type ArenaId} from './arena-layout.ts';
import {terrainMeshData,waterMeshData} from './timber-terrain.ts';
import {makeTimberGroundMaterial} from './timber-ground-finish.ts';
import {makeReferenceGround,paintGround} from './reference-ground.ts';
import {StaticMeshOcclusion} from './static-mesh-occlusion.ts';
import {SandboxPreview} from './sandbox-preview.ts';
import {makePunchFlash} from './punch-flash.ts';
import {BodyFrustumBatch} from './body-frustum-batch.ts';
import {FragmentRenderBatch} from './fragment-render-batch.ts';
import {cursorSurface,timberDragSupportDistance,evaluatePlacement,type CatalogKind} from './sandbox-catalog.ts';
import {renderPixelRatio,type BloodLevel,type RenderQuality} from './sandbox-config.ts';
import {MAX_DUMMIES,MAX_PROPS,MAX_WEAPON_SLOTS,TEAM_COLORS,v,snapshot,type RagdollLab,type Part,type Form,type V,type Connection,type Team} from './ragdoll.ts';
type Pick={part:Part;point:THREE.Vector3;label:string};
type Events={begin:(h:Pick)=>boolean;move:(p:V,n:V|null)=>void;end:(intentional:boolean)=>void;goal:(p:V)=>void;rotate:(axis:V,angle:number)=>void;activate:()=>void;detach:()=>void;releaseTrap:()=>boolean;place:(point:V,yaw:number)=>void;cancelPlacement:()=>void;placementHint:(reason:string|null)=>void};
type ArmRenderPose={position:THREE.Vector3;quaternion:THREE.Quaternion;frame:number;steady:boolean};
type PassiveRenderFrame=InterpolationFrame&{position:THREE.Vector3;quaternion:THREE.Quaternion;slot:number;stamp:number};
export class RagdollView{
 renderer=new THREE.WebGLRenderer({antialias:!matchMedia('(pointer:coarse)').matches,powerPreference:'high-performance'});
 scene=new THREE.Scene();camera=new THREE.PerspectiveCamera(42,1,.05,100);controls:OrbitControls;
 private renderQuality:RenderQuality='100';private coarsePointer=matchMedia('(pointer:coarse)');
 private readonly bodyFrustum=new BodyFrustumBatch();private readonly fragmentBatch=new FragmentRenderBatch();
 private readonly eyeVisibility=new EyeVisibilityFrame();private eyePoseRevision=0;
 private readonly reducedMotion=matchMedia('(prefers-reduced-motion: reduce)');
 private bloodLevel:BloodLevel='low';private bloodFX:BloodImpactFX|null=null;private bloodGround:BloodGroundMarks|null=null;private bloodClothing:BloodClothing|null=null;private bloodTrails:BloodShortTrails|null=null;
 setBloodLevel(level:BloodLevel){
  if(this.bloodLevel===level)return;this.bloodLevel=level;
  this.bloodFX?.clear();this.bloodGround?.clear();this.bloodClothing?.clear();this.bloodTrails?.clear();
 }
 stepBlood(lab:RagdollLab,tick:number,hits:readonly {flesh?:FleshHit}[]){
  if(this.bloodLevel==='off')return;
  if(!this.bloodFX&&hits.some(h=>h.flesh)){
   this.bloodFX=new BloodImpactFX();this.bloodGround=new BloodGroundMarks();this.bloodClothing=new BloodClothing();this.bloodTrails=new BloodShortTrails();this.scene.add(this.bloodFX.mesh,this.bloodGround.mesh,this.bloodClothing.mesh);
  }
  this.bloodFX?.advance(1/60);
  const level=this.renderQuality==='50'?'low':this.bloodLevel;
  this.bloodFX?.emitFrame(tick,hits,level,this.reducedMotion.matches);
  this.bloodGround?.advance(1/60);
  this.bloodGround?.emitFrame(lab,tick,hits,level,this.reducedMotion.matches);
  this.bloodClothing?.advance(lab,1/60);
  this.bloodClothing?.emitFrame(lab,tick,hits,level,p=>this.clothingSurfaces(lab,p),this.reducedMotion.matches);
  this.bloodTrails?.step(lab,tick,hits,level,this.reducedMotion.matches,
    (point,t,restrained)=>this.bloodGround?.emitTrail(lab,point,t,restrained)??false);
 }
 private clothingSurfaces(lab:RagdollLab,p:Part):ClothingSurface[]{
  const d=p.def,s=d.size,shoe=d.name.endsWith('foot');
  const base=this.batches[shoe?'shoe':d.form].geometry;
  const result=[{geometry:base,matrix:new THREE.Matrix4().makeScale(s.x,d.form==='capsule'?s.y/2.5:s.y,s.z)}];
  const team=lab.team(p.unit);
  if(team&&this.isThunderSuit(p)){
   const cloth=this.ninjaWardrobe.clothingGeometry(team,d.name),size=this.ninjaDimensions.get(d.name);
   if(cloth&&size)result.push({geometry:cloth,matrix:new THREE.Matrix4().makeScale(s.x/size.x,s.y/size.y,s.z/size.z)});
  }else if(team&&this.isSpringTrickster(p)){
   const cloth=this.springWardrobe.clothingGeometry(team,d.name);
   if(cloth)result.push({geometry:cloth,matrix:new THREE.Matrix4()});
  }else if(this.bowmanCombat?.units.has(p.unit))result.push(...this.bowmen.clothingSurfaces(p));
  else if(this.powderCombat?.units.has(p.unit))result.push(...this.powderVisuals.clothingSurfaces(p));
  return result;
 }
 private sunlight=new THREE.DirectionalLight(0xffefd7,2.5);private shadowInvalidation=new ShadowInvalidation();
 private batches:Record<Form|'shoe',THREE.InstancedMesh>;private armJoints:THREE.InstancedMesh;private rigTier:RigRenderTier;
 private armSource:Connection[]|null=null;private armSourceCount=-1;
 private armSockets:{j:Connection;radius:number;shoulderOffset:number;a:ArmRenderPose;b:ArmRenderPose}[]=[];
 private readonly armPoses=new Map<Part,ArmRenderPose>();private armPoseFrame=0;
 private armTint=new Map<number,Team|null>();private armUnits:number[]=[];
 private anchorA=new THREE.Vector3();private anchorB=new THREE.Vector3();private anchorQ=new THREE.Quaternion();private anchorQ2=new THREE.Quaternion();private lookup:Record<Form|'shoe',Part[]>={box:[],ball:[],capsule:[],cylinder:[],shoe:[]};
 private readonly passiveFrames=new WeakMap<Part,PassiveRenderFrame>();private readonly bodyMatricesDirty=new Set<Form|'shoe'>();private bodySyncStamp=0;
 private tmp=new THREE.Object3D();private q=new THREE.Quaternion();private color=new THREE.Color();
 private thunderSuits=new WeakSet<Part>();private ninjaWardrobe=new SpringWardrobe(MAX_DUMMIES,{prefix:'thunder-neo-ninja',bone:'ninja',create:createNeoNinjaWardrobe});
 private readonly ninjaDimensions=new Map(nominalBodyParts.map(p=>[p.name,p.size]));private readonly ninjaScale=new THREE.Vector3(1,1,1);
 markThunderSuit(lab:RagdollLab,unit:number){const torso=lab.units[unit]?.get('torso');if(torso){this.thunderSuits.add(torso);this.lastParts=null;}}
 private isThunderSuit(p:Part){const torso=p.rig?.get('torso');return !!torso&&this.thunderSuits.has(torso);}
 private springTricksters=new WeakSet<Part>();private springWardrobe=new SpringWardrobe(MAX_DUMMIES);
 markSpringTrickster(lab:RagdollLab,unit:number){const torso=lab.units[unit]?.get('torso');if(torso){this.springTricksters.add(torso);this.lastParts=null;}}
 private isSpringTrickster(p:Part){const torso=p.rig?.get('torso');return !!torso&&this.springTricksters.has(torso);}
 private partColor(lab:RagdollLab,p:Part,selected:boolean){if(selected)return this.color.setHex(0xf8dd95);const team=lab.team(p.unit);if(!team)return this.color.setHex(p.def.color);const suit=this.isThunderSuit(p)?thunderSuitColor(p.def.name,team):this.isSpringTrickster(p)?springTricksterColor(p.def.name,team):undefined;if(suit!==undefined)return this.color.setHex(suit);const skin=p.def.name==='head'||p.def.name.endsWith('hand'),shade=skin?(team==='red'?0xe6a28d:0x9abbe1):p.def.name==='pelvis'?(team==='red'?0x9b3735:0x315c9e):(team==='red'?0xc34e46:0x4d83cb);return this.color.setHex(shade);}
 private dots:THREE.InstancedMesh;private jointPicks:Pick[]=[];private floor:THREE.Mesh;private referenceGround=makeReferenceGround();private terrainSurface:THREE.Mesh;private grassTiles:FortFrustumTiles;private streamSurface:THREE.Mesh;private creekFinish:ReturnType<typeof makeCreekFinish>;private readonly creekRipples=new CreekRipples();private grid:THREE.GridHelper;private fort=makeTimberFort();private timberFX=new TimberEffects();private spawnFX=new SpawnEffects();readonly thunderFX=new ThunderStrikeEffects();readonly knightParryFX=new KnightParryEffects();readonly swordSweeps=new SwordSweepEffects();private shakeVector=new THREE.Vector3();private arena:ArenaId='grid';
 private debug=new THREE.LineSegments(new THREE.BufferGeometry(),new THREE.LineBasicMaterial({vertexColors:true,depthTest:false,transparent:true,opacity:.8}));
 private rays=new THREE.Raycaster();private pointer=new THREE.Vector2();private plane=new THREE.Plane();private planeOrigin=new THREE.Vector3();private planeNormal=new THREE.Vector3();private client=new THREE.Vector2();private held:number|null=null;private heldClient=new THREE.Vector2();private selected:Part|null=null;private lab:RagdollLab|null=null;
 private lookPointer:number|null=null;private lookClient=new THREE.Vector2();private placementTouches=new Set<number>();private touchTap:{id:number;x:number;y:number}|null=null;private touchPlacement:V|null=null;
 private keyboardAim:THREE.Vector2|null=null;private readonly keyboardReticle:HTMLDivElement;
 private keys=new Set<string>();private lastFrame=0;private eyes:WobblerEyes[]=[];private readonly eyeWhites=new WobblerEyeWhiteBatch(MAX_DUMMIES*2);private readonly eyePupils=new WobblerPupilBatch(MAX_DUMMIES*2);
 private placement=new SandboxPreview();private placing:CatalogKind|null=null;private placementYaw=0;private overArena=false;
 private mode:'grab'|'camera'|'goal'|'place'='grab';private goalMarker=new THREE.Mesh(new THREE.RingGeometry(.20,.29,32),new THREE.MeshBasicMaterial({color:0xf2bc37,side:THREE.DoubleSide,depthWrite:false}));
 private readonly burstRing=new THREE.RingGeometry(.20,.29,10);
 private readonly punchFlash=makePunchFlash();
 private readonly burstCameraQ=new THREE.Quaternion();
 private readonly screenStrike=new THREE.Vector3();
 private bursts:{mesh:THREE.Mesh<THREE.BufferGeometry,THREE.MeshBasicMaterial>;age:number;power:number;direction:THREE.Vector3;directPunch:boolean}[]=[];
 private springComics:{sprite:THREE.Sprite;age:number}[]=[];
 private activeFists=new ActiveVisualSlots();private activeBats=new ActiveVisualSlots();
 private fists=Array.from({length:MAX_WEAPON_SLOTS},()=>makeSpringFist());
 private bats=Array.from({length:MAX_WEAPON_SLOTS},()=>makeThunderBat());private readonly batShells=new ThunderShellBatch(MAX_WEAPON_SLOTS);
 private bars:HealthBillboards;
 private propMeshes=new Map<Part,THREE.Mesh>();private readonly propFrames=new WeakMap<Part,InterpolationFrame>();private readonly propBatches=new ArenaPropBatches();private footmen=new FootmanVisuals();private bowmen=new BowmanVisuals();bowmanCombat:BowmanCombat|null=null;readonly powderVisuals=new PowderVisuals();powderCombat:PowderJugglerCombat|null=null;
 private lastParts:Part[]|null=null;private lastCount=-1;private lastSelected:Part|null=null;
 private tether=new THREE.Line(new THREE.BufferGeometry().setAttribute('position',new THREE.BufferAttribute(new Float32Array(6),3)),new THREE.LineBasicMaterial({color:0xffe6a3,depthTest:false,transparent:true,opacity:.9}));
 constructor(private host:HTMLElement,private events:Events){
 const r=this.renderer;this.refreshPixelRatio();r.shadowMap.enabled=false;r.shadowMap.type=THREE.PCFSoftShadowMap;r.outputColorSpace=THREE.SRGBColorSpace;r.toneMapping=THREE.ACESFilmicToneMapping;r.toneMappingExposure=1.1;host.append(r.domElement);r.domElement.tabIndex=0;r.domElement.setAttribute('aria-label','Ragdoll sandbox. Select an entity, aim with arrow keys or the pointer, and press F to place. Right drag looks, middle drag pans, WASD moves, and the wheel zooms.');
 this.keyboardReticle=document.createElement('div');this.keyboardReticle.className='keyboard-placement-reticle';this.keyboardReticle.hidden=true;this.keyboardReticle.setAttribute('aria-hidden','true');host.append(this.keyboardReticle);
 this.scene.background=new THREE.Color(0xdce9e7);this.scene.fog=new THREE.Fog(0xdce9e7,20,45);this.scene.add(new THREE.HemisphereLight(0xf1f7ff,0x917d64,1.35));this.scene.add(this.sunlight,this.sunlight.target);configureArenaSun(this.sunlight,'grid',matchMedia('(pointer:coarse)').matches);this.scene.environment=createOutdoorEnvironment(r).texture;this.scene.environmentIntensity=.38;
 // WebGLRenderer invokes the scene hook after matrixWorld updates and
 // before its shadow pass. Keep the global shadow system enabled; cache
 // only this fixed sun, and respect explicit renderer/light invalidations.
 this.sunlight.shadow.autoUpdate=false;
 this.scene.onBeforeRender=(_renderer,_scene,camera)=>{if(this.eyeVisibility.changed(camera,this.eyePoseRevision)){this.eyeWhites.sync(camera);this.eyePupils.sync(camera);}this.batShells.sync(camera,r.shadowMap.enabled);this.bodyFrustum.sync(this.scene,camera,this.batches,this.lookup,this.bodySyncStamp,this.controls.getDistance()<22,r.shadowMap.enabled);this.fragmentBatch.show(!r.shadowMap.enabled);if(r.shadowMap.enabled&&this.sunlight.castShadow&&!this.sunlight.shadow.autoUpdate&&this.shadowInvalidation.changed(this.scene,camera))this.sunlight.shadow.needsUpdate=true;};
 r.domElement.addEventListener('webglcontextrestored',()=>{this.eyeVisibility.invalidate();this.shadowInvalidation.invalidate();this.sunlight.shadow.needsUpdate=true;});
 this.scene.add(this.propBatches.root);
 this.floor=new THREE.Mesh(new THREE.BoxGeometry(24,1,24),new THREE.MeshStandardMaterial({color:0x9eb59a,roughness:.98}));this.floor.position.y=-.5;this.floor.receiveShadow=true;this.scene.add(this.floor);const td=terrainMeshData(),tg=new THREE.BufferGeometry();tg.setAttribute('position',new THREE.BufferAttribute(td.vertices,3));tg.setIndex(new THREE.BufferAttribute(td.indices,1));tg.computeVertexNormals();paintGround(tg);this.terrainSurface=new THREE.Mesh(tg,makeTimberGroundMaterial(THREE.DoubleSide,.98));this.terrainSurface.receiveShadow=true;this.terrainSurface.castShadow=false;this.terrainSurface.visible=false;this.grassTiles=new FortFrustumTiles(this.referenceGround.getObjectByName('batched-grass') as THREE.Mesh,'timber-meadow-visible-triangles',1400);const wd=waterMeshData(),wg=new THREE.BufferGeometry();wg.setAttribute('position',new THREE.BufferAttribute(wd.vertices,3));wg.setIndex(new THREE.BufferAttribute(wd.indices,1));wg.computeVertexNormals();this.creekFinish=makeCreekFinish(wg);this.streamSurface=new THREE.Mesh(wg,this.creekFinish.material);this.streamSurface.receiveShadow=true;this.streamSurface.visible=false;this.scene.add(this.terrainSurface,this.streamSurface,this.creekRipples.mesh,this.referenceGround);this.goalMarker.rotation.x=-Math.PI/2;this.goalMarker.visible=false;this.scene.add(this.goalMarker,this.placement.root);this.grid=new THREE.GridHelper(24,48,0x6f9587,0x88aa99);this.grid.position.y=.006;this.fort.group.visible=false;this.scene.add(this.grid,this.fort.group,this.timberFX.group,this.spawnFX.mesh,this.thunderFX.mesh,this.knightParryFX.mesh,this.swordSweeps.mesh,this.footmen.root,this.bowmen.root,this.powderVisuals.root);
 const mat=new THREE.MeshStandardMaterial({roughness:.72}),n=MAX_DUMMIES*15+MAX_PROPS;this.batches={box:new THREE.InstancedMesh(new RoundedBoxGeometry(1,1,1,2,.07),mat,n),ball:new THREE.InstancedMesh(new THREE.SphereGeometry(.5,24,16),mat,n),capsule:new THREE.InstancedMesh(new THREE.CapsuleGeometry(.5,1.5,6,12),mat,n),cylinder:new THREE.InstancedMesh(new THREE.CylinderGeometry(.5,.5,1,16),mat,n),shoe:new THREE.InstancedMesh(new RoundedBoxGeometry(1,1,1,3,.23),mat,MAX_DUMMIES*2)};
 this.scene.add(this.ninjaWardrobe.root,this.springWardrobe.root);
 for(const m of Object.values(this.batches)){m.count=0;m.castShadow=true;m.receiveShadow=true;m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);m.frustumCulled=false;this.scene.add(m);}
 for(const m of Object.values(this.batches))m.boundingSphere=new THREE.Sphere(new THREE.Vector3(0,3,0),100);
 this.armJoints=new THREE.InstancedMesh(new THREE.SphereGeometry(1,12,8),mat,MAX_DUMMIES*6);this.armJoints.count=0;this.armJoints.castShadow=true;this.armJoints.receiveShadow=true;this.armJoints.frustumCulled=false;this.armJoints.instanceMatrix.setUsage(THREE.DynamicDrawUsage);this.scene.add(this.armJoints);
 this.rigTier=new RigRenderTier(this.batches,this.armJoints);
 
 this.bars=new HealthBillboards(this.scene,MAX_DUMMIES);this.scene.add(this.eyeWhites.mesh,this.eyePupils.root);
 for(let i=0;i<MAX_DUMMIES;i++){const e=new WobblerEyes();this.eyes.push(e);this.eyeWhites.register(e);this.eyePupils.register(e);setPooledMatrixGuard(e.root);this.scene.add(e.root);}
 for(let i=0;i<8;i++){const mesh=new THREE.Mesh<THREE.BufferGeometry,THREE.MeshBasicMaterial>(this.burstRing,new THREE.MeshBasicMaterial({color:0xffe6a3,transparent:true,opacity:0,depthWrite:false,side:THREE.DoubleSide}));mesh.visible=false;this.scene.add(mesh);this.bursts.push({mesh,age:1,power:0,direction:new THREE.Vector3(),directPunch:false});}
 this.scene.add(this.batShells.root);for(const b of this.bats){b.group.visible=false;this.batShells.register(b);setPooledMatrixGuard(b.group);this.scene.add(b.group);}
 const canvas=document.createElement('canvas');canvas.width=512;canvas.height=256;const ctx=canvas.getContext('2d')!;
 ctx.translate(256,128);ctx.beginPath();for(let i=0;i<24;i++){const a=i*Math.PI/12,r=i%2?.70:1,x=Math.cos(a)*235*r,y=Math.sin(a)*114*r;i?ctx.lineTo(x,y):ctx.moveTo(x,y);}ctx.closePath();ctx.fillStyle='#ffdc54';ctx.fill();ctx.lineJoin='round';ctx.lineWidth=9;ctx.strokeStyle='#302638';ctx.stroke();ctx.rotate(-.07);ctx.textAlign='center';ctx.textBaseline='middle';ctx.font='italic 900 106px sans-serif';ctx.lineWidth=13;ctx.strokeText('BANG!',0,4);ctx.fillStyle='#fff9df';ctx.fillText('BANG!',0,4);const comicTexture=new THREE.CanvasTexture(canvas);comicTexture.colorSpace=THREE.SRGBColorSpace;

 for(let i=0;i<8;i++){const sprite=new THREE.Sprite(new THREE.SpriteMaterial({map:comicTexture,transparent:true,depthWrite:false,depthTest:false}));sprite.visible=false;sprite.renderOrder=12;this.scene.add(sprite);this.springComics.push({sprite,age:1});}
 for(const f of this.fists)for(const o of [f.housing,f.glove,f.spring]){o.visible=false;setPooledMatrixGuard(o);this.scene.add(o);}
 this.dots=new THREE.InstancedMesh(new THREE.SphereGeometry(.035,10,8),new THREE.MeshBasicMaterial({color:0xffe6a3,depthTest:false,transparent:true,opacity:.88}),MAX_DUMMIES*28);this.dots.frustumCulled=false;this.dots.boundingSphere=new THREE.Sphere(new THREE.Vector3(0,3,0),100);this.dots.renderOrder=5;this.scene.add(this.dots);this.debug.visible=false;this.debug.frustumCulled=false;this.debug.renderOrder=4;this.scene.add(this.debug);this.tether.visible=false;this.tether.frustumCulled=false;this.tether.renderOrder=6;this.scene.add(this.tether);
 this.controls=new OrbitControls(this.camera,r.domElement);this.controls.enableDamping=false;this.controls.mouseButtons.LEFT=THREE.MOUSE.ROTATE;this.controls.mouseButtons.MIDDLE=THREE.MOUSE.PAN;this.controls.mouseButtons.RIGHT=THREE.MOUSE.ROTATE;this.controls.touches.ONE=THREE.TOUCH.ROTATE;this.controls.touches.TWO=THREE.TOUCH.DOLLY_PAN;this.controls.minDistance=1.1;this.controls.maxDistance=120;this.controls.maxPolarAngle=Math.PI/2-.025;this.controls.screenSpacePanning=true;this.resetCamera();new ResizeObserver(()=>this.resize()).observe(host);this.resize();
 const c=r.domElement;c.addEventListener('pointerdown',e=>{c.focus({preventScroll:true});if(e.button===2&&e.pointerType!=='touch'&&this.held===null){e.preventDefault();e.stopImmediatePropagation();this.lookPointer=e.pointerId;this.lookClient.set(e.clientX,e.clientY);this.controls.enabled=false;c.setPointerCapture(e.pointerId);c.style.cursor='move';return;}if(this.mode==='camera')return;if(this.mode==='place'){this.clearKeyboardAim();this.client.set(e.clientX,e.clientY);this.overArena=true;if(e.pointerType==='touch'){this.placementTouches.add(e.pointerId);this.touchTap=e.isPrimary&&this.placementTouches.size===1?{id:e.pointerId,x:e.clientX,y:e.clientY}:null;}else this.touchPlacement=null;return;}if(this.mode==='goal'&&e.isPrimary&&e.button===0){this.ray(e.clientX,e.clientY);const p=this.goalPoint();if(p&&Math.abs(p.x)<arenaHalf(this.arena)&&Math.abs(p.z)<arenaHalf(this.arena)){e.preventDefault();e.stopImmediatePropagation();this.events.goal(p);}return;}if(e.button!==0||e.shiftKey||e.altKey||e.ctrlKey||e.metaKey||this.held!==null)return;const hit=this.pick(e.clientX,e.clientY);if(hit?.part.def.name==='Log'&&!this.lab?.destruction.logsReleased&&events.releaseTrap()){e.preventDefault();e.stopImmediatePropagation();return;}if(!hit||!events.begin(hit))return;e.preventDefault();e.stopImmediatePropagation();this.held=e.pointerId;this.selected=hit.part;this.controls.enabled=false;this.heldClient.set(e.clientX,e.clientY);this.camera.getWorldDirection(this.planeNormal);this.planeOrigin.copy(hit.point);this.plane.setFromNormalAndCoplanarPoint(this.planeNormal,this.planeOrigin);c.setPointerCapture(e.pointerId);c.style.cursor='grabbing';},true);
 c.addEventListener('contextmenu',e=>e.preventDefault());c.addEventListener('pointerenter',e=>{this.overArena=true;this.client.set(e.clientX,e.clientY);});c.addEventListener('pointerleave',()=>{this.overArena=false;});
 c.addEventListener('pointermove',e=>{this.client.set(e.clientX,e.clientY);if(e.pointerId===this.lookPointer){e.preventDefault();e.stopImmediatePropagation();this.controls.target.copy(lookTarget(this.camera,this.controls.target,e.clientX-this.lookClient.x,e.clientY-this.lookClient.y));this.lookClient.set(e.clientX,e.clientY);this.controls.update();return;}if(this.mode==='place'&&this.held===null){this.clearKeyboardAim();if(this.touchTap&&Math.hypot(e.clientX-this.touchTap.x,e.clientY-this.touchTap.y)>8)this.touchTap=null;if(e.pointerType!=='touch')this.touchPlacement=null;this.overArena=true;c.style.cursor=e.buttons?'move':'crosshair';return;}if(this.held===e.pointerId){e.preventDefault();e.stopImmediatePropagation();this.heldClient.set(e.clientX,e.clientY);this.updateTarget();}else if(!e.buttons)c.style.cursor=this.pick(e.clientX,e.clientY)?'grab':'default';},true);
 c.addEventListener('pointerup',e=>{const placementTouch=this.placementTouches.delete(e.pointerId);if(e.pointerId===this.lookPointer){e.stopImmediatePropagation();this.endLook();return;}if(e.pointerId===this.held){e.stopImmediatePropagation();this.release(true);return;}if(this.mode==='place'&&this.touchTap?.id===e.pointerId){const tap=this.touchTap;this.touchTap=null;if(Math.hypot(e.clientX-tap.x,e.clientY-tap.y)<=8){this.client.set(e.clientX,e.clientY);this.overArena=true;this.touchPlacement=null;this.touchPlacement=this.placementPoint();this.confirmPlacement();}}else if(this.mode==='place'&&placementTouch&&!this.placementTouches.size&&!this.touchPlacement){/* An orbit can aim the first explicit Place without spawning. Retain an existing intentional anchor. */this.client.set(e.clientX,e.clientY);this.overArena=true;this.touchPlacement=this.placementPoint();}},true);// Capture can also be lost by a second, implicitly captured touch. Only
 // the pointer that owns the active drag/look may cancel it.
 const cancelPointer=(e:PointerEvent)=>{this.placementTouches.delete(e.pointerId);if(this.touchTap?.id===e.pointerId)this.touchTap=null;if(this.lookPointer===e.pointerId)this.endLook();if(this.held===e.pointerId)this.release();};
 c.addEventListener('pointercancel',cancelPointer);c.addEventListener('lostpointercapture',cancelPointer);
 c.addEventListener('wheel',e=>{if(this.held===null)return;e.preventDefault();e.stopImmediatePropagation();const depth=this.planeOrigin.clone().sub(this.camera.position).dot(this.planeNormal);this.planeOrigin.addScaledVector(this.planeNormal,THREE.MathUtils.clamp(depth+Math.sign(e.deltaY)*.35,.8,this.camera.far-1)-depth);this.plane.setFromNormalAndCoplanarPoint(this.planeNormal,this.planeOrigin);this.updateTarget();},{passive:false,capture:true});
 c.addEventListener('keydown',e=>{if(e.code==='Escape'){this.endLook();this.release();if(this.mode==='place')events.cancelPlacement();return;}if(this.mode==='place'){if(!e.altKey&&!e.ctrlKey&&!e.metaKey&&this.aimPlacementByKey(e.code)){e.preventDefault();return;}if(e.code==='KeyF'){e.preventDefault();if(!e.repeat)this.confirmPlacement();return;}if(e.code==='KeyQ'||e.code==='KeyE'){e.preventDefault();if(!e.repeat)this.rotatePlacement(e.code==='KeyQ'?-1:1);return;}}if(this.held!==null){
 if(e.code==='KeyF'||e.code==='KeyG'){e.preventDefault();if(!e.repeat)(e.code==='KeyF'?events.activate:events.detach)();return;}
 if(['KeyQ','KeyE','KeyR','KeyT'].includes(e.code)){e.preventDefault();const axis=e.code==='KeyQ'||e.code==='KeyE'?this.camera.getWorldDirection(new THREE.Vector3()):new THREE.Vector3(1,0,0).applyQuaternion(this.camera.quaternion);events.rotate(axis,(e.code==='KeyQ'||e.code==='KeyR'?-1:1)*Math.PI/12);return;}
 }if(['KeyW','KeyA','KeyS','KeyD','KeyQ','KeyE','KeyR','KeyT','ShiftLeft','ShiftRight'].includes(e.code)){e.preventDefault();this.keys.add(e.code);}});c.addEventListener('keyup',e=>this.keys.delete(e.code));const cancel=()=>{this.keys.clear();this.placementTouches.clear();this.touchTap=null;this.endLook();this.release();};c.addEventListener('blur',cancel);window.addEventListener('blur',cancel);
 }
 private armSocketTopology(joints:Connection[]){
  if(joints===this.armSource&&joints.length===this.armSourceCount)return false;
  this.armSource=joints;this.armSourceCount=joints.length;this.armSockets.length=0;this.armTint.clear();this.armPoses.clear();
  const pose=(part:Part)=>{
   let entry=this.armPoses.get(part);
   if(!entry){entry={position:new THREE.Vector3(),quaternion:new THREE.Quaternion(),frame:-1,steady:false};this.armPoses.set(part,entry);}
   return entry;
  };
  const units=new Set<number>();
  for(const j of joints){
   const name=j.def.name;if(!/^(left|right) (shoulder|elbow|wrist)$/.test(name))continue;
   const shoulder=name.endsWith('shoulder'),elbow=name.endsWith('elbow');
   const radius=shoulder?Math.max(.102,j.b.def.size.x*.55):elbow?Math.min(j.a.def.size.x,j.b.def.size.x)*.50:Math.min(j.a.def.size.x,j.b.def.size.x)*.43;
   this.armSockets.push({j,radius,a:pose(j.a),b:pose(j.b),shoulderOffset:shoulder?(name.startsWith('right')?-.027:.027):0});units.add(j.b.unit);
  }
  this.armUnits=[...units];return true;
 }
 private armSocketTeams(lab:RagdollLab){
  let dirty=false;
  for(const i of this.armUnits){const next=lab.team(i);if(this.armTint.get(i)!==next){this.armTint.set(i,next);dirty=true;}}
  return dirty;
 }
 private interpolateSocket(part:Part,anchor:V,out:THREE.Vector3,alpha:number,rendered:ArmRenderPose){
  if(rendered.frame===this.armPoseFrame){
   out.set(anchor.x,anchor.y,anchor.z).applyQuaternion(rendered.quaternion).add(rendered.position);return;
  }
  const a=part.previous,b=part.current;
  interpolateRotation(this.anchorQ,a.q,b.q,alpha,this.anchorQ2);
  out.set(anchor.x,anchor.y,anchor.z).applyQuaternion(this.anchorQ);
  out.x+=a.p.x+(b.p.x-a.p.x)*alpha;out.y+=a.p.y+(b.p.y-a.p.y)*alpha;out.z+=a.p.z+(b.p.z-a.p.z)*alpha;
 }
 private ray(x:number,y:number){const r=this.renderer.domElement.getBoundingClientRect();this.pointer.set((x-r.left)/r.width*2-1,-(y-r.top)/r.height*2+1);this.camera.updateMatrixWorld();this.rays.setFromCamera(this.pointer,this.camera);}
 private readonly occluders=new WeakMap<THREE.Mesh,StaticMeshOcclusion>();
 private occlusionWarmQueued=false;
 private grabOccluderMeshes(){return [this.fort.mesh,this.terrainSurface,this.referenceGround.children[0]] as THREE.Mesh<THREE.BufferGeometry,THREE.Material>[];}
 private occluder(mesh:THREE.Mesh<THREE.BufferGeometry,THREE.Material>){
  let index=this.occluders.get(mesh);
  if(!index){index=new StaticMeshOcclusion(mesh);this.occluders.set(mesh,index);}
  return index;
 }
 private warmGrabOcclusion(){
  if(this.occlusionWarmQueued||typeof window.requestIdleCallback!=='function')return;
  const meshes=this.grabOccluderMeshes().filter(mesh=>!this.occluders.has(mesh));
  if(!meshes.length)return;
  this.occlusionWarmQueued=true;
  const next=()=>{
   if(this.arena!=='timber'){this.occlusionWarmQueued=false;return;}
   const mesh=meshes.shift();
   if(mesh)this.occluder(mesh);
   if(meshes.length)window.requestIdleCallback(next);
   else this.occlusionWarmQueued=false;
  };
  window.requestIdleCallback(next);
 }
 private visibleGrab(distance:number){
  if(this.arena!=='timber'||distance<=.045)return true;
  const max=distance-.035,ray=this.rays.ray;
  for(const mesh of this.grabOccluderMeshes())if(this.occluder(mesh).before(ray,max))return false;
  return true;
 }
 private partFor(h:THREE.Intersection){const shape=(Object.keys(this.batches) as (Form|'shoe')[]).find(k=>this.batches[k]===h.object);const p=shape&&h.instanceId!==undefined?this.lookup[shape][h.instanceId]:null;return p&&!this.lab?.sinkingUnits.has(p.unit)?p:null;}
 private pickWeapon():{pick:Pick;distance:number}|null{
  if(!this.lab)return null;
  let best:{pick:Pick;distance:number}|null=null;
  const consider=(obj:THREE.Object3D,makePart:()=>Part)=>{
   if(!obj.visible)return;
   const hit=this.rays.intersectObject(obj,true)[0];
   if(hit&&(!best||hit.distance<best.distance)){
    const part=makePart();best={pick:{part,point:hit.point.clone(),label:part.def.name},distance:hit.distance};
   }
  };
  for(const [i,w] of this.lab.weapons)consider(this.bats[i].group,()=>{
   const p=snapshot(w.body);return {unit:i,body:w.body,collider:w.collider,def:{name:'Thunder Bat',form:'capsule',at:v(0,0,0),size:v(.18,1.37,.18),mass:w.body.mass(),color:0xffffff},previous:p,current:p};
  });
  for(const [i,w] of this.lab.fists){
   consider(this.fists[i].housing,()=>{
    const p=snapshot(w.body);return {unit:i,body:w.body,collider:w.housingCollider,def:{name:'Spring Fist',form:'box',at:v(0,0,0),size:v(.29,.27,.36),mass:w.body.mass(),color:0xffffff},previous:p,current:p};
   });
   consider(this.fists[i].glove,()=>{
    const p=snapshot(w.glove);return {unit:i,body:w.glove,collider:w.collider,def:{name:'Spring Fist glove',form:'ball',at:v(0,0,0),size:v(.34,.34,.34),mass:w.glove.mass(),color:0xffffff},previous:p,current:p};
   });
  }
  return best;
 }
 private pickProp():{pick:Pick;distance:number}|null{
  let best:{pick:Pick;distance:number}|null=null;
  for(const [part,mesh] of this.propMeshes){
   const hit=this.rays.intersectObject(mesh,false)[0];
   if(hit&&(!best||hit.distance<best.distance))best={pick:{part,point:hit.point.clone(),label:this.lab?.destruction.isImpactLog(part)?'Impact Log':part.def.name},distance:hit.distance};
  }
  return best;
 }
 private pick(x:number,y:number):Pick|null{this.ray(x,y);const hit=this.rays.intersectObjects(Object.values(this.batches),false).find(h=>!!this.partFor(h)),weapon=this.pickWeapon(),prop=this.pickProp();const existing=weapon&&prop?(weapon.distance<prop.distance?weapon:prop):weapon??prop,footman=this.footmen.pick(this.rays);const gear=footman&&(!existing||footman.distance<existing.distance)?footman:existing,looseBow=this.bowmen.pick(this.rays);const object=looseBow&&(!gear||looseBow.distance<gear.distance)?looseBow:gear;if(object&&(!hit||object.distance<hit.distance)&&this.visibleGrab(object.distance))return object.pick;const anchor=this.dots.visible?this.rays.intersectObject(this.dots,false)[0]:undefined;if(anchor&&anchor.instanceId!==undefined&&(!hit||anchor.distance<=hit.distance+.15)){const j=this.jointPicks[anchor.instanceId];if(j)return {...j,point:j.point.clone()};}if(!hit||!this.visibleGrab(hit.distance))return null;const p=this.partFor(hit);return p?{part:p,point:hit.point.clone(),label:p.unit<0?p.def.name:'Dummy '+(p.unit+1)+' '+p.def.name}:null;}
 private updateTarget(){this.ray(this.heldClient.x,this.heldClient.y);const ray=this.rays.ray,target=ray.intersectPlane(this.plane,new THREE.Vector3());if(!target)return;const distance=ray.origin.distanceTo(target);const ground=this.goalPoint();if(ground&&Math.abs(ground.x)<=arenaHalf(this.arena)&&Math.abs(ground.z)<=arenaHalf(this.arena)&&ray.origin.distanceTo(ground)<=distance+.001){this.events.move(ground,new THREE.Vector3(0,1,0));return;}// Only a real limb can be dragged onto another fighter. Props, loose
 // gear and armor already use the drag plane even if a body is in front.
 const selected=this.selected;
 if(selected&&this.lab?.units[selected.unit]?.get(selected.def.name)===selected){
  const hit=this.rays.intersectObjects(Object.values(this.batches),false).find(h=>{
   if(!(h.distance<distance-.015))return false;
   const part=this.partFor(h);return !!part&&part.unit!==selected.unit;
  });
  if(hit){this.events.move(hit.point,ray.direction.clone().negate());return;}
 }
 this.events.move(target,null);}
 private endLook(){const id=this.lookPointer;if(id===null)return;this.lookPointer=null;this.controls.enabled=true;const c=this.renderer.domElement;if(c.hasPointerCapture(id))c.releasePointerCapture(id);c.style.cursor=this.mode==='place'?'crosshair':'default';}
 rotateHeldOnScreen(angle:number){
  if(this.held!==null)this.events.rotate(this.camera.getWorldDirection(new THREE.Vector3()),angle);
 }
 release(intentional=false){const id=this.held;if(id===null)return;this.held=null;this.selected=null;this.controls.enabled=true;const c=this.renderer.domElement;c.style.cursor='default';if(c.hasPointerCapture(id))c.releasePointerCapture(id);this.events.end(intentional);}
 setMode(mode:'grab'|'camera'|'goal'|'place'){this.endLook();this.release();this.keys.clear();this.placementTouches.clear();this.touchTap=null;this.touchPlacement=null;this.clearKeyboardAim();this.mode=mode;if(mode!=='place'){this.placing=null;this.placement.show(null,null,0,false);}this.renderer.domElement.style.cursor=mode==='goal'||mode==='place'?'crosshair':'default';}
 focusArena(){this.renderer.domElement.focus({preventScroll:true});}
 setPlacement(kind:CatalogKind){this.setMode('place');this.placing=kind;this.placementYaw=0;this.renderer.domElement.focus({preventScroll:true});}
 rotatePlacement(direction:number){if(this.placing)this.placementYaw+=direction*Math.PI/12;this.renderer.domElement.focus({preventScroll:true});}
 private goalPoint():V|null{
  const ray=this.rays.ray,lab=this.lab;
  if(this.arena==='timber'&&lab){
   const nearest=timberDragSupportDistance(lab,ray.origin,ray.direction,this.camera.far);
   return Number.isFinite(nearest)?ray.at(nearest,new THREE.Vector3()):null;
  }
  return ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0,1,0),0),new THREE.Vector3());
 }
 private clearKeyboardAim(){if(this.keyboardAim){this.keyboardAim=null;this.keyboardReticle.hidden=true;}}
 private aimPlacementByKey(code:string){
  const x=Number(code==='ArrowRight')-Number(code==='ArrowLeft'),y=Number(code==='ArrowUp')-Number(code==='ArrowDown');
  if(!x&&!y||!this.placing||this.lookPointer!==null||this.placementTouches.size)return false;
  // Screen-relative, not world-snapped: the same camera ray and catalog
  // checks still decide precisely what is under the keyboard-controlled aim.
  const aim=this.keyboardAim??(this.keyboardAim=new THREE.Vector2());
  aim.set(THREE.MathUtils.clamp(aim.x+x*.065,-.95,.95),THREE.MathUtils.clamp(aim.y+y*.065,-.95,.95));
  this.keyboardReticle.style.left=(50+aim.x*50)+'%';this.keyboardReticle.style.top=(50-aim.y*50)+'%';this.keyboardReticle.hidden=false;
  this.refreshPlacement();return true;
 }
 private placementPoint():V|null{
  if(!this.lab)return null;
  if(this.keyboardAim){this.camera.updateMatrixWorld();this.rays.setFromCamera(this.keyboardAim,this.camera);}
  else{if(this.touchPlacement)return this.touchPlacement;if(!this.overArena)return null;this.ray(this.client.x,this.client.y);}
  const ray=this.rays.ray,p=cursorSurface(this.lab,ray.origin,ray.direction,this.camera.far);
  return p&&Math.abs(p.x)<arenaHalf(this.arena)&&Math.abs(p.z)<arenaHalf(this.arena)?p:null;
 }
 private refreshPlacement(){if(!this.placing||!this.lab)return;const p=this.placementPoint(),result=evaluatePlacement(this.lab,this.placing,p,this.placementYaw);this.placement.show(this.placing,result.point??p,this.placementYaw,!result.reason);this.events.placementHint(result.reason);}
 confirmPlacement(){if(!this.placing||!this.lab)return;const p=this.placementPoint(),result=evaluatePlacement(this.lab,this.placing,p,this.placementYaw);if(p&&result.point)this.events.place(p,this.placementYaw);else this.events.placementHint(result.reason);this.refreshPlacement();}
 timberImpact(e:TimberEffect){this.timberFX.emit(e,this.camera.position);}
 arrowContact(e:BowSurfaceEvent){this.timberFX.arrowContact(e,this.camera.position);}
 arrowSplash(point:V){if(this.arena==='timber')this.creekRipples.splash(point);}
 propSplash(point:V,scale:number){if(this.arena==='timber')this.creekRipples.splash(point,scale);}
 spawnEffect(point:V,radius:number,color:number){this.spawnFX.emit(point,radius,color);}
 thunderStrike(point:V,direction:V,power:number){if(this.thunderFX.emit(point,direction,power))this.impact(point,direction,power,true);}
 clearImpacts(){this.bloodFX?.clear();this.bloodGround?.clear();this.bloodClothing?.clear();this.bloodTrails?.clear();this.thunderFX.clear();this.knightParryFX.clear();this.swordSweeps.clear();this.creekRipples.clear();this.spawnFX.clear();this.timberFX.clear();for(const b of this.bursts){b.age=1;b.mesh.visible=false;}for(const c of this.springComics){c.age=1;c.sprite.visible=false;}}
 impact(p:V,d:V,power:number,electric=false,springFx=false,metal=false,directPunch=false){if(springFx){const c=this.springComics.find(c=>!c.sprite.visible)??this.springComics.reduce((a,b)=>a.age>b.age?a:b);c.age=0;c.sprite.visible=true;c.sprite.position.set(p.x,p.y+.32,p.z);c.sprite.scale.set(.5,.25,1);c.sprite.material.opacity=1;}const b=this.bursts.find(b=>!b.mesh.visible)??this.bursts.reduce((a,b)=>a.age>b.age?a:b);b.age=0;b.directPunch=directPunch&&power>=7;b.direction.set(d.x,d.y,d.z);b.mesh.geometry=this.burstRing;b.power=electric?Math.max(power,35):power;b.mesh.visible=true;b.mesh.position.set(p.x+d.x*.08,p.y+d.y*.08,p.z+d.z*.08);b.mesh.scale.setScalar(.3);b.mesh.material.color.setHex(metal?0xe1e1dc:electric?0x45dcff:power>=18?0xffad43:0xffebbd);b.mesh.material.opacity=.95;}
 setHealth(h:number[]|null){this.bars.setHealth(h);}
 setGoal(p:V|null){this.goalMarker.visible=!!p;if(p)this.goalMarker.position.set(p.x,p.y+.025,p.z);}
 frameFighters(lab:RagdollLab,alive:(unit:number)=>boolean){
  if(this.held!==null||this.lookPointer!==null||this.mode==='place')return false;
  const spheres:FrameSphere[]=[];
  for(const [unit,rig] of lab.units.entries()){
   if(!alive(unit)||lab.sinkingUnits.has(unit)||lab.limpUnits.has(unit))continue;
   for(const p of rig.values()){
    const at=p.current.p,s=p.def.size;
    if(!Number.isFinite(at.x)||!Number.isFinite(at.y)||!Number.isFinite(at.z))continue;
    spheres.push({centre:new THREE.Vector3(at.x,at.y,at.z),radius:Math.hypot(s.x,s.y,s.z)*.5+.055});
   }
  }
  const framing=battleFrame(spheres,this.camera.position.clone().sub(this.controls.target),this.camera.getEffectiveFOV(),this.camera.aspect,
   3.2,Math.min(this.controls.maxDistance,this.camera.far*.84));
  if(!framing)return false;
  this.keys.clear();this.controls.target.copy(framing.target);this.camera.position.copy(framing.position);this.controls.update();
  return true;
 }
 resetCamera(){this.endLook();this.release();this.keys.clear();if(this.arena==='timber'){this.camera.position.set(-1.05,28.33,57.96);this.controls.target.set(.02,-.40,3.72);}else{this.camera.position.set(4.5,3.3,5.7);this.controls.target.set(0,1.2,0);}this.updateReferenceFov();this.controls.update();}
 private updateReferenceFov(){this.camera.fov=this.arena==='timber'?2*Math.atan(Math.tan(24*Math.PI/360)*Math.max(1,(16/9)/this.camera.aspect))*180/Math.PI:42;this.camera.updateProjectionMatrix();}
 private refreshPixelRatio(){const ratio=renderPixelRatio(this.renderQuality,window.devicePixelRatio,this.coarsePointer.matches);if(this.renderer.getPixelRatio()!==ratio)this.renderer.setPixelRatio(ratio);}
 setRenderQuality(quality:RenderQuality){
  if((this.renderQuality==='50')!==(quality==='50')){
   this.bodyFrustum.restore(this.batches);
   this.shadowInvalidation.invalidate();this.sunlight.shadow.needsUpdate=true;
  }
  this.renderQuality=quality;this.refreshPixelRatio();
 }
 resize(){this.refreshPixelRatio();const w=Math.max(1,this.host.clientWidth),h=Math.max(1,this.host.clientHeight);this.renderer.setSize(w,h,false);this.camera.aspect=w/h;this.updateReferenceFov();}
 setAnchors(b:boolean){this.dots.visible=b;}setDebug(b:boolean){this.debug.visible=b;}
 setShadows(b:boolean){this.shadowInvalidation.invalidate();this.sunlight.shadow.needsUpdate=true;this.renderer.shadowMap.enabled=b;this.sunlight.castShadow=b;this.scene.traverse(o=>{if(o instanceof THREE.Mesh){const ms=Array.isArray(o.material)?o.material:[o.material];for(const m of ms)m.needsUpdate=true;}});}
 sync(lab:RagdollLab,alpha:number,points:[V,V]|null){this.lab=lab;this.eyePoseRevision++;
 if(this.arena!==lab.arena){this.shadowInvalidation.invalidate();this.arena=lab.arena;const timber=this.arena==='timber';this.fort.group.visible=timber;if(timber)this.warmGrabOcclusion();this.grid.visible=!timber;this.floor.visible=!timber;this.floor.scale.set(1,1,1);this.floor.position.z=0;if(!timber)this.grassTiles.restore();this.terrainSurface.visible=timber;this.streamSurface.visible=timber;this.referenceGround.visible=timber;this.floor.updateMatrixWorld(true);this.terrainSurface.updateMatrixWorld(true);this.referenceGround.updateMatrixWorld(true);this.camera.far=timber?150:100;this.camera.updateProjectionMatrix();configureArenaSun(this.sunlight,this.arena,matchMedia('(pointer:coarse)').matches);(this.floor.material as THREE.MeshStandardMaterial).color.setHex(timber?0xb5af79:0x9eb59a);(this.scene.fog as THREE.Fog).near=timber?60:20;(this.scene.fog as THREE.Fog).far=timber?105:45;this.resetCamera();}
 this.activeFists.sync(this.fists,lab.fists,(m,w)=>{
 m.housing.visible=m.glove.visible=true;
 for(const [obj,a,b] of [[m.housing,w.previous,w.current],[m.glove,w.glovePrevious,w.gloveCurrent]] as const){obj.position.set(a.p.x+(b.p.x-a.p.x)*alpha,a.p.y+(b.p.y-a.p.y)*alpha,a.p.z+(b.p.z-a.p.z)*alpha);interpolateRotation(obj.quaternion,a.q,b.q,alpha,this.q);}
 const extension=w.extension;m.showReady(w.isReadyAt(extension));
 const scale=w.previousScale+(w.currentScale-w.previousScale)*alpha;const bounce=boingShape(w.boingAge),flight=w.outgoing?Math.sin(Math.PI*Math.min(1,extension/.65))*.11:0;
 const stretch=1+flight+.15*bounce;m.glove.scale.set(scale/Math.sqrt(stretch),scale/Math.sqrt(stretch),scale*stretch);if(w.boingAge<BOING_TIME)m.glove.rotateZ(.18*bounce);
 const start=new THREE.Vector3(0,0,.19).applyQuaternion(m.housing.quaternion).add(m.housing.position),end=new THREE.Vector3(0,0,-.16*scale*stretch).applyQuaternion(m.glove.quaternion).add(m.glove.position),delta=end.sub(start),n=delta.length();
 m.spring.visible=extension>.04&&n>.035;m.spring.position.copy(start);m.spring.quaternion.setFromUnitVectors(new THREE.Vector3(0,0,1),delta.normalize());m.spring.scale.set(1,1,Math.max(.01,n));
 },m=>{m.housing.visible=m.glove.visible=m.spring.visible=false;});
 this.activeBats.sync(this.bats,lab.weapons,(model,w)=>{model.group.visible=true;const a=w.previous,b=w.current;model.group.position.set(a.p.x+(b.p.x-a.p.x)*alpha,a.p.y+(b.p.y-a.p.y)*alpha,a.p.z+(b.p.z-a.p.z)*alpha);interpolateRotation(model.group.quaternion,a.q,b.q,alpha,this.q);
 // A fixed grip shares its hand anchor. Interpolate that anchor directly
 // while attached; retain physical shaft orientation and all loose-body poses.
 if(w.joint){const h=w.hand.previous,H=w.hand.current;model.group.position.set(h.p.x+(H.p.x-h.p.x)*alpha,h.p.y+(H.p.y-h.p.y)*alpha,h.p.z+(H.p.z-h.p.z)*alpha);}
 model.update(w.charge);},model=>{model.group.visible=false;});
 const colorDirty=this.lastParts!==lab.parts||this.lastCount!==lab.parts.length||this.lastSelected!==this.selected;for(const arr of Object.values(this.lookup))arr.length=0;for(const e of this.eyes)e.root.visible=false;
 let propsChanged=false;
 for(const [part,mesh] of this.propMeshes)if(lab.propOfBody(part.body.handle)!==part){
  this.scene.remove(mesh);
  if(part.def.name==='Wood fragment'||part.def.name==='Barrel fragment')mesh.geometry.dispose();
  this.propMeshes.delete(part);this.propFrames.delete(part);propsChanged=true;
 }
 for(const part of lab.props){
  const fragment=part.def.name==='Wood fragment'||part.def.name==='Barrel fragment';
  let mesh=this.propMeshes.get(part);
  if(!mesh){
   mesh=part.def.name==='Barrel fragment'&&part.shell?makeBarrelFragment(part.shell):part.def.name==='Wood fragment'&&part.shell?makeCrateFragment(part.shell):makeArenaProp(part.def.name==='Barrel'?'barrel':part.def.name==='Crate'?'crate':part.def.name==='Log'?(lab.destruction.isImpactLog(part)?'impact-log':'log'):part.def.name==='Swing ram'?'ram':part.def.name.endsWith('lever')?'lever':'block');
   this.propMeshes.set(part,mesh);this.scene.add(mesh);propsChanged=true;
  }
  const a=part.previous,b=part.current,frame=this.propFrames.get(part);
  if(frame&&sameInterpolationFrame(frame,a,b,alpha))continue;
  mesh.position.set(a.p.x+(b.p.x-a.p.x)*alpha,a.p.y+(b.p.y-a.p.y)*alpha,a.p.z+(b.p.z-a.p.z)*alpha);
  interpolateRotation(mesh.quaternion,a.q,b.q,alpha,this.q);
  if(fragment&&part.shell)mesh.scale.setScalar(1);else mesh.scale.copy(part.def.size);
  mesh.updateMatrixWorld(true);
  if(frame){frame.a=a;frame.b=b;frame.alpha=alpha;}else this.propFrames.set(part,{a,b,alpha});
  if(fragment)this.fragmentBatch.moved(mesh);else this.propBatches.moved(mesh);
 }
 if(propsChanged){
  this.propBatches.begin();
  const fragments:THREE.Mesh[]=[];
  for(const [part,mesh] of this.propMeshes){
   if(part.def.name==='Wood fragment'||part.def.name==='Barrel fragment')fragments.push(mesh);else this.propBatches.instance(mesh);
  }
  this.fragmentBatch.configure(this.scene,fragments,this.renderer.extensions.has('WEBGL_multi_draw'));
 }
 this.bowmen.sync(lab,this.bowmanCombat,alpha);
 const socketsChanged=this.armSocketTopology(lab.joints),poseFrame=++this.armPoseFrame;
 this.bars.begin();this.ninjaWardrobe.begin();this.springWardrobe.begin();
 const stamp=++this.bodySyncStamp,dirtyMatrices=this.bodyMatricesDirty,hasPassive=lab.limpUnits.size>0;dirtyMatrices.clear();
 for(const p of lab.parts){
  const a=p.previous,b=p.current,d=p.def,shape=d.name.endsWith('foot')?'shoe':d.form,list=this.lookup[shape],m=this.batches[shape],i=list.length;
  const passive=hasPassive&&lab.limpUnits.has(p.unit),frame=passive?this.passiveFrames.get(p):undefined;
  const unchanged=!!frame&&frame.slot===i&&frame.stamp===stamp-1&&sameInterpolationFrame(frame,a,b,alpha);
  if(!unchanged){
   this.tmp.position.set(a.p.x+(b.p.x-a.p.x)*alpha,a.p.y+(b.p.y-a.p.y)*alpha,a.p.z+(b.p.z-a.p.z)*alpha);
   interpolateRotation(this.tmp.quaternion,a.q,b.q,alpha,this.q);
   const fitted=this.bowmen.drawPose(p);if(fitted){this.tmp.position.copy(fitted.position);this.tmp.quaternion.copy(fitted.quaternion);}
  }
  if(passive){
   if(frame){frame.a=a;frame.b=b;frame.alpha=alpha;frame.slot=i;frame.stamp=stamp;if(!unchanged){frame.position.copy(this.tmp.position);frame.quaternion.copy(this.tmp.quaternion);}}
   else this.passiveFrames.set(p,{a,b,alpha,slot:i,stamp,position:this.tmp.position.clone(),quaternion:this.tmp.quaternion.clone()});
  }
  const position=unchanged?frame.position:this.tmp.position,quaternion=unchanged?frame.quaternion:this.tmp.quaternion;
  const socketPose=this.armPoses.get(p);
  if(socketPose){
   if(!unchanged||socketPose.frame!==poseFrame-1){socketPose.position.copy(position);socketPose.quaternion.copy(quaternion);}
   socketPose.frame=poseFrame;socketPose.steady=unchanged;
  }
  if(d.name==='head'){
   const e=this.eyes[p.unit];e.root.visible=true;
   if(!unchanged){e.root.position.copy(position);e.root.quaternion.copy(quaternion);e.root.scale.setScalar(d.size.x/.5);}
   const face=lab.faces.get(p.unit);if(face)e.update(face,this.partColor(lab,p,p===this.selected));
   const team=lab.team(p.unit);this.bars.anchor(p.unit,position,d.size.y*.5+(this.isSpringTrickster(p)?.44:.20),team?TEAM_COLORS[team]:p.unit%2?0xd55444:0x367dd5);
  }
  const ninja=this.ninjaWardrobe.uses(d.name)&&this.isThunderSuit(p),spring=this.springWardrobe.uses(d.name)&&this.isSpringTrickster(p);
  const springTeam=spring?lab.team(p.unit):null;
  if(springTeam)this.springWardrobe.push(springTeam,p.unit,d.name,position,quaternion);
  if(!unchanged){
   if(unchanged){this.tmp.position.copy(position);this.tmp.quaternion.copy(quaternion);}
   if(d.form==='capsule')this.tmp.scale.set(d.size.x,d.size.y/2.5,d.size.z);else this.tmp.scale.copy(d.size);
   // The Bowman has a fully sculpted jerkin. Keep its generic body proxy
   // inside the cloth instead of drawing blue/red box corners through it.
   if(d.name==='torso'&&this.bowmanCombat?.units.get(p.unit)?.rig.get('torso')===p)this.tmp.scale.multiplyScalar(.77);
   if(d.name==='torso'||d.name.endsWith('foot')){
    if(this.powderCombat?.units.get(p.unit)?.rig.get(d.name)===p)this.tmp.scale.multiplyScalar(d.name==='torso'?.78:.75);
   }

   this.tmp.updateMatrix();
  }
  list.push(p);
  if(!unchanged){m.setMatrixAt(i,this.tmp.matrix);dirtyMatrices.add(shape);}
  if(ninja){
   const team=lab.team(p.unit),size=this.ninjaDimensions.get(d.name);
   if(team&&size)this.ninjaWardrobe.push(team,p.unit,d.name,position,quaternion,this.ninjaScale.set(d.size.x/size.x,d.size.y/size.y,d.size.z/size.z));
  }
  if(colorDirty)m.setColorAt(i,this.partColor(lab,p,p===this.selected));
 }
 for(const k of Object.keys(this.batches) as (Form|'shoe')[]){
  const m=this.batches[k];m.count=this.lookup[k].length;
  if(dirtyMatrices.has(k))markActiveInstances(m.instanceMatrix,m.count);
  if(colorDirty&&m.instanceColor)markActiveInstances(m.instanceColor,m.count);
 }
 this.ninjaWardrobe.finish();
 this.springWardrobe.finish();
 // Interpolate every active socket, but keep invariant topology, sizes,
 // and colors out of the hot path unless an actual rig or tint changed.
 const teamsChanged=this.armSocketTeams(lab),tintDirty=colorDirty||socketsChanged||teamsChanged;
 let jointCount=0,jointMatricesChanged=false;
 for(const {j,radius,shoulderOffset,a,b} of this.armSockets){
  const same=!socketsChanged&&a.frame===poseFrame&&b.frame===poseFrame&&a.steady&&b.steady;
  if(!same){
   this.interpolateSocket(j.a,j.la,this.anchorA,alpha,a);
   this.interpolateSocket(j.b,j.lb,this.anchorB,alpha,b);
   this.tmp.position.copy(this.anchorA).lerp(this.anchorB,.5);
   if(shoulderOffset){
    const q=a.frame===poseFrame?a.quaternion:interpolateRotation(this.anchorQ,j.a.previous.q,j.a.current.q,alpha,this.anchorQ2);
    this.anchorA.set(shoulderOffset,0,0).applyQuaternion(q);
    this.tmp.position.add(this.anchorA);
   }
   this.tmp.scale.setScalar(radius);this.tmp.quaternion.identity();this.tmp.updateMatrix();this.armJoints.setMatrixAt(jointCount,this.tmp.matrix);
   jointMatricesChanged=true;
  }
  if(tintDirty)this.armJoints.setColorAt(jointCount,this.partColor(lab,j.b,j.b===this.selected||j.a===this.selected));
  jointCount++;
 }
 this.armJoints.count=jointCount;if(jointMatricesChanged)markActiveInstances(this.armJoints.instanceMatrix,jointCount);if(tintDirty&&this.armJoints.instanceColor)markActiveInstances(this.armJoints.instanceColor,jointCount);
 this.footmen.sync(lab,alpha);this.powderVisuals.sync(lab,this.powderCombat,alpha);
 this.bloodClothing?.sync(lab,alpha);
 this.lastParts=lab.parts;this.lastCount=lab.parts.length;this.lastSelected=this.selected;
 if(this.dots.visible){let i=0;this.tmp.scale.setScalar(1);this.tmp.quaternion.identity();for(const j of lab.joints)if(!lab.sinkingUnits.has(j.a.unit))for(const p of lab.endpoints(j)){this.tmp.position.copy(p);this.tmp.updateMatrix();this.dots.setMatrixAt(i,this.tmp.matrix);const old=this.jointPicks[i]??{part:j.b,point:new THREE.Vector3(),label:''};old.part=j.b;old.point.set(p.x,p.y,p.z);old.label='Dummy '+(j.b.unit+1)+' '+j.def.name+' joint';this.jointPicks[i++]=old;}this.jointPicks.length=i;this.dots.count=i;markActiveInstances(this.dots.instanceMatrix,i);}
 this.tether.visible=points!==null;if(points){const a=this.tether.geometry.getAttribute('position');a.setXYZ(0,points[0].x,points[0].y,points[0].z);a.setXYZ(1,points[1].x,points[1].y,points[1].z);a.needsUpdate=true;}
 if(this.debug.visible){const {vertices,colors}=lab.world.debugRender(),g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(vertices,3));const rgb=new Float32Array(colors.length/4*3);for(let i=0,j=0;i<colors.length;i+=4,j+=3){rgb[j]=colors[i];rgb[j+1]=colors[i+1];rgb[j+2]=colors[i+2];}g.setAttribute('color',new THREE.BufferAttribute(rgb,3));this.debug.geometry.dispose();this.debug.geometry=g;}
 }
 render(now:number){this.refreshPixelRatio();if(this.streamSurface.visible)this.creekFinish.atTime(now);const dt=this.lastFrame?Math.min(.05,(now-this.lastFrame)/1000):0;this.lastFrame=now;this.fort.updateRopes(!!this.lab?.destruction.logsReleased,dt);if(this.held===null&&this.keys.size){const m=cameraMove(this.camera,this.controls.target,this.keys,dt);this.camera.position.add(m);this.controls.target.add(m);}if(this.held!==null)this.updateTarget();this.controls.update();this.refreshPlacement();for(const b of this.bursts)if(b.mesh.visible){b.age+=dt;const t=b.age/.24;b.mesh.visible=t<1;b.mesh.quaternion.copy(this.camera.quaternion);
  if(b.directPunch){
   const f=this.screenStrike.copy(b.direction).applyQuaternion(this.burstCameraQ.copy(this.camera.quaternion).invert());
   // Camera-aligned strikes have no reliable screen direction. Reduced
   // motion keeps the familiar, non-directional short impact instead.
   const directional=!this.reducedMotion.matches&&f.x*f.x+f.y*f.y>.12**2;
   b.mesh.geometry=directional?this.punchFlash:this.burstRing;
   if(directional)b.mesh.rotateZ(Math.atan2(f.y,f.x));
  }
  b.mesh.scale.setScalar(.35+t*(b.power>=18?2.5:1.5));b.mesh.material.opacity=Math.max(0,1-t);}
 for(const c of this.springComics)if(c.sprite.visible){c.age+=dt;const t=c.age/.56;c.sprite.visible=t<1;const pop=1.65*(.4+.6*Math.min(1,t*8))*(1+.10*Math.sin(t*Math.PI));c.sprite.scale.set(pop,pop*.50,1);c.sprite.position.y+=dt*.32;c.sprite.material.opacity=Math.min(1,Math.max(0,(1-t)*4));}
 this.bars.sync(this.camera.quaternion);this.thunderFX.sync(dt);this.knightParryFX.sync(dt);this.swordSweeps.sync(dt);this.spawnFX.update(dt);this.timberFX.update(dt);this.creekRipples.update(dt);const offset=this.reducedMotion.matches?this.shakeVector.set(0,0,0):this.timberFX.shakeOffset(this.shakeVector).applyQuaternion(this.camera.quaternion);if(this.held===null)this.camera.position.add(offset);
 // Off-camera props can still cast an on-camera shadow. Cull individual
 // instance submissions only for the normal no-shadow render path.
 if(this.arena==='timber'){this.fort.tiles.sync(this.camera,this.renderer.shadowMap.enabled);this.grassTiles.sync(this.camera,this.renderer.shadowMap.enabled);}
 this.propBatches.finish(this.renderer.shadowMap.enabled?undefined:this.camera);
 this.rigTier.render(this.renderer,this.scene,this.camera,this.renderQuality==='50');if(this.held===null){this.camera.position.sub(offset);this.camera.updateMatrixWorld(true);}}
}
