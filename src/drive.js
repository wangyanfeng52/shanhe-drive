import {clamp,mod,rng} from './road.js';
import {engines} from './engines.js';

const {min,max,abs,sign,exp,sin,cos,sqrt,floor}=Math;
const defaultRoad={width:6.24,type:'asphalt',limit:120};
const roadInfo=(t,s)=>t.info?t.info(s):defaultRoad;
const lane=width=>clamp(width*.477,2.64,3.19);
const traction=(type,e)=>type==='wet'?.79:type==='gravel'?e.gravel:1;
const palettes={
  sedan:[0xeaeae7,0xabb7bd,0x434853,0x242d3c,0xbd382e,0x355e73,0xe4dfd3],
  suv:[0x282d39,0xf5f1e8,0x597061,0x69829c,0x863f32,0xb2babc],
  van:[0xd3d9d7,0xf8f5eb,0x4e849d,0xc7ccd3,0xf3dc9e],
  coach:[0xf2efe4,0x8fbad1,0xf1dcb5,0xbed1cb]
};
const dimensions={sedan:[4.96,1.84],suv:[5.05,1.94],van:[5.96,2.08],coach:[10.42,2.46]};
const tyreRadius={sedan:.342,suv:.39,van:.379,coach:.503};

// Build a forward-looking braking envelope at 5 m intervals. Two reverse
// passes include any corners just beyond the start/finish seam. Both traffic
// directions use the same samples, with opposite braking horizons.
const routeCache=new WeakMap();
function smoothSpeed(values,dir,h,decel){
  const n=values.length-1;
  for(let i=0;i<2*n;i++){
    const j=dir>0?n-1-i%n:i%n, k=(j+dir+n)%n;
    values[j]=min(values[j],sqrt(values[k]**2+2*h*decel));
  }
  values[n]=values[0];
  return values;
}
function profile(t){
  if(routeCache.has(t))return routeCache.get(t);
  const n=max(8,Math.ceil(t.len/5)), h=t.len/n;
  const floats=()=>new Float32Array(n+1);
  const lanes=floats(),curve=floats(),limits=floats(),types=[],spd=floats();
  for(let i=0;i<n;i++){
    const s=i*h, info=roadInfo(t,s);
    const bend=max(.00001,abs(t.bend(s,7)));
    const grip=traction(info.type,engines.gt);
    lanes[i]=lane(info.width);curve[i]=bend;types[i]=info.type;limits[i]=info.limit;
    spd[i]=min(info.limit*.93/3.6,sqrt(3.6*grip/bend),30);
  }
  lanes[n]=lanes[0];
  const p={n,h,lanes,curve,limits,types,drivers:{},
    reverse:smoothSpeed(spd.slice(),-1,h,2.5), forward:smoothSpeed(spd,1,h,2.5)};
  routeCache.set(t,p);
  return p;
}
function comfort(p,carId){
  if(p.drivers[carId])return p.drivers[carId];
  const e=engines[carId], out=new Float32Array(p.n+1);
  for(let i=0;i<p.n;i++){
    const grip=traction(p.types[i],e);
    out[i]=min(e.vmax,(p.limits[i]*1.28+8)/3.6,sqrt(.77*e.grip*grip/p.curve[i]));
  }
  return p.drivers[carId]=smoothSpeed(out,1,p.h,5.2);
}
function sample(values,k){
  const i=floor(k);
  if(i===values.length-1)return values[0];
  return values[i]+(values[i+1]-values[i])*(k-i);
}

function spawn(t,a,p){
  const ran=rng(91019+535*(t.id||0)+7*a.traffic);
  const count=max(2,Math.round(t.len/[Infinity,286,147,89][a.traffic]/2));
  const space=t.len/count;
  for(const dir of [1,-1]){
    const allowed=dir===1?p.forward:p.reverse;
    for(let i=0;i<count;i++){
      // Leave a safe start pocket around any selected landmark, with both
      // a lead car and approaching traffic visible within the first 90 m.
      const shift=dir===1?min(46,.22*space):min(86,.42*space);
      const offset=shift+space*(i+(i?(ran()-.5)*.52:0)),s=mod(a.startS+offset,t.len);
      const q=ran(),kind=i===0?(dir===1?'sedan':'suv'):q<.49?'sedan':q<.8?'suv':q<.94?'van':'coach';
      const [length,width]=dimensions[kind],colors=palettes[kind],color=colors[floor(ran()*colors.length)];
      const cruise=dir*((kind==='coach'?23.8:kind==='van'?25.3:27.1)+ran()*2.6);
      const k=s/p.h, d=dir*sample(p.lanes,k), v=dir*min(abs(cruise),sample(allowed,k));
      a.cars.push({kind,color,s,d,v,cruise,dir,length,width,brake:false});
    }
  }
}

