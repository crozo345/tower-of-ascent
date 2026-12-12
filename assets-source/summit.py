"""Blender 5: run with --background --factory-startup --python summit.py."""
import bpy, bmesh
from pathlib import Path
from math import pi, sin, cos
from mathutils import Vector

assert bpy.app.background, 'Use an isolated background Blender'
folder = Path(__file__).parent
output = folder.parent / 'public/models'
output.mkdir(exist_ok=True, parents=True)
scene = bpy.data.scenes.new('Summit Works')
bpy.context.window.scene = scene
scene.unit_settings.system = 'METRIC'
navy, ink, steel, snow, aqua, blue, brass = '253655','101e32','89a6bc','edf5fa','51e5ff','137cc7','ffa536'
red, wine, skin, denim = 'd63735','802439','fff3e6','344663'
materials = {}
verts, faces, shades = [], [], []

def loft(rings, color, smooth=False):
    start, n = len(verts), len(rings[0])
    for ring in rings:
        assert len(ring) == n
        verts.extend(ring)
    def face(indices, tint, curved=False):
        faces.append(indices)
        shades.append((tint, curved))
    palette = color if isinstance(color, list) else [color]*len(rings)
    face(list(reversed(range(start,start+n))),palette[0])
    for j in range(len(rings)-1):
        for i in range(n):
            a,b = start+j*n+i,start+j*n+(i+1)%n
            face([a,b,b+n,a+n],palette[j],smooth)
    last = start+(len(rings)-1)*n
    face(list(range(last,last+n)),palette[-1])

def disk(x,y,profile,c,n=24):
    loft([[(x+r*cos(i*2*pi/n),y+r*sin(i*2*pi/n),z) for i in range(n)] for z,r in profile],c)

def strip(x,y,z,w,d,h,c):
    loft([[(x+i*w/2,y+j*d/2,z+k*h/2) for i,j in ((1,1),(-1,1),(-1,-1),(1,-1))] for k in (-1,1)],c)

def slab(x,y,z,w,d,h,c,corner=.08,bevel=.012,angle=0):
    a,b = w/2,d/2
    k = min(corner,a*.75,b*.75)
    e = min(bevel,k*.6,h*.32)
    path = [(a,b-k),(a-k,b),(-a+k,b),(-a,b-k),(-a,-b+k),(-a+k,-b),(a-k,-b),(a,-b+k)]
    def point(u,v,t,dz):
        u,v=u*(1-t/a),v*(1-t/b)
        return x+u*cos(angle)-v*sin(angle),y+v*cos(angle)+u*sin(angle),z+dz
    loft([[point(u,v,t,dz) for u,v in path] for t,dz in [(e,-h/2),(0,-h/2+e),(0,h/2-e),(e,h/2)]],c)

def finish(name, pos, metal=.22, rough=.42):
    mesh=bpy.data.meshes.new(name)
    mesh.from_pydata(verts,[],faces)
    assert not mesh.validate(), name
    layer=mesh.color_attributes.new(name='Enamel', type='BYTE_COLOR',domain='CORNER')
    for p,(hexcol,smooth) in zip(mesh.polygons,shades):
        p.use_smooth=smooth
        rgb=[v/255 for v in bytes.fromhex(hexcol)]
        for idx in p.loop_indices: layer.data[idx].color_srgb=(*rgb,1)
    bm=bmesh.new(); bm.from_mesh(mesh)
    assert all(e.is_manifold for e in bm.edges),name
    bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces))
    bm.to_mesh(mesh); bm.free()
    obj=bpy.data.objects.new(name,mesh); scene.collection.objects.link(obj)
    obj.location=pos
    key=(metal,rough)
    if key not in materials:
        mat=bpy.data.materials.new('Finish_'+str(len(materials)))
        mat.use_nodes=True
        tree=mat.node_tree; shader=tree.nodes.get('Principled BSDF')
        col=tree.nodes.new('ShaderNodeVertexColor'); col.layer_name='Enamel'
        tree.links.new(col.outputs['Color'],shader.inputs['Base Color'])
        shader.inputs['Metallic'].default_value=metal
        shader.inputs['Roughness'].default_value=rough
        materials[key]=mat
    mesh.materials.append(materials[key])
    verts.clear(); faces.clear(); shades.clear()
    return obj

