// Manual-mode checks use a simulated keyboard. They do not demonstrate
// human lap times. The controller sees road curvature and the advised speed.
import {vehicle,step} from '../src/drive.js';
import {road,routes} from '../src/road.js';
import {engines} from '../src/engines.js';
import assert from 'node:assert/strict';

const dt=1/120;
const runs=[];
for(let i=0;i<routes.length;i++){
  const t=road(i);
  for(const car of Object.keys(engines)){
    const a=vehicle(t,true,false,false,car);
    let hits=0,flags=0,finish=0,maxLateral=0,off=0,cmd={};
    const notify=k=>{hits+=k==='hit';flags+=k==='checkpoint';finish+=k==='finish'};
    for(let j=0;j<120*1500&&!a.done;j++){
      // Ten decisions per second. Apply only binary throttle, braking and
      // direction keys. No direct edits to position, speed or orientation.
      if(j%12===0){
        const turn=t.bend(a.s+a.v*.087,5);
        const correction=turn*a.v-4.1*a.heading-.25*(a.d-1.9)-a.steer*.115;
        const target=Math.min(38,a.targetSpeed/3.6*.82);
        cmd={gas:a.v<target,brake:a.v>target+1,left:correction<-.023,right:correction>.023};
      }
      step(a,t,dt,cmd,notify);
      maxLateral=Math.max(maxLateral,Math.abs(a.d));
      if(a.off)off+=dt;
      assert(!a.assist&&!a.bendAssist);
    }
    runs.push({route:t.cfg.name,car,seconds:+a.clock.toFixed(2),hits,off:+off.toFixed(1),flags,maxLateral:+maxLateral.toFixed(2)});
    assert(a.done&&a.s===t.len,t.cfg.name+' '+car+' lap timeout');
    assert.deepEqual([a.stage,flags,finish,hits,off],[t.sections.length-1,t.sections.length-1,1,0,0],t.cfg.name+' '+car);
    // A permanently straight steering wheel must fail even on the long
    // desert approach. This distinguishes manual steering from road assist.
    const straight=vehicle(t,true,false,false,car);
    for(let j=0;j<120*100&&!straight.penalty;j++)step(straight,t,dt,{gas:true});
    assert.equal(straight.penalty,2,t.cfg.name+' manual steering is inactive');
  }
}
console.table(runs);
console.log('PASS',runs.length,'manual laps,',runs.length,'hands-off controls, 120 Hz');