// Lane order never changes as cars wrap around. Sort once at insertion,
// then use circular successor indices instead of querying every car pair.
const flows=new WeakMap();
function orderTraffic(cars,t){
  const right=[],left=[];
  for(const c of cars){
    c.cruise??=c.v;
    c.dir??=c.cruise<0?-1:1;
    c.kind??='sedan';
    c.spin??=0;c.radius=tyreRadius[c.kind];
    const [length,width]=dimensions[c.kind];
    c.length??=length;c.width??=width;
    c.next=abs(c.v);
    (c.dir>0?right:left).push(c);
  }
  const compare=(a,b)=>a.s-b.s;
  right.sort(compare);left.sort((a,b)=>compare(b,a));
  const state={n:cars.length, right,left,near:[],gapRight:t.len/right.length,gapLeft:t.len/left.length};
  flows.set(cars,state);
  return state;
}

function nextStage(t,s){
  return max(0,t.sections.findIndex(c=>c.s>s));
}

export function vehicle(track,race=false,traffic=true,steeringAssist=true,carId='gt',startS=0){
  const level=traffic===true?2:clamp(~~traffic,0,3);
  if(!Object.hasOwn(engines,carId))carId='gt';
  const s=race||!Number.isFinite(startS)?0:startS>=0&&startS<track.len?startS:mod(startS,track.len);
  const info=roadInfo(track,s),p=profile(track);
  const a={carId,startS:s,traffic:race?0:level,v:0,s,d:lane(info.width),heading:0,steer:0,skid:0,
    brake:false,gas:0,clock:0,penalty:0,hit:0,stage:nextStage(track,s),race,off:false,done:false,
    meters:0,laps:0,lapDistance:0,progress:0,cars:[],assist:false,steeringAssist,bendAssist:false,
    roadType:info.type,limit:info.limit,width:info.width,targetSpeed:sample(comfort(p,carId),s/p.h)*3.6};
  if(a.traffic){
    spawn(track,a,p);
    // Match spawn speeds to local spacing before the first rendered frame.
    trafficStep(a,track,p,0,1,engines[carId]);
    for(const c of a.cars)c.brake=false;
  }
  return a;
}

// The central buffer between the streams can hold even the widest model.
// Reset never grants forward progress or clears the timer or earned flags.
export function resetVehicle(a,t){
  if(a.done)return;
  const info=roadInfo(t,a.s);
  const occupied=a.cars.some(c=>c.d>0&&abs(mod(c.s-a.s+t.len/2,t.len)-t.len/2)<17);
  Object.assign(a,{d:occupied?0:lane(info.width),v:0,heading:0,steer:0,hit:0,gas:0,
    brake:false,off:false,skid:0,assist:false,bendAssist:false,roadType:info.type,width:info.width,limit:info.limit});
  if(a.race)a.penalty+=2;
  flows.delete(a.cars);
}

