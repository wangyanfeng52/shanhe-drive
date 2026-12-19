// Source-driven vertical capture, using the game's actual geometry, sound engine,
// steering model, road coordinate frame, cockpit and photo camera.
import {graphics,cabinLight} from '../src/scene.js'
import {makeCockpit} from '../src/cockpit.js'
import {makeMotor} from '../src/audio.js'
import {vehicle,step} from '../src/drive.js'
import {fleet,colors} from '../src/fleet.js'
import {mod,clamp,smooth,rng} from '../src/road.js'
const {sin,cos,PI,abs,min,max,round,floor}=Math
const canvas=document.createElement('canvas'),cab=document.createElement('canvas')
const game=graphics(canvas),cabin=makeCockpit(cab)
const screen=document.getElementById('film'),c=screen.getContext('2d',{alpha:false})
let W,H,fps=30,duration=24,count=720,encoder,aclip,errors=[],frame=0,shot=-1,car,t,lead,cur,ratio
const cuts=[
 // 120 bpm. Four beats per shot until the last sequence.
 {id:'apex',i:0,v:'photo',s:11,speed:19,angle:[.89,.62],distance:[11.4,9.4],height:[2.62,1.33],traffic:0},
 {id:'apex',i:0,v:'chase',s:5574,speed:32,region:'新疆',traffic:2},
 {id:'apex',i:0,v:'seat',s:5695,speed:36,region:'新疆',traffic:3},
 {id:'atlas',i:1,v:'chase',s:13,speed:23,region:'广西',traffic:3},
 {id:'atlas',i:1,v:'photo',s:887,speed:24,angle:[-.32,-.12],height:[3.89,2.41],distance:[11.34,9.8],region:'广西',traffic:1},
 {id:'torino',i:2,v:'photo',s:152,speed:34,angle:[.71,.43],distance:[12.1,10.1],height:[1.48,2.73],region:'甘肃 · 敦煌',traffic:0},
 {id:'torino',i:2,v:'seat',s:1296,speed:41,region:'甘肃 · 敦煌',traffic:2},
 {id:'regent',i:3,v:'chase',s:961,speed:27,region:'安徽',traffic:3},
 {id:'regent',i:3,v:'seat',s:19993,speed:26,region:'安徽',traffic:2},
 {id:'gt',i:3,v:'photo',s:16412,speed:24,angle:[-.48,-.16],distance:[10.93,9.42],height:[2.74,1.36],region:'安徽',traffic:0},
 {id:'gt',i:0,v:'far',s:5318,speed:34,region:'新疆',traffic:3},
 {id:'apex',i:0,v:'photo',s:20,speed:12,angle:[2.64,2.40],distance:[10.23,11.96],height:[1.48,2.35],traffic:0}
]
function issue(s){errors.push(String(s))}
const encode64=bytes=>{
 let str=''
 for(let i=0;i<bytes.length;i+=16384)str+=String.fromCharCode(...bytes.subarray(i,i+16384))
 return btoa(str)
}
let chunks=[],images=[],audioStats
function output(kind){
 return (chunk,meta)=>{
   const dst=new Uint8Array(chunk.byteLength);chunk.copyTo(dst)
   const config=meta?.decoderConfig?.description
   chunks.push({key:chunk.type==='key',t:chunk.timestamp,kind,config:config&&encode64(new Uint8Array(config)),data:encode64(dst)})
 }
}
function drawText(str,x,y,size,bold,color='#fff',font='"Microsoft YaHei UI","Microsoft YaHei",sans-serif',align='left'){
 c.fillStyle=color;c.textAlign=align;c.textBaseline='middle'
 c.font=bold+' '+size+'px '+font;c.fillText(str,x,y)
}
const brush='STXingkai,"华文行楷",STKaiti,KaiTi,"Microsoft YaHei",sans-serif'
function script(str,x,y,size,align='left'){
 c.save();c.translate(x,y);c.transform(1,0,-.12,1,0,0)
 c.shadowBlur=17;c.shadowColor='#0006';c.shadowOffsetY=4
 drawText(str,0,0,size,500,'#ffffff',brush,align)
 c.strokeStyle='#ffffff';c.lineWidth=size*.012;c.shadowBlur=0;c.shadowOffsetY=0;c.strokeText(str,0,0)
 c.restore()
}
function logo(x,y,scale){
 c.save();c.translate(x,y);c.scale(scale,scale)
 c.fillStyle='#ffcc32';c.beginPath();c.arc(51,15,13,0,2*PI);c.fill()
 c.fillStyle='#fff';c.fill(new Path2D('M0 35 23 9l6 6L41 2l32 33H62L41 14l-16 16h-9l9-11-2-2-14 18zM15 39l16-1 14-12-8 12h24l6 5H10z'))
 c.restore()
}
function textLayer(u){
 const gold='#ffcc32',meta=fleet[cur.id]
 c.save();c.scale(W/1080,H/1920)
 const grad=c.createLinearGradient(0,0,0,1920)
 grad.addColorStop(0,'rgba(1,12,23,.76)');grad.addColorStop(.225,'rgba(5,20,36,.38)')
 grad.addColorStop(.43,'rgba(6,16,26,0)');grad.addColorStop(.64,'rgba(4,11,19,0)');grad.addColorStop(1,'rgba(2,11,21,.57)')
 c.fillStyle=grad;c.fillRect(0,0,1080,1920)
 c.shadowBlur=8;c.shadowColor='#0007';c.shadowOffsetY=3
 if(shot===0||shot===11){
   const start=shot===0,top=start?382:406
   c.save()
   c.translate(0,22*(1-smooth(u*4)))
   logo(468,top-183,1.81)
   script('山河驰迹',540,top,194,'center')
   c.letterSpacing='12px';drawText('中国风景自驾  ·  长途版',540,top+153,41,700,'#fff',undefined,'center')
   c.letterSpacing='0px';c.fillStyle=gold;c.fillRect(462,top+218,156,8)
   c.restore()
   if(start)drawText('网页驾驶游戏 · 实机画面',540,1473,45,700,'#fff',undefined,'center')
   else{
     drawText('你想先开哪一条？',540,1357,59,700,'#fff',undefined,'center')
     drawText('五辆车    ·    四条环线    ·    浏览器可玩',540,1442,37,600,gold,undefined,'center')
   }
 }else{
   const n=cur.i+1
   logo(69,154,1.14)
   drawText('山河驰迹',177,183,40,700)
   c.fillStyle=gold;c.fillRect(70,271,64,8)
   drawText(cur.region,163,274,38,650,gold)
   script(t.cfg.name,68,397,134)
   drawText('单圈  '+(t.len/1000).toFixed(2)+' km',75,524,45,700)
   c.fillStyle='#ffffff48';c.fillRect(76,587,388,6)
   c.fillStyle=gold;c.fillRect(76+(n-1)*97,587,95,6)
   c.save();c.translate(76,cur.v==='seat'?1136:cur.v==='chase'||cur.v==='far'?652:1335)
   let note=shot===1?'每圈超过 20 公里':shot===2?'按 V 开启观景巡航':shot===3?'双向车流，四档可调':shot===4?'沿江湾驶上长桥':shot===5?'落日下的沙脊':shot===6?'沙漠公路':shot===7?'雨后秋林':shot===8?'穿过山间隧道':shot===9?'林间砂石路':'自由驾驶   ·   单圈计时'
   const width=c.measureText(note).width+67
   c.fillStyle='rgba(6,17,29,.74)';c.beginPath();c.roundRect(-7,-12,width+23,77,12);c.fill()
   c.fillStyle=gold;c.fillRect(-6,0,7,51)
   drawText(note,20,25,41,700)
   drawText(meta.name+'   ·   '+meta.kind,0,111,37,600)
   c.restore()
 }
 c.restore()
}
function mix(pair,u){return pair[0]*(1-u)+pair[1]*u}
async function startShot(j){
 shot=j;cur=cuts[j]
 await game.select(cur.id,colors[fleet[cur.id].color])
 t=await game.load(cur.i)
 car=vehicle(t,false,cur.traffic,true,cur.id,cur.s)
 car.v=cur.speed
 cabin.setCar(cur.id)
 if(cur.v==='seat')cabin.resize(innerWidth,innerHeight,W/innerWidth)
}
function advance(steps){
 for(let k=0;k<steps;k++)step(car,t,1/120,{gas:true},()=>{})
}
function paint(u,dt){
 let cfg=cur.v==='photo'?{angle:mix(cur.angle,u),height:mix(cur.height,u),dist:mix(cur.distance,u),fov:54}:{}
 game.draw(car,cur.v,dt,cfg)
 c.drawImage(canvas,0,0,W,H)
 if(cur.v==='seat'){
   const gear=[15.5,26,39,53,64,77].filter(v=>abs(car.v)>v*fleet[cur.id].vmax/77).length+1
   let ins=t.info(car.s),z=ins.zone,dark=ins.type==='tunnel'?smooth(min(car.s-z.start,z.end-car.s)/13):0
   cabin.draw(car.v,clamp(car.steer+t.bend(car.s)*min(car.v,33)*1.8,-1,1),car.brake,dt,min(6,gear),dark,cabinLight(t,car))
   c.drawImage(cab,0,0,W,H)
 }
 textLayer(u)
}

