"""Atlas Belajar: Z-Anatomy (Startup.blend) -> satu GLB mentah per paket sistem.

    "C:/Program Files/Blender Foundation/Blender 4.2/blender.exe" --background \
        output/z-anatomy/sources/Z-Anatomy/Startup.blend \
        --python tools/build-z-anatomy.py -- rangka

Sumber: Z-Anatomy, commit 4a317a3b751835be3f4dcbc5550d3b7cd2cb8e97 dari
github.com/Z-Anatomy/Models-of-human-anatomy, diunduh 2026-12-21, CC BY-SA 4.0
(versi pra-2027; versi 2027 ke atas berlisensi non-komersial, jangan diganti).
Hasilnya karya turunan, jadi ikut CC BY-SA 4.0 (lihat src/belajar/LICENSE.md).

Yang dibuang:
- penanda titik (.j/.i), label teks (.t/.s/.st), simpul grup (.g), dan area
  origo/insersio (.ol/.or/.el/.er): itu alat navigasi di Blender, bukan struktur;
- struktur bertanda kurung, mis. "(Os centrale)": varian yang tidak selalu ada;
- yang tersembunyi di template;
- komponen pihak ketiga berlisensi non-komersial (telinga Dundee CC BY-NC-SA, ginjal
  Lissie Cowley CC BY-NC): NONKOMERSIAL di bawah;
- yang asal dan lisensinya tidak bisa dipastikan (ASAL_TAK_JELAS) dan bantuan gambar
  yang bukan struktur (BUKAN_STRUKTUR).

Keluaran (output/z-anatomy/raw/, tidak di-commit):
- <paket>.glb: satu node per struktur, nama node = nama objek Z-Anatomy, material
  polos bernama kategori (warna diatur penampil, bukan di sini);
- <paket>.json: metadata per node (nama Inggris, sisi, rantai grup, kategori).
tools/pack-z-anatomy.mjs lalu memampatkannya ke public/assets/anatomi/.
"""
import json
import re
import sys
from pathlib import Path

import bpy

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'output/z-anatomy/raw'
OUT.mkdir(parents=True, exist_ok=True)

PAKET = {
    'rangka': ['1: Skeletal system', '3: Joints'],
    'otot': ['4: Muscular system'],
    'kardio': ['5: Cardiovascular system'],
    'limfoid': ['6: Lymphoid organs'],
    'saraf': ['7: Nervous system & Sense organs'],
    'visera': ['8: Visceral systems'],
}

# Batas segitiga per paket sesudah modifier dievaluasi. Di atas itu tiap objek
# didesimasi dengan rasio yang sama, tetapi tidak di bawah MIN_TRIS.
ANGGARAN = {
    'rangka': 420_000, 'otot': 600_000, 'kardio': 450_000,
    'limfoid': 80_000, 'saraf': 600_000, 'visera': 200_000,
}
MIN_TRIS = 300

# Paket yang sebagian besar kurva (pembuluh, saraf): pipanya dibuat ulang dengan
# resolusi lebih kasar (resolution_u, bevel_resolution), bukan didesimasi, karena
# desimasi memipihkan pipa tipis. Desimasi anggaran lalu hanya mengenai objek mesh.
# Bawaan Z-Anatomy (12, 4) membuat 3,8 juta segitiga di kardio; (2, 1) = cincin 8 sisi,
# dua ruas per bentang Bezier (bentangnya pendek), sekitar 280 ribu segitiga.
# Saraf digambar dengan bentang lebih panjang (n. radialis 9 titik), jadi ruasnya digandakan.
RESOLUSI_KURVA = {'kardio': (2, 1), 'saraf': (4, 1)}

# Paket yang transformasi objeknya dipanggang ke mesh. gltfpack membulatkan posisi ke satu
# petak untuk semua mesh; skala lokal objek saraf berbeda jauh, sehingga iris dan nukleus
# kecil bertangga. Sesudah dipanggang petaknya seragam, sekitar 0,03 mm.
PANGGANG = {'saraf'}

