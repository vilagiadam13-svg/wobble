// Type-only description of the approved V5 geometry source. Do not fork art.
export type KnightVec=[number,number,number];
export type KnightPiece={id:string;part:string;kind:'body'|'armor'|'weapon'|'trim';vertices:KnightVec[];faces:[number,number,number][];colors:number[]};
export type KnightRigEntry=[string,'box'|'ball'|'capsule',KnightVec,KnightVec];
export const RIG:KnightRigEntry[];
export function createKnight(team?:'red'|'blue'):{rig:KnightRigEntry[];pieces:KnightPiece[]};
