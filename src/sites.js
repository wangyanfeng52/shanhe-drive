import * as T from 'three'
import {landmark} from './landmarks.js'
import {roadSign} from './signs.js'
import {tex,canvas} from './textures.js'
import {instances,beam,keepModel} from './geometry.js'
import {mod,rng,smooth} from './road.js'
const {min,max,PI,abs,cos,sin,floor,ceil}=Math
const center=(p,d,h)=>({x:p.x+p.rx*d,y:p.y+h,z:p.z+p.rz*d})
export function attractions(ctx){
 const {track,kit,root,terrain,materials:m,owned}=ctx,{at,bend,id,cfg,len,info}=track
 const plots=[],grid=new Map()
 const cell=(x,z)=>floor(x/64)+floor(z/64)*65536
 // Grade a gentle apron around buildings without changing the road clearance.
 function elevation(x,z,clearance,h){
   if(clearance<10.5)return h
   let nearby=grid.get(cell(x,z))
   if(!nearby)return h
   for(let p of nearby){
     const d=Math.hypot(x-p.x,z-p.z)
     if(d>p.outer)continue
     const t=(1-smooth((d-p.r)/(p.outer-p.r)))*smooth((clearance-10.5)/4.8)
     h+=(p.y-h)*t
   }
   return h
 }
 function plot(x,z,y,span){
   const r=span+2.6,p={x,z,r,outer:r*1.61+5,y:y-.17}
   plots.push(p)
   const b=ceil(p.outer/64)
   for(let i=-b;i<=b;i++)for(let j=-b;j<=b;j++){
     let k=cell(x+i*64,z+j*64)
     if(!grid.has(k))grid.set(k,[])
     grid.get(k).push(p)
   }
 }
 function occupied(x,z){
  for(let p of plots)if(Math.abs(x-p.x)<p.r&&Math.abs(z-p.z)<p.r&&(x-p.x)**2+(z-p.z)**2<p.r*p.r)return true
  return false
 }
 const events=[],cache=new Map(),r=rng(12259+id)
 const claim=o=>{owned.add(o);return o}
 const clone=(name)=>{
   if(kit[name])return kit[name].clone()
   return keepModel(cache,name,()=>{
     const obj=landmark(name)
     obj.traverse(o=>{if(o.isMesh){claim(o.geometry);claim(o.material);if(o.material.map)claim(o.material.map)}})
     return obj
   })
 }
 function sign(kind,label){
   if(kind!=='scenic')return roadSign(kind,label)
   return keepModel(cache,kind+label,()=>{
    const proto=roadSign(kind,label)
    proto.traverse(o=>{if(o.isMesh){claim(o.geometry);claim(o.material);if(o.material.map)claim(o.material.map)}})
    return proto
   })
 }
 const pad=claim(new T.CylinderGeometry(1,1.21,1,36,4))
 const verts=pad.getAttribute('position')
 for(let i=0;i<verts.count;i++){
   const x=verts.getX(i),y=verts.getY(i),z=verts.getZ(i)
   const k=1+.075*sin(5*x+4*z)+.051*sin(7*z-9*x)
   verts.setXYZ(i,x*k,y,z*k)
 }
 pad.computeVertexNormals()
 const padMat=claim(new T.MeshLambertMaterial({color:id===2?0xb57745:id===0?0x86964d:id===1?0x68754a:0x987850,map:m.ground.map}))
 const add=(obj,s,limit=640,animated=null)=>{
    events.push({obj,s,limit,animated});root.add(obj);return obj
 }
 function site(name,s,d,scale=1,yaw=-1.04,elev=null){
    const enclosing={yurt:10,village:21,pavilion:5.3,beacon:19,pagoda:8.7,Paifang:8.54,Yardang:21}[name]
    if(enclosing)d=Math.sign(d)*max(abs(d),12+enclosing*scale*1.32)
    const p=at(s,d),g=terrain.ground(p.x,p.z)
    const other=track.nearest(p.x,p.z,120)
    if(enclosing&&other&&other.dist<10.7+enclosing*scale)return
    const isAir=name==='Sunrise'||name==='BlueHour',ship=name==='sail'||name==='BambooRaft'
    if(ship&&(g>-.48||track.nearest(p.x,p.z,16)))return
    const y=isAir?max(g,p.y)+(elev??34):ship?.03:(elev??g-.14)
    if(!ship&&!isAir&&y<-.51)return
    const o=clone(name)
    o.position.set(p.x,y,p.z);o.rotation.y=p.yaw+yaw;o.scale.setScalar(scale)
    if(isAir)add(o,s,1010,t=>{o.position.y=y+1.25*sin(t*.21+s);o.rotation.y=p.yaw+yaw+t*.021})
    else if(ship)add(o,s,587,t=>{o.position.y=y+.105*sin(t*1.35+s);o.rotation.z=sin(t*1.1+s)*.023})
    else add(o,s,name==='Yardang'?880:648)
    const size=name==='Yardang'?null:enclosing
    if(size){
     const base=new T.Mesh(pad,padMat)
     base.position.set(p.x,y-2.13,p.z)
     const span=min(size*scale,((other?.dist??120)-10.8)/1.63)
     base.scale.set(span,4.14,span)
     plot(p.x,p.z,y,size*scale)
     base.receiveShadow=true;add(base,s)
    }
    return o
 }
 function farm(s,d,size=1){
  const p=at(s,d),y=terrain.ground(p.x,p.z)
  if(y<.5||track.nearest(p.x,p.z,29))return
  let o=clone('Turbine'),w=clone('Rotor')
  let yaw=p.yaw-.76
  o.position.set(p.x,y-.52,p.z);o.rotation.y=yaw;o.scale.setScalar(size)
  w.position.set(0,54,2.74);o.add(w);add(o,s,840,t=>{w.rotation.z=t*.48+s*.052})
 }
 if(id===0){
   for(let base of [0,3450,7080,11700,15830,18600,21500]){
     if(base>0)site('yurt',base+95,25,1.23)
     site('Sunrise',base+85,-152,1.12,.53,25)
     site('BlueHour',base+186,-254,.9,1,49)
     if(base===0||base>8000)site('Sunrise',base+193,-104,.68,1,42)
   }
   for(let base of [330,5180,16950,19150,20220])for(let j=0;j<7;j++)farm(base+j*76,72+sin(j*7.2)*19+r()*46,.72+.37*r())
   for(let s of [104,783,1570,2130,2830,4230,4920,6820,8920,9610,10450,12720,14890,16510,19040,20610,22037])site('yurt',s,27,1+r()*.46)
 }else if(id===1){
   for(let s=0;s<len-248;s+=305+r()*230){
     site('sail',s+90,-78-r()*94,1.6,.62)
     site('BambooRaft',s+36,-45-r()*14,1.51,.22)
   }
   for(let s of [115,1680,3700,4980,6679,8920,12320,15520,17160,20340]){
     site('pavilion',s,18,1.18);site('pagoda',s+142,41,.95)
     if(s>200)site('village',s-125,40,1.04)
   }
   for(let s of [723,2109,6443,11648,16780,18620])site('Paifang',s,23,1.1,-1.03)
 }else if(id===2){
   for(let s of [129,1306,2200,3510,4860,5960,8130,9890,13510,15540,17670,19420,22910,24530,25980])site('beacon',s,47,1.32)
   for(let s=170;s<len-70;s+=203+r()*347){
     if(s>20700&&s<22600||s<450)continue
     let side=r()<.52?1:-1
     site('Yardang',s,side*(58+r()*89),.91+r()*1.15,-r()*2)
     if(s>2800&&s<11000||s>14500&&s<20000)site('Yardang',s+83,-side*(47+r()*68),1.15+r()*.82,.5-r()*2)
   }
   for(let k=0;k<15;k++)farm(980+98*k,-140-65*r(),1.22)
   for(let k=0;k<5;k++)site('BambooRaft',21121+k*184,-67,1.33,.18)
 }else{
   for(let s of [112,1480,2690,3880,5070,6300,8220,9520,11243,12820,13981,16177,17870,19011,20840,22800,23920]){
      if(info(s).type!=='tunnel')site('pagoda',s,36,.96)
      if(info(s+195).type!=='tunnel')site('village',s+195,34,.99)
      if(info(s+314).type!=='tunnel')site('pavilion',s+314,19,1.11)
   }
   for(let s of [65,983,2880,5200,6720,8530,12210,14140,17180,18700,20780,23510])site('Paifang',s,23,1.13,-1.01)
   for(let s of [87,4180,4890,14380,22182,23360])site('sail',s,-98,1.48,.41)
 }
 // Two or more towers on each long span, with individual stays anchored to the real deck.
 const anchorProfile=[[15,7.13],[22,5.28],[31,2.27],[38,.54],[42,.38]]
 for(let z of track.zones.filter(z=>z.type==='bridge')){
   let n=max(1,floor((z.end-z.start)/157)),step=(z.end-z.start)/n
   for(let j=0;j<n;j++){
     const s=z.start+step*(j+.5),p=at(s)
     const tower=clone('Harp');tower.position.set(p.x,p.y,p.z);tower.rotation.y=p.yaw;add(tower,s,628)
     let stays=[]
     for(let q=0;q<12;q++){
       const height=20.5+1.62*q
       let i=1;while(anchorProfile[i][0]<height)i++
       let [h0,x0]=anchorProfile[i-1],[h1,x1]=anchorProfile[i]
       const x=x0+(x1-x0)*(height-h0)/(h1-h0)
       for(let side of [-1,1])for(let sign of [-1,1]){
         let dist=min(step*.438,70,Math.sqrt(2.7/max(.00001,abs(bend(s,28))))) * (.173+.827*q/11)
         let foot=at(s+sign*dist,side*(info(s+sign*dist).width+.82))
         foot.y+=.81
         const top=center(p,x*side,height)
         top.x+=sign*p.rz*1.02;top.z-=sign*p.rx*1.02
         beam(stays,top,foot,.071,.071,id===3?0xbc5e35:0xf0efe4)
       }
     }
     const rigging=new T.Group()
     instances(rigging,m.box,m.basic,stays,false,true);add(rigging,s,628)
   }
 }

 function plate(key,text,w,h,bg='#226159',font=132){
   return keepModel(cache,'plate'+key,()=>{
     const c=canvas(1024,Math.round(1024*h/w)),H=c.canvas.height
     c.fillStyle=bg;c.fillRect(0,0,1024,H)
     c.lineWidth=9;c.strokeStyle='#f9f9f2';c.strokeRect(16,16,992,H-32)
     c.fillStyle='#f9f9f2';c.textAlign='center';c.textBaseline='middle'
     c.font='bold '+font+'px "Microsoft Yahei","Noto Sans SC",sans-serif'
     c.fillText(text,512,H*.53,936)
     return new T.Mesh(claim(new T.PlaneGeometry(w,h)),claim(new T.MeshBasicMaterial({map:claim(tex(c))})))
   })
 }
 function place(parent,obj,s,d,y=0,yaw=0,size=1){
    const p=at(s,d);obj.position.set(p.x,p.y+y,p.z);obj.rotation.y=p.yaw+yaw;obj.scale.setScalar(size)
    parent.add(obj);return obj
 }
 function portal(parent,s,dir){
   const zone=info(s+dir).zone
   const name=cfg.stops[info(s).section]
   const label=name+'隧道  '+Math.round(zone.end-zone.start)+' m'
   let o=plate('portal'+s,label,7.32,1.24,'#155f57',109)
   place(parent,o,s-.71*dir,0,9.36,dir===1?0:PI)
 }
 function populate({start,stop,block,j,chunk,details,race,steel,light,objects,r}){
   const inside=s=>s>=start&&s<stop
   for(let i=0;i<track.sections.length;i++){
     const section=track.sections[i],s=section.start
     if(inside(s)){
       const flags=[],w=info(s).width
       if(i===0){
        for(let d of [-(w+.25),w+.25]){
         flags.push([d,3,0,0,.42,6.19,.5,0x151922],[d,2.32,0,0,.46,4.68,.54,0xfebe22])
         for(let k=0;k<6;k++)flags.push([d,.26+k*.7,.29,0,.45,.21,.02,0x15171e,0,Math.sign(d)*.36])
        }
        const flag=plate('finish','◆  山河驰迹    FINISH  ◆',2*w+1,1.23,'#111721',62)
        place(race,flag,s-.05,0,5.89)
       }else{
        for(let d of [-w-.16,w+.16]){
         flags.push([d,2,0,0,.079,4.17,.09,0x1c1e23],[d+Math.sign(d)*.35,2.51,0,.15,.74,2.94,.075,0xffc523])
         for(let k=0;k<4;k++)flags.push([d+Math.sign(d)*.34,1.4+.58*k,.13,0,.68,.17,.06,0x242226,0,Math.sign(d)*.37])
        }
       }
       let ft=new T.Group();instances(ft,m.box,m.basic,flags,true)
       place(race,ft,s,0)
     }
     let a=i?s-81:77
     if(info(a).type==='tunnel')a=info(a).zone.start-91
     if(inside(a)&&info(a).type!=='bridge'){
       let d=info(a).width+3.16
       place(details,sign('scenic',i?section.name:cfg.name),a,d,-.19,-.12)
     }
   }
   for(let z of track.zones){
    let s=z.start-82
    if(inside(s)&&!['bridge','tunnel'].includes(info(s).type)){
      const d=info(s).width+1.19
      const kind=({wet:'湿滑路段',tunnel:'前方隧道',pass:'山路变窄',bridge:'前方桥梁',gravel:'砂石路面'})[z.type]
      const h=2.18,k=at(s,d)
      const p=plate(z.type,kind,2.1,.78,z.type==='pass'||z.type==='wet'?'#9e5921':'#11619b',181)
      place(details,p,s,d,h,-.12)
      objects.push([k.x,k.y+.84,k.z,k.yaw,.119,2.7,.116,0xa3a7a4])
      place(details,sign('limit',Math.round(info(z.start+9).limit/10)*10),s+29,info(s+29).width+.97,-.06,-.13)
    }
   }
   for(let s=ceil(start/1000)*1000;s<stop;s+=1000){
    if(!s||['bridge','tunnel'].includes(info(s).type))continue
    let d=info(s).width+.99,p=at(s,d)
    objects.push([p.x,p.y+.46,p.z,p.yaw,.66,1.11,.18,0xe3dfcf])
    place(details,plate('km'+s,(s/1000)+' km',.72,.44,'#174f44',289),s-.134,d,.79,-.06)
   }
   for(let s=start+8;s<stop-2;s+=17){
      let k=bend(s,15),a=info(s)
      if(abs(k)<.0051||['bridge','tunnel'].includes(a.type))continue
      const left=k<0,d=(left?1:-1)*(a.width+1.03)
      place(details,sign(left?'left':'right'),s,d,.019,left?-.39:.39,1.13)
   }
 }
 function update(p,s,time,q){
   for(let e of events){
     const d=abs(mod(e.s-s+len*.5,len)-len*.5)
     e.obj.visible=d<(q===0?.68:1)*e.limit
     if(e.obj.visible&&e.animated)e.animated(time)
   }
 }
 terrain.finalize();return {update,populate,portal,occupied,elevation}
}

