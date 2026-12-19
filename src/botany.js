// The four rows are fir, camphor, maple and golden broadleaf.
// Crown sprays are baked from blender/botany.py. Far trees use the same
// branching skeletons, captured from four bearings by qa/botany-bake.mjs.
import * as T from 'three'
import spraysURL from '../assets/tree-crowns.webp'
import forestURL from '../assets/tree-forest.webp'
import {rng} from './road.js'
const {sin,cos,PI,sqrt,min,max}=Math
const tau=2*PI, V=T.Vector3
const end=(p,a,d,h)=>new V(p.x+cos(a)*d,p.y+h,p.z+sin(a)*d)
const mix=(a,b,t)=>a+t*(b-a)
const whitePixel=4.5/2048
const opticalCenter=.52, tileWidth=1.12
// Attachment coordinates measured on the 16 original Blender sprays.
// Every twig starts at the same anchor as its generated branch.
const roots=[null,
 [[.5509,.0105],[.4656,.0662],[.4682,.0428],[.5467,.0125]],
 [[.46,.0373],[.5465,.0596],[.417,.0117],[.5195,.0128]],
 [[.3901,.0127],[.5043,.0119],[.4854,.0543],[.5265,.0115]]
]
let bark
function grainTexture(){
 if(bark)return bark
 const r=rng(571114),W=128,H=256,buf=new Uint8Array(W*H)
 function noise(w,h){
   const f=Float32Array.from({length:w*h},()=>r())
   const n=(x,y)=>f[(x%w)+(y%h)*w]
   return (x,y)=>{
     x=x*w/W+w;y=y*h/H+h
     const a=Math.floor(x),b=Math.floor(y)
     return mix(mix(n(a,b),n(a+1,b),x-a),mix(n(a,b+1),n(a+1,b+1),x-a),y-b)
   }
 }
 const seep=noise(7,8),grain=noise(28,8),cut=noise(62,12),pool=noise(17,26)
 for(let j=0;j<H;j++)for(let i=0;i<W;i++){
   const x=i+seep(i,j)*7+.82*pool(i,j)
   const shade=grain(x,j)*.27+seep(i,j)*.13+pool(x,j)*.21+cut(x,j)*.33+.09*r()
   buf[i+j*W]=min(255,Math.round((.158+shade*.86-(cut(x,j)<.224?.16:0))*255))
 }
 bark=new T.DataTexture(buf,W,H,T.RedFormat)
 bark.minFilter=T.LinearMipmapLinearFilter
 bark.magFilter=T.LinearFilter
 bark.wrapS=bark.wrapT=T.RepeatWrapping
 bark.generateMipmaps=true;bark.needsUpdate=true
 return bark
}
function template(k,near){
 const rnd=rng(122711+k*8139),range=(a,b)=>mix(a,b,rnd())
 const p=[],uv=[],rgb=[],spread=[],grain=[],indices=[]
 function vertex(q,c,u=whitePixel,v=whitePixel,dx=0,dy=0,g=0,t=0){
   p.push(q.x,q.y,q.z);rgb.push(c.r,c.g,c.b);uv.push(u,v);spread.push(dx,dy);grain.push(g,t)
 }
 function strip(path,rad,sides,shade=1){
   const start=p.length/3,wood=new T.Color([0x554b40,0x665a48,0x5e4b40,0x73614c][k])
   const dir=new V().subVectors(path.at(-1),path[0]).normalize()
   const axis=dir.clone().cross(Math.abs(dir.z)<.91?new V(0,0,1):new V(1,0,0)).normalize()
   const axis2=dir.clone().cross(axis),rib=Array.from({length:sides},()=>range(.81,1.12))
   const grainOffset=path[0].y*3.712
   for(let i=0;i<path.length;i++){
     for(let j=0;j<=sides;j++){
       const a=j*tau/sides,d=rad[i]*rib[j%sides]
       const q=path[i].clone().addScaledVector(axis,d*cos(a)).addScaledVector(axis2,d*sin(a))
       const ch=shade*(.58+.265*cos(a+.7)+.11*rib[j%sides])*(.49+.51*min(1,max(0,path[i].y)*7))
       vertex(q,wood.clone().multiplyScalar(ch),whitePixel,whitePixel,0,0,j/sides+grainOffset,1.95*path[i].y)
       if(i&&j<sides){
         const x=start+i*(sides+1)+j,y=x+1
         indices.push(x-sides-1,y-sides-1,x,x,y-sides-1,y)
       }
     }
   }
 }
 // A spray is mounted on its own terminal twig. In camera motion the
 // stems remain solid in world space while the leaf masses show parallax.
 function spray(q,w,h,angle,shade,col=Math.floor(4*rnd()),far=false,row=k){
   const base=p.length/3,c=shade?.isColor?shade:new T.Color(shade,shade,shade)
   const flip=rnd()<.5&&!far
   const pad=far?.0125:.024
   const pivot=row===0||far?[.5,.5]:roots[row][col]
   for(const [x,y] of [[0,0],[1,0],[1,1],[0,1]]){
     const a=(x-(flip?1-pivot[0]:pivot[0]))*w,b=(y-pivot[1])*h
     const u=col+mix(pad,1-pad,flip?1-x:x),v=3-row+mix(pad,1-pad,y)
     vertex(q,c,u/4,v/4,a*cos(angle)-b*sin(angle),a*sin(angle)+b*cos(angle))
   }
   indices.push(base,base+1,base+2,base,base+2,base+3)
 }
 function skeleton(){
   const conifer=k===0
   const lean=conifer?.012:(k===2?.034:.026)
   const point=y=>new V(lean*sin(y*9.71)*sqrt(max(0,y)),y,lean*sin(y*7.9)*sqrt(max(0,y)))
   const trunk=conifer?[-.061,.008,.054,.182,.335,.523,.72,.867,.992]:[-.064,.008,.055,.163,.276,.408,.526,.624,.729,.812]
   const radius=conifer?[.024,.025,.022,.016,.012,.009,.005,.003,.0009]:[.031,.027,.019,.0157,.014,.011,.008,.007,.004,.0016]
   strip(trunk.map(point),radius,7,1.12)
   for(let i=0;i<5;i++){
     const a=i*tau/5+range(-.27,.28)
     strip([point(.065),end(point(.01),a,.025,0),end(point(-.022),a,.062,0)],[.008,.01,.002],4,.95)
   }
   if(conifer){
     let phase=.18
     for(let layer=0;layer<11;layer++){
       const t=layer/10,height=.182+.744*t
       const r=.232*(1-.942*t)**.775*range(.883,1.094)
       phase+=range(.7,1.67)
       const count=layer<6?5:4
       for(let i=0;i<count;i++){
         const a=phase+(i+rnd()*.48)*tau/count
         const y=height+range(-.026,.037),q=point(y)
         const d=r*range(.765,1.153)
         const tip=end(q,a,d*1.042,range(-.043,.028)+.018*t)
         const midpoint=end(q,a+.085,d*.63,(tip.y-y)*.79-.013)
         if(layer<6)strip([q,midpoint,tip],[.0052*(1-.55*t),.0029,.0007],3,.86)
         const shade=(.64+.55*t)*range(.87,1.24)
         const width=d*range(1.30,1.74)+.039,high=min(.174,.047+.45*width)*range(.88,1.11)
         spray(tip,width,high,range(-.23,.23),shade,Math.floor(3*rnd()))
       }
       spray(point(height+.03),r*1.79,.138,range(-.12,.12),.61+.21*t)
     }
     spray(point(.951),.071,.145,-.023,1.17,3)
     // Younger branches are fuller around the shaded lower crown.
     for(let i=0;i<9;i++){
       const q=end(point(.157+i*.051),i*2.41,.126,.018)
       spray(q,.243,.148,range(-.219,.17),range(.51,.912),Math.floor(3*rnd()))
     }
     return
   }
   const maple=k===2,gold=k===3
   let phase=rnd()*tau
   const crown=(q,w,h,shade,rot=range(-.285,.285))=>{
     spray(q,w,h,rot,shade)
   }
   const limbs=gold?9:8
   for(let j=0;j<limbs;j++){
     const f=j/(limbs-1),a=phase+j*2.4+range(-.217,.217)
     const h=(maple?.197:gold?.211:.188)+f*(maple?.39:.388)+range(-.019,.017)
     const target=(gold?.242:maple?.309:.288)*(1-.57*f*f)*range(.82,1.12)
     const up=(gold?.219:maple?.167:.182)*(1-.21*f)*range(.71,1.26)
     const root=point(h),elbow=end(root,a+.14,target*.37,up*.57)
     const tip=end(root,a,target*.762,up*.85)
     strip([root,elbow,tip],[.0098-.005*f,.0068-.004*f,.0038-.002*f],5,1.06)
     const light=(.62+.53*f)*range(.84,1.18)
     const w=range(.231,.335)*(gold?.817:1)
     const high=range(.161,.245)*(maple?.819:gold?1.034:1)
     for(let u=0;u<3;u++){
       const angle=a+(u-1)*1.136+range(-.29,.29)
       const attach=u===1?tip:elbow
       const twig=end(attach,angle,range(.056,.104),range(.011,.063)+(u===1?.012:.051))
       strip([attach,twig],[.0049,.0015],3,.738)
       const size=range(.821,1.164)
       crown(twig,w*size,high*size,light*range(.883,1.12))
     }
     crown(tip,w*.86,high*.91,light*.76)
   }
   for(let i=0;i<5;i++){
     const a=i*2.4
     const q=end(point(.712-rnd()*.071),a,.079,rnd()*.041)
     crown(q,.253,.248,range(.87,1.24))
     strip([point(.602),q],[.0059,.0017],3,.913)
   }
   crown(point(.779),.241,.233,1.221,.06)
 }
 if(near){
   skeleton()
   // Small ferns, bracken and leaf litter interrupt the straight line at
   // the ground. Most of the spray lies underground on a level surface.
   for(let i=0;i<4;i++){
     const a=i*2.38+range(-.28,.28),l=i%2
     const q=end(new V(),a,range(.024,.099),range(-.071,-.048))
     const c=k===3?new T.Color(.38,.331,.22):k===2?new T.Color(.45,.371,.21):new T.Color(.484,.517,.443)
     c.multiplyScalar(range(.72,1.29))
     spray(q,range(.131,.224),range(.094,.125)+.027*l,range(-.294,.273),c,Math.floor(rnd()*4),false,k>=2?3:1)
   }
 }
 else spray(new V(0,opticalCenter,0),tileWidth*.975,tileWidth*.975,0,1,0,true)
 const g=new T.BufferGeometry()
 for(const [name,arr,size] of [['position',p,3],['color',rgb,3],['uv',uv,2],['bough',spread,2]])
   g.setAttribute(name,new T.Float32BufferAttribute(arr,size))
 if(near)g.setAttribute('grain',new T.Float32BufferAttribute(grain,2))
 g.setIndex(indices)
 // The projected sprays extend beyond their anchor positions.
 g.boundingSphere=new T.Sphere(new V(0,.505,0),.836)
 return g
}

