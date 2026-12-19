// Offline deterministic tests. Run node qa/physics.mjs [--stress].
// A timer in this file is simulated driving time, not a browser FPS estimate.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {road,routes,mod,rng} from '../src/road.js';
import {vehicle,resetVehicle,step} from '../src/drive.js';
import {engines} from '../src/engines.js';

const {abs,hypot,max,min,round}=Math,dt=1/120,W={gas:true},S={brake:true},idle={};
const f=n=>+n.toFixed(3), report=[],counts=[],specs=[];
const digest=()=>Object.fromEntries(['road','drive','engines'].map(k=>[k,
  createHash('sha256').update(readFileSync(new URL('../src/'+k+'.js',import.meta.url))).digest('hex').slice(0,12)]));
const rev=digest();console.log('Source revisions',rev);
const separation=(x,y,L)=>abs(mod(x-y+.5*L,L)-.5*L);

// Check power curves on a flat dry straight with no artificial speed cap.
for(const [name,e] of Object.entries(engines)){
  const straight=type=>({len:80000,sections:[{s:80000}],at:()=>({slope:0}),bend:()=>0,
    info:()=>({type,width:6.2,limit:150})});
  const t=straight('asphalt'),a=vehicle(t,true,0,true,name);
  let zero;
  for(let i=0;i<120*120;i++){
    step(a,t,dt,W);
    if(!zero&&a.v*3.6>=100)zero=a.clock;
  }
  assert(abs(zero-e.zero)<dt+.0001,name+' 0–100');
  assert.equal(round(a.v*3.6),e.top,name+' top speed');
  const stops={};
  for(const type of ['asphalt','wet','gravel']){
    const route=straight(type),b=vehicle(route,true,0,false,name);
    b.v=100/3.6;
    while(b.v>0&&b.clock<7)step(b,route,dt,S);
    assert(b.v===0&&b.s>0);
    stops[type]=f(b.s);
  }
  assert(stops.asphalt<stops.wet&&stops.asphalt<stops.gravel);
  specs.push({name,zero:f(zero),speed120s:f(a.v*3.6),...stops});
}
console.table(specs);

function checkRoad(t){
  assert(t.len>=20000);
  assert.equal(t.sections.length,8);
  assert.equal(t.sections.at(-1).s,t.len);
  let measured=0,peak=0,grade=0,narrow=Infinity;
  const types=new Set();
  for(let i=0;i<t.pts.length;i++){
    const p=t.pts[i],q=t.at(p.s),prev=t.pts[i-1],alt=t.at(p.s-2*t.len),info=t.info(p.s);
    if(i>0)measured+=hypot(p.x-prev.x,p.y-prev.y,p.z-prev.z);
    assert(hypot(p.x-q.x,p.y-q.y,p.z-q.z)<1e-5);
    assert(hypot(p.x-alt.x,p.y-alt.y,p.z-alt.z)<1e-5);
    assert(abs(hypot(q.rx,q.rz)-1)<1e-5);
    assert(info.width>=4.67&&info.width<=7.1);
    narrow=min(narrow,info.width);grade=max(grade,abs(q.slope));peak=max(peak,abs(t.bend(p.s,7)));
    types.add(info.pass?'pass':info.type);
  }
  assert(abs(measured-t.len)<1e-5);
  assert(t.sections.every((c,i)=>c.s>(i?t.sections[i-1].s:0)));
  // The desert route has extra gravel sections and no wet pavement.
  const expected=new Set(['asphalt',...t.cfg.zones.map(zone=>zone[2])]);
  assert.deepEqual([...types].sort(),[...expected].sort());
  assert(['asphalt','bridge','gravel','pass','tunnel'].every(type=>types.has(type)));
  if(t.cfg.name!=='鸣沙山')assert(types.has('wet'));
  const levels=[0,1,2,3].map(level=>vehicle(t,false,level).cars.length);
  assert.equal(levels[0],0);
  assert(levels[3]>levels[2]&&levels[2]>levels[1]&&levels[1]>0);
  assert(t.len/levels[2]>=130&&t.len/levels[2]<=165);
  const base=vehicle(t);
  assert.deepEqual(base.cars,vehicle(t,false,2).cars);
  assert.equal(vehicle(t,false,false).cars.length,0);
  assert.equal(vehicle(t,true,true).cars.length,0);
  assert.deepEqual([...new Set(base.cars.map(x=>x.kind))].sort(),['coach','sedan','suv','van']);
  counts.push({name:t.cfg.name,metres:f(measured),radius:f(1/peak),gradePct:f(grade*100),halfWidth:narrow,
    light:levels[1],normal:levels[2],busy:levels[3],perKm:f(levels[2]/t.len*1000)});
}