# Twin step dies, reeded edge, raised five-point relief on both faces.
disk(0,0,[(-.082,.38),(-.088,.43),(-.064,.48),(.064,.48),(.088,.43),(.082,.38)],['ffd558','ffb421','e7850c','ffb421','ffe178','ed970c'],32)
for s in (-1,1):
    loft([[(r*(1 if i%2==0 else .52)*cos(pi/2+i*pi/5),r*(1 if i%2==0 else .52)*sin(pi/2+i*pi/5),s*z) for i in range(10)] for r,z in [(.339,.079),(.339,.104),(.301,.132)]],['c97006','fff3a4','ffda4c'])
for i in range(24):
    a=i*pi/12
    loft([[(r*cos(a)-t*sin(a),r*sin(a)+t*cos(a),z) for r,t in [(.47,-.018),(.485,-.018),(.485,.018),(.47,.018)]] for z in [-.052,.052]],'ffca38')
verts[:]=[(x,-z,y) for x,y,z in verts]
finish('Mint',(0,-3,1),.68,.27)
disk(0,0,[(-.082,.436),(-.05,.48),(.05,.48),(.082,.436)],['ffcd43','e98a0a','ffcd43','ee980a'],16)
for s in (-1,1):
    loft([[(r*(1 if i%2==0 else .52)*cos(pi/2+i*pi/5),r*(1 if i%2==0 else .52)*sin(pi/2+i*pi/5),s*z) for i in range(10)] for r,z in [(.339,.079),(.308,.126)]],'ffe576')
verts[:]=[(x,-z,y) for x,y,z in verts]
finish('MintFar',(1.1,-3,1),.68,.27)

for j,kind in enumerate(['Step','Landing','Shuttle']):
    slab(0,0,-.22,2.78,2.78,.56,navy,.32,.08)
    slab(0,0,.025,2.97,2.97,.18,steel,.28,.034)
    slab(0,0,.248,3,3,.456,[blue,'1278b1','cd620d'][j],.25,.055)
    slab(0,0,.468,2.79,2.79,.064,['3db5e5','98daed','ffb62b'][j],.255,.02)
    for s in (-1,1):
        slab(1.265*s,0,.489,.07,1.93,.028,snow,.03,.006)
        for t in (-1,1):
            slab(1.19*s,1.19*t,.487,.245,.245,.032,navy,.062,.008)
            disk(1.19*s,1.19*t,[(.49,.064),(.508,.05)],steel,6)
        if j==2:
            slab(1.345*s,0,-.21,.31,2.2,.43,ink,.11,.045)
            slab(1.47*s,0,-.21,.06,1.67,.09,brass,.025)
        for t in range(j+1):
            slab(s*.298,(t-j/2)*.44,.491,.715,.14,.024,snow,.04,.005,-s*.5)
    finish(kind,(-4+j*4,4,.5))

for s in (-1,1):
    slab(s*.694,0,0,.212,.34,2.4,navy,.056,.026)
    slab(s*.694,-.17,0,.092,.025,2.26,aqua,.01,.004)
    for t in (-1,1): slab(s*.694,0,t*1.09,.212,.42,.22,steel,.05,.02)
for i in range(5):
    z=(i-2)*.46
    slab(0,0,z,1.28,.26,.144,blue,.064,.025)
    slab(0,-.12,z,.99,.055,.097,snow,.02,.009)
finish('Rung',(3,0,1.2))
disk(0,0,[(-.5,.84),(-.39,.98),(-.22,1),(.18,.9),(.37,1),(.5,.96)], [ink,steel,navy,brass,ink,'0d906d'])
disk(0,0,[(.48,.77),(.505,.73)],'24d698')
for s in (-1,1):
    for t in (-1,1): slab(.19*s,t*.17,.485,.46,.1,.05,snow,.04,.01,-s*.5)
