import * as T from 'three'
import {canvas,tex} from './textures.js'

// Cylindrical views are sampled in world space. The base of the far shore
// stays on the lake as the camera climbs, independent of heading and FOV.
const views=[
  [.133,1.37,.635,4400],
  [.115,1.43,.39,2900],
  [.124,1.026,.68,4900],
  [.166,1.69,.50,3600]
]
const haze=[0xcce9f7,0xe2ede1,0xffcc9a,0xffdebe]
const zenith=[0x014183,0x739fc4,0x274465,0x59769a]
const glint=[0xfff3d9,0xfff2df,0xffc270,0xffd08b]
export const sunAngles=[[-.87,.93,.54],[-.89,.81,.76],[.95,.56,-.39],[-.87,.58,-.48]]
export function skyUniforms(photo,id){
 return {
  panorama:{value:photo},regionData:{value:new T.Vector4(...views[id])},
  skyTop:{value:new T.Color(zenith[id])},airTint:{value:new T.Color(haze[id])},
  sunlight:{value:new T.Color(glint[id])},sunRay:{value:new T.Vector3(...sunAngles[id]).normalize()}
 }
}
export const sampleAir=`
 uniform sampler2D panorama;
 uniform vec3 airTint,skyTop,sunlight,sunRay;
 uniform vec4 regionData;
 vec3 skyRadiance(vec3 d,float level){
  float yaw=atan(d.x,-d.z);
  float x=fract(yaw*.4774648293+regionData.z+.039*sin(yaw+1.32)+.016*sin(5.*yaw));
  float y=asin(clamp(d.y,-1.,1.)) + cameraPosition.y/regionData.w;
  float v=max(.023,regionData.x+y*regionData.y*(1.+.079*sin(2.*yaw+.43)+.025*sin(5.*yaw)));
  // A short overlap across the cylindrical seam, following the contour
  // of each region. Angular distortion is kept off the waterline.
  const float margin=.092;
  float f=x*(1.-margin);
  vec3 col=textureLod(panorama,vec2(f,v),level).rgb;
  float overlap=1.;
  if(f<margin){
   vec3 adjacent=textureLod(panorama,vec2(f+1.-margin,v),level).rgb;
   float low=sin(v*31.+1.73)*.006+sin(v*13.)*.008;
   overlap=smoothstep(.009+low,margin-.013+low,f);
   col=mix(adjacent,col,overlap);
  }
  // Level the broad colour of opposite skies without blurring the cloud edges.
  if(regionData.x>.158||regionData.y<1.17){
    vec3 left=textureLod(panorama,vec2(.053,v),4.92).rgb;
    vec3 right=textureLod(panorama,vec2(.954,v),4.92).rgb;
    float balance=(.5-smoothstep(.081,.9,f))-(1.-overlap);
    col=max(vec3(.0),col+(right-left)*balance*.97*smoothstep(.188,.339,v));
  }
  col=mix(col,skyTop,smoothstep(.85,1.29,v));
  col=mix(col,airTint,.095*(1.-smoothstep(-.016,.16,y)));
  float amp=max(0.,dot(sunRay,d));
  float cloud=smoothstep(.39,.92,dot(col,vec3(.2126,.7152,.0722)));
  col+=sunlight*(pow(amp,15.)*.105+pow(amp,247.)*.33+pow(amp,1298.)*.89);
  col+=col*cloud*.23;
  return col;
 }
`

