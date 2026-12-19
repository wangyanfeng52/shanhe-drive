# -*- coding: utf-8 -*-
"""Two original long-distance touring models for Shanhe Chiji.
Blender 5.2. Run in background with --factory-startup --python luxury.py.
Units are metres, +Y points forward in Blender. Export conversion to glTF
maps this axis to -Z, leaving the wheel axle along each parent's local X.
"""
import bpy, bmesh
from pathlib import Path
from math import sin, cos, sqrt, pi, atan2, radians, exp
from mathutils import Vector as V
from collections import defaultdict

BASE = Path(__file__).resolve().parents[1]
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.unit_settings.system = 'METRIC'
bpy.context.preferences.filepaths.save_version = 0
TAU=2*pi

def srgb(hexstr):
    t=[int(hexstr[i:i+2],16)/255 for i in (0,2,4)]
    return tuple(v/12.92 if v<=.04045 else ((v+.055)/1.055)**2.4 for v in t)+(1,)
def material(name, s, metal=0., rough=.35, coat=0., glow=0.):
    m=bpy.data.materials.new(name)
    m.use_nodes=True
    p=m.node_tree.nodes.get("Principled BSDF").inputs
    p['Base Color'].default_value=m.diffuse_color=srgb(s)
    p['Metallic'].default_value=metal
    p['Roughness'].default_value=rough
    p['Coat Weight'].default_value=coat
    p['Coat Roughness'].default_value=.145
    if glow:
        p['Emission Color'].default_value=srgb(s)
        p['Emission Strength'].default_value=glow
    m.use_backface_culling=False
    return m

jade=material('Paint · Malachite','0e594c',.53,.215,.72)
champagne=material('Paint · Pale champagne','d7c5ae',.62,.23,.68)
silver=material('Brightwork · polished','d4dce1',.91,.185)
alloy=material('Brightwork · brushed','a6afb2',.75,.305)
smoke=material('Trim · obsidian','181e25',.48,.215,.26)
glass=material('Trim · polarising glass','13212a',.38,.142,.6)
rubber=material('Sidewall · rubber','191a1e',.014,.715)
matte=material('Graphite · cladding','23262a',.125,.465)
gap=material('Recess · shadow','090a0e',.10,.46)
ruby=material('Ruby · reflectors','830313',.24,.235,.55)
stop=material('Brake · garnet','ff1424',.08,.205,.22,1.68)
lamp=material('Matrix · phosphor','d2efff',.05,.175,.1,2.12)
gold=material('Trim · brass','c19e61',.77,.235)
red=material('Trim · copper caliper','b73e24',.55,.262)
ivory=material('Ceramic · plate inlay','f0eadc',.26,.295)

def clamp(t,a=0,b=1): return max(a,min(b,t))
def mix(a,b,t): return a+(b-a)*t
def ramp(a,b,x):
    t=clamp((x-a)/(b-a))
    return (3-2*t)*t*t
def span(a,b,n): return [mix(a,b,i/n) for i in range(n+1)]
def seq(*points):
    result=[points[0]]
    for j in range(1,len(points),2):result+=span(result[-1],points[j+1],points[j])[1:]
    return result
def normalize(d):
    d=V(d)
    if d.length<1e-7:return V((0,0,1))
    d.normalize()
    return d
def arc2(cx,cy,rx,ry,n=32):
    return [(cx+rx*cos(a),cy+ry*sin(a)) for a in span(0,TAU,n)[:-1]]
def rounded(points,r=.02,n=4):
    pts=[V(p) for p in points]
    out=[]
    for a,b,c in zip(pts[-1:]+pts[:-1],pts,pts[1:]+pts[:1]):
        ab=a-b;cb=c-b
        ca=b+ab.normalized()*min(ab.length*.48,r)
        cc=b+cb.normalized()*min(cb.length*.48,r)
        out.extend([tuple((1-t)**2*ca+(2*t*(1-t))*b+t*t*cc) for t in span(0,1,n)])
    return out
def rect(cx,cy,w,h,r=.02,n=3):
    return rounded([(cx-w/2,cy-h/2),(cx+w/2,cy-h/2),(cx+w/2,cy+h/2),(cx-w/2,cy+h/2)],r,n)
def close(p):return p+[p[0]]

class Batch:
    def __init__(self):
        self.vertices=[]
        self.faces=[]
        self.smooth=[]
    def face(self,ids,smooth=True):
        self.faces.append(ids)
        self.smooth.append(smooth)

def grid(m,us,vs,fn,normal=None,smooth=True,wrapu=False,wrapv=False):
    B=batches[m]; ix=len(B.vertices);nu=len(us);nv=len(vs)
    for v in vs:
        B.vertices.extend(V(fn(u,v)) for u in us)
    flip=None
    for j in range(nv if wrapv else nv-1):
        for i in range(nu if wrapu else nu-1):
            ids=[ix+j*nu+i,ix+j*nu+(i+1)%nu,ix+((j+1)%nv)*nu+(i+1)%nu,ix+((j+1)%nv)*nu+i]
            if normal is not None:
                a,b,c,d=[B.vertices[k] for k in ids]
                norm=(c-a).cross(d-b)
                if callable(normal):
                    flip=norm.dot(V(normal((a+b+c+d)/4)))<0
                elif flip==None and norm.length>1e-9:
                    flip=norm.dot(V(normal))<0
            B.face(ids[::-1] if flip else ids,smooth)
def fan(m,ps,normal,smooth=False,center=None):
    if len(ps)<3:return
    ps=[V(p) for p in ps]
    center=V(center) if center is not None else sum(ps,V((0,0,0)))/len(ps)
    B=batches[m];ix=len(B.vertices)
    B.vertices.extend([center]+ps)
    sign=0
    for i in range(len(ps)):
        sign+=(ps[i]-center).cross(ps[(i+1)%len(ps)]-center).dot(V(normal))
    for i in range(len(ps)):
        ids=[ix,ix+i+1,ix+(i+1)%len(ps)+1]
        B.face(ids[::-1] if sign<0 else ids,smooth)

def tube(m,ps,r,n=6,up=(0,0,1),loop=False,caps=False):
    ps=[V(p) for p in ps]
    axes=[]
    for i,p in enumerate(ps):
        a=ps[i-1] if loop or i else p
        b=ps[(i+1)%len(ps)] if loop or i<len(ps)-1 else p
        t=normalize(b-a)
        u=V(up)
        if abs(t.dot(u.normalized()))>.997:
            u=V((0,1,0)) if abs(t.y)<.9 else V((1,0,0))
        x=normalize(t.cross(u))
        y=normalize(t.cross(x))
        axes.append((x,y))
    angles=span(0,TAU,n)[:-1]
    def fn(a,i):
        x,y=axes[i]
        rad=r(i) if callable(r) else r
        return ps[i]+rad*(x*cos(a)+y*sin(a))
    grid(m,angles,range(len(ps)),fn,None,True,True,loop)
    if caps:
        for i,v in [(0,ps[0]-ps[1]),(len(ps)-1,ps[-1]-ps[-2])]:
            fan(m,[fn(a,i) for a in angles],v)
