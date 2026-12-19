# Original Shanhe grand-tourers. Run inside Blender in background mode, factory startup.
# Internal vehicle frame X right, Y forward, Z up. glTF exporter converts to Y up, -Z forward.
import bpy, math, sys
from pathlib import Path
from math import sin,cos,pi,sqrt,exp,radians,atan2
from mathutils import Vector
from collections import defaultdict

HOME=Path(__file__).resolve().parents[1]
TAU=2*pi
def lerp(a,b,u): return a+(b-a)*u
def clamp(t): return min(1,max(0,t))
def smooth(t): return clamp(t)**2*(3-2*clamp(t))
def seq(n): return [i/n for i in range(n+1)]
def ordered(a): return sorted(set(round(i,6) for i in a))
def unit(i): return [(1 if n==i else 0) for n in range(3)]
def signed(a): return -1 if a<0 else 1
def apow(x,d): return signed(x)*abs(x)**d

# PCHIP profiles preserve extrema at sculpted points. Different control hulls give
# the cars different wheelbase, overhang, windshield, rocker and hip geometry.
def spline(keys):
    m=len(keys[0])-1
    steps=[b[0]-a[0] for a,b in zip(keys,keys[1:])]
    slopes=[[(b[k+1]-a[k+1])/dx for k in range(m)] for dx,a,b in zip(steps,keys,keys[1:])]
    tang=[slopes[0][:]]
    for i in range(1,len(keys)-1):
        f,g=steps[i-1],steps[i]
        def join(a,b): return 0 if a*b<=0 else 3*(f+g)/((2*g+f)/a+(2*f+g)/b)
        tang.append([join(a,b) for a,b in zip(slopes[i-1],slopes[i])])
    tang.append(slopes[-1][:])
    def get(x):
        for i,dx in enumerate(steps):
            if x<keys[i+1][0]: break
        t=clamp((x-keys[i][0])/dx)
        return tuple(lerp(keys[i][k+1],keys[i+1][k+1],smooth(t))+dx*t*(1-t)*((1-t)*tang[i][k]-t*tang[i+1][k]) for k in range(m))
    return get

scene=bpy.context.scene
for old in list(bpy.data.objects): bpy.data.objects.remove(old,do_unlink=True)
for old in list(bpy.data.collections): bpy.data.collections.remove(old)
scene.unit_settings.system='METRIC'
bpy.context.preferences.filepaths.save_version=0
bpy.context.preferences.filepaths.file_preview_type='NONE'

def material(name,hexcode,metal=0,rough=.38,coat=0,glow=None):
    def rgb(h):
        def lin(a): return ((a+.055)/1.055)**2.4 if a>.04045 else a/12.92
        return tuple(lin(int(h[i:i+2],16)/255) for i in (0,2,4))+(1,)
    m=bpy.data.materials.new(name)
    m.diffuse_color=rgb(hexcode);m.metallic=metal;m.roughness=rough
    m.use_backface_culling=name in ('Road rubber','Ceramic caliper','Brushed graphite')
    node=m.node_tree.nodes.get('Principled BSDF')
    for key,v in [('Base Color',rgb(hexcode)),('Metallic',metal),('Roughness',rough),('Coat Weight',coat),('Coat Roughness',.18)]:
        if key in node.inputs: node.inputs[key].default_value=v
    if glow:
        node.inputs['Emission Color'].default_value=rgb(glow)
        node.inputs['Emission Strength'].default_value=1.0
    return m

black=material('Ceramic black','101319',.22,.28)
rubber=material('Road rubber','202227',.02,.63)
void=material('Intake recess','07090c',.02,.56)
carbon=material('Forged carbon','242932',.55,.28)
graphite=material('Brushed graphite','4a5059',.74,.25)
silver=material('Platinum aluminum','e0e5e6',.84,.18)
titanium=material('Titanium rotor','91969b',.69,.39)
brass=material('Pale gold','ddaa56',.7,.26)
yellow=material('Ceramic caliper','f0a82a',.22,.26)
tint=material('Solar windshield','142332',.64,.097,.31)
tint.surface_render_method='BLENDED'
tint.node_tree.nodes.get('Principled BSDF').inputs['Alpha'].default_value=.728
tint.use_backface_culling=True
cherry=material('Ruby crystal lens','8f0014',.36,.19)
brakeLED=material('BrakeRubyLight','fb111c',.22,.16,0,'ff0710')
brakeDot=material('BrakeCoralLight','ff3d20',.11,.22,0,'ff3730')
whiteLED=material('Pearl light','dbf0fa',.05,.25,0,'d8eefa')
amber=material('Amber side marker','eb6310',.3,.17,0,'dd4402')
letter=material('Ivory enamel','eae5db',.35,.26)
mirror=material('Mirror glass','abc6db',.87,.074)

class Batch:
    def __init__(self):
        self.vertices=[];self.faces=[];self.smooth=[]
    def add(self,points,faces,smooth=True):
        offset=len(self.vertices)
        self.vertices.extend(points)
        self.faces.extend([tuple(k+offset for k in f) for f in faces])
        self.smooth.extend([smooth]*len(faces))
batches=defaultdict(Batch)
anchor=None
def add(mat,points,faces,sm=True):
    if anchor:mat={brass:silver,void:black,titanium:graphite}.get(mat,mat)
    batches[(anchor,mat)].add(points,faces,sm)
def grid(mat,us,vs,fn,normal=None,sm=True,closeV=False,closeU=False,flip=False):
    m,n=len(us),len(vs)
    p=[tuple(fn(u,v)) for u in us for v in vs]
    if normal is not None:
        i=(m-1)//2;j=(n-1)//2
        o=i*n+j;v=Vector(p[o])
        flip=(Vector(p[o+n])-v).cross(Vector(p[o+1])-v).dot(Vector(normal))<0
    faces=[]
    for i in range(m-1+int(closeU)):
        j=(i+1)%m
        for k in range(n-1+int(closeV)):
            f=(i*n+k,j*n+k,j*n+(k+1)%n,i*n+(k+1)%n)
            faces.append(tuple(reversed(f)) if flip else f)
    add(mat,p,faces,sm)
def plate(mat,ps,normal=None):
    ps=[tuple(p) for p in ps]
    if normal and (Vector(ps[1])-Vector(ps[0])).cross(Vector(ps[2])-Vector(ps[0])).dot(Vector(normal))<0: ps.reverse()
    add(mat,ps,[tuple(range(len(ps)))],False)

# A compact swept cross-section utility. Frame transport avoids angled seam
# discontinuities on the wheel arches, mirrors, chrome strips and lamp guides.
def tube(mat,P,r,d=6,closed=False,up=None,sm=True):
    P=[Vector(p) for p in P]
    L=len(P)
    verts=[];faces=[]
    prev=Vector(up).normalized() if up else None
    for j,c in enumerate(P):
        t=(P[(j+1)%L] if closed or j<L-1 else c)-(P[(j-1)%L] if closed or j else c)
        t.normalize()
        if prev is None or abs(t.dot(prev))>.999: prev=t.orthogonal().normalized()
        n=prev-t*prev.dot(t);n.normalize()
        b=t.cross(n).normalized();prev=n
        q=r(j/(L-1)) if callable(r) else r
        sx,sy=q if isinstance(q,tuple) else (q,q)
        for u in range(d):
            a=TAU*u/d;verts.append(tuple(c+n*(sx*cos(a))+b*(sy*sin(a))))
    for j in range(L-1+int(closed)):
        a=j*d;b=(j+1)%L*d
        for k in range(d):
            z=(k+1)%d;faces.append((a+k,a+z,b+z,b+k))
    add(mat,verts,faces,sm)
    if not closed:
        plate(mat,verts[:d][::-1]);plate(mat,verts[-d:])
