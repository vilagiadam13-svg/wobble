import type {Group} from 'three';
export const BOW_RISER_X:number;
export const BOW_TIPS: [number,number,number][];
export function createBowman(team?:'red'|'blue'):{root:Group;mounts:Map<string,Group>;weapon:Group;setPose:(pose?:'ready'|'draw')=>void;dispose:()=>void};
