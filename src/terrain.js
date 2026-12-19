import * as T from 'three'
import {rng,mod,clamp,smooth} from './road.js'
import {ribbon,instances,release} from './geometry.js'
const {PI,sin,cos,max,min,floor,abs,hypot,exp}=Math
const G=6,N=16,TILE=G*N
const mix=(a,b,k)=>a+(b-a)*k
function field(x,z){
 return .47*sin(.031*x+.027*z+1.2*sin(.019*z))+.28*cos(.045*z-.016*x)+.13*sin(.136*x+.084*z)+.108*cos(.19*z-.108*x)
}
function key(x,z){return x+z*65536}
function sampleGrid(fn,u,v){
 const i=floor(u),j=floor(v),a=u-i,b=v-j
 return mix(mix(fn(i,j),fn(i+1,j),a),mix(fn(i,j+1),fn(i+1,j+1),a),b)
}
export function landscape(ctx){
 const {track,root,materials:m}=ctx,{id,cfg,nearest,at,len}=track
 const hillCache=new Map(),nodeCache=new Map(),tiles=new Map()
 const broad=(x,z)=>.44*sin(x*.012+z*.009)+.34*cos(z*.011-x*.0127)+.22*sin(x*.021-z*.019)
 const broadBase=(x,z)=>[34,48,59,52][id]+broad(x,z)*[42,49,54,50][id]
 // A smooth distance field stops the terrain folding through the road in switchbacks.

 const sampled=new Map(),rough=new Map()
 // A rolling average of neighbouring tangents prevents the terrain
 // snapping from coast to hillside across a hairpin's bisector.
 for(let s=0;s<len;s+=24){
    const p=at(s),ix=Math.round(p.x/24),iz=Math.round(p.z/24)
    const flat=id===2?1-smooth((min(s,len-s)-386)/526):0
    for(let j=iz-18;j<=iz+18;j++)for(let i=ix-18;i<=ix+18;i++){
      const dx=i*24-p.x,dz=j*24-p.z,d2=dx*dx+dz*dz
      if(d2>420*420)continue
      const k=key(i,j)
      let n=sampled.get(k)
      if(!n){n={d2,w:0,y:0,d:0,flat:0};sampled.set(k,n)}
      const w=(1-d2/176400)**2/(1+d2/12950)**1.7
      n.d2=min(d2,n.d2)
      n.y+=p.y*w;n.d+=(p.rx*dx+p.rz*dz)*w;n.flat+=flat*w;n.w+=w
    }
 }
 function baseHeight(i,j){
   const k=key(i,j);if(rough.has(k))return rough.get(k)
   const x=i*24,z=j*24,n=sampled.get(k),f=broad(x,z),r=field(x,z)
   let y=id===2?broadBase(x,z):id===0?-7:id===3?9+f*22:-21+max(0,f+.15)**2*27
   if(n?.w>0){
     const d=n.d/n.w,u=abs(d),h=n.y/n.w
     let rim=h+min(u,160)*(.18+.28*f+.106*r+.11*(id===1))+
               max(u-100,0)*.051
     if(id===2){
       rim+=min(1,u/95)*(18*sin(x*.017+z*.028)+5*r+5*sin(z*.018-x*.006))
       rim=mix(rim,h+3+6*r,(n.flat/n.w)*smooth((-4-d)/58))
     }
     const aspect=smooth((-d-1)/63)
     const coast=id===2?0:aspect*(1-smooth((h-20)/51))
     const bank=h-min(77,u*.475)+min(1,u/116)*f*11
     const target=mix(rim,bank,coast)
     y=mix(target,y,smooth((Math.sqrt(n.d2)-198)/209))
   }
   rough.set(k,y);return y
 }
 function distant(i,j){
    const k=key(i,j);if(hillCache.has(k))return hillCache.get(k)
    const side=baseHeight(i-1,j)+baseHeight(i+1,j)+baseHeight(i,j-1)+baseHeight(i,j+1)
    const diag=baseHeight(i-1,j-1)+baseHeight(i+1,j-1)+baseHeight(i-1,j+1)+baseHeight(i+1,j+1)
    const y=(baseHeight(i,j)*4+side*2+diag)/16
    hillCache.set(k,y);return y
 }
 function calc(i,j){
   const x=i*G,z=j*G
   let big=sampleGrid(distant,i/4,j/4),f=broad(x,z),r=field(x,z),n=nearest(x,z,92)
   let h=big+2.7*r+.38*sin(x*.44+z*.38)
   if(n){
    const d=n.d,u=abs(d),v=max(0,u-8),s=mod(n.s,len)
    const area=track.info(s),type=area.type
    const coastWeight=d>0?0:id===2?smooth((s-20450)/125)*smooth((23020-s)/125):1-smooth((n.y-25)/38)
    const shore=coastWeight>.5
    let above
    {
      const rises=(.155+.145*f+.082*r+.094*cos(s*.012)+.088*(id===1))
      above=v*smooth(v/27)*rises+min(v*.13,3.26)*r
      if(id===2)above+=v*.088*sin(x*.083+z*.026)
      if(area.pass)above+=min(v,22)*.28
    }
    above=mix(above,-v*(.48+.24*f)+min(v*.08,1.7)*r,coastWeight)
    if(id===2&&d<0&&min(s,len-s)<883)above*=.18+.82*smooth((min(s,len-s)-423)/460)
    let local=n.y-.34+above
    if(type==='bridge'){
      let t=smooth(min(s-area.zone.start,area.zone.end-s)/32)
      local=mix(local,min(n.y-12,shore||n.y<28?-6:n.y-20+6*r),t*(1-smooth((u-15)/46)))
    }
    if(type==='tunnel'){
      let t=smooth((min(s-area.zone.start,area.zone.end-s)+4)/26)
      local+=smooth((u-10)/11)*t*(17+5*r+max(0,20*f))
    }
    if(u<12)local=min(local,n.y-.22-1.1*smooth((11-u)/3))
    h=mix(local,h,smooth((n.dist-41)/49))
   }
   return ctx.sites?ctx.sites.elevation(x,z,n?.dist??200,h):h
 }
 function h(i,j){
    const k=key(i,j);let y=nodeCache.get(k)
    if(y===undefined)nodeCache.set(k,y=calc(i,j))
    return y
 }
 // Exact planar height, including the triangulation diagonal used by ribbon().
 function ground(x,z){
  let i=floor(x/G),j=floor(z/G),a=x/G-i,b=z/G-j
  return a>b?h(i,j)*(1-a)+h(i+1,j)*(a-b)+h(i+1,j+1)*b:
      h(i,j)*(1-b)+h(i,j+1)*(b-a)+h(i+1,j+1)*a
 }
 const dark=new T.Color([0x467435,0x33672f,0xc0824b,0x685335][id])
 const light=new T.Color([0xbbc564,0xb7c369,0xf4cf8e,0xd7ad58][id])
 const yellow=new T.Color(id===2?0xf4c289:0xd7c39b)
 const base=new T.Color(cfg.base)
 function pigment(x,z,y,c){
  const freq=field(x,z),variant=broad(x,z)
  c.copy(base).lerp(dark,clamp(.32-variant*.39+freq*.32,0,1)).lerp(light,clamp(freq+.43*variant,0,.77))
  if(y<1.94)c.lerp(yellow,smooth((2.12-y)/1.93))
  return c.multiplyScalar(.93+.12*cos(x*.088+z*.093)+.11*freq+.064*sin(x*3.17+z*1.582))
 }
 function tile(i,j){
  let seed=Math.imul(i,91547)^Math.imul(j,510557)^Math.imul(id+355,10327)
  const group=new T.Group(),x0=i*TILE,z0=j*TILE,r=rng(seed),p=[],uv=[],vc=[],tmp=new T.Color()
  let bottom=1e5,top=-1e5
  for(let b=N;b>=0;b--)for(let a=0;a<=N;a++){
    const x=x0+a*G,z=z0+b*G,y=h(i*N+a,j*N+b)
    p.push(x,y,z);uv.push(x/10,z/10)
    bottom=min(bottom,y);top=max(top,y)
    pigment(x,z,y,tmp)
    let rise=(a>0?abs(y-p[p.length-5]):0)+(b<N?abs(y-p[p.length-2-3*(N+1)]):0)
    tmp.multiplyScalar(1-.25*smooth((rise-3)/6))
    vc.push(tmp.r,tmp.g,tmp.b)
  }
  const mesh=ribbon(group,p,uv,vc,N+1,m.ground)
  const {color:colors,normal:normals}=mesh.geometry.attributes
  // The normals at shared borders must agree even if the neighbouring tile
  // is streamed in a few frames later.
  const normal=new T.Vector3(),ridges=[],rockRnd=rng(seed^2111391)
  for(let b=N;b>=0;b--)for(let a=0;a<=N;a++){
    const x=i*N+a,z=j*N+b,idx=(N-b)*(N+1)+a
    normal.set(h(x-1,z)-h(x+1,z),2*G,h(x,z-1)-h(x,z+1)).normalize()
    normals.setXYZ(idx,normal.x,normal.y,normal.z)
    if(id===2||a===N||b===N||normal.y>.806||rockRnd()>.59||h(x,z)<4)continue
    const px=x*G,pz=z*G
    if(nearest(px,pz,33)||ctx.sites.occupied(px,pz))continue
    const scale=1.86+rockRnd()*3.46,angle=Math.atan2(normal.x,normal.z)+(rockRnd()-.5)*1.21
    const col=new T.Color(id===1?0x787c69:id===3?0x827568:0x878886)
    col.multiplyScalar(.61+rockRnd()*.59)
    const xx=px+rockRnd()*3.7-1.85,zz=pz+rockRnd()*3.7-1.85
    ridges.push([xx,ground(xx,zz)-scale*.32,zz,angle,scale*(1.2+rockRnd()*.54),scale*(.6+rockRnd()*.66),scale*.7,col,rockRnd()*.39-.196,rockRnd()*.4-.2])
  }
  const flora=m.plants.map(()=>[]),rocks=[]
  if(top>-.45){
    let maxTrees=id===2?0:[159,203,0,188][id]
    const threshold=id===0?.57:.77
    for(let k=0;k<maxTrees;k++){
      const x=x0+r()*TILE,z=z0+r()*TILE,y=ground(x,z)
      if(y<1.27||ctx.sites.occupied(x,z)||sin(.046*x-.023*z)*.43+cos(.018*z-.021*x)*.45+.23*field(x,z)>threshold)continue
      let n=nearest(x,z,54),d=abs(n?.d??999)
      if(n&&d<14.6)continue
      if(n&&(n.s<137||n.s>len-48)&&n.d<0)continue
      if(n&&n.d<0&&(id===0||n.y<39&&sin(n.s*.01)<.46))continue
      if(n&&d<30&&((id===0&&r()<.51)||sin(n.s*.016)>.62))continue
      if(n&&d<44&&track.sections.some(sec=>abs(sec.start+65-n.s)<35))continue
      // Leave steep escarpments to the rock material.
      const gradeX=(ground(x+1.32,z)-ground(x-1.32,z))/2.64
      const gradeZ=(ground(x,z+1.32)-ground(x,z-1.32))/2.64
      if(gradeX*gradeX+gradeZ*gradeZ>.81)continue
      const height=(4.7+r()**1.6*10.4)*(d<19?.73:1)
      const kind=id===0||r()<.155?0:id===3?(sin(x*.078+z*.017)+r()>.49?2:3):1
      const tint=new T.Color().setScalar(.52+r()*.57),w=height*(kind===0?.5+.32*r():.78+.38*r()),th=PI*r()
      flora[kind].push([x,y-.09-.25*Math.sqrt(gradeX*gradeX+gradeZ*gradeZ),z,th,w,height,1,tint])
      let a=Math.round((x-x0)/G),b=Math.round((z-z0)/G)
      for(let v=max(1,b-1);v<=min(N-1,b+1);v++)for(let u=max(1,a-1);u<=min(N-1,a+1);u++){
        const k=(N-v)*(N+1)+u,dx=x-x0-u*G,dz=z-z0-v*G
        let f=1-.75*exp(-(dx*dx+dz*dz)/(.234*height*height))
        colors.setXYZ(k,max(.014,colors.getX(k)*f),max(.017,colors.getY(k)*f),max(.009,colors.getZ(k)*Math.sqrt(f)))
      }
    }
    for(let k=0;k<(id===2?15:9);k++){
      const x=x0+r()*TILE,z=z0+r()*TILE,y=ground(x,z)
      if(y<-.43||nearest(x,z,16)||ctx.sites.occupied(x,z)||abs(ground(x+1.4,z)-ground(x-1.4,z))>2.37||abs(ground(x,z+1.4)-ground(x,z-1.4))>2.37)continue
      const w=(id===2?2.06:1.84)*(.36+r()**2)
      rocks.push([x,y-w*.33,z,r()*PI,w*1.42,w*(.43+r()*.49),w,id===2?0xc38a59:0x999386,r()*.57,r()*.16])
    }
  }
  const woods=[]
  for(let i=0;i<4;i++){
    if(!flora[i].length)continue
    woods.push(ctx.trees.plant(group,i,flora[i],false))
  }
  let stones=instances(group,m.rock,m.rockMat,rocks,true,true)
  instances(group,m.crag,m.rockMat,ridges,false,true)
  root.add(group);return {x:x0+TILE/2,z:z0+TILE/2,group,woods,stones}
 }


 // A low-detail continuation shares the same coarse height field as the streamed tiles.
 // Its inner edge overlaps the tile skirt, so hills and foundations do not cut off.
 let horizon,stepFar=24
 function horizonMesh(i,j,R,q){
    let range=q===0?37:q===1?48:56
    const dim=range*2+1,indices=[],pa=[],ua=[],ca=[],color=new T.Color(),grove=[[],[],[],[]]
    for(let v=range;v>=-range;v--)for(let u=-range;u<=range;u++){
      const d=hypot(u,v)/4,ix=i*4+u+2,iz=j*4+v+2,x=ix*stepFar,z=iz*stepFar
      const idx=pa.length/3
      let y=-16,plant=false
      if(d>R-1.75){
       y=distant(ix,iz)+field(x,z)*2.7
       const n=nearest(x,z,47)
       plant=id!==2&&(!n||n.dist>37)&&d>R+.23&&d<[6.18,7.30,7.68][q]
       if(n){
         const u=abs(n.d)
         let cap=n.y-.19+(n.d<0&&n.y<36&&id!==2?-.26:.12)*u
         if(n.bridge)cap-=24
         y=min(y,cap)
       }
       y-=.68+smooth((R+.44-d)/1.47)*61
       if(d>range/4-1)y-=smooth(d-range/4+1)*41
      }
      pa.push(x,y,z);ua.push(x/10,z/10)
      pigment(x,z,y,color)
      if(plant&&y>1.55&&v<range&&u>-range){
        const a=pa[(idx-1)*3+1],b=pa[(idx-dim)*3+1],c=pa[(idx-dim-1)*3+1]
        const f=.93*field(x*.44,z*.44)+.44*broad(x,z)
        if(Math.min(a,b,c)>-.24&&Math.max(abs(y-a),abs(y-b),abs(y-c))<18.5&&f<(id===0?.13:.55)){
          const rnd=rng(Math.imul(ix,140117)^Math.imul(iz,397409))
          const size=id===0?3:q===0?4:6
          color.multiplyScalar(id===0?.58:.52)
          for(let n=0;n<size;n++){
            const t=rnd(),r=rnd(),xx=x-stepFar*t,zz=z+stepFar*r
            const py=r>t?mix(y,b,r)+t*(c-b):mix(y,a,t)+r*(c-a)
            if(py<4.6)continue
            const k=id===0||rnd()<.138?0:id===3?(field(xx*.23,zz*.27)+rnd()>.46?2:3):1
            const h=7.7+rnd()*10.2,w=h*(k===0?.79:1.14)
            grove[k].push([xx,py-1.48,zz,rnd()*PI,w,h,1,new T.Color().setScalar(.29+.63*rnd())])
          }
        }
      }
      ca.push(color.r,color.g,color.b)
      if(u>-range&&v<range&&d>R-1.35)indices.push(idx-dim-1,idx-dim,idx-1,idx-1,idx-dim,idx)
    }
    if(horizon)release(horizon)
    const g=new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(pa,3))
    g.setAttribute('color',new T.Float32BufferAttribute(ca,3))
    g.setAttribute('uv',new T.Float32BufferAttribute(ua,2))
    g.setIndex(indices);g.computeVertexNormals()
    horizon=new T.Mesh(g,m.ground);horizon.userData.stream=true;root.add(horizon)
    for(let k=0;k<4;k++)if(grove[k].length){const stand=ctx.trees.plant(horizon,k,grove[k],false);stand.castShadow=false}
 }

 let cx=NaN,cz,quality,first=true,queue=[]
 function update(s,q,fast=false){
   const car=at(s),i=floor(car.x/TILE),j=floor(car.z/TILE),R=[3,4,5][q]
   const jumped=first||abs(i-cx)>1||abs(j-cz)>1||q!==quality
   first=false
   if(i!==cx||j!==cz||q!==quality){
    cx=i;cz=j;quality=q;horizonMesh(i,j,R,q)
    for(const [k,item] of tiles){
      if(abs(item.x-car.x)>(R+2.5)*TILE||abs(item.z-car.z)>(R+2.5)*TILE){
        release(item.group);tiles.delete(k)
      }
    }
    queue=[]
    for(let x=i-R-1;x<=i+R+1;x++)for(let z=j-R-1;z<=j+R+1;z++){
      const d=hypot(x-i,z-j),k=key(x,z)
      if(!tiles.has(k)&&d<R+1.32)queue.push({x,z,k,d})
    }
    queue.sort((a,b)=>a.d-b.d)
    // Bound CPU-side caches when driving all the way around a long loop.
    if(nodeCache.size>107000)nodeCache.clear()
    if(hillCache.size>20000){hillCache.clear();rough.clear()}
   }
   const cap=jumped||fast?queue.length:(q===0?1:2)
   for(let n=0;n<cap&&queue.length;n++){
     const {x,z,k}=queue.shift();tiles.set(k,tile(x,z))
   }
   for(let item of tiles.values()){
     const d=hypot(item.x-car.x,item.z-car.z)
     item.group.visible=d<(R+1.12)*TILE
     for(let b of item.woods){b.visible=d<[354,462,542][q];b.castShadow=q>0&&d<102}
     if(item.stones)item.stones.visible=d<[150,234,291][q]
   }
 }
 return {update,ground,pigment,finalize:()=>nodeCache.clear()}
}