finish('Spring',(6,0,.5))
slab(0,0,.093,2.14,2.14,.186,navy,.34,.035)
slab(0,0,.216,2.2,2.2,.154,snow,.4,.03)
disk(0,0,[(.283,.91),(.33,.838),(.346,.794)],[steel,blue,ink],32)
for s in (-1,1):
    for t in (-1,1): slab(.828*s,.828*t,.248,.396,.214,.156,blue,.07,.024,-s*t*pi/4)
finish('Beacon',(-3,0,0))
disk(0,0,[(-.07,5.72),(-.018,5.8),(.07,5.72)],[navy,steel,'507194'],64)
disk(0,0,[(.055,5.29),(.075,5.18)],[aqua,'183452'],64)
disk(0,0,[(.06,3.46),(.08,3.4)],[steel,'315073'],48)
for i in range(24):
    a=i*pi/12
    slab(4.74*cos(a),4.74*sin(a),.07,.68,.1 if i%3 else .33,.024,brass if i%3==0 else snow,.042,.004,a)
for i in range(3):
    for s in (-1,1): slab(s*.59,.34+i*.69,.075,1.42,.224,.022,aqua,.05,.004,s*.52)
finish('Dais',(0,13,0))

# Runner: rigid segments in local joint space. X right, -Y forward.
def lock(points,width,color):
    rings=[]
    steps=8 if width>.025 else 5
    for j in range(steps+1):
        t=j/steps; u=1-t
        a,b,c,d=map(Vector,points)
        p=a*u**3+3*b*u*u*t+3*c*u*t*t+d*t**3
        axis=((b-a)*u*u+2*(c-b)*u*t+(d-c)*t*t).normalized()
        if j==0: side=axis.orthogonal().normalized()
        side=(side-axis*side.dot(axis)).normalized(); normal=axis.cross(side)
        r=width*(.64+.36*sin(pi*t))*(1-.91*t**6)
        rings.append([p+r*(cos(i*pi/5)*side+sin(i*pi/5)*normal) for i in range(10)])
    loft(rings,color,True)

disk(0,0,[(-.008,.152),(.02,.207),(.078,.237),(.364,.247),(.44,.23),(.493,.173),(.518,.114)],skin,32)
for s in (-1,1):
    x=s*.079
    lock([(x,-.227,.216),(x,-.24,.222),(x,-.24,.288),(x,-.222,.294)],.019,ink)
    lock([(s*.04,-.243,.316),(s*.066,-.247,.337),(s*.104,-.23,.34),(s*.125,-.21,.325)],.009,'5a260f')
    slab(s*.244,0,.208,.062,.098,.126,skin,.025,.014)
    slab(x-.004,-.256,.267,.009,.005,.012,snow,.002,.001)
lock([(-.073,-.23,.171),(-.032,-.26,.112),(.045,-.26,.12),(.076,-.23,.18)],.009,'652b28')
finish('LeoFace',(0,0,1.4),0,.56)
leo_face=scene.objects['LeoFace']
for polygon in leo_face.data.polygons:
    # Preserve shared topology when copying the expression to the second face.
    faces.append(list(polygon.vertices))
    rgb=leo_face.data.color_attributes[0].data[polygon.loop_start].color_srgb
    shades.append((''.join(f'{round(c*255):02x}' for c in rgb[:3]),polygon.use_smooth))
verts.extend([tuple(v.co) for v in leo_face.data.vertices])
for s in (-1,1):
    lock([(.083*s,-.244,.275),(.106*s,-.243,.277),(.115*s,-.231,.27),(.131*s,-.217,.297)],.009,ink)
    lock([(.106*s,-.219,.207),(.125*s,-.22,.206),(.146*s,-.203,.21),(.164*s,-.18,.217)],.012,'ee9a89')
finish('MayaFace',(1.6,0,1.39),0,.56)
disk(0,0,[(.389,.255),(.47,.257),(.533,.196),(.57,.109)],'ad270e')
for i in range(-5,6):
    a=i*.34; x,y=sin(a),cos(a)
    lock([(.246*x,.253*y,.113),(.336*x,.34*y,.389),(.25*x,.259*y,.536),(.046*x,.055+.045*y,.604)],.088,['b6250a','d43d0c','a0210d'][i%3])
