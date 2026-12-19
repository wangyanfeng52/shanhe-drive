// Shared, local-space PBR finishes for the five original player cars.
// All small surfaces use the same mipmapped tile. Model UVs, material batches,
// wheel pivots and the choice of body paint are left intact.
import * as T from 'three'

let detail
function surfaceDetail(){
  if(detail)return detail
  const size=128,bytes=new Uint8Array(size*size*4)
  let seed=47921
  const noise=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)>>>8)/16777216
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const p=4*(y*size+x)
    const over=((x>>3)+(y>>3))%4<2
    const thread=(over?x:y)%8
    const arc=Math.sin((thread+.5)*Math.PI/8)
    // Metallic grain, 2/2 carbon twill, sidewall stipple and lamp optics.
    bytes[p]=Math.floor(255*noise())
    bytes[p+1]=Math.min(255,(over?162:91)*arc+(thread%2?19:2)+noise()*12)
    bytes[p+2]=Math.min(255,noise()*135+48+21*Math.sin(y*Math.PI/2))
    const a=2*((x%16+.5)/16)-1,b=2*((y%16+.5)/16)-1
    bytes[p+3]=Math.max(0,254-126*(a*a+b*b))
  }
  detail=new T.DataTexture(bytes,size,size,T.RGBAFormat)
  detail.wrapS=detail.wrapT=T.RepeatWrapping
  detail.magFilter=T.LinearFilter
  detail.minFilter=T.LinearMipmapLinearFilter
  detail.generateMipmaps=true
  detail.needsUpdate=true
  detail.name='饰面微纹理'
  return detail
}

