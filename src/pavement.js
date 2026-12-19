import * as T from 'three'
import {rng,smooth,tau} from './road.js'
const {abs,min,max,floor,sin}=Math

// Each layer is periodic in both directions. Interpolate one scanline at a
// time so even the largest noise field needs no second full-resolution buffer.
function noise(w,h,nx,ny,r){
 const stride=nx+1,grid=new Float32Array(stride*(ny+1))
 const ix=new Uint16Array(w),fx=new Float32Array(w)
 const column=new Float32Array(stride),line=new Float32Array(w)
 for(let j=0;j<ny;j++){
  const off=j*stride
  for(let i=0;i<nx;i++)grid[off+i]=2*r()-1
  grid[off+nx]=grid[off]
 }
 grid.set(grid.subarray(0,stride),ny*stride)
 for(let x=0;x<w;x++){
  const u=x*nx/w
  ix[x]=floor(u);fx[x]=smooth(u-ix[x])
 }
 return y=>{
  const v=y*ny/h,k=floor(v),b=smooth(v-k),off=k*stride
  for(let i=0;i<stride;i++)column[i]=grid[off+i]*(1-b)+grid[off+i+stride]*b
  for(let x=0;x<w;x++){
   const i=ix[x]
   line[x]=column[i]+(column[i+1]-column[i])*fx[x]
  }
  return line
 }
}

function surface(w,h,pixels,name,linear=false){
 const t=new T.DataTexture(new Uint8Array(pixels.buffer),w,h,linear?T.RGFormat:T.RGBAFormat)
 t.name=name
 if(!linear)t.colorSpace=T.SRGBColorSpace
 t.wrapS=t.wrapT=T.RepeatWrapping
 t.magFilter=T.LinearFilter;t.minFilter=T.LinearMipmapLinearFilter
 t.generateMipmaps=true;t.anisotropy=8;t.needsUpdate=true
 return t
}

// The same slightly wandering tyre paths polish dry aggregate and collect
// rainwater. Coordinates are in 1/1024 of the full carriageway width.
const wheel=(a,shift)=>min(abs(a-156-shift),abs(a-313-shift))
function paths(y,h){
 const t=y*tau/h
 return [sin(t*2+.6)*4+sin(t*5+1)*1.5,sin(t*3+1.5)*3.6+sin(t*7)*1.9]
}

function repairs(w,h,r){
 const cracks=new Uint8ClampedArray(w*h)
 function seal(x,y,dx,dy,length,width,strength,fork){
  for(let i=0;i<length;i++){
   const u=i/length,z=smooth(min(u,1-u)*7),d=width*(.5+r()*.33+z*.42)
   if(fork&&i===length>>1)seal(x,y,dx+.82-r()*1.64,dy*.63,39,d*.56,strength*.77,false)
   for(let oy=-2;oy<=2;oy++)for(let ox=-2;ox<=2;ox++){
    const a=floor(x)+ox,b=floor(y)+oy
    if(a<2||a>=w-2)continue
    const m=(b+h)%h*w+a,v=max(0,1-((a-x)*(a-x)+(b-y)*(b-y))/(d*d))
    cracks[m]=max(cracks[m],strength*z*v)
   }
   x+=dx*.73+r()*1.05-.525
   y+=dy*.79+r()*.61-.305
   if(i%8===0)dx=.55*dx+.96*r()-.48
  }
 }
 for(let i=0;i<28;i++){
  const side=r()<.5?-1:1
  const x=512+side*(i<10?351+r()*126:47+r()*372)
  seal(x,r()*h,r()*2-1,1,28+floor(168*r()),.85+r()*.94,13+17*r(),i%3===0)
 }
 return cracks
}