def orb(m,c,r,n=12,k=7):
    def fn(u,v):
        return (c[0]+r[0]*cos(u)*cos(v),c[1]+r[1]*sin(u)*cos(v),c[2]+r[2]*sin(v))
    grid(m,span(0,TAU,n)[:-1],span(-pi/2+.01,pi/2-.01,k),fn,None,True,True)
def solid(m,ps,ps2,n1,n2):
    fan(m,ps,n1);fan(m,ps2,n2)
    mid=sum((V(p) for p in ps+ps2),V((0,0,0)))/(len(ps)+len(ps2))
    grid(m,list(range(len(ps))),[ps,ps2],lambda i,s:s[i],lambda p:p-mid,False,True)
def assemble(name,parent=None,center=(0,0,0)):
    objs=[]
    for m,b in batches.items():
        if len(b.faces)==0:continue
        mesh=bpy.data.meshes.new(name+' • '+m.name)
        mesh.from_pydata(b.vertices,[],b.faces)
        mesh.materials.append(m)
        mesh.polygons.foreach_set('use_smooth',b.smooth)
        mesh.update()
        if m==paint:
            # Weld only coincident loft edges so adjacent skin patches share
            # normals. Deliberate panel breaks remain separate.
            bm=bmesh.new()
            bm.from_mesh(mesh)
            bmesh.ops.remove_doubles(bm,verts=list(bm.verts),dist=.00003)
            bm.normal_update()
            bm.to_mesh(mesh)
            bm.free()
            mesh.update()
        obj=bpy.data.objects.new(name+' • '+m.name,mesh)
        collection.objects.link(obj)
        obj.parent=parent
        obj.location=center
        objs.append(obj)
    batches.clear()
    return objs

# Continuous body, with wheel wells physically cut into both flanks.
def belt(q):
    u=(q+L)/(2*L)
    return (1.106 if suv else .982)+.076*sin(pi*(.06+u*.91))-(.104 if suv else .118)*ramp(.025,L,q) - .038*ramp(-L+.32,-L,q)
def shoulder(q,z):
    f=clamp((z-low)/(belt(q)-low))
    x=half-.032*(q/L)**4
    x-=.036*ramp(1.91,L,q)+.015*ramp(-1.98,-L,q)
    x-=.068*ramp(.28,0,f)+.095*(1-sqrt(1-clamp((f-.81)/.19)**2))
    x-=.054*(1-sqrt(1-clamp((abs(q)-L+.265)/.265)**2))
    x+=.016*exp(-((f-.79)/.048)**2)-.014*exp(-((f-.60)/.138)**2)
    x+=.011*exp(-((f-.225)/.108)**2)
    x+=.024*max(exp(-((q-a)/.56)**2) for a in axles)
    return x
def warp(q,x,z):
    sign=1 if q>0 else -1
    fac=ramp(1.975,L,q*sign)
    pinch=.035*ramp(low+.21,low,z)+.027*ramp(.75,belt(q),z)
    return q-sign*fac*((.17 if sign>0 else .135)*abs(x)**4+pinch)
def flank(s,q,z,d=0):
    x=shoulder(q,z)*s
    return V((x+d*s,warp(q,x,z),z))
def roof_base(q,u):
    z=belt(q)+(.046 if suv else .053)*(1-u*u)
    z+=.017*exp(-((abs(u)-.659)/.134)**2)*ramp(.85,1.34,q)
    x=u*shoulder(q,belt(q))
    return V((x,warp(q,x,z),z))
def opening(q):
    d=min(abs(q-a) for a in axles)
    if d<Rwell:return R+sqrt(max(0,Rwell*Rwell-d*d))
    return mix(R,low,clamp((d-Rwell)/.026))
def draw_shell():
    qv=seq(-L,2,-L+.014,4,-L+.17)
    for a in axles:
        qa=a-Rwell-.026
        qv+=span(qv[-1],qa,max(2,round((qa-qv[-1])/.085)))[1:]
        qv+= [qa+.012]+[a-Rwell*cos(t) for t in span(0,pi,24)]
        qv+=[a+Rwell+.014,a+Rwell+.026]
    qv+=span(qv[-1],L-.17,5)[1:]+seq(L-.17,4,L-.014,2,L)[1:]
    lh=[0,.052,.144,.213,.308,.47,.626,.724,.776,.808,.877,.939,.979,.996,1]
    for s in [-1,1]:
        norm=(s,0,0)
        def point(q,f):
            z=mix(opening(q),belt(q),f)
            return flank(s,q,z)
        grid(paint,qv,lh,point,norm)
        grid(matte,qv,[0,.12],lambda q,k:flank(s,q,opening(q)+k*.03,-k),(0,0,-1))
        grid(gap,qv,[.12,.33],lambda q,k:flank(s,q,opening(q)+k*.03,-k),(0,0,-1))
        for a in axles:
            path=[(a-Rwell-.026,low),(a-Rwell-.012,.5*(low+R))]
            path+=[(a-Rwell*cos(t),R+Rwell*sin(t)) for t in span(0,pi,32)]
            path+=[(a+Rwell+.012,.5*(low+R)),(a+Rwell+.026,low)]
            def edge(i,k):
                q,z=path[i]
                t=pi*clamp((i-2)/32)
                w=k*(.06 if suv else .027)
                return flank(s,q-w*cos(t),z+w*sin(t),.003+.009*sin(k*pi)**.7)
            grid(matte if suv else paint,range(len(path)),[0,.10,.37,.77,1],edge,norm)
            tube(smoke if suv else paint,[edge(i,.15) for i in range(len(path))],.006,5,norm)
            fan(gap,[flank(s,q,z,-.27) for q,z in path]+[flank(s,a,.105,-.27)],norm)
        st=axles[0]+Rwell+.019;en=axles[1]-Rwell-.019
        def valance(q,h):
            m,d=h
            return flank(s,q,m,d)
        grid(matte if suv else paint,span(st,en,28),[(low+.095,.005),(low+.03,.018),(low-.018,.022),(low-.034,-.016),(low,-.125)],valance,norm)
        for q,dx in [(st,-1),(en,1)]:
            fan(matte,[valance(q,d) for d in [(low+.095,.005),(low+.03,.018),(low-.018,.022),(low-.034,-.016),(low,-.125)]],(0,dx,0))
        tube(silver,[flank(s,q,low+.092,.008) for q in span(st+.038,en-.038,22)],.011,7,norm)
        tube(smoke,[flank(s,q,low+.061,.021) for q in span(st+.05,en-.05,21)],.009,5,norm)
    crosses=[-1,-.968,-.909,-.79,-.703,-.644,-.53,-.347,0,.347,.53,.644,.703,.79,.909,.968,1]
    grid(paint,crosses,qv,lambda u,q:roof_base(q,u),(0,0,1))
    grid(gap,[-.715,.715],[-L+.12,L-.12],lambda x,q:(x,q,low),(0,0,-1))
    for e in [-1,1]:
        q=e*L
        def cap(u,k):
            z=mix(low,belt(q),k)
            x=u*shoulder(q,z)
            z+=(roof_base(q,u).z-belt(q))*ramp(.74,1,k)
            return (x,warp(q,x,z),z)
        grid(paint,crosses,lh,cap,(0,e,0))