disk(0,.05,[(.526,.096),(.577,.118),(.598,.112)],brass)
for i in range(6):
    a=i*pi/3; x,y=sin(a),cos(a)
    lock([(0,.045,.576),(.202*x,.05+.202*y,.632),(.14*x,.06+.14*y,.815),(0,.055,.733)],.077,['d6390c','ae260a'][i%2])
for s in (-1,1):
    lock([(-.07,-.022,.54),(.338*s,-.086,.578),(.247*s,-.146,.185),(.228*s,-.162,.053)],.075,'c83b0a')
    lock([(.272*s,-.128,.292),(.24*s,-.181,.154),(.212*s,-.148,.063),(.276*s,-.132,.01)],.04,'b82c09')
lock([(-.081,-.077,.534),(-.204,-.23,.567),(-.186,-.25,.39),(-.203,-.175,.309)],.069,'ea520e')
lock([(-.075,-.115,.542),(-.138,-.253,.552),(-.098,-.266,.413),(-.043,-.241,.369)],.056,'b53009')
lock([(-.132,-.082,.542),(.044,-.207,.655),(.128,-.206,.443),(.219,-.17,.326)],.088,'b32408')
lock([(-.117,-.132,.545),(-.043,-.352,.57),(.064,-.287,.363),(.209,-.195,.327)],.078,'e64c10')
lock([(-.106,-.18,.561),(-.034,-.345,.554),(.084,-.339,.361),(.182,-.225,.349)],.017,'ff8523')
finish('MayaHair',(1.6,0,1.39),.03,.4)
for i in range(-3,4):
    a=i*.36; x,y=sin(a),cos(a)
    lock([(.246*x,.243*y-.18,-.008),(.286*x,.28*y-.18,-.21),(.254*x,.307*y-.18,-.307),(.25*x,.276*y-.18,-.41+.04*abs(i))],.073,['c63309','ac2607'][i%2])
finish('MayaBack',(1.6,.18,1.81),.03,.4)
berry='a43263'
slab(0,0,.294,.54,.335,.595,blue,.08,.038)
slab(0,0,.048,.546,.341,.1,navy,.08,.02)
slab(0,0,.564,.563,.383,.103,'79c9ee',.076,.02)
slab(0,-.165,.298,.167,.026,.568,snow,.01,.004)
slab(0,.169,.38,.403,.177,.416,navy,.081,.039)
slab(0,.251,.294,.316,.095,.176,berry,.043,.025)
for s in (-1,1):
    slab(.16*s,-.165,.382,.054,.044,.406,navy,.017,.008)
    slab(.16*s,-.197,.277,.066,.027,.052,brass,.01,.004)
finish('MayaJacket',(1.6,0,.74),.03,.56)
disk(0,0,[(.396,.251),(.489,.244),(.548,.184),(.57,.09)],'602808')
for i in range(-5,6):
    a=i*.335; x,y=sin(a),cos(a)
    lock([(0,0,.51),(.3*x,.29*y,.6),(.293*x,.29*y,.286),(.242*x,.25*y,.12+.018*cos(3*i))],.082,['7b340d','994411','b25917'][i%3])
for s in (-1,1):
    lock([(-.05,0,.54),(.25*s,-.09,.688),(.316*s,-.116,.358),(.268*s,-.104,.138)],.083,'a1470e')
    lock([(-.055,-.146,.536),(.2*s,-.252,.588),(.224*s,-.21,.405),(.228*s,-.149,.198)],.065,'bf6119')
    lock([(-.045,-.136,.544),(.13*s,-.246,.65),(.165*s,-.234,.412),(.211*s,-.203,.36)],.041,'8a390c')
