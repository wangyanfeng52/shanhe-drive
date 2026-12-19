import {mod,clamp} from './road.js'
const $=s=>document.getElementById(s)
const {hypot,min,max,round}=Math
const paper='#ecf1f5',smoke='#9eaebc',yellow='#ffcc31'
const colors={bridge:'#48cfe7',tunnel:'#af95fa',gravel:'#f78c51',wet:'#f78c51'}
const width={bridge:6,tunnel:6,gravel:5,wet:5}
const km=s=>(s/1000).toFixed(2)
const pad=i=>String(i).padStart(2,'0')
const cache=new WeakMap()
function measures(t){
  if(cache.has(t))return cache.get(t)
  let left=1e6,right=-1e6,top=1e6,bottom=-1e6,lo=1e6,hi=-1e6,up=0,last
  for(let p of t.pts){
    left=min(left,p.x);right=max(right,p.x);top=min(top,p.z);bottom=max(bottom,p.z)
    lo=min(lo,p.y);hi=max(hi,p.y)
    if(last)up+=max(0,p.y-last.y)
    last=p
  }
  const m={left,right,top,bottom,lo,hi,up}
  cache.set(t,m);return m
}
function drawPath(canvas,t,focus,current){
  const c=canvas.getContext('2d'),w=canvas.width/2,h=canvas.height/2
  const {left,right,top,bottom}=measures(t)
  const f=min((w-62)/(right-left),(h-49)/(bottom-top))
  function pos(s){
    let p=t.at(s)
    return [w/2+(p.x-(left+right)/2)*f,h/2+(p.z-(top+bottom)/2)*f]
  }
  c.setTransform(2,0,0,2,0,0)
  c.clearRect(0,0,w,h);c.lineCap='round';c.lineJoin='round'
  function line(a,b,color,weight){
    c.beginPath();c.strokeStyle=color;c.lineWidth=weight
    for(let s=a;s<b;s+=14)c.lineTo(...pos(s))
    c.lineTo(...pos(b));c.stroke()
  }
  line(0,t.len,'#05131d',12)
  line(0,t.len,'#65777e',8)
  line(0,t.len,'#e4e8e7',3.5)
  for(let z of t.zones)if(colors[z.type])line(z.start,z.end,colors[z.type],width[z.type])
  let stage=t.sections[focus]
  line(stage.start,stage.s,'#0e1423',10);line(stage.start,stage.s,yellow,6)
  let points=[]
  for(let item of t.sections){
    let [x,y]=pos(item.start);points.push([x,y])
    c.beginPath();c.arc(x,y,12,0,2*Math.PI)
    c.fillStyle=item.index===focus?yellow:'#0b1a29';c.fill();c.lineWidth=1.8
    c.strokeStyle=item.index===focus?'#fff1c3':paper;c.stroke()
    c.fillStyle=item.index===focus?'#121518':paper;c.font='bold 14px Arial'
    c.textAlign='center';c.textBaseline='middle';c.fillText(item.index+1,x,y+1)
  }
  if(current!=null){
    let [x,y]=pos(current)
    c.fillStyle='#33bfff';c.beginPath();c.arc(x,y,6.6,0,Math.PI*2);c.fill()
    c.strokeStyle='white';c.lineWidth=2;c.stroke()
  }
  c.font='bold 12px Arial';c.fillStyle=smoke;c.fillText('N',w-20,18)
  c.beginPath();c.moveTo(w-20,27);c.lineTo(w-14,44);c.lineTo(w-20,41);c.lineTo(w-26,44);c.fill()
  c.font='12px "Microsoft YaHei"';c.textAlign='left';c.fillStyle='#92a5b3';c.fillText('环线示意图',12,h-12)
  return points
}
function profile(t,stage,current){
  const canvas=$('profile'),c=canvas.getContext('2d')
  canvas.width=Math.round(clamp(canvas.clientWidth||760,280,760)*2);const w=canvas.width/2,h=canvas.height/2,{lo,hi}=measures(t)
  const x=s=>4+(w-11)*s/t.len,y=s=>h-16-(h-28)*(t.at(s).y-lo)/(hi-lo)
  c.setTransform(2,0,0,2,0,0);c.clearRect(0,0,w,h)
  const g=c.createLinearGradient(0,0,0,h)
  g.addColorStop(0,'#6f91a973');g.addColorStop(1,'#48668315')
  function fill(a,b,col,stroke){
    c.beginPath()
    for(let s=a;s<b;s+=30)c.lineTo(x(s),y(s))
    c.lineTo(x(b),y(b));c.lineWidth=2;c.strokeStyle=stroke;c.stroke()
    c.lineTo(x(b),h-12);c.lineTo(x(a),h-12);c.fillStyle=col;c.fill()
  }
  fill(0,t.len,g,'#87a5bc');fill(stage.start,stage.s,'#fabc184d',yellow)
  c.textAlign='center';c.font='bold 11px Arial'
  for(let z of t.sections){
    c.beginPath();c.moveTo(x(z.start),10);c.lineTo(x(z.start),h-12)
    c.lineWidth=1;c.strokeStyle='#bed7f032';c.stroke()
    c.fillStyle=z===stage?yellow:smoke;c.fillText(pad(z.index+1),x((z.start+z.s)/2),h-1)
  }
  if(current!=null){
    c.beginPath();c.arc(x(current),y(current),4,0,Math.PI*2);c.fillStyle='#36caff';c.fill()
  }
  c.fillStyle=smoke;c.textAlign='left';c.font='12px "Microsoft YaHei"';c.fillText('相对高差 '+round(hi-lo)+' m',4,13)
}
export function renderItinerary(t,current,race,saved,depart,close){
  let selected=current===null?0:t.info(current).section
  const list=$('stops'),shape=$('routeShape')
  const count=kind=>t.zones.filter(s=>s.type===kind).length
  $('mapStats').textContent='单圈 '+km(t.len)+' km　累计爬升 '+round(measures(t).up)+' m　'+count('bridge')+' 座桥 · '+count('tunnel')+' 条隧道'
  list.innerHTML=t.sections.map(z=>'<button data-stop="'+z.index+'"><b>'+pad(z.index+1)+'</b>'+z.name+'<span>'+km(z.start)+' km</span></button>').join('')
  let points
  function choose(i){
    selected=i
    const section=t.sections[i]
    Array.from(list.children).forEach((b,j)=>b.setAttribute('aria-pressed',i===j?'true':'false'))
    points=drawPath(shape,t,i,current);profile(t,section,current)
    $('mapTip').textContent=race?'计时挑战从起点出发，全程经过七组黄旗。':section.name+' · 本段 '+km(section.s-section.start)+' km'
  }
  Array.from(list.children).forEach((b,i)=>b.onclick=()=>choose(i))
  shape.onclick=e=>{
    const box=shape.getBoundingClientRect(),x=(e.clientX-box.x)/box.width*shape.width/2,y=(e.clientY-box.y)/box.height*shape.height/2
    let best=36,n=-1
    for(let i=0;i<points.length;i++){
     let dist=hypot(x-points[i][0],y-points[i][1])
     if(dist<best){n=i;best=dist}
    }
    if(n>=0)choose(n)
  }
  const canResume=!race&&current==null&&Number.isFinite(saved)&&saved>=0&&saved<t.len
  $('continueTrip').hidden=!canResume
  if(canResume){
    $('continueTrip').textContent='接上次 '+km(saved)+' km'
    $('continueTrip').onclick=()=>depart(saved,true)
  }
  $('depart').textContent=race?'返回':'从这里出发'
  $('depart').onclick=()=>race?close():depart(t.sections[selected].start)
  choose(selected)
}