def draw_doors():
    for s in [-1,1]:
        norm=(s,0,0)
        def line(m,points,r=.0035,d=.005):
            values=[]
            for (q,z),(q2,z2) in zip(points,points[1:]):
                n=max(1,round(max(abs(q2-q),abs(z2-z))/(.009 if max(z,z2)>belt(q)-.08 else .034)))
                values+=[flank(s,mix(q,q2,f),mix(z,z2,f),d) for f in span(0,1,n)[:-1]]
            tube(m,values+[flank(s,*points[-1],d)],r,4,norm)
        # Wide front doors and a generous rear opening that traces the arch.
        seam=-.145 if suv else -.205
        end=-1.489 if suv else -1.574
        front=.998 if suv else 1.077
        level=low+.128
        line(gap,[(seam,belt(seam)-.004),(seam+.017,.77),(seam+.009,level)])
        line(gap,[(front,belt(front)),(front-.022,.776),(front-.023,level+.11),(front-.038,level+.026),(front-.085,level),
                  (axles[0]+Rwell+.14,level),(axles[0]+Rwell+.106,level+.036),(axles[0]+Rwell+.09,R+.12),(axles[0]+Rwell+.032,R+.253),
                  (axles[0]+Rwell-.093,R+.405),(end+.095,R+Rwell+.075),(end+.012,belt(end)-.061),(end,belt(end))],.0034)
        for q in [seam+.217, end+.255]:
            z=belt(q)-(.158 if suv else .129)
            def handle(u,v):
                return flank(s,q+u,z+v,.009)
            outline=rect(0,0,.217,.047,.026,4)
            fan(smoke,[handle(*pt) for pt in outline],norm,True,flank(s,q,z,.006))
            tube(silver,[flank(s,q+t,z+.003+.002*sin(t*22),.016+.015*(1-(t/.092)**4)) for t in span(-.093,.093,10)],.012,8,norm,caps=True)
            orb(gap,flank(s,q+.06,z+.004,.046),(.003,.005,.005),8,4)
        # Character lines and front fender vents.
        line(silver if not suv else paint,[(q,belt(q)-.123) for q in span(-L+.235,L-.34,20)],.0047,.004)
        if suv:
            for i in range(3):
                q=1.038+.035*i
                line(smoke,[(q,.808),(q+.04,.955)],.012,.014)
                line(silver,[(q+.012,.818),(q+.052,.962)],.005,.019)
        else:
            line(silver,[(1.1,.844),(1.21,.838),(1.377,.826)],.009,.012)
        # Shutlines wrap around hood and trunk.
        for a,b in [(1.06,L),(-L,-1.937 if not suv else -2.341)]:
            if b<=a:continue
            tube(gap,[roof_base(q,s*(.79+.09*(q-a)/(b-a) if q>0 else .751+.022*(q-a)/(b-a)))+V((0,0,.001)) for q in span(a,b,23)],.0036,5)

def cabrange(t):
    return (mix(-2.324,-1.955,t) if suv else mix(-1.949,-.993,t),
            mix(1.113,.312,t) if suv else mix(1.197,.269,t))
def cab(q,t,s,d=0):
    x=mix(.888 if suv else .855,.748 if suv else .703,t)+.027*sin(t*pi)
    x-=(.038 if suv else .063)*ramp(-.92,-2.31,q)+.031*ramp(.12,1.2,q)
    ht=(1.726 if suv else 1.417)-(.035 if suv else .071)*(q+.62)**2/2.08
    z=mix(belt(q)-.041,ht,t)+.019*sin(t*pi)
    return V((s*(x+d),q,z))
def glassface(e,u,t,d=0):
    q=cabrange(t)[1 if e>0 else 0]
    b=cab(q,t,1)
    bow=(1-u*u)
    bulge=(.122 if e>0 else (.04 if suv else .125))*(1-.76*t)
    return V((b.x*u,q+e*(bow*bulge+d),b.z+(.057 if suv else .064)*bow))
def roof(u,k,off=0):
    a,b=cabrange(1)
    q=mix(a,b,k)
    p=cab(q,1,1)
    v1=glassface(-1,u,1); v2=glassface(1,u,1)
    return V((p.x*u, mix(v1.y,v2.y,k),p.z+(.057 if suv else .064)*(1-u*u)+off))