def beam(mat,a,b,w,h=None,up=None):
    tube(mat,[a,b],(w*.7071,(h or w)*.7071),4,False,up,False)
def block(mat,center,size,roll=0):
    x,y,z=center;u,v,w=[d/2 for d in size]
    xyz=[]
    for k in (-w,w):
        for i,j in [(-u,-v),(u,-v),(u,v),(-u,v)]:
            xyz.append((x+i,y+j*cos(roll)-k*sin(roll),z+k*cos(roll)+j*sin(roll)))
    add(mat,xyz,[(0,3,2,1),(4,5,6,7),(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7)],False)
def sphere(mat,point,r,m=16,n=8):
    x,y,z=point;a,b,c=r
    # Index both poles explicitly so there are no collapsed triangles.
    pts=[(x,y,z-c)]+[(x+a*cos(t)*cos(p),y+b*cos(t)*sin(p),z+c*sin(t)) for t in [pi*(u-.5) for u in seq(n)[1:-1]] for p in [TAU*k/m for k in range(m)]]+[(x,y,z+c)]
    fs=[]
    for k in range(m):
        j=(k+1)%m
        fs.append((0,1+j,1+k))
        for i in range(n-2):
            o=1+i*m
            fs.append((o+k,o+j,o+m+j,o+m+k))
        o=1+(n-2)*m
        fs.append((o+k,o+j,len(pts)-1))
    add(mat,pts,fs)
def bez(P,n):
    result=[]
    for t in seq(n):
        pts=[Vector(p) for p in P]
        while len(pts)>1:
            pts=[v.lerp(w,t) for v,w in zip(pts,pts[1:])]
        result.append(tuple(pts[0]))
    return result
def line2(ps,fn,n=4):
    return [fn(lerp(a[0],b[0],u),lerp(a[1],b[1],u)) for a,b in zip(ps,ps[1:]) for u in seq(n)[:-1]]+[fn(*ps[-1])]
def oval(cx,cz,w,h,d=1,n=36):
    return [(cx+w*apow(cos(t*TAU/n),d),cz+h*apow(sin(t*TAU/n),d)) for t in range(n)]
def fan(mat,P,normal):
    v=[sum(x)/len(P) for x in zip(*P)]
    pts=[v]+P;f=[]
    for i in range(len(P)):
        j=(i+1)%len(P)
        if (Vector(P[i])-Vector(v)).cross(Vector(P[j])-Vector(v)).dot(Vector(normal))>=0:f.append((0,i+1,j+1))
        else:f.append((0,j+1,i+1))
    add(mat,pts,f)


