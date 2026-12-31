"""ST12 9115 Bursa — standalone Blender generator for DavidSAkbulut/darmstadt-tram.
Run: blender -b -t 4 --python build_st12_revised.py -- --output /path/to/output
No external dependencies. Blender +Y front, -Y towards rear; +X door/right.
Game GLB module origins intentionally overlap at zero; TramView poses them.
The .blend and assembled GLB are in world layout.
Reference: photo-derived ST12 orthographic drawings, NOT original works plans.
"""
import bpy, bmesh, math, sys, json, os
from pathlib import Path
from mathutils import Vector
from math import sin, cos, pi

args=sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else []
OUTPUT=Path(args[args.index('--output')+1]) if '--output' in args else Path(__file__).resolve().parent
OUTPUT.mkdir(parents=True,exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
sc=bpy.context.scene
sc.unit_settings.system='METRIC'; sc.unit_settings.length_unit='METERS'
L=27.085; W=2.410; FLOOR=.900; H=3.290
MODULES=[(0,10.35),(10.65,16.50),(16.80,L)]
BODY=[(.3175,10.35),(10.65,16.50),(16.80,26.7675)]
BOGIES=[2.700,10.500,16.650,24.350]
DOORS=[(2.07,1.30),(7.83,1.30),(13.50,1.30),(19.62,1.30),(25.31,1.30)]
WINDOWS_R=[(.63,1.20),(3.03,4.64),(4.82,6.59),(8.65,10.18),(10.9,12.64),(14.38,16.30),(17.06,18.71),(20.50,22.24),(22.40,24.50),(26.05,26.53)]
WINDOWS_L=[(.66,2.0),(2.18,3.88),(4.14,5.97),(6.09,7.96),(8.09,10.20),(10.90,12.52),(12.65,14.39),(14.53,16.22),(17.10,18.73),(18.86,20.68),(20.82,22.62),(22.76,24.56),(24.70,26.46)]
CAB_END=1.90
# sRGB colors converted to linear for actual PBR values.
pal={
 'white':('#e9e7db',.37,.0,1),'orange':('#e65f26',.36,0,1),'blue':('#194b9e',.38,0,1),
 'roof_grey':('#6d7680',.7,.1,1),'roofbox':('#68737d',.62,.35,1),'black':('#171d21',.48,.0,1),
 'dark':('#30383e',.73,.14,1),'rubber':('#303437',.92,0,1),'bellow_in':('#565c60',.9,0,1),
 'metal':('#7d878e',.5,.75,1),'wheel':('#454b50',.48,.8,1),'glass':('#63828b',.13,0,.39),
 'glass_front':('#7594a0',.10,0,.31),'glass_wing':('#73919a',.12,0,.35),
 'inner':('#dfd9c9',.77,0,1),'floor':('#56575a',.86,0,1),'step':('#6b7072',.80,.2,1),
 'seat':('#224f87',.8,0,1),'seat_shell':('#243349',.62,0,1),'pole':('#aab0af',.45,.5,1),
 'ceiling_light':('#fff5d5',.46,0,1),'lamp_head':('#fff2c9',.25,0,1),'lamp_tail':('#ab1c18',.28,0,1),
 'lamp_marker':('#dd862a',.3,0,1),'dest':('#ffffff',.4,0,1),'dest_side':('#ffffff',.4,0,1),
 'screen0':('#313a2d',.4,0,1),'screen1':('#313a2d',.4,0,1),'screen2':('#313a2d',.4,0,1),
 'dash':('#363d40',.72,0,1),'dial':('#171d20',.44,0,1),'dial_white':('#e0decb',.6,0,1),
 'button_red':('#bf2b2b',.45,0,1),'button_green':('#398c58',.45,0,1)
}
def linear(v): return v/12.92 if v<=.04045 else ((v+.055)/1.055)**2.4
def rgb(h): return tuple(linear(int(h[i:i+2],16)/255) for i in (1,3,5))
MATS={}
for key,(hexcol,rough,metal,alpha) in pal.items():
 m=bpy.data.materials.new(key); m.use_nodes=True; m.diffuse_color=(*rgb(hexcol),alpha)
 bs=m.node_tree.nodes.get('Principled BSDF'); bs.inputs['Base Color'].default_value=(*rgb(hexcol),1)
 bs.inputs['Roughness'].default_value=rough; bs.inputs['Metallic'].default_value=metal; bs.inputs['Alpha'].default_value=alpha
 if alpha<1:
  m.surface_render_method='DITHERED'; m.use_backface_culling=False
 if key in ['lamp_head','lamp_tail','lamp_marker','ceiling_light']:
  bs.inputs['Emission Color'].default_value=(*rgb(hexcol),1); bs.inputs['Emission Strength'].default_value=.35
 MATS[key]=m

# Embedded destination display (preview); game replaces these maps dynamically.
FONT={
'7':['11111','00001','00010','00100','01000','01000','01000'],
'A':['01110','10001','10001','11111','10001','10001','10001'],
'R':['11110','10001','10001','11110','10100','10010','10001'],
'H':['10001','10001','10001','11111','10001','10001','10001'],
'E':['11111','10000','10000','11110','10000','10000','11111'],
'I':['11111','00100','00100','00100','00100','00100','11111'],
'L':['10000','10000','10000','10000','10000','10000','11111'],
'G':['01110','10001','10000','10111','10001','10001','01110'],
'N':['10001','11001','11001','10101','10011','10011','10001'],
' ':['00000']*7}
def make_sign(key,width,height):
 import array
 img=bpy.data.images.new(key+'_preview',width,height,alpha=True)
 px=array.array('f',[.008,.009,.009,1])*(width*height)
 message='7 ARHEILGEN'; pitch=max(2,min((width-20)//(len(message)*6), (height-14)//8))
 left=(width-(len(message)*6-1)*pitch)//2; bottom=(height-7*pitch)//2
 for j,ch in enumerate(message):
  for row,pattern in enumerate(FONT[ch]):
   for k,v in enumerate(pattern):
    if v=='1':
     for dy in range(max(1,pitch-1)):
      for dx in range(max(1,pitch-1)):
       xx=left+(j*6+k)*pitch+dx; yy=bottom+(6-row)*pitch+dy
       idx=4*(yy*width+xx); px[idx:idx+4]=array.array('f',[1.0,.37,.025,1])
 img.pixels.foreach_set(px); img.pack()
 m=MATS[key]; nodes=m.node_tree.nodes; links=m.node_tree.links; bs=nodes.get('Principled BSDF')
 tex=nodes.new('ShaderNodeTexImage'); tex.image=img
 links.new(tex.outputs['Color'],bs.inputs['Base Color']); links.new(tex.outputs['Color'],bs.inputs['Emission Color']); bs.inputs['Emission Strength'].default_value=.7
make_sign('dest',640,124);make_sign('dest_side',512,104)

asset=bpy.data.collections.new('ST12 • vehicle');sc.collection.children.link(asset)
def node(name, parent=None, location=(0,0,0)):
 o=bpy.data.objects.new(name,None);asset.objects.link(o);o.parent=parent;o.location=location;o.empty_display_type='PLAIN_AXES';o.empty_display_size=.22;return o

class Mesh:
 def __init__(self):self.v=[];self.f=[];self.m=[];self.custom_uv={}
 def face(self,points,mat,normal=None,uv=None):
  p=[Vector(x) for x in points]
  if len(p)<3:return
  n=(p[1]-p[0]).cross(p[2]-p[0])
  if n.length<1e-8:return
  if normal is not None and n.dot(Vector(normal))<0:
   p=p[::-1];uv=uv[::-1] if uv else None
  i=len(self.v);self.v.extend(p);self.f.append(tuple(range(i,i+len(p))));self.m.append(mat)
  if uv:self.custom_uv[len(self.f)-1]=uv
 def box(self,c,d,mat):
  x,y,z=c;a,b,e=[q/2 for q in d]
  p=[(x+u*a,y+v*b,z+w*e) for w in (-1,1) for u,v in ((-1,-1),(1,-1),(1,1),(-1,1))]
  for q in ((3,2,1,0),(4,5,6,7),(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7)):self.face([p[i] for i in q],mat)
 def tube(self,a,b,r,mat,n=12,caps=True):
  a,b=Vector(a),Vector(b);d=b-a
  if d.length<1e-7:return
  d.normalize();u=d.orthogonal().normalized();w=d.cross(u)
  P=lambda c:[c+r*(cos(2*pi*i/n)*u+sin(2*pi*i/n)*w) for i in range(n)]
  A,B=P(a),P(b)
  for i in range(n):j=(i+1)%n;self.face([A[i],A[j],B[j],B[i]],mat)
  if caps:self.face(A[::-1],mat);self.face(B,mat)
 def build(self,name,parent=None,origin=(0,0,0)):
  if not self.f:return None
  o=Vector(origin);me=bpy.data.meshes.new(name)
  me.from_pydata([p-o for p in self.v],[],self.f);me.update()
  mats=list(dict.fromkeys(self.m))
  for k in mats: me.materials.append(MATS[k])
  for poly,k in zip(me.polygons,self.m):poly.material_index=mats.index(k)
  uv=me.uv_layers.new(name='UVMap')
  for poly in me.polygons:
   n=[abs(i) for i in poly.normal]; ax=n.index(max(n)); a,b=((1,2),(0,2),(0,1))[ax]
   for li in poly.loop_indices:
    p=self.v[me.loops[li].vertex_index];uv.data[li].uv=(p[a]/3,p[b]/3)
  for i,coords in self.custom_uv.items():
   for li,q in zip(me.polygons[i].loop_indices,coords):uv.data[li].uv=q
  # Weld to reduce unique vertices, preserve seams via UV loops.
  bm=bmesh.new();bm.from_mesh(me);bmesh.ops.remove_doubles(bm,verts=bm.verts,dist=.00015);bm.to_mesh(me);bm.free()
  me.update()
  for p in me.polygons:p.use_smooth=True
  me.set_sharp_from_angle(angle=math.radians(30))
  ob=bpy.data.objects.new(name,me);asset.objects.link(ob);ob.parent=parent;ob.location=o
  return ob

def interp(seq,z):
 for (a,x),(b,y) in zip(seq,seq[1:]):
  if a<=z<=b:return x+(y-x)*(z-a)/(b-a)
 return seq[0][1] if z<seq[0][0] else seq[-1][1]
# Width and body nose reconstructed from the measured front/side outlines.
PROFILE=[(.47,1.07),(.52,1.14),(.65,1.18),(.82,1.195),(1.65,1.205),(2.83,1.193),(2.99,1.180),(3.08,1.12),(3.17,.99),(3.24,.79),(3.29,.49)]
def half(z):return interp(PROFILE,z)
def nose_s(z,u,rear=False):
 retreat=interp([(.47,.13),(.65,.055),(1.5,0),(1.65,0),(2.81,.12),(2.99,.18),(3.17,.31),(3.29,.55)],z)
 # broad frontal panel, rounded corners toward the side walls
 s=.3175+retreat+.21*abs(u)**5
 return L-s if rear else s
def sidepoint(s,z,sgn,offset=0):
 return (sgn*(half(z)+offset),-s,z)
def cappt(u,z,rear=False,offset=0):
 return (u*half(z),-nose_s(z,u,rear)+( -offset if rear else offset),z)
def paint(z):return 'blue' if z<.82 or z>=2.99 else 'orange' if 1.65<=z<2.83 else 'white'
def door_for(mod):return [(i,c,w) for i,(c,w) in enumerate(DOORS) if MODULES[mod][0]<c<MODULES[mod][1]]
def windows_for(mod,sgn):return [(a,b) for a,b in (WINDOWS_R if sgn>0 else WINDOWS_L) if BODY[mod][0]<=a and b<=BODY[mod][1]]
def wall(mod,root):
 a,b=BODY[mod];m=Mesh()
 for sign in (-1,1):
  wins=windows_for(mod,sign);dr=door_for(mod) if sign==1 else []
  holes=[(p,q,1.70,2.80) for p,q in wins]+[(c-w/2,c+w/2,.50,2.86) for i,c,w in dr]
  sb=sorted({a,b,*[x for h in holes for x in h[:2]]})
  zb=sorted({*[z for z,_ in PROFILE],1.70,2.80,.50,2.86})
  # Clamped end positions follow the nose rake, while window edges stay vertical.
  def map_s(s,z):
   if mod==0 and s==a:return nose_s(z,1)
   if mod==2 and s==b:return nose_s(z,1,True)
   if mod==0:return max(s,nose_s(z,1))
   if mod==2:return min(s,nose_s(z,1,True))
   return s
  for s0,s1 in zip(sb,sb[1:]):
   for z0,z1 in zip(zb,zb[1:]):
    if z0>=2.99:continue
    sm,zm=(s0+s1)/2,(z0+z1)/2
    if any(p<sm<q and lo<zm<hi for p,q,lo,hi in holes):continue
    mat=paint(zm)
    pts=[sidepoint(map_s(s,z),z,sign) for s,z in ((s0,z0),(s1,z0),(s1,z1),(s0,z1))]
    m.face(pts,mat,(sign,0,0))
    # interior lining behind paint (dual surfaces); keep the glass/doors unblocked.
    ipts=[sidepoint(map_s(s,z),z,sign,-.052) for s,z in ((s0,z0),(s1,z0),(s1,z1),(s0,z1))]
    m.face(ipts,'inner',(-sign,0,0))
  # window gasket: rectangle outer, slightly rounded inner pane with actual opening.
  for p,q in wins:
   window(m,p,q,1.70,2.80,sign,'glass_wing' if mod==0 and p<1.3 else 'glass',map_s)
  # door surrounds, threshold
  for i,c,w in dr:
   p,q=c-w/2,c+w/2
   for ss in (p-.016,q+.016):
    m.box((1.197,-ss,1.68),(.038,.032,2.36),'rubber')
   m.box((1.196,-c,2.875),(.035,w+.04,.03),'rubber')
   m.box((1.188,-c,.50),(.045,w+.035,.045),'metal')
 # Roof strips follow the shoulder curve and close the front/rear roof.
 roof_z=[2.99,3.08,3.17,3.24,3.29]
 for sgn in (-1,1):
  for z0,z1 in zip(roof_z,roof_z[1:]):
   p0,p1=(nose_s(z0,1),nose_s(z1,1)) if mod==0 else (a,a)
   q0,q1=(nose_s(z0,1,True),nose_s(z1,1,True)) if mod==2 else (b,b)
   m.face([sidepoint(p0,z0,sgn),sidepoint(q0,z0,sgn),sidepoint(q1,z1,sgn),sidepoint(p1,z1,sgn)],'blue',(sgn,0,.5))
 # Flat crown and curving extremities.
 p=nose_s(H,1) if mod==0 else a; q=nose_s(H,1,True) if mod==2 else b
 m.face([(-half(H),-p,H),(half(H),-p,H),(half(H),-q,H),(-half(H),-q,H)],'blue',(0,0,1))
 for rear in ([False] if mod==0 else [True] if mod==2 else []):
  for j in range(12):
   u,v=-1+2*j/12,-1+2*(j+1)/12
   A,B=cappt(u,H,rear),cappt(v,H,rear);y=-q if rear else -p
   m.face([A,B,(B[0],y,H),(A[0],y,H)],'blue',(0,0,1))
 m.build(f'body{mod}',root)

def rounded(a,b,lo,hi,r=0.055,n=4):
 p=[]
 for cx,cy,angle in [(b-r,lo+r,-pi/2),(b-r,hi-r,0),(a+r,hi-r,pi/2),(a+r,lo+r,pi)]:
  for i in range(n+1):
   t=angle+(pi/2)*i/n;p.append((cx+r*cos(t),cy+r*sin(t)))
 return p

def window(m,a,b,lo,hi,sign,glass='glass',map_s=lambda s,z:s,side_offset=.007):
 # Rounded window glazing is wrapped by a solid gasket ring; outer ring
 # rectangular so there are no corner apertures in the skin.
 rin=.046
 outer=rounded(a,b,lo,hi,.014,4);inner=rounded(a+rin,b-rin,lo+rin,hi-rin,.064,4)
 P=lambda c,off:sidepoint(map_s(c[0],c[1]),c[1],sign,off)
 for i in range(len(outer)):
  j=(i+1)%len(outer)
  m.face([P(outer[i],side_offset+.006),P(outer[j],side_offset+.006),P(inner[j],side_offset+.001),P(inner[i],side_offset+.001)],'rubber',(sign,0,0))
 # flat pane triangulated to avoid n-gon conversion ambiguity
 ctr=((a+b)/2,(lo+hi)/2)
 for i in range(len(inner)):
  j=(i+1)%len(inner)
  m.face([P(ctr,side_offset-.003),P(inner[i],side_offset-.003),P(inner[j],side_offset-.003)],glass,(sign,0,0))
 # Period-style horizontal top vent bar.
 z=hi-.30
 m.face([P((a+rin,z-.009),side_offset+.012),P((b-rin,z-.009),side_offset+.012),P((b-rin,z+.009),side_offset+.012),P((a+rin,z+.009),side_offset+.012)],'metal',(sign,0,0))

def front_cap(root,rear=False):
 m=Mesh(); target=(0,-1 if rear else 1,0)
 # Paint panel and glass split by precisely indexed cap grid.
 us=[-1,-.97,-.92,-.88,-.75,-.5,-.25,0,.25,.5,.75,.88,.92,.97,1]
 zs=sorted({*[z for z,_ in PROFILE],1.55,1.63,1.67,1.70,2.72,2.77,2.81,2.84,2.89,3.15})
 for u,v in zip(us,us[1:]):
  for a,b in zip(zs,zs[1:]):
   mid=(a+b)/2;um=abs((u+v)/2)
   if rear:
    mt='glass' if 1.76<mid<2.78 and um<.88 else 'rubber' if 1.70<mid<2.81 and um<.92 else paint(mid)
   else:
    mt='glass_front' if 1.67<mid<2.77 and um<.88 else 'rubber' if 1.63<mid<2.81 and um<.92 else 'orange' if 1.55<mid<2.84 and um<.97 else 'blue' if mid<.82 else 'white'
   pts=[cappt(k,z,rear) for k,z in [(u,a),(v,a),(v,b),(u,b)]]
   m.face(pts,mt,target)
   if mt not in ('glass','glass_front'):m.face([cappt(k,z,rear,-.055) for k,z in [(u,a),(v,a),(v,b),(u,b)]],'inner',(0,-target[1],0))
 m.build('rear_nose' if rear else 'front_nose',root)
 # Front-facing trim, shaped in the same cap surface rather than a flat box.
 def patch(mm,x0,x1,z0,z1,mat,offset=.025,steps=6,uv=False):
  for k in range(steps):
   u=x0+(x1-x0)*k/steps;v=x0+(x1-x0)*(k+1)/steps
   ps=[cappt(x,z,rear,offset) for x,z in [(u,z0),(v,z0),(v,z1),(u,z1)]]
   coords=[(k/steps,0),((k+1)/steps,0),((k+1)/steps,1),(k/steps,1)] if uv else None
   # rotate UV horizontally for front since we reverse winding toward +Y; preserve reading orientation
   if not rear and uv:coords=[(1-x,y) for x,y in coords]
   mm.face(ps,mat,target,coords)
 detail=Mesh()
 for x0,x1 in ((-.79,-.47),(.47,.79)):
  patch(detail,x0-.018,x1+.018,1.09,1.385,'black',.036,3)
  patch(detail,x0+.032,x1-.032,1.15,1.32,'lamp_tail' if rear else 'lamp_head',.052,3)
 if rear:
  for u in (-.87,.87):
   patch(detail,u-.047,u+.047,1.38,1.48,'lamp_marker',.018,2)
 else:
  patch(detail,-.035,.035,3.17,3.215,'lamp_marker',.016,2)
  # green door/route sign plate and mirrors
  patch(detail,-.855,-.72,1.32,1.53,'metal',.052,2)
  for sgn in (-1,1):
   detail.tube((sgn*1.13,-.86,2.44),(sgn*1.19,-.87,2.42),.019,'black',8)
   detail.box((sgn*1.185,-.87,2.33),(.04,.17,.22),'black')
 for z in (.55,.65,.75):
  patch(detail,-.96,.96,z-.008,z+.008,'black',.018,10)
 detail.build('rear_lights' if rear else 'details_front',root)
 # black destination housing and UV plane; forward glass stays readable for weather raycasting
 if not rear:
  d=Mesh();patch(d,-.72,.72,2.90,3.15,'black',.027,6);d.build('destination_housing',root)
  d=Mesh();patch(d,-.68,.68,2.927,3.122,'dest',.038,6,True);d.build('dest_front',root)

def lettering(root,txt,z,size):
 curve=bpy.data.curves.new(txt,'FONT');curve.body=txt;curve.size=size;curve.align_x='CENTER';curve.resolution_u=3;curve.extrude=.0006;curve.materials.append(MATS['blue'])
 obj=bpy.data.objects.new(txt,curve);asset.objects.link(obj)
 # text +localZ faces forward (+Y); local X reads left from view, so rotate Z by pi
 obj.rotation_euler=(pi/2,0,pi);obj.location=(0,-nose_s(z,0)+.025,z)
 bpy.context.view_layer.update();dg=bpy.context.evaluated_depsgraph_get();mesh=bpy.data.meshes.new_from_object(obj.evaluated_get(dg))
 mat=obj.matrix_world.copy();bpy.data.objects.remove(obj,do_unlink=True)
 ob=bpy.data.objects.new('lettering_'+txt,mesh);asset.objects.link(ob);ob.parent=root;ob.matrix_local=mat
 if not mesh.uv_layers:
  lay=mesh.uv_layers.new(name='UVMap')
  for v in lay.data:v.uv=(.1,.1)

def door(root,i,c,w):
 for k,(a,b) in enumerate(((c-w/2,c),(c,c+w/2))):
  m=Mesh();a+=.008;b-=.008
  # thin full-height leaf with separate glass, outer band and stile.
  for p,q in ((a,a+.066),(b-.066,b)):
   for z0,z1,mt in ((.51,.94,'blue'),(.94,1.65,'white'),(1.65,2.84,'orange')):
    m.box((1.192,-(p+q)/2,(z0+z1)/2),(.038,q-p,z1-z0),mt)
  for z0,z1,mt in ((.51,.94,'blue'),(.94,1.65,'white'),(1.65,1.74,'orange'),(2.78,2.84,'orange')):
   m.box((1.192,-(a+b)/2,(z0+z1)/2),(.038,b-a-.132,z1-z0),mt)
  # window and gasket in the open region.
  window(m,a+.056,b-.056,1.735,2.79,1,'glass',side_offset=.006)
  m.box((1.218,-(a+.011 if k==1 else b-.011),1.68),(.027,.018,2.33),'rubber')
  m.box((1.22,-(b-.10 if k==0 else a+.10),1.48),(.022,.048,.095),'metal')
  m.build(f'door{i}_{"f" if k==0 else "r"}',root)

def interior(mod,root):
 a,b=BODY[mod];m=Mesh();seats=[]
 # high-floor slab opens to true stairwells on the door side.
 doors=door_for(mod); cuts=sorted({a+.30,b-.21,*[p for i,c,w in doors for p in [c-w/2,c+w/2]]})
 start=a+.32 if mod==0 else a
 end=b-.25 if mod==2 else b
 cuts=sorted({start,end,*[v for i,c,w in doors for v in [c-w/2,c+w/2] if start<v<end]})
 for p,q in zip(cuts,cuts[1:]):
  if q-p<.001:continue
  at=(p+q)/2;step=any(abs(at-c)<w/2 for _,c,w in doors);right=.44 if step else 1.13
  m.box(((right-1.13)/2,-at,FLOOR-.035),(right+1.13,q-p,.07),'floor')
 # Underframe bracing; side doors have individual step tubs.
 for i,c,w in doors:
  for k,(xlo,xhi,z) in enumerate(((.93,1.17,.46),(.67,.93,.68),(.44,.67,.90))):
   m.box(((xlo+xhi)/2,-c,z-.035),(xhi-xlo,w-.06,.07),'step')
   m.box((xhi-.013,-c,z+.003),(.025,w-.065,.018),'metal')
  m.box((.68,-c,.39),(.98,w+.03,.075),'dark')
  for sgn in (-1,1):
   m.tube((.87,-(c+sgn*(w/2+.065)),.51),(.87,-(c+sgn*(w/2+.065)),2.91),.018,'pole',8)
   m.tube((.87,-(c+sgn*(w/2+.065)),1.92),(1.10,-(c+sgn*(w/2+.065)),1.92),.016,'pole',8)
  m.tube((.18,-c,FLOOR),(.18,-c,2.94),.019,'pole',8)
 # ceiling and continuous handrails
 m.box((0,-(start+end)/2,2.985),(2.15,end-start,.035),'inner')
 for x in (-.31,.31):
  m.box((x,-(start+end)/2,2.952),(.13,end-start-.15,.025),'ceiling_light')
  m.tube((x,-(start+.2),2.70),(x,-(end-.2),2.70),.017,'pole',8)
 # passenger seats arranged according to window/door free bays; locations exported.
 R0=max(start+.53,CAB_END+.65 if mod==0 else start+.53)
 s=R0
 while s<end-.39:
  for side in (-1,1):
   # Preserve standing spaces and match the published 62-seat capacity.
   if (mod,round(s,2),side) in {(0,2.55,-1),(0,7.53,-1),(0,6.70,1),(0,9.19,-1),(1,13.67,-1),(1,11.18,1),(2,19.82,-1),(2,17.33,1),(2,24.80,-1),(2,25.63,-1)}:continue
   if side>0 and any(abs(s-c)<w/2+.41 for _,c,w in doors):continue
   if mod==0 and s<CAB_END+.5:continue
   for x in (side*.40,side*.88):
    seats.append([mod,round(x,3),round(s,3)])
    m.box((x,-s,FLOOR+.40),(.43,.39,.095),'seat')
    m.box((x,-s-.205,FLOOR+.70),(.43,.09,.63),'seat')
    m.box((x,-s-.258,FLOOR+.69),(.45,.034,.67),'seat_shell')
    m.box((x,-s,FLOOR+.19),(.115,.27,.39),'dark')
    m.box((x,-s-.018,FLOOR+.345),(.45,.43,.030),'seat_shell')
   if int(s*100)%3==0:
    m.tube((side*.62,-s-.28,FLOOR+1.03),(side*.62,-s-.28,2.70),.014,'pole',8)
  s+=.83
 # fixed bulkhead around gangway openings
 for d,on in ((a,mod!=0),(b,mod!=2)):
  if not on:continue
  for x in (-1.015,1.015):m.box((x,-d,1.86),(.235,.038,1.92),'inner')
  m.box((0,-d,3.04),(2.14,.038,.19),'inner')
  m.box((0,-d,.65),(2.14,.04,.5),'dark')
 m.build(f'interior{mod}',root)
 return seats

def cab(root):
 M=Mesh();f=FLOOR
 # broad console curved around front; single central driver chair.
 M.box((0,-.96,1.46),(1.90,.57,.53),'dash')
 M.box((0,-1.02,1.74),(1.92,.62,.095),'dash')
 M.box((0,-1.38,1.56),(1.95,.075,.29),'black')
 # analog instruments mounted on slightly raised console
 for x in (-.42,-.14,.14,.42):
  M.tube((x,-.94,1.78),(x,-.94,1.812),.103,'dial',18)
  M.tube((x,-.94,1.813),(x,-.94,1.821),.086,'dial_white',18)
  M.tube((x,-.94,1.823),(x+.043,-.90,1.823),.007,'black',6)
  M.tube((x,-.94,1.823),(x,-.94,1.84),.011,'black',8)
 for x in (-.74,.72):
  for j in range(3):
   for k in range(2):
    M.tube((x+(k-.5)*.09,-1.16+j*.10,1.79),(x+(k-.5)*.09,-1.16+j*.10,1.815),.027,['button_red','button_green','metal'][j],10)
 M.box((0,-1.25,1.41),(.49,.43,.23),'black')
 M.box((0,-1.48,1.37),(.49,.43,.09),'seat')
 M.box((0,-1.71,1.64),(.49,.12,.58),'seat')
 M.box((0,-1.78,1.62),(.51,.035,.61),'seat_shell')
 M.box((0,-1.48,1.125),(.16,.18,.44),'metal')
 for sgn in (-1,1):
  M.box((sgn*.35,-1.53,1.59),(.08,.38,.05),'black')
  M.box((sgn*.35,-1.66,1.46),(.05,.06,.24),'dark')
 # Offset cabin partition so the passenger entry stays free on the right.
 for p,q,sp,sq in ((-1.12,-.36,1.90,1.90),(.36,1.12,1.90,1.37)):
  for z0,z1,mat in ((.9,1.92,'inner'),(1.92,2.79,'glass'),(2.79,2.95,'inner')):
   face=[(p,-sp,z0),(q,-sq,z0),(q,-sq,z1),(p,-sp,z1)]
   M.face(face,mat)
   M.face([(x,y-.025,z) for x,y,z in reversed(face)],mat)
 M.box((0,-CAB_END,2.87),(.72,.055,.16),'inner')
 M.build('desk',root)
 # The game drives the lever around its origin (local X).
 m=Mesh();origin=(-.73,-1.36,1.78)
 m.tube(origin,(-.73,-1.36,1.95),.024,'metal',10);m.tube((-.82,-1.36,1.95),(-.64,-1.36,1.95),.034,'black',12)
 m.build('lever',root,origin)
 # game screen node UVs: three low profile displays integrated into dash
 for i,x in enumerate((-.68,0,.68)):
  y=-1.145;z=1.801;w=.16;h=.12
  m=Mesh();m.face([(x-w/2,y-h/2,z),(x+w/2,y-h/2,z),(x+w/2,y+h/2,z),(x-w/2,y+h/2,z)],f'screen{i}',(0,0,1),[(0,0),(1,0),(1,1),(0,1)])
  m.build(f'screen{i}',root)

def bogie(i,s,root):
 m=Mesh()
 # metre gauge, 680 mm wheels, 1800 mm axle spacing. 
 for d in (-.90,.90):
  yy=-d
  m.tube((-.50,yy,.34),(.50,yy,.34),.065,'metal',12)
  for sign in (-1,1):
   m.tube((sign*.445,yy,.34),(sign*.555,yy,.34),.340,'wheel',24)
   m.tube((sign*.462,yy,.34),(sign*.564,yy,.34),.305,'metal',24)
   m.tube((sign*.55,yy,.34),(sign*.59,yy,.34),.14,'dark',16)
   m.tube((sign*.59,yy,.34),(sign*.62,yy,.34),.075,'metal',12)
 for x in (-.69,.69):
  m.box((x,0,.42),(.18,2.20,.27),'dark')
  m.box((x,0,.58),(.20,1.8,.07),'metal')
  for dx in (-.62,.62):
   m.tube((x,dx,.36),(x,dx,.67),.11,'dark',10)
   for k in range(4):m.tube((x,dx,.37+k*.072),(x,dx,.39+k*.072),.115,'metal',10)
 m.box((0,0,.46),(1.32,.68,.22),'dark')
 if i in (0,3):m.box((0,0,.29),(.65,.53,.23),'roofbox')
 ob=m.build(f'bogie{i}',root);ob.location=(0,-s,0)

def bellows(i,a,b):
 m=Mesh();g=b-a+.10
 # Pleated closed outer shell, with interior passage and floor.
 def ring(y,w,top):
  return [(x,y,z) for x,z in [(-w,.46),(w,.46),(w,2.97),(w-.17,top),(-w+.17,top),(-w,2.97)]]
 rings=[]
 for k in range(15):
  y=-g/2+g*k/14
  w=1.105 if k%2==0 else 1.025;top=3.12 if k%2==0 else 3.04
  rings.append(ring(y,w,top))
 for a0,b0 in zip(rings,rings[1:]):
  for j in range(6):
   q=(j+1)%6;pts=[a0[j],a0[q],b0[q],b0[j]];m.face(pts,'rubber')
 m.box((0,0,.865),(1.82,g+.015,.07),'floor')
 for s in (-1,1):m.box((s*.92,0,1.86),(.038,g,1.92),'bellow_in')
 m.box((0,0,2.95),(1.85,g,.038),'bellow_in')
 ob=m.build(f'bellow{i}');return ob

def pantograph(root):
 # Reference direction: knee points towards the front; wire height kept at 5.52 m
 # to match the simulator's existing overhead geometry.
 m=Mesh();base=3.58;yy=-base;z=3.32;knee=(0,-2.51,4.43);top=(0,-4.14,5.46)
 m.box((0,yy,3.285),(1.08,1.18,.075),'roofbox')
 for x in (-.39,.39):
  for dy in (-.38,.38):
   m.tube((x,yy+dy,3.28),(x,yy+dy,3.44),.060,'rubber',10)
   for k in range(3):m.tube((x,yy+dy,3.29+k*.04),(x,yy+dy,3.306+k*.04),.086,'metal',10)
 for sign in (-1,1):
  m.tube((sign*.36,yy,3.43),(sign*.13,knee[1],knee[2]),.054,'metal',10)
  m.tube((sign*.13,knee[1],knee[2]),(sign*.25,top[1],top[2]),.037,'metal',10)
  m.tube((sign*.28,yy-.20,3.43),(sign*.22,knee[1]-.02,knee[2]-.10),.018,'dark',8)
 m.tube((-.19,knee[1],knee[2]),(.19,knee[1],knee[2]),.065,'dark',12)
 for y in (top[1]-.13,top[1]+.13):
  m.tube((-.65,y,5.50),(.65,y,5.50),.020,'black',8)
  for sign in (-1,1):
   m.tube((sign*.65,y,5.50),(sign*.81,y,5.37),.018,'black',8)
 m.tube((-.28,top[1],5.46),(.28,top[1],5.46),.045,'metal',10)
 m.build('pantograph',root)

def roof_detail(mod,root):
 m=Mesh();a,b=BODY[mod]
 # restrained equipment housings and narrow roof vents; schematic where photos do not resolve.
 sets=[(4.85,6.68),(7.85,9.20)] if mod==0 else [(12.15,13.50)] if mod==1 else [(18.1,19.65),(23.0,24.16)]
 for p,q in sets:
  m.box((0,-(p+q)/2,3.235),(1.15,q-p,.108),'roofbox')
  for j in range(int((q-p)/.12)):
   m.box((0,-(p+.06+j*.12),3.29),(.93,.020,.013),'dark')
 # side access hatches and side destination boxes
 for sign in (-1,1):
  hatches=[3.98,7.0,9.55] if mod==0 else [11.45,14.9,15.95] if mod==1 else [18.3,21.8,23.8]
  for s in hatches:
   if sign>0 and any(abs(s-c)<w/2+.20 for _,c,w in door_for(mod)):continue
   for zz in (.92,1.24):
    m.box((sign*1.181,-s,zz),(.015,.27,.014),'metal')
   for ss in (s-.135,s+.135):m.box((sign*1.181,-ss,1.08),(.015,.014,.32),'metal')
  if mod!=1:
   signat=8.97 if mod==0 else 22.97
   z=3.13
   m.box((sign*1.078,-signat,z),(.11,.68,.24),'white')
   D=Mesh();x=sign*1.14
   points=[(x,-signat-.302,z-.096),(x,-signat+.302,z-.096),(x,-signat+.302,z+.096),(x,-signat-.302,z+.096)]
   uv=[(0,0),(1,0),(1,1),(0,1)]
   if sign<0:uv=[(1-u,v) for u,v in uv]
   D.face(points,'dest_side',(sign,0,0),uv);D.build(f'dest_side{mod}{"r" if sign>0 else "l"}',root)
 # couplers determine exact total length (end to end).
 if mod in (0,2):
  s=0.0 if mod==0 else L
  inward=-1 if mod==0 else 1
  m.box((0,-s+inward*.275,.30),(.26,.55,.16),'dark')
  m.box((0,-s+inward*.06,.30),(.32,.12,.18),'metal')
  m.box((0,-s+inward*.46,.46),(.70,.40,.20),'dark')
 m.build(f'roof{mod}',root)

roots=[];allseats=[]
for i,(a,b) in enumerate(MODULES):
 root=node(f'mod{i}');roots.append(root);root['front_m']=a;root['rear_m']=b
 wall(i,root)
 if i in (0,2):front_cap(root,i==2)
 if i==0:
  lettering(root,'BURSA',1.415,.135);lettering(root,'9115',.935,.19)
  cab(root);pantograph(root)
 allseats+=interior(i,root);roof_detail(i,root)
 for j,c,w in door_for(i):door(root,j,c,w)
 for j,s in enumerate(BOGIES):
  # Jacobs bogies belong to previous section; game rotates them relative to section.
  if j==0 and i==0 or j==1 and i==0 or j==2 and i==1 or j==3 and i==2:bogie(j,s,root)
 # subtract module center from all the immediate child transforms (same as build_trams.py).
 mid=(a+b)/2
 for child in list(root.children):child.location.y+=mid
bellowses=[bellows(i,MODULES[i][1],MODULES[i+1][0]) for i in range(2)]
layout={
 'modules':[{'front':a,'rear':b,'pantograph':i==0} for i,(a,b) in enumerate(MODULES)],
 'bogies':BOGIES,'eye':[0,2.28,1.22],'length':L,'floor':FLOOR,'cabEnd':CAB_END,
 'doors':[{'module':i,'y':c,'w':w} for i in range(3) for _,c,w in door_for(i)],
 'seats':allseats,
 'sit':2.6,'sitX':.5
}
(OUTPUT/'ST12_layout.json').write_text(json.dumps(layout,indent=2),encoding='utf-8')
def export(path):
 bpy.ops.object.select_all(action='DESELECT')
 for ob in asset.objects:ob.select_set(True)
 bpy.ops.export_scene.gltf(filepath=str(path),export_format='GLB',use_selection=True,export_yup=True,export_apply=True,export_animations=False,export_extras=True)
bpy.context.view_layer.update()
export(OUTPUT/'ST12.glb')
# Spread the sections for the editable .blend and standalone preview.
for i,root in enumerate(roots):root.location.y=-(sum(MODULES[i])/2)
for i,ob in enumerate(bellowses):ob.location.y=-(MODULES[i][1]+MODULES[i+1][0])/2
bpy.context.view_layer.update()
export(OUTPUT/'ST12_assembled.glb')
# Add explanatory credit inside Blend.
doc=bpy.data.texts.new('README — ST12 Bursa')
doc.write('ST12 9115 BURSA | Waggon Union / AEG, 1990–91\n'
 'Photo-derived reference reconstruction, not original manufacturer drawings.\n'
 'Body 26.45 m; couplers 27.085 m; width 2.410 m; body height 3.290 m; floor 0.900 m.\n'
 'Door and bogie position approximations based on orthographic reference. Rear and roof equipment approximate.\n'
 'GLB game format uses mod0…mod2 and bellow0…bellow1 centered at origin; game poses these.\n'
 'The editable scene and assembled GLB show whole vehicle. +Y front, +X door side, Z up.\n'
 'Pantograph wire height 5.52 m follows existing game.\n'
 'Source: ST12_Blender_Referans_Paketi.zip, HEAG fleet, trampicturebook GT8 data.\n')
# Neutral studio scene included in .blend. Not exported to GLBs.
preview=bpy.data.collections.new('Preview studio (not in GLB)');sc.collection.children.link(preview)
def studio_obj(name,data):
 o=bpy.data.objects.new(name,data);preview.objects.link(o);return o
world=bpy.data.worlds.new('Studio');sc.world=world;world.use_nodes=True
world.node_tree.nodes['Background'].inputs[0].default_value=(.37,.46,.58,1);world.node_tree.nodes['Background'].inputs[1].default_value=.42
def light(name,typ,loc,at,energy,size):
 d=bpy.data.lights.new(name,typ);d.energy=energy
 if typ=='AREA':d.shape='DISK';d.size=size
 o=studio_obj(name,d);o.location=loc;o.rotation_euler=(Vector(at)-o.location).to_track_quat('-Z','Y').to_euler()
light('Key','AREA',(9,-5,13),(0,-10,1),3600,12)
light('Fill','AREA',(-8,-9,10),(0,-13,1.8),2200,15)
light('Rim','AREA',(2,-25,11),(0,-15,2),2800,11)
sun=bpy.data.lights.new('Sun','SUN');sun.energy=1.7;sun.angle=.12;so=studio_obj('Sun',sun);so.rotation_euler=(.62,-.52,-.65)
ground_mat=bpy.data.materials.new('Studio ground');ground_mat.diffuse_color=(.115,.13,.16,1)
ground=Mesh()
# no studio floor in asset collection; construct manually.
me=bpy.data.meshes.new('Studio floor');me.from_pydata([(-80,-80,-.012),(80,-80,-.012),(80,65,-.012),(-80,65,-.012)],[],[(0,1,2,3)]);me.materials.append(ground_mat)
studio_obj('Studio floor',me)
cam=bpy.data.cameras.new('Hero camera');co=studio_obj('Hero camera',cam);sc.camera=co
def camera(pos,target,typ='ORTHO',scale=31,lens=40):
 co.location=pos;co.rotation_euler=(Vector(target)-co.location).to_track_quat('-Z','Y').to_euler();cam.type=typ;cam.ortho_scale=scale;cam.lens=lens;cam.clip_end=160
camera((22,11,10),(0,-12.7,2.1),scale=28.5)
sc.render.engine='CYCLES';sc.cycles.samples=40;sc.cycles.use_denoising=False
sc.render.resolution_x=1600;sc.render.resolution_y=900;sc.render.resolution_percentage=100
sc.view_settings.view_transform='AgX';sc.render.image_settings.file_format='PNG';sc.render.film_transparent=False
# Open Blend in material-colored solid view and camera framing.
for screen in bpy.data.screens:
 for area in screen.areas:
  if area.type=='VIEW_3D':
   area.spaces.active.region_3d.view_distance=36
   area.spaces.active.region_3d.view_location=(0,-13,2.0)
   area.spaces.active.region_3d.view_rotation=co.rotation_euler.to_quaternion()
   area.spaces.active.shading.type='SOLID';area.spaces.active.shading.color_type='MATERIAL'
bpy.ops.object.select_all(action='DESELECT')
bpy.ops.wm.save_as_mainfile(filepath=str(OUTPUT/'ST12_Bursa.blend'))
if '--render' in args:
 sc.render.filepath=str(OUTPUT/'ST12_preview.png');bpy.ops.render.render(write_still=True)
 camera((27,-13.5,5),(0,-13.5,2.1),scale=30.5)
 sc.render.resolution_x=1700;sc.render.resolution_y=450
 sc.render.filepath=str(OUTPUT/'ST12_side.png');bpy.ops.render.render(write_still=True)
 # closer front view for quality check
 camera((6.8,6.5,4.0),(0,-1.85,1.8),scale=8.8)
 sc.render.resolution_x=1000;sc.render.resolution_y=850
 sc.render.filepath=str(OUTPUT/'ST12_front.png');bpy.ops.render.render(write_still=True)
print('COMPLETE',len(asset.objects),'objects',sum(len(o.data.polygons) for o in asset.objects if o.type=='MESH'),'faces',len(allseats),'seats')