BUANG_SUFFIX = {'j', 'i', 't', 's', 'st', 'g', 'ol', 'or', 'el', 'er'}
# Diisi per paket setelah objeknya diperiksa satu per satu.
# Pembuluh intrarenal: kurva yang menelusuri model ginjal Lissie Cowley (CC BY-NC);
# a./v. renalis dan cabang hilusnya gambar Z-Anatomy sendiri dan tetap dipakai.
NONKOMERSIAL: set[str] = {
    'Intrarenal arteries of left kidney', 'Intrarenal arteries of right kidney',
    'Intrarenal veins of left kidney', 'Intrarenal veins of right kidney',
    # "Anatomy of the Inner Ear" (Dundee) memuat membran timpani, tulang pendengaran, dan
    # telinga dalam; BodyParts3D tidak punya satu pun, jadi di sini asalnya dari sana.
    # N. vestibularis dan n. cochlearis menelusuri labirinnya; batang n. VIII tetap dipakai.
    'Malleus', 'Incus', 'Stapes', 'Tympanic membrane', 'Auditory tube', 'Vestibule', 'Cochlea',
    'Cochlear nerve', 'Vestibular nerve',
}
# Z-Anatomy menyebut rujukan "White matter" dari University of Washington tanpa lisensi,
# dan sumbernya tidak ditemukan (2026-12-22). Septum pellucidum tidak ada di BodyParts3D
# maupun Brainder, jadi mungkin dari sana juga.
ASAL_TAK_JELAS = {'White matter of telencephalon', 'Septum pellucidum'}
# Sumbu dan garis bantu bola mata, dan cangkang segmen yang menindih sklera.
BUKAN_STRUKTUR = {
    'Internal axis of eyeball', 'External axis of eyeball', 'Equator of eyeball', 'Meridians of eyeball',
    'Anterior segment of eyeball', 'Posterior segment of eyeball', 'Ciliary body-curve',
}
# Objek tanpa nama di sumber ("????????" di sinus coronarius, "?x" di a. canalis
# pterygoidei): tidak bisa diberi label atau ditanyakan, jadi tidak diambil.
TANPA_NAMA = {'????????', '?x'}
BUANG_NAMA = NONKOMERSIAL | ASAL_TAK_JELAS | BUKAN_STRUKTUR | TANPA_NAMA


def pecah_nama(nama: str):
    nama = nama.strip()
    m = re.match(r'^(.*)\.([a-z]{1,3})$', nama)
    return (m.group(1), m.group(2)) if m else (nama, '')


# Material Z-Anatomy yang memang jaringan. Selain ini, di paket otot, nama material
# adalah aksi ototnya (Flexion, Abductor, Levator, ...) yang dipakai Z-Anatomy untuk
# mewarnai; semuanya jaringan otot.
JARINGAN = {'Bone', 'Cartilage', 'Ligament', 'Articular capsule', 'Teeth', 'Fat', 'Suture',
            'Tendon', 'Fascia', 'Bursa', 'Tendon sheath'}
GANTI = {'Teeth-roots': 'Teeth'}
# Kardio: Z-Anatomy mewarnai miokardium dengan material otot "Trapezius" dan daun
# katup dengan Ligament/Cartilage; di atlas keduanya kategori sendiri.
GANTI_PAKET = {'kardio': {'Trapezius': 'Myocardium', 'Ligament': 'Valve', 'Cartilage': 'Valve'}}


def kat_bahan(nama: str, paket: str) -> str:
    # 'Bone-3' -> 'Bone': nomor di Z-Anatomy hanya membedakan warna antartulang tengkorak.
    dasar = re.sub(r'[-.]\d+$', '', nama)
    dasar = GANTI.get(dasar, dasar)
    dasar = GANTI_PAKET.get(paket, {}).get(dasar, dasar)
    if paket == 'otot' and dasar not in JARINGAN:
        return 'Muscle'
    return dasar