def draw_cab():
    ts=[0,.045,.077,.102,.14,.22,.35,.5,.68,.81,.91,.958,.995,1]
    for s in [-1,1]:
        norm=(s,0,0)
        grid(paint,span(0,1,21),ts,lambda f,t:cab(mix(*cabrange(t),f),t,s),norm)
        def panels(t):
            a,b=cabrange(t)
            pillar=mix(-.145,-.228,t) if suv else mix(-.205,-.296,t)
            back=mix(-1.46,-1.334,t) if suv else mix(-1.574,-.926,t)
            return ([(a+.085+.065*ramp(.44,.08,t),back-.035)] if suv else [])+[(back+.037,pillar-.067),(pillar+.061,b-.073)]
        thickness=.009
        def window(t,f,index,d=thickness,rounded=True):
            a,b=panels(t)[index]
            inset=(.042*ramp(.79,.916,t)+.02*ramp(.184,.099,t)) if rounded else 0
            return cab(mix(a+inset,b-inset,f),t,s,d)
        count=len(panels(.1))
        tg=seq(.099,2,.193,6,.786,3,.923)
        def surround(t,f,d):
            ps=panels(t)
            off=.065*ramp(.82,.945,t)+.035*ramp(.15,.072,t)
            return cab(mix(ps[0][0]-.025+off,ps[-1][1]+.018-off,f),t,s,d)
        ts2=seq(.069,3,.175,7,.822,3,.95)
        grid(smoke,span(0,1,12),ts2,lambda f,t:surround(t,f,.005),norm)
        edge=[surround(t,0,.014) for t in ts2]+[surround(.95,f,.014) for f in span(0,1,22)[1:]]+[surround(t,1,.014) for t in ts2[::-1][1:]]+[surround(.069,f,.014) for f in span(1,0,29)[1:-1]]
        tube(silver,edge,.013 if not suv else .011,6,norm,loop=True)
        for idx in range(count):
            grid(glass,span(0,1,9),tg,lambda f,t:window(t,f,idx),norm)
            border=[window(t,0,idx,.011) for t in tg]+[window(.923,f,idx,.011) for f in span(0,1,10)[1:]]+[window(t,1,idx,.011) for t in tg[::-1][1:]]+[window(.099,f,idx,.011) for f in span(1,0,10)[1:-1]]
            tube(gap,border,.006,4,norm,loop=True)
        # A separate polished band around the rear quarter-light.
        if not suv:tube(silver,[cab(-1.35+.5*t,t,s,.013) for t in tg if t<.796],.006,6,norm)
        # Wing mirror, painted shell and separate repeater strip.
        q=.842 if suv else .897
        z=belt(q)+.131
        tube(smoke,[(s*.845,q-.01,z-.102),(s*.915,q+.005,z-.07),(s*.939,q-.03,z-.013)],.024,9,(0,1,0))
        orb(smoke,(s*.967,q-.03,z-.012),(.103,.078,.056),16,8)
        orb(paint,(s*.966,q-.021,z+.009),(.105,.082,.047),18,8)
        orb(silver,(s*.974,q-.104,z-.003),(.077,.007,.036),14,6)
        tube(lamp,[(s*(.962+.105*cos(t)),q-.021+.082*sin(t),z-.001) for t in span(.08,1.58,10)],.0045,5,(0,0,1))
    for e in [-1,1]:
        n=(0,e,.6)
        # Continuous roof-side surface, black perimeter frit, reflective glass.
        grid(paint,span(-1,1,18),ts,lambda u,t:glassface(e,u,t),n)
        for mat,w,d,lo,hi in [(smoke,.957,.004,.061,.967),(glass,.938,.011,.087,.937)]:
            vals=seq(lo,3,.21,6,.825,3,hi)
            def win(u,t):
                corner=.065*ramp(.78,hi,t)+.026*ramp(.22,lo,t)
                return glassface(e,(w-corner)*u,t,d)
            grid(mat,span(-1,1,18),vals,win,n)
        if e>0 or suv:
            for q0 in ([-.38,.32] if e>0 else [0]):
                tube(matte,[glassface(e,q0+f,.146+.052*f,.019) for f in span(-.344,.31,9)],.009,5,(0,e,0))
                tube(gap,[glassface(e,q0+f,.154+.078*f,.025) for f in span(-.369,.45,10)],.011,6,(0,e,0))
                pivot=glassface(e,q0-.281,.086,.028)
                tube(matte,[pivot,glassface(e,q0-.146,.133,.036),glassface(e,q0+.05,.16,.03)],.012,6,(0,e,0))
                orb(smoke,pivot,(.022,.024,.021),9,5)
    grid(paint,span(-1,1,18),span(0,1,16),lambda u,k:roof(u,k),(0,0,1))
    for mat,off,xmax,a,b in [(smoke,.003,.815,.148,.969),(glass,.007,.786,.17,.953)]:
        grid(mat,span(-xmax,xmax,16),span(a,b,12),lambda u,k:roof(u,k,off),(0,0,1))
    tube(gap,[roof(u,.493,.009) for u in span(-.785,.785,24)],.006,5)
    if suv:
        for s in [-1,1]:
            def rail(k,h=0):return roof(.884*s,k,.037+h+.018*sin(pi*k))
            for c in [.071,.813]:
                tube(matte,[roof(s*.884,c,-.019),rail(c)],.026,8,(0,1,0))
            qs=span(.043,.864,15)
            tube(smoke,[rail(k,-.011) for k in qs],.022,8,(s,0,0),caps=True)
            tube(alloy,[rail(k) for k in qs],.019,9,(s,0,0),caps=True)
        def visor(u,h,off=0):
            p=roof(u,0)
            return (p.x*(1+.06*h),p.y-.229*h+.033+u*u*.046,p.z+.013+off-.017*h)
        us=span(-1,1,24)
        grid(smoke,us,[0,.23,.69,1],lambda u,h:visor(u,h),(0,0,1))
        grid(smoke,us,[0,1],lambda u,h:visor(u,h,-.046),(0,0,-1))
        grid(smoke,us,[-.046,0],lambda u,h:visor(u,1,h),(0,-1,0))
        for s in [-1,1]:grid(smoke,[0,1],[-.046,0],lambda k,h:visor(s,k,h),(s,0,0))
        tube(stop,[visor(u,1.017,-.026) for u in span(-.355,.355,16)],.008,6,(0,1,0))
    else:
        tube(stop,[glassface(-1,u,.176,.018) for u in span(-.255,.255,16)],.008,6,(0,-1,0))
    # Shark fin, tapering to the back.
    v=roof(0,.078,.002)
    grid(smoke,span(0,TAU,12)[:-1],span(0,1,4),lambda t,f:v+V((.036*cos(t)*(1-.92*f),.101*sin(t)*(1-.947*f)-.067*f,.069*f)),None,True,True)