// An independent cyclic order for each lane allows detection of a pass-through
// without re-sorting or comparing every pair. The gap sum must equal one lap.
function monitor(a,t){
  const e=engines[a.carId],L=t.len;
  const rings=[1,-1].map(dir=>a.cars.filter(c=>c.dir===dir).sort((x,y)=>dir*(x.s-y.s)));
  return function check(){
    let minimum=Infinity;
    for(const line of rings){
      if(!line.length)continue;
      let sum=0;
      for(let i=0;i<line.length;i++){
        const c=line[i],lead=line[i+1===line.length?0:i+1];
        if(!(Number.isFinite(c.v+c.d+c.s)&&c.s>=0&&c.s<L&&c.dir*c.v>=0&&c.dir*c.d>2.58&&c.spin>=0&&c.spin<Math.PI*2))
          throw Error('Invalid NPC '+JSON.stringify(c));
        let gap=(lead.s-c.s)*c.dir;
        if(gap<=0)gap+=L;
        sum+=gap;
        if(line.length>1)minimum=min(minimum,gap-(lead.length+c.length)*.5);
        if(abs(c.d-a.d)<(e.width+c.width)*.5&&separation(c.s,a.s,L)<(e.length+c.length)*.5)
          throw Error('Player overlap at '+a.s+' m '+a.clock+' s');
      }
      if(abs(sum-L)>1e-5)throw Error('NPC order changed at '+a.clock+' s');
    }
    if(minimum<.6)throw Error('NPC bumper clearance '+minimum+' m at '+a.clock+' s');
    return minimum;
  };
}

function scenario(t,label,opt={}){
  const {race=false,traffic=0,assist=true,car='gt',start=0,sec=1600,control,init,lap=false,inspect=12}=opt;
  const a=vehicle(t,race,traffic,assist,car,start);
  if(init)init(a);
  const events=[],notify=(k,v)=>events.push([k,v]),check=monitor(a,t);
  let off=0,follow=0,bend=0,peak=0,near=Infinity,maxD=a.d,minD=a.d,maxStuck=0,stuck=0;
  for(let n=0;n<120*sec&&!a.done&&(!lap||!a.laps);n++){
    const cmd=control?.(a,n)??W,s=a.s;
    step(a,t,dt,cmd,notify);
    if(!(Number.isFinite(a.s+a.heading+a.d+a.v+a.clock+a.meters+a.progress+a.targetSpeed)&&
      a.s>=0&&a.s<=t.len&&separation(a.s,s,t.len)<1.15&&abs(a.d)<=a.width))
      throw Error(t.cfg.name+' '+label+' unexpected player pose at '+a.clock);
    if(a.off)off+=dt;
    if(a.assist)follow+=dt;
    if(a.bendAssist)bend+=dt;
    if(a.cars.length&&n%inspect===0)near=min(near,check());
    peak=max(peak,a.v);minD=min(minD,a.d);maxD=max(maxD,a.d);
    stuck=cmd.gas&&abs(a.v)<.1?stuck+1:0;
    maxStuck=max(maxStuck,stuck);
  }
  const hits=events.filter(([k])=>k==='hit').length,flags=events.filter(([k])=>k==='checkpoint').length;
  const row={route:t.cfg.name,label,n:a.cars.length,sec:f(a.clock),hits,flags,top:f(peak*3.6),follow:f(follow),
    bend:f(bend),off:f(off),clearance:near===Infinity?'':f(near),stuck:f(maxStuck/120)};
  report.push(row);
  if(lap){
    assert.equal(a.laps,1,t.cfg.name+' '+label+' timeout at '+a.s);
    if(race){
      assert(a.done&&a.s===t.len&&a.stage===t.sections.length-1);
      assert.deepEqual(events.filter(([k])=>k!=='hit'),
        [...t.sections.slice(0,-1).map(c=>['checkpoint',c.name]),['finish',t.cfg.name]]);
      assert.equal(a.penalty,2*hits);
      const frozen=JSON.stringify(a);
      step(a,t,dt,W,notify);resetVehicle(a,t);
      assert.equal(JSON.stringify(a),frozen);
    }else{
      assert.equal(flags,t.sections.length);
      assert(separation(a.s,start,t.len)<1.1);
      assert(a.lapDistance<1.1);
    }
  }
  return {a,row,events,near,minD,maxD};
}

