// Coordinates in metres. Each closed spline is sampled independently, smoothed in
// distance space, elevated, then resampled by three-dimensional arclength.
export const clamp=(x,a,b)=>Math.max(a,Math.min(b,x)), mod=(s,L)=>s>=0&&s<L?s:((s%L)+L)%L;
export const tau=Math.PI*2;
export function rng(seed){return ()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296)}
const {sin,cos,hypot,atan2,abs,floor,ceil,min,max}=Math;
const mix=(a,b,u)=>a+(b-a)*u;
export function smooth(t){t=clamp(t,0,1);return t*t*(3-2*t)}
export const routes=[
 {name:'赛里木湖',province:'新疆',weather:'晴空',level:'起伏',target:22860,
  stops:['金莲花坡','松涛湾','西海长桥','雪岭垭口','云杉峡谷','白石滩','风车草甸','蓝湖东岸'],
  fog:0xc5e3ec,sun:0xfff0d2,base:0x9fb562,sky:0xeaf6ff,soil:0x928681,water:0x22bad0,
  // East shore, north shore, zigzag pass to the west, south headland.
  plan:[[355,0],[355,-62],[336,-92],[359,-138],[328,-192],[270,-194],[225,-217],[192,-263],[138,-284],[110,-266],[88,-222],[52,-212],[23,-239],[-17,-233],[-50,-199],[-153,-235],[-222,-222],[-241,-178],[-213,-133],[-247,-99],[-316,-120],[-337,-89],[-301,-43],[-339,-18],[-376,-32],[-392,-9],[-371,30],[-288,10],[-265,29],[-307,75],[-281,123],[-225,129],[-186,196],[-121,217],[-75,197],[-43,216],[-25,270],[33,298],[78,269],[82,221],[122,198],[159,223],[206,202],[302,172],[343,123],[341,70],[355,39]],
  height:[11,19,46,73,54,32,19,14,12,37,103,147,129,153,127,79,34,22,14,13,30,46,24,10],
  breaks:[2.49,5.34,8.1,11.45,14.09,17.02,20.05],smooth:46,
  zones:[[1.44,2.32,'pass'],[3.09,3.71,'wet'],[4.34,4.72,'tunnel'],[5.62,6.51,'bridge'],[8.51,9.38,'pass'],[9.68,10.11,'tunnel'],[10.8,12.51,'pass'],[13.45,13.93,'wet'],[15.3,16.11,'gravel'],[17.19,17.87,'bridge'],[19.32,19.93,'pass'],[21.05,21.34,'bridge']]},
 {name:'漓江画廊',province:'广西',weather:'晨雾',level:'多弯',target:21640,
  stops:['渔舟渡','卧龙湾','竹海长廊','江心洲','青峰岭','白鹭滩','烟雨古镇','九曲江岸'],
  fog:0xcfdfd5,sun:0xffedca,base:0x70a556,sky:0xe2f7fe,soil:0xb8ae92,water:0x51bfa1,
  plan:[[201,0],[206,-61],[189,-97],[148,-109],[138,-138],[176,-161],[181,-200],[153,-218],[101,-189],[79,-200],[103,-248],[161,-266],[209,-299],[206,-335],[147,-343],[120,-328],[65,-355],[25,-336],[51,-278],[18,-253],[-35,-292],[-76,-370],[-136,-395],[-149,-341],[-125,-297],[-153,-252],[-208,-240],[-221,-191],[-192,-171],[-142,-197],[-122,-174],[-152,-140],[-205,-121],[-197,-77],[-156,-60],[-183,-26],[-235,-21],[-251,25],[-222,43],[-135,23],[-113,52],[-150,87],[-139,123],[-95,137],[-89,173],[-126,180],[-171,155],[-192,193],[-148,243],[-162,296],[-118,338],[-81,293],[-76,251],[-31,242],[-4,271],[-16,334],[39,363],[95,322],[101,272],[68,247],[60,204],[107,184],[144,206],[179,180],[157,150],[126,118],[144,87],[198,84],[220,57],[201,28]],
  height:[8,19,13,8,19,47,38,12,24,17,10,9,21,66,92,86,42,15,11,23,35,10,9,14],
  breaks:[2.34,4.83,7.68,10.31,13.72,16.32,18.9],smooth:39,
  zones:[[.87,1.4,'bridge'],[1.88,2.2,'wet'],[2.64,3.55,'pass'],[4.11,4.78,'tunnel'],[5.14,6.12,'wet'],[7.01,7.45,'bridge'],[8.1,8.93,'pass'],[9.29,10.06,'bridge'],[10.71,11.38,'tunnel'],[11.8,13.35,'pass'],[14.73,15.28,'gravel'],[16.07,16.69,'bridge'],[17.5,18.04,'wet'],[18.59,19.51,'pass'],[20.3,20.91,'wet']]},
 {name:'鸣沙山',province:'甘肃 · 敦煌',weather:'落日',level:'高速',target:26780,
  stops:['落日大道','烽燧峡','赤岩关','流沙长坡','古道驿站','风蚀谷','月泉绿洲','丝路直道'],
  fog:0xffc69e,sun:0xffc885,base:0xebb675,sky:0xffeddc,soil:0xca9092,water:0x71c8b6,
  plan:[[419,0],[419,-136],[374,-197],[310,-233],[193,-214],[143,-245],[168,-308],[140,-337],[54,-336],[10,-289],[-57,-302],[-96,-361],[-158,-386],[-241,-327],[-205,-282],[-156,-290],[-142,-241],[-194,-197],[-285,-212],[-351,-188],[-378,-124],[-368,-32],[-440,52],[-432,128],[-360,156],[-310,137],[-279,181],[-320,221],[-299,270],[-242,263],[-215,221],[-127,242],[-61,319],[-3,329],[73,283],[87,217],[117,200],[150,224],[223,228],[272,190],[373,184],[419,143],[419,57]],
  height:[13,19,37,54,87,119,117,103,142,132,87,53,20,15,37,68,98,72,39,13,8,12,22,15],
  breaks:[3.45,6.13,9.86,13.04,16.31,20.61,23.34],smooth:47,
  zones:[[2.51,3.26,'gravel'],[4.06,4.71,'pass'],[5.12,5.58,'tunnel'],[6.35,7.04,'bridge'],[7.61,8.4,'pass'],[9.22,9.65,'tunnel'],[11.19,12.36,'gravel'],[14.22,14.84,'bridge'],[16.2,17.4,'pass'],[18.35,18.98,'tunnel'],[19.42,20.03,'pass'],[21.44,21.97,'bridge'],[23.32,24.1,'gravel']]},
 {name:'皖南秋色',province:'安徽',weather:'晚霞',level:'挑战',target:24520,
  stops:['徽州水岸','碧潭廊桥','枫叶岭','云间九弯','白墙黛瓦','梯田古道','秋山隧群','落霞归村'],
  fog:0xf8d8c5,sun:0xffd49b,base:0xb49957,sky:0xffeee8,soil:0xb18d97,water:0x57a5b0,
  plan:[[302,3],[305,-36],[288,-66],[250,-87],[249,-123],[319,-140],[339,-178],[306,-212],[254,-200],[222,-154],[202,-156],[183,-213],[214,-264],[200,-302],[154,-322],[109,-300],[75,-237],[37,-247],[32,-302],[1,-319],[-31,-305],[-40,-252],[-76,-201],[-113,-211],[-117,-243],[-82,-293],[-129,-314],[-184,-289],[-227,-229],[-216,-192],[-168,-184],[-163,-156],[-205,-135],[-289,-154],[-324,-116],[-281,-94],[-247,-108],[-227,-85],[-258,-59],[-344,-53],[-362,-24],[-323,-4],[-261,-22],[-243,4],[-299,29],[-323,66],[-279,87],[-202,48],[-189,91],[-216,133],[-191,167],[-143,152],[-115,105],[-93,136],[-147,208],[-137,252],[-103,274],[-43,241],[-27,278],[30,298],[85,266],[85,208],[45,190],[13,215],[-15,199],[-17,158],[44,132],[115,153],[181,219],[232,199],[262,133],[222,106],[179,116],[152,75],[182,42],[250,65],[296,47]],
  height:[13,26,58,45,19,14,35,84,143,178,217,195,146,99,53,31,65,89,127,115,74,29,20,11],
  breaks:[2.62,5.23,8.32,12.81,15.27,18.79,22.02],smooth:36,
  zones:[[.89,1.57,'wet'],[1.92,2.39,'tunnel'],[3.1,3.67,'pass'],[4.01,4.88,'bridge'],[5.42,6.23,'pass'],[6.54,7.46,'wet'],[7.74,8.26,'tunnel'],[8.58,10.13,'pass'],[10.64,10.99,'bridge'],[11.33,12.53,'pass'],[13.46,13.94,'tunnel'],[14.52,15.25,'bridge'],[16.39,17.3,'gravel'],[17.59,18.31,'pass'],[18.95,19.36,'tunnel'],[19.62,20.05,'tunnel'],[20.38,20.71,'tunnel'],[21.05,21.78,'pass'],[22.69,23.25,'wet']]}
];

