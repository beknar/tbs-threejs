"""Blender 5.1 background export. The Medic uses the Soldier animation skeleton."""
import bpy
from math import sin,cos,pi
from mathutils import Vector
from pathlib import Path

root=Path(__file__).resolve().parent
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=str(root/'public/models/warrior3.glb'),bone_heuristic='BLENDER')
rig=next(o for o in bpy.context.scene.objects if o.type=='ARMATURE')
rig.animation_data_clear()
rig.data.pose_position='REST'
for o in list(bpy.context.scene.objects):
    if o!=rig:bpy.data.objects.remove(o,do_unlink=True)

skin='ffceb0'; ivory='f8f6ff'; shadow='cccbe1'; shirt='344878'; denim='304263'
navy='192642'; ink='16192b'; gold='dea266'; hair='edbd81'; shine='ffe0aa'
red='852a3a'; pink='ff9290'; silver='bdccdb'; hose='493941'; black='221e29'
verts=[];faces=[];weights=[];colors=[]
def blend(a,b,t):
    t=max(0,min(1,t))
    return {a:1-t,b:t}
def torso(p):
    z=p[2]
    if z<.635:return blend('pelvis','spine_01',(z-.575)/.06)
    if z<.71:return blend('spine_01','spine_02',(z-.635)/.075)
    return blend('spine_02','spine_03',(z-.71)/.05)
def mesh(rows,color,bone,closed=True,caps=False):
    start=len(verts);n=len(rows[0])
    for row in rows:
        for v in row:
            verts.append(v)
            weights.append({bone:1} if isinstance(bone,str) else bone(v))
            colors.append(color)
    for j in range(len(rows)-1):
        for i in range(n if closed else n-1):
            a=start+j*n+i;b=start+j*n+(i+1)%n
            faces.append((a,b,b+n,a+n))
    if caps:
        faces.append(tuple(reversed(range(start,start+n))))
        k=start+n*(len(rows)-1)
        faces.append(tuple(range(k,k+n)))
def loft(profile,color,bone,n=24,cut=0):
    rows=[]
    for z,x,y,w,d in profile:
        gap=cut(z) if callable(cut) else cut
        angles=[gap+(2*pi-2*gap)*i/n for i in range(n+int(bool(cut)))]
        rows.append([(x+w*sin(a),y-d*cos(a),z) for a in angles])
    mesh(rows,color,bone,not cut,not cut)
def oval(c,r,color,bone,n=16):
    x,y,z=c;w,d,h=r
    loft([(z+h*sin(a),x,y,w*cos(a),d*cos(a)) for a in [-1.56+i*3.12/12 for i in range(13)]],color,bone,n)
def line(points,r,color,bone,n=8):
    rows=[];u=None
    for i,p in enumerate(points):
        t=(Vector(points[min(i+1,len(points)-1)])-Vector(points[max(i-1,0)])).normalized()
        if u is None:u=t.orthogonal()
        u=(u-t*u.dot(t)).normalized();v=t.cross(u)
        radius=r[i] if isinstance(r,list) else r
        rows.append([tuple(Vector(p)+radius*(cos(j*2*pi/n)*u+sin(j*2*pi/n)*v)) for j in range(n)])
    mesh(rows,color,bone,True,True)
def strip(points,color,bone):
    mesh([[(x-w,y,z),(x+w,y,z)] for x,y,z,w in points],color,bone,False)
def headHair(p):return blend('spine_03','head',(p[2]-.77)/.14)
head='head'
loft([(.556,0,-.02,.092,.067),(.61,0,-.018,.077,.056),(.66,0,-.019,.069,.054),
      (.724,0,-.023,.081,.067),(.76,0,-.025,.093,.073),(.806,0,-.012,.099,.061),
      (.837,0,-.009,.082,.043),(.848,0,-.01,.038,.032)],shirt,torso)
loft([(.824,0,-.011,.038,.03),(.892,0,-.017,.032,.03),(.923,0,-.02,.038,.038)],skin,'neck_01')
loft([(.513,0,-.021,.106,.073),(.555,0,-.02,.107,.075),(.609,0,-.02,.08,.059)],denim,'pelvis')
loft([(.596,0,-.02,.085,.063),(.613,0,-.02,.082,.062)],black,'pelvis')
line([(-.014,-.085,.598),(.014,-.085,.598),(.014,-.085,.611),(-.014,-.085,.611),(-.014,-.085,.598)],.0025,silver,'pelvis')
# An open coat with a contrasting facing and a divided, leg-weighted skirt.
def coatWeight(p):
    x,y,z=p
    if z>=.56:return torso(p)
    f=max(0,min(.8,(.56-z)*3.5))*min(1,abs(x)*13)
    return {'pelvis':1-f,'thigh_l' if x>0 else 'thigh_r':f}
coat=[(.255,0,.019,.189,.141),(.35,0,.012,.158,.119),(.47,0,-.008,.146,.119),
      (.543,0,-.014,.137,.112),(.604,0,-.014,.11,.088),(.679,0,-.013,.092,.072),
      (.751,0,-.018,.108,.087),(.807,0,-.01,.12,.075),(.84,0,-.009,.101,.056),(.852,0,-.01,.052,.04)]
