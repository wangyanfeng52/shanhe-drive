import * as THREE from 'three';

// All text and pictograms are rasterised locally once, including the speed digits.
function printFace(kind, label) {
  const scenic=kind==='scenic', limit=kind==='limit';
  const canvas=document.createElement('canvas');
  const w=canvas.width=scenic?1344:limit?512:288;
  const h=canvas.height=scenic?400:limit?512:368;
  const ctx=canvas.getContext('2d');
  const white='#fffefa', black='#12171b', yellow='#ffcc18';
  function polygon(points){
    ctx.beginPath();
    for(const [x,y] of points) ctx.lineTo(x,y);
    ctx.closePath();ctx.fill();
  }
  function circle(x,y,r){
    ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fill();
  }
  function border(m,r,line,color) {
    ctx.beginPath();
    ctx.moveTo(m+r,m);ctx.arcTo(w-m,m,w-m,h-m,r);
    ctx.arcTo(w-m,h-m,m,h-m,r);ctx.arcTo(m,h-m,m,m,r);
    ctx.arcTo(m,m,w-m,m,r);
    ctx.lineWidth=line;
    ctx.strokeStyle=color;
    ctx.stroke();
  }
  if(scenic){
    ctx.fillStyle='#80432b'; ctx.fillRect(0,0,w,h);
    border(21,23,14,white);
    // A double peak and the negative space of a river valley.
    ctx.fillStyle=white;
    circle(266,124,29);
    polygon([[72,267],[175,111],[238,204],[220,226],[174,161],[119,247],[201,247],[184,267]]);
    polygon([[187,267],[269,167],[344,267]]);
    ctx.fillRect(74,280,270,12);
    ctx.fillRect(382,76,7,248);
    polygon([[1128,185],[1210,87],[1292,185],[1292,232],[1231,168],[1231,311],
      [1189,311],[1189,168],[1128,232]]);
    const name=String(label||'景区').trim();
    ctx.textAlign='center';
    ctx.textBaseline='middle';
    ctx.font='700 165px "Microsoft YaHei","PingFang SC","Noto Sans CJK SC",sans-serif';
    const metrics=ctx.measureText(name);
    const bias=(metrics.actualBoundingBoxAscent-metrics.actualBoundingBoxDescent)*.5||0;
    ctx.fillText(name,758,201+bias,680);
  }else if(limit){
    ctx.fillStyle='#dc2827';ctx.fillRect(0,0,w,h);
    ctx.fillStyle=white;circle(256,256,204);
    ctx.fillStyle=black;ctx.textAlign='center';ctx.textBaseline='middle';
    ctx.font='bold 262px Arial';ctx.fillText(String(label||80),256,269,342);
  }else{
    ctx.fillStyle=black;ctx.fillRect(0,0,w,h);
    border(10,6,9,yellow);
    ctx.fillStyle=yellow;
    if(kind==='left'){ctx.translate(w,0);ctx.scale(-1,1);}
    polygon([[38,39],[139,39],[250,184],[139,329],[38,329],[150,184]]);
  }
  const texture=new THREE.CanvasTexture(canvas);
  texture.colorSpace=THREE.SRGBColorSpace;
  texture.minFilter=THREE.LinearMipmapLinearFilter;
  texture.anisotropy=4;
  return texture;
}

