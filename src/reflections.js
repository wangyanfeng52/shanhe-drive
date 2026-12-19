import * as T from 'three'

// The six faces share one tiny RGB target. At road speed update one
// face at a time. Capture all six after a jump or a vehicle change.
export function bodyReflections(renderer,scene){
 const target=new T.WebGLCubeRenderTarget(144,{generateMipmaps:false,minFilter:T.LinearFilter,magFilter:T.LinearFilter})
 const cube=new T.CubeCamera(.23,126,target)
 cube.coordinateSystem=T.WebGLCoordinateSystem;cube.updateCoordinateSystem()
 const probe={value:target.texture},strength={value:0},ready=new WeakSet()
 const prior=new T.Vector3(),order=[0,4,1,5,2,0,4,1,5,3]
 let last=-1,k=0,visible=false
 function attach(car){
   if(ready.has(car))return
   ready.add(car)
   const materials=new Set()
   car.traverse(mesh=>{
     const m=mesh.material
     if(!m?.userData?.dynamicGloss||materials.has(m))return
     materials.add(m)
     const before=m.onBeforeCompile,key=m.customProgramCacheKey()
     m.onBeforeCompile=function(s,r){
       before.call(this,s,r)
       s.uniforms.localCube=probe
       s.uniforms.localFactor={value:m.userData.dynamicGloss}
       s.uniforms.localAmount=strength
       s.fragmentShader='uniform samplerCube localCube;uniform float localFactor,localAmount;\n'+s.fragmentShader
       s.fragmentShader=s.fragmentShader.replace('#include <opaque_fragment>',`
        if(localAmount>.001){
         vec3 toEye=normalize(vViewPosition);
         float edge=1.-clamp(dot(toEye,normal),0.,1.);
         vec3 refl=inverseTransformDirection(reflect(-toEye,normal),viewMatrix);
         vec3 seen=textureCube(localCube,refl).rgb;
         float glaze=localFactor*localAmount*(.105+.316*edge*edge);
         float head=max(.0,dot(seen,vec3(.30,.59,.11))-.49);
         outgoingLight=outgoingLight*(1.-glaze*.41)+seen*glaze*(1.+head*.51);
        }
        #include <opaque_fragment>
       `)
     }
     m.customProgramCacheKey=()=>key+':reflect-body-v1'
     m.needsUpdate=true
   })
 }
 function update(root,height,clock,level,dark,stationary){
  if(!root.visible||level===0){strength.value=0;visible=false;return}
  attach(root)
  strength.value=(level===2?1.:.89)*(1.-dark*.46)
  const move=prior.distanceToSquared(root.position)
  const reset=!visible||last<0||move>1156
  if(!reset&&(clock-last<(level===2?.021:.04)||stationary&&move<.001&&clock-last<.68))return
  const old=renderer.getRenderTarget(),auto=renderer.shadowMap.autoUpdate
  prior.copy(root.position)
  cube.position.copy(root.position);cube.position.y+=height*.71
  cube.updateMatrixWorld(true)
  try{
    root.visible=false;renderer.shadowMap.autoUpdate=false
    if(reset){
      cube.update(renderer,scene);k=0
    }else{
      const face=order[k]
      renderer.setRenderTarget(target,face,0)
      renderer.render(scene,cube.children[face])
      k=(k+1)%order.length
    }
    visible=true;last=clock
  }finally{
    root.visible=true;renderer.shadowMap.autoUpdate=auto;renderer.setRenderTarget(old)
  }
 }
 return {update,reset(){last=-1}}
}