lock([(-.071,-.143,.52),(-.036,-.343,.662),(.036,-.298,.435),(.021,-.27,.249)],.054,'b85813')
lock([(-.071,-.195,.568),(-.018,-.328,.634),(.024,-.344,.422),(.02,-.283,.326)],.012,'e29038')
finish('LeoHair',(0,0,1.4),.03,.39)
slab(0,0,.31,.577,.35,.604,red,.085,.043)
slab(0,0,.044,.556,.354,.092,wine,.079,.016)
slab(0,0,.559,.6,.396,.13,wine,.101,.036)
slab(0,.158,.466,.48,.212,.31,red,.078,.048)
slab(0,.186,.549,.507,.219,.158,wine,.084,.029)
slab(0,-.182,.294,.03,.021,.566,ink,.007,.003)
slab(0,-.202,.479,.048,.025,.079,brass,.008,.003)
for s in (-1,1):
    slab(.146*s,-.171,.163,.178,.044,.137,wine,.02,.01)
    slab(.112*s,-.212,.416,.017,.018,.206,snow,.007,.003)
    slab(.112*s,-.215,.32,.024,.024,.045,brass,.008,.004)
finish('LeoJacket',(0,0,.74),.02,.62)
for label,x,z,parts in [
    ('Sleeve',.4,1.31,[(0,0,-.114,.223,.315,.343,red),(0,0,-.212,.228,.322,.05,snow)]),
    ('Glove',.4,1.015,[(0,0,-.091,.205,.285,.232,red),(0,0,-.198,.218,.286,.083,wine),(0,-.013,-.291,.193,.243,.173,skin)]),
    ('Thigh',.15,.74,[(0,0,-.144,.285,.309,.38,denim),(0,-.137,-.183,.217,.075,.132,navy)]),
    ('Boot',.15,.4,[(0,0,-.114,.254,.288,.288,denim),(0,-.043,-.301,.284,.414,.168,ink),(0,-.047,-.368,.292,.43,.064,snow),(0,-.203,-.304,.275,.115,.081,red),(0,-.169,-.216,.152,.046,.025,snow)])]:
    for args in parts: slab(*args,corner=.052,bevel=.021)
    obj=finish('Leo'+label,(x,0,z),.03,.54)
    twin=obj.copy(); twin.location.x=-x; scene.collection.objects.link(twin)
    offset=.375 if x==.4 else x
    height=z-.02 if x==.4 else z
    for u,v,k,w,d,h,c in parts:
        slab(u,v,k,w*.944,d,h,{red:blue,wine:'7bd7fa',denim:berry,navy:'722851',ink:'492944'}.get(c,c),corner=.05,bevel=.018)
    obj=finish('Maya'+label,(1.6+offset,0,height),.03,.54)
    twin=obj.copy(); twin.location.x=1.6-offset; scene.collection.objects.link(twin)

# Structural kit. White enamel zones receive the floor tint in the loader.
for i,name in enumerate(['Bridge','RotorArm','Phase','Sweep','Threshold']):
    slab(0,0,-.08,2.92,2.89,.84,navy,.195,.05)
    slab(0,0,.29,3,3,.383,snow,.17,.043)
    for s in (-1,1):
        slab(0,s*1.29,.464,2.65,.13,.072,steel if i!=3 else 'ffbe35',.04,.01)
    if i==0:
        for j in range(-2,3): slab(j*.556,0,.46,.516,2.31,.08,'9ecdc2',.07,.014)
    if i==1:
        disk(0,0,[(.44,.727),(.5,.639)],[ink,brass])
        disk(0,0,[(.493,.42),(.506,.37)],navy,8)
    if i==2:
        for j in (-1,0,1): slab(0,j*.722,.46,2.312,.64,.08,'a9ffef',.09,.013)
    if i==3:
        for j in (-1,1):
            slab(1.307*j,0,0,.386,3,1,ink,.09,.026)
            slab(1.288*j,0,0,.087,3.006,1.006,'ffb522',.031,.012)
    if i==4:
        slab(0,0,.46,2.62,2.32,.08,navy,.155,.02)
        for j in (-1,0,1): slab(0,j*.464,.494,1.74,.117,.023,brass,.035,.006)
    finish(name,(i*4-8,23,1))
