# -*- coding: utf-8 -*-
"""Original landmark kit for 山河驰迹. Run with Blender --background.
One Blender unit is one metre. All meshes use editable face-corner colour.
The staging coordinates are stripped by the browser after loading the GLB.
"""
import bpy, sys, random, math, os
from pathlib import Path
from mathutils import Vector
from math import pi, sin, cos, sqrt
from functools import lru_cache
project=Path(__file__).resolve().parent.parent
out=project/'models'
out.mkdir(exist_ok=True)
random.seed(72423)
D=bpy.data
bpy.ops.wm.read_factory_settings(use_empty=True)
scene=bpy.context.scene
scene.unit_settings.system='METRIC'
art=D.collections.new('公路沿线 · 可编辑单体')
scene.collection.children.link(art)
Y=Vector((0,1,0))
T=2*pi
V=Vector
@lru_cache(None)
def rgb(n):
    def l(a):
        c=(a&255)/255
        return c/12.92 if c<.04045 else ((c+.055)/1.055)**2.4
    return tuple(l(n>>j) for j in (16,8,0))
def tint(col,k):
    if isinstance(col,int): col=rgb(col)
    return tuple(max(0,min(1,z*k)) for z in col[:3])
def convert(v):return (v[0],-v[2],v[1])
def start():
    global vert,faces,colors,shade
    vert=[];faces=[];colors=[];shade=[]
def face(points,col,smooth=False):
    begin=len(vert)
    vert.extend(convert(p) for p in points)
    faces.append(tuple(range(begin,len(vert))))
    colors.append(rgb(col) if isinstance(col,int) else col)
    shade.append(smooth)
def band(a,b,col,closed=True):
    for j in range(len(a) if closed else len(a)-1):
        k=(j+1)%len(a)
        face([a[j],b[j],b[k],a[k]],col)
def prism(a,b,r1,r2,col,sides=10,cap=True):
    a,b=V(a),V(b)
    axis=(b-a).normalized()
    n=axis.cross(Y if abs(axis.y)<.99 else V((1,0,0))).normalized()
    v=n.cross(axis)
    u=[n*cos(i*T/sides)+v*sin(i*T/sides) for i in range(sides)]
    p=[a+g*r1 for g in u];q=[b+g*r2 for g in u]
    band(p,q,col)
    if cap:face(p,col);face(q[::-1],col)
def rod(a,b,r,c,n=10):prism(a,b,r,r,c,n)
def beams(a,b,x,z,w,h,col):
    u=[[p[0]+u*i*.5,p[1],p[2]+v*j*.5] for p,u,v in [(a,x,z),(b,w,h)] for i,j in [(-1,-1),(1,-1),(1,1),(-1,1)]]
    face(u[:4],tint(col,.72));face(u[4:][::-1],col);band(u[:4],u[4:],col)
def box(x,y,z,w,h,d,c):
    beams((x,y-h/2,z),(x,y+h/2,z),w,d,w,d,c)
def arc(cx,cy,cz,rx,ry,rz,col,sides=16,rings=8):
    rows=[]
    for j in range(rings+1):
        a=-pi/2+.002+(pi-.004)*j/rings
        rows.append([(cx+rx*cos(a)*cos(i*T/sides),cy+ry*sin(a),cz+rz*cos(a)*sin(i*T/sides)) for i in range(sides)])
    for j in range(rings):band(rows[j],rows[j+1],tint(col,.86+.19*j/rings))
def finish(name,loc,description):
    mesh=D.meshes.new(name+'_editable')
    mesh.from_pydata(vert,[],faces);mesh.update()
    a=mesh.color_attributes.new(name='Col',type='BYTE_COLOR',domain='CORNER')
    mesh.color_attributes.active_color=a
    mesh.color_attributes.render_color_index=0
    for i,p in enumerate(mesh.polygons):
        for j in p.loop_indices:a.data[j].color=(*colors[i],1)
    # Weld coincident corners while retaining the per-face paint.
    import bmesh
    bm=bmesh.new();bm.from_mesh(mesh)
    bmesh.ops.remove_doubles(bm,verts=list(bm.verts),dist=.00001)
    bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces))
    bm.to_mesh(mesh);bm.free();mesh.update()
    ob=D.objects.new(name,mesh);art.objects.link(ob);mesh.materials.append(paint)
    ob.location=convert(loc);ob['构件说明']=description;ob['网页节点']=name
    print(name,len(mesh.vertices),len(mesh.polygons))
    return ob
