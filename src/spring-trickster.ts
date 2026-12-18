import type {Team} from './ragdoll.ts';

// Harlequin work clothes, not armor. Team-themed but intentionally
// mismatched sleeves and stockings set it apart from the Thunder suit.
export function springTricksterColor(name:string,team:Team){
 const red=team==='red';
 if(name==='head'||name.endsWith('hand'))return undefined;
 if(name.startsWith('left')&&name.endsWith('arm'))return red?0xa35f38:0x527b65;
 if(name.startsWith('right')&&name.endsWith('arm'))return red?0x873254:0x2d617d;
 if(name==='pelvis'||name.endsWith('foot'))return red?0x49283a:0x223d50;
 if(name.startsWith('left')&&(name.endsWith('thigh')||name.endsWith('shin')))return red?0x875340:0x436d67;
 if(name.startsWith('right')&&(name.endsWith('thigh')||name.endsWith('shin')))return red?0x693851:0x386482;
 return red?0x813b4b:0x356077;
}
