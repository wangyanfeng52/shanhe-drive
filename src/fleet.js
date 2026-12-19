import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {makeCar} from './car.js'
import {finishCar,contactShadow} from './finish.js'
import {engines} from './engines.js'
import apex from '../models/apex.glb'
import torino from '../models/torino.glb'
import regent from '../models/regent.glb'
import atlas from '../models/atlas.glb'
import scenery from '../models/scenery.glb'
const {PI,abs,min}=Math
export const cars=[
 {id:'apex',name:'赤霄 R',kind:'中置超跑',drive:'V12 · 后轮驱动',color:2,radius:.354,seat:1.08,height:1.227,trim:'#dc4734'},
 {id:'torino',name:'澜影 S',kind:'长途轿跑',drive:'V8 · 后轮驱动',color:3,radius:.351,seat:1.16,height:1.361,trim:'#85c7f6'},
 {id:'atlas',name:'昆仑 LX',kind:'豪华越野',drive:'V8 · 四轮驱动',color:4,radius:.4,seat:1.68,height:1.831,trim:'#c7a478'},
 {id:'regent',name:'云章 L',kind:'行政轿车',drive:'V6 · 四轮驱动',color:6,radius:.365,seat:1.41,height:1.549,trim:'#ddc596'},
 {id:'gt',name:'雪隼 GT',kind:'运动双门',drive:'V6 · 后轮驱动',color:0,radius:.36,seat:1.23,height:1.33,trim:'#ffbe26'}
].map(c=>({...c,...engines[c.id]}))
export const fleet=Object.fromEntries(cars.map(c=>[c.id,c]))
export const colors=['#ffb511','#f1f3f1','#e83522','#164f89','#0e594c','#262930','#d7c5ae','#74354d']
export const paintNames=['日光金','雪山白','朱砂红','深海蓝','松石绿','曜石黑','香槟银','桑葚紫']
const src={apex,torino,atlas,regent,scenery},cache=new Map()
async function parse(code){
 const str=atob(code),buf=new Uint8Array(str.length)
 for(let i=0;i<buf.length;i++)buf[i]=str.charCodeAt(i)
 let bytes=buf.buffer
 if(buf[0]===31&&buf[1]===139){
  const s=new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'))
  bytes=await new Response(s).arrayBuffer()
 }
 // No external texture URI, no network loader, no script execution.
 const gltf=await new GLTFLoader().parseAsync(bytes,'')
 return gltf.scene
}
export async function sceneryKit(){
 if(!cache.has('scenery'))cache.set('scenery',parse(scenery).then(group=>{
   const kit={}
   group.traverse(obj=>{
    if(!obj.isMesh)return
    obj.position.set(0,0,0);obj.castShadow=true;obj.receiveShadow=true
    obj.material.side=T.DoubleSide
    kit[obj.name]=obj
   })
   return kit
 }))
 return cache.get('scenery')
}
async function createCar(id){
 if(id==='gt')return makeCar()
 const mesh=await parse(src[id]),c=fleet[id],root=new T.Group(),wheels=[]
 mesh.traverse(o=>{
   if(/^Wheel[FR][LR]$/.test(o.name))wheels.push(o)
   if(!o.isMesh)return
   o.castShadow=true;o.receiveShadow=true
 })
 const {paints,brakes,illuminate,pivots}=finishCar(mesh,c)
 if(!paints.size||!brakes.size||wheels.length!==4)throw Error('模型节点不完整 '+id)
 root.name=c.name;root.add(mesh,contactShadow(c,pivots))
 let rotation=0,steering=0,pedal=false
 return {root,setColor(color){for(let m of paints)m.color.set(color)},
  update(dt,speed,steer,braking){
    rotation=(rotation-dt*speed/c.radius)%(2*PI)
    let t=1-Math.exp(-dt*11)
    steering+=(-steer*.43/(1+abs(speed)*.041)-steering)*t
    for(let w of wheels){
      w.rotation.set(rotation,w.name[5]==='F'?steering:0,0,'YXZ')
      for(let o of w.children)if(/caliper/i.test(o.material?.name))o.rotation.x=-rotation
    }
    mesh.rotation.z+=(steer*min(id==='atlas'?.023:.014,abs(speed)*.00072)-mesh.rotation.z)*t
    mesh.rotation.x+=((braking&&speed>2?-.008:0)-mesh.rotation.x)*t
    if(pedal!==!!braking){pedal=!!braking;illuminate(pedal)}
  }
 }
}
export function getCar(id){
 if(!cache.has(id))cache.set(id,createCar(id))
 return cache.get(id)
}
