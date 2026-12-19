import * as T from 'three'
import {effects} from './trail.js'
import {lens} from './optics.js'
import {sunAngles} from './air.js'
import {bodyReflections} from './reflections.js'
import {road,mod,clamp,smooth} from './road.js'
import {getCar,fleet,colors} from './fleet.js'
import {trafficCar} from './traffic.js'
import {buildWorld,disposeWorld} from './world.js'
const {cos,sin,abs,min,max,PI}=Math;
export function graphics(canvas){
 const renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:false,powerPreference:'high-performance'});
 renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;
 // Live rear-view camera. Mirror the texture, not the car's world transform.
 const rear=new T.PerspectiveCamera(20,4,.12,2350), mirrorTarget=new T.WebGLRenderTarget(640,160);
 const rearScreen=new T.Scene(),ortho=new T.OrthographicCamera(-1,1,1,-1,0,2);
 const surface=new T.PlaneGeometry(2,2);
 for(let i=0;i<4;i++)surface.attributes.uv.setX(i,1-surface.attributes.uv.getX(i));
 const surfaceMat=new T.MeshBasicMaterial({map:mirrorTarget.texture,depthTest:false,depthWrite:false,color:0xd1dce5});
 const glass=new T.Mesh(surface,surfaceMat);glass.position.z=-1;rearScreen.add(glass);
 let rearRefresh=-1;
 const scene=new T.Scene(),camera=new T.PerspectiveCamera(49,1,.08,2350);
 const gloss=bodyReflections(renderer,scene),expose=lens(renderer),dust=effects(scene)
 let car,choice,world,track,detail=1,clock=0
 const traffic=new Map(),dummy=new T.Object3D(),trans=new T.Matrix4(),paint=new T.Color(),maxCount=300
 function pool(kind){
  if(traffic.has(kind))return traffic.get(kind)
  const o=trafficCar(kind,0xffffff)
  const meshes=o.children.map((part,i)=>{
    part.updateMatrix()
    const instance=new T.InstancedMesh(part.geometry,part.material,maxCount)
    instance.instanceMatrix.setUsage(T.DynamicDrawUsage);instance.count=0
    instance.castShadow=i!==3;instance.receiveShadow=i<2;instance.frustumCulled=false
    if(i<=2)instance.setColorAt(0,new T.Color(1,1,1))
    scene.add(instance);return {instance,offset:part.matrix.clone()}
  })
  const p={meshes,count:0}
  traffic.set(kind,p);return p
 }
 function populate(a,show){
   for(let b of traffic.values())b.count=0
   if(show)for(let v of a.cars){
     if(abs(mod(v.s-a.s+track.len*.5,track.len)-track.len*.5)>[294,419,510][detail])continue
     const b=pool(v.kind);if(b.count>=maxCount)continue
     place(dummy,v.s,v.d,v.dir<0?PI:0)
     dummy.updateMatrix()
     for(const {instance,offset} of b.meshes)instance.setMatrixAt(b.count,trans.multiplyMatrices(dummy.matrix,offset))
     b.meshes[0].instance.setColorAt(b.count,paint.setHex(v.color))
     b.meshes[1].instance.setColorAt(b.count,paint.setRGB((v.spin??0)+1,1,1))
     b.meshes[2].instance.setColorAt(b.count,paint.setRGB(v.brake?2:1,1,1))
     b.count++
   }
   for(let b of traffic.values()){
    for(let {instance} of b.meshes){
      instance.visible=b.count>0;instance.count=b.count
      if(b.count){
        const matrix=instance.instanceMatrix
        matrix.clearUpdateRanges();matrix.addUpdateRange(0,16*b.count);matrix.needsUpdate=true
        const color=instance.instanceColor
        if(color){color.clearUpdateRanges();color.addUpdateRange(0,3*b.count);color.needsUpdate=true}
      }
    }
   }
 }
 async function select(id,color){
   const next=await getCar(id)
   if(car!==next){
     if(car)scene.remove(car.root)
     car=next;scene.add(car.root);gloss.reset()
   }
   choice=fleet[id];car.setColor(color??colors[choice.color]);rearRefresh=-1
 }
 function resize(level=detail){
   detail=level;
   const w=innerWidth,h=innerHeight;
   const scale=min([1,1.38,2][level]*max(1,devicePixelRatio*.75),Math.sqrt([1050000,2350000,5200000][level]/(w*h)));
   renderer.setPixelRatio(scale);renderer.setSize(w,h,false);camera.aspect=w/h;
 }
 resize();
 async function load(id){
   if(!car)await select('apex')
   if(track?.id===id)return track;
   const next=road(id),newWorld=await buildWorld(next,scene);
   if(world){scene.remove(world.root);disposeWorld(world.root)}
   world=newWorld;track=next;gloss.reset();rearRefresh=-1;return track
 }
 function place(obj,s,d,heading=0){
  let p=track.at(s,d);p.slope/=Math.max(.74,1-d*track.bend(s));
  obj.position.set(p.x,p.y+.009,p.z);
  obj.rotation.set(Math.atan(p.slope),p.yaw,0,'YXZ');obj.rotateY(-heading);
  return p
 }
 function draw(a,view,dt,photo={},intro=0){
   if(!world)return;
   clock+=dt;
   const p=place(car.root,a.s,a.d,a.heading),
    sp=abs(a.v),ar=camera.aspect,
    bump=(a.off?.035:a.roadType==='gravel'?.014:.0032)*sin(a.s*4)*min(sp/14,1),
    shake=clamp((a.hit-.62)*.4,0,.135)*cos(a.hit*66);
   const wheelAngle=clamp(a.steer+(a.steeringAssist?track.bend(a.s,12)*16:0),-1,1)
   car.update(dt,a.v,wheelAngle,a.brake);car.root.visible=view!=='seat'&&view!=='nose'&&!(view==='photo'&&photo.hide);
   populate(a,view!=='menu'&&view!=='garage'&&view!=='postcard'&&!(view==='photo'&&photo.hide))
   const dark=world.update(a.s,clock,a.race,detail,view)
   let yaw=p.yaw,x=p.x,y=p.y,z=p.z;
   function local(dx,dy,dz){return new T.Vector3(x+cos(yaw)*dx+sin(yaw)*dz,y+dy,z+cos(yaw)*dz-sin(yaw)*dx)}
   let pos,aim,fov,roll=0;
   camera.clearViewOffset()
   if(view==='menu'){
     let narrow=ar<=1;
     let a0=(track.id===2?.57:.72)+.036*sin(clock*.23),dist=(narrow?max(7.9,5.8/ar):max(6.67,9.2/ar))*(choice.length/4.74)**.84;
     yaw+=a0;
     pos=local(0,1.52+(narrow?.36:0)+.54*(choice.height-1.31),dist);
     aim=local(0,.57*choice.height,0);
     fov=narrow?52:clamp(86/ar,40,58);
     const sx=narrow?.54:.672,sy=narrow?.49:ar>1.91?.498:.553;
     camera.setViewOffset(innerWidth,innerHeight,(.5-sx)*innerWidth,(.5-sy)*innerHeight,innerWidth,innerHeight);
   }else if(view==='garage'){
     const narrow=ar<1.07
     yaw+=photo.angle??.73
     const extra=choice.length/4.74
     const dist=(narrow?max(8.6,6.58/ar):max(7.37,8.9/ar))*extra*(choice.id==='atlas'?1.073:1)*(ar>1.91?1.13:1)
     pos=local(0,(photo.height??1.63)+.48*(choice.height-1.31),dist)
     aim=local(0,choice.height*.54,0)
     fov=narrow?49:clamp(70/ar,34,54)
     const sx=narrow?.50:.635,sy=narrow?.466:ar>1.91?.422:.465
     camera.setViewOffset(innerWidth,innerHeight,(.5-sx)*innerWidth,(.5-sy)*innerHeight,innerWidth,innerHeight)
   }else if(view==='photo'){
     yaw+=photo.angle;
     let dist=photo.dist
     const room=track.info(a.s)
     if(room.type==='tunnel')dist=min(dist,(6.08-Math.sign(sin(photo.angle))*a.d)/max(.01,abs(sin(photo.angle))))
     pos=local(0,photo.height-dist*p.slope*cos(photo.angle),dist)
     if(room.type==='tunnel')pos.y=min(pos.y,p.y+4.85)
     aim=local(0,.594*choice.height,0);fov=photo.fov;
   }else if(view==='postcard'){
     let q=track.at(a.s+58,-12);
     pos=local(1.5,5.17,2);aim=new T.Vector3(q.x,q.y+1,q.z);fov=49;car.root.visible=false;
   }else if(view==='seat'||view==='nose'){
     yaw-=a.heading*.84;
     const seat=view==='seat',q=track.at(a.s+16);
     pos=local(seat?-.35:0,(seat?choice.seat:choice.seat*.8)+bump+shake,seat?-.13:-1.9);
     aim=local(seat?-.35:0,(seat?choice.seat:choice.seat*.8)+(q.y-p.y)-.86,-16);
     roll=clamp(a.steer*sp*.00036-track.bend(a.s)*sp*.062,-.042,.042);
     fov=(seat?60:64)+sp*.10+max(0,1-ar)*16
   }else{
     yaw-=a.heading*.58;
     let rear=view==='far',distance=(rear?10.25:7.98)+sp*.013+max(0,1.12-ar)*3;
     distance+=(choice.length-4.74)*.71
     let height=(rear?4.23:2.46)+(choice.height-1.33)*.9;
     if(a.roadType==='tunnel')distance=min(distance,8.36);
     pos=local(0,height+bump+shake-distance*p.slope,distance);
     let q=track.at(a.s+15);
     aim=local(0,height-2.42+(q.y-p.y),-15);
     const desired=rear?.663:.680,offset=desired-.5-((height-.55*choice.height)/distance-.11)/(2*Math.tan((rear?.94:.83)/2));
     camera.setViewOffset(innerWidth,innerHeight,0,-offset*innerHeight,innerWidth,innerHeight);
     fov=(rear?54:48)+.122*sp+max(0,1-ar)*15;
     roll=clamp(a.steer*sp*.00028,-.024,.024)
   }
   camera.fov=fov;camera.position.copy(pos);camera.lookAt(aim);camera.rotateZ(roll);camera.updateProjectionMatrix();
   dust.object.visible=false
   gloss.update(car.root,choice.height,clock,detail,dark,sp<.3)
   world.reflect(renderer,camera,a,clock,detail)
   dust.update(a,track,choice,view,dt,detail)
   expose(scene,camera,detail,track.id,dark,view);
   if(view==='seat'&&detail>0&&innerWidth>=810&&ar>1.22&&!a.race){
     const r=innerWidth*.226;
     if(clock-rearRefresh>.064||!dt||rearRefresh<0){
       rear.position.copy(local(0,choice.seat+.21,choice.length*.5+.16));
       let at=track.at(a.s-20);rear.lookAt(local(0,choice.seat-.12+at.y-p.y,20));
       renderer.shadowMap.autoUpdate=false;
       renderer.setRenderTarget(mirrorTarget);renderer.render(scene,rear);renderer.setRenderTarget(null);
       renderer.shadowMap.autoUpdate=true;rearRefresh=clock
     }
     renderer.autoClear=false;
     renderer.setViewport((innerWidth-r)*.5,innerHeight-r/4-innerHeight*.026,r,r*.25);
     renderer.render(rearScreen,ortho);renderer.setViewport(0,0,innerWidth,innerHeight);
     renderer.autoClear=true
   }else rearRefresh=-1;
 }
 return {draw,load,resize,select,paint:hex=>car?.setColor(hex),renderer,camera,scene}
}


export function cabinLight(track,a){
 const p=track.at(a.s),yaw=p.yaw-a.heading
 const [x,,z]=sunAngles[track.id],m=Math.hypot(x,z)
 const cloud=sin(p.x*.033+p.z*.026)*.48+cos(p.z*.047-p.x*.035)*.37+sin(p.x*.102+p.z*.064)*.14
 return {side:(x*cos(yaw)-z*sin(yaw))/m,forward:(-x*sin(yaw)-z*cos(yaw))/m,
    amount:.16+.84*smooth((cloud+.88)/1.09),route:track.id}
}

