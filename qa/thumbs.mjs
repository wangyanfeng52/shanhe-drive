import {bundle} from '../bundle.mjs'
import {chromium} from 'playwright-core'
import fs from 'node:fs'
const source=await bundle(`
import * as T from 'three'
import {graphics} from './src/scene.js'
import {vehicle} from './src/drive.js'
import {cars,getCar,colors} from './src/fleet.js'
const screen=document.querySelector('canvas'),g=graphics(screen)
g.resize(1)
window.cards=async function(){
 const t=await g.load(0),list={}
 const canvas=document.createElement('canvas')
 const r=new T.WebGLRenderer({canvas,alpha:true,antialias:true,powerPreference:'high-performance'})
 r.setSize(640,286,false)
 const scene=new T.Scene(),camera=new T.PerspectiveCamera(19,640/286,.1,100)
 scene.environment=g.scene.environment;scene.environmentIntensity=1.12
 const sun=new T.DirectionalLight(0xfff0dc,2.5);sun.position.set(-25,46,-51)
 const rim=new T.DirectionalLight(0xdef2ff,1.15);rim.position.set(22,14,8)
 scene.add(new T.HemisphereLight(0xe5f4ff,0xbdab88,1.63),sun,rim)
 for(let c of cars){
   let car=await getCar(c.id);car.setColor(colors[c.color]);const obj=car.root.clone()
   scene.add(obj);obj.position.set(0,0,0);obj.rotation.set(0,0,0)
   const d=c.length*(c.id==='atlas'?1.71:1.59)
   camera.position.set(-d*.86,c.height*.49+d*.215,-d*.534)
   camera.lookAt(0,c.height*.48,0)
   r.render(scene,camera)
   list[c.id]=canvas.toDataURL('image/webp',.96).split(',')[1]
   scene.remove(obj)
 }
 r.dispose();return list
}
window.scenic=async(i,s)=>{
 const t=await g.load(i),a=vehicle(t,false,0,true,'apex',s)
 g.draw(a,'postcard',0)
 return screen.toDataURL('image/webp',.95).split(',')[1]
}
`)
const b=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader','--ignore-gpu-blocklist']})
try{
 const page=await b.newPage({viewport:{width:500,height:288},offline:true})
 page.on('pageerror',e=>console.log(e));page.on('console',m=>console.log(m.text().slice(0,380)))
 await page.setContent('<body style="margin:0"><canvas></canvas></body>')
 await page.addScriptTag({content:source})
 if(!process.argv.includes('--routes')){
  const cards=await page.evaluate(()=>window.cards())
  for(const [id,enc] of Object.entries(cards)){
   fs.writeFileSync('assets/'+id+'.webp',Buffer.from(enc,'base64'));console.log('Car',id)
  }
 }
 if(!process.argv.includes('--cars'))for(let i=0;i<4;i++){
   const s=[0,14,385,959][i]
   const data=await page.evaluate(([i,s])=>scenic(i,s),[i,s])
   fs.writeFileSync('assets/thumb'+i+'.webp',Buffer.from(data,'base64'))
   console.log('Scenery',i,s)
 }
}finally{await b.close()}