function decorate(material,near,depth){
 material.customProgramCacheKey=()=>('grove-'+(near?'close':'forest')+(depth?'-depth':''))
 material.onBeforeCompile=s=>{
   const stretch=near?`
     float patchSeed=fract(dot(instanceMatrix[3].xz,vec2(.1783,.2949))+2.34*instanceMatrix[0].x);
     float shape=fract(dot(position.xz,vec2(3.19,-2.53))+position.y*2.3+patchSeed);
     if(position.y<-.037 && dot(bough,bough)>0.){
       world.y-=instanceMatrix[1].y*(.006+.075*shape*shape);
       dx*=.846+.257*patchSeed;
     }else{
       dx*=.936+.158*shape;
     }
   `:`
     float h=fract(instanceMatrix[3].x*.14327+instanceMatrix[3].z*.25777+instanceMatrix[0].z*.13);
     vMapUv.x+=.25*floor(4.*h);
     if(fract(h*8.11)<.46)dx=-dx;
     float lengthY=bough.y+.52;
     dx=dx*(.962+.188*fract(h*34.77))+(fract(h*5.111)-.5)*.081*lengthY*sx;
   `
   const sunlight=near&&!depth?`
     vec3 delta=world.xyz-instanceMatrix[3].xyz;
     float lit=clamp(dot(delta.xz,vec2(-.533,.846))/max(.01,sx),-.38,.38);
     vColor.rgb*=.958+.772*lit;
   `:''
   const clouds=depth||!forestURL?'':`
     vec2 rootCoord=instanceMatrix[3].xz;
     float sunPatches=.48*sin(rootCoord.x*.033+rootCoord.y*.026)+.37*cos(rootCoord.y*.047-rootCoord.x*.035)+.14*sin(rootCoord.x*.102+rootCoord.y*.064);
     float windfall=sin(rootCoord.x*.58-rootCoord.y*.33)*.50+cos(rootCoord.y*.162+rootCoord.x*.352)*.50;
     float height=clamp(position.y+bough.y,0.,1.);
     vec3 skyFill=mix(vec3(.69,.754,.871),vec3(1.185,1.13,1.038),smoothstep(-.88,.21,sunPatches));
     vColor.rgb*=skyFill*(.83+.23*height+.132*windfall);
   `
   s.vertexShader='attribute vec2 bough;\n'+s.vertexShader.replace('#include <project_vertex>',`
     vec4 world=modelMatrix*instanceMatrix*vec4(transformed,1.);
     float sx=length(instanceMatrix[0].xyz);
     float dx=bough.x*sx;
     ${stretch}
     ${sunlight}
     ${clouds}
     vec2 pov=isOrthographic?vec2(viewMatrix[0].z,viewMatrix[2].z):cameraPosition.xz-instanceMatrix[3].xz;
     vec2 right=vec2(pov.y,-pov.x)*inversesqrt(max(.00001,dot(pov,pov)));
     world.xz+=right*dx;
     world.y+=bough.y*instanceMatrix[1].y;
     vec4 mvPosition=viewMatrix*world;
     gl_Position=projectionMatrix*mvPosition;
   `)
   if(near&&!depth){
     s.uniforms.grainMap={value:grainTexture()}
     s.vertexShader='attribute vec2 grain;varying vec2 timber;\n'+s.vertexShader.replace('#include <uv_vertex>','#include <uv_vertex>\ntimber=grain;')
     s.fragmentShader='uniform sampler2D grainMap;varying vec2 timber;\n'+s.fragmentShader.replace('#include <color_fragment>',`
       #include <color_fragment>
       if(vMapUv.x<.004)diffuseColor.rgb*=.173+texture2D(grainMap,timber).r*1.47;
     `)
   }
   // Keep the RGB of tiny leaves when mipmapped against clear pixels.
   // The alpha cutout is also used by the actual sun shadow camera.
   if(!depth)s.fragmentShader=s.fragmentShader.replace('#include <map_fragment>',`
     vec4 ink=texture2D(map,vMapUv);
     vec3 srgb=min(ink.rgb/max(ink.a,.234),vec3(1.));
     float edge=mix(.634,1.,smoothstep(.22,.889,ink.a));
     diffuseColor*=vec4(srgb*(srgb*(srgb*.305306+.682171)+.012523)*edge,ink.a);
   `)
 }
 return material
}
async function texture(url){
 const img=new Image()
 img.src=url
 await img.decode()
 const map=new T.Texture(img)
 map.premultiplyAlpha=true
 map.colorSpace=T.NoColorSpace
 map.needsUpdate=true
 return map
}
function library(map,near){
 const props={map,side:T.DoubleSide,alphaTest:near?.235:.261}
 const mat=decorate(new T.MeshBasicMaterial({...props,vertexColors:true,alphaToCoverage:true}),near,false)
 const depth=decorate(new T.MeshDepthMaterial({...props,depthPacking:T.RGBADepthPacking}),near,true)
 return {mat,depth,geos:[0,1,2,3].map(k=>template(k,near))}
}
let cached
// One set of immutable templates for all terrain tiles and driving routes.
// release() only disposes instance buffers; the shared atlas stays resident.
export async function makeTrees(){
 if(!cached)cached=Promise.all([texture(spraysURL),forestURL?texture(forestURL):null]).then(([sprays,forest])=>{
   const near=library(sprays,true),far=forest&&library(forest,false)
   const pose=new T.Object3D(),shade=new T.Color()
   function plant(group,kind,items,close=false){
     if(!items?.length)return null
     const {mat,depth,geos}=close||!far?near:far
     const batch=new T.InstancedMesh(geos[kind],mat,items.length)
     batch.customDepthMaterial=depth
     batch.name=(close?'枝叶':'远林')+kind
     for(let i=0;i<items.length;i++){
       const [x,y,z,angle,width,height,,tint]=items[i]
       pose.position.set(x,y,z)
       pose.scale.set(width,height,width)
       pose.rotation.y=angle
       pose.updateMatrix()
       batch.setMatrixAt(i,pose.matrix)
       if(tint?.isColor)shade.copy(tint)
       else shade.set(tint??0xffffff)
       const v=sin(x*4.3-z*2.118+angle),c=cos(x*.275+z*.168)
       const t=1.052+.106*c
       shade.multiplyScalar(.615).addScalar(.358)
       shade.r*=t*(1+.145*v)
       shade.g*=t*(1+(kind===2?.22:.05)*v)
       shade.b*=t*(1-.174*v)
       batch.setColorAt(i,shade)
     }
     batch.castShadow=true
     batch.computeBoundingSphere()
     group.add(batch)
     return batch
   }
   return {plant}
 })
 return cached
}

