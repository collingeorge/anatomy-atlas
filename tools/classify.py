"""Classify BodyParts3D meshes by organ system and body region from the source part-of tree.
Usage: python3 tools/classify.py <BodyParts3D_data dir> <stl id list file> <out json>
Writes {id: {name, systems:[...], regions:[...]}} for every mesh id in the list. Region from the
tree where the structure sits under a cardinal body part; otherwise left empty for the geometry
fallback in convert.py.
"""
import sys, json, collections
SRC, IDS, OUT = sys.argv[1:4]
parent = collections.defaultdict(set); name = {}
for l in open(f"{SRC}/conventional_part_of.txt", encoding="utf-8").read().splitlines()[1:]:
    p = l.split("\t")
    if len(p) < 4: continue
    a, an, b, bn = p[0].strip('"'), p[1], p[2].strip('"'), p[3]
    parent[b].add(a); name[a] = an; name[b] = bn
for l in open(f"{SRC}/parts_list_e.txt", encoding="utf-8").read().splitlines()[1:]:
    p = l.split("\t")
    if len(p) >= 2: name.setdefault(p[0].strip('"'), p[1])
for l in open(f"{SRC}/composite_parts.txt", encoding="utf-8").read().splitlines()[1:]:
    p = l.split("\t")
    if len(p) >= 4: name.setdefault(p[0], p[1]); name.setdefault(p[2], p[3])

SYSTEMS = {  # top-level system nodes under human body
 "FMA7163": None}  # placeholder, filled below
systems = {c for c in parent if "FMA20394" in parent[c]}
SYS_LABEL = {"alimentary system":"alimentary","cardiovascular system":"cardiovascular","endocrine system":"endocrine",
 "genital system":"genital","integumentary system":"integumentary","lymphoid system":"lymphoid","muscular system":"muscular",
 "nervous system":"nervous","respiratory system":"respiratory","sense organ system":"sense","skeletal system":"skeletal","urinary system":"urinary"}
REGIONS = {"FMA7154":"head","FMA7155":"neck","FMA9576":"thorax","FMA9577":"abdomen","FMA9579":"pelvis","FMA16581":"pelvis",
 "FMA7183":"upper-limb","FMA9621":"upper-limb","FMA7184":"lower-limb","FMA9622":"lower-limb","FMA14181":"back","FMA13478":"back"}

def ancestors(i):
    seen, stack = set(), [i]
    while stack:
        x = stack.pop()
        for p in parent.get(x, ()):
            if p not in seen: seen.add(p); stack.append(p)
    return seen

out = {}
for raw in open(IDS).read().split():
    i = raw.replace("nsn", "")
    anc = ancestors(i) | {i}
    sy = sorted({SYS_LABEL[name[s]] for s in anc & systems if name[s] in SYS_LABEL})
    rg = sorted({REGIONS[r] for r in anc if r in REGIONS})
    out[raw] = {"name": name.get(i, raw), "systems": sy, "regions": rg}
json.dump(out, open(OUT, "w"), indent=0, ensure_ascii=False)
c = collections.Counter(s for v in out.values() for s in v["systems"])
r = collections.Counter(len(v["regions"]) for v in out.values())
print("meshes", len(out), "| systems", dict(c), "| region count histogram", dict(r))