// Rounded aluminium plate, rear clamps and galvanised posts. One opaque metal mesh,
// one reflective front with its own UVs. The local camera side is +Z.
function makeSign(kind,label){
  const scenic=kind==='scenic', limit=kind==='limit';
  const w=scenic?4.2:limit?.94:.72,h=scenic?1.25:limit?.94:.92;
  const y=scenic?2.475:limit?2.1:1.35;
  const corner=scenic?.116:limit?w/2:.032,depth=scenic?.049:.034;
  const xyz=[],color=[],triangles=[],angle=Math.PI*.5;
  const steel=[0x9da5a7,0xa9b2b4,0xb1babc,0xc5cccb,0xb3babe,0x949ea3];
  const colors=new Map();
  function face(hex,...points){
    const i=xyz.length/3;
    let col=colors.get(hex);
    if(!col)colors.set(hex,col=new THREE.Color(hex).toArray());
    for(const p of points){xyz.push(...p);color.push(...col)}
    triangles.push(i,i+1,i+2);
    if(points.length===4)triangles.push(i,i+2,i+3);
  }
  function bar(x,y,z,a,b,d) {
    const l=x-a/2,r=x+a/2,L=y-b/2,H=y+b/2,f=z+d/2,B=z-d/2;
    const u=[l,L,f],v=[r,L,f],p=[r,H,f],q=[l,H,f];
    const U=[l,L,B],V=[r,L,B],P=[r,H,B],Q=[l,H,B];
    face(steel[4],u,v,p,q);face(steel[1],V,U,Q,P);
    face(steel[1],U,u,q,Q);face(steel[3],v,V,P,p);
    face(steel[2],p,P,Q,q);face(steel[5],U,V,v,u);
  }
  function post(x,z,r,lo,hi,n){
    for(let j=0;j<n;j++){
      const pt=(i,v)=>[x+r*Math.sin(4*angle*i/n),v,z+r*Math.cos(4*angle*i/n)];
      face(steel[1],pt(j,lo),pt(j+1,lo),pt(j+1,hi),pt(j,hi));
      face(steel[3],[x,hi,z],pt(j,hi),pt(j+1,hi));
    }
  }
  const outline=[],N=limit?12:5;
  for(let j=0;j<4;j++) for(let i=0;i<(limit?N:N+1);i++){
    const t=angle*(j+i/N);
    const x=(j===0||j===3?1:-1)*(w/2-corner)+corner*Math.cos(t);
    const v=y+(j<2?1:-1)*(h/2-corner)+corner*Math.sin(t);
    outline.push([x,v,0]);
  }
  const platePositions=[0,y,0],uv=[.5,.5],frontIndex=[];
  for(let i=0;i<outline.length;i++){
    const j=(i+1)%outline.length,a=outline[i],b=outline[j];
    const A=[a[0],a[1],-depth],B=[b[0],b[1],-depth];
    face(steel[3],a,A,B,b);
    face(steel[1],[0,y,-depth],B,A);
    platePositions.push(...a); uv.push(.5+a[0]/w,.5+(a[1]-y)/h);
    frontIndex.push(0,i+1,j+1);
  }
  const r=scenic?.072:.048, z=-depth-.035-r;
  for(const x of scenic?[-1.19,1.19]:[0]){
    post(x,z,r,0,y+.36*h,10);
    post(x,z,r*1.55,0,.16,8);
    for(const side of [-1,1]) {
      bar(x,y+side*h*.24,z-r*.72,r*2.5,.093,r);
    }
  }
  for(const side of [-1,1]){
    bar(0,y+side*h*.24,-depth-.018,w*(limit?.71:.9),.061,.036);
  }
  const base=new THREE.BufferGeometry();
  base.setAttribute('position',new THREE.Float32BufferAttribute(xyz,3));
  base.setAttribute('color',new THREE.Float32BufferAttribute(color,3));
  base.setIndex(triangles);
  base.computeVertexNormals();
  const support=new THREE.Mesh(base,new THREE.MeshLambertMaterial({vertexColors:true}));
  support.castShadow=true;
  const front=new THREE.BufferGeometry();
  front.setAttribute('position',new THREE.Float32BufferAttribute(platePositions,3));
  front.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  front.setIndex(frontIndex);
  front.computeVertexNormals();
  const panel=new THREE.Mesh(front,new THREE.MeshBasicMaterial({map:printFace(kind,label)}));
  const group=new THREE.Group();
  group.name='road-sign-'+kind;
  group.add(support,panel);
  return group;
}

// Repeated chevrons share buffers and texture. No remote assets or font requests.
const templates=new Map();
export function roadSign(kind,label){
  if(!['scenic','limit','left','right'].includes(kind))throw new RangeError('Unknown road sign '+kind);
  if(kind==='scenic')return makeSign(kind,label);
  const key=kind+'-'+(label??'');
  if(!templates.has(key))templates.set(key,makeSign(kind,label));
  return templates.get(key).clone();
}