// Wild meadow. Each tussock uses six separated, irregular fans of blades.
// Only their stems flex in a common travelling breeze; roots are immobile.
function drawMeadow(){
 const image=document.createElement('canvas'),N=256
 image.width=image.height=4*N
 const g=image.getContext('2d')
 const palettes=[
  ['#384632','#5e6f36','#758948','#a0ab57','#b5bb68'],
  ['#3a4c32','#576539','#6e8544','#8f9d51','#bcbc74'],
  ['#32492b','#4a622f','#6b893b','#859d44','#a4b65b'],
  ['#563e25','#775736','#ae7e42','#c49b5e','#efd28a']
 ]
 for(let species=0;species<4;species++)for(let n=0;n<4;n++){
   g.save();g.translate(n*N,species*N)
   g.beginPath();g.rect(4,4,248,248);g.clip()
   const random=rng(172186+species*631+n*61)
   const pick=a=>a[Math.floor(random()*a.length)],u=(a,b)=>mix(a,b,random())
   const dry=species===3,lilac=species===1
   const field=palettes[species],lean=u(-18,24)
   const blade=(x,y,dx,dy,w,c,bend=0)=>{
     g.fillStyle=c
     g.beginPath();g.moveTo(x-w,y)
     g.quadraticCurveTo(x+dx*.25-w+bend,y+dy*.793,x+dx,y+dy)
     g.quadraticCurveTo(x+dx*.25+w*1.5+bend,y+dy*.723,x+w,y)
     g.fill()
   }
   const oval=(x,y,w,h,a,c)=>{
     g.fillStyle=c;g.beginPath();g.ellipse(x,y,w,h,a,0,tau);g.fill()
   }
   const stalk=(x,y,tx,ty,width,color,bend)=>{
     const cx=mix(x,tx,.35)+bend,cy=mix(y,ty,.64)
     g.lineCap='round';g.strokeStyle=color;g.lineWidth=width
     g.beginPath();g.moveTo(x,y);g.quadraticCurveTo(cx,cy,tx,ty);g.stroke()
     return t=>[x*(1-t)**2+2*t*(1-t)*cx+tx*t*t,y*(1-t)**2+2*t*(1-t)*cy+ty*t*t]
   }
   function tuft(count,scale,lum){
     for(let j=0;j<count;j++){
       const x=45+54*(j%4)+u(-14,14),y=u(204,246),side=(x-128)/103
       const h=u(38,dry?183:143)*scale
       const dx=(side*u(2,17)+u(-24,24)+lean*.792)*scale
       const dy=-h*(1-.31*Math.abs(side))
       const v=Math.floor(min(4,random()*3.72+lum))
       const w=u(.53,2.16)*(dry?.76:1)
       const bend=u(-6,6)
       blade(x,y,dx,dy,w,field[v],bend)
       if(j%4===0)blade(x,y,dx*.99,dy*.994,w*.54,field[min(v+1,4)],bend)
     }
   }
   function flower(x,y,r,white){
     const tilt=u(-.63,.66),flat=u(.43,.92)
     const petalCount=white?11:7
     const main=white?['#d6d8be','#fff7d8','#faf8eb','#ede8da']:['#e98515','#f1ae1d','#ffca36','#ffd666']
     oval(x,y+r*.26,r*.78,r*.52,tilt,white?'#b2af83':'#bd5f10')
     for(let j=0;j<petalCount;j++){
       const a=j*tau/petalCount+tilt,l=r*u(.56,.99)
       const targetX=x+cos(a)*l*.58,targetY=y+sin(a)*flat*l*.57
       oval(targetX,targetY,l*.56,l*(white?.214:.434),Math.atan2(sin(a)*flat,cos(a)),pick(main))
     }
     oval(x,y,r*.38,r*.31,tilt,white?'#cd8616':'#b4570e')
     oval(x-r*.066,y-r*.122,r*.273,r*.184,tilt,white?'#ffc853':'#ffbe16')
     if(r>6)oval(x-.24*r,y-.269*r,.15*r,.083*r,tilt,'#fff1ac')
   }
   tuft(84,n===0?1.25:.849,.015)
   const mainCount=dry?[4,7,11,14][n]:[0,5,11,15][n]
   for(let i=0;i<mainCount;i++){
     const side=u(-1,1),x=128+side*66+u(-7,7),y=u(213,236)
     const tx=128+side*86+lean*.56,ty=u(22,101)+Math.abs(side)*18
     const bend=u(-9,10)
     const line=stalk(x,y,tx,ty,u(1.11,2.49),field[pick([1,2,3])],bend)
     for(let j=0;j<5;j++){
       const [a,b]=line(u(.23,dry?.81:.69))
       const s=j%2===0?-1:1
       blade(a,b,s*u(8,26)+lean*.2,-u(8,dry?46:25),dry?1.4:u(2.1,5.2),field[pick([1,2,3,4])],s*3)
     }
     if(dry||lilac){
       const seeds=dry?u(15,24):u(7,12)
       const layers=dry?['#a77a44','#d7a95d','#e9c57e','#f2d796']:['#6b5486','#9265ad','#aa83c5','#c7acd9','#dec7ec']
       for(let j=0;j<seeds;j++){
         const s=j%2?1:-1,t=j/seeds
         const [a,b]=line(.727+.267*t)
         const length=dry?u(7,15):u(3,7)
         const col=layers[min(layers.length-1,Math.floor(t*2+u(0,layers.length-2)))]
         if(dry){
           blade(a,b,lean*.24+s*length*.6,-length,u(.51,1.36),col,s)
           blade(a,b,lean*.48+s*length*.87,-length*1.68,.38,'#f2d588',s*.7)
         }else{
           oval(a+s*length*.45,b,length*.84,length*.52,-s*.68,col)
           oval(a+s*length*.96,b-.54*length,length*.35,length*.29,-s*.38,'#d5b8ee')
         }
       }
       if(!dry&&i%4===1)flower(tx,ty,3.4,true)
     }else{
       const r=u(species===0?6.2:5.64,species===0?12.81:9.82)
       const count=species===0?1:2+Math.floor(random()*3)
       for(let j=0;j<count;j++){
         const [a,b]=line(u(.64,.837)),side=pick([-1,1])
         const nx=a+side*u(8,24),ny=b-u(9,27)
         stalk(a,b,nx,ny,1.24,field[2],side*.81)
         if(random()<.24)oval(nx,ny,2.33,3.88,side*.53,field[4])
         else flower(nx,ny,r*u(.5,.83),species===2)
       }
       flower(tx,ty,r,species===2)
     }
   }
   tuft(42,n===0?.74:.609,.27)
   g.restore()
 }
 const map=new T.CanvasTexture(image)
 map.premultiplyAlpha=true
 map.colorSpace=T.NoColorSpace
 return map
}

