#!/usr/bin/env python3
"""Assemble viewer/models/notes.json and viewer/sources.html from tools/notes/{map.json,notes.txt,mesh.json}
and the manifest. Run after tools/fetch-mesh.py. Usage: python3 tools/build-notes.py"""
import json, re, os, datetime, html
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(HERE)
N = os.path.join(HERE, 'notes')
manifest = json.load(open(os.path.join(ROOT, 'viewer/models/manifest.json')))
mp = json.load(open(os.path.join(N, 'map.json'))); mesh = json.load(open(os.path.join(N, 'mesh.json')))
# notes.txt: "== id" lines followed by the paragraph
notes, cur = {}, None
for line in open(os.path.join(N, 'notes.txt'), encoding='utf-8'):
    if line.startswith('== '): cur = line[3:].strip(); notes[cur] = ''
    elif cur: notes[cur] += line
notes = {k: ' '.join(v.split()) for k, v in notes.items()}
# review.json: the verification ledger for the teaching notes (tools/notes/REVIEW.md describes the procedure)
review = json.load(open(os.path.join(N, 'review.json')))
REV = review['reviews']; OPEN = review.get('openSources', {})
def check_review():
    ids = {e['id'] for e in mp}
    missing = sorted(ids - set(REV)); extra = sorted(set(REV) - ids)
    if missing or extra: raise SystemExit(f'review.json out of step with map.json: missing {missing[:5]}, extra {extra[:5]}')
    for k, r in REV.items():
        if r['status'] not in ('pending', 'confirmed', 'withdrawn'): raise SystemExit(f'review.json: {k}: unknown status {r["status"]!r}')
        if r['status'] != 'pending' and not (r.get('reviewer') and r.get('date')): raise SystemExit(f'review.json: {k}: {r["status"]} needs reviewer and date')
        if r.get('basis') not in (None, 'open'): raise SystemExit(f'review.json: {k}: unknown basis {r["basis"]!r}')
        if r['status'] == 'confirmed' and r.get('basis') == 'open':
            if r.get('pages') or not r.get('sources') or any(s not in OPEN for s in r['sources']): raise SystemExit(f'review.json: {k}: an open-source record needs sources listed in openSources, and no pages')
        elif r['status'] == 'confirmed' and not r.get('pages'): raise SystemExit(f'review.json: {k}: confirmed needs the pages read')