const kind={paint:1,glass:2,carbon:3,rubber:4,alloy:5,led:6,ruby:7,brushed:8}
const shading=`
  // N and V are in view space. The reflection's elevation, unlike a painted
  // stripe, follows the eye as the car pitches or turns around a switchback.
  vec3 shView=normalize(vViewPosition);
  float shFacing=clamp(dot(normal,shView),0.0,1.0);
  float shEdge=1.0-shFacing;
  float shFresnel=shEdge*shEdge*shEdge;
  vec3 shWorldN=inverseTransformDirection(normal,viewMatrix);
  vec3 shR=inverseTransformDirection(reflect(-shView,normal),viewMatrix);
  float shElevation=shR.y;
  float shSky=smoothstep(-0.19,0.20,shElevation);
  vec2 shPlane=vec2(shLocal.x+shLocal.z*.72,shLocal.y+.39*shLocal.z-.21*shLocal.x);
  float shHeight=shLocal.y/shScale.y;
  float shVariation=0.0;
  if(shModel==1){
    // Let the clear outer layer remain optically smooth. A softer metallic
    // basecoat underneath it changes density with the angle of observation.
    float flake=texture2D(shTexture,shPlane*1.95).r-.50;
    float shoulder=smoothstep(.04,.51,shWorldN.y);
    float low=smoothstep(.046,.57,shHeight);
    float hue=max(diffuse.r,max(diffuse.g,diffuse.b));
    float pearl=1.0-smoothstep(.41,.85,hue);
    shVariation=flake*.062;
    roughnessFactor=clamp(roughnessFactor-shVariation*.83,.125,.34);
    metalnessFactor=clamp(metalnessFactor+.07*pearl-.16*smoothstep(.77,1.0,hue),.28,.74);
    diffuseColor.rgb*=vec3(.63,.64,.66)+.21*low+.28*shoulder+.13*shSky+shVariation;
    diffuseColor.rgb*=1.0-.22*shFresnel;
    // A short occlusion falloff where the wheel arch folds under the panel.
    float az=min(abs(shLocal.z-shScale.z),abs(shLocal.z-shScale.w));
    float arch=length(vec2(az,max(0.,shLocal.y-shScale.x)))-shScale.x;
    diffuseColor.rgb*=1.0-.19*(1.0-smoothstep(.018,.11,arch))*smoothstep(.67,.95,abs(shLocal.x));
  }else if(shModel==2){
    float band=smoothstep(.895,.99,shHeight);
    diffuseColor.rgb*=mix(vec3(.46,.55,.63),vec3(1.02,1.25,1.41),shSky)*(1.0-.37*band);
    diffuseColor.a=mix(diffuseColor.a,1.,min(1.,.72*shFresnel+.38*band));
  }else if(shModel==3){
    vec2 fibre=vec2(shPlane.x+shPlane.y,shPlane.y-shPlane.x);
    float weave=texture2D(shTexture,fibre*5.7).g-.34;
    roughnessFactor=clamp(roughnessFactor-.10*weave,.14,.41);
    diffuseColor.rgb*=.86+.72*weave;
  }else if(shModel==4){
    // Axial tire marks stay fixed to the spinning tire. Mip filtering and an
    // angular derivative fade keep the small grooves stable in chase view.
    float radius=length(shLocal.yz)/shScale.x;
    float phase=atan(shLocal.z,shLocal.y);
    float a=phase*15.0+shLocal.x*20.0;
    float tread=.5+.5*cos(6.0*a);
    float grit=texture2D(shTexture,vec2(phase*2.546479,shLocal.x*6.)).b-.48;
    float sidewall=1.0-smoothstep(.88,.952,radius);
    float groove=smoothstep(.90,.996,tread)*(1.0-smoothstep(.16,.55,fwidth(a)));
    float letters=smoothstep(.78,.80,radius)*(1.0-smoothstep(.865,.89,radius));
    float rib=.5+.5*cos(phase*52.+1.2);
    float ridge=1.-smoothstep(.002,.011,abs(radius-.86));
    diffuseColor.rgb*=.75+.16*grit+.26*sidewall+.26*letters*rib+.52*ridge-.42*groove*(1.-sidewall);
    roughnessFactor=mix(.68,.51,sidewall)+grit*.08;
  }else if(shModel==5){
    float r=length(shLocal.yz)/shScale.x;
    float rotor=1.0-smoothstep(.535,.67,r);
    float edge=smoothstep(.65,.74,r);
    float score=cos(103.*r)*(.5+.5*cos(21.*r))*(1.-smoothstep(.02,.06,fwidth(r)));
    diffuseColor.rgb*=.90+.14*shSky+.15*edge+rotor*score*.09;
    roughnessFactor=clamp(roughnessFactor+rotor*.04*score-.055*edge,.11,.4);
  }else if(shModel==6||shModel==7){
    float prism=texture2D(shTexture,vec2(shLocal.x+.38*shLocal.z,shLocal.y)*9.4).a;
    float core=smoothstep(.24,.94,shFacing);
    float optic=.62+.58*prism;
    diffuseColor.rgb*=optic*(.40+.65*core);
    if(shModel==6){
      totalEmissiveRadiance*=optic*(.51+.78*core);
      totalEmissiveRadiance.gb*=vec2(.61,.74)+vec2(2.2,1.7)*core*core;
    }
  }else if(shModel==8){
    float grain=texture2D(shTexture,vec2(shPlane.x*.42,shPlane.y*3.1)).b-.50;
    roughnessFactor+=.08*grain;
    diffuseColor.rgb*=1.0+grain*.14;
  }
`
const topcoat=`
  if(shModel==1){
    // Angle-dependent pearl pigments under the gloss coat. Reflected light
    // carries the current lighting and naturally subsides inside a tunnel.
    float shLevel=smoothstep(-.38,.31,shElevation);
    vec3 shBody=totalDiffuse+totalSpecular;
    vec3 shPearl=mix(vec3(.67,.72,.81),vec3(1.),shLevel);
    outgoingLight*=.92+.10*shLevel;
    outgoingLight+=shBody*(.19*shLevel+.085*shFresnel+shVariation)*shPearl;
  }else if(shModel==2){
    float shBlue=smoothstep(.75,.99,shHeight);
    outgoingLight*=mix(vec3(.72,.84,.99),vec3(1.),shSky);
    outgoingLight+=totalSpecular*(.15+.48*shFresnel);
    outgoingLight*=1.-.18*shBlue;
  }else if(shModel==5||shModel==8){
    outgoingLight+=totalSpecular*(.14+.34*shSky);
  }
`