# The badges are constructed with a small geometric line alphabet. No fonts,
# textures or external files are needed for export.
strokes={
    "A":[[(0,0),(.455,1),(.545,1),(1,0)],[(.2,.4),(.8,.4)]],
    "T":[[(0,1),(1,1)],[(.5,1),(.5,0)]],
    "L":[[(0,1),(0,0),(1,0)]],
    "S":[[(1,.91),(.84,1),(.2,1),(0,.83),(.07,.64),(.895,.386),(1,.179),(.78,0),(.145,0),(0,.12)]],
    "R":[[(0,0),(0,1),(.75,1),(1,.857),(1,.633),(.792,.517),(0,.517)],[(.493,.517),(1,0)]],
    "E":[[(1,1),(0,1),(0,0),(1,0)],[(0,.5),(.77,.5)]],
    "G":[[(.957,.849),(.782,1),(.23,1),(0,.79),(0,.207),(.225,0),(.727,0),(1,.213),(1,.486),(.527,.486)]],
    "N":[[(0,0),(0,1),(1,0),(1,1)]],
    "V":[[(0,1),(.5,0),(1,1)]],
    "8":[[(.177,.49),(0,.622),(0,.841),(.234,1),(.766,1),(1,.841),(1,.622),(.823,.49),(.177,.49),(0,.355),(0,.167),(.234,0),(.766,0),(1,.167),(1,.355),(.823,.49)]],
    "1":[[(.074,.698),(.511,1),(.511,0)],[(.107,0),(.94,0)]],
    "2":[[(0,.767),(.094,.916),(.224,1),(.75,1),(.98,.82),(.98,.684),(.775,.488),(0,.106),(0,0),(1,0)]],
    "X":[[(0,0),(1,1)],[(0,1),(1,0)]],
    " ":[]
}
def facept(e,x,z,d=0):return V((x,warp(e*L,x,z)+.73*d*e,z))
def skin(e,m,p,d,edge=None,er=.01,n=2):
    # A raised, curved inlay projected onto the bumper.
    xy=[V(a) for a in p]
    if max(a.x for a in xy)-min(a.x for a in xy)<.276:n=1
    center=sum(xy,V((0.,0.)))/len(xy)
    norm=(0,e,0)
    def fn(i,t):return facept(e,*center.lerp(xy[i],t),d)
    fan(m,[fn(i,1/n) for i in range(len(p))],norm,True,facept(e,*center,d))
    if n>=2:grid(m,range(len(p)),span(1/n,1,n-1),fn,norm,True,True)
    if edge:
        tube(edge,[facept(e,*a,d+.004) for a in p],er,6,norm,True)
    if abs(d)>.011:
        grid(m,range(len(p)),[-.009,d],lambda i,k:facept(e,*p[i],k),lambda q:(q.x-center.x,0,q.z-center.y),True,True)
def bar(e,m,p,d=.018,r=.009,n=6):
    tube(m,[facept(e,*a,d) for a in p],r,n,(0,e,0))
def panel(e,m,pts,d,edge=None,er=.01,r=.019,n=3):
    skin(e,m,rounded(pts,r),d,edge,er,n)
def stripe(e,m,f,h,d,edge=None,er=.006):
    refs=span(-1,1,38)
    grid(m,refs,span(-.5,.5,5),lambda u,v:facept(e,*f(u,v*h),d),(0,e,0))
    if edge is not None:
        for s in [-.5,.5]:
            bar(e,edge,[f(u,s*h) for u in refs],d+.004,er)
def word(e,m,text,z,w,h,pitch,d,r,cx=0):
    for j,c in enumerate(text):
        x=(j-(len(text)-1)/2)*pitch
        for path in strokes[c]:
            bar(e,m,[(cx-(x+w*(u-.5))*e,z+(v-.5)*h) for u,v in path],d,r,6)
def sigil(e,z,r,d):
    skin(e,smoke,arc2(0,z,r*1.17,r),d,silver,.0047,1)
    bar(e,gold,[(u*r,z+v*r) for u,v in [(-.847,-.283),(-.426,.302),(-.229,.121),(.078,.623),(.843,-.292),(-.846,-.292)]],d+.011,.0054)
    bar(e,silver,[(-.43*r,z-.511*r),(.43*r,z-.511*r)],d+.013,.003)
def plate(e,z,d):
    skin(e,gap,rect(0,z,.512,.154,.021),d,silver,.0048)
    skin(e,smoke,rect(0,z,.468,.121,.017),d+.007,alloy,.0024)
    word(e,ivory,'ATLAS' if suv else 'REGENT',z,.043,.067,.071 if suv else .066,d+.015,.0049)
    for s in [-1,1]:
        orb(silver,facept(e,s*.244,z,d+.004),(.005,.008,.005),8,5)

def draw_corners():
    # Wrap the lenses and protective lower bumpers around the curved corners.
    # Their taper is tied to each arch rather than a rectangular end plate.
    for s in [-1,1]:
        norm=(s,0,0)
        for e in [-1,1]:
            start=abs(axles[1 if e>0 else 0])+Rwell+.027
            end=L
            ztop=(.463 if e>0 else .456) if suv else (.309 if e>0 else .332)
            def lower(f,v):
                q=e*mix(start,end,f)
                h=mix(low+.109,ztop,ramp(.22,.976,f))
                return flank(s,q,mix(low-.01,h,v),.007+.002*sin(v*pi))
            fs=seq(0,8,.832,4,.974,3,1)
            grid(matte,fs,[0,.1,.35,.58,.83,1],lower,norm)
            tube(smoke if suv else silver,[lower(f,.946) for f in fs],.008,6,norm)
            tube(smoke,[lower(f,.048) for f in fs],.01,6,norm)
            z=(.864 if suv else .76) if e>0 else (.931 if suv else .78)
            width=(.071 if e>0 else .083) if suv else (.076 if e>0 else .106)
            def lens(f,v,d=.012):
                q=e*(L-f*(.265 if e>0 else .292))
                rise=(.05 if e>0 else .022)*f
                return flank(s,q,z+rise+v*width*(1-f**1.5),d)
            us=seq(0,3,.088,6,.99)
            grid(glass if e>0 else ruby,us,[-1,-.57,0,.57,1],lambda u,v:lens(u,v,.015),norm)
            tube(smoke,[lens(u,.988,.015) for u in us],.009,5,norm)
            tube(smoke,[lens(u,-.986,.015) for u in us],.009,5,norm)
            tube(lamp if e>0 else stop,[lens(u,.42,.02) for u in us[:-1]],.0062,5,norm)
            tube(silver if e>0 else smoke,[lens(u,-.893,.015) for u in us],.005,5,norm)
            # Gap between bumper and fender follows the edge of the light.
            tube(gap,[flank(s,e*(L-.263-.098*u),z-.542*u,.004) for u in span(0,1,15)],.003,4,norm)
