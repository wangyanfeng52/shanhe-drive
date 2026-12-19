import * as THREE from 'three';

// Four traffic silhouettes. Each prototype shares its geometry across instances.
// Wheels, trim and panels are batched so the number of calls is independent of detail.
export function trafficCar(kind, color=0xc2c4c6) {
  const van=kind==='suv', root=new THREE.Group();
  const coach=kind==='coach',commercial=coach||kind==='van';
  root.name=coach?'山河旅游':commercial?'行舟厢货':van?'岚途':'远行';
  const {PI,cos,sin,sqrt,max,min,abs}=Math;
  const B=0, A=1, E=2;
  const wheels=[];
  const parts=Array.from({length:3},()=>({pos:[],index:[],col:[],uv:[]}));
  const black=0x151920,chrome=0xabb8c0,glass=0x152337,dark=0x090a0e,brake=0xc5102a;
  const lerp=(a,b,t)=>a+(b-a)*t;
  const mix=(a,b,t)=>a.map((x,i)=>lerp(x,b[i],t));
  function surface(part,col,n,k,fn,plate=false) {
    const {pos,index,col:colors,uv}=parts[part],off=pos.length/3;
    const c=new THREE.Color(col);
    for(let j=0;j<=k;j++)for(let i=0;i<=n;i++){
      const u=i/n,v=j/k;
      pos.push(...fn(u,v));colors.push(c.r,c.g,c.b);
      uv.push(plate ? ((plate===2?1:0)+.025+.95*u)/(coach?2:1) : .5,plate ? .205+.781*v : .05);
      if(i<n&&j<k) {
        const a=off+i+j*(n+1),b=a+n+1;
        index.push(a,a+1,b,b,a+1,b+1);
      }
    }
  }
  function bar(part,col,x,y,z,dx,dy,dz,rx=0) {
    const corners=[];
    for(const a of [-1,1])for(const b of [-1,1])for(const c of [-1,1]) {
      corners.push([x+a*dx/2,y+(b*dy*cos(rx)-c*dz*sin(rx))/2,z+(c*dz*cos(rx)+b*dy*sin(rx))/2]);
    }
    for(const face of [[0,1,2,3],[4,5,6,7],[0,4,2,6],[1,5,3,7],[0,4,1,5],[2,6,3,7]]) {
      surface(part,col,1,1,(u,v)=>corners[face[u+2*v]]);
    }
  }
  if(commercial){
    // Coach and panel van share a swept shell. The front profile varies at
    // each belt line so the van has a deep bonnet and the coach has a curved,
    // full-height windscreen. Rounded pillars join the side and end surfaces.
    const W=coach?1.23:1.038,L=coach?5.167:2.937,H=coach?3.41:2.695;
    const frontAxle=coach?-2.97:-1.88, rearAxle=coach?2.92:1.87;
    const R=coach?.503:.379, skirt=coach?.292:.235, radius=coach?.221:.15;
    const accent=coach?0x24536a:0x343c42,lens=0xeffcff,gold=0xf7b654;
    const smooth=t=>{t=max(0,min(1,t));return t*t*(3-2*t)};
    const bx=y=>W-.039*smooth((skirt+.209-y)/.21)-.065*smooth((y-1.5)/(H-1.5))-.061*smooth((y-H+.119)/.119);
    const tail=y=>L-.052*smooth((skirt+.24-y)/.24)-.066*smooth((y-H+.193)/.193);
    const nose=y=>-L+.068*smooth((skirt+.232-y)/.232)+.043*smooth((y-.89)/.26)
      +(coach?.205:.934)*max(0,min(1,(y-(coach?1.061:1.069))/(coach?2.014:1.164)))
      +.074*smooth((y-H+.203)/.203);
    const front=(y,f)=>f>0?tail(y):nose(y);
    const heights=[skirt,skirt+.079,skirt+.171,.645,.92,1.07,1.164,1.627,2.025,2.236,H-.244,H-.127,H-.063,H];
    const keyY=v=>heights[Math.round(v*(heights.length-1))];
    const side=(s,y,z,h=0)=>[s*(bx(y)+h),y,z];
    const end=(f,y,x,h=0)=>[x,y,front(y,f)+f*h];
    const paintSide=(s,mat,c,z0,z1,y0,y1,h=.009,n=1)=>surface(mat,c,1,n,(u,v)=>{
      const y=lerp(y0,y1,v);return side(s,y,lerp(z0,z1,u),h);
    });
    const paintEnd=(f,mat,c,x0,x1,y0,y1,h=.009,n=1)=>surface(mat,c,1,n,(u,v)=>{
      const y=lerp(y0,y1,v);return end(f,y,lerp(x0,x1,u),h);
    });
    for(const s of [-1,1]){
      for(const f of [-1,1]){
        surface(B,color,6,heights.length-1,(u,v)=>{
          const y=keyY(v),ang=u*.5*PI;
          return [s*(bx(y)-radius+radius*cos(ang)),y,front(y,f)+f*radius*(sin(ang)-1)];
        });
        surface(B,color,6,1,(u,v)=>{
          const ang=u*.5*PI;
          return [s*(bx(H)-radius+radius*v*cos(ang)),H+.01*(1-v),front(H,f)+f*radius*(v*sin(ang)-1)];
        });
      }
      // The side skirts meet the tyre cut-outs. The dark inner arch and the
      // underbody sit behind the rim, leaving a visible gap above the tread.
      const arc=R+.062,rows=[nose(skirt)+radius,tail(skirt)-radius];
      for(const z0 of [frontAxle,rearAxle]){
        for(let i=0;i<=18;i++){
          const a=PI*i/18;
          rows.push(z0+arc*cos(a));
        }
        rows.push(z0-arc-.013,z0+arc+.013);
      }
      rows.sort((a,b)=>a-b);
      const cut=z=>{
        const offset=min(abs(z-frontAxle),abs(z-rearAxle));
        return offset>arc+.001?skirt:R+sqrt(max(0,arc*arc-offset*offset));
      };
      surface(B,color,rows.length-1,4,(u,v)=>{
        const i=Math.round((rows.length-1)*u),z=rows[i],y=lerp(cut(z),1.072,v);
        return side(s,y,i===0?nose(y)+radius:i===rows.length-1?tail(y)-radius:z);
      });
      surface(B,color,1,heights.length-6,(u,v)=>{
        const y=heights[5+Math.round((heights.length-6)*v)];
        return side(s,y,lerp(nose(y)+radius,tail(y)-radius,u));
      });
      surface(A,dark,rows.length-1,1,(u,v)=>{
        const z=rows[Math.round((rows.length-1)*u)],y=cut(z);
        return side(s,y,z,-.252*v);
      });
      for(const z of [frontAxle,rearAxle]){
        const rad=(x,r,a)=>[s*x,R+r*sin(a),z+r*cos(a)];
        const hoop=(c,x0,r0,x1,r1,n=24)=>surface(A,c,n,1,(u,v)=>rad(lerp(x0,x1,v),lerp(r0,r1,v),u*2*PI));
        surface(A,dark,24,1,(u,v)=>rad(W-.272,v*(R+.066*max(0,sin(u*2*PI))),2*PI*u));
        const first=parts[A].pos.length/3;
        hoop(black,W-.281,R-.024,W-.252,R);
        hoop(black,W-.252,R,W-.083,R);
        hoop(black,W-.083,R,W-.038,R-.03);
        hoop(black,W-.038,R-.03,W-.027,R*.674);
        hoop(chrome,W-.027,R*.674,W-.036,R*.592);
        hoop(0x555e62,W-.036,R*.592,W-.035,.0);
        hoop(chrome,W-.037,.117,W-.007,.082,14);
        hoop(chrome,W-.007,.082,W-.007,.0,14);
        for(let k=0;k<8;k++){
          const angle=k*PI/4;
          surface(A,0xc0c6cc,2,1,(u,v)=>rad(W-.027-.008*v,lerp(.106,R*.595,v),angle+(u-.5)*lerp(.684,.369,v)));
        }
        wheels.push({first,last:parts[A].pos.length/3,y:R,z});
        surface(A,black,18,1,(u,v)=>rad(W+.003,R+.056+v*.033,PI*u));
        for(const sideSign of [-1,1]){
          bar(A,black,s*(W-.014),(R+skirt)/2,z+sideSign*(R+.071),.053,R-skirt+.018,.043);
        }
      }
      for(const [z0,z1] of [[-L+radius+.036,frontAxle-arc-.07],[frontAxle+arc+.07,rearAxle-arc-.07],[rearAxle+arc+.07,L-radius-.036]]){
        paintSide(s,A,black,z0,z1,skirt+.064,skirt+.139,.019,2);
        paintSide(s,A,chrome,z0,z1,skirt+.141,skirt+.157,.012);
        if(z1-z0>.28)paintSide(s,E,gold,z1-.173,z1-.04,skirt+.259,skirt+.302,.012);
      }
      if(coach){
        const z0=-4.685,z1=4.786,y0=1.631,y1=3.035;
        paintSide(s,A,black,z0-.027,z1+.046,y0-.064,y1+.072,.012,6);
        paintSide(s,A,glass,z0,z1,y0,y1,.023,6);
        paintSide(s,A,0x20344c,z0,z1,y1-.403,y1,.031,3);
        for(let i=1;i<=7;i++){
          const z=lerp(z0,z1,i/8);
          paintSide(s,A,black,z-.029,z+.039,y0,y1,.039,5);
        }
        paintSide(s,A,chrome,z0,z1,y0-.096,y0-.064,.019,1);
        paintSide(s,A,accent,-4.792,4.865,1.069,1.327,.013,3);
        for(const [c,w,h] of [[accent,.157,1.228],[gold,.046,1.158]]){
          surface(A,c,22,1,(u,v)=>{
            const z=lerp(-4.735,4.837,u),y=h+.314*sin(PI*2*u-.26)+w*v+.271*smooth((z-1.25)/1.035);
            return side(s,y,z,.024);
          });
        }
        for(let i=0;i<4;i++){
          const z=-2.215+i*1.44;
          paintSide(s,A,0x353f42,z,z+.019,.468,1.063,.027);
          if(i<3)paintSide(s,A,black,z+.614,z+.786,.938,.988,.027);
        }
        for(let j=0;j<8;j++){
          const y=.646+.056*j;
          paintSide(s,A,black,3.74,4.797,y,y+.027,.022);
        }
        if(s===1){
          paintSide(s,A,black,-4.674,-3.641,.341,3.034,.048,8);
          for(let i=0;i<2;i++){
            const z=-4.619+i*.494;
            paintSide(s,A,glass,z,z+.41,.548,2.963,.056,8);
            paintSide(s,A,chrome,z,z+.41,1.293,1.347,.066);
          }
        }else{
          paintSide(s,A,black,-4.703,-3.575,1.243,2.967,.044,7);
          paintSide(s,A,glass,-4.651,-3.665,1.304,2.895,.053,7);
        }
        bar(A,black,s*1.271,2.835,-4.875,.321,.069,.076);
        bar(A,black,s*1.411,2.567,-4.941,.149,.529,.229);
        bar(A,chrome,s*1.413,2.568,-4.813,.122,.446,.018);
      }else{
        const door=-.738;
        const cab=(u,v,pad=0)=>side(s,lerp(1.204,2.148,v),lerp(-2.551+.776*v+pad,door-pad,u),.019+pad*.18);
        surface(A,black,2,6,(u,v)=>cab(u,v));
        surface(A,glass,2,6,(u,v)=>cab(u,.059+.883*v,.057));
        paintSide(s,A,black,door,door+.021,.37,2.312,.019,7);
        paintSide(s,A,black,door-.325,door-.108,1.079,1.135,.021);
        paintSide(s,A,black,-2.666,2.726,.863,.964,.015,2);
        for(const z of [-.619,1.423]){
          paintSide(s,A,0x586061,z,z+.014,.415,2.321,.013,7);
        }
        paintSide(s,A,chrome,-.603,1.426,2.297,2.32,.013);
        paintSide(s,A,black,-.49,-.293,1.064,1.114,.025);
        paintSide(s,A,chrome,.306,2.665,1.187,1.236,.028);
        paintSide(s,A,0x566774,.32,2.654,1.208,1.23,.033);
        paintSide(s,A,chrome,-.59,2.647,2.367,2.404,.019);
        bar(A,black,s*1.059,1.411,-2.031,.289,.059,.064);
        bar(A,black,s*1.187,1.462,-2.052,.143,.303,.216);
        bar(A,chrome,s*1.187,1.454,-1.939,.124,.247,.021);
      }
    }
    for(const f of [-1,1]){
      surface(B,color,1,heights.length-1,(u,v)=>{
        const y=keyY(v);return end(f,y,(2*u-1)*(bx(y)-radius));
      });
      const w=W-radius-.012;
      paintEnd(f,A,black,-w,w,skirt+.019,skirt+.189,.015,3);
      paintEnd(f,A,chrome,-w,w,skirt+.151,skirt+.173,.028);
      if(f<0){
        const top=coach?3.072:2.174;
        paintEnd(f,A,black,-w,w,1.092,top+.061,.019,10);
        paintEnd(f,A,glass,-w+.074,w-.074,1.153,top,.028,10);
        paintEnd(f,A,0x20354c,-w+.074,w-.074,top-.331,top,.035,4);
        if(coach){
          paintEnd(f,A,black,-w+.112,w-.112,2.587,top+.04,.047,3);
          surface(E,0xffffff,1,2,(u,v)=>end(f,lerp(2.645,3.016,v),(1-2*u)*.818,.062),2);
        }
        paintEnd(f,A,dark,-.52,.52,.451,.984,.014,4);
        for(let j=0;j<5;j++){
          const y=.488+j*.104;
          paintEnd(f,A,j===4?chrome:0x505962,-.516,.516,y,y+.028,.024);
        }
        for(const s of [-1,1]){
          paintEnd(f,A,black,.54*s,w*s,.515,.943,.021,2);
          paintEnd(f,E,lens,.563*s,(w-.017)*s,.854,.899,.032);
          paintEnd(f,E,lens,.671*s,(w-.068)*s,.671,.78,.036);
          paintEnd(f,E,gold,(w-.05)*s,(w-.012)*s,.573,.764,.036);
          paintEnd(f,E,lens,.61*s,(w-.089)*s,.345,.397,.036);
          surface(A,black,1,4,(u,v)=>end(f,1.185+.19*v,s*.486+.49*(v-.5)+u*.026,.057));
        }
      }else{
        if(coach){
          paintEnd(f,A,black,-w,w,1.665,3.077,.012,6);
          paintEnd(f,A,glass,-w+.094,w-.094,1.778,3.008,.021,6);
          paintEnd(f,A,0x20344c,-w+.094,w-.094,2.634,3.009,.032,3);
          paintEnd(f,A,accent,-w,w,1.426,1.62,.021);
          for(let j=0;j<6;j++){
            const y=.925+.065*j;
            paintEnd(f,A,black,-.698,.698,y,y+.026,.021);
          }
          paintEnd(f,E,0xff3239,-.353,.353,3.129,3.187,.019);
        }else{
          paintEnd(f,A,black,-.014,.014,.405,2.443,.012,8);
          paintEnd(f,A,black,-.722,.722,2.436,2.451,.012);
          paintEnd(f,A,black,-.267,-.039,1.063,1.117,.021);
          paintEnd(f,E,0xff232e,-.192,.192,2.468,2.516,.026);
          for(const s of [-1,1]){
            paintEnd(f,A,0x6e797f,.724*s,.74*s,.415,2.456,.011,8);
            for(const y of [.768,1.909])paintEnd(f,A,black,.678*s,.78*s,y,y+.092,.016,2);
          }
        }
        for(const s of [-1,1]){
          paintEnd(f,A,brake,s*(w-.145),s*w,.502,coach?1.43:1.892,.023,4);
          for(const y of coach?[.626,.785,1.11,1.256]:[.619,1.357,1.658]){
            paintEnd(f,E,0xff363c,s*(w-.127),s*(w-.024),y,y+.083,.039);
          }
          paintEnd(f,E,lens,s*(w-.117),s*(w-.032),.935,1.02,.038);
          paintEnd(f,E,gold,s*(w-.117),s*(w-.032),.859,.925,.038);
          paintEnd(f,E,brake,s*(w-.32),s*(w-.061),skirt+.067,skirt+.101,.034);
        }
      }
      const yy=f<0?.638:.718;
      paintEnd(f,A,black,-.267,.267,yy-.095,yy+.095,.036);
      surface(E,0xffffff,1,1,(u,v)=>end(f,yy+(v-.5)*.157,.493*f*(u-.5),.043),true);
    }
    bar(A,dark,0,skirt+.174,0,W*1.756,.325,L*2-.464);
    for(const s of [-1,1])for(const f of [-1,1]){
      const z=front(H,f)-f*radius;
      surface(B,color,1,1,(u,v)=>[s*(bx(H)-radius+u*radius),H+.01*(1-u),z*v]);
      surface(B,color,1,1,(u,v)=>[(bx(H)-radius)*u*s,H+.01*(1-v),z+f*v*radius]);
      surface(B,color,4,1,(u,v)=>[(bx(H)-radius)*u*s,H+.01+.014*(1-u*u)*(1-v),z*v]);
    }
    if(coach){
      bar(A,0xd8dcdd,0,H+.064,.16,1.629,.179,3.643);
      for(const s of [-1,1])for(let j=0;j<5;j++){
        bar(A,0x525c63,s*.599,H+.157,.718+j*.162,.235,.016,.078);
      }
    }else for(let i=-2;i<=2;i++)bar(B,color,i*.324,H+.014,.51,.104,.03,4.107);
  }else{
  // Two axles, gently flared wheel openings and raised shoulders over each wheel.
  const R=van?.39:.342, dz=van?1.448:1.388,L=van?2.363:2.321, W=van?.969:.919;
  const skirt=van?.253:.184,base=van?1.157:1.00,H=van?1.773:1.468;
  function width(z){return W-.096*(abs(z)/L)**7+.014*cos((z-dz)*PI/dz)}
  function deck(z){
    return base+.062*z/L-.123*max(0,-z/L)**4+.024*cos((z+dz)*PI/dz);
  }
  function lower(z){
    const d=abs(abs(z)-dz);
    if(d<R+.047)return R+sqrt(max(0,(R+.047)**2-d*d));
    if(d<R+.057)return lerp(R,skirt,(d-R-.047)*100);
    return skirt;
  }
  function body(s,z,t){
    return [s*(width(z)-.02+.025*sin(t*PI*1.37)-.02*t),
      lerp(deck(z)-.038,lower(z),t),z];
  }
  const rows=[];
  for(let i=0;i<=25;i++)rows.push(-L+2*L*i/25);
  for(const d of [-dz,dz]) {
    for(let i=0;i<=16;i++)rows.push(d+(R+.047)*cos(PI*i/16));
    rows.push(d-R-.058,d+R+.058);
  }
  rows.sort((a,b)=>a-b);
  for(const s of [-1,1]) {
    const cap=(z,t)=>[s*(width(z)-.02)*t,deck(z)+.016-.054*t**9,z+.075*(z/L)**11*(1-t*t)];
    surface(B,color,10,28,(u,v)=>cap(lerp(-L,L,v),u));
    const getZ=v=>rows[Math.round(v*(rows.length-1))];
    surface(B,color,5,rows.length-1,(u,v)=>body(s,getZ(v),u));
    surface(A,black,1,rows.length-1,(u,v)=>{
      const z=getZ(v);return mix(body(s,z,1),[s*.61,lower(z),z],u);
    });
    // Pillars and curved glazing. The front and rear windows meet the roof edge.
    const za=van?-1.274:-1.301,zb=van?2.213:1.817;
    const z0=van?-.487:-.382,z1=van?1.492:.653;
    const roof=(q,z,h=0)=>{
      const front=max(0,(z0-z)/(z0-za)),rear=max(0,(z-z1)/(zb-z1));
      const y=lerp(H,deck(z),front**1.37+rear**1.36);
      return [s*q*(W-.227+.069*(front+rear)),y-.062*q*q+h,z];
    };
    const win=(t,z)=>mix(roof(1,z),[s*(width(z)-.09),deck(z)-.018,z],t);
    const near=t=>lerp(z0-.081,za+.221,t),far=t=>lerp(z1+.094,zb-.33,t);
    surface(A,glass,7,7,(u,v)=>roof(u,lerp(za,z0,v)));
    surface(B,color,7,6,(u,v)=>roof(u,lerp(z0,z1,v)));
    surface(A,glass,7,8,(u,v)=>roof(u,lerp(z1,zb,v)));
    surface(B,color,5,7,(u,v)=>win(u,lerp(za,near(u),v)));
    surface(A,glass,5,14,(u,v)=>win(u,lerp(near(u),far(u),v)));
    surface(B,color,5,6,(u,v)=>win(u,lerp(far(u),zb,v)));
    surface(B,color,1,26,(u,v)=>roof(.951+.055*u,lerp(za,zb,v),.006));
    surface(A,chrome,1,16,(u,v)=>{
      const [x,y,z]=win(1-.038*u,lerp(near(1),far(1),v));
      return [x+.008*s,y+.019,z];
    });
    for(const z of van?[.098,1.055]:[.095]) {
      surface(A,black,1,4,(u,v)=>{
        const [x,y,d]=win(v,z+u*.09+v*.066);return [x+.012*s,y,d];
      });
    }
    if(van) {
      bar(A,black,s*.632,H-.019,.55,.069,.074,2.059);
      bar(A,chrome,s*.632,H+.015,.55,.074,.029,2.08);
    } else surface(A,glass,6,3,(u,v)=>roof(.912*u,lerp(-.299,.502,v),.004));
    for(const z of [-.922,.184,.984]) {
      const point=(u,v)=>{const [a,b,c]=body(s,z+.011*u+.038*sin(v*PI),v);
        return [a+.004*s,b,c]};
      surface(A,0x434349,1,5,point);
      if(z>-.9)bar(A,chrome,s*(width(z)-.012),deck(z)-.114,z-.14,.024,.026,.151);
    }
    bar(A,black,s*(W-.059),skirt+.006,0,.099,.105,2*(dz-R)-.104);
    bar(A,chrome,s*(W-.019),skirt+.043,0,.026,.016,2*(dz-R)-.15);
    const xm=W+.046,ym=base+.094;
    bar(A,black,s*(xm-.118),ym-.059,-.822,.23,.046,.056);
    const pod=(p,c,ty,tz,xr,yr,zr)=>surface(p,c,12,6,(u,v)=>[
      s*xm+xr*cos(u*2*PI)*sin(v*PI),ym+ty+yr*cos(v*PI),tz+zr*sin(u*2*PI)*sin(v*PI)
    ]);
    pod(A,black,0,-.828,.117,.071,.094);
    pod(B,color,.023,-.84,.118,.063,.089);
    pod(A,chrome,0,-.743,.092,.041,.014);
    // Flat black inner liner, raised silver rim, brake disc and split spokes.
    for(const z of [-dz,dz]){
      const rad=(x,r,a)=>[s*x,R+r*sin(a),z+r*cos(a)];
      const revolved=(col,x0,r0,x1,r1,n=24)=>surface(A,col,n,1,(u,v)=>rad(lerp(x0,x1,v),lerp(r0,r1,v),2*PI*u));
      surface(A,dark,24,1,(u,v)=>rad(W-.227,v*(R+.051*max(0,sin(u*2*PI))),2*PI*u));
      const first=parts[A].pos.length/3;
      revolved(black,W-.24,R-.028,W-.174,R);
      revolved(black,W-.174,R,W-.071,R);
      revolved(black,W-.071,R,W-.032,R-.027);
      revolved(black,W-.032,R-.027,W-.026,R*.711);
      revolved(chrome,W-.026,R*.711,W-.027,R*.657);
      revolved(0x28292d,W-.027,R*.657,W-.026,0);
      revolved(chrome,W-.016,R*.15,W-.016,0,12);
      for(let i=0;i<7;i++) {
        const a=2*PI*i/7;
        surface(A,chrome,2,1,(u,v)=>rad(W-.009-.012*(u-.5)**2,R*lerp(.13,.688,v),a+.155*v+(u-.5)*lerp(.41,.19,v)));
      }
      wheels.push({first,last:parts[A].pos.length/3,y:R,z});
      surface(A,black,16,1,(u,v)=>rad(W-.012,R+.035+v*(van?.044:.021),PI*u));
      for(const side of [-1,1]){
        bar(A,black,s*(W-.015),.5*(R+skirt),z+side*(R+.054),.018,R-skirt+.008,van?.043:.023);
      }
    }
  }
  bar(A,dark,0,skirt+.161,0,1.42,.32,2*L-.175);

  for(const face of [-1,1]) {
    const z=face*L,front=face<0,h=deck(z);
    function end(x,t,offset=0) {
      const [w,y]=body(1,z,t),q=Math.min(1,abs(x/w));
      return [x,y+.054*(1-q**9)*(1-t),face*(L+(.075+.056*sin(PI*t))*(1-q*q)+offset)];
    }
    surface(B,color,20,6,(u,v)=>end((u*2-1)*body(1,z,v)[0],v));
    const trim=(type,c,left,right,y1,y2,offset)=>surface(type,c,10,Math.ceil(abs(y1-y2)*6),(u,v)=>end(lerp(left,right,u),lerp(y1,y2,v),offset));
    const edge=width(z)-.036;
    if(front) {
      const grille=van?.533:.481;
      trim(A,dark,-grille,grille,.213,.779,.012);
      trim(A,black,-edge,edge,.864,.989,.013);
      for(let i=0;i<5;i++){
        const row=.25+.114*i;
        trim(A,i===0?chrome:0x515760,-grille,grille,row,row+.027,.021);
      }
      for(const s of [-1,1]){
        const lamp=(p,c,x,y,dh,d)=>{
          surface(p,c,6,1,(u,v)=>end(s*lerp(x,edge,u),y+.07*(1-u)+dh*v,d));
        };
        lamp(A,black,.429,.094,.21,.017);
        lamp(E,0xe4faff,.472,.117,.045,.024);
        lamp(E,0xeeffff,.593,.196,.088,.024);
        lamp(A,black,.618,.507,.203,.016);
        lamp(E,0xe8f6ff,.651,.641,.029,.021);
        trim(A,chrome,s*.596,s*.795,.74,.761,.019);
      }
    } else {
      trim(A,black,-edge,edge,.759,.993,.014);
      trim(A,chrome,-.609,.609,.79,.816,.019);
      trim(A,0x39161b,-edge,edge,.112,.278,.012);
      if(!van)trim(E,0xff2431,-edge,edge,.131,.157,.023);
      for(const s of [-1,1]) {
        trim(A,brake,s*.411,s*edge,.12,.302,.018);
        trim(E,0xff2c2f,s*.438,s*edge,.135,.206,.024);
        trim(E,0xff4442,s*.599,s*edge,.227,.266,.025);
        trim(A,brake,s*.567,s*.731,.654,.692,.012);
        trim(E,0xfffcdf,s*.375,s*.486,.221,.245,.025);
        if(van) {
          trim(A,brake,s*.69,s*edge,.079,.531,.018);
          trim(E,0xff3035,s*.747,s*(edge-.015),.078,.483,.026);
          bar(A,black,s*.617,H-.031,1.564,.06,.039,.229);
        } else {
          bar(A,chrome,s*.621,skirt+.076,L+.058,.165,.079,.069);
          bar(A,dark,s*.621,skirt+.076,L+.067,.14,.057,.066);
        }
      }
      if(van)bar(B,color,0,H-.04,1.632,1.489,.069,.293);
      if(van)bar(E,0xff2831,0,H-.078,1.763,.383,.026,.033);
      else surface(E,0xff2a37,8,1,(u,v)=>[(u-.5)*.378,H-.059-.009*(u-.5)**2-.014*v,.834+.018*v]);
    }
    const yy=front?h-.397:h-(van?.449:.357),zz=face*(L+.141);
    bar(A,black,0,yy,zz,.498,.176,.025);
    surface(E,0xffffff,1,1,(u,v)=>[face*(u-.5)*.464,yy+(v-.5)*.145,zz+.015*face],true);
    bar(A,chrome,0,h-.157,face*(L+.122),.088,.052,.018);
  }
  }
  const plate=document.createElement('canvas');plate.width=coach?1024:512;plate.height=192;
  const ctx=plate.getContext('2d');
  ctx.fillStyle='#fff';ctx.fillRect(0,0,plate.width,192);
  ctx.fillStyle=coach?'#fabb30':van||commercial?'#124cb8':'#93eaaa';ctx.fillRect(16,5,480,145);
  ctx.fillStyle=coach?'#202124':van||commercial?'white':'#193332';ctx.textAlign='center';ctx.textBaseline='middle';
  ctx.font='700 89px "Microsoft YaHei",sans-serif';
  ctx.fillText(coach?'河·B 8356':commercial?'山·C 5Y28':van?'山·A 685T':'河·D 2035',256,85,446);
  if(coach){
    ctx.fillStyle='#0b1015';ctx.fillRect(512,0,512,157);ctx.fillStyle='#ffd773';
    ctx.font='700 104px "Microsoft YaHei",sans-serif';ctx.fillText('山河旅游',768,84,440);
  }
  const map=new THREE.CanvasTexture(plate);map.colorSpace=THREE.SRGBColorSpace;
  const settings={vertexColors:true,side:THREE.DoubleSide};
  const finishes=[
    new THREE.MeshStandardMaterial({...settings,metalness:.28,roughness:.285}),
    new THREE.MeshStandardMaterial({...settings,metalness:.44,roughness:.42,envMapIntensity:.54}),
    new THREE.MeshBasicMaterial({...settings,map})
  ];
  // The trim instance's red channel carries 1 + forward wheel phase in
  // radians. Spin only the rolling assemblies and rotate their normals too.
  finishes[A].onBeforeCompile=shader=>{
    shader.vertexShader='attribute vec2 wheelHub;\n'+shader.vertexShader
      .replace('#include <color_vertex>',`
        #include <color_vertex>
        #ifdef USE_INSTANCING_COLOR
          vColor.rgb = color.rgb;
        #endif
      `)
      .replace('#include <beginnormal_vertex>',`
        #include <beginnormal_vertex>
        #ifdef USE_INSTANCING_COLOR
          mat2 spinWheel = mat2(1.0);
          if (wheelHub.x > 0.0) {
            float angle = 1.0 - instanceColor.r;
            float cs = cos(angle), sn = sin(angle);
            spinWheel = mat2(cs, sn, -sn, cs);
            objectNormal.yz = spinWheel * objectNormal.yz;
          }
        #endif
      `)
      .replace('#include <begin_vertex>',`
        #include <begin_vertex>
        #ifdef USE_INSTANCING_COLOR
          if (wheelHub.x > 0.0) transformed.yz = wheelHub + spinWheel * (transformed.yz - wheelHub);
        #endif
      `);
  };
  // The red instance channel on the lamp mesh encodes brake state (1 or 2).
  // Only red LED vertices change. Lettering, white headlights, indicators
  // and the licence plate share this mesh without any extra draw calls.
  finishes[E].onBeforeCompile=shader=>{
    shader.vertexShader=shader.vertexShader.replace('#include <color_vertex>',`
      #include <color_vertex>
      #ifdef USE_INSTANCING_COLOR
        vColor.rgb = color.rgb;
        if (color.r > 0.66 && color.g < 0.10 && color.b < 0.10) {
          float braking = clamp(instanceColor.r - 1.0, 0.0, 1.0);
          vColor.rgb = mix(color.rgb * 0.34, vec3(1.0, 0.105, 0.064), braking);
        }
      #endif
    `);
  };
  parts.forEach(({pos,index,col,uv},i)=>{
    const g=new THREE.BufferGeometry();
    g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
    g.setAttribute('color',new THREE.Float32BufferAttribute(col,3));
    if(i===A){
      const hubs=new Float32Array(pos.length/3*2);
      for(const {first,last,y,z} of wheels)for(let j=first;j<last;j++){
        hubs[2*j]=y;hubs[2*j+1]=z;
      }
      g.setAttribute('wheelHub',new THREE.BufferAttribute(hubs,2));
    }
    if(i===E)g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
    g.setIndex(index);g.computeVertexNormals();
    const mesh=new THREE.Mesh(g,finishes[i]);mesh.castShadow=i===B;root.add(mesh);
  });
  const shade=document.createElement('canvas');shade.width=64;shade.height=128;
  const pen=shade.getContext('2d');pen.filter='blur(3px)';pen.fillStyle='#000c';pen.fillRect(11,13,42,102);
  const patch=new THREE.Mesh(new THREE.PlaneGeometry(coach?3.51:commercial?2.92:2.69,coach?12.18:commercial?6.85:5.62),new THREE.MeshBasicMaterial({
    transparent:true,depthWrite:false,map:new THREE.CanvasTexture(shade),polygonOffset:true,polygonOffsetUnits:-2,polygonOffsetFactor:-1
  }));
  patch.rotation.x=-PI/2;patch.position.y=.012;patch.name='接触阴影';root.add(patch);
  root.updateMatrixWorld(true);
  return root;
}