let meadow
function nursery(){
 const time={value:0},begin=performance.now()
 const mat=new T.MeshBasicMaterial({map:drawMeadow(),vertexColors:true,alphaTest:.165,alphaToCoverage:true,side:T.DoubleSide})
 mat.customProgramCacheKey=()=>'meadow-fans'
 mat.onBeforeCompile=s=>{
   s.uniforms.meadowTime=time
   s.vertexShader='uniform float meadowTime;varying float rootH;\n'+s.vertexShader.replace('#include <project_vertex>',`
     vec4 patchPos=instanceMatrix*vec4(transformed,1.);
     vec2 zone=instanceMatrix[3].xz;
     float shape=fract(zone.x*.629-zone.y*.815+instanceMatrix[0].z);
     float col=floor(4.*vMapUv.x);
     if(shape>.62&&col<.5)vMapUv.x+=.25;
     else if(shape<.341&&col>1.5)vMapUv.x-=.25;
     rootH=transformed.y+.024*sin(zone.x*3.+transformed.x*36.);
     float cloud=.48*sin(zone.x*.033+zone.y*.026)+.37*cos(zone.y*.047-zone.x*.035);
     vColor.rgb*=mix(vec3(.668,.728,.78),vec3(1.24,1.185,1.04),smoothstep(-.76,.29,cloud));
     float bend=sin(meadowTime*1.78+dot(zone,vec2(.32,.419)))+.334*sin(meadowTime*2.91+.72*zone.y);
     float travel=pow(max(0.,transformed.y),1.7)*instanceMatrix[1].y*bend;
     patchPos.xz+=vec2(.119,-.055)*travel;
     vec4 mvPosition=modelViewMatrix*patchPos;
     gl_Position=projectionMatrix*mvPosition;
   `)
   s.fragmentShader='varying float rootH;\n'+s.fragmentShader.replace('#include <map_fragment>',`
     vec4 ink=texture2D(map,vMapUv);
     vec3 srgb=min(ink.rgb/max(ink.a,.18),vec3(1.));
     float ground=smoothstep(-.015,.153,rootH);
     float brightness=mix(.72,1.,smoothstep(.15,.83,ink.a))*mix(.53,.94,ground);
     diffuseColor*=vec4(srgb*(srgb*(srgb*.305306+.682171)+.012523)*brightness,ink.a*mix(.20,1.,ground));
   `)
 }
 const geos=[]
 for(let k=0;k<4;k++){
   const r=rng(148718+k*273),positions=[],uv=[],colors=[],index=[]
   const size=k===3?[.795,1.05,.762,.72,.84,.88]:[.559,.855,1.047,.58,.942,.446]
   for(let i=0;i<6;i++){
     const a=i*2.4+r()*.408,rad=i===2?.052:.213+.177*r()
     const cx=rad*cos(a),cz=.71*rad*sin(a)
     const theta=a+PI*(.29+.39*r()),hy=size[i]
     const width=hy*(.715+.225*r())*(i===0||i===3||i===5?1.842:1),lean=(r()-.5)*.214
     const col=k===3?[0,2,3,1,1,2][i]:[0,1,2,0,3,0][i]
     const flip=r()<.5
     for(const [x,y] of [[0,0],[1,0],[1,1],[0,1]]){
       const dir=(x-.5)*width
       const h=(1.293*y-.293)*hy
       positions.push(cx+dir*cos(theta)+h*lean,h,cz+dir*sin(theta)+h*.035)
       uv.push((col+.013+.974*(flip?1-x:x))/4,(3-k+.013+.974*y)/4)
       const light=(y?1.249:.591)*(.864+r()*.261)
       colors.push(light,light,light)
     }
     const j=i*4;index.push(j,j+1,j+2,j,j+2,j+3)
   }
   const geo=new T.BufferGeometry()
   for(const [key,data,size] of [['position',positions,3],['uv',uv,2],['color',colors,3]])geo.setAttribute(key,new T.Float32BufferAttribute(data,size))
   geo.setIndex(index);geo.computeBoundingSphere();geos.push(geo)
 }
 return {mat,geos,time,begin}
}
// A field record is [x, groundY, z, yaw, width, height, 1, tint, dx?, dz?].
// The last two numbers optionally specify the local ground slope (dy/dx, dy/dz).
export function makeFlowers(group,kind,items){
 if(!items?.length)return null
 meadow??=nursery()
 const {mat,geos,time,begin}=meadow
 const batch=new T.InstancedMesh(geos[kind-4],mat,items.length)
 const m=new T.Matrix4(),t=new T.Color()
 for(let i=0;i<items.length;i++){
    const [x,y,z,angle,w,h,,tint,dx=0,dz=0]=items[i]
    const c=cos(angle)*w,s=sin(angle)*w
    m.set(c,0,s,x,dx*c-dz*s,h,dx*s+dz*c,y,-s,0,c,z,0,0,0,1)
    batch.setMatrixAt(i,m)
    if(tint?.isColor)t.copy(tint)
    else t.set(tint??0xffffff)
    const d=sin(x*4.1+z*2.76)*.129
    t.multiplyScalar(.82).addScalar(.175)
    t.r*=1+d;t.g*=1+.22*d;t.b*=1-d*.676
    batch.setColorAt(i,t)
 }
 batch.name='草甸'+kind
 batch.onBeforeRender=()=>{time.value=(performance.now()-begin)*.001}
 batch.computeBoundingSphere()
 group.add(batch)
 return batch
}


