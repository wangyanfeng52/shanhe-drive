import * as T from 'three'
import {clamp,mod,smooth,rng} from './road.js'
import {canvas,tex,pavement,soil,flora,grasses,gravel,wall,wetness} from './textures.js'
import {makeTrees} from './botany.js'
import {water,skyDome,sunAngles,skyUniforms,sampleAir} from './air.js'
import {earthAtlas,applyStrata,mineral} from './soils.js'
import {landscape} from './terrain.js'
import {ribbon,instances,release} from './geometry.js'
import {sceneryKit} from './fleet.js'
import {buildStrip} from './strip.js'
import {attractions} from './sites.js'
import s0 from '../assets/horizon0.webp'
import s1 from '../assets/horizon1.webp'
import s2 from '../assets/horizon2.webp'
import s3 from '../assets/horizon3.webp'
const {abs,sin,cos,sqrt,exp,max,min,PI,pow,floor}=Math;
const V=T.Vector3;
const skies=[s0,s1,s2,s3],textures=new Map(),shared=new Set();
function keep(key,f){if(!textures.has(key)){const t=f();textures.set(key,t);shared.add(t)}return textures.get(key)}

export function disposeWorld(root){
 root.userData.dispose?.()
 release(root)
}
function weatheredRock(ridge=false){
 const geometry=new T.IcosahedronGeometry(1,ridge?2:1)
 const a=geometry.getAttribute('position')
 for(let i=0;i<a.count;i++){
   let x=a.getX(i),y=a.getY(i),z=a.getZ(i)
   let q=.97+.096*sin(6*x+8*y+2*z)+.09*sin(x*4.1+z*12.3-y*2)+.058*cos(7*z-6*y+10*x)
   if(ridge){
     q*=1+.061*cos(x*11+sin(z*6)+y*8)+.057*sin(18*y+3*z)
     y=Math.sign(y)*Math.pow(abs(y),.79)
   }
   a.setXYZ(i,(x+.18*y)*q,(y+.09*x-.035*z)*q,z*q)
 }
 geometry.computeVertexNormals()
 if(ridge){
  const normals=geometry.attributes.normal,v=new T.Vector3(),n=new T.Vector3()
  for(let i=0;i<a.count;i++){
    v.fromBufferAttribute(a,i).normalize()
    n.fromBufferAttribute(normals,i).lerp(v,.48).normalize()
    normals.setXYZ(i,n.x,n.y,n.z)
  }
 }
 const c=[]
 for(let i=0;i<a.count;i++){
   let f=.69+.34*(.5+.5*a.getY(i))+.07*cos(13*a.getX(i)-6*a.getZ(i))
   c.push(f,f,f)
 }
 geometry.setAttribute('color',new T.Float32BufferAttribute(c,3));return geometry
}
function cragMaterial(earth,id){
 const rock=new T.MeshLambertMaterial({vertexColors:true})
 rock.onBeforeCompile=shader=>{
  shader.vertexShader='varying vec3 stoneP;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nstoneP=(instanceMatrix*vec4(position,1.)).xyz;')
  shader.uniforms.scanned={value:earth}
  shader.uniforms.region={value:id}
  shader.fragmentShader=mineral+`varying vec3 stoneP;
  float randRock(vec2 p){vec3 q=fract(p.xyx*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
  float noiseRock(vec2 v){
    vec2 id=floor(v),u=fract(v);u=u*u*(3.-2.*u);
    return mix(mix(randRock(id),randRock(id+vec2(1,0)),u.x),mix(randRock(id+vec2(0,1)),randRock(id+1.),u.x),u.y);
  }
  `+shader.fragmentShader.replace('#include <opaque_fragment>',`
   vec2 pp=stoneP.xz+vec2(-.82,1.39)*stoneP.y;
   float v=noiseRock(pp*3.7)*.37+noiseRock(pp*11.)*.21+noiseRock(pp*47.)*.13;
   float l=sin(stoneP.y*18.+pp.x*4.+v*9.)*.095+v*.93;
   vec3 strata=limestone(stoneP);
   float vein=noiseRock(pp*.81+stoneP.y*.34)+.47*noiseRock(pp*1.92);
   outgoingLight*=(.21+l*.39+strata*1.32+vein*.213);
   #include <opaque_fragment>
  `)
 }
 return rock
}