def draw_rear():
    e=-1
    if suv:
        # Dark tail panel and a continuous pair of thin red LED arcs.
        stripe(e,smoke,lambda u,v:(u*.892,.925+.033*u*u+v*(.847+.26*abs(u))),.149,.015,silver,.0046)
        for s in [-1,1]:
            def wing(p):return [(s*x,z) for x,z in p]
            panel(e,ruby,wing([(.446,.889),(.861,.875),(.903,.914),(.888,1.018),(.477,.982)]),.025,smoke,.009,.022)
            for j in range(3):
                x=.561+.105*j
                bar(e,stop,wing([(x,.96+.016*j),(x+.044,.923+.004*j),(x+.081,.923+.004*j)]),.04,.009,7)
            bar(e,stop,wing([(.055,.948),(.28,.947),(.475,.955),(.704,.98),(.869,1.0),(.874,.913),(.853,.894),(.573,.898)]),.044,.0095,7)
            bar(e,lamp,wing([(.533,.874),(.716,.87)]),.033,.0065)
            bar(e,gap,wing([(.772,.865),(.78,.745),(.782,.651),(.736,.518),(.706,.487),(.56,.476),(.00,.476)]),.004,.004)
        sigil(e,.931,.062,.044)
        word(e,silver,"ATLAS",.773,.051,.045,.123,.02,.0041)
        panel(e,smoke,[(-.386,.706),(.386,.706),(.321,.51),(-.321,.51)],.008,paint,.012,.036)
        plate(e,.607,.027)
        stripe(e,matte,lambda u,v:(u*.897,.318+.029*u*u+v),.206,.013,smoke,.010)
        stripe(e,alloy,lambda u,v:(u*.472,.271-.019*u*u+v),.092,.033)
        for x in [-.325,-.21,-.086,.086,.21,.325]:bar(e,smoke,[(x,.258),(x,.281)],.039,.004)
    else:
        # Sculpted faceted lamps set in separate bright surrounds.
        for s in [-1,1]:
            def wing(p):return [(s*x,z) for x,z in p]
            panel(e,smoke,wing([(.603,.908),(.845,.927),(.89,.879),(.882,.636),(.846,.606),(.676,.618),(.636,.659)]),.018,silver,.009,.037)
            panel(e,ruby,wing([(.635,.892),(.841,.91),(.869,.873),(.856,.647),(.679,.639),(.652,.671)]),.028,None,.004,.03)
            for j in range(3):
                x=.677+.067*j
                bar(e,stop,wing([(x,.869+.004*j),(x+.003,.787),(x+.014,.691)]),.039,.009)
                bar(e,ruby,wing([(x+.019,.855),(x+.033,.703)]),.042,.006)
            bar(e,stop,wing([(.643,.877),(.826,.896),(.852,.877),(.849,.679),(.831,.651),(.69,.656),(.674,.669)]),.041,.007)
            bar(e,lamp,wing([(.689,.693),(.826,.689)]),.044,.005)
            bar(e,gap,wing([(.581,.942),(.61,.868),(.634,.698),(.593,.522),(.51,.482),(.34,.479),(0,.479)]),.006,.004)
        sigil(e,.892,.052,.015)
        word(e,silver,"REGENT",.797,.048,.04,.093,.019,.0042)
        bar(e,silver,[(x,.734+.029*x*x) for x in span(-.608,.608,25)],.021,.012,8)
        panel(e,paint,[(-.387,.694),(.387,.694),(.336,.5),(-.336,.5)],.012,None,.007,.024)
        plate(e,.603,.021)
        stripe(e,matte,lambda u,v:(u*.881,.25+.015*u*u+v),.155,.018,smoke,.007)
        bar(e,silver,[(x,.36+.041*x*x) for x in span(-.869,.869,33)],.017,.011,7)
        # The trailing edge is lifted by a fine polished trim.
        bar(e,silver,[(x,.951+.031*(1-(x/.778)**2)) for x in span(-.788,.788,40)],.011,.006)
    for s in [-1,1]:
        z=.32 if suv else .254
        skin(e,gap,rect(s*.684,z,.281,.097,.032,5),.041,silver,.011)
        skin(e,matte,rect(s*.684,z,.254,.078,.023,4),.045,smoke,.007)
        for j in [-1,1]:
            skin(e,gap,rect(s*.684+j*.057,z,.10,.056,.018,3),.053,None,.004,1)
        z=.484 if suv else .434
        skin(e,ruby,rect(s*.755,z,.204,.038,.015),.017,smoke,.0054)
        bar(e,stop,[(s*.679,z),(s*.832,z)],.025,.0042)
        for x in [.447,.859]:
            orb(matte,facept(e,s*x,z-.02,.01),(.012,.005,.012),10,6)

def draw_front():
    e=1
    if suv:
        panel(e,gap,[(-.493,.98),(.493,.98),(.527,.876),(.431,.562),(-.431,.562),(-.527,.876)],.023,alloy,.019,.063,6)
        panel(e,smoke,[(-.46,.952),(.46,.952),(.487,.863),(.406,.596),(-.406,.596),(-.487,.863)],.031,None,.009,.045,5)
        # Repeating fishbone grille, each fin slightly raised from the substrate.
        for j in range(-7,8):
            for k in range(5):
                x=(j+.5*(k%2))*.067;z=.632+k*.065
                if abs(x)+.029>.416+.24*(z-.596):continue
                bar(e,alloy,[(x-.03,z+.015),(x,z-.012),(x+.03,z+.015)],.043,.0047,5)
                bar(e,matte,[(x-.03,z+.015),(x,z+.047),(x+.03,z+.015)],.04,.005,5)
        bar(e,silver,[(x,.799+.046*x*x) for x in span(-.484,.484,24)],.045,.011)
        sigil(e,.803,.089,.055)
        stripe(e,matte,lambda u,v:(u*.905,.343+v+.022*u*u),.238,.011,smoke,.009)
        panel(e,gap,[(-.441,.469),(.441,.469),(.487,.311),(-.487,.311)],.03,alloy,.013,.041)
        plate(e,.457,.049)
        stripe(e,alloy,lambda u,v:(u*.642,.263+.046*u*u+v),.052,.045)
    else:
        panel(e,gap,[(-.386,.839),(.386,.839),(.43,.738),(.401,.331),(-.401,.331),(-.43,.738)],.024,silver,.026,.053,6)
        for j in range(-13,14):
            x=j*.0275
            top=.816-.036*abs(j/13)**5
            bar(e,alloy,[(x*.945,.355),(x,.623),(x*.94,top)],.049,.0075,6)
            bar(e,silver,[(x*.945-.003,.381),(x-.003,.631),(x*.94-.003,top)],.056,.0033,5)
        bar(e,silver,[(-.369,.844),(-.182,.851),(0,.858),(.182,.851),(.369,.844)],.04,.011)
        sigil(e,.69,.078,.062)
        plate(e,.447,.069)
        stripe(e,smoke,lambda u,v:(u*.881,.236+.035*u*u+v),.082,.018,silver,.008)
        tube(silver,[roof_base(q,0)+V((0,0,.003)) for q in span(1.342,L-.104,28)],.006,6)
    for s in [-1,1]:
        def wing(p):return [(s*x,z) for x,z in p]
        x=.526 if suv else .448
        z=.775 if suv else .682
        pts=[(x,z+.148),(x+.058,z+.173),(.841,z+.155),(.884,z+.107),(.848,z-.006),(x+.047,z-.012)]
        panel(e,gap,wing(pts),.021,smoke,.012,.024)
        panel(e,glass,wing([(u-.005,v-.012) for u,v in pts]),.027,None,.002,.024)
        for k in range(3):
            a=x+.079+k*(.108 if not suv else .089)
            for mat,r,d in [(silver,.046,.036),(smoke,.038,.041),(lamp,.027,.051)]:
                skin(e,mat,arc2(s*a,z+.069,r,r*.852,14),d,None,.003,1)
        bar(e,lamp,wing([(x+.02,z+.13),(x+.073,z+.148),(.837,z+.127),(.861,z+.099),(.845,z+.025)]),.055,.009,7)
        bar(e,lamp,wing([(x+.033,z+.112),(x+.052,z+.012),(.798,z+.011)]),.056,.0066)
        if suv:
            panel(e,smoke,wing([(.591,.655),(.849,.682),(.877,.362),(.825,.301),(.552,.341)]),.028,matte,.016,.044)
            for j in range(3):bar(e,alloy,wing([(.61,.419+j*.066),(.828,.429+j*.066)]),.045,.007)
            bar(e,lamp,wing([(.64,.619),(.801,.629),(.821,.599),(.821,.493)]),.056,.012)
        else:
            panel(e,smoke,wing([(.468,.556),(.844,.612),(.862,.377),(.784,.323),(.469,.325)]),.019,silver,.011,.039)
            for j in range(4):bar(e,alloy,wing([(.504,.377+j*.044),(.811,.394+j*.046)]),.043,.006)
            bar(e,lamp,wing([(.664,.527),(.783,.544),(.805,.525)]),.049,.009)

