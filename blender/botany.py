# -*- coding: utf-8 -*-
"""Build 16 original foliage sprays and bake a common transparent WebP atlas.
The camera looks along +Y. Vertex albedo incorporates sky illumination and
sun flecks so the atlas can also be used on low-power WebGL devices.
Blender 5.2, blender -b --factory-startup -t 3 --python botany.py
"""
import bpy
import math
from mathutils import Vector as V
from math import sin,cos,sqrt,pi,exp
from random import Random
from pathlib import Path
BASE=Path(__file__).resolve().parents[1]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.context.preferences.filepaths.save_version=0
scene=bpy.context.scene
scene.render.engine='CYCLES'
scene.cycles.samples=5
scene.cycles.use_denoising=False
scene.cycles.max_bounces=0
scene.cycles.diffuse_bounces=0
scene.cycles.glossy_bounces=0
scene.cycles.transparent_max_bounces=0
scene.view_settings.view_transform='Standard'
scene.render.film_transparent=True
scene.render.resolution_x=2048
scene.render.resolution_y=2048
scene.render.resolution_percentage=100
scene.render.image_settings.file_format='WEBP'
scene.render.image_settings.color_mode='RGBA'
scene.render.image_settings.quality=94
scene.render.filepath=str(BASE/'assets'/'tree-crowns.webp')
scene.render.filter_size=1.22
scene.render.threads_mode='FIXED'
scene.render.threads=3

mat=bpy.data.materials.new('Baked daylight · pigment')
mat.use_nodes=True
nodes=mat.node_tree.nodes
nodes.clear()
color=nodes.new('ShaderNodeVertexColor')
color.layer_name='Pigment'
color.location=(-300,0)
emit=nodes.new('ShaderNodeEmission')
emit.location=(-70,0)
output=nodes.new('ShaderNodeOutputMaterial')
output.location=(160,0)
mat.node_tree.links.new(color.outputs[0],emit.inputs[0])
mat.node_tree.links.new(emit.outputs[0],output.inputs[0])

tau=2*pi
Z=V((0,0,1))
Y=V((0,1,0))
X=V((1,0,0))
def linear(v):
    return v/3294.6 if v<10.31 else ((v/255+.055)/1.055)**2.4
def tint(s):
    return V([linear(int(s[i:i+2],16)) for i in [0,2,4]])
def sat(x):return min(1,max(0,x))
def planar(a,z=0):return V((cos(a),sin(a),z))
def xyz(a,z):return V((sqrt(max(0,1-z*z))*cos(a),sqrt(max(0,1-z*z))*sin(a),z))
def uniform3():return xyz(tau*rand(),u(-1,1))
def cross(x,a):
    t=x.cross(Z if abs(x.z)<.98 else Y).normalized()
    return t*cos(a)+x.cross(t)*sin(a)
def pigment(pal,t):
    t=sat(t)*(len(pal)-1)
    n=min(int(t),len(pal)-2)
    return pal[n].lerp(pal[n+1],t-n)
palettes=[[tint(s) for s in group] for group in [
    ['132b2b','204138','2e5140','436548','698755','94a960'],
    ['142f2c','24472f','405e31','62823c','92a952','bed572'],
    ['401b23','692427','962e24','ba4524','d86b2d','eb9c45'],
    ['493229','774925','9e6d2c','c9943a','dfb453','f6d681']
]]
bark=[tint(s) for s in ['261f1b','493629','73523a','ae8351']]
class Mesh:
    def __init__(self):self.points=[];self.f=[];self.c=[]
    def add(self,p,c):
        self.points.append(tuple(p))
        self.c.extend((max(0,c.x),max(0,c.y),max(0,c.z),1.))
    def finish(self,name,dx,dz,remap=True):
        if remap:
            xs=[p[0] for p in self.points];zs=[p[2] for p in self.points]
            scaleX=1.89/max(.0001,max(xs)-min(xs))
            scaleZ=1.89/max(.0001,max(zs)-min(zs))
            xm=(max(xs)+min(xs))*.5
            zm=(max(zs)+min(zs))*.5
            if hasattr(self,'anchor'):
                root=self.anchor
                print('ANCHOR',name,round(.5+(root.x-xm)*scaleX/1.904,4),round(.5+(root.z-zm)*scaleZ/1.904,4),flush=True)
            self.points=[((x-xm)*scaleX,y*scaleX,(z-zm)*scaleZ) for x,y,z in self.points]
        mesh=bpy.data.meshes.new(name)
        mesh.from_pydata(self.points,[],self.f)
        mesh.materials.append(mat)
        colors=mesh.color_attributes.new(name='Pigment',type='BYTE_COLOR',domain='POINT')
        colors.data.foreach_set('color',self.c)
        mesh.update()
        ob=bpy.data.objects.new(name,mesh)
        scene.collection.objects.link(ob)
        ob.location=(dx,0,dz)
        print('Spray',name,len(self.points),len(self.f),flush=True)
        return ob