function cubic(a,b,c,d,t){
 return b+t*.5*((c-a)+t*((2*a-5*b+4*c-d)+t*(3*(b-c)+d-a)));
}
function resample(a,n){
 const sums=[0],end=a.length;
 for(let i=0;i<end;i++){
  let p=a[i],q=a[(i+1)%end]; sums.push(sums[i]+hypot(q.x-p.x,q.y-p.y,q.z-p.z))
 }
 let b=[],k=0;
 for(let i=0;i<n;i++){
  let s=i*sums[end]/n;
  while(k<end-1&&sums[k+1]<s)k++;
  let t=(s-sums[k])/(sums[k+1]-sums[k]),p=a[k],q=a[(k+1)%end];
  b.push({x:mix(p.x,q.x,t),y:mix(p.y,q.y,t),z:mix(p.z,q.z,t)})
 }
 return {arr:b,length:sums[end]}
}
function blur(a,r,attr){
 let n=a.length,b=new Float64Array(n);
 for(let j=0;j<3;j++){
  let sum=0;for(let i=-r;i<=r;i++)sum+=a[mod(i,n)][attr];
  for(let i=0;i<n;i++){b[i]=sum/(2*r+1);sum+=a[(i+r+1)%n][attr]-a[mod(i-r,n)][attr]}
  for(let i=0;i<n;i++)a[i][attr]=b[i]
 }
}
const pool=new Map();
export function road(id){
 if(pool.has(id))return pool.get(id);
 const cfg=routes[id],guide=cfg.plan,base=[],N=ceil(cfg.target/1.45);
 for(let i=0;i<guide.length;i++){
  const prev=guide[mod(i-1,guide.length)],here=guide[i],next=guide[(i+1)%guide.length],then=guide[(i+2)%guide.length];
  for(let j=0;j<72;j++)base.push({x:cubic(prev[0],here[0],next[0],then[0],j/72),z:cubic(prev[1],here[1],next[1],then[1],j/72),y:0});
 }
 let raw=resample(base,N),smoothRadius=Math.round(cfg.smooth*N/cfg.target);
 for(let k of ['x','z'])blur(raw.arr,smoothRadius,k);
 let line=resample(raw.arr,N),k=cfg.target/line.length;
 for(let i=0;i<N;i++){
  let p=line.arr[i],q=i/N,f=q*tau;
  // Broad radius high-speed bends and smaller undulations in the hills.
  let w=sin(f*18+id)*8+sin(f*27+1.3)*6+sin(43*f+.1)*2.4;
  if(id===2)w*=smooth((min(q,1-q)-.042)*19);
  p.x=p.x*k+w*cos(f);p.z=p.z*k-w*sin(f);
  const hs=cfg.height,t=q*hs.length,u=floor(t),h=j=>hs[mod(j,hs.length)];
  p.y=cubic(h(u-1),h(u),h(u+1),h(u+2),t-u)+1.6*sin(f*21+.2)+.68*sin(f*36+2.3)+.31*sin(f*57);
 }
 let sm=resample(line.arr,N),pts=sm.arr,scale=cfg.target/sm.length;
 for(let p of pts){p.x*=scale;p.y*=scale;p.z*=scale}
 pts.push({...pts[0]});let len=0;
 for(let i=0;i<=N;i++){
  const a=pts[mod(i-1,N)],p=pts[i],b=pts[(i+1)%N],ds=hypot(b.x-a.x,b.z-a.z);
  if(i)len+=hypot(a.x-p.x,a.y-p.y,a.z-p.z);
  p.s=len;p.rx=(a.z-b.z)/ds;p.rz=(b.x-a.x)/ds;p.slope=(b.y-a.y)/ds;
 }
 for(let p of pts)p.t=tau*p.s/len;
 function at(s,off=0){
  s=mod(s,len);let i=min(N-1,floor(s*N/len));
  while(i>0&&pts[i].s>s)i--;
  while(i<N-1&&pts[i+1].s<s)i++;
  let a=pts[i],b=pts[i+1],k=(s-a.s)/(b.s-a.s);
  const rx=mix(a.rx,b.rx,k),rz=mix(a.rz,b.rz,k);
  return {x:mix(a.x,b.x,k)+off*rx,y:mix(a.y,b.y,k),z:mix(a.z,b.z,k)+off*rz,t:tau*s/len,rx,rz,yaw:atan2(-rz,rx),slope:mix(a.slope,b.slope,k)}
 }
 function bend(s,d=8){let a=at(s-d),b=at(s+d);return (a.rx*b.rz-a.rz*b.rx)/(2*d)}
 const sections=[...cfg.breaks.map(n=>n*1000),len].map((s,i)=>({start:i?cfg.breaks[i-1]*1000:0,s,name:cfg.stops[i],index:i}));
 const zones=cfg.zones.map(([a,b,type],i)=>({start:a*1000,end:b*1000,type,index:i}));
 const cruise=[138,113,174,106][id],width=[5.91,5.46,6.43,5.34][id];
 function info(s){
   s=mod(s,len);let section=0;
   while(section<7&&sections[section].s<=s)section++;
   let zone=null,ramp=null;
   for(let i=0;i<zones.length;i++){let z=zones[i];if((z.type==='tunnel'||z.type==='bridge')&&s>=z.start-73&&s<=z.end+73)ramp=z;
     if(z.start>s)break;if(z.end>=s){zone=z;break}}
   let w=width+.29*sin(tau*12*s/len+.3)+.19*sin(tau*25*s/len+.9),limit=cruise;
   if(zone){
     const k=smooth(min(s-zone.start,zone.end-s)/60),type=zone.type;
     w=mix(w,({tunnel:5.45,bridge:5.83,wet:width-.2,pass:4.68,gravel:5.15})[type],k);
     limit=min(limit,({tunnel:88,bridge:108,wet:78,pass:65,gravel:75})[type]);
   }
   if(ramp){
     // Fit clearances before the portal or expansion joint. Never taper through the wall.
     const amount=smooth(1-max(ramp.start-s,s-ramp.end,0)/73)
     w=mix(w,ramp.type==='tunnel'?5.45:5.83,amount)
   }
   const type=zone?.type||'asphalt';
   return {width:w,limit,type:type==='pass'?'asphalt':type,pass:type==='pass',zone,section}
 }
 // A spatial lookup used by terrain generation. Skip points in spans that cross water.
 const size=64,bins=new Map(),index=(x,z)=>x+z*32768;
 for(let i=0;i<N;i+=4){
   let p=pts[i],key=index(floor(p.x/size),floor(p.z/size)),ins=info(p.s);
   p.isBridge=ins.type==='bridge';p.tunnel=ins.type==='tunnel';
   let box=bins.get(key);if(!box)bins.set(key,box=[]);box.push(p);
 }
 function nearest(x,z,reach=150){
   let best=null,d2=reach*reach;
   for(let iz=floor((z-reach)/size);iz<=floor((z+reach)/size);iz++){
    for(let ix=floor((x-reach)/size);ix<=floor((x+reach)/size);ix++){
     let b=bins.get(index(ix,iz));if(!b)continue;
     for(let p of b){let dx=x-p.x,dz=z-p.z,v=dx*dx+dz*dz;if(v<d2){d2=v;best=p}}
    }
   }
   if(!best)return null;
   let dx=x-best.x,dz=z-best.z,s=best.s+dx*best.rz-dz*best.rx;
   let d=dx*best.rx+dz*best.rz;
   return {s,d,y:best.y+(s-best.s)*best.slope,dist:Math.sqrt(d2),bridge:best.isBridge,tunnel:best.tunnel};
 }
 const value={id,cfg,len,pts,at,bend,sections,zones,info,nearest};
 pool.set(id,value);return value;
}