paint=D.materials.new('公路色谱 · 顶点色 Col')
paint.use_nodes=True
paint.use_backface_culling=False
nodes=paint.node_tree.nodes
node=nodes.new('ShaderNodeVertexColor');node.layer_name='Col';node.location=(-400,200)
bs=nodes.get('Principled BSDF')
bs.inputs['Roughness'].default_value=.66
paint.node_tree.links.new(node.outputs[0],bs.inputs['Base Color'])
# A twisting, harp-shaped cable-stay. Cables are fitted to each road span at runtime.
start()
ivory=0xeee8db;cool=0xb0bdc7;red=0xcf3f24
for sign in [-1,1]:
    def p(x,y,z=0):return (sign*x,y,z)
    steps=[(8.32,-4,2.05,3.2),(8.22,0,1.64,3.14),(8.08,6,1.46,2.93),(7.92,10,1.34,2.72),(6.97,16,1.17,2.53),(5.28,22,1.05,2.18),(2.27,31,.88,1.95),(.54,38,.84,1.72),(.38,42,.66,1.52)]
    for a,b in zip(steps,steps[1:]):
        x,y,w,d=a;q,h,u,v=b
        beams(p(x,y),p(q,h),w,d,u,v,ivory)
        for side in (-1,1):
            beams(p(x,y,side*d*.5),p(q,h,side*v*.5),w*.32,.031,u*.32,.031,0x658697)
    for y in (4.32,4.66,4.97):
        box(sign*8.13,y,0,1.51,.16,3.08,red)
    for y in [20.5+i*1.62 for i in range(12)]:
        for a,b in zip(steps,steps[1:]):
            if a[1]<=y<b[1]:
                x=a[0]+(b[0]-a[0])*(y-a[1])/(b[1]-a[1])
                box(sign*x,y,0,1.03,.27,a[3]+.31,0x697f88)
    box(sign*8.22,-1.48,0,2.32,3.12,3.88,cool)
    rod(p(.38,42),p(.38,42.72),.07,cool)
    arc(sign*.38,42.66,0,.17,.18,.17,0xff572c,10,5)
box(0,-1.15,0,17.21,1.54,3.2,cool)
box(0,11.05,0,15.4,.93,2.15,ivory)
box(0,10.59,0,15.88,.13,2.19,0x517a8b)
for j in range(9):
    y=30+j*1.13
    box(0,y,0,5.32-j*.51,.35,1.8,cool)
