import * as T from 'three'
import {makeFlowers} from './botany.js'
import {gravelJoins} from './pavement.js'
import {rng,smooth} from './road.js'
import {ribbon,instances,beam} from './geometry.js'
const {PI,sin,cos,abs,max,min,ceil,floor}=Math
const X=[-1,-.915,-.47,-.19,0,.19,.47,.915,1]
const patchRight=[-1,-.915,-.47,-.19,0,.156,.19,.47,.783,.82,.915,1]
const patchLeft=patchRight.map(x=>-x).reverse()
const arch=[[-6.35,-.15],[-6.35,1.38],[-6.35,2.92]]
for(let i=1;i<24;i++){let a=PI*i/24;arch.push([-6.35*cos(a),2.92+4.63*sin(a)])}
arch.push([6.35,2.92],[6.35,1.38],[6.35,-.15])
const outside=[[-13.76,-9],[-12.22,5.2],[-9.54,10],[-6.8,12.22],[-4.4,14.6],[-1,16.2],[3.7,15.8],[7,13.9],[10.8,11],[12,7.7],[15,-9]]
const coord=(p,d,y=0)=>({x:p.x+p.rx*d,y:p.y+y,z:p.z+p.rz*d})
const coords=(l,p,d,y)=>l.push(p.x+p.rx*d,p.y+y,p.z+p.rz*d)
const vcolor=(l,c,f=1)=>l.push(c.r*f,c.g*f,c.b*f)
const guard=(area,k,s,side,id)=>area.type==='bridge'||area.pass||abs(k)>.0044&&k*side<0||side<0&&id!==2&&(area.type==='wet'||cos(s*.008+2.7)>.46)
export function buildStrip(context,j,block){
 const {track,terrain,sites,materials:m}=context,{at,len,id,info,bend}=track
 const chunk=new T.Group(),near=new T.Group(),details=new T.Group(),race=new T.Group()
 chunk.add(near,details,race);Object.assign(chunk.userData,{near,details,race})
 const start=j*block,stop=start+block,mid=(j+.5)*block,r=rng(1700007+263*j+id)
 const inChunk=s=>s>=start&&s<stop
 const steel=[],light=[],objects=[],rocks=[],foliage=m.plants.map(()=>[])
 const roadside=(s,d,side)=>{const p=at(s);return coord(p,(info(s).width+d)*side)}
 // Integer wavelengths keep all variation continuous across the start line.
 const roadPhase=2*PI/len,tiles=Math.round(len/24.6)
 const frequency=k=>Math.round(len/k)*roadPhase
 const long=frequency(118.4),short=frequency(51.7),fade=frequency(73.4),grain=frequency(16.7)
 const chips=rng(272369+397*j+1109*id),patch=rng(755511+12511*j+id)
 const repair=patch()<.42?start+13+patch()*(block-34):-1
 const patchEnd=repair+2.1+patch()*5.42,patchedSide=patch()<.5?-1:1
 let sections=[start,stop]
 for(let z of track.zones)for(let s of [z.start,z.end])if(s>start&&s<stop)sections.push(s)
 sections.sort((a,b)=>a-b)
 const edgeTint=new T.Color(id===2?0xd1aa7a:0xbeb6a5)
 const grassTint=new T.Color(),stoneTint=new T.Color(id===2?0xbc7950:id===0?0x716d6a:0x616049)
 for(let idx=1;idx<sections.length;idx++){
  let from=sections[idx-1],to=sections[idx]
  const kind=info((from+to)/2),{type,zone}=kind,tube=type==='tunnel',bridge=type==='bridge'
  const gravel=type==='gravel',wet=type==='wet'
  // Tight bends get smaller chord lengths. The same rows drive both road and banks.
  const curvature=max(abs(bend(from)),abs(bend((from+to)*.5)),abs(bend(to)))
  const count=ceil((to-from)/(2.23-.82*smooth((curvature-.005)/.013)))
  const rows=Array.from({length:count+1},(_,a)=>from+(to-from)*(a/count))
  const resurfaced=type==='asphalt'&&repair>from+.7&&patchEnd<to-.7
  const cross=resurfaced?(patchedSide<0?patchLeft:patchRight):X
  if(resurfaced){
    // Isolated resurfacing with a short feathered edge. No overlapping decals.
    for(let k=rows.length-2;k>0;k--)if(min(abs(rows[k]-repair+.06),abs(rows[k]-patchEnd-.06))<.117)rows.splice(k,1)
    rows.push(repair-.12,repair,patchEnd,patchEnd+.12);rows.sort((a,b)=>a-b)
  }
  if(bridge&&to-from>1){
    if(from===zone.start)rows.push(from+.069,from+.145)
    if(to===zone.end)rows.push(to-.145,to-.069)
    rows.sort((a,b)=>a-b)
  }
  const asphalt=[],uv=[],vc=[],banks=[],bu=[],bc=[],wall=[],wu=[],wc=[],loft=[],lu=[],lc=[]
  const waterUV=[],normal=new Float32Array(rows.length*3)
  const verge=gravel?new Float32Array(rows.length*cross.length):null
  if(gravel)gravelJoins(m.road[0],m.road[2])
  const wetRate=wet?max(1,Math.round((zone.end-zone.start)/71))/(zone.end-zone.start):0
  const roadKind=type==='wet'?1:type==='gravel'?2:tube?3:0
  for(let a=0;a<rows.length;a++){
   const s=rows[a],p=at(s),w=info(s).width
   const f=zone?max(0,min(s-zone.start,zone.end-s)):0
   const up=1/Math.sqrt(1+p.slope*p.slope)
   normal[a*3]=-p.rz*p.slope*up;normal[a*3+1]=up;normal[a*3+2]=p.rx*p.slope*up
   let shine=tube?.34+.32*(.5+.5*cos(s*PI/6))+.52*(1-smooth(f/22)):1
   const v=s*tiles/len+.077*sin(long*s)+.018*sin(short*s)
   const bias=.035*sin(fade*s+.64)+.011*sin(grain*s),age=.047*sin(fade*s)+.036*cos(long*s+.8)
   const settle=.0058*sin(short*s+.23)+.0029*sin(grain*s+1.48)
   const patchAmount=resurfaced?smooth((s-repair+.12)/.12)*smooth((patchEnd+.12-s)/.12):0
   if(bridge)shine*=.34+.66*smooth((f-.066)/.079)
   // Match the dry albedo at either end of a wet section. The tint and
   // roughness of the water film build up gradually over the next metres.
   const drying=wet?1-smooth(f/14):0
   if(wet)shine*=1+1.7*drying
   const loose=gravel?smooth(f/5.6):0
   if(gravel)verge.fill(f,a*cross.length,(a+1)*cross.length)
   for(let x of cross){
     const lane=abs(x),outer=smooth((lane-.912)/.088)
     const tread=max(0,min(1,lane/.19,(.915-lane)/.445))
     coords(asphalt,p,x*w,0)
     uv.push(.5+.5*x+settle*tread*(1+1.1*loose),v+bias*x)
     if(wet)waterUV.push(.5+.5*x+settle*tread*2,
       (s-zone.start)*wetRate+smooth(f/7)*(.019*sin(long*s)+.39*bias*x))
     const topcoat=x*patchedSide>=.19&&lane<=.783?patchAmount:0
     const tone=age*(.9-.47*x)+.034*tread*sin(grain*s+.28+(x<0?-1.6:1.6))
     const shade=shine*(1+tone-.138*topcoat)
     const edge=outer*(.055+.092*sin(s*grain+x*3.25)-(id===1?.29:.13)*loose)
     vc.push(shade*(1+edge+.028*drying),shade*((tube?1.04:1)+edge*.82-.028*drying),
       shade*((tube?1.12:1)+edge*.63+.024*topcoat))
   }
   if(tube){
     for(let k=0;k<arch.length;k++){
       let [d,y]=arch[k]
       coords(wall,p,d,y)
       const v=k<3?.105*k:k>26?.79+.105*(k-26):.21+.58*(k-2)/24
       wu.push(s/13,v)
       let light=(.38+.44*(.5+.5*cos(s*PI/6)))*(1-.24*smooth((y-4)/2.6))+.34*(1-smooth(f/15))
       wc.push(light,light*1.03,light*1.07)
     }
     for(let [d,y] of outside){
       let h=y+smooth(f/20)*(3+1.9*sin(s*.145+d*.67)+2.36*cos(s*.075+d*.245))*smooth(y/6)
       const dx=d*(1+smooth(f/19)*sin(s*.067+d)*.082)
       coords(loft,p,dx,h);lu.push(s/11,(h+d*.3)/8)
       let pigment=stoneTint.clone().lerp(new T.Color(track.cfg.base),.11+.32*smooth((h-7)/5))
       vcolor(lc,pigment,.76+.26*sin(s*.32+d*.7))
     }
     for(let [i,d] of [-6.41,-6.28,-w,w,6.28,6.41].entries()){
       coords(banks,p,d,i===2||i===3?-.032:.115);bu.push(s/7,d/6)
       vcolor(bc,edgeTint,.3)
     }
   }else if(bridge){
     for(let u of [-w-.96,-w-.96,-w,w,w+.96,w+.96]){
       const h=abs(u)>w+.5&&(a*6+banks.length/3)%6===0?-1.31:abs(u)>w+.5&&banks.length/3%6===5?-1.31:-.012
       coords(banks,p,u,h);bu.push(s/6,(u+h)/4);vcolor(bc,edgeTint,h<-.1?.46:.94)
     }
   }else{
     for(let side of [-1,1])for(let dx of (side===1?[0,.54,1.36,2.59,4.26,6.94]:[6.94,4.26,2.59,1.36,.54,0])){
       let d=(w+dx)*side,q=coord(p,d,0)
       let y=dx<1.4?p.y-.023-dx*.05:terrain.ground(q.x,q.z)
       let mix=smooth((dx-1.38)/5.12)
       y=(p.y-.023-dx*.063)*(1-mix)+y*mix
       if(dx>6.8)y-=.2
       banks.push(q.x,y,q.z);bu.push(q.x/8,q.z/8)
       terrain.pigment(q.x,q.z,y,grassTint)
       const drift=.25*sin(s*grain+side*2.3)+.18*cos(s*short*2+d)
       grassTint.lerp(edgeTint,1-smooth((dx-.39-drift)/1.78))
       const damp=wet?.51+.23*drying:.74+(id===1?.16:.08)*loose
       if(gravel&&dx<.6){grassTint.g*=1-.11*loose;grassTint.b*=1-.28*loose}
       vcolor(bc,grassTint,(damp+(.98-damp)*smooth(dx/1.27))*(1+.075*sin(s*1.3+d)+.14*drift))
     }
   }
  }
  const road=ribbon(chunk,asphalt,uv,vc,cross.length,m.road[roadKind]).geometry
  // Derive the road normal from the continuous centreline instead of
  // averaging independent faces at every streamed section boundary.
  const normals=road.getAttribute('normal').array
  for(let a=0;a<rows.length;a++)for(let k=0;k<cross.length;k++){
    const p=(a*cross.length+k)*3
    normals[p]=normal[a*3];normals[p+1]=normal[a*3+1];normals[p+2]=normal[a*3+2]
  }
  if(wet)road.setAttribute('uv1',new T.Float32BufferAttribute(waterUV,2))
  if(gravel)road.setAttribute('bankDistance',new T.BufferAttribute(verge,1))
  ribbon(chunk,banks,bu,bc,tube||bridge?6:12,m.ground)
  if(tube){
    ribbon(chunk,wall,wu,wc,arch.length,m.wallMat)
    ribbon(chunk,loft,lu,lc,outside.length,m.ground)
    for(let s=ceil(from/12)*12;s<to;s+=12){
      const p=at(s)
      for(let side of [-1,1]){
        const point=coord(p,side*3.79,6.45),low=coord(p,side*6.08,.42)
        light.push([point.x,point.y,point.z,p.yaw,.38,.092,3.48,0xfff7de,Math.atan(p.slope),-.46*side],
          [low.x,low.y,low.z,p.yaw,.135,.12,.32,0x74f8f2])
        let a=coord(p,side*6.14,.153)
        objects.push([a.x,a.y,a.z,p.yaw,.43,.33,12.14,0x949b9c,Math.atan(p.slope)])
      }
      if(s%60===0){
        const q=coord(p,-5.7,4.38)
        light.push([q.x,q.y,q.z,p.yaw,.87,.47,.23,0x36cc94])
      }
    }
    for(let pos of [zone.start,zone.end])if(inChunk(pos)){
      const p=at(pos),dir=pos===zone.start?1:-1
      // Close the mountain cross-section at the concrete portal, including above the arch.
      const outline=[...outside,...[...arch].reverse()]
      const shape=outline.map(([d,h])=>new T.Vector2(d,h))
      const geometry=new T.BufferGeometry(),pa=[],ua=[],ca=[]
      for(let [d,h] of outline){
       const u=at(pos+.07*dir,d)
       pa.push(u.x,u.y+h,u.z);ua.push(d/8,h/8)
       vcolor(ca,h>11?new T.Color(track.cfg.base):stoneTint,.73+.15*cos(d*2+h))
      }
      geometry.setAttribute('position',new T.Float32BufferAttribute(pa,3))
      geometry.setAttribute('uv',new T.Float32BufferAttribute(ua,2))
      geometry.setAttribute('color',new T.Float32BufferAttribute(ca,3))
      geometry.setIndex(T.ShapeUtils.triangulateShape(shape,[]).flat());geometry.computeVertexNormals()
      const face=new T.Mesh(geometry,m.ground);face.userData.stream=true;face.receiveShadow=true;chunk.add(face)

      const outer=[],ou=[],oc=[]
      for(let radius of [1,1.112,1.45]){
        for(let [d,h] of arch){
          let height=h<2.93?h:2.92+(h-2.92)*radius**2.15
          coords(outer,p,d*radius,height);ou.push(d/12,height/12)
          const color=new T.Color(radius===1?0x565960:radius<1.3?0xe3dccd:0x969a9b)
          vcolor(oc,color)
        }
      }
      ribbon(chunk,outer,ou,oc,arch.length,m.ground)
      const front=at(pos-dir*.13)
      for(let z=1;z<arch.length;z++){
        const [d1,h1]=arch[z-1],[d2,h2]=arch[z]
        beam(steel,coord(front,d1*1.023,h1*1.017),coord(front,d2*1.023,h2*1.017),.32,.36,0xe0e1d9)
        if(z%2===0)beam(light,coord(front,d1*1.04,h1*1.081),coord(front,d2*1.04,h2*1.081),.17,.13,0xf9ebcd)
      }
      for(let side of [-1,1]){
        let q=coord(front,7.75*side,4.32)
        steel.push([q.x,q.y,q.z,p.yaw,2.53,8.91,.8,0x94968f])
        for(let k=0;k<7;k++){
          let q=coord(at(pos-.63*dir),side*6.65,.24+k*.43)
          light.push([q.x,q.y,q.z,p.yaw,.54,.46,.28,k%2?0x171920:0xf5af24])
        }
      }
      const q=coord(front,0,9.39)
      steel.push([q.x,q.y,q.z,p.yaw,16.27,2.2,1.04,0x89908d])
      // Both mouths carry a local name panel and a clearance stripe.
      sites.portal(chunk,pos,dir)
    }
   }
   if(bridge){
     for(let s=ceil(from/35)*35;s<to;s+=35){
       const p=at(s),w=info(s).width
       steel.push([p.x,p.y-1.21,p.z,p.yaw,w*2+1.92,1.13,3.34,0x919999,Math.atan(p.slope)])
       for(let side of [-1,1]){
         const q=coord(p,side*3.37,0),base=min(-3,terrain.ground(q.x,q.z)-1)
         steel.push([q.x,(base+p.y-1.5)/2,q.z,p.yaw,1.52,p.y-1.47-base,1.87,0xa4a9a5])
       }
     }
   }
 }

 // Every span is built once from two road samples, including between chunks.
 const postCount=25,step=block/postCount
 for(let k=0;k<postCount;k++){
   let s=start+k*step,a=info(s),p=at(s),curve=bend(s)
   if(a.type==='tunnel')continue
   for(let side of [-1,1]){
     const bridge=a.type==='bridge'
     if(guard(a,curve,s,side,id)){
       const x=roadside(s,.59,side),z=roadside(s+step,.59,side)
       steel.push([x.x,x.y+.4,x.z,p.yaw,.127,.86,.134,bridge?0x77868c:0x77848a])
       for(let y of bridge?[.22,.55,.85]:[.52,.66]){
        beam(steel,{...x,y:x.y+y},{...z,y:z.y+y},bridge&&y===.22?.44:.12,bridge&&y===.22?.45:.16,y>.63?0xc9cdd0:bridge&&y===.22?0xb2af9f:0x889399)
       }
       if(k%2===0)light.push([x.x,x.y+.78,x.z,p.yaw,.155,.11,.14,side===1?0xffb82b:0xe7efde])
       if(bridge&&k%8===2){
        let q=roadside(s,.88,side),u=roadside(s,-.62,side)
        steel.push([q.x,q.y+3.31,q.z,p.yaw,.132,6.7,.132,0x6b7e82])
        beam(steel,{...q,y:q.y+6.24},{...u,y:u.y+7.06},.085,.127,0x75878b)
        light.push([u.x,u.y+7.03,u.z,p.yaw,.73,.112,.39,0xfdebc6])
       }
     }else if(k%5===0){
       const q=roadside(s,.83,side)
       objects.push([q.x,q.y+.37,q.z,p.yaw,.14,.93,.14,0xeeefe7],[q.x,q.y+.65,q.z,p.yaw,.148,.25,.148,0x242833])
       light.push([q.x,q.y+.67,q.z,p.yaw,.094,.106,.16,side===1?0xffb538:0xf6f6ec])
     }
   }
 }
 // Low, tilted chips share the roadside post batch. Sample the shoulder's
 // inner profile, away from driving lanes, concrete decks and tunnel walls.
 const pebbles=id===2?[0xaf8059,0xdca971,0x8d6648]:[0x776e61,0x92877c,0xb5aa95,0x5d5c55]
 for(let k=0;k<9;k++){
   const anchor=start+1.5+chips()*(block-3),side=chips()<.5?-1:1
   const lateral=.26+chips()*.82,n=2+floor(chips()*3)
   for(let i=0;i<n;i++){
     const s=anchor+(chips()-.5)*2.4,ins=info(s)
     if(ins.type==='tunnel'||ins.type==='bridge')continue
     const d=lateral+.32*(chips()-.43),p=at(s,side*(ins.width+d))
     const a=.043+.089*chips()**2,y=p.y-.024-.063*d-.093*a
     objects.push([p.x,y,p.z,PI*chips(),a,a*.36,a*.74,
       pebbles[floor(chips()*pebbles.length)],.59*chips()-.31,.76*chips()-.4])
   }
 }
 // A separate seed keeps plant density independent of signs and landmarks.
 const herbs=rng(3233+id*98211+j*329),dry=id===2
 const beds=Array.from({length:dry?9:25},()=>({
   at:start+6+herbs()*(block-12),side:herbs()<.46?-1:1,
   near:1.26+herbs()**1.9*4.6,distance:1.2+3.6*herbs(),radius:.55+herbs()*1.86
 }))
 for(let k=0;k<(dry?132:638);k++){
   const bed=herbs()<.59?beds[k%beds.length]:null
   const s=bed?bed.at+(2*herbs()-1)*bed.distance:start+herbs()*block,ins=info(s)
   if(ins.type==='tunnel'||ins.type==='bridge')continue
   const away=bed?bed.near+herbs()*bed.radius:1.13+herbs()**1.29*9.65
   const side=bed?bed.side:(herbs()<.46?-1:1),d=(ins.width+away)*side,p=at(s,d)
   let y=terrain.ground(p.x,p.z),f=smooth((away-1.38)/5.12)
   if(away<6.94)y=(p.y-.023-away*.063)*(1-f)+y*f
   if(y<-.07)continue
   const h=dry?.23+herbs()**1.6*.39:.20+herbs()**1.6*.34
   // Keep even the widest desert fan clear at full wind deflection.
   const w=min(h*(1.55+herbs()*1.46),(away-.18)*(dry?.85:1.04))
   const kind=id===0?(sin(s*.068)+herbs()*1.3>.54?4:5):dry?7:6
   const a=herbs()*PI,tint=new T.Color().setScalar(.62+herbs()*.58)
   if(id===3){tint.r*=1.43;tint.g*=.88;tint.b*=.52}
   const dx=f?(terrain.ground(p.x+.22,p.z)-terrain.ground(p.x-.22,p.z))/.44:0
   const dz=f?(terrain.ground(p.x,p.z+.22)-terrain.ground(p.x,p.z-.22))/.44:0
   const sx=p.slope*p.rz-.063*side*p.rx,sz=-p.slope*p.rx-.063*side*p.rz
   foliage[kind].push([p.x,y-.018,p.z,a,w,h,1,tint,dx*f+sx*(1-f),dz*f+sz*(1-f)])
 }
 for(let k=0;k<(id===2?70:32);k++){
   const s=start+r()*block,ins=info(s)
   if(ins.type==='tunnel'||ins.type==='bridge')continue
   const d=(r()<.32?-1:1)*(ins.width+2.5+r()**1.48*10),p=at(s,d),y=terrain.ground(p.x,p.z)
   if(y<-.12)continue
   let sz=.13+r()**3*min(1.2,(abs(d)-6)*.18)
   rocks.push([p.x,y-.27*sz,p.z,r()*6,sz*1.4,sz*(.41+r()*.57),sz,id===2?0xbe8759:0x96978a,r()*.27,r()*.39])
 }
 if(id!==2)for(let k=0;k<17;k++){
    let s=start+r()*block,ins=info(s)
    if(ins.type==='tunnel'||ins.type==='bridge'||sin(s*.047+r()*.37)<.43||s<26||s>len-25)continue
    let d=12+r()*4.3,p=at(s,d),y=terrain.ground(p.x,p.z)
    if(y<.5||sites.occupied(p.x,p.z)||id===0&&r()<.47)continue
    let h=4.3+r()**1.4*5.83
    const kind=id===0?0:id===3?(sin(s*.055)+r()>.37?2:3):1
    const a=r()*PI,w=h*(kind===0?.61:.84),tint=new T.Color().setScalar(.66+r()*.42)
    foliage[kind].push([p.x,y,p.z,a,w,h,1,tint])
 }
 sites.populate({start,stop,mid,j,block,chunk,details,race,steel,light,objects,r})
 instances(chunk,m.box,m.basic,steel,true,true)
 instances(details,m.box,m.basic,objects,true,true)
 instances(details,m.box,m.glow,light)
 instances(details,m.rock,m.rockMat,rocks,true,true)
 for(let i=0;i<foliage.length;i++)if(foliage[i].length){if(i<4)context.trees.plant(details,i,foliage[i],true);else makeFlowers(near,i,foliage[i])}
 return chunk
}