for i,name in enumerate(['Turntable','Pillar','Pipe','Laser','Arena']):
    if i==3:
        disk(0,0,[(-.5,.91),(-.488,1),(-.433,1),(-.418,.865),(.418,.865),(.433,1),(.488,1),(.5,.91)], [brass,ink,brass,snow,brass,ink,brass,steel],16)
    elif i in [1,2]:
        disk(0,0,[(-.5,.941),(-.469,1),(-.41,1),(-.385,.925),(.378,.925),(.405,1),(.471,1),(.5,.952)], [navy,steel,ink,snow,navy,steel,ink,snow],16 if i==1 else 24)
        disk(0,0,[(.49,.756),(.503,.7)],'f8b4a4' if i==1 else steel,12)
    else:
        disk(0,0,[(-.5,.83),(-.34,.93),(-.155,.93),(-.09,1),(.315,1),(.488,.954)],[ink,steel,navy,snow,steel,navy],32)
        disk(0,0,[(.475,.696),(.5,.68)],snow,24)
        disk(0,0,[(.493,.285),(.506,.235)],ink,10)
        for j in range(8):
            a=pi*j/4
            slab(.807*cos(a),.807*sin(a),.48,.162,.088 if i==0 else .242,.04,brass if j%2 else snow,.031,.006,a)
    finish(name,(i*3-6,26,1))
profile=[]; colors=[]
for j in range(19):
    a=(j/18-.5)*pi
    profile.append((sin(a),max(.006,cos(a))))
    colors.append(steel if j in [6,11] else navy if j in [7,10] else snow)
disk(0,0,profile,colors,28)
finish('Orb',(0,29,1))
for n,c in enumerate(['ffbb32','d6e5f3','dc7736']):
    slab(0,0,0,2.25,2.25,1,navy,.291,.04)
    slab(0,0,-.42,2.26,2.26,.15,c,.27,.026)
    for s in (-1,1):
        slab(s*.954,0,0,.246,2.136,.969,c,.095,.024)
    slab(0,0,.433,2.23,2.23,.134,c,.265,.032)
    finish(['Champion','Silver','Bronze'][n],(n*2.75-2.75,-6,1),.58,.31)
slab(0,0,.1,7.2,1.55,.2,brass,.26,.04)
slab(0,0,.197,5.27,1.39,.056,navy,.123,.02)
for s in (-1,1):
    slab(3.486*s,0,.207,1.82,1.638,.414,navy,.219,.051)
    slab(3.486*s,0,.419,1.671,1.473,.146,brass,.183,.03)
    slab(3.321*s,0,.53,1.267,1.324,.231,blue,.154,.046)
finish('GateFoot',(0,-10,0),.47,.32)
disk(0,0,[(-.5,.42),(-.36,.56),(.26,.56),(.39,.49),(.5,.36)],[navy,steel,navy,aqua,steel],6)
finish('Satellite',(4,-10,1))
strip(0,0,0,.625,.222,31.95,navy)
strip(0,-.109,0,.138,.06,26.6,steel)
for s in (-1,1):
    strip(0,-.04,s*14.47,.925,.326,2.74,steel)
    strip(0,-.211,s*14.47,.39,.073,1.785,aqua)
finish('Spine',(9,16,16))

bpy.context.view_layer.update()
bpy.ops.object.select_all(action='SELECT')
bpy.context.view_layer.objects.active=obj
bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
bpy.ops.uv.smart_project(island_margin=.002,angle_limit=1.05)
bpy.ops.object.mode_set(mode='OBJECT')
bpy.ops.object.select_all(action='DESELECT')
for o in scene.objects: o.select_set('.' not in o.name)
bpy.ops.export_scene.gltf(filepath=str(output/'summit.glb'),use_active_scene=True,use_selection=True,export_format='GLB',export_animations=False,export_yup=True,export_vertex_color='ACTIVE')