let resets=0, startChecks=0;
const stress=process.argv.includes('--stress');
for(let id=0;id<routes.length;id++){
  const t=road(id),last=t.sections.length-1;
  checkRoad(t);
  const flat=scenario(t,'race W',{race:true,lap:true});
  const paced=scenario(t,'paced',{race:true,lap:true,control:a=>{
    const u=a.targetSpeed/3.6*.817;
    return {gas:a.v<u,brake:a.v>u+1};
  }});
  assert.equal(paced.row.hits,0);
  let command={};
  const steer=scenario(t,'steer',{race:true,lap:true,control:(a,n)=>{
    if(n%12===0){
      const x=a.d+a.v*(.17*a.heading+.016*a.steer);
      command={gas:true,left:x>.67,right:x<-.67};
    }
    return command;
  }});
  assert(steer.a.clock+steer.a.penalty<flat.a.clock+flat.a.penalty);
  const scenic=scenario(t,'scenic',{lap:true});
  assert.deepEqual([scenic.row.follow,scenic.row.hits,scenic.row.off],[0,0,0]);
  assert(scenic.row.bend>0);
  const ordinary=scenario(t,'daily',{lap:true,traffic:true});
  assert(ordinary.row.follow>0&&ordinary.row.hits===0&&ordinary.near>1.5);
  // Begin directly at the fifth landmark. The route origin is crossed
  // mid-drive and must not award an early lap.
  const busy=scenario(t,'busy',{lap:true,traffic:3,car:'regent',start:t.sections[4].start});
  assert(busy.row.follow>0&&busy.row.hits===0&&busy.near>1.5);
  const parked=scenario(t,'parked',{traffic:3,car:'atlas',sec:125,control:()=>idle,inspect:4});
  assert.deepEqual([parked.a.s,parked.a.v,parked.row.hits],[0,0,0]);
  assert(parked.near>1.8);
  assert(parked.a.cars.filter(c=>c.dir>0&&c.v<.15).length>=3);
  const restart=scenario(t,'queue',{traffic:3,sec:130,control:(a,n)=>n<120*80?idle:W});
  assert(restart.a.s>400&&restart.row.hits===0);
  const reverse=scenario(t,'reverse',{sec:5,control:()=>S});
  const locked=scenario(t,'race reverse',{sec:5,race:true,control:()=>S});
  assert(reverse.a.s>t.len-60&&reverse.a.v<0&&reverse.a.laps===0&&reverse.a.lapDistance===0);
  assert.deepEqual([locked.a.s,locked.a.v,locked.a.meters],[0,0,0]);
  const reverseTraffic=scenario(t,'reverse traffic',{traffic:3,sec:25,control:()=>S,inspect:1});
  assert(reverseTraffic.row.hits===0&&reverseTraffic.a.laps===0&&abs(reverseTraffic.a.v)<.1);
  const pass=scenario(t,'pass',{start:t.len-20,sec:14,init:a=>{
    a.cars=[{kind:'van',dir:1,s:18,d:a.d,v:18,cruise:18,length:5.96,width:2.08}];
  },control:(a,n)=>({gas:true,left:n>=840&&n<972,right:n>=1350&&n<1442}),inspect:1});
  assert(pass.row.follow>0&&!pass.a.assist&&pass.a.s>pass.a.cars[0].s+20);
  assert(pass.minD<-.65&&pass.a.d>1.5&&!pass.row.hits);
  const impact=scenario(t,'head-on',{start:t.len-19,sec:8,init:a=>{
    a.v=24;a.d=-a.d;
    a.cars=[{kind:'coach',dir:-1,s:12,d:a.d,v:-20,cruise:-20,length:10.42,width:2.46}];
  },inspect:1});
  assert.deepEqual(impact.events.filter(([k])=>k==='hit'),[['hit','车辆接触']]);
  assert(impact.a.s>60&&impact.a.v>20);
  const repeat=scenario(t,'backtrack',{race:true,sec:6,
    init:a=>{a.s=t.sections[0].s+1;a.stage=1},control:(a,n)=>n<240?S:W});
  assert(repeat.row.flags===0&&repeat.a.stage===1&&repeat.a.s>t.sections[0].s);
  for(const race of [false,true]){
    const a=vehicle(t,race,3,true,'regent',t.len-2);
    Object.assign(a,{s:t.len-2,stage:last,clock:44.2,penalty:4,meters:t.len-2,d:-4.2,steer:1,
      heading:.3,off:true,hit:.39,assist:true,v:32});
    if(!race)a.cars[0].s=1;
    resetVehicle(a,t);resets++;
    assert.deepEqual([a.s,a.stage,a.clock,a.penalty,a.meters],[t.len-2,last,44.2,race?6:4,t.len-2]);
    assert.deepEqual([a.v,a.heading,a.steer,a.hit,a.off,a.assist,a.bendAssist],[0,0,0,0,false,false,false]);
    assert(race?a.d>1.5:a.d===0);
    const events=[];
    for(let i=0;i<240;i++)step(a,t,dt,W,k=>events.push(k));
    assert.deepEqual(events,race?['finish']:['checkpoint']);
  }
  for(const c of t.sections)for(const level of [1,2,3]){
    const a=vehicle(t,false,level,true,'apex',c.start);
    assert.equal(a.stage,c.index);
    assert(abs(a.startS-c.start)<1e-6);
    assert(a.cars.every(x=>separation(x.s,a.s,t.len)>25));
    assert(a.cars.some(x=>x.dir===1&&mod(x.s-a.s,t.len)<=49));
    assert(a.cars.some(x=>x.dir===-1&&mod(x.s-a.s,t.len)<=89));
    const events=[];
    for(let i=0;i<480;i++)step(a,t,dt,W,k=>events.push(k));
    assert.deepEqual(events,[]);
    assert.equal(a.laps,0);startChecks++;
  }
  if(stress)for(const [car,assist] of [['apex',true],['atlas',false]]){
    const ran=rng(9248+id+(assist?0:810));
    let cmd={};
    const run=scenario(t,car+' stress',{traffic:3,sec:420,assist,car,inspect:1,control:(a,n)=>{
      if(n%53===0){
        const steer=ran(),throttle=ran();
        cmd={gas:throttle<.84,left:steer<.2,right:steer>.835,brake:throttle>.92,hand:throttle>.98};
        if(ran()<.009)resetVehicle(a,t);
      }
      return cmd;
    }});
    assert(run.row.stuck<1&&run.near>.75);
  }
  console.log(t.cfg.name,'passed');
}
console.table(counts);
console.table(report.filter(x=>!['backtrack','reverse','race reverse'].includes(x.label)));
assert.deepEqual(digest(),rev,'source changed during test');
console.log('PASS',report.length,'scenarios,',resets,'resets,',startChecks,'landmark starts,',
  specs.length,'powertrains,',routes.length,'closed roads, 120 Hz',stress?'with stress':'');
