// Bake distant forest sprites with the real WebGL geometry and shaders.
import {build} from 'esbuild'
import {chromium} from 'playwright-core'
import {writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const src=await build({
 stdin:{resolveDir:process.cwd(),contents:`
 import * as T from 'three'
 import {makeTrees} from './src/botany.js'
 window.bake=async()=>{
   const kit=await makeTrees()
   const s=384,canvas=document.createElement('canvas')
   const renderer=new T.WebGLRenderer({canvas,alpha:true,antialias:true,preserveDrawingBuffer:true})
   renderer.setSize(4*s,4*s)
   renderer.setScissorTest(true)
   renderer.setClearColor(0,0)
   const scene=new T.Scene(),cam=new T.OrthographicCamera(-.56,.56,.56,-.56,.1,8)
   cam.position.set(0,.52,3);cam.lookAt(0,.52,0)
   const results=[]
   for(let k=0;k<4;k++)for(let i=0;i<4;i++){
     const angle=[.04,1.51,3.117,4.77][i]+k*.214
     const tree=kit.plant(scene,k,[[0,0,0,angle,1,1,1,0xffffff]],true)
     tree.setColorAt(0,new T.Color(1,1,1))
     renderer.setScissor(i*s,(3-k)*s,s,s)
     renderer.setViewport(i*s,(3-k)*s,s,s)
     renderer.render(scene,cam)
     const gl=renderer.getContext(),px=new Uint8Array(s*s*4)
     gl.readPixels(i*s,(3-k)*s,s,s,gl.RGBA,gl.UNSIGNED_BYTE,px)
     let x0=s,y0=s,x1=0,y1=0,n=0
     for(let j=0;j<px.length;j+=4){
       if(px[j+3]<120)continue
       let x=(j/4)%s,y=Math.floor(j/4/s)
       x0=Math.min(x0,x);x1=Math.max(x1,x)
       y0=Math.min(y0,y);y1=Math.max(y1,y);n++
     }
     results.push({k,i,draws:renderer.info.render.calls,tri:renderer.info.render.triangles,left:x0,right:s-1-x1,top:s-1-y1,bottom:y0,cover:Math.round(n/(s*s)*1000)/1000})
     tree.dispose();scene.remove(tree)
   }
   const webp=canvas.toDataURL('image/webp',.95)
   renderer.dispose()
   return {results,webp}
 }
 `},
 loader:{'.webp':'dataurl'},plugins:[{name:'omit-far-atlas',setup(b){
   b.onResolve({filter:/tree-forest\.webp$/},()=>({namespace:'initial-bake',path:'far'}))
   b.onLoad({filter:/.*/,namespace:'initial-bake'},()=>({contents:'export default ""'}))
 }}],bundle:true,write:false,format:'iife'})
const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader','--no-first-run','--disable-background-networking']})
try{
 const page=await browser.newPage({offline:true})
 const errors=[]
 page.on('console',msg=>{if(msg.type()==='error'){console.error(msg.text());errors.push(msg.text())}})
 page.on('pageerror',err=>errors.push(String(err)))
 await page.addScriptTag({content:src.outputFiles[0].text})
 const result=await page.evaluate(()=>window.bake())
 console.table(result.results)
 assert.deepEqual(errors,[])
 assert.match(result.webp,/^data:image\/webp/)
 assert(result.results.every(v=>v.draws===1&&v.cover>.1))
 writeFileSync('assets/tree-forest.webp',Buffer.from(result.webp.split(',')[1],'base64'))
 writeFileSync('qa/botany-bake.json',JSON.stringify(result.results,null,2)+'\n')
}finally{await browser.close()}