check_review()
nConfirmed = sum(1 for r in REV.values() if r['status'] == 'confirmed'); nOpen = sum(1 for r in REV.values() if r['status'] == 'confirmed' and r.get('basis') == 'open'); nRef = nConfirmed - nOpen; nWithdrawn = sum(1 for r in REV.values() if r['status'] == 'withdrawn')
BROADER = {'Arm', 'Forearm', 'Leg', 'Thigh', 'Buttocks', 'Fascia Lata', 'Stomach', 'Abdominal Wall', 'Anal Canal', 'Colon', 'Intermediate Back Muscles'}
LABEL = {'obliques': 'abdominal oblique muscles', 'forearm-flexors': 'flexor muscles of the forearm', 'forearm-extensors': 'extensor muscles of the forearm', 'carpal': 'carpal bones', 'tarsal': 'tarsal bones', 'phalanx-hand': 'phalanges of the hand', 'phalanx-foot': 'phalanges of the foot', 'intercostals': 'intercostal muscles', 'colliculi': 'superior and inferior colliculi', 'geniculate': 'geniculate bodies', 'taeniae': 'taeniae coli', 'penis': 'penis', 'heart': 'heart', 'lung': 'lung', 'thoracic-aorta': 'thoracic aorta', 'iliac-arteries': 'iliac arteries', 'iliac-veins': 'iliac veins', 'coronary-arteries': 'coronary arteries', 'rib': 'ribs', 'sternum': 'sternum', 'fibularis': 'fibularis muscles', 'adductors': 'adductor muscles of the thigh', 'hamstrings': 'hamstring muscles', 'quadriceps': 'quadriceps femoris', 'erector-spinae': 'erector spinae', 'rotator-cuff': 'rotator cuff muscles', 'pelvic-floor': 'pelvic floor muscles', 'gluteus-medius-minimus': 'gluteus medius and minimus', 'scalenes': 'scalene muscles', 'rhomboids': 'rhomboid muscles', 'papillary-muscles': 'papillary muscles', 'frontal-gyri': 'frontal gyri', 'temporal-gyri': 'temporal gyri', 'parietal-lobe': 'parietal lobe', 'internal-capsule': 'internal capsule', 'choroid-plexus': 'choroid plexus', 'mesenteric-veins': 'superior mesenteric vein', 'gastric-artery': 'gastric arteries', 'cervical-vertebra': 'cervical vertebrae (C3 to C7)', 'thoracic-vertebra': 'thoracic vertebrae', 'lumbar-vertebra': 'lumbar vertebrae', 'intervertebral-disk': 'intervertebral discs', 'costal-cartilage': 'costal cartilages', 'metacarpal': 'metacarpal bones', 'metatarsal': 'metatarsal bones', 'incisor': 'incisor teeth', 'canine': 'canine teeth', 'premolar': 'premolar teeth', 'molar': 'molar teeth'}
today = datetime.date.today().isoformat()
out = {
  'generated': today,
  'key': {'P': 'checked against the bibliographic record', 'F': 'checked against the full text or record itself', 'U': 'unverified: written for the atlas and not yet checked against a reference text'},
  'ref': {'text': review['reference']['text'], 'short': "Gray's Anatomy, 42nd ed. (Standring, 2020)", 'nlmid': review['reference']['nlmid'], 'key': 'P', 'note': 'Bibliographic record verified in the NLM Catalog. ' + (f'{nRef} of {len(REV)} teaching notes have been checked against this text.' if nRef else 'The teaching notes have not yet been checked against this text.')},
  'openSources': {k: {'short': v['short'], 'url': v['url']} for k, v in OPEN.items()},
  'review': {'confirmed': nConfirmed, 'open': nOpen, 'withdrawn': nWithdrawn, 'pending': len(REV) - nConfirmed - nWithdrawn},
  'mesh': {'source': 'Medical Subject Headings (MeSH), U.S. National Library of Medicine, Bethesda (MD). Descriptor scope notes retrieved through NCBI E-utilities (db=mesh).', 'retrieved': max(v['retrieved'] for v in mesh.values()), 'key': 'F'},
  'entries': {}, 'byPart': {}}
parts = manifest['parts']
for e in mp:
    r = re.compile(e['match']); hit = [p for p in parts if r.search(p['name'])]
    h = e['mesh'][0]; m = mesh.get(h) or {}
    rel = 'group' if e.get('group') else ('broader' if h in BROADER else 'same')
    # a group or broader heading that lists this very structure as an entry term is a closer match
    if rel != 'same' and hit and m.get('entry'):
        bases = {re.sub(r'^(left|right) ', '', p['name']).lower() for p in hit}
        terms = {t.lower() for t in m['entry']} | {m.get('heading', '').lower()}
        if bases & terms or any(b in terms for b in {bb.replace(' of ', ' of the ') for bb in bases}): rel = 'entry'
    extra = [mesh[x] for x in e['mesh'][1:] if mesh.get(x, {}).get('ui')]
    out['entries'][e['id']] = {
      'label': LABEL.get(e['id'], e['id'].replace('-', ' ')), 'parts': [p['id'] for p in hit],
      'mesh': ({'ui': m['ui'], 'heading': m['heading'], 'scope': m['scope'], 'rel': rel} if m.get('ui') else None),
      'meshExtra': [{'ui': x['ui'], 'heading': x['heading'], 'scope': x['scope']} for x in extra],
      'note': None if REV[e['id']]['status'] == 'withdrawn' else notes[e['id']], 'key': 'F' if REV[e['id']]['status'] == 'confirmed' else ('W' if REV[e['id']]['status'] == 'withdrawn' else 'U'),
      'review': ({'basis': 'open', 'sources': REV[e['id']]['sources'], 'date': REV[e['id']]['date']} if REV[e['id']]['status'] == 'confirmed' and REV[e['id']].get('basis') == 'open' else {'pages': REV[e['id']]['pages'], 'date': REV[e['id']]['date']} if REV[e['id']]['status'] == 'confirmed' else None)}
    for p in hit: out['byPart'][p['id']] = e['id']
