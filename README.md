# Anatomy Atlas

An open, browser-based 3D atlas of human anatomy for study: click any structure to name and measure it, show or hide organ systems, cut the body with sliding planes, separate the parts, and fly through regions on guided tours. Built on **BodyParts3D**, an MRI-segmented whole-body dataset with about 2,000 structures labelled with Foundational Model of Anatomy (FMA) terms, so shapes, sizes and positions are those of a real adult body and names come from a controlled vocabulary rather than from the author.

**Status: v1.1.** All 934 BodyParts3D meshes in twelve systems, four peelable layers (skin, muscles, organs, bones) and seven body regions, two detail levels, meshopt-compressed, loaded by layer and region. Cut planes show solid cut faces. Each region has a guided tour. Two structures can be compared side by side. Search understands common and Latin synonyms. Every structure has a note: a verified one-sentence definition from MeSH and a teaching paragraph, each keyed, with a sources and licences page (`viewer/sources.html`). The teaching notes are checked claim by claim, against one reference text or against named open sources, through a review ledger; each stays keyed unverified (U) until it has been checked, and the hosted copy shows only the checked ones. The whole view is in the URL, so a link reproduces it. The interface passes an axe-core scan and is fully keyboard-operable ([ACCESSIBILITY.md](ACCESSIBILITY.md)). three.js is vendored, so the page loads nothing from a third-party server and runs under a `script-src 'self'` policy. Open `viewer/index.html` over HTTP (`python3 -m http.server --directory viewer`); the hosted copy at collinbgeorge.com/anatomy follows the site release.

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

**Loaded in v0.3:** every mesh in the mirror (934; three of the 937 STL files are duplicates of composite parts). By layer: skin and hair 4, muscles 437, organs, vessels, nerves and sense organs 243, bones and cartilage 250. By region after classification: head 213, neck 75, thorax 173, abdomen 82, pelvis 40, upper limb 182, lower limb 168, plus the skin, which spans the whole body. The subject measures 164.2 cm from skull vertex to sole and 168.4 cm including hair.

**Synonyms** (`tools/synonyms.json`) are common English and Latin names attached by the build to every structure whose name contains the key (patella: kneecap; wall of heart: heart, myocardium; biceps brachii: biceps). They are supplied by this atlas, not by BodyParts3D, and the footer says so. The search also folds British and American spellings together (oesophagus and esophagus) and takes keyboard input: `/` focuses it, arrows move, Enter selects.

**Region assignment.** A structure takes its region from the part-of tree (head, neck, thorax, abdomen, pelvis, upper limb, lower limb). Where the tree lists several, the most specific wins (hip bones and sacrum, filed under abdomen, lower limb and pelvis, go to pelvis; a clavicle filed under thorax and upper limb goes to thorax). Vertebrae filed only under "back" go by level. The 68 structures with no region in the tree (costal cartilages, abdominal vessels, the pituitary, the appendix) take the region of the nearest classified bone by centroid. Pelvic viscera that the tree files under a limb go to pelvis; the skin, taller than 100 cm, gets its own whole-body file. A structure that the source lists in more than one system is drawn with its primary system and the panel shows all of them: a muscle is drawn as muscle whatever it serves (the masseter is filed under alimentary and muscular, the diaphragm under respiratory and muscular), the eyeball (sense and skeletal) as a sense organ.

**Coordinate system.** Source units are millimetres, z up, +x to the subject's left. The pipeline converts to centimetres, y up, centred on the loaded set, and keeps handedness, so the subject's right appears on the viewer's left when facing the model, as in a clinical view.

**Measurements.** Width, depth and height per structure are the axis-aligned extents of the source mesh before decimation, in centimetres. They are measurements of one subject, not population norms, and the panel says so.

## 3. Pipeline (`tools/`)