LOBUS = {'Frontal lobe', 'Parietal lobe', 'Temporal lobe', 'Occipital lobe', 'Limbic lobe', 'Insula'}
MEDIA_MATA = {'Cornea', 'Anterior chamber of eyeball', 'Lens', 'Vitreous body', 'Zonular fibres'}


def kat_saraf(obj, bahan: str):
    """(kategori struktur, kunci warna) di paket saraf.

    Material Z-Anatomy di sini kode warna, bukan jaringan (mesencephalon memakai "Frontal
    lobe", n. XII memakai "Bone-4"), jadi kategorinya dari letaknya di pohon grup. Korteks
    satu kategori, tetapi warnanya tetap per lobus.
    """
    rantai = set(rantai_grup(obj))
    dasar, _ = pecah_nama(obj.name)
    if 'Sense organs' in rantai:
        if dasar in MEDIA_MATA:
            return 'Eye media', 'Eye media'
        return 'Eye', {'Iris': 'Iris', 'Retina': 'Retina', 'Lacrimal gland': 'Gland'}.get(dasar, 'Eye')
    if 'Peripheral nervous system' in rantai:
        return 'Nerve', 'Nerve'
    if 'Leptomeninges' in rantai:
        return 'Choroid plexus', 'Choroid plexus'
    if 'Meninges' in rantai:
        return 'Dura', 'Dura'
    if bahan == 'LCR':
        return 'Ventricle', 'Ventricle'
    if 'Spinal cord' in rantai:
        return ('Spinal white', 'Spinal white') if 'White matter of spinal cord' in rantai else ('Spinal grey', 'Spinal grey')
    if bahan.startswith('Nucleus') or dasar == 'Hypothalamus':
        return 'Nucleus', 'Nucleus'
    if 'Cerebellum' in rantai:
        return 'Cerebellum', 'Cerebellum'
    if 'Brainstem' in rantai:
        return 'Brainstem', 'Brainstem'
    if dasar != 'Corpus callosum' and bahan in LOBUS:
        return 'Cortex', bahan
    if bahan == 'Interlobar sulci':
        return 'Cortex', 'Sulcus'
    if bahan == 'Brain-Inner':
        return 'Cortex', 'Cortex dalam'
    return 'White matter', 'White matter'


def kategori(obj, paket: str) -> str:
    mats = [m.name for m in getattr(obj.data, 'materials', []) if m]
    return kat_bahan(mats[0], paket) if mats else 'Lain'


def terlihat(obj) -> bool:
    return not obj.hide_get() and not obj.hide_viewport


def pilih(paket: str):
    hasil = {}
    for nama_col in PAKET[paket]:
        for o in bpy.data.collections[nama_col].all_objects:
            if o.type not in ('MESH', 'CURVE'):
                continue
            dasar, suf = pecah_nama(o.name)
            if suf in BUANG_SUFFIX or dasar.startswith('('):
                continue
            if not terlihat(o) or dasar.rstrip("'") in BUANG_NAMA:
                continue
            hasil[o.name] = o
    return list(hasil.values())


def rantai_grup(obj):
    rantai = []
    p = obj.parent
    while p:
        dasar, suf = pecah_nama(p.name)
        if suf == 'g':
            rantai.append(dasar)
        p = p.parent
    return list(reversed(rantai))