// Reaction spacing uses a time gap plus bumper clearance. A second, strict
// braking-distance bound handles sudden player resets and emergency stops.
function following(gap,frontV,rate){
  const left=gap-2.55;
  if(left<=0)return 0;
  const relaxed=frontV+(left-.97*frontV)*.231;
  return min(max(0,relaxed),sqrt(frontV*frontV+2*rate*left));
}
function trafficStep(a,t,p,dt,travel,e){
  const {cars}=a;
  let f=flows.get(cars);
  if(!f||f.n!==cars.length)f=orderTraffic(cars,t);
  const {near}=f, length=t.len;
  near.length=0;
  let playerRate=a.v*travel, cap=playerRate;
  for(let dir=1;dir>=-1;dir-=2){
    const laneCars=dir>0?f.right:f.left, allowed=dir>0?p.forward:p.reverse;
    const average=dir>0?f.gapRight:f.gapLeft;
    for(let i=0,n=laneCars.length;i<n;i++){
      const c=laneCars[i],lead=laneCars[i+1===n?0:i+1];
      const k=c.s/p.h,rate=abs(c.v);
      c.d=dir*sample(p.lanes,k);
      let gap=dir*(lead.s-c.s);
      if(gap<=0)gap+=length;
      // Small speed corrections keep long drives from degenerating into a
      // single convoy followed by kilometres of empty highway.
      let target=min(abs(c.cruise),sample(allowed,k))*clamp(1+(gap-average)*.32/average,.89,1.055);
      if(gap<195)target=min(target,following(gap-(c.length+lead.length)*.5,abs(lead.v),4.6));
      let offset=c.s-a.s;
      if(offset>length*.5)offset-=length;
      if(offset<-length*.5)offset+=length;
      if(abs(offset)<14)near.push(c);
      if(dir>0&&abs(offset)<640&&abs(a.d-c.d)<(c.width+e.width)*.5+.15){
        const sep=.5*(e.length+c.length);
        if(offset<0){
          target=min(target,following(-offset-sep,max(0,playerRate),5.6));
          if(playerRate<0)cap=max(cap,-sqrt(max(0,10*(-offset-sep-.6))));
        }else if(playerRate>0){
          const room=offset-sep;
          const desired=max(0,rate+(room-2.75-rate*.89)*.52);
          cap=min(cap,desired,sqrt(max(0,rate*rate+16*(room-2.75))));
        }
      }
      c.next=min(target,rate+dt*(c.kind==='coach'?1.7:2.75));
      c.brake=c.next<rate-dt*1.3||c.next<.15;
    }
  }
  if(cap!==playerRate){
    a.assist=true;
    if(abs(playerRate-cap)>dt*1.4)a.brake=true;
    a.v=cap/travel;
  }
  for(let i=0;i<cars.length;i++){
    const c=cars[i];
    c.v=c.dir*c.next;
    c.spin+=c.next*dt/c.radius;
    if(c.spin>=Math.PI*2)c.spin-=Math.PI*2;
    c.s+=c.v*dt;
    if(c.s>=length)c.s-=length;
    if(c.s<0)c.s+=length;
  }
  return near;
}