// Atlas and Regent have a single fused mesh for front, rear and side glass,
// sunroof and lamp covers. Recover the warped coordinates of the backlight
// from the 19-point transverse rows made by glassface() in luxury.py.
// Keep a sentinel outside the pane so the heater never leaks onto other glass.
function rearPane(geometry,isSUV){
  const p=geometry.attributes.position,centers=[]
  for(let i=9;i<p.count-9;i++){
    if(Math.abs(p.getX(i))>.0001||p.getZ(i)<(isSUV?1.9:1.02)||p.getY(i)<1)continue
    if(p.getX(i-9)*p.getX(i+9)<-.25)centers.push(i)
  }
  const uv=new Float32Array(p.count*2).fill(-3)
  centers.sort((a,b)=>p.getY(a)-p.getY(b))
  if(centers.length>1){
    const z0=p.getZ(centers[0]),z1=p.getZ(centers[centers.length-1])
    for(const i of centers)for(let k=-9;k<=9;k++){
      uv[2*(i+k)]=k/9
      uv[2*(i+k)+1]=(p.getZ(i)-z0)/(z1-z0)
    }
  }
  geometry.setAttribute('shPane',new T.BufferAttribute(uv,2))
}
const cabinOptics=`
  if(shUV.y>-.01){
    float suv=step(1.70,shScale.y);
    float u=shUV.x,v=shUV.y;
    float vh=mix(.95,.65,suv);
    float inset=min((1.-abs(u))*.72,min(v,1.-v)*vh);
    // A thin baked enamel edge, followed by a progressively finer dot matrix.
    vec2 stamp=shUV*vec2(69.,vh*100.);
    float screenFade=1.-smoothstep(.41,1.10,max(fwidth(stamp.x),fwidth(stamp.y)));
    float size=.47*(1.-smoothstep(.015,.049,inset));
    float points=1.-smoothstep(size-.12,size+.12,length(fract(stamp)-.5));
    float edgeFade=(1.-smoothstep(.007,.022,inset))*.64;
    edgeFade+=.39*mix(.40*size,points,screenFade)*(1.-smoothstep(.032,.048,inset));
    // Trace the eye ray to a second plane behind the glass. Seats move with
    // parallax and fade at oblique angles, unlike a decal on the glass.
    vec3 ray=normalize(shEye);
    float depth=max(0.,shLocal.z-mix(1.30,1.565,suv));
    vec2 q=shLocal.xy-depth*ray.xy/max(.22,ray.z);
    q.y-=mix(1.048,1.237,suv);
    float yHead=q.y+.011*cos(q.x*8.);
    vec2 h=abs(vec2(abs(q.x)-.375,yHead))-vec2(.091,.051);
    float headDist=length(max(h,vec2(0.)))+min(0.,max(h.x,h.y))-.057;
    float head=1.-smoothstep(-.009,.016,headDist);
    float post=(1.-smoothstep(.002,.008,abs(abs(abs(q.x)-.375)-.069)))*(1.-smoothstep(-.109,-.088,yHead));
    float shoulderTop=-.124+.010*cos((abs(q.x)-.375)*9.3);
    float shoulder=1.-smoothstep(shoulderTop-.013,shoulderTop+.016,yHead);
    float seat=max(max(head,shoulder*.83),post*.91);
    float visibility=smoothstep(.23,.72,ray.z)*smoothstep(.009,.052,inset);
    float cabinGlow=.55+.45*shSky;
    vec3 interior=vec3(.013,.021,.029)*cabinGlow*(.59+.41*v);
    outgoingLight+=interior*visibility;
    outgoingLight*=1.-.58*seat*visibility;
    outgoingLight+=vec3(.006,.007,.008)*visibility*head*smoothstep(.013,.122,yHead);
    // A copper busbar at either end and ten heated traces across the pane.
    float wireY=(v-.127)*12.8;
    float delta=abs(fract(wireY+.5)-.5);
    float aa=max(.02,fwidth(wireY));
    float heater=(1.-smoothstep(.009,.017+.64*aa,delta))*min(1.,.036/aa);
    heater*=smoothstep(.108,.12,v)*(1.-smoothstep(.85,.874,v))*(1.-smoothstep(.924,.94,abs(u)));
    float bus=(1.-smoothstep(.927,.946,abs(u)))*smoothstep(.909,.925,abs(u))*smoothstep(.085,.117,v)*(1.-smoothstep(.863,.885,v));
    outgoingLight=mix(outgoingLight,vec3(.151,.103,.078)*cabinGlow,.48*heater+.30*bus);
    outgoingLight*=1.-edgeFade;
  }
`