export function skyDome(img,id,scene,root){
 const map=new T.Texture(img);map.colorSpace=T.SRGBColorSpace;map.needsUpdate=true
 const sky=new T.Mesh(new T.SphereGeometry(1,32,18),new T.ShaderMaterial({
  side:T.BackSide,depthWrite:false,depthTest:false,uniforms:skyUniforms(map,id),
  vertexShader:`varying vec3 ray;
   void main(){ray=position;vec4 p=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);gl_Position=p.xyww;}`,
  fragmentShader:sampleAir+`
   varying vec3 ray;
   void main(){
    gl_FragColor=vec4(skyRadiance(normalize(ray),.03),1.);
    #include <colorspace_fragment>
   }`
 }))
 sky.frustumCulled=false;sky.renderOrder=-100;root.add(sky)
 // Photographic sky light and a dark road occupy separate hemispheres
 // in the filtered environment used for rough, indirect reflections.
 const c=canvas(2048,1024),[base,scale,shift]=views[id]
 c.fillStyle=new T.Color(zenith[id]).getStyle();c.fillRect(0,0,2048,1024)
 let h=1024/(Math.PI*scale)
 for(let i=-1;i<=4;i++)c.drawImage(img,(i+shift-.25)*2048/3,512-(1-base)*h,2048/3+1,h)
 const g=c.createLinearGradient(0,510,0,927)
 g.addColorStop(0,['#72957e','#587057','#cf8d57','#ad7659'][id])
 g.addColorStop(.16,['#365444','#314433','#865432','#6d4e3d'][id])
 g.addColorStop(.21,'#494a4b');g.addColorStop(1,'#303335')
 c.fillStyle=g;c.fillRect(0,512,2048,512)
 const env=tex(c);env.mapping=T.EquirectangularReflectionMapping
 scene.environment=env;scene.environmentIntensity=.95
 root.userData.dispose=()=>{env.dispose();map.dispose()}
 return map
}

