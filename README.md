# Anatomy Atlas

An open, browser-based 3D atlas of human anatomy for study: click any structure to name and measure it, show or hide organ systems, cut the body with sliding planes, separate the parts, and fly through regions on guided tours. Built on **BodyParts3D**, an MRI-segmented whole-body dataset with about 2,000 structures labelled with Foundational Model of Anatomy (FMA) terms, so shapes, sizes and positions are those of a real adult body and names come from a controlled vocabulary rather than from the author.

**Status: v0.1, a thorax demonstration.** 80 structures, six systems. Open `viewer/index.html` over HTTP (`python3 -m http.server --directory viewer`) or see the hosted copy once the site integration lands.

Educational tool. Not clinical guidance, not a medical device, and not a substitute for a dissection course or a reviewed textbook. One male subject; see *Limits*.

---

## 1. What the finished atlas does

| Feature | Behaviour |
|---|---|
| Browse | Orbit, zoom, pan; front, side and back presets; reduced-motion respected |
| Identify | Hover previews a name; click pins a label and opens a panel with the FMA term, system, region, measured width, depth and height in centimetres, and a short sourced note |
| Systems | Skeletal, muscular, nervous, cardiovascular, respiratory, alimentary, urinary, genital, endocrine, lymphoid, integumentary, sense organs; each with visibility and opacity |
| Regions | Head and neck, thorax, abdomen, pelvis, upper limb, lower limb; loaded on demand |
| Cutaway | Sagittal, coronal and axial planes with depth and side; cut faces capped so sliced organs read as solid |
| Peel | Fades outer layers in anatomical order (skin, muscle, bone, viscera) |
| Separation | Exploded view by region, with a slider |
| Tours | Scripted camera paths per region and per system, with timed labels; pausable |
| Search | By name and synonym; keyboard reachable; results select and fly to the structure |
| Share | The view state (region, systems, cut, selection) in the URL hash |
| Compare | Two structures side by side with their measurements |

## 2. Data

**Source.** BodyParts3D 4.0, © The Database Center for Life Science, CC BY-SA 2.1 JP (`LICENSE-DATA.md`). The build in this repository starts from Kevin M. Moerman's STL mirror (937 conventional-part meshes, FMA-named) and will move to the original OBJ archive for the full set.

**What the mirror holds**, by system membership in the source part-of tree (a structure can belong to more than one system):

| System | Meshes |
|---|---|
| Muscular | 437 |
| Skeletal | 251 |
| Nervous | 99 |
| Cardiovascular | 65 |
| Alimentary | 61 |
| Respiratory | 56 |
| Genital | 15 |
| Endocrine | 8 |
| Sense organs | 8 |
| Urinary | 6 |
| Integumentary | 4 |
| Lymphoid | 3 |

Every mesh resolves to a name and at least one system; none is unclassified. Coverage is strongest for bone, skeletal muscle and the viscera, thinnest for peripheral nerves, lymphatics and small vessels.

**Coordinate system.** Source units are millimetres, z up, +x to the subject's left. The pipeline converts to centimetres, y up, centred on the loaded set, and keeps handedness, so the subject's right appears on the viewer's left when facing the model, as in a clinical view.

**Measurements.** Width, depth and height per structure are the axis-aligned extents of the source mesh before decimation, in centimetres. They are measurements of one subject, not population norms, and the panel says so.

## 3. Pipeline (`tools/`)

1. **Fetch.** Blobless clone of the mirror; check out only the meshes a build needs.
2. **Classify.** Map each FMA id to systems and a region from `conventional_part_of.txt`; write `manifest.json` with id, name, systems, region, source triangle count, extents and centroid.
3. **Decimate.** Quadric simplification (`fast_simplification`) to a per-mesh budget set by the mesh's role: 24,000 triangles for large viscera, 9,000 for bones, 4,000 for small muscles and vessels; a second low-detail set at a quarter of each budget for phones.
4. **Package.** One glTF binary per region and system (so "thorax, cardiovascular" is one file), meshopt-compressed with `gltfpack`, decoded in a worker.
5. **Check.** Every mesh has a name and system; extents fall inside plausible human ranges; every file loads; per-file and total size budgets hold; a headless render test (`tools/render-test.js`) screenshots the viewer and fails on console errors.

`tools/convert.py` is the v0.1 version of steps 2 to 4 without compression and region splitting.

## 4. Budgets