def make(id):
    global anchor
    A=(id=='apex')
    paint=material('PaintVermilion' if A else 'PaintAtlantic','df1723' if A else '7eabc4',.42 if A else .59,.229 if A else .24,.53)
    length=2.255 if A else 2.375
    wr=.354 if A else .351
    arch=wr+.044
    wb=1.37 if A else 1.435
    low=.154 if A else .162
    profile=spline([
        # y, half width, center height, outer quarter height
        (-length,.949,.838,.793),(-2.08,.995,.865,.846),(-1.63,1.025,.842,.903),
        (-1.31,1.018,.819,.886),(-.88,.976,.781,.822),(-.38,.928,.742,.783),
        (.4,.916,.723,.757),(.96,.965,.695,.824),(1.32,.99,.674,.848),
        (1.61,.977,.658,.818),(1.78,.965,.623,.758),
        (2.07,.941,.553,.621),(length,.899,.506,.539)
    ] if A else [
        (-length,.86,.817,.712),(-2.18,.919,.877,.83),(-1.74,.97,.912,.902),
        (-1.39,.982,.915,.918),(-.85,.942,.918,.865),(-.21,.90,.871,.833),
        (.53,.924,.847,.832),(.95,.946,.827,.875),(1.37,.961,.791,.891),
        (1.71,.951,.755,.856),(1.98,.926,.74,.816),(2.22,.881,.68,.745),
        (length,.77,.602,.621)
    ])
    def taper(y,x):
        # rounded overhangs, independent of the wheelbase or arch opening
        return y-signed(y)*(.21 if A else .289)*smooth((abs(y)-wb-arch)/(length-wb-arch))*(abs(x)/(.99 if A else .96))**(5 if A else 3)
    def top(y,t,d=0):
        w,b,h=profile(y);x=w*t;q=abs(t)
        k=smooth((q-.37)/.53)
        z=lerp(b,h,k)
        if A:
            z+=.019*q*q+.035*exp(-((q-.839)/.098)**2)-.048*q**22
            z-=smooth((y-.5)/.46)*.026*exp(-((q-.524)/.083)**2)
        else:
            z+=.017*q*q+.032*exp(-((q-.791)/.147)**2)-.067*q**16
            z+=.026*smooth((y-.38)/.5)*exp(-((q-.32)/.28)**2)
            z-=.023*smooth((y-.38)/.58)*exp(-((q-.566)/.1)**2)
        z-=.031*smooth((abs(y)-length+.122)/.156)
        return (x,taper(y,x),z+d)
    def shoulder(y):return top(y,1)[2]
    def foot(y):
        c=abs(abs(y)-wb)
        return wr+sqrt(max(0,arch*arch-c*c)) if c<arch-1e-7 else low
    def side(y,z,s=1,d=0):
        w=profile(y)[0];e=shoulder(y)
        v=clamp((e-z)/(e-low))
        f=exp(-((abs(y)-wb)/.58)**4)
        f=lerp(f,.92,smooth((abs(y)-wb-.23)/.54))
        if A:
            a=.011*(1-exp(-v*35))-.006*v
            a-=(1-f*.84)*(.096*sin(pi*v)**1.65+.041*v)
            a-=.041*v**9
        else:
            a=.012*(1-exp(-v*20))-(.007+.048*(1-f))*v
            a-=.076*v**4
            a-=.032*(1-f)*sin(pi*v)**1.4
        x=s*(w+a+d)
        return x,taper(y,x),z
    def end(x,z,s=-1,d=0):
        y=s*length
        return x,taper(y,x)+s*(d-.048*(1-smooth((z-.151)/.167))-.016*smooth((z-(.69 if s<0 else .41))/.109)),z
    def deckx(y,x,d=0):return top(y,x/profile(y)[0],d)

    # Curved skin, explicit wheel arch cuts and folded lips. Avoid long triangles
    # across the lower shoulder where light catches the transition to the sills.
    ys=ordered([lerp(-length,length,t) for t in seq(60)]+[
        s*wb+arch*cos(pi*t) for s in (-1,1) for t in seq(20)
    ]+[s*wb+q*(arch+e) for s in (-1,1) for q in (-1,1) for e in (.00013,.009)])
    ts=[0,.12,.24,.32,.41,.475,.52,.566,.61,.66,.71,.76,.804,.841,.877,.912,.946,.972,.99,1]
    grid(paint,ys,[-u for u in ts[:0:-1]]+ts,lambda y,t:top(y,t),(0,0,1))
    for s in (-1,1):
        grid(paint,ys,[0,.032,.081,.155,.27,.42,.61,.76,.9,.966,1],
             lambda y,v:side(y,lerp(shoulder(y),foot(y),v),s),(s,0,0))
        for k in (-1,1):
            P=[(k*wb+arch,low)]+[(k*wb+arch*cos(pi*t),wr+arch*sin(pi*t)) for t in seq(30)]+[(k*wb-arch,low)]
            grid(carbon,range(len(P)),[0,.014,.103,.27],lambda i,u:side(*P[i],s,-u),flip=(s<0))
            tube(paint,[side(*p,s,.001) for p in P],.0085,6,up=(s,0,0))
            fan(void,[side(*p,s,-.248) for p in P],(s,0,0))
    for k in (-1,1):
        # end skin follows the exact deck and rocker intersections
        def face(u,v):
            h=lerp(top(length*k,u)[2],low,v)
            sideZ=lerp(shoulder(length*k),low,v)
            x=side(length*k,sideZ)[0]*u
            return end(x,h,k,.016*smooth((h-(.69 if k<0 else .41))/.109)*(1-smooth(v/.165)*(1-u**12))+.048*(1-smooth((h-.151)/.167))*u**12)
        grid(paint,[-u for u in ts[:0:-1]]+ts,[0,.032,.081,.155,.27,.42,.61,.76,.9,.966,1],face,(0,k,0))
    block(void,(0,0,low+.017),(1.387,length*2-.56,.079))
    for s in (-1,1):
        # stepped side skirts and rocker accent
        ab=wb-arch-.012
        def rocker(y,u):
            x=abs(side(y,low)[0])
            points=[(x-.087,low+.031),(x+.025,low+.032),(x+.073,low+.003),(x+.066,low-.038),(x-.091,low-.028)]
            dx,dz=points[u]
            return s*dx,y,dz+max(0,-y-.58)**2*(.14 if A and u<=1 else 0)
        grid(carbon if A else black,[lerp(-ab,ab,t) for t in seq(28)],range(5),rocker,flip=s>0,sm=False)
        tube(paint if A else silver,[rocker(lerp(-ab,ab,t),2) for t in seq(24)],(.009,.012),6,up=(1,0,0))

    # Greenhouse. Horizontal roof stations are hand drawn, not a scaled body.
    # The glass and body-coloured rails share an identical spline surface.
    roof=spline([
        # y, base halfwidth, upper halfwidth, roof z, window base z
        (-1.815,.651,.50,.893,.883),(-1.45,.72,.553,.965,.88),
        (-.96,.774,.581,1.101,.821),(-.576,.78,.583,1.202,.786),
        (-.337,.782,.573,1.227,.783),(-.038,.787,.566,1.21,.778),
        (.203,.789,.575,1.147,.771),(.654,.776,.636,.957,.79),
        (1.038,.743,.686,.794,.791)
    ] if A else [
        (-1.79,.641,.496,.958,.937),(-1.49,.714,.523,1.044,.936),
        (-1.075,.763,.551,1.246,.905),(-.78,.765,.563,1.328,.882),
        (-.46,.76,.561,1.361,.857),(-.148,.756,.555,1.35,.847),
        (.086,.759,.567,1.289,.844),(.343,.757,.623,1.107,.846),
        (.617,.751,.702,.881,.856)
    ])
    rearY,frontY=(-1.815,1.038) if A else (-1.79,.617)
    rearG,frontG=(-.691,.088) if A else (-.811,.043)
    def dome(y,u,d=0):
        # u=-2..-1 side, -1..1 upper greenhouse, 1..2 side
        w,r,h,b=roof(y);q=abs(u);a=signed(u)
        fall=min(.061 if A else .069,max(.002,(h-b)*.5))
        if q<=1:
            x=q*r;z=h-fall*(.56*q*q+.44*q**8)
        else:
            v=q-1
            x=lerp(r,w,v)+.017*sin(pi*v)
            z=lerp(h-fall,b,v)+.008*sin(pi*v)
        x+=d*.92*smooth((q-.72)/.5)
        return x*a,y,z+d*(1-smooth((q-.86)/.43)*.67)
    band=[0,.13,.25,.38,.49,.62,.735,.811,.873,.926,.971,1]
    roofT=[-v for v in band[:0:-1]]+band
    for y0,y1,metal,n in [(rearY,rearG,tint,17),(rearG,frontG,paint,10),(frontG,frontY,tint,14)]:
        grid(metal,[lerp(y0,y1,t) for t in seq(n)],roofT,lambda y,t:dome(y,t),(0,0,1))
    for s in (-1,1):
        # body fillets cover all daylight between base and wing
        def edge(y,v):
            x,_,z=dome(y,2*s)
            x+=s*v*(.079 if A else .087)
            p=deckx(y,x)
            return x,y,lerp(z,p[2]-.007,v)
        grid(paint,[lerp(rearY,frontY,t) for t in seq(45)],seq(4),edge,(s,0,.5))
        # swept side glazing front and rear. Keep C-pillar broad.
        yl=(-1.185 if A else -1.379);yr=(.855 if A else .512)
        def window(t,v,d=.001):
            y=lerp(yl,yr,t)
            a=1.09+.81*(1-smooth(t/.31))+.03*smooth((t-.7)/.22)
            b=1.941-.18*(1-smooth(t/.16))-.085*smooth((t-.91)/.09)
            a=min(a,b-.005)
            return dome(y,lerp(a,b,v)*s,d)
        for y0,y1 in [(rearY,yl),(yr,frontY)]:
            grid(paint,[lerp(y0,y1,t) for t in seq(12)],seq(6),lambda y,u:dome(y,s*(1+u)),(s,0,0))
        def pillar(t,v,top):
            y=lerp(yl,yr,t)
            a=1.09+.81*(1-smooth(t/.31))+.03*smooth((t-.7)/.22)
            b=1.941-.18*(1-smooth(t/.16))-.085*smooth((t-.91)/.09)
            a=min(a,b-.005)
            return dome(y,s*lerp(1 if top else 2,a if top else b,v))
        for upper in [True,False]:
            grid(paint,seq(33),seq(4),lambda t,v:pillar(t,v,upper),(s,0,0))
        grid(tint,seq(33),seq(6),window,(s,0,0))
        trim=black if A else silver
        for v in (0,1):
            tube(trim,[window(t,v,.006) for t in seq(36)],.009 if A else .008,6)
        for t in (0,1):
            tube(trim,[window(t,v,.005) for v in seq(7)],.01,6)
        for t in ([.342] if A else [.271]):
            tube(black,[window(t,v,.006) for v in seq(7)],.016 if A else .012,6)
        # roof edge and windscreen seal
        for start,stop in [(rearY,rearG),(frontG,frontY)]:
            tube(black,[dome(lerp(start,stop,t),s,.003) for t in seq(18)],(.011,.009),6)
        tube(paint,[dome(lerp(rearY,frontY,t),s*1.032,.004) for t in seq(42)],.017,8)
    for y in [rearY,rearG,frontG,frontY]:
        tube(black,[dome(y,t,.003) for t in roofT],.009,6)
    if A:
        # slatted engine cover and raised central stop strip
        for j in range(7):
            y=-1.755+j*.126
            grid(carbon,roofT,[0,.013,.034,.056],lambda t,z:dome(y+z,.97*t,.012+z*.32),(0,0,1))
            tube(graphite,[dome(y+.056,t*.97,.03) for t in roofT],.005,5)
        tube(brakeLED,[dome(rearG-.039,t*.47,.008) for t in roofT],.009,6)



    # Hollow wheels. The wheel parent is in axle coordinates and has no rotation.
    # Brake calipers are attached to the body and remain still with wheel rotation.
    wheelOrigins={}
    for s in (-1,1):
      for k in (-1,1):
        wh=('F' if k==1 else 'R')+('L' if s==-1 else 'R')
        W=(.137 if k>0 else .154) if A else (.121 if k>0 else .134)
        outer=(.975 if k>0 else 1.003) if A else (.948 if k>0 else .963)
        xo=s*(outer-W)
        oy=k*wb
        anchor='Wheel'+wh
        wheelOrigins[anchor]=(xo,oy,wr)
        rim=.254 if A else .237
        def revolve(mat,profile,n=42,sm=True,loop=False):
            def f(o,t):
                x,r=profile[o]
                return s*x, r*sin(t),r*cos(t)
            grid(mat,range(len(profile)),[TAU*j/n for j in range(n)],f,sm=sm,closeV=True,closeU=loop,flip=s<0)
        # low profile tires with a shoulder ridge, two longitudinal grooves
        rev=[(-W*.94,rim-.006),(-W,rim+.036),(-W*.983,wr-.024),(-W*.87,wr-.004),(-W*.74,wr)]
        for x in [-.34*W,.34*W]:
            rev.extend([(x-.007,wr),(x-.004,wr-.0065),(x+.004,wr-.0065),(x+.007,wr)])
        rev.extend([(.72*W,wr),(.87*W,wr-.004),(.951*W,wr-.019),(W,rim+.048),
                    (W-.001,rim+.028),(W-.003,rim+.012),(W-.012,rim-.004)])
        revolve(rubber,rev,48)
        # Moulded sidewall ribs and interrupted black shoulder markings
        revolve(rubber,[(W-.002,rim+.024),(W+.001,rim+.026),(W-.001,rim+.029)],48)
        revolve(rubber,[(W-.001,rim+.053),(W+.001,rim+.055),(W-.002,rim+.058)],48)
        def stamp(angle,r):
            return s*(W+.0011),r*sin(angle),r*cos(angle)
        for i in range(32):
            a=TAU*i/32
            if i%8<4:
                plate(black,[stamp(a+d,rim+r) for d,r in [(0,.032),(.022,.032),(.05,.048),(.028,.048)]],(s,0,0))
            elif i%8==4:
                for k0 in [-1,1]:
                    grid(black,[a+.169*u for u in seq(5)],[rim+.034+.009*(k0>0),rim+.037+.009*(k0>0)],stamp,(s,0,0))
        revolve(black,[(-W+.004,rim+.005),(-W+.004,rim-.014),(W-.024,rim-.014),(W-.011,rim-.002)],40)
        revolve(silver if not A else graphite,[(W-.015,rim+.006),(W+.001,rim+.006),(W+.003,rim+.001),(W-.001,rim-.012),(W-.02,rim-.016)],48)
        revolve(silver,[(W+.002,rim+.004),(W+.003,rim+.002),(W+.003,rim-.001)],48)
        disc=.196 if A else .181
        revolve(titanium,[(W-.072,disc-.006),(W-.059,disc),(W-.055,disc-.006),(W-.055,.066),(W-.068,.056)],40)
        revolve(graphite,[(W-.145,.051),(W-.056,.074),(W-.026,.064),(W-.011,.036),(W-.011,.002)],28)
        def spoke(mat,a,polygon,top,bottom,bevel=.006):
            sn,cs=sin(a),cos(a)
            def f(w,r,t):
                return (s*t,w*cs+r*sn,r*cs-w*sn)
            mean=[sum(z)/len(polygon) for z in zip(*polygon)]
            front=[f(lerp(x,mean[0],.094),lerp(y,mean[1],.019),top) for x,y in polygon]
            rimP=[f(x,y,top-bevel) for x,y in polygon]
            back=[f(x,y,bottom) for x,y in polygon]
            target=(s,0,0)
            if (Vector(rimP[1])-Vector(rimP[0])).cross(Vector(rimP[2])-Vector(rimP[0])).dot(Vector(target))<0:
                front.reverse();rimP.reverse();back.reverse()
            plate(mat,front);plate(mat,back[::-1])
            for i in range(len(front)):
                j=(i+1)%len(front)
                plate(mat,[front[i],rimP[i],rimP[j],front[j]])
                plate(mat,[rimP[i],back[i],back[j],rimP[j]])
        # Five Y-spokes on the supercar, 12 sculpted flutes on the grand tourer
        for j in range(5 if A else 12):
            ang=TAU*j/(5 if A else 12)
            if A:
                spoke(graphite,ang,[(-.018,.026),(.018,.026),(.012,.135),(.036,.242),(.014,.248),(-.015,.162),(-.04,.097)],W-.001,W-.046)
                spoke(graphite,ang,[(-.038,.092),(-.014,.137),(-.084,.234),(-.103,.215)],W-.004,W-.04)
                spoke(silver,ang,[(.007,.074),(.015,.075),(.012,.139),(.035,.232),(.025,.236),(.005,.129)],W+.002,W-.005,.002)
            else:
                spoke(silver,ang,[(-.009,.034),(.012,.038),(.016,.078),(.013,.208),(.025,.228),(-.015,.231),(-.013,.182)],W-.001,W-.038)
                spoke(graphite,ang,[(.002,.078),(.006,.079),(.005,.196),(.001,.208)],W+.0005,W-.005,.0015)
        revolve(black,[(W-.024,.06),(W,.055),(W+.003,.041),(W+.003,.0001)],24)
        revolve(brass,[(W+.002,.027),(W+.005,.026),(W+.005,.021)],22)
        for j in range(5):
            a=TAU*(j+.5)/5
            v=.043*sin(a);z=.043*cos(a)
            tube(silver,[(s*(W-.002),v,z),(s*(W+.007),v,z)],.0065,6,sm=False)
        # rotor drill pattern and hub emblem
        for j in range(15 if A else 12):
            a=TAU*j/(15 if A else 12)
            for r in (disc-.018,disc-.039):
                points=[(s*(W-.054),r*sin(a)+.0046*sin(b*TAU/5),r*cos(a)+.0046*cos(b*TAU/5)) for b in range(5)]
                plate(void,points,(s,0,0))
        plate(brass,[(s*(W+.005),y,z) for y,z in [(0,.018),(-.011,-.007),(0,-.002),(.011,-.007)]],(s,0,0))
        anchor=None
        # stationary red or ceramic yellow caliper
        block(yellow if A else cherry,(xo+s*(W-.074),oy-.17,wr+.048),(.052,.073,.152),-.3)
        block(black,(xo+s*(W-.047),oy-.172,wr+.048),(.004,.012,.074),-.3)


    # Orbital bezels, freeform lamps, badges and plate. Paths are tessellated
    # against the curved end or hood, keeping the recesses and reveals aligned.
    def belt(mat,edge,fn,n=20,m=2,rim=None,r=.008,normal=(0,-1,0)):
        vals=spline(edge)
        xs=[lerp(edge[0][0],edge[-1][0],t) for t in seq(n)]
        def X(x,v):
            a,b=vals(x)
            return fn(x,lerp(a,b,v))
        grid(mat,xs,seq(m),X,normal)
        if rim:
            tube(rim,[X(x,0) for x in xs]+[X(x,1) for x in xs[::-1]],r,6,True,normal)
    def eye(mat,fn,x,z,w,h,t=1,rim=None,r=.006,normal=(0,-1,0),n=32):
        path=oval(x,z,w,h,t,n)
        # concentrically tessellated so that the curvature matches the coachwork
        def f(i,u):return fn(lerp(x,path[i][0],u),lerp(z,path[i][1],u))
        grid(mat,range(n),[.017,.48,.8,1],f,sm=True,closeU=True,flip=(Vector(normal).dot((Vector(f(1,1))-Vector(f(0,1))).cross(Vector(f(0,.8))-Vector(f(0,1)))))<0)
        fan(mat,[f(i,.017) for i in range(n)],normal)
        if rim:tube(rim,[fn(*p) for p in path],r,7,True,normal)
    def F(k,d=0,s=1):return lambda x,z:end(x*s,z,k,d)
    def badge(fn,normal,cz,w=.049):
        # two offset mountain peaks and inlaid brass rising sun
        for i,p in enumerate([[(-1,-.31),(-.415,.59),(.035,-.07),(.395,.416),(1,-.31),(.81,-.31),(.377,.158),(.017,-.375),(-.406,.269),(-.792,-.31)]]):
            plate(silver,[fn(x*w,cz+z*w) for x,z in p],normal)
        fan(brass,[fn(*p) for p in oval(.082*w,cz+.426*w,.136*w,.136*w,n=10)],normal)
    def platecar(z,dist,word):
        # individual vector strokes stay legible without texture fetch or fonts
        shape={
           'A':[[(0,0),(.49,1),(.54,1),(1,0)],[(.22,.44),(.78,.44)]],
           'P':[[(0,0),(0,1),(.81,1),(1,.88),(1,.66),(.81,.54),(0,.54)]],
           'E':[[(1,0),(0,0),(0,1),(1,1)],[(0,.5),(.81,.5)]],
           'X':[[(0,0),(1,1)],[(1,0),(0,1)]],
           'T':[[(0,1),(1,1)],[(.5,1),(.5,0)]],
           'O':[[(.19,0),(0,.14),(0,.85),(.19,1),(.81,1),(1,.85),(1,.14),(.81,0),(.19,0)]],
           'R':[[(0,0),(0,1),(.81,1),(1,.88),(1,.66),(.81,.54),(0,.54)],[(.51,.54),(1,0)]],
           'I':[[(.5,0),(.5,1)],[(.1,1),(.9,1)],[(.1,0),(.9,0)]],
           'N':[[(0,0),(0,1),(1,0),(1,1)]]}
        cy=-length-dist
        block(black,(0,cy+.011,z),(.471,.029,.125))
        block(black,(0,cy,z),(.454,.01,.111))
        tube(silver if not A else graphite,[(x,cy-.005,h) for x,h in oval(0,z,.229,.057,.216,32)],.0037,6,True)
        for k in (-1,1):
            tube(silver,[(k*.204,cy-.005,z),(k*.204,cy-.008,z)],.006,7)
        w=.358/(len(word)*1.46-.46)
        for i,ch in enumerate(word):
            for path in shape[ch]:
                tube(letter,[(i*w*1.46-.179+x*w,cy-.006,z+(h-.5)*.066) for x,h in path],.0047 if A else .00365,6)
    for s in (-1,1):
        # rear facing wing mirrors with a recessed silver backing and a turn signal
        y=.536 if A else .374
        z=.858 if A else .909
        tube(carbon if A else silver,[(.774*s,y+.024,z-.074),(.844*s,y,z-.067),(.91*s,y-.026,z-.014),(.947*s,y-.044,z)],(.023,.019),8)
        def glass(x,h):return s*x,y-.105,h
        sphere(paint,(s*.966,y-.029,z+.011),(.105,.089,.048),22,10)
        sphere(black,(s*.966,y-.044,z-.008),(.103,.084,.034),18,8)
        def back(x,h):return s*x,y-.129+.025*((x-.965)/.097)**2,h
        eye(mirror,back,.964,z+.001,.087,.031,.74,black,.006,(0,-1,0),22)
        tube(amber,[(s*(.961+.099*t),y+.058-.055*t*t,z+.001) for t in seq(8)],.004,6)
        # tiny recessed door release and scribed panel joins
        y=-.438 if A else -.669
        z=.712 if A else .765
        socket=lambda x,h:side(x,h,s,.004)
        eye(black,socket,y,z,.077,.013,.54,None,.005,(s,0,0),18)
        tube(paint if A else silver,[side(y+u*.062,z+.003,s,.009) for u in (-1,0,1)],.008,6)
        seam=([(-.579,.766),(-.561,.633),(-.477,.504),(-.405,.353),(-.292,.273),(.477,.256),(.638,.293),(.746,.417),(.782,.699),(.77,.795)] if A else
              [(-.842,.853),(-.837,.629),(-.811,.417),(-.773,.283),(-.71,.238),(.381,.235),(.488,.267),(.523,.451),(.562,.825)])
        for j in (0,-1):
            p=seam[j][0]
            seam[j]=(p,shoulder(p))
        tube(black,line2(seam,lambda y,z:side(y,z,s,.0027),5),.0032,5)
        for idx,k in [(0,0),(-1,1)]:
            y0=seam[idx][0]
            yEnd=y0+(.045 if k else -.042)
            xEnd=abs(dome(yEnd,2*s)[0])
            tube(black,[deckx(lerp(y0,yEnd,t),s*lerp(profile(y0)[0],xEnd,t),.002) for t in seq(10)],.003,5)
        beltline=[side(lerp(-.979,.945,t),shoulder(lerp(-.979,.945,t))-.055,s,.003) for t in seq(42)]
        tube(paint if A else silver,beltline,(.002,.004) if A else (.004,.006),6,up=(1,0,0))
        if A:
            # deep swept intake ahead of the rear wheel, carbon strakes
            scoops=[(-.957,.259,.403),(-.86,.242,.611),(-.762,.249,.65),(-.407,.289,.488),(-.086,.37,.381)]
            belt(void,scoops,lambda y,z:side(y,z,s,.012),17,5,carbon,.014,(s,0,0))
            for j in range(3):
                y=-.84+j*.073
                tube(graphite,[side(y+.073*t,.302+t*(.281-j*.046),s,.023) for t in seq(6)],(.012,.008),5,up=(1,0,0))
            tube(paint,[side(y,z,s,.028) for y,z in bez([(-.946,.337),(-.805,.215),(-.467,.297),(.151,.397)],17)],lambda u:.005+.017*sin(pi*u),7)
            # fender louvres cut into the top surface
            for j in range(3):
                y=1.022+j*.086
                tube(carbon,[top(y+.035*t,s*(.749+.178*t),.001) for t in seq(8)],lambda t:(.009,.025*(.22+.78*sin(pi*t))),8,up=(0,0,1))
        else:
            # chrome spear set in a recessed heat extractor behind front wheel
            belt(void,[(.604,.618,.626),(.743,.576,.655),(.905,.561,.67),(.962,.587,.661)],lambda y,z:side(y,z,s,.01),16,3,silver,.006,(s,0,0))
            for i in range(4):
                y=.756+i*.047
                tube(silver,[side(y+.028*t,.588+t*.067,s,.017) for t in seq(4)],.006,6)
            tube(silver,[side(y,z,s,.008) for y,z in bez([(-.83,.323),(-.072,.267),(.382,.293),(.698,.374)],24)],lambda t:.0035+.0045*sin(pi*t),6)
        # arch-to-hood seams and aft aperture joints
        ys=[lerp(.978 if A else .573,length-.042,t) for t in seq(32)]
        tube(black,[top(y,s*(.555+.063*sin(pi*t)),.002) for t,y in zip(seq(32),ys)],.0036,5)
        tube(black,[top(y,s*(.702-.086*t),.002) for t,y in zip(seq(14),[lerp(rearY,-length+.032,q) for q in seq(14)])],.003,5)
        tube(black,[top(-length+.032,s*.616*t,.002) for t in seq(18)],.003,5)
        if not A:
            tube(black,[top(length-.042,s*.555*t,.002) for t in seq(19)],.003,5)
        # vertical turn repeater near the nose
        y=1.867 if A else 1.947
        tube(amber,[side(y+.095*t,.516+.016*t,s,.004) for t in seq(4)],.008,6)


    # Shared rear valance construction. Taper the tips away from the
    # centerline. Each outlet has three walls and a darker inner bore.
    def tip(x,z,w,h,d):
        sign=signed(x)
        def shell(mat,stations):
            def g(t,i):
                k,dy=stations[i]
                dx=apow(cos(t),d)*w*k
                dz=apow(sin(t),d)*h*k
                return end(x+dx,z+dz,-1,dy+.22*dz-.11*sign*dx)
            grid(mat,[TAU*i/30 for i in range(30)],range(len(stations)),g,closeU=True,flip=False)
        shell(silver,[(1.01,.022),(1,.079),(.977,.089),(.843,.089),(.81,.077)])
        shell(graphite,[(.81,.077),(.754,.045)])
        fan(void,[end(a,b,-1,.045) for a,b in oval(x,z,w*.772,h*.772,d,30)],(0,-1,0))
    # Thick front splitter and rear undertray with painted corners
    for k in (-1,1):
        w=profile(k*length)[0]
        def lip(x,i):
            q=abs(x)/w
            a,b=[(.016,.037),(.074,.017),(.091,-.006),(.066,-.038),(-.037,-.041)][i]
            return end(x,low+b+.027*q**4,k,a+(.019*sin(q*2*pi) if A else 0))
        xs=[lerp(-w,w,t) for t in seq(38)]
        grid(carbon if A else black,xs,range(5),lip,sm=False,flip=k<0)
        tube((paint if A else silver),[lip(x,2) for x in xs],.008,6)
        for s in (-1,1):
            # Turn the splitter back around each corner to meet the wheel arch.
            def returnLip(t,i):
                q=lerp(length,wb+arch+.004,t)
                xa,ya,za=lip(w*s,i)
                x,y,z=side(q*k,low,s)
                xx=[-.016,.014,.031,.027,-.026][i]
                zz=[.061,.037,.006,-.022,-.021][i]
                v=smooth(t/.38)
                return lerp(xa,x+s*xx,v),lerp(ya,y,smooth(t/.47)),lerp(za,z+zz*(1-.3*smooth(t)),v)
            grid(carbon if A else black,seq(13),range(5),returnLip,sm=False,flip=k*s<0)
            tube(paint if A else silver,[returnLip(t,2) for t in seq(13)],.008,6)
    if A:
        # Continuous black tail panel with two swept red light signatures
        c=[(-.913,.588,.709),(-.831,.534,.756),(-.586,.548,.746),(-.217,.589,.712),(0,.596,.709),
           (.217,.589,.712),(.586,.548,.746),(.831,.534,.756),(.913,.588,.709)]
        belt(black,c,F(-1,.023),48,3,carbon,.016)
        def light(x):return .664+.047*smooth((abs(x)-.162)/.56)+.012*(abs(x)/.884)**7
        tube(cherry,[end(x,light(x),-1,.044) for x in [lerp(-.882,.882,t) for t in seq(52)]],(.028,.017),9,False,(0,0,1))
        tube(brakeLED,[end(x,light(x)+.007,-1,.059) for x in [lerp(-.882,.882,t) for t in seq(56)]],(.011,.006),7,False,(0,0,1))
        for s in (-1,1):
            # faceted apertures below the lightbar
            for j in range(9):
                x=.472+j*.041
                tube(brakeDot,[end(x*s,light(x)-.037,-1,.045),end((x+.024)*s,light(x)-.094,-1,.049)],(.011,.008),5)
            tube(brakeLED,line2([(.854,.719),(.893,.679),(.869,.597),(.819,.571),(.496,.604)],F(-1,.044,s),4),.0085,6)
            tube(whiteLED,[end(x*s,.631,-1,.045) for x in (.267,.348)],.006,6)
            # long diagonal recesses between diffuser and rear lights
            c=[(.266,.342,.493),(.314,.301,.526),(.56,.285,.493),(.798,.297,.504),(.867,.346,.444)]
            belt(void,c,F(-1,.022,s),18,3,carbon,.013)
            for j in range(3):
                y=.405+j*.029
                tube(graphite,[end(x*s,y+.028*(x-.622)**2,-1,.039) for x in [lerp(.344,.796,t) for t in seq(10)]],(.005,.009),5,False,(0,0,1))
            tube(cherry,[end(s*x,.458,-1,.045) for x in (.704,.797)],.01,6)
            tip(s*.585,.341,.136,.051,.52)
        badge(F(-1,.025),(0,-1,0),.767,.073)
        platecar(.482,.042,'APEX')
        # Carbon venturi with tapering strakes
        c=[(-.899,.157,.237),(-.762,.157,.281),(-.439,.143,.278),(-.301,.131,.353),(0,.134,.386),
           (.301,.131,.353),(.439,.143,.278),(.762,.157,.281),(.899,.157,.237)]
        belt(carbon,c,F(-1,.041),44,3,black,.011)
        for s in (-1,1):
            for j,x in enumerate([.089,.242,.384,.681,.787]):
                r=1-.127*j;h=.337-.1*(j/5)**.73
                coords=[(x,.019,.151),(x,.029,h),(x+.016,.103,h-.042),(x+.026,.112,.127),(x+.016,.031,.106)]
                f=lambda e:[end(s*(a+e),c,-1,b) for a,b,c in coords]
                plate(black,f(.009),(s,0,0));plate(black,f(-.009),(-s,0,0))
                for i in range(4):
                    plate(graphite,[f(.009)[i],f(-.009)[i],f(-.009)[i+1],f(.009)[i+1]],(0,-1,.3))
        # Wing pylons and hollow floating aerofoil
        for s in (-1,1):
            tube(black,[(s*.402,-1.956,.851),(s*.421,-1.98,.945),(s*.455,-2.105,1.015)],(.019,.055),8,up=(1,0,0))
            tube(graphite,[(s*.562,-2.052,.843),(s*.538,-2.036,.93),(s*.494,-2.09,1.02)],(.014,.036),7,up=(1,0,0))
        foil=[(.12,-.006),(.09,.009),(-.021,.022),(-.096,.041),(-.115,.037),(-.111,.019),(-.026,-.008),(.084,-.023)]
        def wing(u,j):
            y,z=foil[j];d=abs(u)
            return u*.928,-2.076-.038*d*d+y*(1-.187*d),1.023+.057*d**3+.012*d+z
        grid(carbon,[lerp(-1,1,t) for t in seq(32)],range(len(foil)),wing,closeV=True,flip=True)
        tube(graphite,[wing(lerp(-1,1,t),3) for t in seq(34)],.006,6)
        for s in (-1,1):
            outline=[(-2.226,1.161),(-2.011,1.124),(-1.991,1.067),(-2.109,1.017),(-2.224,1.036)]
            for x in (.921,.939):
                plate(carbon,[(s*x,y,z) for y,z in outline],(s*(1 if x>.93 else -1),0,0))
            tube(paint,[(s*.934,y,z) for y,z in outline],.009,6,True)
            tube(silver,[(s*.941,-2.192,1.071),(s*.942,-2.067,1.097)],.004,6)



        # Arrowhead LED headlamps above a split three-quarter intake
        for s in (-1,1):
            def lens(x,y,d=.013):return deckx(y,x*s,d)
            vals=[(.443,2.198,2.219),(.55,2.121,2.216),(.729,1.987,2.172),(.844,1.927,2.107),(.888,1.88,1.967)]
            belt(black,vals,lens,20,6,graphite,.009,(0,0,1))
            a=[(.476,2.201),(.633,2.15),(.809,2.045),(.858,1.952)]
            tube(whiteLED,line2(a,lambda x,y:lens(x,y,.029)),.011,7)
            for j in range(4):
                x=.616+.056*j;y=2.165-.031*j
                tube(whiteLED,[lens(x,y,.033),lens(x+.016,y-.048,.033)],.009,6)
            # black outer inlets with a red lift at lower lip
            belt(void,[(.481,.235,.368),(.535,.176,.391),(.703,.191,.457),(.837,.249,.469),(.865,.296,.314)],F(1,.032,s),18,3,carbon,.014,(0,1,0))
            for j in range(3):
                y=.248+j*.053
                tube(graphite,[end(s*x,y+.059*(x-.544),1,.043) for x in [lerp(.55,.821,t) for t in seq(10)]],(.006,.015),6,False,(0,0,1))
            tube(whiteLED,line2([(.522,.421),(.721,.487),(.826,.484),(.864,.43)],F(1,.041,s)),.009,6)
            strake=[(.417,.168),(.512,.212),(.782,.244),(.853,.302)]
            for q in range(len(strake)-1):
                x0,z0=strake[q];x1,z1=strake[q+1]
                grid(carbon,seq(4),[0,1],lambda t,v:end(s*lerp(x0,x1,t),lerp(z0,z1,t)-.015*(1-v),1,.028+v*.05),(0,1,1))
            tube(paint,line2(strake,F(1,.078,s),4),.013,7)
            # fluted central radiator outlet
            c=[(.031,.178,.304),(.108,.157,.332),(.37,.167,.379),(.47,.197,.286)]
            belt(void,c,F(1,.026,s),16,3,carbon,.015,(0,1,0))
            for j in range(9):
                x=.084+j*.037
                tube(graphite,[end(s*x,.175,1,.034),end(s*(x-.018),.304+x*.135,1,.034)],.005,5)
            tube(paint,[end(s*.018,.165,1,.043),end(s*.033,.286,1,.039),end(s*.162,.354,1,.026)],.009,6)
            # hood extractors
            vent=[(.133,1.501,1.655),(.193,1.431,1.663),(.422,1.46,1.577),(.468,1.465,1.509)]
            belt(carbon,vent,lens,12,3,black,.006,(0,0,1))
            for j in range(2):
                tube(black,[lens(x,1.478+.057*j+.043*(.46-x),.021) for x in [lerp(.181,.417,t) for t in seq(8)]],.009,6)
        badge(F(1,.014),(0,1,0),.423,.054)
    else:
        # rounded GT tail, chrome bridge and deep oval ruby lenses
        for s in (-1,1):
            eye(black,F(-1,.031,s),.578,.648,.234,.085,.79,silver,.011)
            eye(cherry,F(-1,.047,s),.578,.648,.216,.073,.863,brakeLED,.012)
            eye(black,F(-1,.062,s),.578,.648,.157,.043,.84,cherry,.006)
            tube(brakeDot,[end(s*x,.649,-1,.070) for x in (.462,.573,.702)],.0065,6)
            tube(whiteLED,[end(s*x,.546,-1,.018) for x in (.393,.465)],.007,6)
            tube(cherry,[end(s*x,.39,-1,.042) for x in (.581,.723,.801)],.013,6)
            # paired oval exhausts set into the wraparound valance
            tip(.623*s,.241,.119,.046,.871)
            tube(silver,[end(s*x,.549+.005*t,-1,.016) for t,x in zip(seq(11),[lerp(.518,.812,t) for t in seq(11)])],.005,6)
        xs=[lerp(-.846,.846,t) for t in seq(40)]
        tube(silver,[end(x,.728+.026*smooth(abs(x)/.46),-1,.022) for x in xs],.007,6)
        tube(black,[end(x,.354+.034*smooth(abs(x)/.66),-1,.043) for x in xs],(.039,.033),8,False,(0,0,1))
        tube(silver,[end(x,.363+.034*smooth(abs(x)/.66),-1,.073) for x in xs],(.012,.009),7,False,(0,0,1))
        for s in (-1,1):
            # rear brightwork wraps into the quarter panels
            for m,z,d,r in [(black,.388,.043,(.039,.033)),(silver,.397,.073,(.012,.009))]:
                p0=end(.846*s,z,-1,d)
                p1=side(-2.116,z,s,.048 if m==silver else .008)
                p2=side(-1.914,z+.011,s,.011 if m==silver else .003)
                tube(m,bez([p0,((.952 if m==silver else .92)*s,p0[1]+.051,z),p1,p2],16),lambda u:(r[0]*(1-.848*u*u),r[1]*(1-.848*u*u)),7,up=(0,0,1))
        c=[(-.816,.19,.27),(-.729,.163,.307),(-.432,.152,.291),(0,.131,.26),(.432,.152,.291),(.729,.163,.307),(.816,.19,.27)]
        belt(black,c,F(-1,.023),32,2,graphite,.011)
        for j in range(3):
            tube(graphite,[end(x,.169+.027*j+.016*(x/.41)**2,-1,.035) for x in [lerp(-.417,.417,t) for t in seq(13)]],.005,6)
        platecar(.476,.046,'TORINO')
        badge(F(-1,.024),(0,-1,0),.642,.089)
        # polished radiator surround and 24 flutes recessed behind the lip
        c=[(-.46,.338,.432),(-.395,.234,.514),(-.22,.208,.545),(0,.199,.559),
           (.22,.208,.545),(.395,.234,.514),(.46,.338,.432)]
        belt(void,c,F(1,.033),34,3,silver,.017,(0,1,0))
        for s in (-1,1):
            for j in range(12):
                x=.019+j*.035
                z,h=spline(c)(x)
                tube(silver,[end(s*x*(1-.022*sin(pi*t)),lerp(z+.007,h-.007,t),1,.05+.008*sin(pi*t)) for t in seq(4)],(.006,.011),6,False,(1,0,0))
            # secondary bumper inlet and chrome edge
            belt(black,[(.458,.261,.273),(.526,.199,.306),(.66,.226,.344),(.726,.254,.286)],F(1,.034,s),14,2,silver,.009,(0,1,0))
            for j in range(2):
                tube(graphite,[end(s*x,.235+.033*j+.076*(x-.531),1,.047) for x in (.514,.573,.672)],.006,5)
            # lamps sit up on rounded fenders
            def lamp(x,y,d=.013):return deckx(y,s*x,d)
            eye(black,lamp,.696,2.189,.124,.158,.86,silver,.014,(0,0,1))
            eye(carbon,lambda x,y:lamp(x,y,.022),.696,2.189,.102,.129,.871,whiteLED,.009,(0,0,1))
            for j in (-1,1):
                x=.696+.044*j
                point=deckx(2.224,s*x,.021)
                sphere(mirror,point,(.032,.033,.018),12,6)
                sphere(whiteLED,deckx(2.232,s*x,.037),(.016,.018,.007),10,5)
            tube(silver,[lamp(x,2.129,.032) for x in [.621,.641,.704,.759]],.007,7)
            eye(black,F(1,.027,s),.596,.451,.132,.046,.785,silver,.009,(0,1,0))
            tube(whiteLED,[end(s*x,.454,1,.042) for x in (.501,.574,.646,.695)],.008,6)
            tube(amber,[end(s*x,.454,1,.043) for x in (.696,.723)],.008,6)
            # polished brightwork carried from hood down the tail
            tube(paint,[deckx(y,s*x,.005) for x,y in zip([.291+.037*t for t in seq(32)],[lerp(.708,2.21,t) for t in seq(32)])],.006,6)
        tube(silver,[end(x,.377,1,.061) for x in (-.437,-.304,-.22,.22,.304,.437)],.007,6)
        eye(black,F(1,.074),0,.389,.105,.051,.9,silver,.006,(0,1,0))
        badge(F(1,.081),(0,1,0),.391,.076)
        tube(silver,[deckx(y,0,.005) for y in [lerp(.715,2.286,t) for t in seq(33)]],.004,6)


    # Tinted glass lets a darkened cabin read through reflections on the road.
    # The seats, helmet, steering wheel and hands live in the 3-D cabin.
    def shelf(y,u):
        width,_,_,z=roof(y)
        x=u*width
        return x,y,max(deckx(y,x)[2]+.011,z-.008+.009*abs(u)**7)
    grid(black,[lerp(rearY+.016,frontY-.018,t) for t in seq(32)],[-.994,-.91,-.72,-.4,0,.4,.72,.91,.994],shelf,(0,0,1))
    # black inside lintel and C-pillar linings
    grid(void,[lerp(rearG,frontG,t) for t in seq(11)],roofT,lambda y,u:dome(y,u,-.012),(0,0,-1))
    for s in (-1,1):
        grid(black,[lerp(rearY,yl,t) for t in seq(9)],seq(5),lambda y,u:dome(y,s*(1+u),-.009),(-s,0,0))
        grid(black,[lerp(yr,frontY,t) for t in seq(7)],seq(5),lambda y,u:dome(y,s*(1+u),-.009),(-s,0,0))
    # side-bolstered bucket seats with shoulder piping
    seatY=-.398 if A else -.644
    eyeZ=1.037 if A else 1.162
    for s in (-1,1):
        seatX=.346*s
        sphere(black,(seatX,seatY,eyeZ-.191),(.244,.108,.219),14,7)
        sphere(carbon,(seatX,seatY-.014,eyeZ+.009),(.143,.083,.111),14,7)
        for f in (-1,1):
            tube(carbon,[(seatX+.189*f,seatY+.063,eyeZ-.23),(seatX+.201*f,seatY+.029,eyeZ-.107),
                         (seatX+.12*f,seatY-.012,eyeZ+.008)],.039,8)
            tube(cherry if A else graphite,[(seatX+.171*f,seatY+.099,eyeZ-.213),
                         (seatX+.182*f,seatY+.065,eyeZ-.111),(seatX+.106*f,seatY+.033,eyeZ+.012)],.008,6)
    # Driver leans back slightly, head forward of the seat. A smoked visor,
    # helmet band and arm contours read even at menu viewing distances.
    x=-.346;y=seatY+.191
    sphere(carbon,(x,y-.019,eyeZ-.218),(.205,.128,.176),14,8)
    sphere(graphite,(x,y,eyeZ),(.109,.128,.131),20,10)
    sphere(black,(x,y+.049,eyeZ-.006),(.112,.103,.068),16,8)
    tube(black,[(x+.107*cos(t),y+.126*sin(t),eyeZ+.039) for t in [pi*q for q in seq(14)]],.011,6)
    tube(graphite,[(x+.104*cos(t),y+.153*sin(t),eyeZ-.042) for t in [pi*q for q in seq(14)]],.007,5)
    z=eyeZ-.209
    tube(black,[(x+.141*cos(t),y+.372-.028*sin(t),z+.14*sin(t)) for t in [i*TAU/22 for i in range(22)]],.019,6,True)
    sphere(black,(x,y+.381,z),(.063,.032,.059),12,6)
    for s in (-1,1):
        tube(carbon,[(x+.147*s,y,eyeZ-.152),(x+.188*s,y+.165,eyeZ-.221),
                     (x+.135*s,y+.323,eyeZ-.159)],lambda t:.059-.023*t,8)
        sphere(black,(x+.132*s,y+.343,eyeZ-.162),(.04,.055,.043),10,6)
    # Center mirror and dashboard
    tube(black,[(0,frontG+.046,dome(frontG+.046,0)[2]-.002),(0,frontG+.09,eyeZ+.051)],.011,6)
    sphere(black,(0,frontG+.09,eyeZ+.034),(.117,.038,.034),14,6)
    tube(black,[shelf(frontY-.224,u) for u in (-.905,-.62,0,.62,.905)],.033,7)

    # Instrument binnacle and cowl connect the wheel to the dashboard
    tube(carbon,[(x,y+.399,z),(x,y+.544,z-.026)],.041,9)
    sphere(black,(x,y+.561,z-.014),(.187,.127,.091),16,7)
    sphere(carbon,(0,y+.656,eyeZ-.286),(.644,.173,.076),20,7)
    tube(black,[(0,seatY,.806 if A else .906),(0,y+.604,.795 if A else .881)],(.098,.051),12,up=(1,0,0))




    # Organise editable Blender assets by part plus material. Selection export
    # avoids modifying one vehicle while the other is being exported.
    collection=bpy.data.collections.new('Apex • MR' if A else 'Torino • FR')
    scene.collection.children.link(collection)
    root=bpy.data.objects.new(id.upper(),None)
    collection.objects.link(root)
    root.empty_display_type='PLAIN_AXES'
    root.empty_display_size=.3
    roots={None:root}
    for name,c in wheelOrigins.items():
        w=bpy.data.objects.new(name,None)
        collection.objects.link(w)
        w.parent=root;w.location=c;w.empty_display_type='PLAIN_AXES';w.empty_display_size=.13
        roots[name]=w
    tri=0
    for (part,mat),B in batches.items():
        label=(part or 'Coachwork')+' • '+mat.name
        mesh=bpy.data.meshes.new(label)
        if mat==paint:
            # share tangent normals across the roof seals, shoulders and bumper radii
            lut={};points=[];idx=[]
            for p in B.vertices:
                k=tuple(round(t,5) for t in p)
                if k not in lut:
                    lut[k]=len(points);points.append(p)
                idx.append(lut[k])
            B.vertices=points
            B.faces=[tuple(dict.fromkeys(idx[i] for i in f)) for f in B.faces]
            B.smooth=[sm for f,sm in zip(B.faces,B.smooth) if len(f)>2]
            B.faces=[f for f in B.faces if len(f)>2]
        mesh.from_pydata(B.vertices,[],B.faces)
        mesh.materials.append(mat)
        mesh.polygons.foreach_set('use_smooth',B.smooth)
        mesh.validate()
        mesh.update()
        obj=bpy.data.objects.new(label,mesh)
        collection.objects.link(obj)
        obj.parent=roots[part]
        tri+=sum(len(f)-2 for f in B.faces)
    batches.clear()
    bpy.ops.object.select_all(action='DESELECT')
    for o in collection.objects:o.select_set(True)
    bpy.context.view_layer.objects.active=root
    bpy.context.view_layer.update()
    out=HOME/'models'/f'{id}.glb'
    bpy.ops.export_scene.gltf(filepath=str(out),use_selection=True,export_format='GLB',export_yup=True,
        export_cameras=False,export_lights=False,export_texcoords=False,export_tangents=False,export_normals=True,
        export_materials='EXPORT',export_animations=False,export_skins=False,export_morph=False,
        export_copyright='Original model for Shanhe Chiji')
    print('WROTE',id,'triangles',tri,'bytes',out.stat().st_size,flush=True)
    for o in collection.objects:
        if o!=root:o.name=id+'.'+o.name
    root.location.x=-1.48 if A else 1.48
    return root

a=make('apex')
b=make('torino')
bpy.ops.object.select_all(action='DESELECT')
for screen in bpy.data.screens:
    for area in screen.areas:
        if area.type=='VIEW_3D':
            space=area.spaces.active
            space.overlay.show_overlays=False
            space.shading.color_type='MATERIAL'
            space.shading.light='STUDIO'
            space.region_3d.view_location=(0,0,.54)
            space.region_3d.view_distance=8
bpy.ops.wm.save_as_mainfile(filepath=str(HOME/'blender'/'双门跑车.blend'),compress=True,relative_remap=False)


