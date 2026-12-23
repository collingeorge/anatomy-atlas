"""Build the atlas mesh files from BodyParts3D STL meshes.

Usage:
  python3 tools/build.py <BodyParts3D_data dir> <classes.json> <select.txt> <out dir> [gltfpack path]

Steps: load each selected STL, record source extents, assign one region and one primary system,
decimate to a high and a low triangle budget, write one glTF binary per region x system x detail,
compress with gltfpack (meshopt) when a gltfpack binary is given, and write manifest.json.
Units out: centimetres, y up, centred on the loaded set. Handedness preserved.
"""
import sys, os, json, subprocess, collections
import numpy as np, trimesh, fast_simplification as fs

SRC, CLASSES, SELECT, OUT = sys.argv[1:5]
GLTFPACK = sys.argv[5] if len(sys.argv) > 5 else None
os.makedirs(OUT, exist_ok=True)
classes = json.load(open(CLASSES))
ids = [l.strip() for l in open(SELECT) if l.strip()]

# primary system when the source lists several: a muscle is drawn as muscle whatever it serves
# (masseter: alimentary + muscular; diaphragm: respiratory + muscular); the eyeball (sense + skeletal) as a sense organ
SYSTEM_ORDER = ["muscular", "nervous", "sense", "skeletal", "cardiovascular", "respiratory", "alimentary", "urinary",
                "genital", "endocrine", "lymphoid", "integumentary"]
REGION_ORDER = ["head", "neck", "thorax", "abdomen", "pelvis", "upper-limb", "lower-limb"]
# when the tree gives several regions: hip bones and sacrum (abdomen, lower limb, pelvis) -> pelvis;
# clavicle (thorax, upper limb) -> thorax; toe phalanges (lower limb, upper limb: a source quirk) -> lower limb
REGION_PREFERENCE = ["pelvis", "neck", "head", "thorax", "abdomen", "lower-limb", "upper-limb"]
# triangle budgets (high, low) by primary system; a mesh never exceeds its source count
BUDGET = {"skeletal": (9000, 1000), "cardiovascular": (8000, 1100), "respiratory": (16000, 2800),
          "alimentary": (16000, 2800), "urinary": (12000, 2000), "genital": (8000, 1400),
          "endocrine": (6000, 1000), "lymphoid": (12000, 2000), "nervous": (12000, 1200),
          "sense": (6000, 1000), "muscular": (6000, 700), "integumentary": (40000, 8000)}
# peel order, outermost first: skin, muscle, organs (viscera, vessels, nerves, sense organs), bone
LAYER = {"integumentary": "skin", "muscular": "muscle", "skeletal": "bone"}
SYN = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "synonyms.json")))
SYN.pop("_note", None)
import re
def synonyms(name):
    n = name.lower(); out = []
    for k, v in SYN.items():
        if re.search(r"\b" + re.escape(k) + r"\b", n):
            out += [x for x in v if x.lower() not in n and x not in out]
    return out
BIG = {"FMA7274": (24000, 4000), "FMA7197": (24000, 4000)}  # heart wall, liver
LEVEL_WORDS = {"cervical": "neck", "atlas": "neck", "axis": "neck", "thoracic": "thorax",
               "lumbar": "abdomen", "sacrum": "pelvis", "coccyx": "pelvis"}

def primary_system(sy):
    for s in SYSTEM_ORDER:
        if s in sy: return s
    return sy[0] if sy else "other"

def tree_region(entry):
    rg = [r for r in entry["regions"] if r != "back"]
    if len(rg) == 1: return rg[0]
    if len(rg) > 1:  # the source tree lists some bones under several regions; prefer the most specific
        for r in REGION_PREFERENCE:
            if r in rg: return r
    if "back" in entry["regions"]:
        n = entry["name"].lower()
        for w, r in LEVEL_WORDS.items():
            if w in n: return r
    return None

print(f"loading {len(ids)} meshes")
raw = {}
for n, i in enumerate(ids, 1):
    m = trimesh.load(f"{SRC}/stl/{i}.stl", force="mesh")
    raw[i] = trimesh.Trimesh(m.vertices, m.faces, process=True)
    if n % 50 == 0: print(f"  {n}/{len(ids)}")

# coordinate frame: mm, z up -> cm, y up, centred
allb = np.array([b for m in raw.values() for b in m.bounds]); lo, hi = allb.min(0), allb.max(0)
center = (lo + hi) / 2
R = np.array([[1, 0, 0], [0, 0, 1], [0, -1, 0]], dtype=float)
def to_viewer(v): return (np.asarray(v) - center) @ R.T / 10.0
print("extent mm", np.round(hi - lo, 1), "-> height cm", round(float((hi - lo)[2] / 10), 1))

# regions: tree first, then nearest tree-classified skeletal centroid
region = {}
for i in ids:
    region[i] = tree_region(classes[i])
    if (raw[i].bounds[1][2] - raw[i].bounds[0][2]) > 1000:  # taller than 100 cm: the skin; belongs to the whole body
        region[i] = "body"
    # pelvic viscera that the tree files under a limb (epididymis under lower limb)
    if region[i] in ("lower-limb", "upper-limb") and primary_system(classes[i]["systems"]) in ("genital", "urinary"):
        region[i] = "pelvis"