function surfaceMaterials(id,owned,sky,earth){
 const store=x=>{owned.add(x);return x}
 const asphalt=keep('road',pavement)
 const {roughnessMap=null,bumpMap=null}=asphalt.userData
 if(bumpMap)shared.add(bumpMap)
 const pavementMat=store(new T.MeshStandardMaterial({map:asphalt,roughness:.8,roughnessMap,bumpMap,bumpScale:.0065,vertexColors:true}))
 const rain=store(new T.MeshStandardMaterial({map:asphalt,roughnessMap:keep('wet',wetness),bumpMap,bumpScale:.003,roughness:.74,metalness:.08,color:0xa3a7a5,vertexColors:true,envMapIntensity:1.12}))
 const unsealed=store(new T.MeshStandardMaterial({roughness:.86,map:keep('gravel',gravel),vertexColors:true,color:id===2?0xffd097:0xd5cec0}))
 const ground=store(new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide}))
 const shadowChunk=T.ShaderChunk.shadowmap_pars_fragment.replace('return mix( 1.0, shadow, shadowIntensity );',`
    vec2 edge=max(vec2(.0),abs(shadowCoord.xy-.5));
    float fadeEdge=smoothstep(.34,.5,max(edge.x,edge.y));
    return mix( 1.0, shadow, shadowIntensity*(1.-fadeEdge) );`)
 // Cloud shadows cross both asphalt and hillside with matching world-space coordinates.
 for(const mat of [pavementMat,rain,unsealed,ground]){
   mat.onBeforeCompile=shader=>{
     shader.fragmentShader=shader.fragmentShader.replace('#include <shadowmap_pars_fragment>',shadowChunk)
     shader.vertexShader='varying vec2 shadeCoord;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nshadeCoord=position.xz;')
     shader.fragmentShader='varying vec2 shadeCoord;\n'+shader.fragmentShader.replace('#include <opaque_fragment>', `
       float cloud=sin(shadeCoord.x*.033+shadeCoord.y*.026)*.48+cos(shadeCoord.y*.047-shadeCoord.x*.035)*.37+sin(shadeCoord.x*.102+shadeCoord.y*.064)*.14;
       outgoingLight*=mix(vec3(.63,.71,.84),vec3(1.09,1.075,1.035),smoothstep(-.88,.21,cloud));
       #include <opaque_fragment>
     `)
     if(mat===ground){
       Object.assign(shader.uniforms,skyUniforms(sky,id))
       shader.vertexShader='varying vec3 scenePoint;\n'+shader.vertexShader.replace('shadeCoord=position.xz;', 'shadeCoord=position.xz;scenePoint=(modelMatrix*vec4(position,1.)).xyz;')
       shader.fragmentShader=sampleAir+'varying vec3 scenePoint;\n'+shader.fragmentShader.replace('#include <fog_fragment>',`
         #ifdef USE_FOG
          vec3 dir=scenePoint-cameraPosition;
          float distanceFog=length(dir);
          dir=normalize(dir);
          vec3 rangeColor=linearToOutputTexel(vec4(skyRadiance(dir,1.4),1.)).rgb;
          float f=1.-exp(-fogDensity*fogDensity*distanceFog*distanceFog*.54);
          vec3 vapor=mix(fogColor*.965,rangeColor,smoothstep(630.,884.,distanceFog));
          gl_FragColor.rgb=mix(gl_FragColor.rgb,vapor,max(f*.72,smoothstep(621.,905.,distanceFog)));
         #endif
       `)
       applyStrata(shader,earth,id)
     }
   }
 }
 const basic=store(new T.MeshLambertMaterial()),glow=store(new T.MeshBasicMaterial({side:T.DoubleSide}))
 const wallMat=store(new T.MeshBasicMaterial({map:keep('tunnel',wall),vertexColors:true,side:T.DoubleSide}))
 const box=store(new T.BoxGeometry()),rock=store(weatheredRock()),crag=store(weatheredRock(true)),rockMat=store(cragMaterial(earth,id)),flat=store(new T.PlaneGeometry(1,1))
 flat.translate(0,.5,0)
 const plants=Array(8).fill(null)
 const tunnel=store(new T.MeshBasicMaterial({map:asphalt,vertexColors:true}))
 tunnel.onBeforeCompile=shader=>{
   shader.vertexShader='varying vec3 worldP;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nworldP=position.xyz;')
   shader.fragmentShader='varying vec3 worldP;\n'+shader.fragmentShader.replace('#include <opaque_fragment>', `
     float dist=distance(cameraPosition,worldP);
     outgoingLight+=vec3(.105,.107,.111)*(1.-smoothstep(5.,39.,dist))*(.8+sin(worldP.x*.11)*.13);
     #include <opaque_fragment>
   `)
 }
 return {road:[pavementMat,rain,unsealed,tunnel],ground,wallMat,basic,glow,box,flat,rock,crag,rockMat,plants}
}
export async function buildWorld(track,scene){
 const {id,cfg,at,len}=track,root=new T.Group()
 const img=new Image();img.src=skies[id]
 const [kit,trees,earth]=await Promise.all([sceneryKit(),id===2?null:makeTrees(),earthAtlas(),img.decode()])
 const sky=skyDome(img,id,scene,root),lake=water(root,sky,id)
 const owned=new Set([lake.m.geometry,lake.m.material,lake.capture])
 const skyObj=root.children[0];owned.add(skyObj.geometry);owned.add(skyObj.material)
 const fog=[.00078,.00101,.00106,.0009][id]
 scene.fog=new T.FogExp2([0x9db6c5,0x8eb1b5,0xffb47c,0xcba9af][id],fog)
 const sunLevel=[2.78,2.36,3.24,2.94][id],hemiLevel=[1.34,1.44,1.23,1.24][id]
 const hemi=new T.HemisphereLight([0xe3f1ff,0xe3f2ff,0xe5e4fa,0xffeced][id],cfg.soil,hemiLevel),sun=new T.DirectionalLight(cfg.sun,sunLevel)
 sun.castShadow=true;Object.assign(sun.shadow.camera,{left:-35,right:35,bottom:-35,top:35,near:.5,far:180});sun.shadow.camera.updateProjectionMatrix()
 sun.shadow.mapSize.set(2048,2048);sun.shadow.normalBias=.023;sun.shadow.bias=-.00013;sun.shadow.radius=2
 root.add(hemi,sun,sun.target)
 const toward=new T.Vector3(...sunAngles[id]).setLength(82)
 const context={track,root,owned,trees,materials:surfaceMaterials(id,owned,sky,earth),kit}
 const terrain=landscape(context);context.terrain=terrain
 const sites=attractions(context);context.sites=sites
 const count=Math.ceil(len/118),block=len/count,parts=new Map()
 let prev=-1,previousQuality=-1
 function update(s,time,race,quality,view='chase'){
   const p=at(s),info=track.info(s),zone=info.zone
   const isDark=info.type==='tunnel'?smooth(min(s-zone.start,zone.end-s)/12):0
   sun.intensity=sunLevel*(1-isDark*.967)
   hemi.intensity=hemiLevel*(1-.51*isDark)
   scene.environmentIntensity=.96-.83*isDark
   if(quality!==previousQuality){
    previousQuality=quality
    scene.fog.density=fog*(quality===0?1.16:quality===2?.93:1)
   }
   sun.castShadow=quality!==0
   const focal=at(s+10)
   sun.target.position.set(focal.x,focal.y,focal.z);sun.position.copy(sun.target.position).add(toward)
   lake.time.value=time;lake.m.position.set(p.x,0,p.z)
   terrain.update(s,quality,view==='postcard')
   const center=mod(floor(s/block),count),radius=[4,6,7][quality]
   const hop=prev===-1||abs(mod(prev-center+count*.5,count)-count*.5)>1
   // Build strips only as they approach the car. Keep one extra on each side for reversing.
   for(const [k,chunk] of parts){
     if(abs(mod(k-center+count*.5,count)-count*.5)>radius+2){
       release(chunk);parts.delete(k)
     }
   }
   for(let off=-radius;off<=radius;off++){
      let k=mod(center+off,count)
      if(parts.has(k))continue
      const g=buildStrip(context,k,block)
      parts.set(k,g);root.add(g)
   }
   for(const [k,g] of parts){
     const dist=abs(mod((k+.5)*block-s+len*.5,len)-len*.5)
     g.visible=dist<(radius+.5)*block
     g.userData.near.visible=dist<[115,187,226][quality]
     g.userData.details.visible=dist<[241,402,510][quality]
     g.userData.race.visible=race&&dist<415
   }
   sites.update(p,s,time,quality);prev=center
   return isDark
 }
 const dispose=root.userData.dispose
 root.userData.dispose=()=>{
   dispose();sun.shadow.dispose()
   for(const item of owned)item.dispose()
 }
 function reflect(renderer,camera,a,clock,detail){
   const p=at(a.s),shore=track.id!==2||a.s>20400&&a.s<23080
   const active=p.y<47&&a.roadType!=='tunnel'&&(a.roadType==='bridge'||shore)
   lake.refresh(renderer,scene,camera,clock,detail,active)
 }
 scene.add(root);return {root,update,reflect,lake:lake.m}
}