| Item | Budget | v0.1 actual |
|---|---|---|
| Any one file | ≤ 20 MB (host limit 25 MB) | 7.6 MB |
| First paint (skeleton, low detail) | ≤ 4 MB | not yet split |
| Whole atlas, high detail | ≤ 120 MB, loaded by region | 15 MB for 80 parts |
| Triangles on screen, desktop | ≤ 2.5 M | 0.85 M |
| Triangles on screen, phone | ≤ 0.6 M | same set |
| Time to interactive, desktop | ≤ 3 s on 50 Mbit/s | about 2 s |

Meshopt typically cuts geometry to a quarter to a third of the raw size, which is what makes the whole-body figure feasible.

## 5. Viewer architecture (`viewer/`)

Plain ES modules, no bundler, three.js vendored into the site so the page runs under a `script-src 'self'` policy. Modules:

- `scene`: renderer, lights, camera, controls, resize, frame loop
- `loader`: manifest, region and system files on demand, low and high detail swap
- `parts`: registry of structures, materials, per-system palette and vessel overrides
- `select`: raycasting that respects cut planes, hover, pinned labels, info panel
- `systems`: visibility, opacity, peel order
- `cut`: clipping planes with stencil caps
- `explode`: per-region offsets
- `tours`: keyframed camera paths with timed labels
- `search`: name and synonym index, keyboard handling
- `state`: URL hash encode and decode

Palette and type follow collinbgeorge.com (navy, gold, Georgia headings, Inter text), with a dark theme from the same tokens.

## 6. Descriptions and sourcing

Names and identifiers come from the FMA labels shipped with the data and are shown as given. Teaching notes are written per structure, one short paragraph each, with a reference to a standard text (for example Gray's Anatomy, Moore's Clinically Oriented Anatomy) or a primary source, and carry the same verification key used in the author's other work: (P) checked against the record, (F) checked against the full text, (U) unverified. Notes are added in order of teaching importance: the 150 most examined structures first, then by region. A structure without a note shows its name, system and measurements only; the atlas never fills a gap with generated text presented as sourced.

## 7. Site integration

The atlas is its own repository, pinned by the CM-2026 site builder like the other projects, and served at `/anatomy` on collinbgeorge.com. Constraints inherited from the site: no inline scripts or styles, all assets same-origin, 25 MB per file. The attribution line in `LICENSE-DATA.md` appears in the page footer and on the project card.

## 8. Milestones

| Version | Scope | Done when |
|---|---|---|
| 0.1 | Thorax demo: 80 parts, six systems, select, label, measure, toggles, cut planes, explode, one tour | This commit |
| 0.2 | Whole-body skeleton and viscera, region files, meshopt, low and high detail, URL state | Full skeleton and all viscera load on a phone within budget |
| 0.3 | Muscular, nervous and vascular systems; peel order; search with synonyms | All 937 mirror meshes in; every system toggles |
| 0.4 | Cut caps, tours per region, compare mode, keyboard and screen-reader pass | Tours for six regions; accessibility checklist passes |
| 0.5 | Sourced notes for the first 150 structures; licence and citation pages | Notes verified and keyed |
| 1.0 | Site launch at /anatomy; remaining notes scheduled by region | Live, budgets met, render tests green |

## 9. Limits

- **One subject, male.** BodyParts3D is segmented from a single adult male. There is no female model in the dataset, and variation between people is not represented.
- **No tissue texture.** Surfaces are flat-shaded by system. Photoreal dissection appearance exists only in commercial atlases and is out of scope.
- **Coverage.** Peripheral nerves, lymphatics, small vessels and fascia are sparse or absent in the source.
- **Source artefacts.** Some source meshes contain inner surfaces or non-manifold triangles (the skin is the known example). The pipeline flags but does not yet repair them.
- **Labels.** FMA names are shown as shipped. Where a source label is known to be imprecise, the note says so and gives the Terminologia Anatomica term.

## 10. Licences

Code: MIT (`LICENSE`). Derived meshes and manifest: CC BY-SA 2.1 JP, with attribution to BodyParts3D and DBCLS (`LICENSE-DATA.md`). Any redistribution of the processed meshes must keep that licence and attribution.

## 11. Disclosure of AI assistance

The pipeline, viewer and this plan were drafted and built with Claude Code under the author's direction; the author set the scope, checked the output, and is responsible for errors. Anatomical names and geometry come from the source dataset, not from the AI tools, and no teaching note is published without a source checked by the author.

## 12. Running it

```bash
python3 -m http.server 8765 --directory viewer
```

Rebuild the meshes (needs a checkout of the BodyParts3D mirror and `pip install trimesh fast_simplification numpy`):

```bash
python3 tools/convert.py /path/to/BodyParts3D_data viewer/models
```

Headless render test (needs Playwright and an extracted copy of the `three@0.170.0` npm package in `vendor/three/`, served in place of the CDN):

```bash
node tools/render-test.js
```
