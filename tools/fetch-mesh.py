#!/usr/bin/env python3
"""Fetch MeSH descriptor records (scope notes) for the headings named in tools/notes/map.json
through NCBI E-utilities, and write tools/notes/mesh.json. Public API, paced under 3 requests a second.
Usage: python3 tools/fetch-mesh.py"""
import json, sys, time, urllib.parse, urllib.request, datetime, os
HERE = os.path.dirname(os.path.abspath(__file__))
MAP = os.path.join(HERE, 'notes', 'map.json'); OUT = os.path.join(HERE, 'notes', 'mesh.json')
BASE = 'https://eutils.ncbi.nlm.nih.gov/entrez/eutils/'
def get(url):
    for attempt in range(5):
        try:
            with urllib.request.urlopen(url, timeout=60) as r: d = json.load(r)
            if 'error' in d and 'rate limit' in d['error'].lower(): raise RuntimeError(d['error'])
            return d
        except Exception as e:
            time.sleep(1.5 * (attempt + 1))
    raise SystemExit('gave up on ' + url)
headings = sorted({h for e in json.load(open(MAP)) for h in e['mesh']})
old = json.load(open(OUT)) if os.path.exists(OUT) else {}
out = dict(old); today = datetime.date.today().isoformat()
for h in headings:
    if h in out and out[h].get('ui'): continue
    q = urllib.parse.quote(f'"{h}"[MeSH Terms]')
    s = get(f'{BASE}esearch.fcgi?db=mesh&term={q}&retmode=json'); time.sleep(0.4)
    ids = s.get('esearchresult', {}).get('idlist', [])
    rec = None
    if ids:
        e = get(f'{BASE}esummary.fcgi?db=mesh&id={",".join(ids[:20])}&retmode=json'); time.sleep(0.4)
        res = e.get('result', {})
        cands = [res[u] for u in res.get('uids', []) if res[u].get('ds_recordtype') == 'descriptor']
        exact = [c for c in cands if c['ds_meshterms'] and c['ds_meshterms'][0].lower() == h.lower()]
        rec = (exact or [c for c in cands if h.lower() in [t.lower() for t in c['ds_meshterms']]] or [None])[0]
    if rec:
        out[h] = {'ui': rec['ds_meshui'], 'heading': rec['ds_meshterms'][0], 'scope': rec['ds_scopenote'], 'entry': rec['ds_meshterms'][1:8], 'tree': [l['treenum'] for l in rec.get('ds_idxlinks', [])], 'retrieved': today}
        print('ok  ', h, '->', rec['ds_meshui'], rec['ds_meshterms'][0])
    else:
        out[h] = {'ui': None, 'retrieved': today}; print('MISS', h, ids)
    json.dump(out, open(OUT, 'w'), indent=1, ensure_ascii=False)
print(len([v for v in out.values() if v.get('ui')]), 'of', len(headings), 'headings resolved')
