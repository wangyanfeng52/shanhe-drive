import {routes,mod,clamp,smooth} from './road.js'
import {vehicle,step,resetVehicle} from './drive.js'
import {graphics,cabinLight} from './scene.js'
import {makeCockpit} from './cockpit.js'
import {createAudio} from './audio.js'
import {icon} from './icons.js'
import t0 from '../assets/thumb0.webp'
import t1 from '../assets/thumb1.webp'
import t2 from '../assets/thumb2.webp'
import t3 from '../assets/thumb3.webp'

import {cars,fleet,colors,paintNames} from './fleet.js'
import {renderItinerary} from './itinerary.js'
import apex from '../assets/apex.webp'
import torino from '../assets/torino.webp'
import regent from '../assets/regent.webp'
import atlas from '../assets/atlas.webp'
import gt from '../assets/gt.webp'
const pictures={apex,torino,regent,atlas,gt},showcase={angle:.77,height:1.69,grab:false}
const $=s=>document.getElementById(s),all=s=>[...document.querySelectorAll(s)],text=(s,v)=>{if($(s).textContent!==v)$(s).textContent=v}
const views=['seat','chase','far','nose'],viewNames=['驾驶座','车尾跟随','高位跟随','车头'];
const coarse=matchMedia('(pointer: coarse)').matches;
let prefs={car:'apex',paint:{},travel:{},view:'seat',quality:coarse?0:1,assist:true,cars:2,sound:true,buttons:coarse,best:{}};
try{const data=JSON.parse(localStorage.getItem('shanhe-long-2'));if(data&&views.includes(data.view)&&[0,1,2].includes(data.quality)&&Object.hasOwn(fleet,data.car)&&data.best&&data.paint&&data.travel&&[0,1,2,3].includes(data.cars))prefs={...prefs,...data}}catch{}
function persist(){try{localStorage.setItem('shanhe-long-2',JSON.stringify(prefs));return true}catch{return false}}
const audio=createAudio(),cabin=makeCockpit($('cabin'));
let g,track,a,state='load',resumeTo='',mode=false,showing='',last=0,acc=0,drawTime=0,duration=0,previous=0,feedback,lock=false,gear=1;
let cruising=false
const cruiseInput={gas:true,cruise:true}
const input={},fingers=new Map(),keys=new Set();
const ctrlCodes={ArrowUp:'gas',ArrowDown:'brake',ArrowLeft:'left',ArrowRight:'right',KeyW:'gas',KeyS:'brake',KeyA:'left',KeyD:'right',Space:'hand'};
const photo={angle:.74,dist:7.6,height:1.75,hide:false,fov:48}
const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
const pressed=(el,on)=>el.setAttribute('aria-pressed',String(on));
function flag(msg,ms=1560){clearTimeout(feedback);text('feedback',msg);feedback=setTimeout(()=>text('feedback',''),ms)}
function time(t){return String(Math.floor(t/60)).padStart(2,'0')+':'+String(Math.floor(t)%60).padStart(2,'0')+'.'+String(Math.floor(t*100)%100).padStart(2,'0')}
function init(){
 all('[data-i]').forEach(i=>i.innerHTML=icon(i.dataset.i));
 $('routes').innerHTML=routes.map((r,i)=>'<button data-route="'+i+'" title="'+r.province+' · '+r.name+'"><img alt="" src="'+[t0,t1,t2,t3][i]+'"><span>'+r.name+'</span><i class="check">'+icon('check')+'</i></button>').join('');
 $('colors').innerHTML=colors.map((c,i)=>'<button style="--paint:'+c+'" data-color="'+i+'" aria-label="'+paintNames[i]+'" title="'+paintNames[i]+'"></button>').join('');
 garageControls();updateSpec();$('rev').innerHTML='<b></b>'.repeat(18);
 all('[data-route]').forEach((b,i)=>b.onclick=()=>switchRoute(i));
 all('[data-color]').forEach((b,i)=>b.onclick=()=>paint(i));
 all('[data-action]').forEach(b=>b.onclick=()=>action(b.dataset.action));
 for(let k of ['sound','buttons','assist'])$(k).checked=prefs[k];
 $('quality').value=prefs.quality;$('view').value=prefs.view;
 $('quality').onchange=()=>{prefs.quality=+$('quality').value;resize();persist()};
 $('view').onchange=()=>{prefs.view=$('view').value;sync();persist()};
 $('sound').onchange=()=>audioOn($('sound').checked);
 $('assist').onchange=()=>{prefs.assist=$('assist').checked;persist();if(state==='menu')setMode(mode)};
 $('cars').value=prefs.cars;$('cars').onchange=()=>{prefs.cars=+$('cars').value;persist()};
 $('buttons').onchange=()=>{prefs.buttons=$('buttons').checked;sync();persist()};
 $('free').onclick=()=>setMode(false);$('timed').onclick=()=>setMode(true);
 $('start').onclick=()=>start(0);$('panel').oncancel=e=>{e.preventDefault();action('back')};
 $('panel').addEventListener('click',evt=>{if(evt.target===$('panel')){let r=$('panel').getBoundingClientRect();if(evt.clientX<r.left||evt.clientX>r.right||evt.clientY<r.top||evt.clientY>r.bottom)action('back')}});
 showSound();setupControls();setupPhoto()
}
function bestId(){return prefs.car+'-'+track.id+((state==='menu'||state==='garage'?prefs.assist:a.steeringAssist)?'':'-manual')}
function setMode(timed){
 mode=timed;pressed($('free'),!mode);pressed($('timed'),mode);text('beginLabel',mode?'全程':'选起点');text('record',mode?(prefs.best[bestId()]?'最佳 '+time(prefs.best[bestId()]):'7 组旗门'):'');
 $('start').firstElementChild.textContent=timed?'开始挑战':'开始驾驶'
}
function updateSpec(){
 const c=fleet[prefs.car],i=cars.indexOf(c),k=prefs.paint[c.id]??c.color
 const series={apex:'APEX',torino:'TORINO',regent:'REGENT',atlas:'ATLAS',gt:'FALCON'}
 text('carNo',String(i+1).padStart(2,'0')+' / 05')
 text('carType',c.kind+'　·　'+series[c.id]);text('carName',c.name);text('currentCar',c.name)
 text('carTech',c.drive);text('maxSpeed',c.top);text('accel',c.zero.toFixed(1));text('colorLabel',paintNames[k])
 all('[data-choose]').forEach(b=>pressed(b,b.dataset.choose===c.id))
 all('[data-color]').forEach(b=>pressed(b,+b.dataset.color===k))
}
function paint(i){
 prefs.paint[prefs.car]=i;g.paint(colors[i]);updateSpec();persist();drawTime=0
}
async function chooseCar(id){
 if(lock||!fleet[id]||!['menu','garage'].includes(state))return
 lock=true
 try{
   await g.select(id,colors[prefs.paint[id]??fleet[id].color])
   prefs.car=id;updateSpec();persist();setMode(mode);drawTime=0;last=0
   if(state==='garage')$('lineup').querySelector('[data-choose='+id+']').scrollIntoView({block:'nearest',inline:'nearest'})
   render(0)
 }catch(err){failure(err)}finally{lock=false}
}
function cycleCar(direction){chooseCar(cars[mod(cars.indexOf(fleet[prefs.car])+direction,cars.length)].id)}
function garageControls(){
 $('lineup').innerHTML=cars.map(c=>'<button data-choose="'+c.id+'" aria-label="'+c.name+'"><img src="'+pictures[c.id]+'" alt=""><span>'+c.name+'</span><i>'+icon('check')+'</i></button>').join('')
 all('[data-choose]').forEach(b=>b.onclick=()=>chooseCar(b.dataset.choose))
 $('swatches').innerHTML=$('colors').innerHTML
 const grip=$('spin');let x,y
 grip.onpointerdown=e=>{grip.setPointerCapture(e.pointerId);x=e.clientX;y=e.clientY;showcase.grab=true}
 grip.onpointermove=e=>{
  if(!grip.hasPointerCapture(e.pointerId))return
  showcase.angle+=(x-e.clientX)*.009
  showcase.height=clamp(showcase.height+(e.clientY-y)*.013,.68,3.72)
  x=e.clientX;y=e.clientY;drawTime=0
 }
 grip.onlostpointercapture=grip.onpointercancel=()=>showcase.grab=false
 grip.onwheel=e=>{showcase.angle+=e.deltaY*.002;drawTime=0}
}
function bookmark(){
 if(track&&a&&!a.race&&a.meters>35&&a.s>=0&&a.s<track.len){
   prefs.travel[track.id]={s:a.s,startS:a.startS,progress:a.progress,laps:a.laps,meters:a.meters,lapDistance:a.lapDistance};persist()
 }
}
function itinerary(){
 if(['photo','garage','finish','load'].includes(state))return
 if(state==='drive'||state==='count')pause()
 openPanel('itinerary')
 const saved=prefs.travel[track.id]
 renderItinerary(track,state==='menu'?null:a.s,mode,saved?.s??saved,(s,restore)=>start(s,restore?saved:null),()=>action('back'))
}
async function switchRoute(i){
 if(lock||state!=='menu'&&state!=='load'||track?.id===i)return;
 lock=true;
 if(track){$('load').className='wait';$('load').hidden=false;await new Promise(r=>setTimeout(r,25))}
 try{
   await g.select(prefs.car,colors[prefs.paint[prefs.car]??fleet[prefs.car].color]);track=await g.load(i);a=vehicle(track,false,0,true,prefs.car);state='menu';last=0;drawTime=0;
   text('route',track.cfg.name);text('place',track.cfg.province);text('km',(track.len/1000).toFixed(2)+' km');text('level',track.cfg.level);text('sun',track.cfg.weather);
   all('[data-route]').forEach((b,j)=>pressed(b,j===i));setMode(mode);
   sync();g.draw(a,'menu',0);$('load').hidden=true
 }catch(e){failure(e)}finally{lock=false}
}
function showSound(){all('[data-action=audio]').forEach(b=>{b.innerHTML='<i>'+icon(prefs.sound?'sound':'mute')+'</i>';b.title=prefs.sound?'关闭声音 M':'开启声音 M';b.setAttribute('aria-label',b.title);pressed(b,prefs.sound)});$('sound').checked=prefs.sound}
function audioOn(on){
 prefs.sound=audio.enable(on);if(on&&!prefs.sound)flag('浏览器未提供音频设备');
 if(on&&state==='menu'){audio.pause(false);audio.cue('select');setTimeout(()=>{if(state==='menu')audio.pause(true)},290)}
 showSound();persist()
}
function resize(){
 g.resize(prefs.quality);if(prefs.view==='seat'&&state!=='load'&&state!=='menu')cabin.resize(innerWidth,innerHeight,clamp(devicePixelRatio,1,2));
 drawTime=0;if(track)render(0)
}
function sync(){
 $('menu').hidden=state!=='menu';$('garage').hidden=state!=='garage';$('photo').hidden=state!=='photo';
 const inCar=['drive','count','paused','finish'].includes(state);
 $('hud').hidden=!inCar;$('hud').classList.toggle('touch',prefs.buttons);$('hud').classList.toggle('seated',prefs.view==='seat');
 $('cabin').hidden=!(inCar&&prefs.view==='seat');
 if(!$('cabin').hidden)cabin.setCar(prefs.car);if(!$('cabin').hidden)cabin.resize(innerWidth,innerHeight,clamp(devicePixelRatio,1,2));
 drawTime=0
}
function clearKeys(){cruising=false;keys.clear();fingers.clear();updateKeys()}
function start(startS=0,saved=null){
 if(lock||!track)return;
 closePanel();clearKeys();flag('');a=vehicle(track,mode,prefs.cars,prefs.assist,prefs.car,startS);
 if(!mode&&saved&&typeof saved==='object'&&['s','startS','progress','laps','meters','lapDistance'].every(k=>Number.isFinite(saved[k]))&&saved.s>=0&&saved.s<track.len){
   for(let k of ['startS','progress','laps','meters','lapDistance'])a[k]=saved[k]
 }
 gear=1;duration=mode?3:0;
 state=mode?'count':'drive';previous=4;acc=0;text('count',mode?'3':'');audio.pause(false);if(prefs.sound)audio.enable(true);
 sync();document.activeElement?.blur();render(0);last=performance.now()
}
function home(){bookmark();closePanel();clearKeys();audio.pause(true);state='menu';a=vehicle(track,false,0,true,prefs.car);setMode(mode);flag('');sync();last=0}
function openPanel(which){
 showing=which;
 $('pause').querySelector('[data-action=reset]').hidden=resumeTo==='count';
 $('cruise').hidden=resumeTo!=='drive'||a?.race||!a?.steeringAssist;
 $('panel').classList.toggle('plan',which==='itinerary');const titles={itinerary:track.cfg.name+' · 路线图',help:'驾驶指南',settings:'游戏设置',pause:'已暂停',finish:'抵达终点'};
 text('heading',titles[which]);for(let k of Object.keys(titles))$(k).hidden=k!==which;
 if(!$('panel').open)$('panel').showModal();
 $('panel').scrollTop=0;$('panel').querySelector('[data-action=back]').focus({preventScroll:true})
}
function closePanel(){showing='';$('panel').close()}
function pause(){
 if(!['drive','count'].includes(state))return;
 bookmark();resumeTo=state;state='paused';audio.pause(true);clearKeys();openPanel('pause')
}
function resume(){
 if(state!=='paused')return;
 closePanel();state=resumeTo;clearKeys();audio.pause(false);sync();last=performance.now()
}
function toggleCruise(){
 if(state==='paused'&&resumeTo==='drive')resume()
 if(state!=='drive')return
 if(a.race||!a.steeringAssist){flag('观景巡航仅在开启弯道辅助的自由驾驶中可用');return}
 if(cruising){cruising=false;flag('已接管驾驶');return}
 if(a.off||a.d<1.54||a.v<-.1||Math.abs(a.heading)>.12||a.hit>0){flag('请先回到右侧车道，或按 R 复位');return}
 if(input.hand||input.left||input.right||input.brake){flag('请先松开方向和刹车');return}
 cruising=true;flag('观景巡航已开启，踩刹车或转向即可接管',2200)
}
function action(k){
 if(lock||!track)return;
 if(k==='garage'&&state==='menu'){state='garage';showcase.angle=.76;showcase.height=1.68;sync();document.activeElement?.blur();return}
 if(k==='exitGarage'&&state==='garage'){state='menu';setMode(mode);sync();document.activeElement?.blur();return}
 if(k==='nextCar'||k==='prevCar')return cycleCar(k==='nextCar'?1:-1)
 if(k==='routeMap')return itinerary()
 if(k==='help'||k==='settings')openPanel(k);
 if(k==='back'){
  if(state==='finish')home();
  else if(state==='paused'){if(showing==='pause')resume();else openPanel('pause')}
  else closePanel()
 }
 if(k==='audio')audioOn(!prefs.sound);
 if(k==='full'){try{const promise=document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen();promise.catch(()=>flag('浏览器未允许全屏'))}catch{flag('此浏览器不支持全屏')}}
 if(k==='pause')pause();
 if(k==='cruise')toggleCruise();
 if(k==='resume')resume();
 if(k==='restart')start(a.startS);
 if(k==='home')home();
 if(k==='camera'){
  prefs.view=views[(views.indexOf(prefs.view)+1)%views.length];$('view').value=prefs.view;persist();sync();flag(viewNames[views.indexOf(prefs.view)],950)
 }
 if(k==='photo'&&['drive','photo'].includes(state)){
  if(state==='photo'){state='drive';audio.pause(false)}
  else{state='photo';audio.pause(true);flag('');photo.fov=innerWidth<innerHeight?63:48;photo.dist=Math.max(7.6,innerHeight/innerWidth*4.6);$('zoom').value=photo.dist*10}
  clearKeys();sync();last=performance.now()
 }
 if(k==='reset'&&(state==='drive'||state==='paused'&&resumeTo==='drive')){
  if(state==='paused')resume();
  resetVehicle(a,track);clearKeys();flag('已回到车道'+(a.race?' · 加时 2 秒':''))
 }
}
function finish(){
 state='finish';drawTime=0;clearKeys();const total=a.clock+a.penalty,best=prefs.best[bestId()],win=!best||total<best;
 if(win)prefs.best[bestId()]=total;
 let stored=persist();text('time',time(total));
 text('summary',fleet[prefs.car].name+' · '+track.cfg.name+' · '+(track.len/1000).toFixed(2)+' km\n'+(win?'个人最佳成绩':'个人最佳  '+time(best))+'\n'+(a.penalty?'本圈含罚时 '+a.penalty+' 秒':'本圈无罚时')+(stored?'':'\n浏览器已禁用本地存储'));
 openPanel('finish');setTimeout(()=>{if(state==='finish')audio.pause(true)},1030)
}
function notify(kind,lab){
 if(kind==='hit')cruising=false
 audio.cue(kind);
 if(kind==='finish')finish();
 else flag(kind==='hit'?lab+(a.race?' · 加时 2 秒':''):(a.race?'通过旗门 '+(a.stage+1)+' / 7':('进入 '+track.sections[(a.stage+1)%8].name)),1270)
}
function updateKeys(){
 const active=new Set([...keys,...fingers.values()]);
 if(cruising&&active.size){cruising=false;flag('已接管驾驶',880)}
 for(let s of ['left','right','gas','brake','hand'])input[s]=active.has(s);
 all('[data-key]').forEach(b=>b.classList.toggle('held',input[b.dataset.key]))
}
function setupControls(){
 document.addEventListener('keydown',e=>{
  if(lock||e.ctrlKey||e.metaKey||e.altKey)return;
  const k=e.code;
  if(showing)return;
  if((state==='menu'||state==='garage')&&!e.repeat){
   if(k==='KeyQ'||k==='KeyE'){cycleCar(k==='KeyQ'?-1:1);return}
   if(k==='KeyG'){action(state==='menu'?'garage':'exitGarage');return}
  }
  if(state==='garage'){
   if(e.repeat)return
   if(k==='ArrowRight'||k==='ArrowLeft'){e.preventDefault();cycleCar(k==='ArrowRight'?1:-1)}
   if(k==='Escape'||(k==='Enter'&&!(e.target instanceof HTMLButtonElement)))action('exitGarage')
   return
  }
  if(state==='menu'){
    if(e.repeat)return;
    if(k==='ArrowRight'||k==='ArrowLeft'){e.preventDefault();switchRoute(mod(track.id+(k==='ArrowRight'?1:-1),4))}
    if(k==='Enter'&&!(e.target instanceof HTMLButtonElement))start();
    if(k==='KeyM')action('audio');if(k==='KeyN')itinerary();
    return
  }
  if(state==='photo'){if(['KeyP','Escape'].includes(k)&&!e.repeat)action('photo');return}
  if(!['drive','count'].includes(state))return;
  if(ctrlCodes[k]){e.preventDefault();if(!e.repeat){keys.add(ctrlCodes[k]);updateKeys()}}
  else if(!e.repeat){let cmd={Escape:'pause',KeyM:'audio',KeyC:'camera',KeyP:'photo',KeyR:'reset',KeyF:'full',KeyN:'routeMap',KeyV:'cruise'}[k];if(cmd){e.preventDefault();action(cmd)}}
 });
 document.addEventListener('keyup',e=>{keys.delete(ctrlCodes[e.code]);updateKeys()});
 for(const b of all('[data-key]')){
  b.onpointerdown=e=>{e.preventDefault();b.setPointerCapture(e.pointerId);fingers.set(e.pointerId,b.dataset.key);updateKeys()};
  b.onlostpointercapture=b.onpointerup=b.onpointercancel=e=>{fingers.delete(e.pointerId);updateKeys()};
  b.oncontextmenu=e=>e.preventDefault()
 }
 window.addEventListener('blur',()=>{clearKeys();pause()});document.addEventListener('visibilitychange',()=>{if(document.hidden)pause();last=0});
 window.addEventListener('resize',resize);window.addEventListener('pagehide',bookmark)
}
function setupPhoto(){
 function change(){photo.angle=+$('angle').value/100;photo.height=+$('height').value/100;photo.dist=+$('zoom').value/10;drawTime=0}
 for(let k of ['angle','height','zoom'])$(k).oninput=change;
 $('hidecar').onclick=()=>{photo.hide=!photo.hide;text('hidecar',photo.hide?'显示车辆':'隐藏车辆');drawTime=0};
 let px,py;
 $('drag').onpointerdown=e=>{e.target.setPointerCapture(e.pointerId);px=e.clientX;py=e.clientY};
 $('drag').onpointermove=e=>{if(e.target.hasPointerCapture(e.pointerId)){$('angle').value=mod(+$('angle').value+px-e.clientX+314,628)-314;$('height').value=+$('height').value+(e.clientY-py)*1.7;px=e.clientX;py=e.clientY;change()}};
 $('drag').onwheel=e=>{$('zoom').value=+$('zoom').value+e.deltaY*.055;change()};
 $('save').onclick=()=>{
   g.resize(2);g.draw(a,'photo',0,photo);
   const el=document.createElement('a');el.download='山河驰迹_'+track.cfg.name+'_'+Date.now()+'.png';el.href=$('screen').toDataURL('image/png');el.click();g.resize(prefs.quality);drawTime=0
 }
}