finish('Harp',(0,0,0),'雪峰斜拉桥塔。网页根据每个塔位的弯道与坡度，逐根计算桥索锚点。')
# Woven envelope shaped by circular ribs and alternating vertical gores.
def balloon(name,colors,loc):
    start()
    path=[(.06,1.20),(.20,1.43),(.46,1.69),(1.78,2.12),(3.24,3.26),(5.34,4.87),(7.8,6.28),(10.6,7.16),(12.8,7.21),(15.0,6.83),(17.0,5.71),(18.58,3.98),(19.36,2.2),(19.66,.18)]
    for panel in range(24):
        rows=[]
        for h,r in path:
            row=[]
            for off in range(5):
                th=(panel+off/4)*T/24
                rr=r*(1+.023*sin(pi*off/4))
                row.append((rr*cos(th),h+2.3,rr*sin(th)))
            rows.append(row)
        for i,(a,b) in enumerate(zip(rows,rows[1:])):
            c=colors[(panel//2)%len(colors)]
            if i==9 or i==4:c=0xfff7d4
            if i in (5,8):c=colors[(panel//2+1)%len(colors)]
            if i<3 or i>11:c=0x952f28
            band(a,b,tint(c,.71+.33*i/12),False)
        th=panel*T/24
        if panel%4==0:rod((.62*cos(th),.72,.62*sin(th)),(1.32*cos(th),2.57,1.32*sin(th)),.033,0x382f28,5)
    rod((0,2.32,0),(0,2.47,0),1.31,0x602e1b,24)
    arc(0,2.14,0,.4,.6,.4,0xffc437)
    for i in range(9):box(0,.09*i,0,1.25+.014*i,.081,1.16+.014*i,0xbb772d if i%2 else 0x865525)
    box(0,.79,0,1.53,.12,1.45,0x4a3322)
    for k in [-1,1]:
        arc(k*.32,1.05,0,.162,.20,.162,0x66432a,8,4)
    finish(name,loc,'分片气囊、吊篮与乘员。基点在吊篮底。')
balloon('Sunrise',[0xe64729,0xfa6d25,0xffbd31,0xfde2ae],(-44,9,-1))
balloon('BlueHour',[0x116790,0x38a8bd,0xf6ecd6,0xeb5838],(-26,0,2))
# Tapered wind turbine and three swept aerofoils; hub is the rotation pivot.
start()
prism((0,-1,0),(0,1,0),2.05,1.85,0xa3a5a1,22)
prism((0,0,0),(0,54,0),1.57,.95,0xf2efe1,24)
for j in range(5):prism((0,j*2,0),(0,j*2+2,0),1.59-j*.024,1.57-j*.024,[0x629978,0x80ac89,0x98bd9d,0xbbd3b2,0xdde5c9][j],24)
box(0,54,.33,2.64,2.4,5.1,0xecebe5)
box(0,53,1.41,2.7,.26,3.13,0x7196a8)
rod((0,55,1.38),(0,56,1.38),.082,0xb03c1c)
arc(0,55.93,1.38,.24,.18,.24,0xff4527)
finish('Turbine',(31,0,-26),'风机塔筒和机舱，轮毂中心 54 米。')
start()
for n in range(3):
    phi=T*n/3
    def u(x,h,z=0):return (x*cos(phi)-h*sin(phi),h*cos(phi)+x*sin(phi),z)
    path=[(.6,0,.5,.42),(3.2,.38,1.06,.32),(6.5,.9,1.51,.24),(13.1,1.24,1.18,.19),(20,1.19,.69,.12),(23,1.14,.54,.095),(25.5,.91,.31,.061),(27.35,.52,.035,.026)]
    rows=[]
    for y,x,r,q in path:rows.append([u(x+r*cos(j*T/8),y,q*sin(j*T/8)) for j in range(8)])
    for j in range(len(rows)-1):band(rows[j],rows[j+1],0xd94d36 if j in (4,6) else 0xf7f5e9)
arc(0,0,.16,1.13,1.13,1.32,0xebeae6)
finish('Rotor',(31,54,-23.36),'三叶风轮。网页按时间绕 Z 轴连续转动。')
# Jiangnan ceremonial gate, individual tiles, rising eaves and carved brackets.
start()
stone=0x989891;timber=0x712914;wall=0xf0e8d6
roof=0x343941;bronze=0xd29945
def lantern(x,y,z,r):
    rod((x,y+r*.78,z),(x,y+r*1.71,z),r*.05,timber,5)
    arc(x,y,z,r*.87,r*1.02,r*.87,0xd81b10,16,9)
    for k in [-1,1]:rod((x,y+k*r*.78,z),(x,y+k*r*1.04,z),r*.51,0xeab747,12)
    prism((x,y-r,z),(x,y-r*2.12,z),r*.08,r*.17,0xce2c13,9)
def ridge(cx,y,w,d):
    for j in [-1,1]:
        for k in range(20):
            x0=k*.1-1;x1=x0+.1
            def point(u,v,dy=0):
                return (cx+w*u*(.84+.16*v),y+.97*(1-v)**2+.76*u**6*(.5+.64*v)+dy,j*d*v)
            for i in range(4):
                a=i*.25;b=a+.25
                face([point(x0,a),point(x1,a),point(x1,b),point(x0,b)],tint(roof,1.05 if i%2 else .89))
                rod(point(x0,a,.045),point(x0,b,.045),.062,0x555964,5)
            rod(point(x0,1),point(x1,1),.117,0x262e35,8)
            rod(point(x0,1,-.164),point(x1,1,-.164),.066,bronze,5)
            rod(point(x0,0,.12),point(x1,0,.12),.18,roof,7)
            if k%2==1:arc(*point(x0,1),.098,.115,.135,0x8a7656,6,4)
    for j in [-1,1]:
        prism((cx+w*.82*j,y+1.4,0),(cx+w*.89*j,y+1.82,0),.19,.071,roof,8)
        arc(cx+w*.89*j,y+1.84,0,.099,.12,.11,bronze,8,4)
for j in [-1,1]:
    for x,h in [(3.3,8.48),(6.41,6.44)]:
        x*=j
        box(x,-.76,0,1.39,1.67,2.29,stone)
        for k in range(4):box(x,.19+.24*k,0,1.26-.133*k,.24,1.81-.218*k,stone if k%2 else 0x737570)
        box(x,(h+.9)/2,0,.63,h-.84,.81,0xeadfce)
        for z in [-.416,.416]:
            box(x,(h+1.32)/2,z,.38,h-1.92,.045,0xcdbda7)
            box(x,(h+1.32)/2,z,.29,h-2.17,.064,0xede1cc)
        for k in range(3):box(x,h-1.15+k*.40,0,.89+.27*k,.245,1.16+k*.32,timber if k!=1 else bronze)
    x=5.08*j
    box(x,5.58,0,3.66,1.11,.71,wall);box(x,4.97,0,3.86,.24,.97,timber)
    box(x,6.05,0,4.12,.38,1.32,timber)
    ridge(x,6.21,2.69,1.47)
    for z in [-.98,.98]:lantern(x,4.53,z,.34)
    for z in [-.3,.3]:
        rod((3.3*j,4.91,z),(.98*j,6.66,z),.122,timber,7)
        for k in range(5):
            y=5.35+k*.25
            rod((3.24*j,y,z),((2.89-k*.32)*j,y,z),.085,bronze,6)
box(0,7.38,0,7.42,1.68,1.22,wall)
box(0,6.32,0,7.74,.43,1.37,timber)
box(0,8.1,0,8.08,.36,1.72,timber)
for sign in [-1,1]:
    box(0,7.31,.642*sign,4.38,1.23,.12,bronze)
    box(0,7.31,.712*sign,4.14,1.047,.09,0x223837)
    for j in range(-2,3):
        # Fret motif instead of fictional lettering.
        x=j*.762
        for direction in (-1,1):
            for side in (-1,1):
                rod((x,7.31+direction*.32,.81*sign),(x+side*.31,7.31,.81*sign),.044,bronze,6)
        arc(x,7.31,.81*sign,.122,.16,.09,bronze,8,5)
    for side in (-1,1):lantern(side*2.54,5.49,sign*1.11,.39)
ridge(0,8.4,4.71,1.85)
finish('Paifang',(-15,0,27),'徽州牌坊，三开间、双坡起翘瓦檐与灯笼。')
# Sandstone wind-eroded cliffs, sculpted layers with iron-rich strata.
start()
def crag(x,z,r,h):
    layers=[(-.29,1.52),(.01,1.34),(.15,1.09),(.21,.91),(.26,.97),(.39,.74),(.50,.73),(.58,.64),(.63,.74),(.76,.63),(.86,.59),(.88,.67),(.93,.68),(.96,.65),(.985,.57),(1,.52)]
    seed=random.random()*99
    cols=[0xd58745,0xce7840,0xbb6033,0xcc753b,0xd58949,0xbd6239,0xb3532d,0xc86939,0xd28044,0xaa4d29,0xb7542e,0xc86535,0xd58549,0xe19656,0xd68543]
    rows=[]
    for i,(q,k) in enumerate(layers):
        row=[]
        for j in range(17):
            a=T*j/17
            rad=k*(.96+.1*sin(a*4+seed)+.053*cos(a*7+seed+q*3)+.032*random.random())*r
            row.append((x+cos(a)*rad+r*.14*sin(seed+q*4),h*(q+.024*sin(a+seed)+.006*sin(6*a)),z+sin(a)*rad*.79))
        rows.append(row)
    for i,(a,b) in enumerate(zip(rows,rows[1:])):band(a,b,cols[i])
    face(rows[-1][::-1],0xd39257)
for args in [(0,0,8.5,25),(-5,-3,6.4,21),(1,-8,3.6,12),(8,-3,5,16),(11,0,2.3,10),(-8,4,3.2,14),(-12,6,3.6,7),(3,5,2.7,9),(-15,-1,4.9,18),(15,-1,3.4,6)]:crag(*args)
finish('Yardang',(46,0,27),'红砂岩风蚀柱群，分层岩壁。')
# A Guangxi bamboo raft, awning, lanterns and mooring.
start()
for i in range(-6,7):
    x=i*.164
    for j in range(9):
        a,b=j-4.5,j-3.5
        rod((x,.07+.18*(a/4.5)**6,a),(x,.07+.18*(b/4.5)**6,b),.083,0xb98754 if i%2 else 0xc7a268,7)
for z in [-3.2,-1.92,0,1.92,3.2]:rod((-1.1,.19,z),(1.1,.19,z),.052,0x5e4827,6)
for z in [-2.44,-.76,.76,2.44]:
    for sign in [-1,1]:rod((sign*.92,.15,z),(sign*.95,1.85,z),.04,timber,6)
    rod((-.96,1.86,z),(.96,1.86,z),.048,timber,6)
    box(0,.5,z,1.62,.084,.32,0x5b351e)
    for x in [-.73,.73]:box(x,.34,z,.12,.4,.12,timber)
for z1,z2 in [(-2.77,-1.38),(-1.38,0),(0,1.38),(1.38,2.77)]:
    for j in range(14):
        def f(k,z):return ((k-7)*.17,2.28-.011*(k-7)**2,z)
        face((f(j,z1),f(j+1,z1),f(j+1,z2),f(j,z2)),0xa14b28 if j%2 else 0x9c3214)
        if j%2==0:rod(f(j,z1),f(j,z2),.03,0xd88a41,6)
for x in [-.81,.81]:lantern(x,1.72,2.74,.19)
rod((-.54,0,-3.93),(-.9,1.95,-2.74),.055,0x4b3425)
rod((.04,.21,-3.29),(.04,1.09,-3.29),.185,0x28465b)
arc(.04,1.25,-3.29,.147,.18,.144,0x986137)
prism((.04,1.365,-3.29),(.04,1.65,-3.29),.42,.018,0xe8b355)
rod((-.42,1.74,-3.67),(.42,-.47,-4.29),.028,0x422718)
finish('BambooRaft',(3,0,24),'漓江竹筏，手撑长篙、竹篷与红灯笼。')
# Native source and run-time kit.
bpy.ops.object.select_all(action='SELECT')
bpy.ops.export_scene.gltf(filepath=str(out/'scenery.glb'),export_format='GLB',use_selection=True,export_cameras=False,export_lights=False,export_yup=True,export_apply=True,export_normals=True,export_materials='EXPORT',export_vertex_color='ACTIVE',export_attributes=False)
bpy.ops.object.select_all(action='DESELECT')
bpy.context.preferences.filepaths.save_version=0
for area in bpy.context.screen.areas:
    if area.type=='VIEW_3D':
        space=area.spaces.active;space.clip_end=2500
        space.shading.color_type='VERTEX';space.overlay.show_floor=True
        space.region_3d.view_distance=112
        space.region_3d.view_location=(0,0,13)
        space.region_3d.view_rotation=Vector((.48,-1,.48)).to_track_quat('Z','Y')
bpy.ops.wm.save_as_mainfile(filepath=str(project/'blender'/'沿途风物.blend'),compress=True)
print('SCENERY KIT DONE')

