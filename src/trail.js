import * as T from 'three'
import {clamp,mod,rng} from './road.js'
const {abs,sin,cos,min,max,PI}=Math

// A short history of the rear contact patches in world coordinates.
// Quads stay behind in the air instead of following the car through corners.
export function effects(scene){
 const geometry=new T.InstancedBufferGeometry(),plane=new T.PlaneGeometry(1,1)
 geometry.index=plane.index;geometry.setAttribute('position',plane.attributes.position)
 const maxPuffs=78,centers=new T.InstancedBufferAttribute(new Float32Array(maxPuffs*4),4)
 const tint=new T.InstancedBufferAttribute(new Float32Array(maxPuffs*4),4)
 const shape=new T.InstancedBufferAttribute(new Float32Array(maxPuffs*3),3)
 for(const [name,a] of [['pos',centers],['colorA',tint],['shape',shape]]){a.setUsage(T.DynamicDrawUsage);geometry.setAttribute(name,a)}
 const material=new T.ShaderMaterial({
  vertexShader:`attribute vec4 pos,colorA;attribute vec3 shape;
    varying vec2 q;varying vec4 ink;varying float leaf;
    void main(){
     q=position.xy*2.;
     float a=shape.x;
     ink=colorA;leaf=shape.z;
     vec2 v=mat2(cos(a),sin(a),-sin(a),cos(a))*vec2(position.x,position.y*shape.y)*pos.w;
     vec4 screen=viewMatrix*vec4(pos.xyz,1.);
     screen.xy+=v;gl_Position=projectionMatrix*screen;
    }`,
  fragmentShader:`varying vec2 q;varying vec4 ink;varying float leaf;
   float rand(vec2 p){vec3 h=fract(p.xyx*.1031); h+=dot(h,h.yzx+33.33);return fract((h.x+h.y)*h.z);}
   float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(rand(i),rand(i+vec2(1,0)),f.x),mix(rand(i+vec2(0,1)),rand(i+1.),f.x),f.y);}
   void main(){
     vec4 c=ink;
     if(leaf>.5){
      float vein=abs(q.x+.12*q.y*q.y);
      float shape=.53*(1.-abs(q.y)*abs(q.y))-.19*abs(q.y);
      c.a*=1.-smoothstep(shape-.11,shape,vein);
      c.rgb*=.86+.32*(1.-smoothstep(.0,.09,vein));
     }else{
      float n=noise(q*3.1)*.71+noise(q*7.4)*.29;
      float d=dot(q,q);
      c.a*=max(.0,1.-d)*max(.0,1.-d)*(.31+1.06*n);
     }
     gl_FragColor=c;
     #include <colorspace_fragment>
    }`,
  side:T.DoubleSide,transparent:true,depthWrite:false,forceSinglePass:true
 })
 const object=new T.Mesh(geometry,material)
 object.name='路面轻尘与落叶';object.frustumCulled=false;object.renderOrder=3;object.visible=false
 scene.add(object)
 const puffs=Array.from({length:60},()=>({life:0})),rnd=rng(4848)
 const spray=new T.Color(0xb4c7cd),sand=new T.Color(0xe3b379),earth=new T.Color(0xd9c5ac),smoke=new T.Color(0xd3d9d9)
 const fall=[new T.Color(0xdc6426),new T.Color(0xffb637),new T.Color(0xcf3c0e)]
 let previous=null,index=0,carry=0,lastPos=0,lastTime=0
 function update(a,t,c,mode,dt,level){
   const speed=abs(a.v),s=a.s
   const moved=min(abs(s-lastPos),t.len-abs(s-lastPos))
   if(a!==previous||moved>24||moved>1.1&&speed<.3||a.clock<lastTime){
     for(const puff of puffs)puff.life=0
     carry=0;previous=a
   }
   const advance=a.clock===lastTime?0:min(.175,max(0,dt))
   const play=mode==='chase'||mode==='far'||mode==='seat'||mode==='nose'
   let n=0
   function particle(x,y,z,size,col,alpha,angle,aspect,kind=0){
     centers.setXYZW(n,x,y,z,size)
     tint.setXYZW(n,col.r,col.g,col.b,alpha)
     shape.setXYZ(n,angle,aspect,kind)
     n++
   }
   const wet=a.roadType==='wet',dirt=a.off||a.roadType==='gravel'
   const drifting=a.skid>.57&&!dirt&&!wet
   if(level>0&&play&&(dirt||wet||drifting)&&speed>5&&advance>0){
     carry+=min(moved,6)
     const step=wet?.59:.79
     while(carry>=step){
       carry-=step
       const tail=(c.length*.33+carry)*Math.sign(a.v)
       for(const side of [-1,1]){
         const wheel=t.at(s-tail,a.d+side*c.width*.414-tail*sin(a.heading))
         const v=puffs[index]
         index=(index+1)%puffs.length
         v.time=0;v.life=(wet?.37:.63)*(.67+rnd()*.43)
         v.x=wheel.x;v.y=wheel.y+.105;v.z=wheel.z
         v.dx=(1.3+rnd()*.91)*wheel.rx*side;v.dz=(1.3+rnd()*.91)*wheel.rz*side
         v.dy=(wet?.74:1.26)*(.76+rnd()*.43)
         v.angle=rnd()*6.283
         v.color=wet?spray:drifting?smoke:t.id===2?sand:earth
         v.opacity=(wet?.105:drifting?.091:.175)*clamp((speed-4)/19,.04,1)
       }
     }
   }
   if(level&&play)for(const x of puffs)if(x.life>0){
     x.time+=advance
     if(x.time>=x.life){x.life=0;continue}
     const k=x.time/x.life
     particle(x.x+x.dx*x.time,x.y+x.dy*x.time,x.z+x.dz*x.time,.47+1.63*k,x.color,x.opacity*(1.-k),x.angle+k*.91,.88)
   }
   // Drifting leaves only in the autumn woodland. They remain unlit in tunnels.
   if(level&&play&&t.id===3&&a.roadType!=='tunnel'&&a.roadType!=='bridge'){
    const start=Math.floor(s/32)
    for(let k=start-1;k<=start+3;k++)for(let j=0;j<3;j++){
     const key=k*7+j,seed=mod(sin(34.8*key+21.49)*1461.6,1)
     const clock=a.clock*.135+seed,age=mod(clock,1)
     const at=k*32+31*seed+sin(age*9.+key)*.9
     const distance=at-s
     if(distance<-7||distance>99||t.info(at).type==='tunnel'||sin(key*5.1)<-.3)continue
     const d=cos(key*3.7)*6.73+sin(age*7.5+seed)*1.65
     const p=t.at(at,d)
     const alpha=min(1,(distance+7)*.3,(99.-distance)*.065,age*14.,(1.-age)*13.)
     particle(p.x,p.y+6.2*(1.-age),p.z,.137+seed*.071,fall[j],alpha,key-age*11.,.36+.64*abs(cos(age*14.+seed)),1)
    }
   }
   if(n){for(const a of [centers,tint,shape])a.needsUpdate=true}
   geometry.instanceCount=n;object.visible=n>0
   lastPos=s;lastTime=a.clock
 }
 return {update,object}
}