export function pavement(){
 const w=1024,h=2048,r=rng(3114),albedo=new Uint8ClampedArray(w*h*4),spec=new Uint8ClampedArray(w*h*2)
 const base=noise(w,h,10,21,r),spread=noise(w,h,46,107,r),drag=noise(w,h,136,29,r)
 const grit=noise(w,h,389,820,r),groove=noise(w,h,312,74,r),cracks=repairs(w,h,r)
 for(let y=0;y<h;y++){
  const a=base(y),b=spread(y),c=drag(y),d=grit(y),e=groove(y),shifts=paths(y,h)
  const t=y*tau/h,join=.92*sin(6*t)+.64*sin(17*t)
  const seamL=371+1.85*sin(t)+.88*sin(24*t),seamR=349+2.25*sin(t*2)+.58*sin(11*t)
  for(let x=0;x<w;x++){
   const m=y*w+x,i=m*4,j=m*2,s=x+.5-512,u=abs(s),edge=512-u
   const z=wheel(u,shifts[x>>9]),worn=smooth(1-z/55),polish=smooth(1-z/31)
   const grain=(r()+r()-1)*30+d[x]*10,stone=r(),spark=stone>.968?(stone-.968)*1150:stone<.047?(stone-.047)*660:0
   const shoulder=smooth((35-edge+10*a[x]+6*b[x]+4*d[x])/29)
   const cut=min(abs(s-join),abs(u-(s<0?seamL:seamR)+b[x]*1.22))
   const tar=smooth(1-cut/2.32)*(.69+.35*b[x]+.13*d[x])
   const fill=smooth(1-cut/5.3)*(.5+.4*a[x])
   const seal=tar*17+fill*6+cracks[m]
   const wear=worn*(8.9+1.4*b[x]+1.2*c[x])+polish*2.7
   const color=80+4.2*a[x]+4.1*b[x]+2.1*c[x]+e[x]*(2.3+1.5*worn)
               +(grain+spark)*(1-.18*polish+.41*shoulder)-wear-seal
   let red=color+1.8+shoulder*54,green=color+shoulder*45,blue=color-3.8+shoulder*34
   // Thermoplastic paint has a chipped, soft border and subdued coarse
   // aggregate. A thin faded paint film continues past the solid stripe.
   let paint=0
   if(u<22||abs(edge-62)<13){
    const yellow=u<22
    const local=(yellow?5.45-abs(u-11.5):7.45-abs(edge-62))+.7*b[x]+.61*d[x]+.52*e[x]
    const cover=smooth(.59+local*.61),halo=smooth(.78+local*.31)
    const flake=smooth((.07-stone)*18)*(.54-.23*c[x])
    paint=(.88*cover+.12*halo)*(.91+.035*a[x]+.045*d[x]-flake)
    const grit=grain*.49+spark*.28+e[x]*7
    red+=paint*((yellow?238:222)+grit-red)
    green+=paint*((yellow?183:222)+grit-green)
    blue+=paint*((yellow?54:210)+grit-blue)
   }
   albedo[i]=red;albedo[i+1]=green;albedo[i+2]=blue;albedo[i+3]=255
   spec[j]=127+(grain*2.65+spark*1.44+e[x]*5)*(1-.27*polish-.53*paint)+paint*32-seal*.87
   spec[j+1]=237+6*a[x]+7*c[x]+grain*.64-16*worn-12*polish-29*paint-seal*1.13+shoulder*9
  }
 }
 const map=surface(w,h,albedo,'Road • mineral aggregate')
 const properties=surface(w,h,spec,'Road • height and dry roughness',true)
 map.userData.roughnessMap=map.userData.bumpMap=properties
 return map
}

export function wetness(){
 const w=512,h=1024,r=rng(2342),out=new Uint8ClampedArray(w*h*2)
 const weather=noise(w,h,4,11,r),damp=noise(w,h,11,38,r)
 const pool=noise(w,h,26,111,r),trickle=noise(w,h,82,249,r),grit=noise(w,h,184,560,r)
 for(let y=0;y<h;y++){
  const a=damp(y),b=pool(y),c=trickle(y),d=grit(y),wider=weather(y),shifts=paths(y,h)
  for(let x=0;x<w;x++){
   const u=abs(2*x+1-512),i=2*(y*w+x),z=wheel(u,shifts[x>>8])
   const rut=smooth(1-z/51),drain=smooth((u-428)/58)
   const depth=wider[x]*.28+a[x]*.43+b[x]*.30+c[x]*.15+d[x]*.058+rut*.24-drain*.35
   const gloss=smooth((depth-.193)*4.20),film=smooth(min(y,h-y)/(51+21*a[x]+14*b[x]))
   out[i]=127
   out[i+1]=234+film*(-48-101*gloss-26*depth-12*gloss*rut)+8*d[x]+5*(r()-.5)
  }
 }
 // A longer, independent moisture cycle avoids mirroring the same puddle
 // pattern every time the underlying road texture wraps.
 const map=surface(w,h,out,'Road • water film',true)
 map.channel=1
 return map
}