def wheel_mesh(s):
    # Local axis +X. Geometry is shared by the front and rear axles.
    w=.141 if suv else .129
    def point(x,r,a):return (s*x,r*cos(a),r*sin(a))
    def turn(m,p,n=48,smooth=True):
        # Profiles are traversed clockwise in (outward, radial) coordinates.
        if s<0:p=p[::-1]
        grid(m,span(0,TAU,n)[:-1],p,lambda a,k:point(k[0],k[1],a),None,smooth,True)
    def ring(m,x,r,h,t,n=32):
        turn(m,[(x-h,r-t),(x-h,r+t),(x+h,r+t),(x+h,r-t),(x-h,r-t)],n)
    rw=.295 if suv else .273
    prof=[(-w*.948,rw-.011),(-w,rw+.015),(-w,R-.05),(-w*.945,R-.016),(-w*.826,R-.003)]
    for k in [-.66,-.239,.239,.66]:
        x=k*w
        prof.extend([(x-.007,R),(x-.004,R-.007),(x+.004,R-.007),(x+.007,R)])
    prof.extend([(w*.826,R-.003),(w*.96,R-.017),(w,R-.049),(w,rw+.041),(w-.003,rw+.033),(w,rw+.023),(w-.006,rw-.003),(-w*.948,rw-.011)])
    turn(rubber,prof,56)
    ring(smoke,w-.001,rw+.026,.0015,.003,36)
    # Anodised inner barrel, polished rim faces.
    turn(smoke,[(-w*.87,.0001),(-w*.87,rw+.009),(w-.007,rw+.009),(w+.002,rw-.011),(w-.008,rw-.021),(-w*.84,rw-.021),(-w*.84,.0001)])
    turn(silver,[(w-.005,rw+.011),(w+.001,rw+.011),(w+.004,rw+.004),(w+.004,rw-.008),(w-.004,rw-.013)])
    inner=w-.059
    turn(alloy,[(inner-.018,.0001),(inner-.018,rw-.039),(inner,rw-.039),(inner,.0001)],36)
    ring(smoke,inner+.001,.105,.002,.007)
    for j in range(22):
        a=j*TAU/22
        p=[(s*(inner+.002),(.777*rw)*cos(a)+.005*cos(t),(.777*rw)*sin(a)+.005*sin(t)) for t in span(0,TAU,6)[:-1]]
        fan(smoke,p,(s,0,0))
    # Radial disk caliper.
    def sector(m,x1,x2,pattern):
        p1=[point(x1,r,a) for r,a in pattern];p2=[point(x2,r,a) for r,a in pattern]
        solid(m,p1,p2,(-s,0,0),(s,0,0))
    sector(red,inner-.03,inner+.018,[(rw*.633,2.553),(rw*.847,2.58),(rw*.894,2.765),(rw*.87,3.078),(rw*.848,3.235),(rw*.645,3.24)])
    for j in range(5 if suv else 12):
        a=j*TAU/(5 if suv else 12)
        if suv:
            for h in [-1,1]:
                sector(smoke,w-.034,w-.005,[(r*rw,a+k*h) for r,k in [(.176,.012),(.386,.227),(.943,.39),(.992,.151),(.611,.066),(.387,.009)]])
                sector(silver,w-.006,w+.002,[(r*rw,a+k*h) for r,k in [(.205,.022),(.416,.149),(.961,.342),(.968,.244),(.611,.1),(.388,.008)]])
                sector(alloy,w-.005,w,[(r*rw,a+k*h) for r,k in [(.57,.078),(.944,.174),(.947,.124),(.7,.065)]])
        else:
            sector(smoke,w-.035,w-.008,[(r*rw,a+k) for r,k in [(.167,-.181),(.967,-.128),(.98,.182),(.41,.22),(.188,.191)]])
            sector(silver,w-.012,w+.003,[(r*rw,a+k) for r,k in [(.178,-.098),(.442,-.022),(.976,-.084),(.976,.056),(.426,.118),(.177,.119)]])
            sector(alloy,w-.014,w,[(r*rw,a+k) for r,k in [(.326,.133),(.936,.079),(.977,.143),(.383,.206)]])
    turn(alloy,[(w-.03,.001),(w-.03,.077),(w+.003,.077),(w+.007,.069),(w+.007,.0001)],32)
    turn(smoke,[(w+.005,.0001),(w+.005,.042),(w+.011,.04),(w+.011,.0001)],24)
    ring(silver,w+.011,.039,.002,.003,28)
    for j in range(5):
        a=j*TAU/5+.12
        for m,d,r in [(smoke,.008,.011),(silver,.011,.007)]:
            p=[(s*(w+d),.056*cos(a)+r*cos(t),.056*sin(a)+r*sin(t)) for t in span(0,TAU,6)[:-1]]
            fan(m,p,(s,0,0))
    tube(silver,[(s*(w+.013),u*.024,v*.024) for u,v in [(-1,-.37),(-.44,.424),(-.239,.147),(.135,.731),(1,-.37),(-1,-.37)]],.0028,5,(s,0,0))

def new_empty(name,p):
    ob=bpy.data.objects.new(name,None);collection.objects.link(ob)
    ob.location=p
    ob.empty_display_type='PLAIN_AXES'
    ob.empty_display_size=.18
    return ob