json.dump(out, open(os.path.join(ROOT, 'viewer/models/notes.json'), 'w'), ensure_ascii=False, separators=(',', ':'))
nE, nP = len(out['entries']), len(out['byPart']); nSame = sum(1 for v in out['entries'].values() if v['mesh'] and v['mesh']['rel'] == 'same')
print(f'notes.json: {nE} notes covering {nP} of {len(parts)} structures; MeSH definitions: {sum(1 for v in out["entries"].values() if v["mesh"])} ({nSame} for the structure itself); review: {nConfirmed} confirmed (F), {nWithdrawn} withdrawn, {len(REV) - nConfirmed - nWithdrawn} pending (U)')

# ---- sources.html ----
def esc(s): return html.escape(s, quote=True)
rows = []
for sysname in manifest['systems']:
    for eid, v in sorted(out['entries'].items(), key=lambda kv: kv[1]['label']):
        first = next((p for p in parts if p['id'] in v['parts']), None)
        if not first or first['system'] != sysname: continue
        mh = v['mesh']
        rel = {'same': 'descriptor for this structure', 'entry': 'descriptor listing this structure as an entry term', 'group': 'group descriptor', 'broader': 'broader heading'}[mh['rel']] if mh else ''
        link = f'<a href="https://meshb.nlm.nih.gov/record/ui?ui={mh["ui"]}">{esc(mh["heading"])}</a> ({mh["ui"]}, {rel})' if mh else '—'
        rv = REV[eid]
        where = 'open sources ' + ', '.join(f'<a href="#src-{s}">{list(OPEN).index(s) + 1}</a>' for s in rv['sources']) if rv.get('basis') == 'open' else f'pp. {esc(rv["pages"])}'
        keycell = {'confirmed': f'<span class="key key--f">F</span> {where}, {esc(rv["date"])}', 'withdrawn': f'withdrawn {esc(rv["date"])}', 'pending': '<span class="key key--u">U</span>'}[rv['status']]
        rows.append(f'<tr><th scope="row">{esc(v["label"])}</th><td>{esc(sysname)}</td><td>{len(v["parts"])}</td><td>{link}</td><td>{keycell}</td></tr>')