anchors = [(i, raw[i].bounds.mean(axis=0)) for i in ids if region[i] and "skeletal" in classes[i]["systems"]]
A = np.array([c for _, c in anchors]); A_reg = [region[i] for i, _ in anchors]
fallback = 0
for i in ids:
    if region[i]: continue
    c = raw[i].bounds.mean(axis=0)
    region[i] = A_reg[int(np.argmin(np.linalg.norm(A - c, axis=1)))]; fallback += 1
    # genital and urinary viscera never belong to a limb (the epididymis sits nearest the femur)
    if region[i] in ("lower-limb", "upper-limb") and primary_system(classes[i]["systems"]) in ("genital", "urinary"):
        region[i] = "pelvis"
print("regions by nearest bone:", fallback)

# decimate and group
groups = collections.defaultdict(list)   # (region, system, lod) -> [(id, mesh)]
parts = []
for i in ids:
    e = classes[i]; sy = primary_system(e["systems"]); rg = region[i]
    hiB, loB = BIG.get(i, BUDGET[sy]); m = raw[i]; f0 = len(m.faces)
    out = {}
    for lod, budget in (("hi", hiB), ("lo", loB)):
        if f0 > budget:
            v, f = fs.simplify(np.asarray(m.vertices, dtype=np.float32), np.asarray(m.faces, dtype=np.int64), target_count=budget)
            mm = trimesh.Trimesh(to_viewer(v), f, process=True)
        else:
            mm = trimesh.Trimesh(to_viewer(m.vertices), m.faces, process=False)
        mm.fix_normals(); out[lod] = mm
        groups[(rg, sy, lod)].append((i, mm))
    ext = (m.bounds[1] - m.bounds[0]) / 10.0
    parts.append({"id": i, "name": e["name"], "systems": e["systems"], "system": sy, "region": rg,
                  "layer": LAYER.get(sy, "organ"), "aka": synonyms(e["name"]),
                  "extentCm": [round(float(x), 1) for x in ext],
                  "center": [round(float(x), 2) for x in out["hi"].bounds.mean(axis=0)],
                  "faces": {"hi": int(len(out["hi"].faces)), "lo": int(len(out["lo"].faces))}, "srcFaces": int(f0)})

files = []
for (rg, sy, lod), items in sorted(groups.items()):
    scene = trimesh.Scene()
    for i, mm in items: scene.add_geometry(mm, node_name=i, geom_name=i)
    path = f"{OUT}/{rg}-{sy}.{lod}.glb"; scene.export(path)
    if GLTFPACK:
        tmp = path + ".tmp.glb"
        subprocess.run([GLTFPACK, "-i", path, "-o", tmp, "-cc", "-kn", "-km", "-noq"], check=True, capture_output=True)
        os.replace(tmp, path)
    files.append({"region": rg, "system": sy, "lod": lod, "path": os.path.basename(path), "bytes": os.path.getsize(path),
                  "faces": sum(len(mm.faces) for _, mm in items), "parts": len(items)})

regions = {}
for rg in REGION_ORDER + ["body"]:
    ps = [p for p in parts if p["region"] == rg]
    if not ps: continue
    bb = np.array([groups[(rg, p["system"], "hi")] and 0 for p in ps[:1]])  # placeholder to keep numpy import honest
    pts = np.array([b for (r2, s2, l2), items in groups.items() if r2 == rg and l2 == "hi" for _, mm in items for b in mm.bounds])
    regions[rg] = {"bbox": [[round(float(x), 2) for x in pts.min(0)], [round(float(x), 2) for x in pts.max(0)]], "parts": len(ps)}

manifest = {
    "attribution": "BodyParts3D, (c) The Database Center for Life Science licensed under CC Attribution-Share Alike 2.1 Japan",
    "units": "cm", "up": "y", "subjectHeightCm": round(float((hi - lo)[2] / 10), 1),
    "systems": [s for s in SYSTEM_ORDER if any(p["system"] == s for p in parts)],
    "regions": regions, "files": files, "parts": parts,
}
json.dump(manifest, open(f"{OUT}/manifest.json", "w"), indent=0, ensure_ascii=False)

# checks
bad = [p for p in parts if not p["name"] or not p["systems"] or not p["region"]]
odd = [p for p in parts if max(p["extentCm"]) > 200 or min(p["extentCm"]) <= 0]
over = [f for f in files if f["bytes"] > 20 * 1024 * 1024]
hiTotal = sum(f["bytes"] for f in files if f["lod"] == "hi"); loTotal = sum(f["bytes"] for f in files if f["lod"] == "lo")
print(f"parts {len(parts)} files {len(files)} | hi {hiTotal/1e6:.1f} MB lo {loTotal/1e6:.1f} MB | largest file {max(f['bytes'] for f in files)/1e6:.1f} MB")
print(f"triangles hi {sum(p['faces']['hi'] for p in parts):,} lo {sum(p['faces']['lo'] for p in parts):,}")
print("unnamed/unsystem/unregion:", len(bad), "| implausible extents:", [(p['id'], p['extentCm']) for p in odd][:5], "| files over 20 MB:", len(over))
print("by region:", {r: v["parts"] for r, v in regions.items()})
