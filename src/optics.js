import * as T from 'three'

// A single scene capture, one quarter-size highlight buffer and one finishing
// pass. Small screens and the power saving preset draw directly to the canvas.
const vert=`varying vec2 sampleUV;
 void main(){sampleUV=uv;gl_Position=vec4(position.xy,.0,1.);}`
const extract=`
 varying vec2 sampleUV;
 uniform vec2 pixel;
 uniform sampler2D picture;
 vec3 spec(vec2 p){
   vec3 v=texture2D(picture,p).rgb;
   float y=max(v.g,max(v.r,v.b));
   return min(vec3(2.1),v)*smoothstep(.34,1.38,y);
 }
 void main(){
  vec3 v=spec(sampleUV+pixel*vec2(-1.1,-1.1))+spec(sampleUV+pixel*vec2(1.1,-1.1))
        +spec(sampleUV+pixel*vec2(1.1,1.1))+spec(sampleUV+pixel*vec2(-1.1,1.1));
  gl_FragColor=vec4(v*.25,1.);
 }`
const finish=`
 varying vec2 sampleUV;
 uniform vec2 pixel;
 uniform sampler2D picture,bright,depths;
 uniform vec3 tint;
 uniform vec2 clip;
 uniform float gain,gloom,framing;
 vec3 sampleAt(vec2 p){return texture2D(picture,p).rgb;}
 float meters(vec2 p){
   float d=texture2D(depths,p).r;
   return clip.x*clip.y/(clip.y-(clip.y-clip.x)*d);
 }
 // Pair opposite taps to suppress false occlusion on a smooth inclined surface.
 float cavity(float z,vec2 axis){
    float da=z-meters(sampleUV+axis);
    float db=z-meters(sampleUV-axis);
    float r=.14+.014*z;
    float wa=1.-smoothstep(.55*r,r,abs(da));
    float wb=1.-smoothstep(.55*r,r,abs(db));
    float a=smoothstep(r*.027,r*.32,da)*wa;
    float b=smoothstep(r*.027,r*.32,db)*wb;
    float smoothSlope=1.-smoothstep(r*.01,r*.22,abs(da+db));
    return (a+b)*(1.-smoothSlope);
 }
 vec3 shoulder(vec3 x){
   float peak=max(x.r,max(x.g,x.b));
   float adjusted=peak<.64?peak:.64+.36*(1.-exp(-2.82*(peak-.64)));
   vec3 colored=x*adjusted/max(.0001,peak);
   return mix(colored,vec3(adjusted),.11*smoothstep(1.11,2.15,peak));
 }
 void main(){
    vec2 uv=sampleUV;
    vec3 a=sampleAt(uv);
    vec3 near=sampleAt(uv+vec2(pixel.x,0.))+sampleAt(uv-vec2(pixel.x,0.))
             +sampleAt(uv+vec2(0.,pixel.y))+sampleAt(uv-vec2(0.,pixel.y));
    vec3 c=a+clamp((a-near*.25)*.14,-a*.085,a*.09+.0045);
    float z=meters(uv);
    if(z<62.){
      vec2 rad=pixel*clamp(.088/(pixel.y*z),1.6,11.5);
      float contact=cavity(z,vec2(rad.x,0.))+cavity(z,vec2(0.,rad.y))
          +cavity(z,rad*vec2(.455,.455))+cavity(z,rad*vec2(-.455,.455));
      c*=1.-min(.31,contact*.091)*(1.-smoothstep(19.,62.,z));
    }
    vec3 glow=.44*textureLod(bright,uv,1.16).rgb+
      .36*textureLod(bright,uv,2.65).rgb+.2*textureLod(bright,uv,4.42).rgb;
    vec2 center=(uv-vec2(.5,.52));
    float shade=1.-framing*.23*pow(dot(center,center)*1.86,1.31);
    float lightness=dot(c,vec3(.2126,.7152,.0722));
    vec3 daylight=mix(vec3(.964,.999,1.046),tint,smoothstep(.03,.55,lightness));
    c*=mix(daylight,vec3(1.),gloom*.87);
    c*=gain*shade;
    c+=glow*vec3(1.,.964,.91)*(.16+.08*gloom);
    c=shoulder(c);
    // Film-like toe with lifted deep blacks. Keep dark paint and tyres distinct.
    c=pow(max(c,vec3(0.)),vec3(1.028))+.0017;
    float l=dot(c,vec3(.2126,.7152,.0722));
    c=mix(vec3(l),c,.966);
    gl_FragColor=vec4(c,1.);
    #include <colorspace_fragment>
    float noise=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.005837))));
    gl_FragColor.rgb+=(noise-.5)*.00374;
 }`

export function lens(renderer){
 const gl=renderer.getContext()
 if(!renderer.extensions.has('EXT_color_buffer_float'))return (scene,camera)=>renderer.render(scene,camera)
 const supported=gl.getInternalformatParameter(gl.RENDERBUFFER,gl.RGBA16F,gl.SAMPLES)
 const capture=new T.WebGLRenderTarget(1,1,{type:T.HalfFloatType,depthTexture:new T.DepthTexture(1,1,T.UnsignedIntType),samples:supported?.length?Math.min(supported[0],2):0})
 const light=new T.WebGLRenderTarget(1,1,{type:T.HalfFloatType,minFilter:T.LinearMipmapLinearFilter,generateMipmaps:true,depthBuffer:false})
 const sky=new T.Scene(),cam=new T.OrthographicCamera(-1,1,1,-1,0,2),size=new T.Vector2()
 const u={picture:{value:capture.texture},depths:{value:capture.depthTexture},bright:{value:light.texture},
    pixel:{value:new T.Vector2(1,1)},clip:{value:new T.Vector2(.08,2350)},tint:{value:new T.Vector3()},
    gain:{value:1},gloom:{value:0},framing:{value:1}}
 const make=fragmentShader=>new T.ShaderMaterial({vertexShader:vert,fragmentShader,uniforms:u,depthTest:false,depthWrite:false})
 const bloom=make(extract),film=make(finish)
 const quad=new T.Mesh(new T.PlaneGeometry(2,2),film);quad.frustumCulled=false;sky.add(quad)
 const tints=[[1.062,1.012,.968],[1.045,1.009,.966],[1.065,.995,.951],[1.067,1.025,.974]]
 return function(scene,camera,level,id,dark,view){
   if(level===0){renderer.render(scene,camera);return}
   renderer.getDrawingBufferSize(size)
   const {x:w,y:h}=size
   if(w!==capture.width||h!==capture.height){
      capture.setSize(w,h)
      light.setSize(Math.max(4,Math.ceil(w/4)),Math.max(4,Math.ceil(h/4)))
      u.pixel.value.set(1/w,1/h)
   }
   u.clip.value.set(camera.near,camera.far);u.tint.value.set(...tints[id])
   u.gain.value=[1.126,1.137,1.137,1.181][id]+dark*.076
   u.framing.value=view==='menu'||view==='garage'||view==='photo'?1.21:.91
   u.gloom.value=dark
   renderer.setRenderTarget(capture);renderer.render(scene,camera)
   quad.material=bloom;renderer.setRenderTarget(light);renderer.render(sky,cam)
   quad.material=film;renderer.setRenderTarget(null);renderer.render(sky,cam)
 }
}