// Fixed-step dynamics in the road tangent frame. Speed is physical tyre
// travel, while s tracks centreline distance (inside curves have a shorter arc).
const noop=()=>{};
export function step(a,t,dt,input,notify=noop){
  if(a.done||!(dt>0)||!Number.isFinite(dt))return;
  if(dt>1/60){
    const count=Math.ceil(dt*120);
    for(let j=0;j<count&&!a.done;j++)step(a,t,dt/count,input,notify);
    return;
  }
  a.clock+=dt;a.hit=max(0,a.hit-dt);a.assist=false;a.bendAssist=false;
  const {left=false,right=false,gas,brake,hand}=input;
  const st=(+right)-(+left),v=a.v,m=abs(v);
  const e=engines[a.carId],p=profile(t),info=roadInfo(t,a.s);
  const grip=traction(info.type,e), friction=e.grip*grip;
  const shoulder=info.width-e.width*.5;
  a.width=info.width;a.limit=info.limit;a.roadType=info.type;
  a.brake=!!(brake||hand);a.gas=gas&&!brake&&!hand?1:0;
  a.off=abs(a.d)>shoulder-.22;
  const forward=gas&&!brake,back=brake&&!gas;
  const slope=t.at(a.s).slope;
  const drag=.27+.007*m+.00079*m*m;
  let acc=-sign(v)*drag;
  if(forward){
    const curve=e.launch*(1-(m/e.vmax)**2)/(1+m/e.powerKnee);
    acc=v<0?e.brakes*grip:min(curve*grip,friction*1.04);
  }else if(back)acc=v>.1?-e.brakes*grip:-3.9*grip;
  if(info.type==='gravel')acc-=sign(v)*(.37+.014*m);
  if(a.off)acc-=sign(v)*(.38*m+1.7);
  acc-=9.81*slope;
  if(hand)acc=-sign(v)*grip*(8.5+.075*m);
  if((!forward&&!back&&m<.28)||(hand&&m<.32))a.v=0;
  else a.v=clamp(v+acc*dt,-9.5,e.vmax);
  if(a.v<0&&(v>0||a.race&&a.s<=0))a.v=0;
  if(a.v>0&&v<0)a.v=0;

  // Scenic mode anticipates bends, tunnels and surface changes. On a timed
  // run the driver controls entry speed and can exceed the grip threshold.
  const vmax=sample(comfort(p,a.carId),a.s/p.h);
  a.targetSpeed=vmax*3.6;
  if(a.steeringAssist&&!a.race&&a.v>vmax){
    a.bendAssist=true;
    a.v=max(vmax,v-e.brakes*grip*dt);
    if(a.v<v-dt*.6)a.brake=true;
  }
  const turn=t.bend(a.s,5);
  const feel=1-exp(-dt*(st?8.6:12.5)*sqrt(e.response));
  a.steer+=(st-a.steer)*feel;
  const excess=clamp(m*m*abs(turn)-friction,0,55);
  if(a.steeringAssist){
    const hands=clamp(.28+.24/(1+.12*m),.14,.53);
    const lean=hands/(1+.034*m)*e.response*(hand?1.5:1);
    let target=lean*a.steer-sign(turn)*min(.255,excess*(a.race?.007:.003));
    if(!st&&m>0){
      const edge=a.race?shoulder-.48:min(shoulder-.64,lane(info.width)+.32);
      const diff=a.d-(input.cruise&&!a.race?lane(info.width):clamp(a.d,-edge,edge));
      target-=clamp(diff*(a.race?.035:.086),-.135,.135)*sign(v);
    }
    a.heading+=(target-a.heading)*(1-exp(-dt*(hand?3.6:8.4)*e.response));
  }else{
    // Manual steering controls yaw rate relative to the road's rotating
    // tangent. Damping on key release helps with small keyboard corrections.
    const ds=a.v*cos(a.heading)/max(.78,1-a.d*turn);
    const yawLimit=min(.89*e.response,m*.126,friction*1.59/max(1,m));
    const yaw=sign(a.v)*a.steer*yawLimit*(hand?1.29:1);
    const damp=min(m*.11,st?.88:1.48);
    a.heading=clamp(a.heading+(yaw-turn*ds-a.heading*damp)*dt,-.76,.76);
  }
  a.skid=clamp((hand?.92:0)+abs(a.heading)*m*.038+excess*.021,0,1)*min(1,m/7);
  const travel=cos(a.heading)/max(.78,1-a.d*turn);
  const near=a.cars.length?trafficStep(a,t,p,dt,travel,e):null;
  if(a.assist||a.bendAssist)a.gas=min(a.gas,a.brake?.03:.33);
  const moved=a.race?clamp(a.v*dt,-a.s/travel,(t.len-a.s)/travel):a.v*dt;
  a.d+=sin(a.heading)*moved;
  a.s+=moved*travel;
  a.progress+=moved*travel;
  a.meters+=abs(moved);
  const impact=why=>{
    if(a.hit>0)return;
    a.hit=.91;
    if(a.race)a.penalty+=2;
    notify('hit',why);
  };
  if(abs(a.d)>shoulder+.16){
    a.d=sign(a.d)*(shoulder+.04);
    a.heading=-sign(a.d)*sign(a.v)*.092;
    if(abs(a.v)>3.2){if(!a.hit)a.v*=.71;impact('碰到路肩')}
  }
  if(near)for(const c of near){
    const gap=mod(c.s-a.s+t.len/2,t.len)-t.len/2;
    if(abs(gap)>=(e.length+c.length)*.5+.08||abs(a.d-c.d)>=(e.width+c.width)*.5+.03)continue;
    // Separate sideways. Neither a parked car nor a queue can boost a lap.
    a.d=0;a.heading=0;a.steer=0;a.assist=false;
    a.v=c.dir<0?0:max(0,min(a.v,c.v*.87));
    impact('车辆接触');break;
  }
  if(a.race){
    if(a.s<1e-8){a.s=0;a.v=max(0,a.v)}
    a.lapDistance=a.s;
    if(a.s>=t.sections[a.stage].s-1e-7){
      if(a.stage===t.sections.length-1){
        a.s=t.len;a.done=true;a.laps=1;a.lapDistance=t.len;
        notify('finish',t.cfg.name);
      }else{
        notify('checkpoint',t.sections[a.stage].name);
        a.stage++;
      }
    }
  }else{
    if(a.s>=t.len||a.s<0)a.s=mod(a.s,t.len);
    const i=nextStage(t,a.s);
    if(i!==a.stage&&a.v>0)notify('checkpoint',t.sections[a.stage].name);
    a.stage=i;
    a.laps=max(a.laps,floor(a.progress/t.len));
    a.lapDistance=max(0,a.progress-a.laps*t.len);
  }
}