function microSurface(m,type,profile){
  const isPane=/polarising glass/.test(m.name)
  const prev=m.onBeforeCompile
  const prevKey=m.customProgramCacheKey()
  m.onBeforeCompile=function(shader,renderer){
    prev.call(this,shader,renderer)
    shader.uniforms.shScale={value:profile}
    if(isPane){
      shader.vertexShader='attribute vec2 shPane;varying vec2 shUV;varying vec3 shEye;\n'+shader.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\nshUV=shPane;shEye=(vec4(-mvPosition.xyz,0.)*modelViewMatrix).xyz;')
      shader.fragmentShader='varying vec2 shUV;varying vec3 shEye;\n'+shader.fragmentShader
    }
    shader.uniforms.shTexture={value:surfaceDetail()}
    shader.uniforms.shModel={value:type}
    shader.vertexShader='varying vec3 shLocal;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n shLocal=position;')
    shader.fragmentShader='varying vec3 shLocal;uniform vec4 shScale;uniform int shModel;uniform sampler2D shTexture;\n'+shader.fragmentShader
      .replace('#include <emissivemap_fragment>','#include <emissivemap_fragment>\n'+shading)
      .replace('#include <opaque_fragment>',topcoat+(isPane?cabinOptics:'')+'\n#include <opaque_fragment>')
  }
  // shModel is a uniform, not a preprocessor switch. Car changes do not
  // create a distinct shader for every wheel, every color or every model.
  m.customProgramCacheKey=()=>prevKey+':shanhe-finish-1'+(isPane?':heated':'')
}
function physical(m){
  if(m.isMeshPhysicalMaterial)return m
  const coating=new T.MeshPhysicalMaterial()
  T.MeshStandardMaterial.prototype.copy.call(coating,m)
  coating.defines={STANDARD:'',PHYSICAL:''}
  return coating
}

function prepare(m,wheel,profile){
  const name=m.name
  let type=0,reflection=0
  if(/^Paint/.test(name)){
    m=physical(m)
    m.roughness=.211;m.metalness=.52
    m.ior=1.56;m.specularIntensity=1
    m.clearcoat=.94;m.clearcoatRoughness=.093
    reflection=.60;type=kind.paint
  }else if(/windshield|polarising glass|window glass/i.test(name)){
    m=physical(m)
    m.color.setHex(0x101d29)
    m.metalness=.39;m.roughness=.095;m.clearcoat=.66;m.clearcoatRoughness=.084
    m.ior=1.51;m.specularIntensity=1
    if(m.transparent){m.opacity=.767;m.depthWrite=false}
    reflection=.86;type=kind.glass
  }else if(/^Brake/.test(name)){
    m.color.setHex(0xb90813);m.roughness=.141;m.metalness=.3
    type=kind.led
  }else if(/rubber/i.test(name)){
    m.color.setHex(0x232326);m.roughness=.66;m.metalness=.012
    type=kind.rubber
  }else if(/polished|platinum aluminum|mirror glass|pale gold|trim · brass|gt alloy/i.test(name)){
    m.metalness=.88;m.roughness=/mirror/i.test(name)?.069:.155
    reflection=wheel?.17:.37;type=wheel?kind.alloy:kind.brushed
  }else if(/brushed|gt forged/i.test(name)){
    if(wheel){
      m.color.setHex(/graphite|forged/i.test(name)?0x878d95:0xb5bcc0)
      m.metalness=.78;m.roughness=.235
      reflection=.16;type=kind.alloy
    }else{
      m.roughness=.26;m.metalness=.74
      type=kind.brushed
    }
  }else if(/graphite · cladding|ceramic black|trim · obsidian|gt obsidian|forged carbon/i.test(name)){
    m.roughness=wheel?.24:/cladding/.test(name)?.38:.245
    m.metalness=wheel?.60:/cladding/.test(name)?.23:.48
    if(wheel){m.color.setHex(0x343840);type=kind.alloy}
    else type=kind.carbon
  }else if(/ruby|gt ruby/i.test(name)){
    m.roughness=.16;m.metalness=.31
    type=kind.ruby
  }else if(/intake recess|recess · shadow|gt recess/i.test(name)){
    m.color.setHex(0x040608);m.roughness=.74;m.metalness=.03
  }else if(/matrix · phosphor|pearl light/i.test(name)){
    m.roughness=.14
    m.emissive.setHex(0xdbf3ff);m.emissiveIntensity=.77
  }
  m.userData.dynamicGloss=reflection
  if(type)microSurface(m,type,profile)
  return m
}

