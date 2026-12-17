// Pooled visuals start hidden. Visit real occupied slots and retire only
// previously active slots that disappeared. Do not reorder scene children,
// retain weapon bodies, or touch the simulation's ownership maps.
export class ActiveVisualSlots{
 private active=new Set<number>();
 sync<M,W>(slots:readonly M[],items:ReadonlyMap<number,W>,update:(model:M,weapon:W)=>void,hide:(model:M)=>void){
  for(const index of this.active)if(!items.has(index)){
   hide(slots[index]);this.active.delete(index);
  }
  for(const [index,weapon] of items){
   if(!Number.isInteger(index)||index<0||index>=slots.length)continue;
   this.active.add(index);update(slots[index],weapon);
  }
 }
}
