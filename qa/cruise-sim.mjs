import {road,clamp,mod} from '../src/road.js'
import {vehicle,step,resetVehicle} from '../src/drive.js'
import {engines} from '../src/engines.js'
import fs from 'node:fs'
import {strict as assert} from 'node:assert'
const stats=[]
for(let r=0;r<4;r++){
 const t=road(r)
 for(const [idx,id] of Object.keys(engines).entries()){
  const density=idx===4?0:(idx===3?2:3)
  const start=idx===0?0:t.sections[(r+idx+1)%8].start
  const a=vehicle(t,false,density,true,id,start)
  const events=[],controls={cruise:true,gas:true}
  let deviation=0,near=999,hit=0,minSpeed=999,maxSpeed=0
  function notify(k,s){if(k==='hit')hit++;events.push(k)}
  for(let i=0;i<120*2400&&a.laps<1;i++){
    step(a,t,1/120,controls,notify)
    if(i%12)continue
    const gap=Math.abs(a.d-clamp(a.width*.477,2.64,3.19));deviation=Math.max(gap,deviation)
    if(a.clock>12)minSpeed=Math.min(minSpeed,a.v)
    maxSpeed=Math.max(maxSpeed,a.v)
    if(i%24===0)for(const c of a.cars)if(c.dir>0&&Math.abs(c.d-a.d)<2.2){
      near=Math.min(near,mod(c.s-a.s,t.len)-(engines[id].length+c.length)*.5)
    }
  }
  stats.push({r,id,density,start,seconds:Math.round(a.clock),moved:a.meters,checkpoint:events.filter(k=>k==='checkpoint').length,hits:hit,maximumLaneDeviation:deviation,minimumFollowingGap:density?near:null,minimumSpeedAfter12s:minSpeed,peakSpeed:maxSpeed,laps:a.laps})
  console.log(r,id,density,Math.round(a.clock),Math.round(a.meters),hit,deviation.toFixed(2),near.toFixed(1),a.laps)
 }
}
fs.writeFileSync('qa/cruise-sim.json',JSON.stringify(stats,null,2))
assert.ok(stats.every(v=>v.laps===1&&v.hits===0&&v.maximumLaneDeviation<.58&&v.checkpoint===8&&(!v.density||v.minimumFollowingGap>1.2)))
