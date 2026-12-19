import * as THREE from 'three';

// All lengths are metres. Each building is baked into a single vertex-coloured mesh.
// Small details on a plane are inset or raised, never coplanar with the plaster.
const PI = Math.PI, tau = 2 * PI, { sin, cos, tan } = Math;
const add = (a,b) => [a[0]+b[0],a[1]+b[1],a[2]+b[2]];
const mul = (a,k) => [a[0]*k,a[1]*k,a[2]*k];

const cross = (a,b) => [a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const unit = v => mul(v,1/Math.hypot(...v));
const ring = (r,y,t) => [r*sin(t),y,r*cos(t)];

function builder() {
  const positions=[], colors=[], indices=[], palette=new Map();
  let ox=0,oy=0,oz=0,c=1,s=0,k=1;
  function frame(x,y,z,angle,scale,draw) {
    const saved=[ox,oy,oz,c,s,k];
    ox+=k*(x*c+z*s); oy+=k*y; oz+=k*(z*c-x*s);
    const ct=cos(angle),st=sin(angle);
    [c,s]=[c*ct-s*st,s*ct+c*st]; k*=scale;
    draw();
    [ox,oy,oz,c,s,k]=saved;
  }
  function face(hex,a,b,d,e) {
    let rgb=palette.get(hex);
    if (!rgb) palette.set(hex,rgb=new THREE.Color(hex).toArray());
    const i=positions.length/3;
    for(const [x,y,z] of e?[a,b,d,e]:[a,b,d]) {
      positions.push(ox+k*(x*c+z*s),oy+k*y,oz+k*(z*c-x*s));
      colors.push(...rgb);
    }
    indices.push(i,i+1,i+2);
    if(e) indices.push(i,i+2,i+3);
  }
  function panel(col,x,y,z,w,h) {
    const a=x-w/2,b=x+w/2,lo=y-h/2,hi=y+h/2;
    face(col,[a,lo,z],[b,lo,z],[b,hi,z],[a,hi,z]);
  }
  function block(col,a,b,d,e,v) {
    const f=add(a,v),g=add(b,v),h=add(d,v),i=add(e,v);
    face(col,a,b,d,e);face(col,f,i,h,g);face(col,f,g,b,a);
    face(col,b,g,h,d);face(col,e,d,h,i);face(col,f,a,e,i);
  }
  function box(col,x,y,z,w,h,depth) {
    const a=x-w/2,b=x+w/2,lo=y-h/2,hi=y+h/2,front=z+depth/2;
    block(col,[a,lo,front],[b,lo,front],[b,hi,front],[a,hi,front],[0,0,-depth]);
  }
  function beam(col,a,b,width,depth=width) {
    const v=add(b,mul(a,-1));
    const tangent=unit(v);
    const normal=unit(cross(tangent,Math.abs(tangent[1])>0.9?[0,0,1]:[0,1,0]));
    const up=mul(cross(tangent,normal),depth/2);
    const perp=mul(normal,width/2);
    const p=add(add(a,up),perp),q=add(p,mul(up,-2)),r=add(q,mul(perp,-2)),t=add(r,mul(up,2));
    block(col,p,q,r,t,v);
  }
  // Stacked rings [height, radius, colour to next ring], with optional caps.
  function lathe(profile,n,caps=true) {
    const step=tau/n;
    for(let i=0;i<n;i++){
      const a=(i-.5)*step,b=a+step;
      for(let j=0;j<profile.length-1;j++){
        const [y,r,col]=profile[j], [Y,R]=profile[j+1];
        const p=ring(r,y,a),q=ring(r,y,b),t=ring(R,Y,a),u=ring(R,Y,b);
        if(R===0) face(col,p,q,t); else face(col,p,q,u,t);
        if(caps && j===0) face(col,[0,y,0],q,p);
        if(caps && j===profile.length-2 && R>0) face(col,[0,Y,0],t,u);
      }
    }
  }
  function radial(n,draw) {
    for(let i=0;i<n;i++) frame(0,0,0,i*tau/n,1,()=>draw(i));
  }
  function build(name) {
    const geo=new THREE.BufferGeometry();
    geo.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
    geo.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    geo.computeBoundingSphere();
    const mat=new THREE.MeshLambertMaterial({vertexColors:true,side:THREE.DoubleSide});
    const mesh=new THREE.Mesh(geo,mat);
    mesh.name=name+'-facades'; mesh.castShadow=mesh.receiveShadow=true;
    const group=new THREE.Group();
    group.name=name;
    group.add(mesh);
    return group;
  }
  return {frame,face,panel,box,beam,lathe,radial,build};
}

const lacquer=0xad3527, vermilion=0xcd4729, umber=0x633124, wood=0x853b25;
const eave=0x2c373f, grayTile=0x4a5961, ridge=0x63747a;
const green=0x22605a, gold=0xe9b355, stone=0xbdb4a1, white=0xeaddbf;

function lantern({frame,lathe},x,y,z,k=1) {
  frame(x,y,z,0,k,()=>lathe([[-.58,.025,gold],[-.37,.035,umber],[-.31,.14,gold],[-.25,.14,0xd9321b],
    [-.14,.245,0xf5481d],[.14,.245,0xe63619],[.25,.14,gold],[.31,.14,umber],[.5,.023]],8));
}

// Upturned corners have a separate radial curvature and a raised ridge cap.
function tiledRoof({face,radial},n,y,r,throat,h,bend,rich=false) {
  const slope=tan(PI/n);
  const bands=rich?[0,.22,.52,.79,1]:[0,.35,.75,1];
  const slices=rich?16:6;
  function at(t,u,dy=0) {
    const radius=r+(throat-r)*t;
    return [radius*u*slope,y+dy+h*(.21*t+.79*t*t)+bend*u**4*(1-t)**2,radius];
  }
  radial(n,()=>{
    for(let i=0;i<slices;i++) {
      const a=2*i/slices-1,b=2*(i+1)/slices-1;
      for(let j=1;j<bands.length;j++){
        const t=bands[j-1], v=bands[j];
        face([0x34424c,0x394850,0x41515a,0x34454e][i%4],at(t,a),at(t,b),at(v,b),at(v,a));
      }
      const p=at(0,a),q=at(0,b),l=at(0,a,-.13),m=at(0,b,-.13);
      face(i%2?grayTile:ridge,l,m,q,p);
      face(umber,m,l,[0,y-.13,0]);
    }
    const path=[-.087,...bands];
    for(let i=1;i<path.length;i++){
      const a=path[i-1],b=path[i];
      const outer=t=>at(t,1,.115+(t<0?.14:0));
      const left=t=>at(t,1-Math.min(.36,.14/((r+(throat-r)*t)*slope)),.04);
      face(ridge,outer(a),outer(b),left(b),left(a));
      const right=t=>{
        const p=left(t), span=2*PI/n;
        return [p[2]*sin(span)-p[0]*cos(span),p[1],p[2]*cos(span)+p[0]*sin(span)];
      };
      face(grayTile,outer(b),outer(a),right(a),right(b));
      if(i===1) {
        face(gold,outer(a),left(a),right(a));
        face(grayTile,left(a),left(b),right(b),right(a));
      }
    }
  });
}

function pagoda(b) {
  const {lathe,radial,box,panel,frame}=b;
  lathe([[0,8.3,0x928d82],[.32,8.3,stone],[.4,8.05,0xaaa597],[1.05,7.9,stone],[1.16,8.0,stone],[1.36,8.0]],8);
  for(let i=0;i<7;i++) box(stone,0,.095*(7-i),7.43+i*.31,4.1,.19*(7-i),.37);
  let floor=1.36;
  for(let i=0;i<7;i++) {
    const t=1-.064*i, z=4.58*t, h=i===0?5.45:4.7-.14*i;
    const top=floor+h, w=z*tan(PI/8), rr=1/cos(PI/8);
    lathe([[floor,z*rr,0xf0d4a5],[top-.64,z*rr,green],[top-.46,(z+.25)*rr,lacquer],
      [top-.24,(z+.42)*rr,gold],[top-.15,(z+.42)*rr]],8,false);
    if(i) {
      lathe([[floor-.35,(z+.78)*rr,wood],[floor-.18,(z+1.02)*rr,vermilion],[floor-.08,(z+1.02)*rr,0xb89a74],[floor,(z+1.05)*rr]],8);
    }
    radial(8,idx=>{
      const H=h-.69, windowH=H-.62;
      panel(umber,0,floor+windowH/2+.21,z+.035,w*1.34,windowH);
      panel(idx%2?0x392a27:0x281f22,0,floor+windowH/2+.17,z+.054,w*1.06,windowH-.23);
      panel(wood,0,floor+windowH/2+.2,z+.07,.115,windowH-.12);
      if(i===0) panel(gold,0,top-1.03,z+.084,w*.76,.21);
      box(lacquer,w,floor+H/2,z,.34,H,.34);
      box(vermilion,0,top-.75,z+.14,w*2+.15,.26,.44);
      if(i){
        const a=z+.99, half=a*tan(PI/8);
        box(lacquer,0,floor+.67,a,half*2+.075,.12,.13);
        panel(wood,0,floor+.31,a,half*2,.21);
        box(lacquer,half,floor+.41,a,.145,.82,.15);
      } else {
        box(lacquer,-w*.71,floor+H/2,z+.18,.21,H,.26);
        box(lacquer,w*.71,floor+H/2,z+.18,.21,H,.26);
        if(idx%2===0) for(const pos of [-1,1]) lantern(b,pos*w*.85,top-1.48,z+.85,1.38);
      }
    });
    const peak=i===6;
    tiledRoof(b,8,top,7.37*t,peak?.23:4.79*(t-.064),peak?3.78:1.06,.94*t);
    if(peak){
      frame(0,top+3.72,0,0,1,()=>{
        lathe([[0,.47,umber],[.36,.45,gold],[.75,.24,gold],[1.8,.14,gold],[2.08,.23,gold],[2.48,.09,gold],[3.14,0]],10);
        for(let j=0;j<4;j++){
          const y=.76+.26*j,r=.44-.047*j;
          lathe([[y,r*.47,0xaa6b2d],[y+.055,r,gold],[y+.18,r*.4]],10,false);
        }
      });
    }
    floor=top+1.045;
  }
}

function pavilion(b){
  const {lathe,radial,box,beam,frame}=b;
  lathe([[0,4.35,0xa99f90],[.37,4.18,stone],[.47,4.32,stone],[.6,4.32]],4);
  radial(4,()=>{
    for(let i=0;i<3;i++)box(stone,0,.095*(3-i),3.19+.285*i,2.15,.19*(3-i),.34);
    frame(2.29,.6,2.29,0,1,()=>{
      lathe([[0,.26,stone],[.24,.25,umber],[.38,.165,lacquer],[3.12,.165,gold],[3.23,.18,vermilion],[3.63,.21]],10);
    });
    for(const side of [-1,1]) {
      box(lacquer,side*1.63,1.38,2.32,1.37,.12,.14);
      box(wood,side*1.63,.82,2.32,1.37,.15,.14);
      for(let i=0;i<4;i++)box(wood,side*(1.02+i*.33),1.1,2.32,.08,.54,.09);
      beam(wood,[side*2.26,3.04,2.22],[side*1.4,3.84,2.22],.16);
      box(wood,side*2.29,4.04,2.48,.24,.3,1.34);
      box(vermilion,side*2.29,4.29,2.62,.41,.2,1.44);
    }
    box(lacquer,0,3.8,2.28,5.13,.25,.32);
    box(green,0,4.035,2.3,5.1,.225,.36);
    box(gold,0,4.18,2.31,5.16,.07,.36);
    box(wood,0,4.34,2.31,5.76,.22,.42);
    lantern(b,2.92,3.97,2.92,1.34);
  });
  tiledRoof(b,4,4.56,3.84,.94,1.47,.84,true);
  lathe([[5.91,1.37,vermilion],[6.14,1.37,gold],[6.24,1.4,green],[6.5,1.48]],4);
  tiledRoof(b,4,6.63,1.98,.1,1.43,.5,true);
  lathe([[8,.24,gold],[8.23,.17,gold],[8.34,.215,gold],[8.87,0]],10);
}

// Huizhou courtyard houses. The stepped firewalls project above both roof slopes.
const wall=0xf0eee3, plaster=0xe6dfd1, charcoal=0x33363a, wash=0x97928a;
function village(b){
  const {frame,box,face,panel}=b;
  function house(x,z,angle,w,d,h,rich=false){
    frame(x,0,z,angle,1,()=>{
      const a=w/2,f=d/2, rise=d*.265;
      box(plaster,0,h/2,0,w,h,d);
      box(wash,0,.31,0,w+.09,.62,d+.09);
      for(const dir of [0,PI]) frame(0,0,0,dir,1,()=>{
        box(wall,a,(h-.2)/2,0,.38,h-.2,d-.005);
        const cap=(u,t)=>[a*u,h+rise*(.8*t+.2*t*t)+.12*u**8,(f+.67)*(1-t)];
        for(let k=0;k<16;k++){
          const l=k/8-1,r=l+.125;
          const color=[0x41484c,0x384043,0x464f54,0x384146][k%4];
          face(color,cap(l,0),cap(r,0),cap(r,.5),cap(l,.5));
          face(color,cap(l,.5),cap(r,.5),cap(r,1),cap(l,1));
          face(eave,cap(r,0),cap(l,0),add(cap(l,0),[0,-.17,0]),add(cap(r,0),[0,-.17,0]));
        }
        box(charcoal,0,h-.15,f+.29,w,.19,.76);
        box(0x544236,0,h-.49,f+.058,w,.39,.17);
        box(0x6a4c38,0,h*.50,f+.062,w,.18,.14);
        for(const side of [-1,1]) {
          for(let j=0;j<3;j++) {
            const top=h+rise*(1-j/3)+.74, length=f/3;
            const center=(j+.5)*length*side;
            box(wall,a,(top+h-.2)/2,center,.38,top-h+.2,length+.002);
            box(charcoal,a,top,center,.61,.19,length+.24);
            box(grayTile,a,top+.14,center+.5*side*length,.54,.16,.23);
          }
          box(0x594236,a*side*.89,h*.5,f+.062,.18,h,.17);
          for(let floor=0;floor<2;floor++) {
            const X=a*side*.625,Y=h*(floor?.718:.245);
            panel(0x6e4f3d,X,Y,f+.06,a*.44,1.73);
            panel(0x242b2f,X,Y,f+.078,a*.38,1.48);
            panel(0x806751,X,Y,f+.093,.1,1.46);
            panel(0x806751,X,Y+.31,f+.093,a*.38,.09);
            box(0x534537,X,Y-.87,f+.14,a*.45,.13,.31);
          }
          for(const y of [h*.3,h*.75]){
            box(0x434647,a+.207,y,side*f*.43,.043,1.19,.93);
            box(0x775f4f,a+.232,y,side*f*.43,.06,.08,.97);
          }
        }
        box(0x644636,0,1.46,f+.124,2.15,2.92,.25);
        panel(0x432e29,0,1.38,f+.259,1.86,2.76);
        panel(wood,0,1.38,f+.27,.078,2.76);
        if(rich && !dir) {
          box(grayTile,0,3.24,f+.56,3.87,.18,1.04);
          for(const side of [-1,1]){
            box(0x493931,side*1.68,1.613,f+.78,.14,3.18,.14);
            lantern(b,side*1.37,2.61,f+.95,1.12);
          }
        }
      });
      box(grayTile,0,h+rise+.15,0,w+.21,.28,.35);
    });
  }
  house(-12.9,-6.7,-.13,9.3,8.1,6.4);
  house(-1,-7.9,.04,10.9,9.4,8.3);
  house(11.1,-6.65,-.16,10.66,8.9,7.1);
  house(-13.5,5.06,.19,9.0,8.3,7.7,true);
  house(-2,3.19,-.03,10.2,8.6,6.2,true);
  house(12.64,6.3,-.27,10.9,8.83,6.8,true);
  for(const [x,z,w] of [[-8.06,6.8,2.89],[4.65,6.18,5.1],[7.06,-6.4,4.04]]) {
    box(wall,x,1.2,z,w,2.4,.44);
    box(charcoal,x,2.4,z,w+.16,.23,.72);
    box(wash,x,.19,z,w+.05,.38,.51);
  }
}

function yurt(b){
  const {frame,lathe,box,panel,face,radial}=b;
  const felt=0xfff5db, blue=0x255682, sky=0x41859b, black=0x463b34;
  function tent(x,z,angle,size){
    frame(x,0,z,angle,size,()=>{
      lathe([[0,4,black],[.14,4.02,blue],[.32,4.02,white],[.39,4.01,felt],
        [1.75,4.01,blue],[1.91,4.03,gold],[1.996,4.04,blue],[2.13,4.06,sky],
        [2.18,4.07,felt],[2.43,3.83,felt],[3.66,1.18,blue],[3.8,.91,felt],
        [3.87,.86,white],[4.01,.63]],24);
      radial(12,()=>{
        face(blue,[-.13,2.227,4.07],[.13,2.227,4.07],[.054,3.664,1.17],[-.054,3.664,1.17]);
        face(blue,[-.37,2.5,3.71],[0,2.31,3.98],[.37,2.5,3.71],[0,2.635,3.42]);
        face(gold,[-.16,2.495,3.76],[0,2.41,3.89],[.16,2.495,3.76],[0,2.555,3.63]);
      });
      frame(-1.68,0,-.69,0,1,()=>{
        lathe([[3.22,.156,0x746353],[4.76,.143,black],[4.88,.22,0x736456],[5.11,0]],8);
      });
      box(wood,0,1.092,4.01,1.74,2.184,.34);
      box(blue,0,1.053,4.2,1.41,2.059,.09);
      panel(gold,0,1.02,4.26,.073,1.98);
      for(const side of [-1,1]) {
        for(const y of [.55,1.54]) {
          const x=.348*side;
          panel(sky,x,y,4.257,.51,.72);
          face(gold,[x-.18,y,4.274],[x,y-.22,4.274],[x+.18,y,4.274],[x,y+.22,4.274]);
        }
        panel(gold,side*.776,1.04,4.20,.075,2.08);
      }
      box(black,0,.094,4.537,1.84,.188,.65);
      box(vermilion,0,2.16,4.187,2.03,.16,.44);
    });
  }
  tent(-6.6,-2.84,.34,.84);
  tent(2.24,-2.19,-.19,1);
  tent(6.64,4.1,-.69,.69);
  frame(-2.8,0,4,0,1,()=>{
    lathe([[0,.067,wood],[5.65,.049,gold],[5.84,0]],7);
    for(let j=0;j<3;j++) {
      const y=5.59-j*.46,col=[vermilion,0xf5b93a,blue][j];
      face(col,[0,y,0],[.81,y-.23,.18],[.81,y-.57,.18],[0,y-.34,0]);
      face(col,[.81,y-.23,.18],[1.68,y-.2,-.11],[.81,y-.57,.18]);
    }
  });
}

function beacon(b){
  const {box,frame,face,panel,radial}=b;
  const ochre=0xb78358, loess=0xc59565, crest=0xd6a675, shade=0x9e6b45;
  let state=74;
  function rand() {state=(Math.imul(1664525,state)+1013904223)>>>0;return state/4294967296;}
  const earth=[0xbd895c,0xc89264,0xcd9b6a,0xc29267,0xb88053];
  // Rammed-earth courses and inset arrow windows on the square taper.
  radial(4,()=>{
    const at=(x,y)=>[x*(5.64-y*.119),y,5.64-y*.119];
    const line=[0,.37,.83,1.9,3,4.15,4.56,5.76,6.2,7.9,8.44,9.88,10.44];
    for(let j=1;j<line.length;j++) {
      const y=line[j-1],Y=line[j],col=earth[(j+2)%5];
      face(col,at(-1,y),at(1,y),at(1,Y),at(-1,Y));
      for(let i=0;i<5;i++) {
        const a=.18*rand(),x=1.61*rand()-.85;
        const pt=(u,v)=>add(at(u,v),[0,0,.021]);
        face(earth[Math.floor(rand()*5)],pt(x,y),pt(x+a,y),pt(x+a*.33,y+.32*(Y-y)));
      }
    }
    for(const x of [-2.78,0,2.78]){
      const pt=(u,y)=>[x+u,y,5.68-y*.119];
      face(0x63432f,pt(-.39,7.48),pt(.39,7.48),pt(.39,8.71),pt(-.39,8.71));
      face(0x382a22,pt(.38,8.71),pt(-.38,8.71),pt(0,8.95));
    }
    for(let i=-3;i<3;i++){
      const height=1.03+rand()*.38;
      const x=i*1.486+.11;
      box(loess,x,10.68+height/2,4.24,1.03,height,.59);
      box(crest,x,10.69+height,4.25,1.12,.132,.64);
    }
  });
  box(ochre,0,10.47,0,9.13,.49,9.13);
  box(crest,0,10.31,0,9.35,.18,9.35);
  box(ochre,0,11.49,0,4.33,1.57,4.33);
  box(crest,0,12.28,0,4.56,.28,4.56);
  for(const side of [0,PI])frame(0,0,0,side,1,()=>{
    box(ochre,0,2.01,5.17,3.31,4.02,.96);
    box(crest,0,4.06,5.21,3.52,.17,1.14);
    panel(0x432b20,0,1.23,5.666,2.17,2.46);
    panel(0x604331,0,1.19,5.69,.052,2.38);
    for(let k=0;k<8;k++) {
      const ar=(i,r)=>[r*cos(i*PI/8),2.46+r*sin(i*PI/8),5.68];
      face(0x432b20,[0,2.46,5.68],ar(k,1.09),ar(k+1,1.09));
      face(k%2?shade:ochre,ar(k,1.09),ar(k,1.39),ar(k+1,1.39),ar(k+1,1.09));
    }
    for(let i=0;i<11;i++){
      const x=5.47+i*1.48,h=5.5-.16*i+.08*rand(),y=1.02+.21*rand();
      const left=x-.741,right=x+.741;
      for(const s of [-1,1]){
        const base=[left,0,2.18*s], bottom=[right,0,2.18*s];
        const top=[left,h,1.57*s], end=[right,h,1.57*s];
        const mid=[left,h*.8,1.692*s], m=[right,h*.8,1.692*s];
        face(ochre,base,bottom,m,mid);
        face(loess,mid,m,end,top);
        box(crest,x,h+.08,s*1.27,1.482,.25,.68);
        box(loess,x,h+.18+y/2,s*1.25,.86,y,.55);
      }
      box(ochre,x,h-.09,0,1.482,.21,3.09);
      face(ochre,[right,0,-2.18],[right,0,2.18],[right,h,1.57],[right,h,-1.57]);
    }
  });
}

// Wooden skiff with a bamboo awning, battened, wind-filled sail and steering oar.
function sail(b) {
  const {face,box,frame,beam,lathe}=b;
  const oak=0x71452d, trim=0x4b2a20, amber=0xbd8453;
  const hull=(t,q,side)=>[side*(1.08-.84*t**4)*(1-.38*(1-q)),q*.85-.27+.57*t**4,t*5.22];
  for(let i=0;i<14;i++) {
    const a=i/7-1,c=a+1/7;
    for(const s of [-1,1]){
      const profile=[0,.48,.79,.91,1];
      for(let j=1;j<profile.length;j++) {
        const l=profile[j-1],h=profile[j];
        face([trim,oak,amber,trim][j-1],hull(a,l,s),hull(c,l,s),hull(c,h,s),hull(a,h,s));
      }
      beam(trim,hull(a,1,s),hull(c,1,s),.092);
    }
    face(0x865738,hull(a,.9,-1),hull(c,.9,-1),hull(c,.9,1),hull(a,.9,1));
  }
  for(const s of [-1,1]) {
    face(wood,hull(s,0,-1),hull(s,0,1),hull(s,1,1),hull(s,1,-1));
    for(const z of [-3.61,-2.1,-.61])box(oak,s*.842,1.05,z,.092,1.07,.092);
    for(let i=0;i<6;i++) {
      const pt=(t,z)=>[s*.976*cos(t*PI/12),1.36+.606*sin(t*PI/12),z];
      face(i%2?0xaf7447:0xc38a57,pt(i,-3.79),pt(i,-.43),pt(i+1,-.43),pt(i+1,-3.79));
      for(const z of [-3.65,-2.1,-.59])beam(oak,pt(i,z),pt(i+1,z),.064);
    }
  }
  frame(0,.41,1.28,0,1,()=>lathe([[0,.087,oak],[7.88,.047]],8));
  beam(oak,[.84,1.12,-3.77],[1.21,.014,-5.64],.096);
  beam(amber,[1.21,.014,-5.64],[1.31,-.22,-6.02],.169);
  beam(trim,[0,8.16,1.28],[0,1.06,5.01],.023);
  beam(trim,[0,8.16,1.28],[0,1.03,-4.96],.023);
  frame(0,1.33,1.28,.62,1,()=>{
    const corners=[[-1.4,2.2,.04],[-1.46,2.57,.01],[-1.46,2.73,0],[-1.39,2.67,0],
      [-1.29,2.55,.08],[-1.07,2.31,.13],[-.88,1.96,.2],[-.52,1.68,.4],[-.11,1.33,.76]];
    function cloth(i,t){
      const [a,c,drop]=corners[i];
      return [.075+.491*4*t*(1-t),.718*i+drop*(1-t)-.073*sin(t*PI),a+(c-a)*t];
    }
    for(let i=0;i<corners.length;i++){
      for(let j=0;j<5;j++) {
        const a=j/5,c=a+.2;
        if(i>0)face([0xe9c58d,0xf3d49f,0xffe4af,0xf6d7a1,0xeec695][j],cloth(i-1,a),cloth(i-1,c),cloth(i,c),cloth(i,a));
        beam(oak,cloth(i,a),cloth(i,c),.049);
      }
    }
    face(vermilion,[0,6.95,0],[0,6.43,0],[.19,6.19,-1.22]);
    face(vermilion,[.19,6.19,-1.22],[0,6.95,0],[.28,6.36,-1.97]);
  });
}

const makers={pagoda,pavilion,village,yurt,beacon,sail};

/** A local +Y-up, +Z-facing landmark rooted at ground level (waterline for sail). */
export function landmark(kind) {
  if(!Object.hasOwn(makers,kind)) throw new RangeError('Unknown landmark '+kind);
  const b=builder();
  makers[kind](b);
  return b.build(kind);
}
