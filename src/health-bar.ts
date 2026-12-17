import type * as THREE from 'three';
type HealthBar={group:THREE.Group;fill:THREE.Mesh};
// Display only; the match remains the sole authority on HP and capacity.
export function updateHealthBar(bar:HealthBar,hp:number|undefined,maxHp:number|undefined){
 const valid=typeof hp==='number'&&Number.isFinite(hp)&&hp>0;
 bar.group.visible=valid;
 const capacity=typeof maxHp==='number'&&Number.isFinite(maxHp)&&maxHp>0?maxHp:100;
 const fraction=valid?Math.min(1,hp!/capacity):0;
 bar.fill.scale.x=fraction;bar.fill.position.x=-.36*(1-fraction);
}
export function updateHealthBars(bars:readonly HealthBar[],health:readonly number[]|null,maxHealth:readonly number[]|null=null){
 for(let i=0;i<bars.length;i++)updateHealthBar(bars[i],health?.[i],maxHealth?.[i]);
}