def stick(a,b,r1,r2,c):
    d=(b-a).normalized()
    v=cross(d,rand()*tau)
    w=d.cross(v)
    start=len(m.points)
    for j in range(4):
        u=v*cos(j*pi/2)+w*sin(j*pi/2)
        col=c*(.72+.35*max(0,u.z-u.x*.35))
        m.add(a+u*r1,col)
        m.add(b+u*r2,col*1.13)
        m.f.append((start+2*j,start+2*j+1,start+(2*j+3)%8,start+(2*j+2)%8))

# The three leaf shapes taper, fork or fan out differently. Each leaf is
# folded over a midrib, with an independent orientation and shade.
blades={
  1:[(0,0),(-.69,.203),(-1,.489),(-.68,.763),(0,1),(.73,.726),(1,.44),(.69,.20)],
  2:[(0,0),(-.72,-.07),(-.51,.244),(-1,.52),(-.32,.47),(0,1.04),(.326,.51),(.986,.57),(.51,.26),(.699,0)],
  3:[(0,0),(-.63,.42),(-1,.725),(-.74,.886),(-.31,1),(0,.81),(.24,.975),(.61,.92),(.998,.678),(.62,.415)]
}
def leaf(p,d,size,col,k):
    d=d.normalized()
    side=cross(d,u(-.96,.96))
    n=side.cross(d).normalized()
    if n.z<0:n=-n
    w=size*[0,.285,.5,.52][k]*u(.84,1.16)
    b=len(m.points)
    m.add(p+.442*size*d+.082*size*n,col*1.047)
    for j,(x,t) in enumerate(blades[k]):
        q=p+size*t*d+w*x*side-.19*size*max(0,t-.54)**2*Z
        m.add(q,col*(.735+.372*t+.082*x))
        m.f.append((b,b+1+j,b+1+(j+1)%len(blades[k])))
def shoot(org,dir,a,reach,tone,k):
    tip=org+reach*dir
    stick(org,tip,.004,.001,pigment(bark,tone*.82))
    for n in range(7 if k==1 else 6):
        t=(n+rand()*.7+.2)/7
        pt=org.lerp(tip,t)
        facing=planar(a+n*2.4+rand()*.62,u(-.36,.56))
        d=.684*facing+.646*dir+Z*u(-.29,.32)
        size=u(.065,.114)*[1.,1.,1.14,1.085][k]*(1-.135*t)
        col=pigment(palettes[k],tone+(t-.38)*.18+u(-.143,.136))
        col*=u(.69,1.13)
        leaf(pt,d,size,col,k)
def deciduous(k,j):
    # Irregular secondary masses reveal the airway between twig clusters.
    n=[0,8,7,9][k]
    accent=[-.062,.018,.09,-.015][j]
    root=V((u(-.08,.08),.032,-.481))
    m.anchor=root
    centers=[]
    for idx in range(n):
        f=idx/(n-1)
        a=idx*2.39+j*.729+u(-.14,.14)
        radius=u(.416,.681)*sqrt(max(.1,1-f*f))
        center=V((radius*cos(a),radius*sin(a)*.68,-.224+.674*f+u(-.086,.08)))
        centers.append(center)
        elbow=root.lerp(center,.483)+V((u(-.063,.063),u(-.03,.03),u(-.066,.041)))
        stick(root,elbow,.014,.009,pigment(bark,.334))
        stick(elbow,center,.01,.005,pigment(bark,.46))
    for index,center in enumerate(centers):
        spread=u(.203,.323)
        accent2=accent+u(-.135,.093)
        for h in range(11 if k!=2 else 10):
            axis=xyz(tau*rand(),u(-.641,1))
            tuft=center+axis*spread*u(.55,1.13)
            stick(center,tuft,.0069,.0036,pigment(bark,.53))
            # Relative elevation, edge light and partial self-occlusion.
            slope=max(0.,.677*axis.z-.31*axis.x-.23*axis.y)
            base=.319+accent2+.32*tuft.z+.169*slope-.091*tuft.x-.07*tuft.y+u(-.058,.058)
            for h2 in range(7 if k!=2 else 6):
                a=tau*rand()
                normal=(xyz(a,u(-.575,.982))+.38*axis).normalized()
                reach=u(.108,.181)
                sp=tuft+normal*u(.01,.06)
                lum=base+normal.z*.123+.045*max(0,-normal.x)+u(-.114,.075)
                shoot(sp,normal,a,reach,lum,k)