// Original instrumental cue in D major. The pulse lines up with the shot changes.
// The motor follows the same 120 Hz simulation used for each shot.
async function soundtrack(){
 const rate=48000
 const audio=new OfflineAudioContext(2,Math.round(rate*count/fps),rate),now=audio.currentTime
 const bus=audio.createGain(),master=audio.createDynamicsCompressor(),vol=audio.createGain()
 vol.gain.value=.88
 master.threshold.value=-12;master.knee.value=10;master.ratio.value=3.3
 master.attack.value=.006;master.release.value=.17
 bus.connect(master);master.connect(vol);vol.connect(audio.destination)
 const motor=audio.createGain();motor.gain.value=.37;motor.connect(bus)
 const drive=makeMotor(audio,motor)
 for(let i=0;i<aclip.length;i++){const [v,g,skid,dirt,id,surface,pass]=aclip[i];drive.update(1/fps,v,g,skid,dirt,id,surface,pass,i/fps)}
 const noise=audio.createBuffer(1,rate*2,rate),data=noise.getChannelData(0),r=rng(12384)
 for(let i=0;i<data.length;i++)data[i]=r()*2-1
 const delay=audio.createDelay(1),tail=audio.createGain()
 delay.delayTime.value=.375;tail.gain.value=.149;delay.connect(tail);tail.connect(delay);tail.connect(bus)
 function note(t,n,len,gain,form='sine',pan=0,attack=.01,send=true,detune=0){
   if(t>=duration)return
   const s=audio.createOscillator(),out=audio.createGain(),p=audio.createStereoPanner()
   p.pan.value=pan;s.type=form;s.frequency.value=440*2**((n-69+detune/100)/12)
   out.gain.setValueAtTime(0,t);out.gain.linearRampToValueAtTime(gain,t+attack)
   out.gain.exponentialRampToValueAtTime(.0001,t+len)
   s.connect(out);out.connect(p);p.connect(bus);if(send)p.connect(delay)
   s.start(t);s.stop(t+len+.025)
 }
 function kick(t){
   const s=audio.createOscillator(),out=audio.createGain()
   s.frequency.setValueAtTime(122,t);s.frequency.exponentialRampToValueAtTime(48,t+.09)
   out.gain.setValueAtTime(.001,t);out.gain.linearRampToValueAtTime(.27,t+.004);out.gain.exponentialRampToValueAtTime(.0001,t+.32)
   s.connect(out);out.connect(bus);s.start(t);s.stop(t+.344)
 }
 function noiseHit(t,g,hz,len){
   const s=audio.createBufferSource(),f=audio.createBiquadFilter(),out=audio.createGain()
   s.buffer=noise;f.type='highpass';f.frequency.value=hz
   out.gain.setValueAtTime(.0001,t);out.gain.linearRampToValueAtTime(g,t+.003);out.gain.exponentialRampToValueAtTime(.0001,t+len)
   s.connect(f);f.connect(out);out.connect(bus);s.start(t,.48*r());s.stop(t+len)
 }
 const chords=[[38,57,62,64,66],[33,57,61,64,69],[35,54,59,62,66],[31,55,59,62,69]]
 const melody=[74,78,81,0,78,76,74,0,71,74,76,0,74,71,69,0,66,69,74,0,76,81,78,0]
 for(let i=0;i<duration/2;i++){
   let chord=chords[i===11?0:i%4],a=i*2
   for(let j=1;j<5;j++){
     note(a,chord[j],3.65,.038,'sine',-.82+j*.29,.46,true,-4)
     note(a+.012,chord[j],2.74,.019,'triangle',.9-j*.37,.32,true,6)
   }
   for(let k=0;k<8;k++){
     let t=a+k*.25
     if(i>0&&i!==11){
      if(k%4===0||k===3&&i%2)kick(t)
      if(k%4===2){noiseHit(t,.084,1820,.15);note(t,49,.124,.041,'sine',0,.004,false)}
      if(k%2)noiseHit(t,.029,6630,.092)
     }
     if(k%4===0||k===3)note(t,chord[0],k===3?.256:1.01,.115,'sine',0,.009,false)
     const arp=chord[[1,2,3,4,3,2,1,2][k]]+12
     note(t+.012,arp,.47,.041,'triangle',k%2?-.39:.38,.006)
     if(k===0||k===4){
      let n=melody[i*2+k/4]
      if(n){note(t,n,1.86,.092,'sine',.11,.013);note(t,n+12,.47,.029,'triangle',-.13,.004)}
     }
   }
 }
 const end=count/fps
 vol.gain.setValueAtTime(.86,Math.max(.02,end-.88));vol.gain.linearRampToValueAtTime(.001,end-.002)
 const rendered=await audio.startRendering(),len=rendered.length
 let peak=0,power=0
 const enc=new AudioEncoder({output:output('audio'),error:issue})
 enc.configure({codec:'mp4a.40.2',sampleRate:rate,numberOfChannels:2,bitrate:192000})
 for(let i=0;i<len;i+=1024){
    const n=Math.min(len-i,1024),pcm=new Float32Array(2*n)
    for(let k=0;k<2;k++){
      const ch=rendered.getChannelData(k)
      for(let j=0;j<n;j++){let v=ch[j+i];pcm[2*j+k]=v;peak=max(peak,abs(v));power+=v*v}
    }
    const packet=new AudioData({format:'f32',sampleRate:rate,numberOfFrames:n,numberOfChannels:2,timestamp:round(i*1e6/rate),data:pcm})
    enc.encode(packet);packet.close()
    if(enc.encodeQueueSize>72)await enc.flush()
 }
 await enc.flush();enc.close();return {peak,rms:Math.sqrt(power/(2*len)),seconds:len/rate}
}
window.studio={
 prepare(w,h,mode){
    W=w;H=h;screen.width=w;screen.height=h;game.resize(w>800?2:1)
    frame=0;aclip=[];errors=[]
    if(mode==='probe'){duration=1;count=fps}
    if(mode!=='proof'){
      encoder=new VideoEncoder({output:output('video'),error:issue})
      encoder.configure({codec:'avc1.640028',width:w,height:h,framerate:fps,bitrate:w>800?12200000:2500000,
        avc:{format:'avc'},latencyMode:'realtime',bitrateMode:'variable'})
    }
    return {count,seconds:count/fps}
 },
 async sample(j,u=.46){
   await startShot(j);advance(round(240*u));paint(u,0)
   return screen.toDataURL('image/jpeg',.95).split(',')[1]
 },
 async encode(n){
   for(let i=0;i<n&&frame<count;i++,frame++){
     const j=floor(frame/(fps*2)),u=frame/(fps*2)-j,first=shot!==j
     if(first)await startShot(j)
     if(!first)advance(120/fps)
     paint(u,1/fps)
     const ts=round(frame*1e6/fps)
     let pass=0;for(let npc of car.cars)pass=max(pass,1-smooth(abs(npc.s-car.s)/38))
     aclip.push([car.v,car.gas,car.skid,!!car.off,cur.id,car.roadType,pass])
     const f=new VideoFrame(screen,{timestamp:ts,duration:round((frame+1)*1e6/fps)-ts,alpha:'discard'})
     encoder.encode(f,{keyFrame:first});f.close()
     if(encoder.encodeQueueSize>4)await encoder.flush()
     if(errors.length)throw Error(errors.join(' | '))
   }
   await encoder.flush()
   if(frame===count){encoder.close();audioStats=await soundtrack()}
   const packed=chunks;chunks=[]
   if(errors.length)throw Error(errors.join(' | '))
   return {frame,packed,errors,audioStats}
 }
}