openlist = chr(10).join(f'  <li class="cite" id="src-{k}">{esc(v["text"])} <a href="{esc(v["url"])}">Read the source</a></li>' for k, v in OPEN.items())
page = f'''<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Sources and licences · Anatomy atlas</title>
<link rel="stylesheet" href="style.css">
</head>
<body class="doc">
<a class="skip" href="#main">Skip to content</a>
<header class="top">
  <div>
    <span class="eyebrow">Anatomy atlas · 1.1</span>
    <h1>Sources and licences</h1>
  </div>
  <nav class="chips" aria-label="Pages"><a class="chip" href="index.html">Back to the atlas</a></nav>
</header>
<main id="main" class="prose">
<p class="lede">Everything the atlas shows comes from a named source, or is marked as unverified. This page lists the sources, their licences, how each kind of text was checked, and how to cite the atlas. Generated {today}.</p>

<h2>Verification key</h2>
<dl class="keys">
  <dt><span class="key key--p">P</span></dt><dd>Checked against the bibliographic record (the work exists and is cited correctly), not against its text.</dd>
  <dt><span class="key key--f">F</span></dt><dd>Checked against the full text or the record itself: the quoted words were read at the source.</dd>
  <dt><span class="key key--u">U</span></dt><dd>Unverified: written for the atlas from general anatomical teaching and not yet checked against a reference text. Treat as a study aid, not a citation.</dd>
</dl>

<h2>Three-dimensional models</h2>
<p><strong>BodyParts3D</strong>, © The Database Center for Life Science, licensed under <a href="https://creativecommons.org/licenses/by-sa/2.1/jp/deed.en">Creative Commons Attribution-Share Alike 2.1 Japan</a>. One adult male, segmented from magnetic resonance images. The atlas decimates and compresses the meshes for the browser and measures sizes from the source meshes before decimation. Structure names and Foundational Model of Anatomy identifiers are shown as supplied.</p>
<p class="cite"><span class="key key--p">P</span> Mitsuhashi N, Fujieda K, Tamura T, Kawamoto S, Takagi T, Okubo K. BodyParts3D: 3D structure database for anatomical concepts. Nucleic Acids Res. 2009;37(Database issue):D782-5. PMID 18835852.</p>
<p class="cite"><span class="key key--p">P</span> Rosse C, Mejino JL Jr. A reference ontology for biomedical informatics: the Foundational Model of Anatomy. J Biomed Inform. 2003;36(6):478-500. PMID 14759820.</p>

<h2>Definitions</h2>
<p>The one-sentence definitions shown under <em>Definition</em> in the structure panel and in tour captions are the scope notes of <strong>Medical Subject Headings (MeSH)</strong>, the controlled vocabulary of the U.S. National Library of Medicine. They were retrieved through the NCBI E-utilities on {out['mesh']['retrieved']} and are quoted verbatim, so each carries the key <span class="key key--f">F</span>. The descriptor identifier links to the record at the National Library of Medicine. Where MeSH has no descriptor for an individual structure the atlas shows the descriptor for the group it belongs to (for example the hamstring muscles) or for the broader heading (for example the forearm), and says so.</p>
<p class="cite">Medical Subject Headings. Bethesda (MD): National Library of Medicine. MeSH descriptor data retrieved {out['mesh']['retrieved']}. NLM asks that MeSH be cited as the source of the data; it does not endorse this atlas.</p>

<h2>Teaching notes</h2>
<p>The paragraphs shown under <em>Note</em> were written for the atlas as study text: what the structure is, where it lies, what it does and the points most often examined. Each is checked, claim by claim, in one of two ways: read against the reference text below, or checked with AI assistance against open sources that anyone can read. A checked note carries the key <span class="key key--f">F</span> and says which way it was checked, with the pages or the sources; a note not yet checked carries <span class="key key--u">U</span>, and a note that could not be supported is withdrawn (its definition stays). The reference is:</p>
<p class="cite"><span class="key key--p">P</span> {esc(out['ref']['text'])} NLM Catalog ID {out['ref']['nlmid']}.</p>
<p>The open sources used so far are:</p>
<ol>
{openlist}
</ol>
<p><strong>Review status:</strong> {nConfirmed} of {nE} notes checked and keyed F, {nWithdrawn} withdrawn, {nE - nConfirmed - nWithdrawn} pending (U). Of the checked notes, {nRef} were read against the reference text and {nOpen} were checked against open sources with AI assistance. The ledger is <code>tools/notes/review.json</code> in the repository and the procedure is <code>tools/notes/REVIEW.md</code>. {nE} notes cover {nP} of the {len(parts)} structures (bilateral structures and the parts of one muscle share a note). The atlas does not fill a gap with generated text presented as sourced.</p>
<table class="srcs">
  <caption>Notes and their MeSH descriptors</caption>
  <thead><tr><th scope="col">Note</th><th scope="col">System</th><th scope="col">Structures</th><th scope="col">MeSH descriptor</th><th scope="col">Note key</th></tr></thead>
  <tbody>
  {chr(10).join(rows)}
  </tbody>
</table>

<h2>Software</h2>
<p><a href="https://threejs.org/">three.js</a> r170 (MIT licence; the renderer, orbit controls and glTF loader are vendored in <code>viewer/vendor/three/</code> with its licence file) renders the models; <a href="https://github.com/zeux/meshoptimizer">meshoptimizer</a> (MIT licence) compressed them, and its decoder is vendored alongside. No script is loaded from a third-party server. The atlas code is released under the MIT licence; see the repository.</p>

<h2>How to cite the atlas</h2>
<p class="cite">George CB. Anatomy atlas, version 1.1 [interactive atlas]. 2026. Models: BodyParts3D (DBCLS, CC BY-SA 2.1 JP). Definitions: MeSH (NLM). Available from the author.</p>
<p>Educational demonstration, not clinical guidance. The models represent one individual; sizes and positions vary between people.</p>
</main>
<footer class="foot"><p>Meshes: <a href="https://dbarchive.biosciencedbc.jp/en/bodyparts3d/">BodyParts3D</a>, © The Database Center for Life Science, licensed under <a href="https://creativecommons.org/licenses/by-sa/2.1/jp/deed.en">CC Attribution-Share Alike 2.1 Japan</a>. Definitions: MeSH, U.S. National Library of Medicine. Educational demonstration, not clinical guidance.</p></footer>
</body>
</html>
'''
open(os.path.join(ROOT, 'viewer/sources.html'), 'w', encoding='utf-8').write(page)
print('sources.html written,', len(rows), 'rows')