export function finishCar(root,config){
  const pivots=[]
  root.traverse(node=>{if(/^Wheel[FR][LR]$/.test(node.name))pivots.push(node.position)})
  const profile=new T.Vector4(config.radius,config.height,
    pivots.find(p=>p.z<0)?.z??-1.395,pivots.find(p=>p.z>0)?.z??1.397)
  const brakes=new Set(),paints=new Set(),body=new Map(),wheels=new Map(),emitters=[]
  root.traverse(node=>{
    if(!node.isMesh)return
    if(/^(Brake|Matrix · phosphor|Pearl light|GT head)/.test(node.material.name))emitters.push(node)
    if(!node.material?.isMeshStandardMaterial)return
    const source=node.material
    if(/polarising glass/.test(source.name))rearPane(node.geometry,config.id==='atlas')
    const moving=/^Wheel[FR][LR]$/.test(node.parent?.name)||node.parent?.name==='GT rim'
    const cache=moving?wheels:body
    if(!cache.has(source))cache.set(source,prepare(moving?source.clone():source,moving,profile))
    const m=node.material=cache.get(source)
    if(/^Paint/.test(m.name))paints.add(m)
    if(/^Brake/.test(m.name))brakes.add(m)
    if(m.userData.dynamicGloss>0)node.receiveShadow=true
  })
  const glow=lensGlow(emitters)
  function illuminate(on){
    if(glow)glow.value=on?1:0
    for(const m of brakes){
      const central=/center/i.test(m.name)
      const trace=/guide/i.test(m.name)
      m.emissiveIntensity=on?(central?3.38:2.83):(central?.07:trace?1.36:.72)
      m.emissive.setHex(on?0xff3a26:trace?0xff4632:0xff140c)
    }
  }
  illuminate(false)
  return {paints,brakes,illuminate,pivots}
}