1. **Fetch.** Blobless clone of the mirror; check out only the meshes a build needs.
2. **Classify** (`tools/classify.py`). Map each FMA id to systems and candidate regions from `conventional_part_of.txt`.
3. **Build** (`tools/build.py`). Load the selected STL meshes, record source extents, resolve one region and one primary system per mesh, decimate with quadric simplification (`fast_simplification`) to a high and a low triangle budget by system (bones 9,000 and 1,250; large viscera 16,000 and 2,800; vessels 8,000 and 1,300; heart wall and liver 24,000 and 4,000), convert to centimetres, y up, centred, and write one glTF binary per region, system and detail level (so `thorax-cardiovascular.hi.glb` is one file), compressed with `gltfpack` (meshopt, `-cc -kn -km`) and decoded in the browser by three.js's meshopt decoder. Writes `manifest.json`: regions with bounding boxes, the file list with sizes, and every part's id, name, systems, region, extents, centroid and triangle counts.
4. **Check** (end of `build.py`). Every mesh has a name, a system and a region; extents fall inside plausible human ranges; no file exceeds 20 MB; totals are printed against the budgets. `tools/render-test.js` then loads the viewer headlessly, walks the region, system, cut, explode and selection controls on desktop and phone viewports, screenshots each state and fails on any console or page error.

`tools/convert.py` is the v0.1 single-region version, kept for reference.

## 4. Budgets

| Item | Budget | v0.3 actual (934 parts) |
|---|---|---|
| Any one file | ≤ 20 MB (host limit 25 MB) | 4.1 MB (head nervous system, high) |
| First paint (skeleton, low detail) | ≤ 4 MB | 1.6 MB; the default low set then totals 4.3 MB on a phone (bones and organs) and 5.2 MB on a desktop (muscles too) |
| Whole atlas, high detail | ≤ 120 MB, loaded by region | 28 MB |
| Triangles on screen, desktop (low detail body, focused region high) | ≤ 2.5 M | 0.89 M whole body; 2.1 M with the head focused, the heaviest region |
| Triangles on screen, phone (bones and organs, low) | ≤ 0.6 M | 0.59 M |
| Time to interactive, desktop | ≤ 3 s on 50 Mbit/s | under 1 s to the skeleton, high detail streams in behind it |

Meshopt compression and vertex quantisation take the glTF files to roughly a third of their raw size. Loading is staged: bones, then organs, then muscles and skin at low detail, then high detail for the focused region. The whole body at high detail is 5.4 M triangles and is available through the manual High setting.

## 5. Viewer architecture (`viewer/`)

Plain ES modules, no bundler. three.js r170 is vendored in `viewer/vendor/three/` (the core module, `OrbitControls`, `GLTFLoader` with `BufferGeometryUtils`, the meshopt decoder and the MIT licence file), imported by relative path, so the page has no import map and loads nothing from a third-party server. The meshopt decoder is WebAssembly, so the hosting policy must allow `'wasm-unsafe-eval'` in `script-src`. `viewer/app.js` is the entry point; the modules in `viewer/js/`:

- `state`: constants (palette, layers, region labels), the shared mutable state object, and helpers such as the detail-level rule
- `scene`: renderer (stencil buffer on), lights, camera, orbit controls, camera tweens, keyboard orbit, resize and the frame loop with before- and after-render hooks
- `loader`: manifest and part registry; glTF files by layer, region, system and detail, staged so bones appear first; the skin's depth offset
- `visibility`: which mesh of each part is drawn, at what opacity: systems, layers, peel, region focus, isolation and compare
- `regions`: region chips, region boxes, framing, the URL hash (`#thorax`)
- `select`: raycasting that respects the cut plane, hover, selection, pinned labels, the info panel, isolate and compare
- `cut`: clipping planes and stencil caps: a back-face increment, front-face decrement pass per system, then a cap plane in that system's colour where the count is non-zero
- `explode`: per-part offsets from the centre of the focused region
- `tours`: the whole-body fly-through and per-region tours (stops named in `TOURS`), with a live caption that gives the structure's name, systems, measured size and synonyms
- `search`: the structure list with synonym and spelling folding and keyboard navigation
- `panels`: layers and peel, systems, reset, keyboard handling for the canvas
- `notes`: loads `models/notes.json` and renders the definition and note for the selected structure; supplies the definition to tour captions
- `url`: the whole view in the URL hash (region, selection, compare, layers, peel, cut, explode, detail, hidden systems, camera), written on a slow tick and read at start; the "Copy link to this view" button

The plain `#thorax` form of the hash still works.

Palette and type follow collinbgeorge.com (navy, gold, Georgia headings, Inter text), with a dark theme from the same tokens.

## 6. Descriptions and sourcing

Names and identifiers come from the FMA labels shipped with the data and are shown as given. Each note has two parts, each with its own verification key, (P) checked against the bibliographic record, (F) checked against the full text or the record itself, (U) unverified:

- **Definition (F).** The scope note of the matching Medical Subject Headings (MeSH) descriptor, quoted verbatim from the National Library of Medicine record retrieved through NCBI E-utilities (`tools/fetch-mesh.py`, results in `tools/notes/mesh.json` with the descriptor id and retrieval date). Of the 249 notes, 148 use the descriptor for the structure itself, 11 a descriptor that lists the structure as an entry term, 71 the descriptor for the group the structure belongs to (hamstring muscles, facial muscles, carpal bones) and 19 a broader heading (forearm, wrist, buttocks); the panel says which. Tour captions show the definition only in the first two cases.
- **Note (U until checked, then F).** A teaching paragraph written for the atlas: what the structure is, where it lies, what it does and the points most often examined. The viewer in this repository shows a note that has not been checked yet, labelled unverified. The hosted copy at collinbgeorge.com/anatomy leaves it out and shows a note only once it has been checked; its sources page lists every note with its key. The reference is Standring S, ed. Gray's Anatomy, 42nd ed., Elsevier, 2020 (bibliographic record verified in the NLM Catalog, ID 9918646086806676; key P). Checking a note against the text raises its key to F. A note can also be checked with AI assistance against open sources (OpenStax, StatPearls, PubMed Central); it is then keyed F, names and links those sources, and says how it was checked.

The map from structures to descriptors is `tools/notes/map.json`, the note text is `tools/notes/notes.txt`, and `tools/build-notes.py` assembles `viewer/models/notes.json` and generates `viewer/sources.html`. Bilateral structures and the named parts of one muscle share a note; the small muscles of the hand, of the foot and of facial expression share one note per group. Since v1.0 every structure has a note; the atlas never presents generated text as sourced.

**Review of the teaching notes (since v1.1).** `tools/notes/review.json` is the ledger: one record per note with a status (`pending`, `confirmed`, `withdrawn`), the pages read, reviewer initials, date and comment. `tools/notes/REVIEW.md` is the procedure: a note is confirmed only when every claim in it has been read in Gray's Anatomy, 42nd edition, or found in the open sources its record lists; a claim the reference states differently is corrected in `notes.txt` first; a claim it does not address is deleted; a note that cannot be supported is withdrawn and the structure keeps its MeSH definition. `tools/notes/make-checklist.py` writes `tools/notes/CHECKLIST.md`, the reviewer's worksheet: every note split into numbered claims (745 in all), the claims most often wrong flagged (numbers, percentages, superlatives, nerve roots, eponyms, clinical points), and the author's own doubts from `tools/notes/flags.json` shown with each note. The build refuses a ledger that is out of step with the map, a confirmed record without pages or listed open sources, or any verdict without reviewer and date. In the panel a confirmed note shows the key F with the date and the pages or sources, a withdrawn note shows a short notice, and the sources page lists every note's status with a summary count. Before the first reading pass the author re-read all 249 notes: one was corrected for precision (the femoral artery at the mid-inguinal point rather than the midpoint of the inguinal ligament) and 30 doubts were recorded as author flags; neither is verification, and every note remains U until the ledger says otherwise.

StatPearls (NCBI Bookshelf) and the FMA's own definitions were considered as sources; neither could be retrieved from the build environment, so they remain options for a later release.

## 7. Site integration

The atlas is its own repository, pinned by the CM-2026 site builder like the other projects, and served at `/anatomy` on collinbgeorge.com: the builder copies `viewer/` to `/anatomy/`, rewrites page links to clean URLs and adds canonical links; the Markdown files at the repository root become reading pages under the project. Constraints inherited from the site: no inline scripts, all assets same-origin, 25 MB per file (the largest model file is under 5 MB). The site policy adds `'wasm-unsafe-eval'` for the meshopt decoder. The attribution line in `LICENSE-DATA.md` appears in the page footer and on the project card. The site build fetches pinned sources from GitHub without credentials, so the repository must be public for the build to succeed.

## 8. Milestones