const map=$('map').getContext('2d');
function minimap(){
 const c=map,p=track.at(a.s,a.d);
 c.setTransform(2,0,0,2,188,188);c.clearRect(-94,-94,188,188);
 c.save();c.beginPath();c.arc(0,0,89,0,Math.PI*2);c.clip();
 c.fillStyle='#0a111bd1';c.fillRect(-94,-94,188,188);
 c.rotate(p.yaw-a.heading);c.scale(.226,.226);c.translate(-p.x,-p.z);
 function stroke(from,to,color,w){
  c.beginPath();c.lineWidth=w;c.strokeStyle=color;c.lineCap='round';
  for(let s=from;s<=to;s+=7){let q=track.at(s);c.lineTo(q.x,q.z)}
  c.stroke()
 }
 stroke(a.s-490,a.s+490,'#475763',48);
 stroke(a.s-490,a.s,'#dde1e7',23);stroke(a.s,a.s+490,'#ffcc33',25);
 for(let [x,col,size] of [[track.at(track.sections[a.stage]?.s??0),'#fff',24],...a.cars.filter(v=>Math.abs(mod(v.s-a.s+track.len/2,track.len)-track.len/2)<456).map(o=>[track.at(o.s,o.d),o.dir>0?'#fff':'#92c6e9',12])]){
   c.beginPath();c.fillStyle=col;c.arc(x.x,x.z,size,0,Math.PI*2);c.fill()
 }
 c.restore();c.beginPath();c.arc(0,0,89,0,Math.PI*2);c.strokeStyle='#ffffff7d';c.lineWidth=1.5;c.stroke();
 c.beginPath();c.moveTo(0,-14);c.lineTo(10,11);c.lineTo(0,6);c.lineTo(-10,11);c.closePath();c.fillStyle='#fff';c.strokeStyle='#111';c.lineWidth=3;c.stroke();c.fill()
}
function hud(dt){
 $('mirror').hidden=!(prefs.view==='seat'&&prefs.quality>0&&innerWidth>=810&&innerWidth/innerHeight>1.22&&!a.race);
 const v=Math.abs(a.v),speed=Math.round(v*3.6),threshold=[15.5,26,39,53,64,77].map(x=>x*fleet[prefs.car].vmax/77);
 while(gear<6&&v>threshold[gear-1])gear++;
 while(gear>1&&v<threshold[gear-2]*.84)gear--;
 const value=a.v<-.12?'R':v<.08?'N':gear;
 const ins=track.info(a.s),zone=ins.zone
 const dark=ins.type==='tunnel'?smooth(Math.min(a.s-zone.start,zone.end-a.s)/13):0
 if(!$('cabin').hidden)cabin.draw(a.v,clamp(a.steer+(a.steeringAssist?track.bend(a.s)*Math.min(v,33)*1.8:0),-1,1),a.brake,dt,value,dark,cabinLight(track,a));
 text('speed',String(speed));text('gear',value);
 let section=track.sections[Math.min(7,a.stage)]
 text('dest',a.race?(a.stage===7?'终点':'旗门 '+(a.stage+1)+' / 7'):section.name)
 const delta=Math.max(0,section.s-a.s);text('distance',delta<1000?Math.round(delta)+' m':(delta/1000).toFixed(2)+' km')
 const progress=a.race?a.s:a.lapDistance
 text('small',a.race?track.cfg.name+' · 罚时 '+a.penalty+' 秒':('第 '+(a.laps+1)+' 圈   '+(progress/1000).toFixed(2)+' / '+(track.len/1000).toFixed(2)+' km'))
 $('progress').style.width=(100*clamp(progress/track.len,0,1))+'%'
 const look=track.info(a.s+Math.max(60,Math.min(135,v*2.42)))
 const names={bridge:'桥梁路段',tunnel:'隧道',wet:'湿滑路面',gravel:'砂石路面',pass:'窄路'}
 const sign=look.zone&&look.zone!==zone?'前方'+names[look.zone.type]:zone?names[zone.type]:''
 let slope=track.at(a.s+19).slope*100
 let hint=[cruising?'观景巡航':'',sign,Math.abs(slope)>=4?(slope>0?'上坡 ':'下坡 ')+Math.abs(slope).toFixed(1)+'%':'',a.assist?'跟车中':a.bendAssist?'辅助控速':''].filter(Boolean).join(' · ')
 $('notice').hidden=!hint;text('notice',hint)
 text('timer',a.race?time(a.clock+a.penalty):'');
 const warning=Math.abs(track.bend(a.s+Math.max(v,14)*1.5,15))*v*v>fleet[prefs.car].grip*1.13;
 text('prompt',!a.race&&!cruising&&a.meters<5?(prefs.buttons?(a.steeringAssist?'按住油门，或从暂停菜单开启巡航':'手动转向 · 按住油门加速'):a.steeringAssist?'W 加速 · C 切换视角 · V 观景巡航':'手动转向 · W 加速，A / D 转弯'):(a.race||!a.steeringAssist)&&warning?'前方急弯，注意减速':'');
 if(prefs.view!=='seat')for(let i=0;i<18;i++)$('rev').children[i].classList.toggle('on',i<Math.floor(2+v/threshold[gear-1]*16));
 minimap()
}
function render(dt){
 const view=['menu','garage','photo'].includes(state)?state:prefs.view;
 g.draw(a,view,dt,state==='garage'?showcase:photo);if(!$('hud').hidden)hud(dt)
}
function loop(now){
 if(!lock&&!document.hidden&&track){
  let dt=last?clamp((now-last)/1000,0,.25):0;
  if(state==='count'){
    duration-=dt;
    const n=Math.ceil(duration);
    if(n!==previous){text('count',n>0?n:'出发');previous=n;audio.cue(n>0?'tick':'go')}
    if(duration<=0){state='drive';dt=0}
  }
  if(state==='drive'){
    if(a.clock>.76)text('count','');
    acc+=dt;
    const previousLaps=a.laps
    while(acc>=1/120&&!a.done){
      step(a,track,1/120,cruising?cruiseInput:input,notify);acc-=1/120
      if(cruising&&a.laps>previousLaps){acc=0;pause();text('heading','巡航已完成一圈');last=now;requestAnimationFrame(loop);return}
    }
    let pass=0
    if(prefs.sound)for(let npc of a.cars){
      const d=Math.abs(npc.s-a.s),gap=Math.min(d,track.len-d)
      if(gap<36)pass=Math.max(pass,(1-smooth(gap/36))*clamp(Math.abs(npc.v-a.v)/48,0,1))
    }
    audio.update(dt,a.v,a.gas,a.skid,a.off||a.roadType==='gravel',prefs.car,a.roadType,pass);
    if(!a.race&&Math.floor(a.clock/8)!==Math.floor((a.clock-dt)/8))bookmark()
  }
  if(!drawTime||['drive','count'].includes(state)||(state==='menu'||state==='garage')&&!reduced&&!showing&&now-drawTime>58){
   render(state==='menu'||state==='garage'?Math.min(.12,(now-drawTime)/1000):dt);drawTime=now
  }
 }
 last=now;requestAnimationFrame(loop)
}
function failure(error){
 console.error(error);$('load').hidden=false;$('load').className='';text('status','未能绘制三维画面。请使用开启硬件加速、支持 WebGL 2 的 Chrome 或 Edge。')
}
try{
 init();g=graphics($('screen'));g.resize(prefs.quality);
 $('screen').addEventListener('webglcontextlost',e=>{e.preventDefault();pause();flag('显卡渲染已暂停，等待浏览器恢复',60000)});
 $('screen').addEventListener('webglcontextrestored',()=>{flag('画面已恢复');drawTime=0});
 switchRoute(0);requestAnimationFrame(loop)
}catch(err){failure(err)}



