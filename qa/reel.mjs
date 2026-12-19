import {chromium} from 'playwright-core'
import {bundle} from '../bundle.mjs'
import {mux} from './mp4.mjs'
import {pathToFileURL} from 'node:url'
import fs from 'node:fs'
import assert from 'node:assert/strict'
const b=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--disable-background-networking']})
try{
 const mode=process.argv[2]||'proof',width=mode==='final'?1080:mode==='poster'?1080:360,height=width*16/9
 const p=await b.newPage({viewport:{width,height},offline:true,deviceScaleFactor:1})
 const errs=[]
 p.on('pageerror',e=>{console.log(e);errs.push(String(e))})
 p.on('console',m=>{if(m.type()==='error')errs.push(m.text().slice(0,390));console.log(m.text().slice(0,220))})
 p.on('request',e=>{if(/^https?:/.test(e.url()))errs.push(e.url())})
 await p.goto(pathToFileURL('qa/studio.html').href)
 await p.addScriptTag({content:await bundle("import './qa/reel.js'")})
 const plan=await p.evaluate(([w,h,m])=>studio.prepare(w,h,m),[width,height,mode==='poster'?'proof':mode])
 console.log(mode,plan)
 const t0=Date.now()
 if(mode==='proof'||mode==='poster'){
  for(let i of (process.argv.length>3?process.argv.slice(3).map(Number):Array.from({length:12},(_,i)=>i))){
    const shot=await p.evaluate(i=>studio.sample(i,.42),i)
    fs.writeFileSync('qa/'+mode+'-'+i+'.jpg',Buffer.from(shot,'base64'))
    console.log(i,Date.now()-t0)
  }
 }else{
   let frame=0,video={samples:[]},audio={samples:[]},metrics
   while(frame<plan.count){
     const v=await p.evaluate(()=>studio.encode(15))
     frame=v.frame
     for(let item of v.packed){
       const track=item.kind==='video'?video:audio
       if(item.config)track.config=Buffer.from(item.config,'base64')
       track.samples.push({key:item.key,t:item.t,data:Buffer.from(item.data,'base64')})
     }
     console.log(frame,'frames',Date.now()-t0,'ms')
     if(v.audioStats)metrics=v.audioStats
   }
   console.log('Encoded',video.samples.length,audio.samples.length,metrics,video.config?.length,audio.config?.length)
   assert.equal(video.samples.length,plan.count)
   assert.ok(metrics.peak<1&&metrics.rms>.01)
   const file=mode==='final'?'山河驰迹·长途版实录.mp4':'qa/codec-test.mp4'
   fs.writeFileSync(file,mux({width,height,fps:30,video,audio}))
   console.log('Muxed',file,fs.statSync(file).size)
   await p.evaluate(()=>{const pick=document.createElement('input');pick.type='file';document.body.appendChild(pick)})
   await p.locator('input').setInputFiles(file)
   const result=await p.evaluate(async ()=>{
     const file=document.querySelector("input").files[0],href=URL.createObjectURL(file)
     const audio=await new OfflineAudioContext(2,48000,48000).decodeAudioData(await file.arrayBuffer())
     let sum=0,peak=0
     for(const v of audio.getChannelData(0)){sum+=v*v;peak=Math.max(peak,Math.abs(v))}
     const v=document.createElement('video')
     v.src=href;v.muted=true;v.preload='auto'
     await new Promise((ok,no)=>{v.onloadeddata=ok;v.onerror=()=>no(Error('video '+v.error?.message))})
     const c=document.createElement('canvas');c.width=180;c.height=320
     const x=c.getContext('2d',{willReadFrequently:true}),samples=[]
     for(let k=0;k<5;k++){
       let want=(k+.48)*v.duration/5
       await new Promise((ok,no)=>{v.onseeked=ok;v.onerror=()=>no(Error(v.error.message));v.currentTime=want})
       x.drawImage(v,0,0,c.width,c.height)
       const px=x.getImageData(0,0,c.width,c.height).data;let l=0
       for(let j=1;j<px.length;j+=4)l+=px[j]
       samples.push(Math.round(l*4/px.length))
     }
     URL.revokeObjectURL(href)
     return {w:v.videoWidth,h:v.videoHeight,t:v.duration,samples,audio:audio.duration,channels:audio.numberOfChannels,rms:Math.sqrt(sum/audio.length),peak}
   })
   console.log('Playback',result)
   assert.ok(result.rms>.01&&result.peak<1&&Math.abs(result.audio-plan.seconds)<.12&&result.channels===2)
   assert.equal(result.w,width);assert.equal(result.h,height)
   assert.ok(Math.abs(result.t-plan.seconds)<.12&&result.samples.every(x=>x>14))
   fs.writeFileSync('qa/'+mode+'-check.json',JSON.stringify({result,metrics,videoFrames:video.samples.length,audioFrames:audio.samples.length,errs},null,2))
 }
 assert.deepEqual(errs,[])
}finally{await b.close()}
