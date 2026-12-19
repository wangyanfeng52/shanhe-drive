import {road,mod,routes} from '../src/road.js'
import assert from 'node:assert/strict'
import fs from 'node:fs'
const stats=[]
for(let i=0;i<4;i++){
 let t=road(i),l=0,slope=0,curve=0,at=0,grades=0,peak=0,low=Infinity,minOther=Infinity,pair=[],corners=0,hard=0,last=0,ascent=0
 for(let n=1;n<t.pts.length;n++){
  let a=t.pts[n-1],b=t.pts[n],ds=Math.hypot(b.x-a.x,b.y-a.y,b.z-a.z);l+=ds
  ascent+=Math.max(0,b.y-a.y)
  assert.ok(ds>1.4&&ds<1.46&&Number.isFinite(ds))
  const k=t.bend(a.s,3)
  if(Math.abs(k)>curve){curve=Math.abs(k);at=a.s}
  if(Math.abs(k)>.006&&Math.sign(k)!=last){corners++;last=Math.sign(k)}
  if(Math.abs(k)<.003)last=0
  if(Math.abs(k)>.012)hard+=ds
  slope=Math.max(slope,Math.abs(a.slope));peak=Math.max(peak,a.y);low=Math.min(low,a.y);
  grades+=(Math.abs(a.slope)>.05)?ds:0
  let ins=t.info(a.s);assert.ok(ins.width>=4.679 && ins.width<=7.05)
  if(ins.type==='tunnel')assert.ok(ins.width>=5.449&&ins.width<=5.451)
  if(n%4==0)for(let m=0;m<n-68;m+=4){
    if(n-m>=t.pts.length-69)continue
    let c=t.pts[m],d2=(c.x-b.x)**2+(c.z-b.z)**2
    if(d2<minOther){minOther=d2;pair=[Math.round(b.s),Math.round(c.s)]}
  }
 }
 const zones=t.zones.filter(z=>z.type=='bridge'||z.type=='tunnel').map(z=>{
  let k=0;for(let s=z.start;s<=z.end;s+=5)k=Math.max(k,Math.abs(t.bend(s)))
  return [z.type,z.start,z.end,Math.round(1/k),Math.round(t.at(z.start).y),Math.round(t.at(z.end).y)]
 })
 assert.ok(Math.abs(l-t.len)<1e-6&&l>20000&&t.sections.at(-1).s===t.len)
 const first=t.pts[0],end=t.pts.at(-1)
 for(let k of ['x','y','z','rx','rz','slope'])assert.equal(first[k],end[k])
 let data={route:t.cfg.name,length:l,minRadius:1/curve,at,nearby:Math.sqrt(minOther),pair,grades,slope,low,peak,ascent,corners,hard,zones}
 stats.push(data);console.log(JSON.stringify(data,(k,v)=>typeof v==='number'?+v.toFixed(4):v))
}
if(!process.argv.includes('--preview')){
 for(let t of stats)assert.ok(t.slope<.12&&t.minRadius>33&&t.nearby>49&&t.low>2)
}
fs.writeFileSync('qa/roads.json',JSON.stringify(stats,null,2))