def main():
    paket = sys.argv[sys.argv.index('--') + 1]
    objs = pilih(paket)
    kurva = set()
    if paket in RESOLUSI_KURVA:
        ru, br = RESOLUSI_KURVA[paket]
        for o in objs:
            if o.type == 'CURVE':
                o.data.resolution_u = ru
                o.data.bevel_resolution = br
                kurva.add(o.name)
    dg = bpy.context.evaluated_depsgraph_get()
    dg.update()

    scene = bpy.data.scenes.new('EKSPOR')
    col = bpy.data.collections.new('EKSPOR')
    scene.collection.children.link(col)
    bahan = {}
    meta = []
    salinan = []
    for o in objs:
        ev = o.evaluated_get(dg)
        try:
            me = bpy.data.meshes.new_from_object(ev, preserve_all_data_layers=False, depsgraph=dg)
        except RuntimeError:
            continue
        if not me or len(me.polygons) == 0:
            continue
        kat = kategori(o, paket)
        # Satu mesh bisa berisi lebih dari satu jaringan (perut otot + tendonnya, femur +
        # kartilago sendinya): tiap slot material diganti material kategori ('k:Tendon'),
        # indeks material per poligon dibiarkan, jadi GLB membawa satu primitif per jaringan.
        slot = [kat_bahan(m.name, paket) if m else kat for m in me.materials] or [kat]
        if paket == 'saraf':
            slot = [kat_saraf(o, k)[1] for k in slot]
            kat = kat_saraf(o, kat)[0]
        for k in slot:
            if k not in bahan:
                bahan[k] = bpy.data.materials.new('k:' + k)
        me.materials.clear()
        for k in slot:
            me.materials.append(bahan[k])
        # Nama objek Blender unik se-berkas: tanpa menyingkirkan nama aslinya dulu,
        # salinannya jadi "Femur.r.001" dan akhiran sisinya tertimbun.
        nama = o.name
        o.name = f'_sumber{len(salinan)}'  # pendek: nama Blender maksimal 63 bita
        baru = bpy.data.objects.new(nama, me)
        assert baru.name == nama, nama
        if paket in PANGGANG:
            me.transform(o.matrix_world)
            if o.matrix_world.determinant() < 0:
                me.flip_normals()  # sisi kiri cerminan: urutan segitiganya ikut terbalik
        else:
            baru.matrix_world = o.matrix_world.copy()
        col.objects.link(baru)
        salinan.append(baru)
        if nama in kurva:
            baru['kurva'] = True
        dasar, suf = pecah_nama(nama)
        meta.append({'node': baru.name, 'en': dasar, 'sisi': suf if suf in ('l', 'r') else '',
                     'grup': rantai_grup(o), 'kat': kat,
                     # Lapisan luar Z-Anatomy ("Superficial muscles"): dipakai untuk membuka
                     # otot selapis demi selapis.
                     'luar': any(c.name == 'Superficial muscles' for c in o.users_collection)})

    def tris(ob):
        return sum(len(p.vertices) - 2 for p in ob.data.polygons)

    total = sum(tris(b) for b in salinan)
    tetap = sum(tris(b) for b in salinan if b.get('kurva'))
    rasio = min(1.0, max(ANGGARAN[paket] - tetap, 1) / max(total - tetap, 1))
    print(f'PAKET {paket}: {len(salinan)} struktur, {total} segitiga ({tetap} dari kurva), '
          f'rasio desimasi mesh {rasio:.3f}', flush=True)
    if rasio < 1.0:
        for b in salinan:
            if b.get('kurva'):
                continue
            t = tris(b)
            if t <= MIN_TRIS:
                continue
            r = max(rasio, MIN_TRIS / t)
            md = b.modifiers.new('desimasi', 'DECIMATE')
            md.ratio = r
    bpy.context.window.scene = scene
    # Terapkan desimasi supaya eksportir tidak bergantung pada pengaturan modifier.
    dg2 = bpy.context.evaluated_depsgraph_get()
    for b in salinan:
        if b.modifiers:
            me2 = bpy.data.meshes.new_from_object(b.evaluated_get(dg2), depsgraph=dg2)
            b.modifiers.clear()
            b.data = me2
    akhir = sum(tris(b) for b in salinan)
    print(f'PAKET {paket}: sesudah desimasi {akhir} segitiga', flush=True)

    bpy.ops.export_scene.gltf(
        filepath=str(OUT / f'{paket}.glb'), export_format='GLB', use_active_scene=True,
        export_apply=False, export_normals=True, export_texcoords=False,
        export_materials='EXPORT', export_yup=True, export_extras=False,
        export_cameras=False, export_lights=False, export_animations=False,
    )
    (OUT / f'{paket}.json').write_text(json.dumps(meta, ensure_ascii=False, indent=1), encoding='utf-8')
    print(f'TULIS {OUT / (paket + ".glb")}', flush=True)


main()
