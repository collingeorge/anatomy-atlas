"""Decimate BodyParts3D STL meshes and write per-system glTF binaries plus a manifest.
Usage: python3 tools/convert.py <BodyParts3D_data dir> <output dir>
Requires: trimesh, fast_simplification, numpy. Units out: centimetres, y up, centred on the loaded set.
"""
import json, numpy as np, trimesh, fast_simplification as fs, os
import sys
SRC=sys.argv[1] if len(sys.argv)>1 else "/home/user/kevin-mattheus-moerman/bodyparts3d/assets/BodyParts3D_data"
OUT=sys.argv[2] if len(sys.argv)>2 else "viewer/models"
os.makedirs(OUT,exist_ok=True)
names={}
for l in open(f"{SRC}/parts_list_e.txt",encoding="utf-8").read().splitlines()[1:]:
    p=l.split("\t")
    if len(p)>=2: names[p[0].strip('"')]=p[1]
for l in open(f"{SRC}/composite_parts.txt",encoding="utf-8").read().splitlines()[1:]:
    p=l.split("\t")
    if len(p)>=4: names[p[0]]=p[1]; names[p[2]]=p[3]
ribs_l="FMA7987 FMA8012 FMA8039 FMA8148 FMA8093 FMA8202 FMA8256 FMA8310 FMA8391 FMA8472 FMA8532 FMA8534".split()
ribs_r="FMA7857 FMA7882 FMA7909 FMA7957 FMA8066 FMA8175 FMA8229 FMA8283 FMA8364 FMA8445 FMA8531 FMA8533".split()
tvert="FMA9165 FMA9187 FMA9209 FMA9248 FMA9922 FMA9945 FMA9968 FMA9991 FMA10014 FMA10037 FMA10059 FMA10081".split()
systems={
 "skeletal": ["FMA7486","FMA7487","FMA7488","FMA13322","FMA13323","FMA13395","FMA13396"]+ribs_l+ribs_r+tvert+["FMA52734","FMA52788","FMA52789","FMA52735","FMA52738","FMA52739","FMA52748"],
 "cardiovascular": ["FMA7274","FMA3736","FMA3768","FMA3784","FMA4720","FMA10951","FMA66326","FMA66643","FMA3802","FMA4685","FMA3895","FMA3862nsn","FMA3818","FMA4706","FMA4707","FMA7246"],
 "respiratory": ["FMA7394","FMA7409","FMA7333","FMA7383","FMA7337","FMA7370","FMA7371"],
 "digestive": ["FMA7131","FMA7197","FMA7148"],
 "muscular": ["FMA13295"],
 "lymphatic": ["FMA7196","FMA71194","FMA71195"],
}
MAXF=24000
SMALL={"skeletal":9000}
meshes={}; manifest=[]
for sysname,ids in systems.items():
    for i in ids:
        m=trimesh.load(f"{SRC}/stl/{i}.stl",force="mesh")
        f0=len(m.faces)
        cap=SMALL.get(sysname,MAXF)
        if f0>cap:
            v,f=fs.simplify(np.asarray(m.vertices,dtype=np.float32),np.asarray(m.faces,dtype=np.int64),target_count=cap)
            m=trimesh.Trimesh(v,f,process=True)
        else:
            m=trimesh.Trimesh(m.vertices,m.faces,process=True)
        meshes[i]=(sysname,m,f0)
# coordinate check: BodyParts3D is mm, z up (head +z). Skull vs ribs.
zs={i:meshes[i][1].bounds.mean(axis=0)[2] for i in ["FMA52734","FMA7487","FMA7197"]}
print("z centroids skull/sternum/liver",zs); assert zs["FMA52734"]>zs["FMA7487"]>zs["FMA7197"]
allb=np.array([b for _,m,_ in meshes.values() for b in m.bounds]); lo,hi=allb.min(0),allb.max(0)
center=(lo+hi)/2; print("overall extent mm",hi-lo,"center",center)
R=np.array([[1,0,0],[0,0,1],[0,-1,0]],dtype=float)  # (x,y,z) -> (x,z,-y): y-up for three.js
name_fix={"FMA3862nsn":"anterior interventricular branch of left coronary artery","FMA7383":"middle lobe of right lung"}
for sysname in systems:
    scene=trimesh.Scene()
    for i in systems[sysname]:
        s,m,f0=meshes[i]
        v=(np.asarray(m.vertices)-center)@R.T/10.0   # cm
        mm=trimesh.Trimesh(v,m.faces,process=False)
        mm.fix_normals()
        scene.add_geometry(mm,node_name=i,geom_name=i)
        ext=(m.bounds[1]-m.bounds[0])/10.0
        manifest.append({"id":i,"name":name_fix.get(i,names.get(i,i)),"system":sysname,"faces":int(len(m.faces)),"srcFaces":int(f0),
            "extentCm":[round(float(x),1) for x in ext],"center":[round(float(x),2) for x in mm.bounds.mean(axis=0)]})
    scene.export(f"{OUT}/{sysname}.glb")
    print(sysname, len(systems[sysname]), os.path.getsize(f"{OUT}/{sysname}.glb")//1024,"KB")
json.dump({"attribution":"BodyParts3D, (c) The Database Center for Life Science licensed under CC Attribution-Share Alike 2.1 Japan","units":"cm","parts":manifest},open(f"{OUT}/manifest.json","w"),indent=0)
print("parts",len(manifest),"faces total",sum(p["faces"] for p in manifest))
