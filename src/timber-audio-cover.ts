import RAPIER from '@dimforge/rapier3d-compat';
import {TIMBER,type ArenaBlock} from './arena-layout.ts';
import {v,type RagdollLab,type V} from './ragdoll.ts';

export type AudioCover={gain:number;lowpass:number};
const WOOD:AudioCover={gain:.70,lowpass:2950};
const STONE:AudioCover={gain:.54,lowpass:1750};

function blockProfile(b:ArenaBlock):AudioCover|undefined{
 // Thin rails, twigs, flags, posts and floors don't make a closed wall.
 if(b.walkable||b.bridge||b.navIgnore||b.size.y<1.6||Math.max(b.size.x,b.size.z)<1.17||Math.min(b.size.x,b.size.z)<.135)return;
 if(b.shape==='cylinder'||b.shape==='cone')return;
 return b.shape==='rock'||b.tag?.startsWith('mine-')?STONE:WOOD;
}
export class TimberAudioCover{
 private world:RagdollLab['world']|null=null;
 private readonly cover=new Map<number,AudioCover>();
 private readonly ray=new RAPIER.Ray(v(0,0,0),v(0,0,-1));
 private readonly fixedCover=(c:RAPIER.Collider)=>this.cover.has(c.handle);
 query(lab:RagdollLab,listener:V,source:V):AudioCover|undefined{
  if(lab.arena!=='timber'||!lab.staticColliders.length)return;
  if(this.world!==lab.world){
   this.world=lab.world;this.cover.clear();
   for(const [i,c] of lab.staticColliders.entries()){
    const b=TIMBER.blocks[i],profile=b&&blockProfile(b);
    if(profile)this.cover.set(c.handle,profile);
   }
  }
  const dx=source.x-listener.x,dy=source.y-listener.y,dz=source.z-listener.z;
  const length=Math.hypot(dx,dy,dz);
  if(!Number.isFinite(length)||length<1.8||length>24)return;
  const d=this.ray.dir,o=this.ray.origin;
  d.x=dx/length;d.y=dy/length;d.z=dz/length;
  o.x=listener.x+d.x*.08;o.y=listener.y+d.y*.08;o.z=listener.z+d.z*.08;
  // Don't muffle a cue whose point lies on the near face we just hit.
  const hit=lab.world.castRay(this.ray,length-.33,false,undefined,undefined,undefined,undefined,this.fixedCover);
  return hit&&hit.timeOfImpact>.02?this.cover.get(hit.collider.handle):undefined;
 }
}