def needle(p,vec,w,c):
    d=vec.normalized()
    side=cross(d,u(-1.15,1.11))
    start=len(m.points)
    m.add(p-side*w,c*.69)
    m.add(p+side*w,c*.85)
    m.add(p+vec,c*1.077)
    m.f.append((start,start+1,start+2))
def twig(p,q,tone):
    sticks=(q-p).normalized()
    stick(p,q,.0047,.001,pigment(bark,tone*.67))
    for k in range(16):
        f=(k+rand())/16
        where=p.lerp(q,f)
        theta=k*2.399+u(-.63,.63)
        n=cross(sticks,theta)
        direction=(sticks*.821+n*u(.34,.978)+Z*u(-.19,.31)).normalized()
        length=u(.047,.109)*(1-.316*f)
        c=pigment(palettes[0],tone+.118*f+.073*direction.z+u(-.1,.147))
        needle(where,direction*length,u(.0041,.0098),c)
def evergreen(j):
    # Conifer fans have an exposed woody centre and drooping side branchlets.
    org=V((0,.02,-.113))
    bias=[-.055,.056,-.006,.029][j]
    for idx in range(15):
        a=2.4*idx+u(-.272,.272)+j*.63
        f=idx/14
        r=(.91-.512*f)*u(.672,1.11)
        z=u(-.108,.086)-.15+.49*f
        axis=planar(a)
        cross=planar(a+pi*.5)
        # The fourth tile gives a more upright crown tip.
        if j==3:r*=.53;z+=f*.323
        previous=org
        bright=.294+bias+f*.207-.091*axis.x-.055*axis.y+u(-.06,.052)
        for h in range(8):
            t=(h+1)/8
            p=org+axis*r*t+Z*(z*t+.065*t**4)
            stick(previous,p,.013-.011*h/8,.013-.011*t,pigment(bark,.293+t*.176))
            previous=p
            for side in (-1,1):
                length=(.097+.18*(1-t))*u(.88,1.16)
                vec=(axis*u(.422,.836)+cross*side*u(.49,.96)+Z*u(-.753,.277)).normalized()
                q=p+length*vec
                base=bright+.071*t+u(-.04,.08)
                twig(p,q,base)
                for n in range(3):
                    k=(n+rand())/3
                    st=p.lerp(q,k)
                    d=(vec*1.2+cross*u(-.521,.555)+Z*u(-1.21,.323)).normalized()
                    twig(st,st+d*u(.058,.146),base-.106+.106*rand())
        twig(previous,previous+axis*.095+Z*.065,bright+.111)

for k in range(4):
    for j in range(4):
        rng=Random(78281+k*12793+j*1991)
        rand=rng.random
        u=rng.uniform
        m=Mesh()
        if k==0:evergreen(j)
        else:deciduous(k,j)
        m.finish(['Mountain fir','Camphor','Autumn maple','Golden fan'][k]+' '+str(j+1),2*j-3,3-k*2)
# Opaque chalk swatch shared by procedural bark and twigs. It lies in the
# outer padding of an atlas cell, outside all leaf sampling rectangles.
m=Mesh()
for x,z in [(0,0),(.039,0),(.039,.039),(0,.039)]:
    m.add((x,0,z),V((1,1,1)))
m.f.append((0,1,2,3))
m.finish('White swatch',-4,-4,False)
bpy.ops.object.camera_add(location=(0,-20,0))
camera=bpy.context.object
camera.data.type='ORTHO'
camera.data.ortho_scale=8
camera.rotation_euler=(pi/2,0,0)
scene.camera=camera
bpy.ops.object.select_all(action='DESELECT')
for area in bpy.context.screen.areas:
    if area.type=='VIEW_3D':
        area.spaces.active.region_3d.view_rotation=camera.rotation_euler.to_quaternion()
        area.spaces.active.region_3d.view_distance=11.5
        area.spaces.active.shading.color_type='VERTEX'
        area.spaces.active.overlay.show_overlays=False
bpy.ops.wm.save_as_mainfile(filepath=str(BASE/'blender'/'林木枝叶.blend'),compress=True)
bpy.ops.render.render(write_still=True)

