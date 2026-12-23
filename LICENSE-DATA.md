# Data licence and attribution

The anatomical meshes in `viewer/models/` are derived from **BodyParts3D**, © The Database Center for Life Science (DBCLS), Japan, and are redistributed here under the same licence as the source:

**Creative Commons Attribution-Share Alike 2.1 Japan (CC BY-SA 2.1 JP)**
https://creativecommons.org/licenses/by-sa/2.1/jp/deed.en

Required attribution: *"BodyParts3D, © The Database Center for Life Science licensed under CC Attribution-Share Alike 2.1 Japan."*

Source archive: https://dbarchive.biosciencedbc.jp/en/bodyparts3d/ (OBJ files). Intermediate STL conversion used in this build: Kevin M. Moerman's public mirror, https://github.com/Kevin-Mattheus-Moerman/BodyParts3D, under the same licence.

Citation for the dataset: Mitsuhashi N, Fujieda K, Tamura T, Kawamoto S, Takagi T, Okubo K. BodyParts3D: 3D structure database for anatomical concepts. *Nucleic Acids Res.* 2009;37(Database issue):D782-5. PMID 18835852.

Processing applied here (see `tools/convert.py`): decimation to a per-mesh triangle budget, unit conversion from millimetres to centimetres, re-centring, axis change to y-up, and packaging as glTF binaries. The `manifest.json` names and FMA identifiers come from the source part lists; measured extents are computed from the source meshes before decimation.

The viewer code (`viewer/`, `tools/`) is separate work licensed under the MIT License in `LICENSE`.
