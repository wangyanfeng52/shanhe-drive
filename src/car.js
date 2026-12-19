import * as THREE from 'three';
import {finishCar,contactShadow} from './finish.js';

// 雪隼 GT · original bodywork. Dimensions are in metres. The bonnet points to -Z.
export function makeCar(color='#ffb511') {
  const root = new THREE.Group();
  root.name='雪隼 GT';
  const shell=new THREE.Group();
  root.add(shell);
  const {sin,cos,PI,sqrt,max,min,abs}=Math;
  const vec=(x,y,z)=>new THREE.Vector3(x,y,z);
  const mix=(a,b,t)=>a+(b-a)*t;
  const blend=(a,b,t)=>a.map((p,i)=>mix(p,b[i],t));
  function coat(c,metalness,roughness,reflection=1) {
    return new THREE.MeshStandardMaterial({side:THREE.DoubleSide,color:c, metalness,roughness,envMapIntensity:reflection});
  }
  const enamel=coat(color,.38,.24,1.08);
  const obsidian=coat(0x151923,.65,.245,.73);
  const rubber=coat(0x1b1c20,.035,.75,.28);
  const gap=coat(0x0a0c10,.05,.91,.065);
  const alloy=coat(0xc7cdd3,.83,.275,.97);
  const gun=coat(0x4f5258,.72,.31,.64);
  const glazing=coat(0x101929,.72,.115,.50);
  const red=coat(0xa00b12,.48,.29,.46);
  const lights=coat(0xff1720,.38,.18);
  const running=coat(0xff7367,.24,.15);
  const head=new THREE.MeshBasicMaterial({side:THREE.DoubleSide,color:0xe6f7ff});
  const stop=coat(0x89101a,.29,.19);
  head.name='GT head';enamel.name='PaintGT';glazing.name='GT window glass';rubber.name='GT rubber';
  obsidian.name='GT obsidian';gap.name='GT recess';alloy.name='GT alloy';
  gun.name='GT forged';red.name='GT ruby';lights.name='Brake GT';
  running.name='Brake GT guide';stop.name='Brake GT center';
  const wheelZ=[-1.395,1.397];

  // Accumulate the static meshes by finish. Only steering and wheel rotation need separate parts.
  let batches=new Map();
  function add(m,g) {
    if(!g.attributes.normal){
      g.computeVertexNormals();
      // Mirrored half-panels must also face outward during shadow-map
      // generation. A double-sided fragment alone cannot fix the bias.
      if(m===enamel||m===glazing||m===obsidian){
        const p=g.attributes.position,n=g.attributes.normal,idx=g.index.array;
        let dot=0;
        for(let i=0;i<p.count;i++)dot+=p.getX(i)*n.getX(i)+(p.getY(i)-.46)*1.23*n.getY(i)+p.getZ(i)*.16*n.getZ(i);
        if(dot<0){
          for(let i=0;i<idx.length;i+=3){const j=idx[i];idx[i]=idx[i+1];idx[i+1]=j}
          for(let i=0;i<n.array.length;i++)n.array[i]*=-1;
        }
      }
    }
    if(m===enamel&&g.attributes.position.count>400)smoothShoulders(g);
    if(!batches.has(m)) batches.set(m,{positions:[],ns:[],indices:[]});
    const {positions:ps,ns,indices:idx}=batches.get(m),off=ps.length/3;
    for(const x of g.attributes.position.array)ps.push(x);
    for(const x of g.attributes.normal.array) ns.push(x);
    if(g.index) {for(const x of g.index.array)idx.push(off+x)}
    else {for(let i=0;i<g.attributes.position.count;i++)idx.push(off+i)}
  }
  function flush(obj) {
    for(const [m,{positions,ns,indices}] of batches) {
      const g=new THREE.BufferGeometry();
      g.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
      g.setAttribute('normal',new THREE.Float32BufferAttribute(ns,3));g.setIndex(indices);
      const mesh=new THREE.Mesh(g,m);
      mesh.castShadow=m===enamel||m===obsidian||m===rubber||m===glazing;
      mesh.receiveShadow=false;
      obj.add(mesh);
    }
    batches.clear();
  }
  function grid(m,n,k,fn) {
    const g=new THREE.BufferGeometry(),p=[],idx=[];
    for(let j=0;j<=k;j++)for(let i=0;i<=n;i++) {
      p.push(...fn(i/n,j/k));
      if(i<n&&j<k) {
        const a=i+j*(n+1),b=a+n+1;
        idx.push(a,a+1,b,b,a+1,b+1);
      }
    }
    g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));g.setIndex(idx);add(m,g);
  }
  function skin(m,rows) {
    const p=[],idx=[],n=rows[0].length;
    rows.forEach((row,j)=>row.forEach((v,i)=>{
      p.push(...v);
      if(i<n-1&&j<rows.length-1) {
        const a=i+j*n,b=a+n;
        idx.push(a,a+1,b,b,a+1,b+1);
      }
    }));
    const g=new THREE.BufferGeometry();
    g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));g.setIndex(idx);add(m,g);
  }
  const box=(m,sz,p,rot=[0,0,0])=>{
    const g=new THREE.BoxGeometry(...sz);
    g.rotateX(rot[0]).rotateY(rot[1]).rotateZ(rot[2]).translate(...p);add(m,g);
  };
  function cylinder(m,r1,r2,h,p,axis='x',segments=24) {
    const g=new THREE.CylinderGeometry(r1,r2,h,segments);
    if(axis==='x')g.rotateZ(-PI/2);
    if(axis==='z')g.rotateX(PI/2);
    g.translate(...p);add(m,g);
  }
  function tube(m,points,r=.005,curve=false,radial=5) {
    const v=points.map(t=>vec(...t));
    if(curve) {
      const path=new THREE.CatmullRomCurve3(v);
      add(m,new THREE.TubeGeometry(path,Math.max(8,Math.ceil(v.length*1.25)),r,radial,false));
    } else for(let i=1;i<v.length;i++) {
      const a=v[i-1],b=v[i],mid=a.clone().lerp(b,.5),d=b.clone().sub(a);
      const g=new THREE.CylinderGeometry(r,r,d.length(),radial);
      g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(vec(0,1,0),d.normalize()));
      g.translate(...mid.toArray());add(m,g);
    }
  }
  const line=(n,fn)=>Array.from({length:n+1},(_,i)=>fn(i/n));
  // Monotone cubic interpolation keeps each beltline tangent continuous.
  function profile(rows) {
    const slopes=rows.map((row,i)=>row.map((_,j)=>{
      const a=rows[max(0,i-1)],b=rows[min(rows.length-1,i+1)];
      const l=(row[j]-a[j])/(row[0]-a[0]),r=(b[j]-row[j])/(b[0]-row[0]);
      return !i?r:i===rows.length-1?l:l*r>0?2*l*r/(l+r):0;
    }));
    return x=>{
      let i=0;while(i<rows.length-2&&x>rows[i+1][0])i++;
      const a=rows[i],b=rows[i+1],h=b[0]-a[0],t=max(0,min(1,(x-a[0])/h));
      return a.map((v,j)=>mix(v,b[j],t*t*(3-2*t))+h*t*(1-t)*((1-t)*slopes[i][j]-t*slopes[i+1][j]));
    };
  }

  // Station, half beam, deck height, fender crown, shoulder break.
  const section=profile([
    [-2.27,.877,.536,.598,.522],[-2.08,.973,.596,.691,.602],
    [-1.78,.992,.665,.814,.719],[-1.40,1.003,.7,.872,.79],
    [-1.03,.97,.739,.818,.719],[-.68,.939,.765,.811,.72],
    [.03,.925,.787,.821,.74],[.62,.978,.801,.875,.759],
    [1.04,1.008,.822,.919,.817],[1.42,1.021,.84,.945,.839],
    [1.85,1.005,.858,.931,.825],[2.113,.967,.882,.916,.817],
    [2.256,.922,.892,.901,.813]
  ]);
  const sill=.155;
  const arch=z=>{
    if(z>1.807)return sill+.144*((z-1.807)/.449)**.86;
    const d=min(...wheelZ.map(w=>abs(z-w)));
    return d>.41?sill:d>.39?mix(.358,sill,(d-.39)/.02):.358+sqrt(max(0,.39**2-d*d));
  };
  const zAt=t=>mix(-2.27,2.256,t);
  function bonnet(z,u,s) {
    const [,w,h,c,b]=section(z);
    const f=h+.016*(1-u*u);
    const roll=max(0,min(1,(u-.48)/.398));
    return [s*w*u,f+(c-h)*roll*roll*(3-2*roll)-max(0,(u-.89)/.11)**2*(c-b+.003),z];
  }
  function sidewall(z,t,s) {
    const [,w,,,b]=section(z);
    const edge=bonnet(z,1,s)[1],foot=arch(z);
    const rocker=min(1,max(0,(.79-foot)/.59));
    const inset=.019+.047*rocker;
    return [s*(w-inset*sin(PI*t*.86)*(.7+.30*rocker)),mix(edge,foot,t),z];
  }
  // The top and the flanks have separate sampling grids. Re-evaluate the
  // tangent at their meeting edge, retaining the sign of each face normal.
  function smoothShoulders(g){
    const p=g.attributes.position,n=g.attributes.normal;
    for(let i=0;i<p.count;i++){
      const x=abs(p.getX(i)),z=p.getZ(i);
      if(z< -2.2701||z>2.2561||x>1.035)continue;
      const s=p.getX(i)<0?-1:1,u=x/section(z)[1];
      if(u>1.0001||abs(bonnet(z,u,1)[1]-p.getY(i))>.00012)continue;
      const a=bonnet(z,max(0,u-.007),1),b=bonnet(z,min(1,u+.007),1);
      const c=bonnet(z-.008,u,1),d=bonnet(z+.008,u,1);
      const slope=u>.999?5.7:(a[1]-b[1])/(b[0]-a[0]);
      const longitudinal=(c[1]-d[1]+slope*(c[0]-d[0]))/.016;
      const sm=vec(s*slope,1,longitudinal).normalize();
      const end=min(z+2.27,2.256-z);
      sm.z+=(z<0?-1:1)*.27*max(0,1-end/.184)*(1-.67*u*u);
      sm.normalize();
      if(sm.x*n.getX(i)+sm.y*n.getY(i)+sm.z*n.getZ(i)<0)sm.negate();
      n.setXYZ(i,sm.x,sm.y,sm.z)
    }
  }
  box(gap,[1.57,.213,4.38],[0,.281,0]);
  for(const s of [-1,1]){
    const across=[0,.12,.24,.36,.465,.539,.608,.685,.75,.803,.855,.89,.909,.932,.957,.978,.994,1];
    skin(enamel,line(49,t=>across.map(u=>bonnet(zAt(t),u,s))));
    const cuts=[...line(62,zAt),...wheelZ.flatMap(w=>[-.41,...line(26,t=>.39*cos(t*PI)),.41].map(d=>d+w))].sort((a,b)=>a-b);
    skin(enamel,cuts.map(z=>line(6,t=>sidewall(z,t,s))));
    skin(gap,cuts.map(z=>[sidewall(z,1,s),[s*.69,arch(z)+.002,z]]));
    for(const w of wheelZ) {
      const zs=[w-.41,...line(26,t=>w-.39*cos(PI*t)),w+.41];
      skin(gap,zs.map(z=>[[s*.696,arch(z),z],[s*.696,.144,z]]));
      const lip=(z,o)=>{let [x,y]=sidewall(z,1,s);
        return [x+s*(.006-.006*o),y+.018*o,z+(z-w)*.041*o]};
      skin(enamel,zs.map(z=>[lip(z,0),lip(z,1)]));
      tube(gap,zs.map(z=>lip(z,0)),.008,true,4);
    }
    // Dark floating rocker panel, blade and cooling inlet behind the door.
    box(obsidian,[.19,.075,1.998],[s*.884,.151,0]);
    box(enamel,[.088,.022,1.925],[s*.943,.182,0]);
    const sv=(x,y,z)=>[s*x,y,z];
    const sideAt=(z,y)=>{
      const b=bonnet(z,1,s)[1],u=(b-y)/(b-arch(z));
      const [x]=sidewall(z,min(1,max(0,u)),s);return [x+.003*s,y,z];
    };
    tube(gap,[sideAt(-.756,.73),sideAt(-.795,.605),sideAt(-.762,.358),sideAt(-.659,.267),sideAt(.088,.271),sideAt(.345,.341),sideAt(.38,.514),sideAt(.458,.7),sideAt(.467,.745)],.004,true,4);
    function intake(t,u,extra=0) {
      const z=-.66+1.55*t;
      const y=mix(.231+.118*t*t,.233+.411*t+.026*sin(t*PI),u);
      const [x]=sideAt(z,y);
      return [x+s*(.008+t*.014+.033*sin(PI*t)*(1-u)+extra),y,z];
    }
    grid(gap,17,6,(u,v)=>intake(u,v));
    grid(enamel,16,3,(u,v)=>blend(sv(.97+.02*u,.211+.047*u,-.66+1.55*u),intake(u,0),v));
    grid(obsidian,14,2,(u,v)=>intake(u,.09*v,.007));
    for(let i=0;i<4;i++){
      const h=.281+i*.061;
      tube(gun,[intake(.767,h,.009),intake(.981,h*.72,.012)],.006);
    }
    tube(obsidian,[sideAt(.166,.699),sideAt(.328,.709)],.011);
    tube(alloy,[sideAt(.179,.706),sideAt(.318,.714)],.005);
    // Headlamp recesses follow the front wings.
    const hood=(z,u,h)=>{const [x,y]=bonnet(z,u,s);return [x,y+h,z]};
    grid(obsidian,9,12,(u,v)=>hood(mix(-2.255,-1.814,v),mix(.484+.398*v,.975-.058*v,u),.0045));
    for(const k of [0,.089]){
      tube(head,line(12,t=>hood(-2.216+k+t*.252,.536+.384*t+.08*k,.014)),.013,true);
    }
    tube(gap,line(18,t=>hood(mix(-2.231,-1.064,t),.455+.145*t,.002)),.004,true,4);
    // Deck heat extractors.
    for(let i=0;i<6;i++) {
      const z=1.35+i*.083;
      grid(obsidian,8,1,(u,v)=>hood(z+.055*v,.62+.16*u,.006));
      tube(gun,line(6,t=>hood(z+.006,.624+.15*t,.011)),.009,true,4);
    }
  }


  // Windshield, roof, side glass and the two flying rear buttresses.
  const canopy=profile([
    [-1.256,.688,.699,.67],[-.991,.64,.876,.748],[-.41,.606,1.231,.791],
    [-.214,.593,1.289,.821],[.196,.59,1.313,.852],[.516,.594,1.297,.847],
    [.79,.585,1.231,.851],[1.22,.524,1.034,.831],[1.655,.476,.827,.798]
  ]);
  function sky(z,q,s,h=0) {
    const [,w,peak]=canopy(z);
    return [s*w*q,peak-.046*q*q+h,z];
  }
  function windows(z,t,s) {
    const [,w,p,b]=canopy(z);
    return [s*mix(w,.801,t),mix(p-.046,b,t)+.032*sin(t*PI),z];
  }
  for(const s of [-1,1]) {
    grid(glazing,9,29,(u,v)=>sky(mix(-1.256,1.655,v),u,s));
    const front=t=>-1.083+.219*t,back=t=>.499+.545*t;
    grid(glazing,7,22,(u,v)=>windows(mix(front(u),back(u),v),u,s));
    grid(enamel,7,11,(u,v)=>windows(mix(back(u),1.655,v),u,s));
    grid(enamel,7,4,(u,v)=>windows(mix(-1.256,front(u),v),u,s));
    grid(obsidian,8,9,(u,v)=>sky(mix(-.381,.606,v),u,s,.005));
    grid(enamel,2,27,(u,v)=>sky(mix(-1.229,1.638,v),.91+.093*u,s,.009));
    tube(enamel,line(28,t=>sky(mix(-1.23,1.629,t),.998,s)),.026,true,7);
    tube(gap,line(22,t=>windows(mix(-1.045,.884,t),1,s)),.013,true);
    grid(obsidian,1,10,(u,v)=>{
      const [x,y,z]=windows(.276+.043*u+.146*v,v,s);
      return [x+.008*s,y+.003,z];
    });
    // Door mirrors, with metallic painted upper shells.
    tube(obsidian,[[s*.798,.848,-.756],[s*.929,.905,-.749],[s*1.02,.912,-.756]],.027);
    const pod=(m,p,sz)=>add(m,new THREE.SphereGeometry(1,16,10).scale(...sz).translate(...p));
    pod(obsidian,[s*1.015,.949,-.759],[.144,.065,.099]);
    pod(enamel,[s*1.015,.968,-.783],[.145,.06,.091]);
    pod(alloy,[s*1.018,.949,-.675],[.11,.041,.023]);
    tube(head,[[s*1.058,.947,-.842],[s*1.142,.944,-.786]],.006);
    // Front bumper.
    const f=(x,y,z)=>[x*s,y,z];
    grid(enamel,19,5,(u,v)=>{
      const end=blend(bonnet(-2.27,u,s),f(.866*u,.148,-2.269),v);
      end[2]+=.011*Math.sin(Math.PI*v);
      return end;
    });
    skin(gap,[
      [f(0,.439,-2.284),f(0,.189,-2.314)],
      [f(.51,.424,-2.287),f(.651,.17,-2.307)]]);
    skin(obsidian,[
      [f(.56,.419,-2.285),f(.687,.18,-2.308)],
      [f(.857,.473,-2.283),f(.866,.189,-2.297)]]);
    tube(enamel,[f(0,.461,-2.29),f(.505,.444,-2.301),f(.653,.18,-2.31)],.025);
    // A chamfered splitter sweeps back from the center toward the arches.
    skin(obsidian,line(22,t=>{
      const x=.952*t,q=t**5,base=-2.37+.219*q;
      return [f(x,.176+.028*q,base+.14),f(x,.163+.023*q,base+.031),
              f(x,.141+.022*q,base),f(x,.109+.032*q,base+.015),f(x,.117+.058*q,base+.31)]
    }));
    tube(gun,line(15,t=>f(.915*t,.156+.022*t**5,-2.361+.183*t**5)),.006,true);
    for(let j=0;j<5;j++){
      const y=.218+.041*j;
      tube(gun,[f(.02,y,-2.316+.005*j),f(.576-.018*j,y-.007,-2.316+.005*j)],.0045);
    }
    for(let j=0;j<8;j++){
      const x=.045+.06*j;
      tube(obsidian,[f(x,.187,-2.318),f(x,.414,-2.293)],.006);
    }
    tube(alloy,[f(.032,.472,-2.306),f(.013,.502,-2.306),f(0,.49,-2.306)],.005);
    for(let k=0;k<3;k++)box(gun,[.149,.019,.018],f(.757,.246+k*.057,-2.301));
  }


  for(let i=0;i<4;i++) {
    const z=1.058+.116*i;
    grid(obsidian,15,2,(u,v)=>sky(z+.048*v,Math.abs(2*u-1)*.88,u<.5?-1:1,.011+.015*v));
    grid(gap,15,1,(u,v)=>sky(z+.048,Math.abs(2*u-1)*.88,u<.5?-1:1,.026-.026*v));
  }
  // Tail. Four distinct planes catch light differently above and below the lamps.
  for(const s of [-1,1]) {
    const back=(x,y,z=2.309)=>[s*x,y,z-.052*x*x];
    grid(enamel,19,4,(u,v)=>{
      const panel=blend(bonnet(2.256,u,s),back(.92*u,.796+.028*u),v);
      panel[1]+=.009*sin(PI*v);panel[2]+=.004*sin(PI*v);return panel
    });
    grid(obsidian,16,2,(u,v)=>back((.92-.052*v)*u,mix(.796+.028*u,.584+.024*u,v),2.307-.018*sin(v*PI)));
    grid(enamel,16,3,(u,v)=>back((.868+.037*v)*u,mix(.584+.024*u,.44+.062*u,v),2.31+.017*sin(PI*v)));
    grid(gap,16,1,(u,v)=>back(mix(.905,.82,v)*u,mix(.44+.062*u,.169+.086*u*u,v),2.305-.038*v));
    // Sweep the outer bumper cheeks around the corners.
    skin(enamel,[
      [back(.92,.824),back(.868,.608,2.307),back(.905,.502,2.31),back(.82,.255,2.267)],
      [bonnet(2.256,1,s),sidewall(2.256,.372,s),sidewall(2.256,.607,s),sidewall(2.256,1,s)]
    ]);
    skin(enamel,[
      [back(.905,.502,2.31),back(.82,.255,2.267)],
      [back(.833,.495,2.32),back(.805,.255,2.267)]
    ]);
    grid(enamel,2,3,(u,v)=>blend(back(.883+.019*v,.606-.106*v,2.31),back(.866+.038*v,.606-.106*v,2.31+.016*sin(PI*v)),u));
    // Continuous running light, rising outer tips and three separate light blades per corner.
    const beam=[[.078,.733],[.356,.719],[.647,.731],[.849,.759],[.787,.662],[.52,.642]];
    const strip=(mat,h,z,w)=>tube(mat,beam.map(([x,y])=>back(x,y+h,z)),w,false,7);
    strip(red,0,2.313,.032);
    strip(lights,0,2.332,.016);
    strip(running,.003,2.346,.005);
    for(let i=0;i<3;i++) {
      const x=.515+i*.085;
      tube(lights,[back(x,.705+i*.006,2.321),back(x-.034,.666+i*.007,2.321)],.014);
    }
    tube(head,[back(.338,.654,2.311),back(.441,.651,2.311)],.007);
    tube(red,[[s*.915,.76,2.25],[s*.947,.765,2.126],[s*.971,.797,1.99]],.013,true);
    // Thin emblem traces a twin summit in the gap between the lamps.
    tube(alloy,[[s*.052,.68,2.328],[s*.019,.732,2.328],[0,.707,2.328]],.006);
    // Lower valance, reflectors, exhaust sleeves, grille and diffuser fences.
    for(let k=0;k<4;k++)box(gun,[.177,.012,.028],back(.455,.306+.039*k,2.315));
    tube(red,[back(.545,.475,2.326),back(.707,.487,2.326)],.012);
    for(const x of [.595,.744]){
      const ring=(r,z)=>line(24,t=>{
        const a=t*2*PI;
        return back(x+r*cos(a),.309+r*sin(a),z)
      });
      skin(gun,[ring(.08,2.209),ring(.078,2.376)]);
      skin(alloy,[ring(.078,2.376),ring(.073,2.395),ring(.061,2.395)]);
      skin(obsidian,[ring(.061,2.395),ring(.055,2.325)]);
      cylinder(gap,.057,.057,.008,back(x,.309,2.32),'z');
    }
    for(let k=0;k<3;k++){
      box(obsidian,[.026,.13,.385],back(.129+k*.176,.167,2.19),[-.088,0,0]);
    }
    box(obsidian,[.801,.056,.41],back(.4,.222,2.147),[-.133,0,0]);
    for(const z of wheelZ)box(red,[.042,.145,.066],[s*(z<0?.929:.952),.36,z+(z<0?.168:-.168)]);
    // Wing pylons, cambered wing and endplates.
    const wng=(x,y,z)=>[s*x,y,z];
    skin(obsidian,[
      [wng(.511,.881,1.85),wng(.511,.889,2.016)],
      [wng(.495,1.004,2.07),wng(.495,1.003,2.15)],
      [wng(.495,1.026,2.013),wng(.495,1.064,2.16)]
    ]);
    box(obsidian,[.041,.19,.079],wng(.492,.966,2.039),[.665,0,0]);
    const foil=(t,u,h)=>wng(.972*t,1.034+.05*t*t+.059*u*u+.012*sin(u*PI)+h,1.976+.077*t*t+.191*u);
    grid(obsidian,15,5,(t,u)=>foil(t,u,0));
    grid(obsidian,15,5,(t,u)=>foil(t,u,-.024));
    for(const u of [0,1])grid(obsidian,15,1,(t,v)=>foil(t,u,-.024*v));
    box(obsidian,[.024,.116,.269],wng(.969,1.092,2.151),[-.198,0,0]);
    tube(enamel,[wng(.981,1.058,2.024),wng(.981,1.112,2.266)],.007);
  }
  box(stop,[.44,.023,.02],[0,.848,2.311]);
  box(obsidian,[.592,.198,.076],[0,.436,2.324]);
  box(alloy,[.487,.139,.016],[0,.435,2.369]);
  box(gap,[.467,.124,.019],[0,.435,2.37]);
  flush(shell);
  const tex=document.createElement('canvas');
  tex.width=768;tex.height=196;
  const ctx=tex.getContext('2d');
  ctx.fillStyle='#101923';ctx.fillRect(0,0,768,196);
  ctx.font='900 124px "Microsoft YaHei", "PingFang SC", sans-serif';
  ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle='#fff8ed';
  ctx.fillText('山 河 驰 迹',384,107,655);
  for(const x of [22,746]){ctx.fillStyle='#d99d35';ctx.fillRect(x-6,83,12,30)}
  const plateMap=new THREE.CanvasTexture(tex);
  plateMap.colorSpace=THREE.SRGBColorSpace;plateMap.anisotropy=4;
  const plate=new THREE.Mesh(new THREE.PlaneGeometry(.46,.118),new THREE.MeshBasicMaterial({map:plateMap}));
  plate.position.set(0,.435,2.383);shell.add(plate);


  // A single forged rim assembly shared across all four corners.
  const wheel=new THREE.Group();wheel.name='GT rim';
  const radial=(x,r,a)=>[x,sin(a)*r,cos(a)*r];
  const turn=(m,stations,n=36)=>skin(m,stations.map(([x,r])=>line(n,t=>radial(x,r,t*PI*2))));
  turn(rubber,[[-.136,.261],[-.139,.306],[-.133,.339],[-.11,.354],[-.075,.36],[.075,.36],[.119,.352],[.135,.337],[.142,.298],[.138,.267]]);
  for(const x of [-.076,0,.076])turn(gap,[[x-.005,.36],[x+.005,.36]]);
  turn(rubber,[[.141,.296],[.144,.3],[.141,.304]]);
  turn(obsidian,[[.141,.284],[.143,.255],[.096,.242],[-.134,.244],[-.136,.271]]);
  turn(gun,[[.145,.269],[.148,.266],[.145,.262]]);
  turn(gun,[[.143,.264],[.146,.259],[.141,.257]]);
  cylinder(gun,.222,.224,.025,[.085,0,0],'x',40);
  cylinder(obsidian,.092,.091,.112,[.078,0,0]);
  for(let i=0;i<5;i++){
    const a=2*PI*i/5;
    for(const sign of [-1,1]){
      const spoke=(h,d,r,k,angle)=>[
        radial(h,r,a+sign*angle-d),
        radial(h+k,r,a+sign*angle),
        radial(h,r,a+sign*angle+d)
      ];
      skin(obsidian,[
        spoke(.124,.365,.041,.013,.102),
        spoke(.127,.155,.113,.018,.154),
        spoke(.149,.082,.245,.011,.287),
        spoke(.131,.089,.266,.008,.316)
      ]);
      tube(gun,[radial(.145,.123,a+sign*.154),radial(.161,.246,a+sign*.284)],.009);
    }
    cylinder(gun,.01,.009,.032,radial(.136,.053,a),'x',7);
  }
  cylinder(gun,.032,.032,.022,[.149,0,0],'x',16);
  turn(obsidian,[[.159,.029],[.162,.026],[.162,.002]],18);
  for(const k of [-1,1])tube(gun,[[.164,-.009,.018*k],[.164,.011,.007*k],[.164,.001,0]],.0028);
  flush(wheel);
  const axles=[];
  for(const s of [-1,1])for(const z of wheelZ) {
    const upright=new THREE.Group(),rim=wheel.clone();
    upright.position.set(s*(z<0?.853:.87),.36,z);
    upright.name='Wheel'+(z<0?'F':'R')+(s<0?'L':'R');
    if(s<0)rim.rotation.y=PI;
    upright.add(rim);
    root.add(upright);axles.push({rim,upright,z});
  }

  const config={radius:.36,height:1.33,length:4.74,width:1.96};
  const {paints,pivots,illuminate}=finishCar(root,config);
  root.add(contactShadow(config,pivots));
  function setColor(hex) {for(const mat of paints)mat.color.set(hex)}
  let pedal=false;
  function update(dt,speedMps,steer,braking) {
    const smooth=1-Math.exp(-12*dt);
    for(const {rim,upright,z} of axles) {
      rim.rotation.x=(rim.rotation.x-speedMps*dt/.36)%(2*PI);
      if(z<0)upright.rotation.y=mix(upright.rotation.y,-steer*.41/(1+abs(speedMps)*.041),smooth);
    }
    shell.rotation.z=mix(shell.rotation.z,steer*min(.021,abs(speedMps)*.0008),smooth);
    shell.rotation.x=mix(shell.rotation.x,braking&&speedMps>2?-.014:0,smooth);
    if(!!braking!==pedal) {
      pedal=!!braking;
      illuminate(pedal);
    }
  }
  root.updateMatrixWorld(true);
  return {root,setColor,update};
}

