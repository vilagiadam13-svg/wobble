// Meter-scale, per-rigid-body local geometry. No collision or damage behavior.
export const RIG=[
 ['pelvis','box',[0,1.22,0],[.54,.28,.32]],['torso','box',[0,1.64,0],[.57,.57,.30]],['head','ball',[0,2.23,0],[.50,.50,.50]],
 ...[-1,1].flatMap(s=>{const side=s<0?'left':'right';return [
 [side+' upper arm','capsule',[s*.39,1.575,0],[.18,.45,.18]], [side+' forearm','capsule',[s*.39,1.1625,0],[.15,.375,.15]], [side+' hand','ball',[s*.39,.88,0],[.18,.18,.18]],
 [side+' thigh','capsule',[s*.16,.925,0],[.22,.55,.22]], [side+' shin','capsule',[s*.16,.425,0],[.18,.45,.18]], [side+' foot','box',[s*.16,.10,.075],[.22,.20,.38]]];})];
const steel=0x9aa9b1,light=0xbfcbd0,dark=0x66757d,edge=0xc4c9c4,inside=0x42494d,iron=0x78838a,leather=0x584638,wood=0x85603c;
const colors=(a,b,i)=>i%3===0?a:b;
function mesh(id,part,kind){return {id,part,kind,vertices:[],faces:[],colors:[]};}
function add(m,v){m.vertices.push(v);return m.vertices.length-1;}
function tri(m,a,b,c,col){m.faces.push([a,b,c]);m.colors.push(col);}
function quad(m,a,b,c,d,col){tri(m,a,b,c,col);tri(m,a,c,d,col);}
function patch(m,points,faces,color,inner){
 // Each shell patch is an independent closed solid: outer, inner, boundary rim.
 const o=points.map(p=>add(m,p)),u=points.map(p=>add(m,inner(p)));
 const edges=new Map();for(let i=0;i<faces.length;i++){
  const [a,b,c]=faces[i],col=Array.isArray(color)?color[i]:color;tri(m,o[a],o[b],o[c],col);tri(m,u[a],u[c],u[b],inside);
  for(const [x,y] of [[a,b],[b,c],[c,a]]){const k=x<y?x+'/'+y:y+'/'+x;if(edges.has(k))edges.delete(k);else edges.set(k,[x,y]);}
 }for(const [a,b] of edges.values())quad(m,o[b],o[a],u[a],u[b],edge);
}
function ringMesh(m,rings,palette,caps=true){const n=rings[0].length,ids=rings.map(r=>r.map(p=>add(m,p)));
 for(let k=0;k<ids.length-1;k++)for(let i=0;i<n;i++){const j=(i+1)%n;quad(m,ids[k][i],ids[k][j],ids[k+1][j],ids[k+1][i],Array.isArray(palette)?palette[(i+k)%palette.length]:palette);}
 if(caps)for(const [k,reverse] of [[0,true],[ids.length-1,false]]){const r=rings[k],c=add(m,r.reduce((s,p)=>s.map((v,i)=>v+p[i]/n),[0,0,0]));for(let i=0;i<n;i++){const j=(i+1)%n;tri(m,c,ids[k][reverse?j:i],ids[k][reverse?i:j],Array.isArray(palette)?palette[0]:palette);}}
}
const circle=(n,rx,rz,y,c=[0,0,0])=>Array.from({length:n},(_,i)=>{const a=-i*2*Math.PI/n;return [c[0]+Math.cos(a)*rx,c[1]+y,c[2]+Math.sin(a)*rz];});
function cylinder(m,y0,y1,rx0,rx1,rz0,rz1,c,col,n=8){ringMesh(m,[circle(n,rx0,rz0,y0,c),circle(n,rx1,rz1,y1,c)],col);}
function box(m,c,s,col){const [x,y,z]=s.map(v=>v/2),[a,b,d]=c;ringMesh(m,[-y,y].map(h=>[[a-x,b+h,d+z],[a+x,b+h,d+z],[a+x,b+h,d-z],[a-x,b+h,d-z]]),col);}
function roundedBox(m,s,col){const [x,y,z]=s.map(v=>v/2),r=Math.min(x,y,z)*.20;const oct=(X,Z,h)=>[[-X+r,h,Z],[X-r,h,Z],[X,h,Z-r],[X,h,-Z+r],[X-r,h,-Z],[-X+r,h,-Z],[-X,h,-Z+r],[-X,h,Z-r]];ringMesh(m,[oct(x-r*.5,z-r*.5,-y),oct(x,z,-y+r),oct(x,z,y-r),oct(x-r*.5,z-r*.5,y)],col);}
function orb(m,c,r,col,n=12,lat=8){
 const rings=[];for(let i=1;i<lat;i++){const t=Math.PI*i/lat;rings.push(Array.from({length:n},(_,j)=>{const a=-j*Math.PI*2/n;return [c[0]+r[0]*Math.sin(t)*Math.cos(a),c[1]-r[1]*Math.cos(t),c[2]+r[2]*Math.sin(t)*Math.sin(a)];}));}
 ringMesh(m,rings,col,false);const base=m.vertices.length-rings.length*n;
 const lo=add(m,[c[0],c[1]-r[1],c[2]]),hi=add(m,[c[0],c[1]+r[1],c[2]]);for(let i=0;i<n;i++){const j=(i+1)%n;tri(m,lo,base+j,base+i,col);const k=base+(rings.length-1)*n;tri(m,hi,k+i,k+j,col);}
}
function capsule(m,s,col){const r=s[0]/2,h=s[1]/2-r,n=12,rings=[];for(let i=1;i<=4;i++){const a=Math.PI*i/8;rings.push(circle(n,r*Math.sin(a),s[2]/2*Math.sin(a),-h-r*Math.cos(a)));}for(let i=0;i<4;i++){const a=Math.PI*i/8;rings.push(circle(n,r*Math.cos(a),s[2]/2*Math.cos(a),h+r*Math.sin(a)));}ringMesh(m,rings,col,false);const base=m.vertices.length-rings.length*n,lo=add(m,[0,-s[1]/2,0]),hi=add(m,[0,s[1]/2,0]);for(let i=0;i<n;i++){const j=(i+1)%n;tri(m,lo,base+j,base+i,col);const k=base+(rings.length-1)*n;tri(m,hi,k+i,k+j,col);}}
function rivet(m,x,y,z){orb(m,[x,y,z],[.013,.013,.008],edge,6,3);}
function helmet(){const m=mesh('bucket-shell','head','armor');
 const oct=[[-.235,.305],[.235,.305],[.321,.205],[.321,-.175],[.235,-.298],[-.235,-.298],[-.321,-.175],[-.321,.205]];
 const rings=[[.76,.325],[.96,.270],[1,.17],[1.035,.137],[1.025,.112],[1,-.018],[.97,-.258]],pts=rings.flatMap(([s,y])=>oct.map(([x,z])=>[x*s,y,z*s])),f=[],c=[];
 for(let k=0;k<rings.length-1;k++)for(let i=0;i<8;i++){if(k>=4&&i===0)continue;const j=(i+1)%8,a=k*8+i,b=k*8+j,d=(k+1)*8+i,e=(k+1)*8+j;f.push([a,d,e],[a,e,b]);const shade=k===0?light:k===2?iron:k===3?light:steel;c.push(shade,shade);}
 const top=pts.length;pts.push([0,.342,0]);for(let i=0;i<8;i++){f.push([top,i,(i+1)%8]);c.push(colors(light,steel,i));}
 patch(m,pts,f,c,p=>[p[0]*.936,p[1]>.26?p[1]-.018:p[1],p[2]*.936]);
 for(const x of [-.212,.212])rivet(m,x,.155,.299);
 return m;
}
function faceplate(){const m=mesh('faceplate','head','armor');
 const p=[[-.235,-.024,.306],[-.218,-.244,.309],[0,-.268,.341],[.218,-.244,.309],[.235,-.024,.306],[0,-.024,.341],[0,-.135,.341]],f=[[0,1,6],[1,2,6],[2,3,6],[3,4,6],[4,5,6],[5,0,6]];
 patch(m,p,f,[steel,steel,light,light,light,steel],a=>[a[0],a[1],a[2]-.023]);for(const x of [-.202,.202])for(const y of [-.055,-.211])rivet(m,x,y,.314);return m;
}
function cuirass(front){const m=mesh(front?'breastplate':'backplate','torso','armor'),s=front?1:-1;
 const outline=[[-.237,-.263,.187],[.237,-.263,.187],[.309,-.115,.175],[.318,.155,.166],[.231,.269,.182],[.115,.230,.199],[-.115,.230,.199],[-.231,.269,.182],[-.318,.155,.166],[-.309,-.115,.175]];
 const pts=outline.map(([x,y,z])=>[x,y,s*z]);
 for(const [x,y] of outline){const X=x*.89;pts.push([X,y*.89,s*((front?.247:.225)-Math.abs(X)*.145)]);}
 const ridge=s*(front?.247:.225);pts.push([0,-.234,ridge],[0,.015,ridge],[0,.208,ridge]);
 const f=[],cs=[];const t=(a,b,c,color)=>{f.push(s>0?[a,b,c]:[a,c,b]);cs.push(color);};
 for(let i=0;i<10;i++){const j=(i+1)%10;t(i,j,10+j,iron);t(i,10+j,10+i,edge);}
 // Broad left/right facets, centered ridge, inset bevel: no random triangle colors.
 const right=[20,11,12,13,14,15,22],left=[22,16,17,18,19,10,20];
 for(const [poly,c] of [[right,0xaab8be],[left,0x9caab1]])for(let i=0;i<poly.length-1;i++)t(21,poly[i],poly[i+1],c);
 // Top/bottom seam triangles close the remaining inner outline.
 t(20,10,11,steel);t(22,15,16,steel);
 patch(m,pts,f,cs,p=>[p[0],p[1],p[2]-s*.014]);
 if(front)for(const x of [-.19,.19])for(const y of [-.211,.195])rivet(m,x,y,.209);
 return m;
}
function shoulder(side){const s=side==='left'?-1:1,m=mesh(side+'-pauldron',side+' upper arm','armor');
 // Shoulder coverage faces outward; narrow inner edge leaves the torso/neck clear.
 const layer=(yTop,yLow,rt,rb,col)=>{const n=6,p=[],f=[];for(const [y,r] of [[yTop,rt],[yLow,rb]])for(let i=0;i<=n;i++){const a=-Math.PI*.56+i*Math.PI*1.12/n;p.push([s*Math.cos(a)*r,y,Math.sin(a)*r*.90]);}for(let i=0;i<n;i++){const a=i,b=i+1,c=i+n+2,d=i+n+1;f.push([a,d,c],[a,c,b]);}patch(m,p,f,col,q=>[q[0]*.87,q[1],q[2]*.87]);};
 layer(.243,.105,.099,.206,light);layer(.101,.019,.182,.193,steel);layer(.016,-.060,.173,.165,iron);return m;
}
function bracer(side){const m=mesh(side+'-bracer',side+' forearm','armor'),n=8,p=[...circle(n,.096,.102,-.135),...circle(n,.119,.122,.128)],f=[];
 for(let i=0;i<n;i++){const j=(i+1)%n;f.push([i,j,j+n],[i,j+n,i+n]);}patch(m,p,f,f.map((_,i)=>colors(light,steel,i)),q=>[q[0]*.82,q[1],q[2]*.82]);return m;}