// Local occlusion is strongest directly beneath each contact patch. This is
// separate from the moving cast shadow supplied by the directional light.
export function contactShadow(config,pivots){
  const w=config.width*1.42,h=config.length*1.255
  const c=document.createElement('canvas');c.width=192;c.height=384
  const g=c.getContext('2d')
  const ellipse=(x,z,rx,rz,a,b)=>{
    g.save()
    g.translate((.5+x/w)*c.width,(.5+z/h)*c.height)
    g.scale(rx*c.width/w,rz*c.height/h)
    const shade=g.createRadialGradient(0,0,0,0,0,1)
    shade.addColorStop(0,'rgba(3,5,9,'+a+')')
    shade.addColorStop(.53,'rgba(4,5,7,'+b+')')
    shade.addColorStop(1,'rgba(4,6,8,0)')
    g.fillStyle=shade
    g.fillRect(-1,-1,2,2)
    g.restore()
  }
  // A continuous underbody shadow joins all four tire contact zones.
  g.save()
  g.fillStyle='rgba(2,3,7,.72)'
  g.filter='blur(13px)'
  g.fillRect(31,49,130,286)
  g.filter='blur(6px)'
  g.fillRect(37,53,118,278)
  g.restore()
  const axle=pivots.length?pivots:[{x:.85,z:1.4},{x:-.85,z:1.4},{x:.85,z:-1.4},{x:-.85,z:-1.4}]
  const half=config.length*.5
  ellipse(0,0,config.width*.676,half*1.22,.85,.65)
  for(const z of [-1,1])ellipse(0,z*half*.51,config.width*.599,half*.635,.82,.64)
  for(const p of axle){
    ellipse(p.x,p.z,.425,.591,.93,.68)
    ellipse(p.x,p.z,.282,.339,.98,.89)
  }
  const mesh=new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({
    map:new T.CanvasTexture(c),transparent:true,depthWrite:false,opacity:.96,
    polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-2
  }))
  mesh.position.y=.014
  mesh.rotation.x=-Math.PI/2
  mesh.name='贴地阴影'
  return mesh
}

// Optical scatter is confined to the emitting lens. Quantize the existing lamp
// vertices into tiny clusters, then render them in one depth-tested pass.
// No screen-sized bloom target, cloned light geometry or per-frame allocations.
function lensGlow(lamps){
  const sites=new Map()
  for(const o of lamps){
    const rear=o.material.name.startsWith('Brake')
    const v=o.geometry.attributes.position
    for(let i=0;i<v.count;i++){
      const x=v.getX(i),y=v.getY(i),z=v.getZ(i)
      if((rear&&z<.80)||(!rear&&z> -1.30))continue
      const key=[Math.round(x*21),Math.round(y*21),Math.sign(z)].join(',')
      const existing=sites.get(key)
      if(!existing||Math.abs(z)>Math.abs(existing[2]))sites.set(key,[x,y,z+Math.sign(z)*.006])
    }
  }
  if(!sites.size)return
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute(Array.from(sites.values()).flat(),3))
  const material=new T.ShaderMaterial({
    uniforms:{shFrame:{value:720},shBrake:{value:0}},
    transparent:true,depthWrite:false,depthTest:true,blending:T.AdditiveBlending,
    vertexShader:`
      uniform float shFrame,shBrake;
      varying vec4 shLight;
      void main(){
        float side=sign(position.z);
        float rear=step(.5,side);
        vec4 viewPoint=modelViewMatrix*vec4(position,1.);
        vec3 axis=normalize(mat3(modelViewMatrix)*vec3(0.,.2*(1.-rear),side));
        float facing=smoothstep(.05,.89,dot(axis,normalize(-viewPoint.xyz)));
        float pedal=shBrake*rear;
        float diameter=mix(.121,.153,rear)+.094*pedal;
        float pixels=diameter*.5*shFrame*projectionMatrix[1][1]/max(.21,-viewPoint.z);
        gl_Position=projectionMatrix*viewPoint;
        gl_PointSize=clamp(pixels,1.,76.);
        vec3 lit=mix(vec3(.58,.81,1.),vec3(1.,.064,.03),rear);
        float energy=(mix(.093,.097,rear)+pedal*.111)*facing;
        shLight=vec4(lit,energy*smoothstep(1.,3.,pixels));
      }
    `,
    fragmentShader:`
      varying vec4 shLight;
      void main(){
        vec2 p=gl_PointCoord*2.-1.;
        float falloff=max(0.,1.-dot(p,p));
        gl_FragColor=vec4(shLight.rgb,shLight.a*pow(falloff,4.2));
      }
    `
  })
  const halo=new T.Points(geometry,material)
  const viewport=new T.Vector4()
  halo.name='车灯辉光';halo.renderOrder=3
  halo.onBeforeRender=renderer=>{
    renderer.getCurrentViewport(viewport)
    material.uniforms.shFrame.value=viewport.w
  }
  lamps[0].parent.add(halo)
  return material.uniforms.shBrake
}