def gap(z):return .59+max(0,.59-z)*1.22
loft(coat,ivory,coatWeight,40,gap)
loft([coat[0],(.269,0,.019,.189,.141)],shadow,coatWeight,40,gap)
for z,w,y in [(.795,.073,.067),(.619,.076,.073)]:
    line([(w*t,y-.024*t*t,z+.009*t*t) for t in [-1,-.75,-.5,-.25,0,.25,.5,.75,1]],.002,shadow,torso)
strip([(0,.077,.629,.061),(0,.078,.609,.064)],shadow,torso)
for side in [-1,1]:
    oval((side*.051,.079,.619),(.005,.003,.005),silver,torso)
for s,side in [(1,'l'),(-1,'r')]:
    thigh='thigh_'+side;calf='calf_'+side;foot='foot_'+side
    upper='upperarm_'+side;lower='lowerarm_'+side;hand='hand_'+side
    def leg(p):return blend(calf,thigh,(p[2]-.266)/.066)
    def sleeve(p):
        x=abs(p[0])
        if x<.116:return blend('spine_03',upper,(x-.052)/.064)
        return blend(upper,lower,(x-.194)/.052)
    def legpart(profile,color,bone):
        loft([(z,s*x,y,w,d) for z,x,y,w,d in profile],color,bone)
    legpart([(.431,.055,-.023,.047,.051),(.525,.052,-.02,.052,.064),(.555,.052,-.02,.05,.058)],skin,thigh)
    legpart([(.488,.055,-.021,.055,.062),(.543,.053,-.02,.055,.069),(.568,.051,-.019,.051,.064)],denim,thigh)
    legpart([(.485,.055,-.021,.056,.063),(.502,.055,-.021,.056,.065)],navy,thigh)
    legpart([(.065,.06,-.002,.022,.025),(.105,.059,-.002,.019,.022),(.198,.056,.001,.032,.037),
        (.241,.055,-.005,.034,.038),(.286,.054,-.018,.031,.034),(.314,.054,-.02,.032,.035),
        (.396,.054,-.022,.043,.047),(.426,.055,-.022,.046,.051)],hose,leg)
    legpart([(.413,.055,-.022,.046,.051),(.438,.055,-.022,.049,.054)],black,thigh)
    legpart([(.006,.063,-.062,.029,.057),(.02,.063,-.049,.032,.071),
             (.039,.06,-.024,.029,.046),(.073,.06,-.001,.024,.029)],ink,foot)
    line([(s*.06,.012,.056),(s*.06,.018,.003)],[.012,.004],ink,foot)
    line([(s*x,-.01,z) for x,z in [(.055,.817),(.093,.817),(.128,.818),(.19,.822),(.213,.822),(.229,.822),(.26,.824),(.318,.828),(.337,.829)]],
         [.026,.042,.038,.032,.034,.032,.03,.034,.035],ivory,sleeve,20)
    line([(s*.335,-.009,.829),(s*.345,-.009,.829)],.029,navy,lower)
    oval((s*.373,-.008,.829),(.048,.025,.016),skin,hand)
    for j,f in enumerate(['index','middle','ring','pinky','thumb']):
        names=[f+'_%02d_'%k+side for k in range(1,4)]
        pts=[rig.data.bones[b].head_local.copy() for b in names]
        pts.append(pts[-1]+(pts[-1]-pts[-2])*.88)
        for k,name in enumerate(names):line([pts[k],pts[k+1]],.006 if j!=4 else .008,skin,name)
    strip([(s*.036,-.049,.854,.015),(s*.066,-.071,.806,.027),(s*.061,-.098,.777,.011),
           (s*.068,-.096,.764,.02),(s*.053,-.08,.681,.002)],shadow,torso)
    strip([(s*.032,-.054,.851,.014),(s*.052,-.075,.811,.016),(s*.031,-.091,.792,.002)],navy,torso)
    line([(s*w*sin(gap(z)),y-d*cos(gap(z)),z) for z,_,y,w,d in coat],.0027,shadow,coatWeight)
    def lapel(z,t):
        for a,b in zip(coat,coat[1:]):
            if a[0]<=z<=b[0]:
                f=(z-a[0])/(b[0]-a[0])
                y,w,d=[a[j]+f*(b[j]-a[j]) for j in (2,3,4)]
                return (s*(w+.003)*sin(t),y-(d+.003)*cos(t),z)
    mesh([[lapel(z,.78+j*.08) for j in range(7)] for z in [.48,.51,.543,.566]],shadow,coatWeight,False)
    line([lapel(.566,.78+j*.08) for j in range(7)],.003,ivory,coatWeight)
    line([(s*.027,.013,.867),(s*.044,-.026,.852),(s*.069,-.072,.819),(s*.074,-.092,.784),
          (s*.077,-.099,.745)],.0037,ink,torso)
    for z in [.654,.577,.513]:
        oval(lapel(z,gap(z)+.075),(.004,.003,.004),silver,coatWeight)
