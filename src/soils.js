import * as T from 'three'
import source from '../assets/biome.webp'
let pending
export function earthAtlas(){
 if(!pending)pending=(async()=>{
  const img=new Image();img.src=source;await img.decode()
  const t=new T.Texture(img);t.name='山坡与戈壁';t.colorSpace=T.SRGBColorSpace
  t.anisotropy=4;t.needsUpdate=true
  return t
 })()
 return pending
}
// The atlas is sampled in metres, at two independent scales with a rotated
// frame to avoid obvious repetition. Each material keeps a generous gutter.
export const mineral=`
 uniform sampler2D scanned;
 uniform int region;
 float valueR(vec2 p){vec3 v=fract(p.xyx*vec3(.1031,.1043,.0973));v+=dot(v,v.yzx+33.33);return fract((v.x+v.y)*v.z);}
 float variation(vec2 p){
  vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
  return mix(mix(valueR(i),valueR(i+vec2(1,0)),f.x),mix(valueR(i+vec2(0,1)),valueR(i+1.),f.x),f.y);
 }
 vec3 tile(vec2 p,vec2 key){
  vec2 q=1.-abs(fract(p*.5)*2.-1.);
  vec2 uv=q*.436+.032+key*.5;
  return textureGrad(scanned,uv,clamp(dFdx(p)*.43,-.025,.025),clamp(dFdy(p)*.43,-.025,.025)).rgb;
 }
 const vec2 soil=vec2(1.,1.),sand=vec2(1.,0.),stone=vec2(0.),grass=vec2(0.,1.);
 const vec3 Yk=vec3(.2126,.7152,.0722);
 const mat2 twist=mat2(.7396,-.673,.673,.7396);
 vec3 limestone(vec3 p){
   vec2 uv=vec2(.84*p.x+.72*p.z+.18*p.y,p.y+.27*p.x-.43*p.z);
   vec3 r=tile(uv*.117,stone)*.52+tile(twist*uv*.39,stone)*.48;
   return mix(r,vec3(dot(r,Yk)),.47);
 }
`

export const hills=`
 // vColor holds the large-scale biome, including baked root shadows.
 vec3 p=scenePoint;
 vec2 st=p.xz+vec2(.16,-.27)*p.y;
 float away=distance(p,cameraPosition);
 vec3 worldNormal=inverseTransformDirection(normal,viewMatrix);
 float slope=1.-abs(worldNormal.y);
 float wide=variation(st*.031)+.35*variation(st*.129)-.667;
 float patchiness=variation(twist*st*.419)+.41*variation(st*1.52)-.731;
 vec2 bands=vec2(wide,patchiness);
 float shelf=clamp(4.75*slope+.5*wide+.25*patchiness-.53,0.,1.);
 float dry=clamp(.16+wide*.85+patchiness*.59,0.,.95);
 vec3 grit=limestone(p);
 vec3 layer=diffuseColor.rgb;
 float neutral=1.-smoothstep(.017,.127,abs(layer.g-layer.b));
 if(region==2){
    vec2 uv=twist*p.xz*.155;
    uv+=vec2(.013,.086)*sin(uv.x*1.74+uv.y*.84+wide*2.);
    vec3 a=tile(uv,sand);
    vec3 b=tile(uv*.29+vec2(1.569,2.531),sand);
    float relief=clamp(1.33*dot(a,Yk)+.72*dot(b,Yk)-.04,.3,1.51);
    float dust=.5+.5*sin((p.y+wide)*.71+st.y*.023);
    layer*=mix(relief,.76,smoothstep(44.,195.,away))*(.967+wide*.34+.084*dust);
    layer=mix(layer,grit*vec3(1.39,.79,.48),shelf*.76);
 }else{
    vec2 uv=st*.163+bands*.077;
    vec3 damp=tile(uv,grass),thatch=tile(twist*uv*.81+wide*.214,soil);
    vec3 detail=tile(twist*uv*.273,region==3?soil:grass);
    float isFall=region==3?1.:0.;
    float d=clamp(dry+isFall*.54+neutral*.54,0.,1.);
    vec3 thin=mix(damp,thatch,d);
    float micro=dot(thin,Yk)*2.48+dot(detail,Yk)*1.18;
    float depth=clamp(.20+micro,.26,1.62);
    vec3 colorShift=vec3(.87,.98,1.04)+d*vec3(.19,-.044,.02);
    if(region==1)colorShift*=vec3(.90,.935,1.16);
    layer*=colorShift*mix(depth,.695,smoothstep(61.,262.,away))*(.97+.39*wide);
    layer=mix(layer,thin*.86,clamp(.127+abs(patchiness)*.19,.06,.26)*(1.-neutral));
    vec3 bed=grit*(region==3?vec3(1.04,.89,.71):vec3(.81,.82,.83));
    vec2 fault=vec2(st.x*.182+st.y*.097,p.y*.087+st.y*.031);
    float aprons=variation(fault*.54)+variation(fault*2.8)*.28+patchiness*.19;
    float ravine=smoothstep(.12,.4,slope);
    float veins=variation(fault*vec2(1.1,4.1)+wide*.84);
    bed*=mix(1.,.33+veins*.88+aprons*.09,ravine);
    bed=mix(bed,damp*vec3(.73,.66,.85),ravine*.56*smoothstep(.45,.75,aprons));
    float stoneWeight=max(shelf*(.65+.26*veins),neutral*.39);
    layer=mix(layer,bed,stoneWeight*(.5+.5*smoothstep(.026,.24,dot(layer,Yk))));
 }
 diffuseColor.rgb=layer;
`
export function applyStrata(shader,img,id){
 shader.uniforms.scanned={value:img}
 shader.uniforms.region={value:id}
 // The normal is needed first, so perform the texture blend just before lighting.
 shader.fragmentShader=mineral+shader.fragmentShader.replace('#include <lights_lambert_fragment>',hills+'\n#include <lights_lambert_fragment>')
}