| Version | Scope | Done when |
|---|---|---|
| 0.1 | Thorax demo: 80 parts, six systems, select, label, measure, toggles, cut planes, explode, one tour | This commit |
| 0.2 | Whole-body skeleton and viscera, region files, meshopt, low and high detail, region in the URL | Done: 413 parts, 48 files, low set 0.59 M triangles on a phone, render test green |
| 0.3 | Muscular, nervous and sense systems, skin; layers with a peel slider; search with synonyms and keyboard | Done: all 934 mirror meshes in; every system and layer toggles; search matches synonyms and spellings |
| 0.4 | Module split, cut caps, tours per region, compare mode, keyboard and screen-reader pass | Done: tours for all seven regions plus the fly-through; axe-core 0 violations in light, dark and phone layouts; checklist in ACCESSIBILITY.md |
| 0.5 | Sourced notes for the first 150 structures; licence and citation pages | Done: 199 notes over 684 structures, MeSH definitions keyed F, teaching notes keyed U, sources page, full view state in the URL |
| 1.0 | Site launch at /anatomy; vendored three.js; notes for the remaining structures | Done in the atlas: three.js vendored, 249 notes over all 934 structures, render test green; site pull request prepared. Not done: notes checked against the reference text (text not reachable from the build environment) |
| 1.1 | Review pipeline for the teaching notes: ledger, procedure, claim-by-claim checklist, author self-audit, F and withdrawn states in the viewer and sources page | Done: 249 ledger records (all pending), 745 claims listed, 30 author flags, one correction; render test green |
| 1.2 | Teaching notes read against Gray's Anatomy, 42nd ed., batch by batch, and raised to F or withdrawn; StatPearls or FMA definitions if they become retrievable | Every note keyed F or withdrawn. Needs a reader with the text: it is not reachable from the build environment |

## 9. Limits

- **One subject, male.** BodyParts3D is segmented from a single adult male. There is no female model in the dataset, and variation between people is not represented.
- **No tissue texture.** Surfaces are flat-shaded by system. Photoreal dissection appearance exists only in commercial atlases and is out of scope.
- **Coverage.** Peripheral nerves, lymphatics, small vessels and fascia are sparse or absent in the source.
- **Source artefacts.** Some source meshes contain inner surfaces or non-manifold triangles (the skin is the known example). The pipeline flags but does not yet repair them.
- **Labels.** FMA names are shown as shipped, including American spellings (esophagus) and a few source quirks (the tooth names). Search accepts British spellings.
- **Notes.** The teaching paragraphs are unverified (U) until checked against the reference text or named open sources, and the hosted copy leaves them out until then; the definitions are MeSH scope notes, which are terse and for some structures only cover the group or region (the panel says which).

## 10. Licences

Code: MIT (`LICENSE`). Derived meshes and manifest: CC BY-SA 2.1 JP, with attribution to BodyParts3D and DBCLS (`LICENSE-DATA.md`). Any redistribution of the processed meshes must keep that licence and attribution.

## 11. Disclosure of AI assistance

The pipeline, viewer and this plan were drafted and built with Claude Code under the author's direction; the author set the scope, checked the output, and is responsible for errors. Anatomical names and geometry come from the source dataset, not from the AI tools. Definitions are quoted from MeSH. The teaching notes were drafted with AI assistance. Each stays keyed unverified (U), and is left out of the hosted copy, until it has been checked: by the author against the reference text, or with AI assistance against open sources, as each note states. A note is never shown as sourced before that check.

## 12. Running it

```bash
python3 -m http.server 8765 --directory viewer
```

Rebuild the meshes (needs a checkout of the BodyParts3D mirror, `pip install trimesh fast_simplification numpy`, and `npm install gltfpack`):

```bash
python3 tools/classify.py /path/to/BodyParts3D_data stl-ids.txt classes.json
python3 tools/build.py /path/to/BodyParts3D_data classes.json tools/stl-ids.txt viewer/models node_modules/.bin/gltfpack
```

`tools/stl-ids.txt` lists the mesh ids in the mirror's `stl/` folder and is also the v0.3 selection (every mesh); `tools/select-0.2.txt` is the v0.2 subset. `tools/synonyms.json` is the synonym table the build attaches to parts.

Headless render test (needs Playwright; `@axe-core/playwright` on the module path adds the accessibility scan, otherwise it is skipped with a note). It fails if the page requests anything from another origin:

```bash
python3 -m http.server 8765 --directory viewer &
node tools/render-test.js
```

The test walks regions, layers, peel, systems, cut planes with and without caps, explode, selection, search, a region tour, compare, keyboard control of the model and dark mode, screenshots each state, runs axe on three layouts and fails on any console error, page error or serious axe violation. `window.atlas` exposes the state object and cap statistics for debugging.