line([(-.077,-.099,.745),(-.093,-.094,.732),(-.097,-.093,.698),(-.088,-.095,.696)],.003,silver,torso)
line([(-.077,-.099,.745),(-.063,-.096,.728),(-.059,-.098,.698),(-.067,-.099,.696)],.003,silver,torso)
oval((.077,-.091,.744),(.017,.007,.017),ink,torso)
oval((.077,-.096,.744),(.014,.006,.014),silver,torso)
strip([(0,-.078,.818,.019),(0,-.105,.785,.01),(0,-.107,.752,.012),(0,-.096,.699,.016),
       (0,-.09,.63,.019),(0,-.089,.611,.001)],red,torso)
for i in range(7):
    z=.642+i*.021;y=-.094-max(0,.08-abs(.751-z))*.21
    line([(-.012,y,z-.009),(.012,y,z+.009)],.0015,pink,torso)
# Stylised face, eyes and fine wire frames.
loft([(.873,0,-.047,.009,.014),(.889,0,-.035,.033,.039),(.917,0,-.024,.056,.059),
      (.956,0,-.018,.062,.066),(.997,0,-.012,.058,.059),(1.019,0,-.008,.029,.032)],skin,head,32)
line([(-.008,-.078,.899),(0,-.079,.9),(.008,-.078,.899)],.00095,red,head)
line([(-.008,-.093,.932),(0,-.094,.935),(.008,-.093,.932)],.0017,ink,head)
for s in [-1,1]:
    oval((s*.059,-.015,.925),(.012,.01,.02),skin,head)
    oval((s*.025,-.079,.933),(.017,.005,.011),ivory,head)
    oval((s*.025,-.083,.933),(.008,.003,.011),shirt,head)
    oval((s*.025,-.085,.935),(.005,.002,.008),ink,head)
    oval((s*.022,-.087,.938),(.0025,.001,.0025),ivory,head)
    line([(s*.009,-.083,.939),(s*.024,-.086,.944),(s*.043,-.078,.942)],.0023,ink,head)
    line([(s*(.029+.023*cos(i*pi/16)),-.092+.005*cos(i*pi/16),.931+.016*sin(i*pi/16)) for i in range(33)],.0018,ink,head)
    line([(s*.051,-.087,.938),(s*.061,-.017,.94)],.0018,ink,head)
# Layered tapering locks. The ends follow the upper back when turning.
loft([(.951,0,-.011,.071,.077),(.984,0,-.011,.068,.073),(1.012,0,-.008,.053,.059),
      (1.028,0,-.009,.03,.033),(1.034,0,-.01,.002,.003)],hair,head,36)
for i in range(19):
    t=pi*(.42+1.16*i/18);x=sin(t);y=-cos(t)
    end=.66+.047*cos(i*2.13)
    line([(x*.038,-.01+y*.044,1.011),(x*.057,-.008+y*.057,.983),
          (x*.061,-.004+y*.065,.924),(x*.065,.021+y*.052,.861),
          (x*.077,.07+y*.025,.807),(x*.084,.089+y*.017,.742),
          (x*.099,.113+y*.014,end)],[.014,.017,.018,.019,.019,.015,.001],(hair,shine,gold,hair)[i%4],headHair,10)
for s in [-1,1]:
    for j in range(4):
        x=s*(.005+j*.014)
        line([(x*.45,-.039,1.02),(x*.8,-.077,.992),(x,-.085+j*.002,.966),
            (x+s*.009,-.087+j*.003,.945+.006*j)],[.006,.013,.01,.0006],hair if j%2 else shine,head)
    line([(s*.049,-.052,.988),(s*.058,-.062,.95),(s*.061,-.069,.889),
          (s*.055,-.082,.835),(s*.066,-.11,.779)],[.011,.009,.008,.006,.0006],hair,headHair)
meshdata=bpy.data.meshes.new('Medic')
meshdata.from_pydata(verts,[],faces)
meshdata.update()
for f in meshdata.polygons:f.use_smooth=True
col=meshdata.color_attributes.new(name='Fabric',type='BYTE_COLOR',domain='POINT')
for v,c in zip(col.data,colors):
    v.color_srgb=tuple(int(c[i:i+2],16)/255 for i in [0,2,4])+(1,)
obj=bpy.data.objects.new('Medic',meshdata)
bpy.context.collection.objects.link(obj)
obj.parent=rig
obj.modifiers.new('Skin','ARMATURE').object=rig
groups={b.name:obj.vertex_groups.new(name=b.name) for b in rig.data.bones}
for i,links in enumerate(weights):
    for b,w in links.items():
        if w:groups[b].add([i],w,'REPLACE')
bpy.ops.export_scene.gltf(filepath=str(root/'.export/medic-legacy.glb'),export_animations=False,
    export_morph=False,export_materials='NONE',export_vertex_color='ACTIVE',export_all_vertex_colors=True,
    export_apply=False,export_skins=True)
