import * as T from 'three'
export const PI=Math.PI
export function ribbon(root,coords,uv,colors,count,mat,groups){
 if(coords.length<=count*3)return null
 const g=new T.BufferGeometry(),ind=[]
 for(let i=count;i<coords.length/3;i++)if(i%count!==0)ind.push(i-count-1,i-count,i-1,i-1,i-count,i)
 g.setAttribute('position',new T.Float32BufferAttribute(coords,3))
 if(uv)g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
 if(colors)g.setAttribute('color',new T.Float32BufferAttribute(colors,3))
 g.setIndex(ind);g.computeVertexNormals()
 if(groups)for(let x of groups)g.addGroup(...x)
 const m=new T.Mesh(g,mat);m.receiveShadow=true;m.userData.stream=true;root.add(m);return m
}
export function instances(parent,geo,mat,items,cast=false,receive=false){
 if(!items.length)return null
 const o=new T.Object3D(),batch=new T.InstancedMesh(geo,mat,items.length),color=new T.Color()
 items.forEach(([x,y,z,ry,sx,sy,sz,col,rx=0,rz=0],i)=>{
 o.position.set(x,y,z);o.rotation.set(rx,ry,rz,'YXZ');o.scale.set(sx,sy,sz);o.updateMatrix();batch.setMatrixAt(i,o.matrix)
 if(col!=null)batch.setColorAt(i,typeof col==='number'?color.setHex(col):col)})
 batch.castShadow=cast;batch.receiveShadow=receive;batch.computeBoundingSphere();parent.add(batch)
 return batch
}
export function beam(list,a,b,w,h,c){
 const x=b.x-a.x,z=b.z-a.z,y=b.y-a.y,l=Math.hypot(x,y,z)
 if(l<.00001)return
 list.push([(a.x+b.x)*.5,(a.y+b.y)*.5,(a.z+b.z)*.5,Math.atan2(-x,-z),w,h,l+.015,c,Math.asin(y/l)])
}
export function keepModel(cache,key,newModel){
 if(!cache.has(key))cache.set(key,newModel())
 return cache.get(key).clone()
}
export function release(root){
 root.traverse(o=>{
  if(o.isInstancedMesh)o.dispose()
  if(o.userData.stream)o.geometry.dispose()
 })
 root.removeFromParent()
}