function sword(){const m=mesh('footman-sword','right hand','weapon');
 cylinder(m,-.125,.105,.039,.037,.039,.037,[0,0,0],leather,8);cylinder(m,-.165,-.128,.054,.047,.054,.047,[0,0,0],iron,8);
 box(m,[0,.111,0],[.31,.048,.077],iron);const ring=(y,w,d)=>[[-w,y,0],[0,y,d],[w,y,0],[0,y,-d]];
 ringMesh(m,[ring(.134,.075,.026),ring(.727,.052,.019)],[steel,light,steel,light],false);const base=m.vertices.length-8,t=add(m,[0,.955,0]);for(let i=0;i<4;i++)tri(m,base+4+i,base+4+(i+1)%4,t,colors(light,steel,i));tri(m,base,base+2,base+1,iron);tri(m,base,base+3,base+2,iron);return m;}
function shield(team){const m=mesh('heraldic-shield','left hand','weapon');
 const outline=[[0,-.46],[.25,-.28],[.35,-.06],[.39,.31],[.34,.46],[-.34,.46],[-.39,.31],[-.35,-.06],[-.25,-.28]],n=outline.length;
 const front=outline.map(([x,y])=>[x*.88,y*.89,.191]),rim=outline.map(([x,y])=>[x,y,.166]),back=outline.map(([x,y])=>[x,y,.116]);
 const a=front.map(p=>add(m,p)),b=rim.map(p=>add(m,p)),c=back.map(p=>add(m,p)),fc=add(m,[0,0,.191]),bc=add(m,[0,0,.116]);for(let i=0;i<n;i++){const j=(i+1)%n;quad(m,a[i],b[i],b[j],a[j],edge);quad(m,b[i],c[i],c[j],b[j],wood);tri(m,fc,a[i],a[j],team);tri(m,bc,c[j],c[i],wood);}
 // Metal emblem: stylized split lily with a central spear-shaped petal.
 // Logo is partitioned into three simple convex petals, central stem and base.
 const logo=(ps)=>{const ids=ps.map(([x,y])=>add(m,[x,y,.196]));for(let i=1;i<ids.length-1;i++)tri(m,ids[0],ids[i],ids[i+1],0xe8ddbd);};
 logo([[-.028,.04],[-.054,.146],[0,.27],[.054,.146],[.028,.04]]);logo([[-.028,.04],[-.029,-.135],[.029,-.135],[.028,.04]]);
 logo([[.029,-.042],[.09,.12],[.15,.093],[.135,.018],[.060,-.042]]);logo([[-.029,-.042],[-.060,-.042],[-.135,.018],[-.15,.093],[-.09,.12]]);
 logo([[0,-.214],[.066,-.174],[.029,-.135],[-.029,-.135],[-.066,-.174]]);
 for(const [x,y] of outline.filter((_,i)=>i%2===0))rivet(m,x*.94,y*.945,.179);
 box(m,[0,.125,.055],[.065,.048,.122],iron);box(m,[0,-.125,.055],[.065,.048,.122],iron);box(m,[0,0,0],[.065,.25,.056],leather);return m;
}
function cloth(team){const m=mesh('short-tabard','pelvis','trim');box(m,[0,.082,0],[.558,.077,.337],leather);box(m,[0,.083,.176],[.098,.080,.025],iron);const p=[[-.125,.048,.182],[.125,.048,.182],[.103,-.22,.197],[0,-.25,.204],[-.103,-.22,.197]],f=[[0,1,2],[0,2,3],[0,3,4]];patch(m,p,f,team,q=>[q[0],q[1],q[2]-.009]);return m;}
export function createKnight(team='blue'){
 const blue=team==='blue',accent=blue?0x315e9d:0x9c3536,skin=blue?0x9abbe1:0xe6a28d,body=blue?0x4d83cb:0xc34e46,pelvis=blue?0x315c9e:0x9b3735;
 const pieces=[];
 for(const [part,form,,size] of RIG){const m=mesh('body-'+part,part,'body'),color=part==='head'||part.endsWith('hand')?skin:part==='pelvis'?pelvis:body;if(form==='box')roundedBox(m,size,color);else if(form==='ball')orb(m,[0,0,0],size.map(x=>x/2),color,16,10);else capsule(m,size,color);pieces.push(m);}
 const eyes=mesh('wobbler-eyes','head','body');for(const x of [-.098,.098]){orb(eyes,[x,.045,.222],[.078,.093,.041],0xfff5dc,12,8);orb(eyes,[x,.045,.258],[.026,.032,.011],0x343b3c,10,6);}pieces.push(eyes);
 pieces.push(helmet(),faceplate(),cuirass(true),cuirass(false),shoulder('left'),shoulder('right'),bracer('left'),bracer('right'),cloth(accent),sword(),shield(accent));
 return {rig:RIG,pieces};
}