# Rigid bindings preserve the hard-surface silhouette. Export above retains joint-local
# geometry for the runtime controller. Actions below are editable in the source file.
def bind_runner(prefix,x):
    data=bpy.data.armatures.new(prefix+' Skeleton')
    rig=bpy.data.objects.new(prefix+' Controls',data)
    scene.collection.objects.link(rig)
    bpy.ops.object.select_all(action='DESELECT')
    rig.select_set(True); bpy.context.view_layer.objects.active=rig
    bpy.ops.object.mode_set(mode='EDIT')
    bones=data.edit_bones
    root=bones.new('Root'); root.head=(x,0,0); root.tail=(x,0,.74)
    links={}
    for o in list(scene.objects):
        if o.type!='MESH' or not o.name.startswith(prefix): continue
        part=o.name[len(prefix):].split('.')[0]
        side=('.L' if o.location.x<x else '.R') if part in ('Sleeve','Glove','Thigh','Boot') else ''
        b=bones.new(part+side); b.head=o.location
        b.tail=o.location+Vector((0,0,{'Jacket':.63,'Face':.35,'Hair':.53,'Back':-.37,'Sleeve':-.295,'Thigh':-.34}.get(part,-.3)))
        links[b.name]=(o,{'Jacket':'Root','Face':'Jacket','Hair':'Face','Back':'Hair','Sleeve':'Jacket','Glove':'Sleeve'+side,'Thigh':'Root','Boot':'Thigh'+side}[part])
    for key,(_,parent) in links.items(): bones[key].parent=bones[parent]
    bpy.ops.object.mode_set(mode='OBJECT'); bpy.context.view_layer.update()
    for key,(o,_) in links.items():
        world=o.matrix_world.copy(); o.parent=rig; o.parent_type='BONE'; o.parent_bone=key; o.matrix_world=world
    anim=rig.animation_data_create()
    for mode in ('Idle','Walk','Run','Jump','Fall','Landing','Victory','Climb'):
        action=bpy.data.actions.new(prefix+'_'+mode); action.use_fake_user=True; anim.action=action
        length={'Idle':48,'Run':16,'Landing':12}.get(mode,24)
        for frame in range(5):
            wave=sin(frame*pi/2); lift=sin(frame*pi/4); step=abs(wave)
            for b in rig.pose.bones:
                b.rotation_mode='XYZ'; b.rotation_euler=(0,0,0); b.location=(0,0,0)
                sign=-1 if b.name.endswith('.L') else 1
                pitch=wave*sign; limb=b.name.split('.')[0]
                drive={'Walk':.46,'Run':.91,'Climb':.73}.get(mode,0)
                if limb=='Root':
                    b.location.y={'Idle':.013*wave,'Victory':.14*step,'Landing':-.12*lift}.get(mode,.04*step*drive)
                if limb=='Jacket': b.rotation_euler.x={'Run':.21,'Landing':.33*lift,'Jump':.12,'Idle':.021*wave}.get(mode,.04)
                if limb=='Thigh': b.rotation_euler.x={'Jump':-.64*lift*sign,'Fall':.36*sign,'Landing':-.52*lift}.get(mode,drive*pitch)
                if limb=='Boot': b.rotation_euler.x={'Jump':.73*lift,'Fall':.43,'Landing':.87*lift}.get(mode,max(0,pitch)*drive)
                if limb=='Sleeve':
                    b.rotation_euler.x={'Jump':1.05*lift*sign,'Climb':-2.12+.7*pitch,'Victory':-2.52+.19*pitch}.get(mode,-drive*pitch)
                    b.rotation_euler.z=sign*{'Victory':.55,'Fall':1.22,'Jump':.51}.get(mode,.08)
                if limb=='Glove': b.rotation_euler.x=-.15-drive*.83
                if limb=='Hair': b.location.y=.01*step*drive
                b.keyframe_insert(data_path='rotation_euler',frame=frame*length/4)
                if limb in ('Root','Hair'): b.keyframe_insert(data_path='location',frame=frame*length/4)
        anim.action=None
    for b in rig.pose.bones: b.matrix_basis.identity()
    bpy.context.view_layer.update()

bind_runner('Leo',0)
bind_runner('Maya',1.6)
bpy.ops.object.select_all(action='DESELECT')
bpy.ops.wm.save_as_mainfile(filepath=str(folder/'Summit.blend'),compress=True)