def make_car(name):
    global collection,suv,paint,L,half,low,axles,R,Rwell,batches
    suv=name=='atlas'
    paint=jade if suv else champagne
    collection=bpy.data.collections.new(name.title()+' · '+('Grand Touring Utility' if suv else 'Executive LWB'))
    scene.collection.children.link(collection)
    batches=defaultdict(Batch)
    L=2.489 if suv else 2.643
    half=.987 if suv else .959
    low=.222 if suv else .172
    axles=[-1.511,1.541] if suv else [-1.654,1.638]
    R=.4 if suv else .365
    Rwell=R+.041
    draw_shell();draw_doors();draw_cab();draw_rear();draw_front();draw_corners()
    assemble(name.title())
    for s in [-1,1]:
        wheel_mesh(s)
        wheel=None
        for j,q in enumerate(axles):
            group='Wheel'+('F' if j else 'R')+('R' if s>0 else 'L')
            parent=new_empty(group,((.835 if suv else .814)*s,q,R))
            if wheel is None:wheel=assemble('Alloy '+group,parent)
            else:
                for item in wheel:
                    child=item.copy()
                    child.parent=parent
                    collection.objects.link(child)
    bpy.ops.object.select_all(action='DESELECT')
    for o in collection.objects:o.select_set(True)
    bpy.context.view_layer.update()
    dst=BASE/'models'/(name+'.glb')
    res=bpy.ops.export_scene.gltf(filepath=str(dst),export_format='GLB',use_selection=True,export_yup=True,export_cameras=False,export_lights=False,export_materials='EXPORT',export_animations=False,export_texcoords=False,export_normals=True,export_tangents=False)
    assert 'FINISHED' in res
    print('Asset:',dst.name,dst.stat().st_size,'bytes',flush=True)
    for obj in collection.objects:
        if obj.parent is None:
            obj.location.x+=-1.551 if suv else 1.551
            if obj.type=='EMPTY': obj.name=name.title()+'.'+obj.name
    return collection

atlas=make_car('atlas')
regent=make_car('regent')

# A second, editable photographic setup beside the real-time exports.
scene.world=bpy.data.worlds.new('Showroom')
scene.world.color=(.093,.123,.149)
scene.render.engine='CYCLES'
scene.cycles.samples=25
scene.cycles.use_denoising=True
scene.cycles.max_bounces=6
scene.cycles.diffuse_bounces=3
scene.cycles.glossy_bounces=4
scene.render.resolution_x=1920
scene.render.resolution_y=1080
scene.render.resolution_percentage=100
scene.view_settings.view_transform='AgX'
scene.view_settings.look='AgX - Medium High Contrast'
scene.render.image_settings.file_format='JPEG'
scene.render.image_settings.quality=97
scene.render.filepath='//../qa/luxury-studio.jpg'
for col,position,angle in [(atlas,(-2.307,-.23,0),.55),(regent,(2.39,.11,0),pi-.537)]:
    group=bpy.data.objects.new('Studio · '+col.name.split(' · ')[0],None)
    col.objects.link(group)
    for obj in col.objects:
        if obj!=group and obj.parent is None:
            obj.parent=group
            obj.location.x+=1.551 if col==atlas else -1.551
    group.location=position
    group.rotation_euler[2]=angle

basalt=material('Studio · basalt','494d52',.35,.235)
plaster=material('Studio · travertine','69665f',.18,.43)
anthracite=material('Studio · graphite','1b1d1e',.11,.52)
line_light=material('Studio · luminous band','ffd9a3',.02,.34,0,2.9)
screen=material('Studio · neutral card','f4f4f2',0,.5,0,.78)
def slab(name,xyz,dim,mat,angle=0):
    bpy.ops.mesh.primitive_cube_add(size=1,location=xyz)
    ob=bpy.context.object
    ob.name='Studio · '+name
    ob.dimensions=dim
    ob.rotation_euler[2]=angle
    ob.data.materials.append(mat)
    return ob
slab('polished floor',(0,0,-.051),(60,60,.10),basalt)
slab('backdrop',(0,7.8,3.9),(50,.2,8.2),anthracite)
slab('stone panel',(0,7.38,3.79),(14,.32,7.895),plaster)
slab('horizon',(0,7.16,.051),(13.94,.01,.009),line_light)
for s in [-1,1]:
    for i in range(23):
        x=s*(7.19+i*.173)
        slab('screen fin',(x,7.45,3.23),(.067,.61,6.88),plaster,.27*s)
    slab('strip',(7.05*s,7.31,2.03),(.032,.032,4.1),line_light)
    slab('card',(8.2*s,-1.18,2.45),(.08,5.1,.623),screen)
slab('ceiling strip',(0,-.07,6.02),(12,1.74,.06),screen)
for x,y,z,a,b,power,col,target in [
    (-4.4,-3.7,4.9,4.6,1.3,580,(1,.864,.719),(-1.83,0,.86)),
    (4.6,-4.13,4.84,5.1,1.42,665,(.82,.923,1),(2.45,-.6,.87)),
    (.5,4.87,4.21,8.5,.81,585,(1,.952,.789),(0,-.31,.7)),
    (0,-6.75,2.73,3.2,1.63,232,(1,.92,.817),(0,-.3,.7)),
    (-.15,5.1,1.3,8.2,.182,346,(1,.77,.504),(0,7.31,1.53)),
    (-5.8,1.44,2.2,3.2,.94,147,(.676,.824,1),(-1.9,-.91,.76))]:
    bpy.ops.object.light_add(type='AREA',location=(x,y,z))
    light=bpy.context.object
    light.data.shape='RECTANGLE';light.data.size=a;light.data.size_y=b
    light.data.energy=power;light.data.color=col
    light.rotation_euler=(V(target)-light.location).to_track_quat('-Z','Y').to_euler()
bpy.ops.object.camera_add(location=(.00,-11.91,1.93))
cam=bpy.context.object
cam.rotation_euler=(V((.009,-.32,.877))-cam.location).to_track_quat('-Z','Y').to_euler()
cam.data.lens=47.5
scene.camera=cam
bpy.ops.object.select_all(action='DESELECT')
for area in bpy.context.screen.areas:
    if area.type=='VIEW_3D':
        region=area.spaces.active.region_3d
        region.view_rotation=cam.rotation_euler.to_quaternion()
        region.view_distance=10
        region.view_location=(0,0,.72)
        area.spaces.active.shading.color_type='MATERIAL'
        area.spaces.active.overlay.show_overlays=False
bpy.ops.wm.save_as_mainfile(filepath=str(BASE/'blender'/'豪华座驾.blend'),compress=True)