export function gravel(){
 const w=768,h=1536,r=rng(6022),out=new Uint8ClampedArray(w*h*4)
 const dust=noise(w,h,8,17,r),aggregate=noise(w,h,48,107,r),tracks=noise(w,h,137,26,r),mix=noise(w,h,271,582,r)
 for(let y=0;y<h;y++){
  const a=dust(y),b=aggregate(y),c=tracks(y),d=mix(y),shifts=paths(y,h)
  for(let x=0;x<w;x++){
   const u=abs((x+.5)*4/3-512),i=(y*w+x)*4,z=wheel(u,shifts[x>=384?1:0]*2+4*b[x])
   const rut=smooth(1-z/65),ridge=smooth(1-abs(z-49)/31)
   const grain=((r()+r()-1)*42+22*d[x])*(1-.41*rut)
   const sand=166+10*a[x]+9*b[x]+6*c[x]+grain-rut*(23+7*c[x])+6*ridge
   out[i]=sand+7;out[i+1]=sand-5+2*b[x];out[i+2]=sand-23+4*b[x];out[i+3]=255
  }
 }
 // Rim, face and contact shadow on individual gravel chips, tiled through
 // the image boundary. Fewer loose chips on the compacted wheel tracks.
 for(let n=0;n<43800;n++){
  const x=floor(r()*w),y=floor(r()*h),rx=.7+r()**4*3.95,ry=.54+rx*(.28+.49*r())
  if(wheel(abs(x*4/3-512),0)<28&&r()<.64)continue
  const tone=r()*91-57,tilt=r()*.84-.42
  for(let j=-floor(ry);j<=ry+1;j++)for(let k=-floor(rx)-1;k<=rx+1;k++){
   const dx=(k-j*tilt)/rx,dy=j/ry
   if(dx*dx+(dy-.32)*(dy-.32)>1.38)continue
   const ink=dx*dx+dy*dy>1?-.38*max(0,dy)*74:tone-(dy+.46*dx)*41+6
   const i=((y+j+h)%h*w+(x+k+w)%w)*4
   out[i]+=ink;out[i+1]+=ink;out[i+2]+=ink
  }
 }
 return surface(w,h,out,'Road • packed gravel')
}

// Scatter the first and last few metres of loose chips over the old
// asphalt. Only gravel uses this hook. Reuse the existing colour texture
// and material so there is no extra draw call or overlapping surface.
const joined=new WeakSet()
export function gravelJoins(paved,loose){
 if(!paved?.map||!loose?.map||joined.has(loose))return
 joined.add(loose)
 const onCompile=loose.onBeforeCompile,key=loose.customProgramCacheKey()
 loose.customProgramCacheKey=()=>key+'|gravel-apron-v1'
 loose.onBeforeCompile=function(shader,renderer){
   onCompile.call(this,shader,renderer)
   shader.uniforms.oldAsphalt={value:paved.map}
   shader.vertexShader='attribute float bankDistance;varying float gravelDistance;\n'+
    shader.vertexShader.replace('#include <project_vertex>','gravelDistance=bankDistance;\n#include <project_vertex>')
   shader.fragmentShader='uniform sampler2D oldAsphalt;varying float gravelDistance;\n'+
    shader.fragmentShader.replace('#include <map_fragment>',`
      #include <map_fragment>
      float coverage=1.;
      vec2 along=dFdy(vMapUv),across=dFdx(vMapUv);
      if (gravelDistance<5.6) {
        vec3 chips=diffuseColor.rgb;
        vec3 worn=textureGrad(oldAsphalt,vMapUv,across,along).rgb;
        float x=abs(vMapUv.x-.5);
        float wheels=1.-smoothstep(.0,.055,min(abs(x-.152),abs(x-.306)));
        float scatter=clamp((chips.g-.225)*2.43,-.42,.41);
        float drift=.109*sin(vMapUv.x*26.+vMapUv.y*2.8)+.059*sin(vMapUv.x*64.-vMapUv.y*1.4);
        float irregular=scatter+drift-.14*wheels+.13*smoothstep(.38,.5,x);
        float amount=gravelDistance*.214+irregular*smoothstep(0.,.82,gravelDistance)*(1.-smoothstep(3.76,5.6,gravelDistance));
        coverage=smoothstep(.04,.97,amount);
        diffuseColor.rgb=mix(worn,chips,coverage);
      }
    `).replace('#include <roughnessmap_fragment>',`
      #include <roughnessmap_fragment>
      roughnessFactor=mix(.707,roughnessFactor,coverage);
    `)
 }
}