// A reflected camera near the actual water plane gives bridges, shores
// and sailing boats the correct parallax. No second render for dry ground.
export function water(root,map,id){
 const mirror=new T.PerspectiveCamera(),screen=new T.Matrix4(),vp=new T.Matrix4()
 const capture=new T.WebGLRenderTarget(640,344,{depthBuffer:true})
 const mat=new T.ShaderMaterial({uniforms:{...skyUniforms(map,id),time:{value:0},
  reflection:{value:capture.texture},refProj:{value:screen},live:{value:0},
  deep:{value:new T.Color([0x04628b,0x195354,0x156778,0x284950][id])},
  shore:{value:new T.Color([0x26c7c6,0x439278,0x62c0b2,0x689791][id])}},
  vertexShader:`varying vec3 P;void main(){vec4 p=modelMatrix*vec4(position,1.);P=p.xyz;gl_Position=projectionMatrix*viewMatrix*p;}`,
  fragmentShader:sampleAir+`
   varying vec3 P;
   uniform float time,live;uniform mat4 refProj;
   uniform sampler2D reflection;
   uniform vec3 deep,shore;
   float rhash(vec2 p){vec3 a=fract(p.xyx*.1031);a+=dot(a,a.yzx+33.33);return fract((a.x+a.y)*a.z);}
   float rn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(rhash(i),rhash(i+vec2(1,0)),f.x),mix(rhash(i+vec2(0,1)),rhash(i+1.),f.x),f.y);}
   void main(){
    vec3 ray=P-cameraPosition;
    float dist=length(ray);
    vec3 d=ray/dist;
    vec2 st=P.xz;
    vec2 wind=vec2(.62,-.28)*time;
    vec2 flow=st*.42+wind;
    vec2 t=vec2(-d.z,d.x);
    float drift=rn(flow*vec2(.42,1.14));
    float ripple=rn((st+vec2(1.2*drift)+wind)*vec2(.81,3.08));
    float small=rn((st-wind*.43)*vec2(2.73,7.15));
    float detail=1.-smoothstep(68.,306.,dist);
    float b=(ripple-.5)*.022*detail+(drift-.5)*(.012+.014*detail)+(small-.5)*.023*detail;
    float a=(rn(flow*vec2(5.,1.))-.5)*.016*(.37+.63*detail);
    vec3 reflectD=normalize(vec3(d.x+t.x*a,max(.003,-d.y+b),d.z+t.y*a));
    vec3 sky=skyRadiance(reflectD,1.45);
    vec3 mirrored=sky;
    if(live>.01){
     vec4 p=refProj*vec4(P,1.);
     vec2 uv=p.xy/p.w*.5+.5 + vec2(a,b)*.47;
     vec2 frame=smoothstep(vec2(.0),vec2(.055),min(uv,1.-uv));
     if(p.w>0.)mirrored=mix(sky,texture2D(reflection,uv).rgb,frame.x*frame.y*live*(1.-smoothstep(240.,780.,dist)));
    }
    float clouds=rn(st*.015);
    vec3 body=mix(deep,shore,.1+.41*clouds+.43*(1.-smoothstep(10.,153.,dist)));
    float fresnel=.122+.73*pow(1.-max(.0,-d.y-b),6.);
    vec3 col=mix(body,mirrored,fresnel*.82);
    float glitter=smoothstep(.802,.98,small*.63+ripple*.37)*detail;
    float sparkle=pow(max(0.,dot(reflectD,sunRay)),27.)*(1.02+glitter*8.);
    col+=sunlight*(glitter*.27+sparkle*.6);
    col+=body*(b*4.+a*3.2);
    col=mix(col,skyRadiance(vec3(d.x,-cameraPosition.y/regionData.w-.032,d.z),2.),.89*smoothstep(460.,1835.,dist));
    gl_FragColor=vec4(col,1.);
    #include <colorspace_fragment>
   }`})
 const m=new T.Mesh(new T.PlaneGeometry(4480,4480),mat)
 m.rotation.x=-Math.PI*.5
 root.add(m)
 const normal=new T.Vector3(0,1,0),dir=new T.Vector3(),flat=new T.Plane(normal,0),plane=new T.Plane(),clip=new T.Vector4(),q=new T.Vector4()
 let last=-2,prior=new T.Vector3()
 function refresh(renderer,scene,camera,clock,detail,active){
   const u=mat.uniforms,eye=camera.position
   if(!active||detail===0||eye.y>51||eye.y<.24){u.live.value=0;last=-2;return}
   if(clock-last<(detail===2?.05:.089)&&prior.distanceToSquared(eye)<6.25)return
   last=clock;prior.copy(eye)
   mirror.position.copy(eye).reflect(normal)
   camera.getWorldDirection(dir)
   mirror.up.set(0,1,0).applyQuaternion(camera.quaternion).reflect(normal)
   mirror.lookAt(dir.reflect(normal).add(mirror.position))
   mirror.updateMatrixWorld()
   mirror.projectionMatrix.copy(camera.projectionMatrix)
   const proj=mirror.projectionMatrix.elements
   plane.copy(flat).applyMatrix4(mirror.matrixWorldInverse)
   clip.set(plane.normal.x,plane.normal.y,plane.normal.z,plane.constant)
   q.set((Math.sign(clip.x)+proj[8])/proj[0],(Math.sign(clip.y)+proj[9])/proj[5],-1,(1+proj[10])/proj[14])
   const factor=clip.dot(q)
   if(Math.abs(factor)<.001){u.live.value=0;return}
   clip.multiplyScalar(2/factor)
   proj[2]=clip.x;proj[6]=clip.y;proj[10]=clip.z+1.;proj[14]=clip.w
   screen.multiplyMatrices(mirror.projectionMatrix,mirror.matrixWorldInverse)
   const old=renderer.getRenderTarget(),auto=renderer.shadowMap.autoUpdate
   try{
    renderer.shadowMap.autoUpdate=false;m.visible=false
    renderer.setRenderTarget(capture)
    renderer.render(scene,mirror)
    u.live.value=1
   }finally{m.visible=true;renderer.setRenderTarget(old);renderer.shadowMap.autoUpdate=auto}
 }
 return {m,time:mat.uniforms.time,refresh,capture}
}

